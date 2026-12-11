/**
 * 视频清单标签插件 VideoListsTagPlugin —— 合并集成自
 * archetype/listsOptionSync.user.js + archetype/videoListsTag.user.js
 *
 * 功能：
 * 1. 详情页清单 checkbox 勾选/取消 → JavDB 成功确认后同步到本地 IndexedDB
 * 2. 列表页从本地 IDB 查询番号所属清单 → 显示标签 + 筛选栏
 * 3. 跨标签页自动刷新标签（三重广播：GM_setValue/localStorage/CustomEvent）
 *
 * === 根本性变更（doc/44 记录） ===
 * 原脚本通过远程服务器 API（https://jls.zerobiubiu.top）同步数据，
 * 此处改为本地 IndexedDB（寄生 JAV-JHS/appData，随 jhs WebDav 备份）：
 * - POST /api/sync/movies_lists → VltDb.sync()
 * - POST /api/movies_lists → VltDb.queryMoviesLists()
 * - PostgreSQL 触发器（count 维护）→ 代码手动 ±1
 * - CHECK 约束 count<=501 → 代码检查
 * - 清单 style 随机配色 → 代码从 bootstrapColors 选取
 *
 * 数据迁移：从 PostgreSQL 导出 JSON（dist/vlt-migration-data.json），
 * 通过 GM_registerMenuCommand 菜单"导入迁移数据"导入到 IndexedDB。
 *
 * 集成方式：作为 BasePlugin 子类注册到 PluginManager，仅在 javdb 站点注册。
 *
 * 模块拆分：
 * - vlt-db.ts — IndexedDB 数据层（VltDb.sync/queryMoviesLists/check/importData）
 * - vlt-reconcile.ts — JavDB 完整分页快照校验 + 本地清单自动对账
 * - vlt-toast.ts — Toast 通知（showToast）
 * - vlt-tags.ts — 标签显示 + 筛选栏（VltTags）
 * - vlt-sync.ts — checkbox 同步 + 三重广播（setupCheckboxListener/handleCheckboxChange）
 * - vlt-plugin.tsx — 插件入口（本文件）
 */

import { WEEKLY_RECOMMEND_ITEMS_EVENT } from '@constants/weekly-recommend';

import { isVideoListContext } from '@platform/runtime/page-context';
import { TaskSupervisor } from '@platform/runtime/task-supervisor';
import { queryFilterControls } from '@platform/site/filter-scope';
import { siteSelector } from '@platform/site/selectors';

import { BasePlugin } from '@plugins/base-plugin';
import { VltTags } from '@plugins/video-lists-tag/ui/vlt-tags';
import {
    setupCheckboxListener,
    setupCreateListButton,
    setupListManagementListener,
    removeDetailPageCheckbox,
    updateDetailPageCheckboxLabel
} from '@plugins/video-lists-tag/vlt-sync';
import { setupListMgmtBroadcastListener, setupTagsRefreshListener } from '@plugins/video-lists-tag/sync/vlt-remote-sync';
import { subscribeTagSync } from '@plugins/video-lists-tag/sync/vlt-sync-listener';
import {
    setAutoReconcileDelay,
    setAutoServerSyncEnabled
} from '@plugins/video-lists-tag/vlt-reconcile';
import { setAutoFavCleanupEnabled, setProtectedKeywords } from '@plugins/video-lists-tag/sync/vlt-checkbox';

import videoListsTagCssRaw from '@styles/video-lists-tag.css?raw';

/**
 * 视频清单标签插件主类。
 */
export class VideoListsTagPlugin extends BasePlugin {
    /** 标签管理器实例。 */
    private vltTags: VltTags | null = null;
    /** 内容 MutationObserver（监听新 .item 加入）。 */
    private observer: MutationObserver | null = null;
    private supervisor = new TaskSupervisor();

    /** 原生推荐卡片晚填后，复用同一套增量标签解析。 */
    private onRecommendationItems = (): void => {
        const items = Array.from(document.querySelectorAll(siteSelector('weeklyRecommendItem')));
        this.vltTags?.handleNewItems(items).catch((error: unknown) => {
            clog.error('刷新推荐清单标签失败:', error);
        });
    };

    destroy(): void {
        this.supervisor.abort();
        this.observer = null;
        this.vltTags?.destroy();
        this.vltTags = null;
    }

    /**
     * 返回插件名，供 PluginManager 注册去重。
     *
     * @returns "VideoListsTagPlugin"
     */
    getName(): string {
        return 'VideoListsTagPlugin';
    }

    /**
     * 注入标签 + 筛选栏 + Toast 样式。
     *
     * @returns video-lists-tag.css 全文
     */
    async initCss(): Promise<string> {
        return videoListsTagCssRaw;
    }

