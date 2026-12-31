/**
 * 本地「MissAV 收藏清单」虚拟列表页控制器（`/about?handleMissavSaved=1`，免登录 HTTP 200 宿主）。
 *
 * 设计要点：
 * - 无分页懒加载瀑布流：启动只加载框架、元信息与本地缓存，按视口窗口（含上下 overscan）
 *   增量挂载/回收卡片 DOM（`paddingTop`/`paddingBottom` 撑开真实滚动高度），未入屏条目不渲染 DOM；
 * - 只读消费 GM 键 `jhs_missav_saved_data`，绝不写入 `vlt_inventory` 或 JavDB 服务端；
 * - 命中卡片输出原生 `.item` + `<a class="box" href="/v/<id>">`，配合 `page-context.ts`
 *   对该精确路由的 `list` 判定与 `boot.ts` 同步建容器；
 * - 打开页面自动以严格串行 + 随机间隔（默认 1–3s）+ 固定分钟窗口配额（20/分、每小时不限）补查未缓存项，
 *   视口内未缓存条目优先；所有等待结束后重新核对跨标签持久化的冷却/间隔/配额。
 */

import { normalizeCarNum } from '@kernel/car-num';
import {
    isPageSortKey,
    type PageSortKey
} from '@kernel/util-sort';

import type { TaskSupervisor } from '@platform/runtime/task-supervisor';
import {
    registerMissavSavedBatchBridge,
    type ResolvedBatchMovie
} from '@platform/sync/missav-saved-batch-bridge';

import {
    getOrderedMissavSavedCarNums,
    type MissavSavedIndex
} from '@plugins/car-status-sync/missav-saved-protocol';
import {
    deleteMissavSavedCacheEntries,
    isCacheEntryFresh,
    loadAllMissavSavedCache,
    putMissavSavedCacheEntry,
    type MissavSavedJavdbCacheEntry
} from './missav-saved-list-cache';
import { MissavSavedListFilterIndex } from './missav-saved-list-filter-index';
import {
    adjustStoredGap,
    DEFAULT_MSL_TIMING,
    formatPaceLabel,
    formatSeconds,
    inspectCrossTabGate,
    markRequestLaunched,
    MSL_COOLDOWN_UNTIL_KEY,
    MSL_GAP_MS_KEY,
    MSL_NEXT_LAUNCH_AT_KEY,
    readStoredNumber,
    writeStoredNumber,
    type MissavSavedListTimingOptions
} from './missav-saved-list-rate-limit';
import { runMissavSavedSerialQueue } from './missav-saved-list-queue';
import {
    buildMissavSavedProgressSnapshot,
    MissavSavedProgressController,
    type ProgressSlotState
} from './missav-saved-list-progress';
import {
    buildJavdbSearchUrl,
    searchJavdbByCarNum,
    type JavdbListMovie
} from './missav-saved-list-search';
import {
    areCarListsEqual,
    computeVisibleRange,
    ensureMissavSavedListShell,
    estimateColumns,
    measureListLayout,
    MSL_DEFAULT_ROW_HEIGHT_PX,
    orderMissavSavedCars,
    parseListRouteParams,
    parseSingleElement,
    reconcileWindowDom,
    sleepAbortable,
    summarizeSlotStates,
    updateWaterfallStatusAndCount,
    type MissavSavedListShell
} from './missav-saved-list-window';

import {
    buildMissavVideoUrl,
    DEFAULT_MISSAV_ORIGIN,
    pickPrimaryMissavSlug
} from '@components/car-status-sync/javdb-missav-saved';
import {
    missavSavedListHeaderHtml,
    missavSavedMovieCardHtml,
    missavSavedPlaceholderCardHtml,
    missavSavedWaterfallStatusHtml,
    type MissavSavedListSort,
    type PlaceholderState
} from '@components/car-status-sync/missav-saved-list';

