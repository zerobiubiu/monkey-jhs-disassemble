/**
 * 本地「MissAV 收藏清单」虚拟列表页控制器（`/about?handleMissavSaved=1`，免登录 HTTP 200 宿主）。
 *
 * 设计要点：
 * - 无分页懒加载瀑布流：启动只加载框架、元信息与本地缓存，按视口窗口（含上下 overscan）
 *   增量挂载/回收卡片 DOM（`paddingTop`/`paddingBottom` 撑开真实滚动高度），未入屏条目不渲染 DOM；
 * - 只读消费 GM 键 `jhs_missav_saved_data`，绝不写入 `vlt_inventory` 或 JavDB 服务端；
 * - 命中卡片输出原生 `.item` + `<a class="box" href="/v/<id>">`，配合 `page-context.ts`
 *   对该精确路由的 `list` 判定与 `boot.ts` 同步建容器；
 * - 打开页面自动以严格串行 + 随机间隔（默认 1–3s）+ 滚动配额（20/分、每小时不限）补查未缓存项，
 *   视口内未缓存条目优先；所有等待结束后重新核对跨标签持久化的冷却/间隔/配额。
 */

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

import type { TaskSupervisor } from '@platform/runtime/task-supervisor';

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
    computeGapMax,
    computeQuotaState,
    DEFAULT_MSL_TIMING,
    formatSeconds,
    MSL_COOLDOWN_UNTIL_KEY,
    MSL_GAP_MS_KEY,
    MSL_NEXT_LAUNCH_AT_KEY,
    randomBetween,
    randomJitter,
    readStoredNumber,
    recordRequestTimestamp,
    writeStoredNumber,
    type MissavSavedListTimingOptions
} from './missav-saved-list-rate-limit';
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
    parseListRouteParams,
    parseSingleElement,
    reconcileWindowDom,
    sleepAbortable,
    updateWaterfallStatusAndCount,
    type MissavSavedListShell
} from './missav-saved-list-window';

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