    /**
     * 主处理：
     * 1. 注册迁移数据导入菜单
     * 2. 详情页：注册 checkbox 同步监听
     * 3. 列表页：初始化标签显示 + 筛选栏 + MutationObserver + 自动刷新
     *
     * @returns Promise<void>
     */
    async handle(): Promise<void> {
        // 详情页：checkbox 同步 + 新增清单 UI + 清单管理广播接收
        if (window.isDetailPage) {
            // doc/206④：从设置注入自动对账巡检延迟（默认 800ms，setAutoReconcileDelay 内校验）
            const settings = await storageManager.getSetting();
            setAutoReconcileDelay(Number(settings.autoReconcileDelay));
            // doc/234：从设置注入打开页面时「本地独有关联 → JavDB」自动补推开关（默认开启）
            setAutoServerSyncEnabled(settings.autoServerSync !== 'no');
            // doc/205：从设置注入自动收藏/移除总开关 + 受保护清单关键词（默认「值得复盘」）
            setAutoFavCleanupEnabled(settings.autoFavCleanupEnabled !== 'no');
            setProtectedKeywords(
                String(settings.protectedListKeywords || '值得复盘')
                    .split(',')
                    .map((s: string) => s.trim())
                    .filter(Boolean)
            );
            setupCheckboxListener();
            setupCreateListButton();
            // 接收清单删除/改名广播：实时移除/更新 checkbox
            setupListMgmtBroadcastListener(
                (listId: string) => removeDetailPageCheckbox(listId),
                (listId: string, newName: string) => updateDetailPageCheckboxLabel(listId, newName),
                { signal: this.supervisor.signal }
            );
            return;
        }

        // /users/lists 清单管理页：监听删除/改名 → 同步 IDB
        if (window.location.href.includes('/users/lists')) {
            setupListManagementListener();
            return;
        }

        // 列表页（含 JavDB 首页，doc/47）：标签显示 + 筛选 + 永久实时同步
        if (!isVideoListContext()) return;

        this.vltTags = new VltTags();

        // 初始化已有卡片
        await this.vltTags.initExistingItems();
        if (this.supervisor.aborted) return;

        // 统一挂载实时刷新源（瀑布流/推荐晚填/清单管理/跨标签页同步），全部随 supervisor 回收
        this.setupLiveRefresh();
    }

    /** 统一接线列表页的所有永久开启实时刷新源。 */
    private setupLiveRefresh(): void {
        const signal = this.supervisor.signal;

        // 1. MutationObserver：监听新 .item 加入与筛选栏晚挂重试
        this.setupItemObserver();
        // 2. 首页每周推荐晚填卡片
        this.supervisor.addEventListener(document, WEEKLY_RECOMMEND_ITEMS_EVENT, this.onRecommendationItems);
        // 补齐初始化读取期间已到达的推荐变化，避免监听安装前的事件丢失。
        this.onRecommendationItems();
        // 3. 清单删除/改名广播 → 全量刷新标签
        setupListMgmtBroadcastListener(
            () => this.vltTags?.refreshAllTags().then(),
            () => this.vltTags?.refreshAllTags().then(),
            { signal }
        );
        // 4. 详情页/批量清单同步广播 → 合批精准刷新对应番号（永久开启，无开关门控）
        subscribeTagSync(
            (payload) => {
                this.vltTags?.queueDesignationRefresh(payload.designation);
            },
            { signal }
        );
        // 5. 批量本地镜像变更（编号整理校准）→ 一次全量刷新，避免逐番号广播
        setupTagsRefreshListener(() => this.vltTags?.refreshAllTags().then(), { signal });
    }

    /**
     * 设置 MutationObserver 监听新 .item 加入。
     * 对应原 videoListsTag.user.js L1165-1186。
     */
    private setupItemObserver(): void {
        this.observer?.disconnect();
        this.observer = this.supervisor.observe(document.body, (mutations: MutationRecord[]) => {
            const newItems: Element[] = [];
            for (const mutation of mutations) {
                for (const node of mutation.addedNodes) {
                    if (node.nodeType !== Node.ELEMENT_NODE) continue;
                    const el = node as Element;
                    if (el.matches?.('.item')) {
                        newItems.push(el);
                    } else if (el.querySelectorAll?.('.item').length > 0) {
                        newItems.push(...Array.from(el.querySelectorAll('.item')));
                    }
                }
            }
            if (newItems.length > 0) {
                this.vltTags?.handleNewItems(newItems).then();
            }
            // doc/48：挂载锚点（筛选标签栏/容器）可能晚于首屏出现 —— 列表发生变更时
            // 若清单标签筛选栏仍缺席则重试挂载，避免「首页/改版页整轮不显示」。
            if (this.vltTags && !queryFilterControls('.jhs-vlt-filter-bar').length) {
                this.vltTags.buildFilterBar();
            }
        }, { childList: true, subtree: true });
    }
}