export {
    MSL_BASE_GAP_MAX_MS,
    MSL_BASE_GAP_MS,
    MSL_COOLDOWN_UNTIL_KEY,
    MSL_GAP_MS_KEY,
    MSL_MAX_CONSECUTIVE_RATE_LIMITS,
    MSL_MAX_GAP_CEILING_MS,
    MSL_MAX_GAP_MS,
    MSL_MAX_REQUESTS_PER_HOUR,
    MSL_MAX_REQUESTS_PER_MINUTE,
    MSL_MINUTE_WINDOW_KEY,
    MSL_NEXT_LAUNCH_AT_KEY,
    MSL_PAGE_SIZE,
    MSL_REQUEST_LOG_KEY,
    MSL_SEARCH_CONCURRENCY,
    MSL_STOP_COOLDOWN_MS,
    type MissavSavedListTimingOptions
} from './missav-saved-list-rate-limit';
export {
    ensureMissavSavedListShell,
    MSL_DEFAULT_ROW_HEIGHT_PX,
    MSL_HEADER_ID,
    MSL_LIST_ID,
    MSL_OVERSCAN_ROWS,
    MSL_STATUS_ID,
    parseListRouteParams,
    type MissavSavedListShell
} from './missav-saved-list-window';

type SlotRuntimeState = ProgressSlotState;

/**
 * 虚拟瀑布流清单页控制器：内存维护全量状态，按视口增量挂载/卸载 DOM，配合平滑随机串行补查。
 */
export class MissavSavedListPageController {
    private shell: MissavSavedListShell | null = null;
    private index: MissavSavedIndex | null = null;
    private cache = new Map<string, MissavSavedJavdbCacheEntry>();
    private slotStates = new Map<string, SlotRuntimeState>();
    private orderedCars: string[] = [];
    private filteredCars: string[] = [];
    private readonly filterIndex: MissavSavedListFilterIndex;
    private windowStart = 0;
    private windowEnd = 0;
    private cols = 4;
    private rowHeight = MSL_DEFAULT_ROW_HEIGHT_PX;
    private layoutCalibrated = false;
    private scrollRafId: number | null = null;
    private sort: MissavSavedListSort = 'order';
    private pageSort: PageSortKey | null = null;
    private missAvBaseUrl = DEFAULT_MISSAV_ORIGIN;
    private running = false;
    private batchPauseDepth = 0;
    private resumeAfterBatch = false;
    private blockedReason = '';
    private cooldownMessage = '';
    private infoPopoverOpen = false;
    private statusPopoverOpen = false;
    private queueAbort: AbortController | null = null;
    private activeQueue: string[] | null = null;
    private nextLaunchAt = 0;
    private currentGapMs: number;
    private readonly timing: MissavSavedListTimingOptions;
    private readonly progressCtrl: MissavSavedProgressController;

    constructor(
        private readonly supervisor: TaskSupervisor,
        private readonly getMissAvBaseUrl: () => string,
        timingOverrides?: Partial<MissavSavedListTimingOptions>
    ) {
        this.timing = { ...DEFAULT_MSL_TIMING, ...timingOverrides };
        const persistedGap = readStoredNumber(MSL_GAP_MS_KEY);
        this.currentGapMs =
            persistedGap >= this.timing.baseGapMs
                ? Math.min(this.timing.maxGapMs, persistedGap)
                : this.timing.baseGapMs;
        this.nextLaunchAt = readStoredNumber(MSL_NEXT_LAUNCH_AT_KEY);
        this.cols = estimateColumns(typeof window !== 'undefined' ? window.innerWidth : 1280);
        this.filterIndex = new MissavSavedListFilterIndex(() => {
            if (this.supervisor.aborted || !this.shell) return;
            const nextCars = this.filterIndex.getVisibleCars(this.orderedCars);
            if (areCarListsEqual(nextCars, this.filteredCars)) return;
            this.filteredCars = nextCars;
            this.syncVisibleWindow(true);
            this.renderHeader();
        });
        this.progressCtrl = new MissavSavedProgressController({
            getRows: () => ({
                ...buildMissavSavedProgressSnapshot(
                    this.orderedCars,
                    this.slotStates,
                    this.index,
                    this.missAvBaseUrl
                ),
                running: this.running
            }),
            onRetry: (carNum) => this.retrySingle(carNum)
        });
    }

