/**
 * JavdbMissavSavedPlugin —— JavDB 列表侧 MissAV 原生收藏展示与筛选插件。
 *
 * 数据源：Wave 1 的 MissAV 收藏反向镜像（GM 键 `jhs_missav_saved_data`），
 * 只读消费，不写任何 MissAV 数据。
 *
 * 职责：
 * 1. 列表/首页：为现有与新增卡片渲染 MissAV 收藏心形角标，挂载第五栏筛选，监听瀑布流
 *    新增卡片与每周推荐浮层卡片变化；
 * 2. 跨站实时更新：订阅 GM 收藏快照变更，收到新快照后即时刷新卡片与筛选栏。
 *
 * 详情页不展示 MissAV 收藏状态（`pageTypes` 不含 `detail`，`handle()` 亦按列表语境早退）。
 *
 * 生命期：全部计时器/observer/事件监听/GM 订阅统一由 `TaskSupervisor` 托管，
 * `destroy()` 一次性释放。
 */

import { WEEKLY_RECOMMEND_ITEMS_EVENT } from '@constants/weekly-recommend';

import {
    isVideoListContext,
    type PageType,
    type SiteType
} from '@platform/runtime/page-context';
import { TaskSupervisor } from '@platform/runtime/task-supervisor';
import { siteSelector } from '@platform/site/selectors';

import { BasePlugin } from '@plugins/base-plugin';
import {
    readMissavSavedIndexFromGM,
    subscribeMissavSavedGMChanges,
    type MissavSavedIndex
} from '@plugins/car-status-sync/missav-saved-protocol';

import {
    DEFAULT_MISSAV_ORIGIN,
    buildMissavVideoUrl
} from '@components/car-status-sync/javdb-missav-saved';

import { applyMissavSavedIndex } from './javdb-missav-saved-render';
import { refreshMissavSavedFilterBar } from './javdb-missav-saved-filter';

import javdbMissavSavedCssRaw from '@styles/car-status-sync/javdb-missav-saved.css?raw';

/** 可跳转的卡片徽标选择器（只认带 slug 的节点）。 */
const MISSAV_LINK_SELECTOR = '.jhs-javdb-missav-cover-badge[data-missav-slug]';
/** 卡片渲染合批延迟（毫秒）。 */
const CARD_RENDER_DELAY_MS = 80;

/** JavDB 侧 MissAV 收藏展示/筛选插件。 */
export class JavdbMissavSavedPlugin extends BasePlugin {
    /** 统一生命周期管理。 */
    private supervisor = new TaskSupervisor();
    /** 当前收藏索引（GM 变更时替换）。 */
    private index: MissavSavedIndex | null = null;
    /** 卡片渲染合批标记。 */
    private cardRenderPending = false;
    /** MissAV 站点基础地址（设置项 `missAvUrl`，异步读取失败回退默认）。 */
    private missAvBaseUrl = DEFAULT_MISSAV_ORIGIN;

    /** @returns 插件名 */
    getName(): string {
        return 'JavdbMissavSavedPlugin';
    }

    /** 仅 JavDB 站点。 */
    get sites(): SiteType[] {
        return ['javdb'];
    }

    /** 列表页 / 首页（详情页不展示 MissAV 收藏状态）。 */
    get pageTypes(): PageType[] {
        return ['list', 'home'];
    }

    /** @returns javdb-missav-saved.css 全文 */
    async initCss(): Promise<string> {
        return javdbMissavSavedCssRaw;
    }

    /** 释放全部 observer / 计时器 / 事件监听 / GM 订阅。 */
    destroy(): void {
        this.supervisor.abort();
    }

    /** 主处理：仅列表语境；订阅变更 → 首次读取（按修订号门控）→ 首轮渲染 → 接线观察器。 */
    async handle(): Promise<void> {
        if (!isVideoListContext()) return;

        // 先订阅再读取：初始化读取是异步的，期间 GM 变更不会被漏收。
        // `appliedRevision` 记录已应用到 UI 的修订号，较旧的首次读取结果直接丢弃。
        let appliedRevision = -1;
        subscribeMissavSavedGMChanges(
            (next) => {
                // 订阅只在快照就绪时回调；null 没有修订号可比较，保持当前 UI。
                if (!next || next.revision <= appliedRevision) return;
                appliedRevision = next.revision;
                this.index = next;
                applyMissavSavedIndex(next);
            },
            this.supervisor.signal
        );

        this.bindMissavBadgeLinks();
        // 设置项读取与首轮 GM 快照并发：避免 `storageManager.getSetting` 串行阻塞快照读取，
        // 同时保证 `handle()` resolve 时 `missAvBaseUrl` 已就绪（徽标点击即可用正确基址）。
        const [, initialIndex] = await Promise.all([
            this.loadMissavBaseUrl(),
            readMissavSavedIndexFromGM()
        ]);
        if (this.supervisor.aborted) return;

        const initialRevision = initialIndex?.revision ?? -1;
        // 订阅已推送更高修订号时忽略这次较旧的读取；读取为空且尚无更新时仍需应用空索引。
        if (initialRevision > appliedRevision || appliedRevision < 0) {
            appliedRevision = initialRevision;
            this.index = initialIndex;
            applyMissavSavedIndex(initialIndex);
        }

        this.startListObserver();
        this.supervisor.addEventListener(document, WEEKLY_RECOMMEND_ITEMS_EVENT, () => {
            this.scheduleCardRender();
        });
    }

