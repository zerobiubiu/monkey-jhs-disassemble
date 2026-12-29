/**
 * MissavStatusTagPlugin —— missav 端状态标签渲染插件。
 *
 * 来源：archetype/missavStatusTag.user.js（895 行）。
 * 原架构从后端服务器增量拉取数据到本地 IndexedDB，在 missav 页面渲染状态标签。
 * 现改为从 GM 存储实时消费数据（两层监听）：
 *
 * 1. 增量监听（实时）：GM_addValueChangeListener('jhs_car_status_delta')
 *    javdb 端每次 saveCar/removeCar 时触发，载荷几十字节不压缩，
 *    missav 端收到后直接 upsert/delete 本地 IndexedDB + 刷新标签，毫秒级。
 *
 * 2. 全量监听（兜底）：GM_addValueChangeListener('jhs_car_status_data')
 *    javdb 端页面加载时触发，载荷 ~600KB gzip+base64，
 *    missav 端收到后解压 + 全量 upsert + 刷新标签。
 *
 * 页面加载时先读 GM 存储中的全量数据初始化本地 IndexedDB，之后增量实时更新。
 */

import { KeyedQueue, clearIntent, readPendingIntents, cleanStaleIntents
} from '@platform/sync/index';
import { TaskSupervisor } from '@platform/runtime/task-supervisor';
import { isMissavSavedPage, isVideoDetailPath } from '@platform/site/missav-paths';

import { BasePlugin } from '@plugins/base-plugin';
import {
    consumeVltLists as consumeVltListsImpl,
    applyVltLists as applyVltListsImpl,
    consumeDeltaJournal as consumeDeltaJournalImpl,
    consumeFull as consumeFullImpl,
    applyDelta as applyDeltaImpl,
    applyFull as applyFullImpl,
    shouldApply as shouldApplyImpl,
    markApplied as markAppliedImpl
} from '@plugins/car-status-sync/missav-status-consume';
import { registerMissavSyncMenus } from '@plugins/car-status-sync/missav-sync-menus';
import type { ApplyDeltaOptions, MissavConsumeHost } from '@plugins/car-status-sync/missav-status-consume';
import {
    GM_KEY_CAR_STATUS_DATA, GM_KEY_CAR_STATUS_DELTA, GM_KEY_CAR_STATUS_REVISION, LOG_PREFIX_MISSAV, type CarStatusDeltaPayload, type CarStatusSyncKind, type CarStatusPayload
} from '@plugins/car-status-sync/domain/car-status-config';
import { queryLocalCars } from '@plugins/car-status-sync/car-status-db';
import { renderBadges, isVideoPage } from '@plugins/car-status-sync/missav-renderer';
import { extractCardIdentity, renderCardMeta } from '@plugins/car-status-sync/missav-card-meta';
import { createLogger } from '@plugins/car-status-sync/car-status-logger';
import {
    GM_KEY_VLT_SYNC_DATA,
    type MissavVltListMeta,
    type MissavVltSyncPayload
} from '@plugins/car-status-sync/vlt-sync-protocol';
import { queryMissavVltLists } from '@plugins/car-status-sync/missav-vlt-db';
import { queryMissavSaved } from '@plugins/car-status-sync/missav-saved-db';
import { publishMissavSavedFromLocalDB } from '@plugins/car-status-sync/missav-saved-protocol';
import {
    observeDetailSaveButton,
    reconcileCurrentSavedPage,
    subscribeMissavSavedEvent,
    syncAllMissavSavedPages
} from '@plugins/car-status-sync/missav-saved-sync';

import missavCardMetaCssRaw from '@styles/car-status-sync/missav-card-meta.css?raw';

const { info: logInfo, ok: logOk, warn: logWarn, err: logErr } = createLogger(LOG_PREFIX_MISSAV);