    /** 同步挂载左侧「查询进度」按钮（幂等，可在异步读取快照/设置前提前调用）。 */
    mountProgressButton(): void {
        this.progressCtrl.mountButton();
    }

    async start(initialIndex: MissavSavedIndex | null): Promise<void> {
        this.shell = ensureMissavSavedListShell();
        if (!this.shell) return;

        this.sort = parseListRouteParams().sort;
        this.missAvBaseUrl = this.getMissAvBaseUrl() || DEFAULT_MISSAV_ORIGIN;
        this.index = initialIndex;
        // 先注册离屏全量元信息提供器，确保各筛选栏读取到全量集合而非仅视口窗口
        this.filterIndex.install();
        registerMissavSavedBatchBridge({
            pauseBackgroundLookup: () => this.pauseForBatch(),
            resumeBackgroundLookup: () => this.resumeAfterBatchOp(),
            resolveCarNum: (carNum) => this.resolveCarNumForBatch(carNum)
        });
        this.progressCtrl.mountButton();

        this.bindEvents();
        try {
            this.cache = await loadAllMissavSavedCache();
        } catch {
            this.cache = new Map();
        }
        if (this.supervisor.aborted) return;

        this.orderedCars = this.computeOrderedCars();
        await this.filterIndex.loadExternalMetadata(this.orderedCars);
        if (this.supervisor.aborted) return;

        this.rebuildView(true);
    }

    /** 收到跨站 GM 快照更新时刷新数据，仅在未运行、未硬停机且未因批量暂停时自动继续补查。 */
    updateIndex(next: MissavSavedIndex | null): void {
        if (!this.shell) return;
        this.index = next;
        this.missAvBaseUrl = this.getMissAvBaseUrl() || DEFAULT_MISSAV_ORIGIN;
        this.rebuildView(!this.running && !this.blockedReason && this.batchPauseDepth === 0);
    }

    destroy(): void {
        if (this.scrollRafId !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(this.scrollRafId);
            this.scrollRafId = null;
        }
        this.stopQueue();
        registerMissavSavedBatchBridge(null);
        this.progressCtrl.dispose();
        this.filterIndex.dispose();
    }

    private bindEvents(): void {
        if (!this.shell) return;
        this.supervisor.addEventListener(this.shell.header, 'click', (event: Event) => {
            const target = event.target;
            if (!(target instanceof Element)) return;
            const btn = target.closest<HTMLButtonElement>('[data-jhs-msl-action]');
            if (!btn) return;
            const action = btn.dataset.jhsMslAction;
            if (action === 'stop') {
                this.resumeAfterBatch = false;
                this.stopQueue();
                this.renderHeader();
            } else if (action === 'resume') {
                this.blockedReason = '';
                this.statusPopoverOpen = false;
                if (this.batchPauseDepth === 0) this.startQueue(this.getPrioritizedPendingCars());
            } else if (action === 'toggle-info') {
                this.infoPopoverOpen = !this.infoPopoverOpen;
                this.statusPopoverOpen = false;
                this.renderHeader();
            } else if (action === 'toggle-status') {
                this.statusPopoverOpen = !this.statusPopoverOpen;
                this.infoPopoverOpen = false;
                this.renderHeader();
            } else if (action === 'page-sort') {
                this.applyPageSort(btn.dataset.jhsMslSort ?? '');
            } else if (action === 'retry-miss') {
                void this.retryMisses();
            }
        });

        this.supervisor.addEventListener(document, 'click', (event: Event) => {
            if (!this.infoPopoverOpen && !this.statusPopoverOpen) return;
            const target = event.target;
            if (target instanceof Element && target.closest('.jhs-msl-pop-wrap')) return;
            this.infoPopoverOpen = false;
            this.statusPopoverOpen = false;
            this.renderHeader();
        });

        this.supervisor.addEventListener(this.shell.list, 'click', (event: Event) => {
            const target = event.target;
            if (!(target instanceof Element)) return;
            const btn = target.closest<HTMLButtonElement>('[data-jhs-msl-retry]');
            const carNum = btn?.dataset.jhsMslRetry;
            if (!carNum) return;
            event.preventDefault();
            event.stopPropagation();
            this.retrySingle(carNum);
        });

        const scheduleWindowSync = (): void => {
            if (this.scrollRafId !== null || this.supervisor.aborted) return;
            const run = (): void => {
                this.scrollRafId = null;
                if (this.supervisor.aborted) return;
                this.syncVisibleWindow(false);
            };
            if (typeof requestAnimationFrame === 'function') {
                this.scrollRafId = requestAnimationFrame(run);
            } else {
                this.supervisor.setTimeout(run, 16);
            }
        };

        this.supervisor.addEventListener(window, 'scroll', scheduleWindowSync, { passive: true });
        this.supervisor.addEventListener(window, 'resize', () => {
            this.cols = estimateColumns(window.innerWidth);
            this.layoutCalibrated = false;
            scheduleWindowSync();
        });

        this.supervisor.signal.addEventListener(
            'abort',
            () => {
                this.destroy();
            },
            { once: true }
        );
    }