type SlotRuntimeState =
    | { kind: 'hit'; movie: JavdbListMovie }
    | { kind: 'miss' }
    | { kind: 'pending' }
    | { kind: 'loading' }
    | { kind: 'blocked'; reason: string }
    | { kind: 'error'; reason: string };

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
    private missAvBaseUrl = DEFAULT_MISSAV_ORIGIN;
    private running = false;
    private blockedReason = '';
    private cooldownMessage = '';
    private queueAbort: AbortController | null = null;
    private activeQueue: string[] | null = null;
    private nextLaunchAt = 0;
    private currentGapMs: number;
    private readonly timing: MissavSavedListTimingOptions;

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
    }

    async start(initialIndex: MissavSavedIndex | null): Promise<void> {
        this.shell = ensureMissavSavedListShell();
        if (!this.shell) return;

        this.sort = parseListRouteParams().sort;
        this.missAvBaseUrl = this.getMissAvBaseUrl() || DEFAULT_MISSAV_ORIGIN;
        this.index = initialIndex;
        // 先注册离屏全量元信息提供器，确保各筛选栏读取到全量集合而非仅视口窗口
        this.filterIndex.install();

        this.bindEvents();
        try {
            this.cache = await loadAllMissavSavedCache();
        } catch {
            this.cache = new Map();
        }
        if (this.supervisor.aborted) return;

        const base = getOrderedMissavSavedCarNums(this.index);
        this.orderedCars = this.sort === 'code' ? [...base].sort() : base;
        await this.filterIndex.loadExternalMetadata(this.orderedCars);
        if (this.supervisor.aborted) return;

        this.rebuildView(true);
    }

    /** 收到跨站 GM 快照更新时刷新数据，仅在未运行且未硬停机时自动继续补查。 */
    updateIndex(next: MissavSavedIndex | null): void {
        if (!this.shell) return;
        this.index = next;
        this.missAvBaseUrl = this.getMissAvBaseUrl() || DEFAULT_MISSAV_ORIGIN;
        this.rebuildView(!this.running && !this.blockedReason);
    }

    destroy(): void {
        if (this.scrollRafId !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(this.scrollRafId);
            this.scrollRafId = null;
        }
        this.stopQueue();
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
                this.stopQueue();
                this.renderHeader();
            } else if (action === 'resume') {
                this.blockedReason = '';
                this.startQueue(this.getPrioritizedPendingCars());
            } else if (action === 'retry-miss') {
                void this.retryMisses();
            }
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
        const base = getOrderedMissavSavedCarNums(this.index);
        this.orderedCars = this.sort === 'code' ? [...base].sort() : base;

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
        if (autoStartQueue && toQuery.length > 0 && !this.blockedReason) {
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
    }

    private renderHeader(): void {
        if (!this.shell) return;
        let hitCount = 0;
        let missCount = 0;
        let pendingCount = 0;
        let errorCount = 0;
        for (const carNum of this.filteredCars) {
            const state = this.slotStates.get(carNum);
            if (!state) pendingCount++;
            else if (state.kind === 'hit') hitCount++;
            else if (state.kind === 'miss') missCount++;
            else if (state.kind === 'error' || state.kind === 'blocked') errorCount++;
            else pendingCount++;
        }
        const hasOrderMetadata = Boolean(this.index?.order && this.index.order.length > 0);
        const gapMaxMs = computeGapMax(this.currentGapMs, this.timing);
        const quota = computeQuotaState(this.timing);
        const rangeText =
            gapMaxMs > this.currentGapMs
                ? `${Math.round(this.currentGapMs / 1000)}–${Math.round(gapMaxMs / 1000)}s`
                : `${(this.currentGapMs / 1000).toFixed(1)}s`;
        const quotaParts: string[] = [];
        if (this.timing.maxRequestsPerMinute > 0) {
            quotaParts.push(`近1分 ${quota.inLastMinute}/${this.timing.maxRequestsPerMinute}`);
        }
        if (this.timing.maxRequestsPerHour > 0) {
            quotaParts.push(`近1时 ${quota.inLastHour}/${this.timing.maxRequestsPerHour}`);
        }
        this.shell.header.innerHTML = missavSavedListHeaderHtml({
            totalCars: this.filteredCars.length,
            renderedCount: Math.max(0, this.windowEnd - this.windowStart),
            hitCount,
            missCount,
            pendingCount,
            errorCount,
            running: this.running,
            blockedReason: this.blockedReason,
            cooldownMessage: this.cooldownMessage || undefined,
            paceLabel: [`串行 · 随机 ${rangeText}`, ...quotaParts].join(' · '),
            sort: this.sort,
            hasOrderMetadata,
            hasSnapshot: Boolean(this.index && this.index.ready)
        });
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
        this.currentGapMs = Math.min(
            this.timing.maxGapMs,
            Math.max(this.timing.baseGapMs, Math.round(this.currentGapMs * 1.8))
        );
        writeStoredNumber(MSL_GAP_MS_KEY, this.currentGapMs);
    }

    private decayGap(): void {
        const next = Math.max(this.timing.baseGapMs, Math.round(this.currentGapMs * 0.85));
        if (next < this.currentGapMs) {
            this.currentGapMs = next;
            writeStoredNumber(MSL_GAP_MS_KEY, this.currentGapMs);
        }
    }

    /** 统一在发包前复查跨标签页可能更新的冷却 / 配额 / 下次发包时刻。 */
    private async awaitCrossTabGates(
        carNum: string,
        signal: AbortSignal
    ): Promise<'ready' | 'recheck' | 'stop'> {
        const storedCooldown = readStoredNumber(MSL_COOLDOWN_UNTIL_KEY);
        const cooldownRemaining = storedCooldown - Date.now();
        if (cooldownRemaining > 0) {
            const ok = await this.waitWithCountdown(
                cooldownRemaining,
                signal,
                (rem) => `限流冷却中，将在 ${formatSeconds(rem)} 后继续补查`
            );
            if (!ok) return 'stop';
            // 仅当冷却确实已到期时才清零，防止覆盖另一标签页新写入的冷却窗口
            if (readStoredNumber(MSL_COOLDOWN_UNTIL_KEY) <= Date.now()) {
                writeStoredNumber(MSL_COOLDOWN_UNTIL_KEY, 0);
            }
            return 'recheck';
        }
        if (storedCooldown > 0) writeStoredNumber(MSL_COOLDOWN_UNTIL_KEY, 0);

        const quota = computeQuotaState(this.timing);
        if (quota.hourExceeded) {
            this.blockedReason = `已达每小时安全配额（${quota.inLastHour}/${this.timing.maxRequestsPerHour} 次），已自动停止以保护账号`;
            return 'stop';
        }
        if (quota.minuteWaitMs > 0) {
            const waitQuotaMs = quota.minuteWaitMs + randomJitter(Math.min(2000, this.timing.maxGapMs));
            const ok = await this.waitWithCountdown(
                waitQuotaMs,
                signal,
                (rem) =>
                    `已达每分钟安全上限（${this.timing.maxRequestsPerMinute} 次/分），将在 ${formatSeconds(rem)} 后继续补查`
            );
            return ok ? 'recheck' : 'stop';
        }

        const waitMs = Math.max(this.nextLaunchAt, readStoredNumber(MSL_NEXT_LAUNCH_AT_KEY)) - Date.now();
        if (waitMs > 0) {
            // 常规短间隔（<10s，如默认 1–3s）静默等待，避免每 2 秒显隐「限流保护」横幅闪烁并顶动下方瀑布流
            if (waitMs >= 10_000) {
                const ok = await this.waitWithCountdown(
                    waitMs,
                    signal,
                    (rem) => `平滑限流间隔中，将在 ${formatSeconds(rem)} 后查询 ${carNum}`
                );
                return ok ? 'recheck' : 'stop';
            }
            await sleepAbortable(waitMs, signal);
            return !signal.aborted && !this.supervisor.aborted ? 'recheck' : 'stop';
        }
        return 'ready';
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

        const rateLimitAttempts = new Map<string, number>();
        const errorAttempts = new Map<string, number>();
        let consecutiveRateLimits = 0;
        let consecutiveSuccesses = 0;

        const runSerial = async (): Promise<void> => {
            while (!controller.signal.aborted && !this.supervisor.aborted) {
                const carNum = queue.shift();
                if (!carNum) break;

                const gate = await this.awaitCrossTabGates(carNum, controller.signal);
                if (gate === 'recheck') {
                    queue.unshift(carNum);
                    continue;
                }
                if (gate === 'stop') {
                    queue.unshift(carNum);
                    controller.abort();
                    break;
                }

                this.replaceSlotDom(carNum, { kind: 'loading' });
                this.renderHeader();
                recordRequestTimestamp();
                const gapMaxMs = computeGapMax(this.currentGapMs, this.timing);
                this.nextLaunchAt = Date.now() + randomBetween(this.currentGapMs, gapMaxMs);
                writeStoredNumber(MSL_NEXT_LAUNCH_AT_KEY, this.nextLaunchAt);

                const outcome = await searchJavdbByCarNum(carNum, controller.signal);
                if (controller.signal.aborted || this.supervisor.aborted) break;

                if (outcome.status === 'hit' || outcome.status === 'miss') {
                    this.commitResolvedCache(carNum, outcome);
                    consecutiveRateLimits = 0;
                    consecutiveSuccesses++;
                    if (consecutiveSuccesses >= this.timing.recoveryStreak) {
                        consecutiveSuccesses = 0;
                        this.decayGap();
                    }
                    this.renderHeader();
                    continue;
                }

                if (outcome.status === 'rate-limited') {
                    consecutiveSuccesses = 0;
                    consecutiveRateLimits++;
                    this.escalateGap();
                    if (
                        outcome.retryAfterMs !== undefined &&
                        outcome.retryAfterMs > this.timing.maxRetryAfterMs
                    ) {
                        this.blockedReason = `${outcome.reason}（服务端要求等待 ${formatSeconds(outcome.retryAfterMs)}，已停止自动重试）`;
                        writeStoredNumber(MSL_COOLDOWN_UNTIL_KEY, Date.now() + outcome.retryAfterMs);
                        this.replaceSlotDom(carNum, { kind: 'blocked', reason: this.blockedReason });
                        controller.abort();
                        break;
                    }
                    const attempt = (rateLimitAttempts.get(carNum) ?? 0) + 1;
                    rateLimitAttempts.set(carNum, attempt);
                    if (
                        attempt > this.timing.rateLimitBackoffMs.length ||
                        consecutiveRateLimits >= this.timing.maxConsecutiveRateLimits
                    ) {
                        const cooldown = this.timing.stopCooldownMs;
                        writeStoredNumber(MSL_COOLDOWN_UNTIL_KEY, Date.now() + cooldown);
                        this.blockedReason = `连续触发限流（${outcome.reason}），已自动停机并进入 ${formatSeconds(cooldown)} 冷却保护`;
                        this.replaceSlotDom(carNum, { kind: 'blocked', reason: this.blockedReason });
                        controller.abort();
                        break;
                    }
                    const baseBackoff =
                        outcome.retryAfterMs !== undefined
                            ? Math.max(this.timing.minRetryAfterMs, outcome.retryAfterMs)
                            : (this.timing.rateLimitBackoffMs[attempt - 1] ?? 60_000);
                    const waitBackoffMs =
                        Math.min(this.timing.maxRetryAfterMs, baseBackoff) +
                        randomJitter(this.timing.rateLimitJitterMs);
                    writeStoredNumber(MSL_COOLDOWN_UNTIL_KEY, Date.now() + waitBackoffMs);
                    this.replaceSlotDom(carNum, {
                        kind: 'error',
                        reason: `${outcome.reason}，等待 ${formatSeconds(waitBackoffMs)} 后重试（${attempt}/${this.timing.rateLimitBackoffMs.length}）`
                    });
                    const ok = await this.waitWithCountdown(
                        waitBackoffMs,
                        controller.signal,
                        (rem) =>
                            `命中 ${outcome.reason}，将在 ${formatSeconds(rem)} 后自动重试 ${carNum}（第 ${attempt}/${this.timing.rateLimitBackoffMs.length} 次）· 间隔已拉大`
                    );
                    if (!ok) {
                        queue.unshift(carNum);
                        break;
                    }
                    if (readStoredNumber(MSL_COOLDOWN_UNTIL_KEY) <= Date.now()) {
                        writeStoredNumber(MSL_COOLDOWN_UNTIL_KEY, 0);
                    }
                    queue.unshift(carNum);
                    continue;
                }

                if (outcome.status === 'blocked') {
                    this.blockedReason = outcome.reason;
                    this.replaceSlotDom(carNum, { kind: 'blocked', reason: outcome.reason });
                    controller.abort();
                    break;
                }

                const errAttempt = (errorAttempts.get(carNum) ?? 0) + 1;
                errorAttempts.set(carNum, errAttempt);
                if (errAttempt <= this.timing.errorBackoffMs.length) {
                    const retryWaitMs =
                        (this.timing.errorBackoffMs[errAttempt - 1] ?? 15_000) +
                        randomJitter(Math.min(5000, this.timing.rateLimitJitterMs));
                    this.replaceSlotDom(carNum, {
                        kind: 'error',
                        reason: `${outcome.reason}，${formatSeconds(retryWaitMs)} 后重试（${errAttempt}/${this.timing.errorBackoffMs.length}）`
                    });
                    const ok = await this.waitWithCountdown(
                        retryWaitMs,
                        controller.signal,
                        (rem) =>
                            `${carNum} 请求异常，将在 ${formatSeconds(rem)} 后自动重试（第 ${errAttempt}/${this.timing.errorBackoffMs.length} 次）`
                    );
                    if (!ok) {
                        queue.unshift(carNum);
                        break;
                    }
                    queue.unshift(carNum);
                    continue;
                }
                this.replaceSlotDom(carNum, { kind: 'error', reason: outcome.reason });
                this.renderHeader();
            }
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