export class MissavStatusTagPlugin extends BasePlugin implements MissavConsumeHost {
    /** 串行消费全量和增量，避免两类 IDB 写入交错（键控串行队列，doc/195）。 */
    readonly consumeQueue = new KeyedQueue();
    /** 统一生命周期管理（广播订阅、详情收藏按钮观察、页面监听清理）。 */
    private supervisor = new TaskSupervisor();
    /** 卡片新增观察器（destroy 时断开；复检 r2 P2）。 */
    private cardObserver: MutationObserver | null = null;
    /** 卡片处理防抖定时器（destroy 时清理）。 */
    private cardDebounceTimer: ReturnType<typeof setTimeout> | null = null;
    /** 当前页面实例已应用的最高车辆状态修订号。 */
    lastAppliedRevision = -1;
    lastAppliedKind: CarStatusSyncKind | null = null;
    /** 当前页面实例已应用的最高 JavDB 清单修订号。 */
    lastAppliedVltRevision = -1;

    getName(): string {
        return 'MissavStatusTagPlugin';
    }

    async initCss(): Promise<string> {
        return missavCardMetaCssRaw;
    }

    /** 重置内存水位线（强制重新同步菜单调用）。 */
    resetAppliedWatermarks(): void {
        this.lastAppliedRevision = -1;
        this.lastAppliedKind = 'delta';
        this.lastAppliedVltRevision = -1;
    }

    /** 读取内存水位线（诊断菜单调用）。 */
    getAppliedWatermarks(): {
        lastAppliedRevision: number;
        lastAppliedKind: CarStatusSyncKind | null;
        lastAppliedVltRevision: number;
    } {
        return {
            lastAppliedRevision: this.lastAppliedRevision,
            lastAppliedKind: this.lastAppliedKind,
            lastAppliedVltRevision: this.lastAppliedVltRevision
        };
    }

    destroy(): void {
        this.cardObserver?.disconnect();
        this.cardObserver = null;
        if (this.cardDebounceTimer) {
            clearTimeout(this.cardDebounceTimer);
            this.cardDebounceTimer = null;
        }
        this.supervisor.abort();
    }

    async handle(): Promise<void> {
        logInfo('脚本启动', `页面类型: ${isVideoPage() ? '视频播放页' : '列表页'}`);

        // 菜单与页内补齐收藏快捷方式监听已拆到 missav-sync-menus（P1-5）
        registerMissavSyncMenus(this, this.supervisor.signal);

        // 2) 注册增量变更监听（实时，不锁不冷却）
        try {
            GM_addValueChangeListener(
                GM_KEY_CAR_STATUS_DELTA,
                (_key: string, _oldValue: unknown, newValue: unknown, remote: boolean) => {
                    if (remote && newValue) {
                        void this.consumeDeltaJournal(newValue);
                    }
                }
            );
            logOk('已注册增量变更监听');
        } catch {
            logWarn('GM_addValueChangeListener 不可用');
        }

        // 3) 注册全量数据监听（兜底）
        try {
            GM_addValueChangeListener(
                GM_KEY_CAR_STATUS_DATA,
                (_key: string, _oldValue: unknown, newValue: unknown, remote: boolean) => {
                    if (remote && newValue) {
                        logInfo('收到 javdb 端全量数据通知');
                        void this.consumeFull(newValue as CarStatusPayload);
                    }
                }
            );
        } catch {
            /* ignore */
        }

        // 3.5) 注册 JavDB 归属清单跨站监听（实时更新卡片底部清单标签）
        try {
            GM_addValueChangeListener(
                GM_KEY_VLT_SYNC_DATA,
                (_key: string, _oldValue: unknown, newValue: unknown, remote: boolean) => {
                    if (remote && newValue) {
                        logInfo('收到 javdb 端归属清单通知');
                        void this.consumeVltLists(newValue as MissavVltSyncPayload);
                    }
                }
            );
        } catch {
            /* ignore */
        }

        // 3.6) 监听 MissAV 原生收藏跨帧/跨标签页广播（iframe 详情页点收藏 → 父窗口列表卡片秒级刷新）
        subscribeMissavSavedEvent(() => {
            void this.processAll();
        }, this.supervisor.signal);

        // 3.7) 同窗口事件（手动同步按钮 / 收藏页校对后刷新当前页）
        this.supervisor.addEventListener(document, 'jhs-missav-saved-local-sync', () => {
            void this.processAll();
        });

        // 3.8) 详情页（含 iframe 预览弹窗！）监听原生收藏按钮；收藏页（/{lang}/saved）自动校对当前页
        if (isVideoPage() || isVideoDetailPath(window.location.pathname)) {
            observeDetailSaveButton(this.supervisor, () => {
                void this.processAll();
            });
        } else if (isMissavSavedPage(window.location.pathname)) {
            void reconcileCurrentSavedPage().then(() => this.processAll());
        }

        // 4) 先启动渲染（用 IDB 已有数据立即渲染首屏，不阻塞于全量/增量消费）
        this.observeAndProcess();

        // 5) 页面加载时读取当前 GM 存储全量数据与归属清单初始化
        //    状态消费（consume）与清单消费（vlt-consume）使用不同队列键，可安全并发
        await Promise.all([
            (async () => {
                await this.consumeFull(undefined);
                await this.consumeDeltaJournal(GM_getValue(GM_KEY_CAR_STATUS_DELTA));
            })(),
            this.consumeVltLists(undefined)
        ]);

        // 5.5) 消费验证：对比 GM 存储最新修订号与 IDB 水位线
        try {
            const gmRevision = GM_getValue(GM_KEY_CAR_STATUS_REVISION, 0) as number;
            if (typeof gmRevision === 'number' && gmRevision > 0 && this.lastAppliedRevision < gmRevision) {
                logWarn('消费验证：IDB 水位线落后于 GM 修订号', `idb=${this.lastAppliedRevision} gm=${gmRevision}，尝试补消费`);
                // 补消费一次 journal（可能是初始化消费时被修订号门控拒绝的条目）
                await this.consumeDeltaJournal(GM_getValue(GM_KEY_CAR_STATUS_DELTA));
            }
        } catch {
            /* 验证失败不阻塞启动 */
        }

        // 5.6) 意图日志恢复：处理上次未完成消费的载荷（doc/195）
        const pending = readPendingIntents();
        if (pending.length > 0) {
            logInfo('恢复未完成消费', `${pending.length} 条待处理意图`);
            for (const intent of pending) {
                if (intent.type === 'delta') {
                    const journal = GM_getValue(GM_KEY_CAR_STATUS_DELTA);
                    await this.consumeDeltaJournal(journal);
                }
                // full 类型：consumeFull 已在步骤 4 执行，只需清理过期意图
                clearIntent(intent.revision);
            }
        }
        cleanStaleIntents();

        // 5.7) 老用户升级补发：GM 快照缺失或落后于本地收藏库时补发一次，供 JavDB 消费。
        void publishMissavSavedFromLocalDB({ onlyIfMissingOrStale: true }).catch((err: unknown) => {
            logWarn('启动补发 MissAV 收藏快照失败', err instanceof Error ? err.message : String(err));
        });
    }