    private rebuildView(autoStartQueue: boolean): void {
        if (!this.shell) return;
        this.missAvBaseUrl = this.getMissAvBaseUrl() || DEFAULT_MISSAV_ORIGIN;
        this.orderedCars = this.computeOrderedCars();

        this.slotStates.clear();
        for (const carNum of this.orderedCars) {
            const cached = this.cache.get(carNum);
            if (isCacheEntryFresh(cached) && cached) {
                this.slotStates.set(
                    carNum,
                    cached.status === 'hit' ? { kind: 'hit', movie: cached.movie } : { kind: 'miss' }
                );
            } else {
                this.slotStates.set(carNum, { kind: 'pending' });
            }
        }

        // 同步全量离屏筛选元信息并按当前筛选交集更新可见序列（未入屏条目仍不渲染 DOM）
        this.filterIndex.sync(this.orderedCars, this.cache);
        this.filteredCars = this.filterIndex.getVisibleCars(this.orderedCars);
        this.syncVisibleWindow(true);
        this.renderHeader();

        const toQuery = this.getPrioritizedPendingCars();
        if (autoStartQueue && toQuery.length > 0 && !this.blockedReason && this.batchPauseDepth === 0) {
            this.startQueue(toQuery);
        }
    }

    /** 视口内未缓存项优先，其次按整体顺序补齐剩余未缓存项。 */
    private getPrioritizedPendingCars(): string[] {
        const visible: string[] = [];
        const rest: string[] = [];
        for (let i = 0; i < this.filteredCars.length; i++) {
            const carNum = this.filteredCars[i];
            const kind = this.slotStates.get(carNum)?.kind;
            if (kind !== 'pending' && kind !== 'blocked' && kind !== 'error') continue;
            if (i >= this.windowStart && i < this.windowEnd) visible.push(carNum);
            else rest.push(carNum);
        }
        return [...visible, ...rest];
    }