    /**
     * 异步读取 `missAvUrl` 设置项并更新跳转基址；非法/空/读取失败静默回退默认站点。
     */
    private async loadMissavBaseUrl(): Promise<void> {
        try {
            const manager = typeof storageManager === 'undefined' ? null : storageManager;
            const value = await manager?.getSetting?.('missAvUrl');
            if (typeof value !== 'string' || !value.trim()) return;
            const url = new URL(value.trim());
            if (url.protocol === 'http:' || url.protocol === 'https:') this.missAvBaseUrl = url.origin;
        } catch {
            /* 读取或解析失败：保持默认地址 */
        }
    }

    /**
     * 捕获阶段委托徽标点击/中键/键盘激活：先阻断外层卡片跳转与详情弹窗，
     * 再同步打开 MissAV 视频页（同步调用避免弹窗拦截）。
     */
    private bindMissavBadgeLinks(): void {
        const handler = (event: Event): void => {
            this.activateMissavBadge(event);
        };
        this.supervisor.addEventListener(document, 'click', handler, { capture: true });
        this.supervisor.addEventListener(document, 'auxclick', handler, { capture: true });
        this.supervisor.addEventListener(document, 'keydown', handler, { capture: true });
    }

    /** 命中可跳转徽标时打开对应 MissAV 视频详情页。 */
    private activateMissavBadge(event: Event): void {
        if (event instanceof KeyboardEvent) {
            if (event.key !== 'Enter' && event.key !== ' ') return;
        } else if (event instanceof MouseEvent) {
            if (event.type === 'auxclick' && event.button !== 1) return;
        } else {
            return;
        }
        const target = event.target;
        if (!(target instanceof Element)) return;
        const badge = target.closest<HTMLElement>(MISSAV_LINK_SELECTOR);
        const slug = badge?.getAttribute('data-missav-slug') ?? '';
        const url = slug ? buildMissavVideoUrl(this.missAvBaseUrl, slug) : '';
        if (!url) return;
        // 阻止外层 `<a class="box">` 跳转与 `ListPagePlugin` 冒泡阶段的 `.cover` 详情弹窗。
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        window.open(url, '_blank', 'noopener,noreferrer');
    }

    /** 列表页：合批渲染新增卡片，并重试缺失的筛选栏。 */
    private scheduleCardRender(): void {
        if (this.cardRenderPending || this.supervisor.aborted) return;
        this.cardRenderPending = true;
        this.supervisor.setTimeout(() => {
            this.cardRenderPending = false;
            if (this.supervisor.aborted) return;
            applyMissavSavedIndex(this.index);
        }, CARD_RENDER_DELAY_MS);
    }

    /** 监听卡片新增（瀑布流/翻页/推荐浮层移入）与筛选挂载容器晚到，合批刷新。 */
    private startListObserver(): void {
        const itemSelector = siteSelector('parsedItem');
        const mountSelector = `${siteSelector('list')}, ${siteSelector('tabsBoxed')}`;
        this.supervisor.observe(
            document.body,
            (mutations: MutationRecord[]) => {
                let cardsTouched = false;
                let mountTouched = false;
                for (const mutation of mutations) {
                    for (const node of mutation.addedNodes) {
                        if (node.nodeType !== Node.ELEMENT_NODE) continue;
                        const el = node as Element;
                        if (el.matches(itemSelector) || el.querySelector(itemSelector) !== null) {
                            cardsTouched = true;
                        } else if (el.matches(mountSelector) || el.querySelector(mountSelector) !== null) {
                            mountTouched = true;
                        }
                    }
                }
                if (cardsTouched) this.scheduleCardRender();
                // 挂载锚点晚于卡片出现时没有新增 `.item`，只重试筛选栏（无数据/已挂载时 no-op）。
                else if (mountTouched) refreshMissavSavedFilterBar();
            },
            { childList: true, subtree: true }
        );
    }
}