    /**
     * 全量处理：并发从本地 IndexedDB 查出 JavDB 状态、JavDB 归属清单与 MissAV 原生收藏，
     * 然后渲染页面全部区域（即使车辆状态为空，仍渲染底部清单与 MissAV 收藏区）。
     */
    async processAll(): Promise<void> {
        try {
            const allCarNums = new Set<string>();
            const allSlugs = new Set<string>();
            const allThumbs = document.querySelectorAll<HTMLElement>('.thumbnail.group');
            for (const thumb of allThumbs) {
                const identity = extractCardIdentity(thumb);
                if (!identity) continue;
                if (identity.carNum) allCarNums.add(identity.carNum);
                if (identity.slug) allSlugs.add(identity.slug);
            }

            if (allCarNums.size === 0 && allSlugs.size === 0) return;

            const carNumArr = Array.from(allCarNums);
            const slugArr = Array.from(allSlugs);
            const [carMap, vltMap, savedSet] = await Promise.all([
                queryLocalCars(carNumArr),
                queryMissavVltLists(carNumArr),
                queryMissavSaved(slugArr)
            ]);

            this.processPage(carMap, vltMap, savedSet);
        } catch (err: unknown) {
            logErr('处理页面失败', err instanceof Error ? err.message : String(err));
        }
    }

    /**
     * 按页面类型分发渲染（视频播放页分区 / 列表页全页）。
     */
    processPage(
        carMap: Map<string, { status: string; url: string; score?: number }>,
        vltMap: Map<string, MissavVltListMeta[]>,
        savedSet: Set<string>
    ): void {
        if (isVideoPage()) {
            this.processVideoPage(carMap, vltMap, savedSet);
        } else {
            this.processListPage(carMap, vltMap, savedSet);
        }
    }