    /** 增量协调视口窗口 DOM：复用已挂载节点（保留图片与徽标），移除屏外节点。 */
    private syncVisibleWindow(force: boolean): void {
        if (!this.shell) return;
        const list = this.shell.list;
        const items = this.filteredCars;
        const range = computeVisibleRange(list, items.length, this.cols, this.rowHeight);
        list.style.paddingTop = range.padTop > 0 ? `${range.padTop}px` : '';
        list.style.paddingBottom = range.padBottom > 0 ? `${range.padBottom}px` : '';

        if (!force && range.start === this.windowStart && range.end === this.windowEnd) return;

        const createCard = (carNum: string) =>
            parseSingleElement(
                this.renderSlotHtml(carNum, this.slotStates.get(carNum) ?? { kind: 'pending' })
            );
        reconcileWindowDom(list, items.slice(range.start, range.end), force, createCard);
        this.windowStart = range.start;
        this.windowEnd = range.end;

        // 首次有真实卡片渲染（或 resize 后）校准一次并锁定，避免滚屏途中行高来回抖动；
        // 若调整引起上方 paddingTop 变化，立即同步补偿 scrollY 保持画面锚定。
        if (!this.layoutCalibrated) {
            const hasRealCard = list.querySelector('.item') !== null;
            const measured = measureListLayout(list, this.cols, this.rowHeight);
            if (measured) {
                this.cols = measured.cols;
                this.rowHeight = measured.rowHeight;
                const adjusted = computeVisibleRange(list, items.length, this.cols, this.rowHeight);
                list.style.paddingTop = adjusted.padTop > 0 ? `${adjusted.padTop}px` : '';
                list.style.paddingBottom = adjusted.padBottom > 0 ? `${adjusted.padBottom}px` : '';
                if (adjusted.start !== this.windowStart || adjusted.end !== this.windowEnd) {
                    reconcileWindowDom(list, items.slice(adjusted.start, adjusted.end), false, createCard);
                    this.windowStart = adjusted.start;
                    this.windowEnd = adjusted.end;
                }
                // 仅补偿校准本身导致的 paddingTop 差值（adjusted - range），切勿把正常滚屏换行的位移算进去
                const deltaY = adjusted.padTop - range.padTop;
                if (range.padTop > 0 && Math.abs(deltaY) >= 1 && typeof window.scrollBy === 'function') {
                    window.scrollBy(0, deltaY);
                }
            }
            if (hasRealCard && (measured || list.children.length >= 2)) {
                this.layoutCalibrated = true;
            }
        }

        // 滚屏时仅就地更新状态条与「视口渲染 X/N」文本节点，绝不重建 header DOM
        updateWaterfallStatusAndCount(
            this.shell.header,
            this.shell.status,
            items.length,
            this.windowStart,
            this.windowEnd,
            () => missavSavedWaterfallStatusHtml(items.length, this.windowStart, this.windowEnd),
            !force
        );
    }

    private renderSlotHtml(carNum: string, state: SlotRuntimeState): string {
        if (state.kind === 'hit') return missavSavedMovieCardHtml(state.movie);
        const slugs = this.index?.byCarNum.get(carNum) ?? [];
        const primarySlug = pickPrimaryMissavSlug(slugs);
        const missavUrl = primarySlug ? buildMissavVideoUrl(this.missAvBaseUrl, primarySlug) : '';
        const placeholderState: PlaceholderState = state.kind;
        return missavSavedPlaceholderCardHtml({
            carNum,
            state: placeholderState,
            variantCount: slugs.length,
            missavUrl,
            searchUrl: buildJavdbSearchUrl(carNum),
            reason: state.kind === 'error' || state.kind === 'blocked' ? state.reason : undefined
        });
    }

    /** 仅当番号处于当前已渲染视口窗口内时更新 DOM；屏外条目仅更新内存状态。 */
    private replaceSlotDom(carNum: string, state: SlotRuntimeState): void {
        this.slotStates.set(carNum, state);
        if (!this.shell) return;
        const idx = this.filteredCars.indexOf(carNum);
        if (idx < this.windowStart || idx >= this.windowEnd) return;

        let existing: HTMLElement | null = null;
        for (const child of Array.from(this.shell.list.children)) {
            if (child instanceof HTMLElement && child.dataset.jhsMslCar === carNum) {
                existing = child;
                break;
            }
        }
        const next = parseSingleElement(this.renderSlotHtml(carNum, state));
        if (!next) return;
        if (existing) existing.replaceWith(next);
        this.progressCtrl.refreshIfOpen();
    }

    private computeOrderedCars(): string[] {
        return orderMissavSavedCars(
            getOrderedMissavSavedCarNums(this.index),
            this.sort,
            this.pageSort,
            this.cache
        );
    }

    private applyPageSort(rawKey: string): void {
        if (!isPageSortKey(rawKey)) return;
        this.pageSort = this.pageSort === rawKey ? null : rawKey;
        this.orderedCars = this.computeOrderedCars();
        this.filteredCars = this.filterIndex.getVisibleCars(this.orderedCars);
        this.syncVisibleWindow(true);
        this.renderHeader();
    }

    private renderHeader(): void {
        if (!this.shell) return;
        const { hitCount, missCount, pendingCount, errorCount } = summarizeSlotStates(
            this.filteredCars,
            this.slotStates
        );
        const hasOrderMetadata = Boolean(this.index?.order && this.index.order.length > 0);
        this.shell.header.innerHTML = missavSavedListHeaderHtml({
            totalCars: this.filteredCars.length,
            renderedCount: Math.max(0, this.windowEnd - this.windowStart),
            hitCount,
            missCount,
            pendingCount,
            errorCount,
            running: this.running,
            batchPaused: this.batchPauseDepth > 0,
            blockedReason: this.blockedReason,
            cooldownMessage: this.cooldownMessage || undefined,
            paceLabel: formatPaceLabel(this.currentGapMs, this.timing),
            infoPopoverOpen: this.infoPopoverOpen,
            statusPopoverOpen: this.statusPopoverOpen,
            sort: this.sort,
            pageSort: this.pageSort,
            hasOrderMetadata,
            hasSnapshot: Boolean(this.index && this.index.ready)
        });
        this.progressCtrl.refreshIfOpen();
    }

    private stopQueue(): void {
        if (this.queueAbort) {
            this.queueAbort.abort();
            this.queueAbort = null;
        }
        this.activeQueue = null;
        this.running = false;
        this.cooldownMessage = '';
        for (const carNum of this.orderedCars) {
            if (this.slotStates.get(carNum)?.kind === 'loading') {
                this.replaceSlotDom(carNum, { kind: 'pending' });
            }
        }
    }

    private async waitWithCountdown(
        totalMs: number,
        signal: AbortSignal,
        formatMessage: (remainingMs: number) => string
    ): Promise<boolean> {
        if (totalMs <= 0) return !signal.aborted;
        const deadline = Date.now() + totalMs;
        const tickMs = Math.max(10, this.timing.countdownTickMs);
        while (!signal.aborted && !this.supervisor.aborted) {
            const remaining = deadline - Date.now();
            if (remaining <= 0) break;
            this.cooldownMessage = formatMessage(remaining);
            this.renderHeader();
            await sleepAbortable(Math.min(tickMs, remaining), signal);
        }
        this.cooldownMessage = '';
        return !signal.aborted && !this.supervisor.aborted;
    }

    private commitResolvedCache(
        carNum: string,
        outcome: { status: 'hit'; movie: JavdbListMovie } | { status: 'miss' }
    ): void {
        const entry: MissavSavedJavdbCacheEntry =
            outcome.status === 'hit'
                ? { carNum, status: 'hit', movie: outcome.movie, fetchedAt: Date.now() }
                : { carNum, status: 'miss', fetchedAt: Date.now() };
        this.cache.set(carNum, entry);
        this.filterIndex.updateEntry(carNum, entry);
        this.replaceSlotDom(
            carNum,
            outcome.status === 'hit' ? { kind: 'hit', movie: outcome.movie } : { kind: 'miss' }
        );
        void putMissavSavedCacheEntry(entry).catch(() => undefined);
    }

    private escalateGap(): void {
        this.currentGapMs = adjustStoredGap(this.currentGapMs, this.timing, 'escalate');
    }

    private decayGap(): void {
        this.currentGapMs = adjustStoredGap(this.currentGapMs, this.timing, 'decay');
    }

    private pauseForBatch(): void {
        this.batchPauseDepth++;
        if (this.running) {
            this.resumeAfterBatch = true;
            this.stopQueue();
        }
        this.renderHeader();
    }