    /**
     * 处理视频播放页：底部推荐网格 + 侧边推荐列表。
     */
    processVideoPage(
        carMap: Map<string, { status: string; url: string; score?: number }>,
        vltMap: Map<string, MissavVltListMeta[]>,
        savedSet: Set<string>
    ): void {
        const bottomGrid = document.querySelector<HTMLElement>(
            'body > div:nth-child(3) > div.sm\\:container.mx-auto.px-4.content-without-search.pb-12 > div > div.flex-1.order-first > div.relative.overflow-hidden > div.grid.grid-cols-2.md\\:grid-cols-3.xl\\:grid-cols-4.gap-5'
        );
        if (bottomGrid) {
            void this.queryAndRender(bottomGrid, carMap, vltMap, savedSet, '视频页-底部推荐');
        }

        const sideContainer = document.querySelector<HTMLElement>(
            'body > div:nth-child(3) > div.sm\\:container.mx-auto.px-4.content-without-search.pb-12 > div > div.hidden.lg\\:flex.h-full.ml-6.order-last > div'
        );
        if (sideContainer) {
            void this.queryAndRender(sideContainer, carMap, vltMap, savedSet, '视频页-侧边推荐');
        }

        // 兜底：精确选择器均未命中时（missav 改版），用 document.body 全页扫描
        if (!bottomGrid && !sideContainer) {
            logWarn('视频页选择器未命中，回退到全页扫描');
            void this.queryAndRender(document.body, carMap, vltMap, savedSet, '视频页-兜底全页');
        }
    }

    /**
     * 处理列表页：视频卡片网格。
     */
    processListPage(
        carMap: Map<string, { status: string; url: string }>,
        vltMap: Map<string, MissavVltListMeta[]>,
        savedSet: Set<string>
    ): void {
        void this.queryAndRender(document.body, carMap, vltMap, savedSet, '列表页');
    }

    /**
     * 统一的"查询 + 渲染"流程：右上角 JavDB 状态徽标 + 底部独立信息区（MissAV 收藏 + JavDB 归属清单）。
     */
    async queryAndRender(
        container: HTMLElement | null,
        existingMap: Map<string, { status: string; url: string }> | null,
        existingVltMap: Map<string, MissavVltListMeta[]> | null,
        existingSavedSet: Set<string> | null,
        label: string
    ): Promise<void> {
        if (!container) return;

        let map = existingMap;
        let vltMap = existingVltMap;
        let savedSet = existingSavedSet;

        if (!map || !vltMap || !savedSet) {
            const carNums = new Set<string>();
            const slugs = new Set<string>();
            const thumbs = container.querySelectorAll<HTMLElement>('.thumbnail.group');
            for (const thumb of thumbs) {
                const identity = extractCardIdentity(thumb);
                if (!identity) continue;
                if (identity.carNum) carNums.add(identity.carNum);
                if (identity.slug) slugs.add(identity.slug);
            }
            if (carNums.size === 0 && slugs.size === 0) return;
            const carNumArr = Array.from(carNums);
            const slugArr = Array.from(slugs);
            const [queriedCars, queriedVlt, queriedSaved] = await Promise.all([
                map ? Promise.resolve(map) : queryLocalCars(carNumArr),
                vltMap ? Promise.resolve(vltMap) : queryMissavVltLists(carNumArr),
                savedSet ? Promise.resolve(savedSet) : queryMissavSaved(slugArr)
            ]);
            map = queriedCars;
            vltMap = queriedVlt;
            savedSet = queriedSaved;
        }

        // 即使 map 为空也执行渲染：跨站删除后需要移除残留徽标（doc/81 P1-15）。
        const badgeRes = renderBadges(container, map);
        const metaRes = renderCardMeta(container, vltMap, savedSet);

        if (badgeRes.total > 0 || metaRes.updated > 0) {
            const cumulativeMatched = container.querySelectorAll('.missav-status-tag').length;
            const totalThumbs = container.querySelectorAll('.thumbnail.group').length;
            logInfo(
                '渲染标签',
                `${label}: 状态+${badgeRes.matched}（累计 ${cumulativeMatched}/${totalThumbs}）| 清单命中 ${metaRes.vltMatched} | MissAV收藏命中 ${metaRes.savedMatched}`
            );
        }
    }