    private resumeAfterBatchOp(): void {
        if (this.batchPauseDepth > 0) this.batchPauseDepth--;
        if (this.batchPauseDepth > 0) return;
        const shouldResume = this.resumeAfterBatch;
        this.resumeAfterBatch = false;
        if (shouldResume && !this.supervisor.aborted && !this.blockedReason) {
            const pending = this.getPrioritizedPendingCars();
            if (pending.length > 0) {
                this.startQueue(pending);
                return;
            }
        }
        if (!this.supervisor.aborted) this.renderHeader();
    }

    /** 批量操作期间顺手单条补查未加载番号（遵循跨标签限流/配额，命中即落缓存并更新 DOM）。 */
    private async resolveCarNumForBatch(rawCarNum: string): Promise<ResolvedBatchMovie | null> {
        const carNum = normalizeCarNum(rawCarNum, 'upper');
        if (!carNum || this.supervisor.aborted) return null;
        const cached = this.cache.get(carNum);
        if (isCacheEntryFresh(cached) && cached) {
            return cached.status === 'hit'
                ? { carNum, url: cached.movie.href, publishTime: cached.movie.releaseDate || undefined }
                : null;
        }
        const gateAbort = new AbortController();
        while (!this.supervisor.aborted) {
            const gate = await this.awaitCrossTabGates(carNum, gateAbort.signal);
            if (gate === 'ready') break;
            if (gate === 'stop') return null;
        }
        if (this.supervisor.aborted) return null;
        this.replaceSlotDom(carNum, { kind: 'loading' });
        this.nextLaunchAt = markRequestLaunched(this.currentGapMs, this.timing);
        const outcome = await searchJavdbByCarNum(carNum, gateAbort.signal);
        if (outcome.status === 'hit') {
            this.commitResolvedCache(carNum, outcome);
            this.renderHeader();
            return { carNum, url: outcome.movie.href, publishTime: outcome.movie.releaseDate || undefined };
        }
        if (outcome.status === 'miss') {
            this.commitResolvedCache(carNum, outcome);
        } else if (outcome.status === 'blocked' || outcome.status === 'rate-limited') {
            if (outcome.status === 'rate-limited') this.escalateGap();
            this.blockedReason = outcome.reason;
            this.replaceSlotDom(carNum, { kind: 'blocked', reason: outcome.reason });
        } else {
            this.replaceSlotDom(carNum, { kind: 'error', reason: outcome.reason });
        }
        this.renderHeader();
        return null;
    }

    /** 统一在发包前复查跨标签页可能更新的冷却 / 配额 / 下次发包时刻。 */
    private async awaitCrossTabGates(
        carNum: string,
        signal: AbortSignal
    ): Promise<'ready' | 'recheck' | 'stop'> {
        const state = inspectCrossTabGate(this.nextLaunchAt, this.timing);
        if (state.kind === 'ready') return 'ready';
        if (state.kind === 'hour-exceeded') {
            this.blockedReason = state.reason;
            return 'stop';
        }
        if (state.kind === 'cooldown') {
            const ok = await this.waitWithCountdown(state.waitMs, signal, (rem) => `限流冷却中，将在 ${formatSeconds(rem)} 后继续补查`);
            if (!ok) return 'stop';
            if (readStoredNumber(MSL_COOLDOWN_UNTIL_KEY) <= Date.now()) writeStoredNumber(MSL_COOLDOWN_UNTIL_KEY, 0);
            return 'recheck';
        }
        if (state.kind === 'minute-quota') {
            const ok = await this.waitWithCountdown(
                state.waitMs,
                signal,
                (rem) => `已达每分钟安全上限（${this.timing.maxRequestsPerMinute} 次/分），将在 ${formatSeconds(rem)} 后继续补查`
            );
            return ok ? 'recheck' : 'stop';
        }
        if (state.waitMs >= 10_000) {
            const ok = await this.waitWithCountdown(state.waitMs, signal, (rem) => `平滑限流间隔中，将在 ${formatSeconds(rem)} 后查询 ${carNum}`);
            return ok ? 'recheck' : 'stop';
        }
        await sleepAbortable(state.waitMs, signal);
        return !signal.aborted && !this.supervisor.aborted ? 'recheck' : 'stop';
    }

    private startQueue(carNums: string[]): void {
        this.stopQueue();
        if (carNums.length === 0 || this.supervisor.aborted) {
            this.renderHeader();
            return;
        }

        const controller = new AbortController();
        this.queueAbort = controller;
        this.running = true;
        const queue = [...carNums];
        this.activeQueue = queue;
        this.renderHeader();

        const runSerial = async (): Promise<void> => {
            await runMissavSavedSerialQueue({
                queue,
                signal: controller.signal,
                timing: this.timing,
                isAborted: () => this.supervisor.aborted,
                awaitGate: (carNum, sig) => this.awaitCrossTabGates(carNum, sig),
                markLaunched: () => {
                    this.nextLaunchAt = markRequestLaunched(this.currentGapMs, this.timing);
                },
                waitWithCountdown: (ms, sig, fmt) => this.waitWithCountdown(ms, sig, fmt),
                commitOutcome: (carNum, outcome) => this.commitResolvedCache(carNum, outcome),
                setSlotState: (carNum, state) => this.replaceSlotDom(carNum, state),
                setBlockedReason: (reason) => {
                    this.blockedReason = reason;
                },
                escalateGap: () => this.escalateGap(),
                decayGap: () => this.decayGap(),
                renderHeader: () => this.renderHeader()
            });
            controller.abort();
        };

        void runSerial().finally(() => {
            if (this.queueAbort === controller) {
                this.queueAbort = null;
                this.activeQueue = null;
                this.running = false;
                this.cooldownMessage = '';
            }
            if (!this.supervisor.aborted) this.renderHeader();
        });
    }

    /** 单卡重试统一复用串行限流队列：运行中提升到队头保并发 1，空闲时经 startQueue 走间隔/冷却/配额/停机保护。 */
    private retrySingle(carNum: string): void {
        if (this.supervisor.aborted) return;
        if (this.running && this.activeQueue) {
            if (this.slotStates.get(carNum)?.kind === 'loading') return;
            const existingIdx = this.activeQueue.indexOf(carNum);
            if (existingIdx > 0) this.activeQueue.splice(existingIdx, 1);
            if (existingIdx !== 0) this.activeQueue.unshift(carNum);
            this.replaceSlotDom(carNum, { kind: 'pending' });
            this.renderHeader();
            return;
        }
        this.blockedReason = '';
        this.statusPopoverOpen = false;
        this.startQueue([carNum]);
    }

    private async retryMisses(): Promise<void> {
        const targets = this.orderedCars.filter((carNum) => {
            const kind = this.slotStates.get(carNum)?.kind;
            return kind === 'miss' || kind === 'error' || kind === 'blocked' || kind === 'pending';
        });
        if (targets.length === 0) return;
        const missTargets = targets.filter((carNum) => this.cache.get(carNum)?.status === 'miss');
        if (
            missTargets.length > 0 &&
            typeof confirm === 'function' &&
            !confirm(
                `确认清理「未命中」缓存并重试？\n` +
                    `将删除 ${missTargets.length} 条「未命中」缓存记录（不会删除已命中的影片缓存），并按当前限流规则重新查询共 ${targets.length} 个条目。\n` +
                    `此操作不可撤销（已移除的未命中记录在查完前将显示为待查），是否继续？`
            )
        ) {
            return;
        }
        this.blockedReason = '';
        this.statusPopoverOpen = false;
        for (const carNum of targets) {
            if (this.cache.get(carNum)?.status === 'miss') this.cache.delete(carNum);
            this.replaceSlotDom(carNum, { kind: 'pending' });
        }
        if (missTargets.length > 0) {
            await deleteMissavSavedCacheEntries(missTargets).catch(() => undefined);
        }
        if (this.supervisor.aborted) return;
        this.startQueue(targets);
    }
}