    async consumeVltLists(payload?: MissavVltSyncPayload): Promise<void> {
    return consumeVltListsImpl(this, payload);
    }

    async applyVltLists(payload?: MissavVltSyncPayload): Promise<void> {
    return applyVltListsImpl(this, payload);
    }

    /** 菜单手动触发同步 MissAV 原生收藏并提示结果（单条进度 Toast 实时刷新页数）。 */
    async triggerManualSavedSync(): Promise<void> {
        const startedAt = Date.now();
        const progressToast = show.info('正在同步 MissAV 收藏列表...', {
            duration: 300_000,
            close: false
        });
        try {
            const res = await syncAllMissavSavedPages((progress) => {
                progressToast.toastElement.textContent = progress.totalPages
                    ? `正在同步 MissAV 收藏... ${progress.page}/${progress.totalPages} 页（${progress.collected} 部）`
                    : `正在同步 MissAV 收藏... 第 ${progress.page} 页（${progress.collected} 部）`;
            });
            if (res.ok) {
                await this.processAll();
                const sec = ((Date.now() - startedAt) / 1000).toFixed(1);
                show.ok(`MissAV 收藏同步完成：共 ${res.total} 部（${res.pages} 页，耗时 ${sec}s）`);
            } else {
                show.error(res.message);
            }
        } finally {
            progressToast?.closeShow?.();
        }
    }

    /**
     * 使用 MutationObserver 监听 DOM 变化，在 Alpine.js 渲染完成后自动处理。
     * 来源：missavStatusTag.user.js L727-792 observeAndProcess。
     */
    observeAndProcess(): void {
        let retries = 0;
        const maxRetries = 30;
        const tryProcess = (): void => {
            const thumbItems = document.querySelectorAll('.thumbnail.group');
            if (thumbItems.length > 0) {
                this.processAll();
                return;
            }
            retries++;
            if (retries < maxRetries) {
                setTimeout(tryProcess, 500);
            }
        };

        // 立即尝试一次：DOM 已就绪时零延迟渲染；未就绪由内部 500ms 重试链接管
        tryProcess();

        this.cardObserver?.disconnect();
        const observer = new MutationObserver((mutations: MutationRecord[]) => {
            let hasNewThumbnails = false;
            for (const mutation of mutations) {
                if (mutation.type === 'childList') {
                    for (const node of mutation.addedNodes) {
                        if (node.nodeType !== Node.ELEMENT_NODE) continue;
                        const el = node as HTMLElement;
                        if (
                            el.matches?.('.thumbnail.group') ||
                            el.querySelector?.('.thumbnail.group')
                        ) {
                            hasNewThumbnails = true;
                            break;
                        }
                    }
                }
                if (
                    mutation.type === 'attributes' &&
                    (mutation.attributeName === 'alt' || mutation.attributeName === 'href')
                ) {
                    const target = mutation.target as HTMLElement;
                    if (
                        (target.matches?.('a[alt]') || target.matches?.('a[href]')) &&
                        target.closest?.('.thumbnail.group')
                    ) {
                        hasNewThumbnails = true;
                    }
                }
                if (hasNewThumbnails) break;
            }
            if (hasNewThumbnails) {
                if (this.cardDebounceTimer) clearTimeout(this.cardDebounceTimer);
                this.cardDebounceTimer = setTimeout(() => {
                    this.cardDebounceTimer = null;
                    this.processAll();
                }, 300);
            }
        });

        this.cardObserver = observer;
        observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['alt', 'href']
        });
    }
    async consumeDeltaJournal(value: unknown): Promise<void> {
    return consumeDeltaJournalImpl(this, value);
    }

    async consumeFull(payload?: CarStatusPayload): Promise<void> {
    return consumeFullImpl(this, payload);
    }

    async applyDelta(delta: CarStatusDeltaPayload, options?: ApplyDeltaOptions): Promise<void> {
    return applyDeltaImpl(this, delta, options);
    }

    async applyFull(payload?: CarStatusPayload): Promise<void> {
    return applyFullImpl(this, payload);
    }

    shouldApply(revision: number, kind: CarStatusSyncKind): boolean {
    return shouldApplyImpl(this, revision, kind);
    }

    markApplied(revision: number, kind: CarStatusSyncKind): void {
        markAppliedImpl(this, revision, kind);
    }

}

