/**
 * 状态标签筛选插件 StatusTagFilterPlugin —— 集成自
 * archetype/statusTagFilter.user.js
 * （原脚本整体 L1-280，独立油猴脚本 `JavDB 状态标签筛选` v1.0）。
 *
 * 功能：根据页面上 status-tag 文本内容动态生成筛选芯片，过滤显示视频卡片。
 * 收集 `.tag.is-success.status-tag` 文本及计数，生成芯片（含"无状态标签"芯片），
 * 点击芯片按 OR 逻辑筛选（命中任一选中标签即显示）；再次点击取消。
 *
 * 集成方式：作为 BasePlugin 子类注册到 PluginManager，仅在 javdb 站点注册
 * （main.tsx 的 `if (isJavdbSite)` 块）。原脚本用 GM_addStyle 注入 CSS，
 * 此处改走 initCss() 机制返回 CSS 字符串（项目既定模式）。
 *
 * === 与 jhs 主项目的兼容性（天然兼容，无需复杂协调） ===
 * jhs 的 ListPagePlugin.filterMovieList 注入 status-tag 的 class 为
 * `tag is-success status-tag`（见 StatusTagHtml 组件），与本脚本的选择器
 * `.tag.is-success.status-tag` 完全匹配——本脚本能正确读取 jhs 注入的标签。
 *
 * 显隐协同：jhs 用 `$item.hide().attr('data-hide', YES)` 控制显隐（设 display:none
 * + data-hide 属性），本脚本用 `item.style.display` + `data-status-tag-hidden`
 * 属性。
 *
 * === 深度协同安全（doc/48 增强）===
 * 原脚本协同安全依赖 `style.display === 'none'` 判断"被其他脚本隐藏"，但
 * style.display 在排序/筛选时序竞争中可能被临时清除/覆盖，导致判断失效、
 * 被屏蔽卡片被错误恢复显示。
 *
 * doc/48 把协同安全判断从"依赖易变的 style.display"升级为"依赖稳定的语义
 * 属性 data-hide"：直接检查卡片是否带 jhs 的 `data-hide` 属性（两种值：
 * "yes"=filterMovieList 屏蔽 / "<carNum>-hide"=showCarNumBox 临时隐藏），
 * 只要属性在就跳过——排序移动节点（同一引用）不会丢失属性，彻底消除时序竞争。
 *
 * 同时 collectStatusTagCounts / countNoStatusItems 也排除被 jhs 屏蔽的卡片，
 * 芯片计数只反映实际可见的卡片，避免计数失真。
 *
 * MutationObserver：jhs filterMovieList 的 hide/show 改 display 会触发本脚本
 * observer → updateFilterBar → applyFilter，但 applyFilter 的协同安全设计会
 * 跳过 jhs 隐藏的卡片，不会恢复它们；本脚本的 applyFilter 不改 jhs 隐藏的卡片
 * display，不会触发 jhs 的 observer——单向触发，不会死循环。
 *
 * autoPage 瀑布流：AutoPagePlugin append 新页 → 触发本脚本 observer →
 * updateFilterBar 刷新芯片计数 + 重新应用筛选——这是正确行为（新页加入后
 * 应刷新芯片）。
 *
 * 控制流保留要点：
 * 1. collectStatusTagCounts 收集 status-tag 文本→计数映射
 * 2. countNoStatusItems 计算无状态标签的卡片数
 * 3. applyFilter 协同安全：被其他脚本隐藏的卡片不纳入管理；OR 逻辑筛选
 * 4. createFilterChip 创建芯片（标签名+计数，点击 toggle active + applyFilter）
 * 5. doBuild 构建筛选栏（refreshChips 保留已激活状态）
 * 6. ensureFilterStack/doBuild 入栈：筛选栏统一容器，顺序由 FILTER_BAR_PRIORITY 决定（doc/50）
 * 7. MutationObserver 监听新增 .item/status-tag（防抖 150ms 刷新）
 * 8. init 等待 document.body + tryBuild + startObserving（含 10s 超时兜底）
 *
 * 方法组已拆分至 ./status-tag-filter/ 子目录：
 *   stf-collect.ts — collectStatusTagCounts / countNoStatusItems
 *   stf-apply.ts   — applyFilter
 *   stf-ui.ts      — createFilterChip / doBuild（入栈或直挂）
 * 本类保留同名薄委托方法，内部调用点签名不变。
 */
import { STATUS_FILTER_DATA_EVENT } from '@constants/weekly-recommend';

import { isVideoListContext, type PageType } from '@platform/runtime/page-context';
import { normalizeCarNum } from '@kernel/car-num';
import { storageRevision } from '@platform/storage/storage-revision';
import { TaskSupervisor } from '@platform/runtime/task-supervisor';
import { hasPrimaryFilterDatasetProvider, queryFilterControls } from '@platform/site/filter-scope';
import { ensureFilterStack, findListMountPoint, type ListMountPoint } from '@platform/site/list-mount';

import { BasePlugin } from '@plugins/base-plugin';
import { RatingCache } from '@platform/storage/rating-cache/rating-cache';
import { applyFilter } from '@plugins/status-tag-filter/stf-apply';
import { doBuild, LOG, type StatusFilterBar } from '@plugins/status-tag-filter/stf-ui';
import { setCarRecords, setScoreFallbackResolver } from '@plugins/status-tag-filter/stf-score';
import { syncStatusTagsWithCarList } from '@plugins/status-tag-filter/stf-render';

import statusTagFilterCssRaw from '@styles/status-tag-filter-plugin.css?raw';

/**
 * 状态标签筛选插件主类。
 *
 * 原脚本对应行号：L1-280（整体）。原脚本用 IIFE 闭包承载局部状态
 * （observerDebounce/observer），此处转为类私有字段。
 */
export class StatusTagFilterPlugin extends BasePlugin {
    /** MutationObserver 防抖计时器（监听 .item/status-tag 新增时防抖刷新）。 */
    private observerDebounce = 0;
    /** 统一生命周期管理器。 */
    private supervisor = new TaskSupervisor();
    /** 评分回退源（JavDB 个人评分缓存）是否已接入（只接一次）。 */
    private ratingFallbackReady = false;
    /** 评分抓取后刷新芯片的防抖计时器。 */
    private scoreRefreshDebounce = 0;
    /** 评分缓存监听注销函数（destroy 时调用）。 */
    private ratingCacheUnsubscribe: (() => void) | null = null;
    /** 是否已订阅跨标签页 car_list 变更（只接一次）。 */
    private remoteIndexSubscribed = false;
    /** 远程 car_list 变更重建索引的防抖计时器。 */
    private remoteIndexDebounce = 0;

    /**
     * 返回插件名，供 PluginManager 注册去重。
     *
     * @returns "StatusTagFilterPlugin"
     */
    getName(): string {
        return 'StatusTagFilterPlugin';
    }

    /** 仅在列表页与 JavDB 首页激活（doc/140；首页见 doc/47）。 */
    get pageTypes(): PageType[] {
        return ['list', 'home'];
    }

    /**
     * 注入筛选栏 + 芯片样式。由 PluginManager.processCss 在 handle 之前调用。
     * 原脚本用 GM_addStyle，此处走 initCss 机制返回 CSS 字符串。
     *
     * @returns status-tag-filter-plugin.css 全文
     */
    async initCss(): Promise<string> {
        return statusTagFilterCssRaw;
    }

    /**
     * 主处理：列表页时初始化筛选栏。对应原 L250-280 init()。
     *
     * 与 jhs 协调：仅 isListPage 时注入（非列表页无 .item，不注入）。
     * 原脚本 @include javdb*.com/* 所有页面，本项目在 handle() 内加守卫。
     *
     * @returns Promise<void>；无显式抛出
     */
    async handle(): Promise<void> {
        if (!isVideoListContext()) return;
        this.init();
        // 预热本脚本评分索引（已读星级筛选用）；缓存未就绪时星级芯片不生成。
        await this.warmScoreIndex();
        // 其他标签页 / 详情弹窗 iframe 写入 car_list 后重建索引，保证星级与状态芯片实时。
        this.subscribeRemoteCarListChanges();
    }

    /**
     * 订阅跨标签页 car_list 写入：远程修订号变化时重建状态/星级索引并刷新筛选栏。
     *
     * 详情弹窗（iframe）与另一标签页的收藏/已看/评分写入走的是同一份 car_list，
     * 但本页 `carIndex` 只在初始化与批量操作后重建 —— 不订阅就会出现「卡片标签已换、
     * 星级芯片计数仍是旧值」。重复触发按 120ms 合批。
     */
    private subscribeRemoteCarListChanges(): void {
        if (this.remoteIndexSubscribed) return;
        this.remoteIndexSubscribed = true;
        storageRevision.onRemoteChange(() => {
            if (this.supervisor.aborted) return;
            clearTimeout(this.remoteIndexDebounce);
            this.remoteIndexDebounce = this.supervisor.setTimeout(() => {
                void this.warmScoreIndex();
            }, 120);
        });
    }

    /**
     * 把 `car_list` 灌入评分索引，供同步的星级筛选/计数使用。
     *
     * 初始化后调用一次；批量操作等改变 car_list 的入口也应调用以刷新。
     */
    async warmScoreIndex(): Promise<void> {
        try {
            await this.ensureRatingFallback();
            setCarRecords(await storageManager.getCarList());
            // 以 car_list 为准补齐/清理卡片状态标签（跨标签页、详情弹窗写入后保持一致）
            await syncStatusTagsWithCarList();
            this.updateFilterBar();
            document.dispatchEvent(new Event(STATUS_FILTER_DATA_EVENT));
        } catch (error: unknown) {
            clog.error('状态索引加载失败: ' + (error instanceof Error ? error.message : String(error)));
        }
    }

    /**
     * 接入「JavDB 个人评分」缓存作为 `car_list` 缺失 score 时的回退源（只接一次）。
     *
     * `RatingDisplayPlugin` 抓到的评分存在 `RatingCache`（localStorage + IDB 双写、永久缓存），
     * 与 `car_list.score` 是**两套独立存储**：只有一边有值时，星级筛选应取有值的一边。
     * 这里把缓存加载进内存镜像（`getScore` 是同步函数），并注册变更钩子 ——
     * 悬停懒加载 / 菜单「全量加载当前页评分」抓到评分后，芯片计数随之刷新。
     */
    private async ensureRatingFallback(): Promise<void> {
        if (this.ratingFallbackReady) return;
        this.ratingFallbackReady = true;
        try {
            await RatingCache.load();
        } catch (error: unknown) {
            clog.error('评分缓存加载失败: ' + (error instanceof Error ? error.message : String(error)));
        }
        setScoreFallbackResolver((carNum: string): number | null => {
            const entry = RatingCache.get(normalizeCarNum(carNum, 'rating'));
            return entry ? entry.rating : null;
        });
        this.ratingCacheUnsubscribe = RatingCache.addChangeListener((): void => {
            // 评分来源变了（但 car_list 未变）→ 只需重算计数/筛选，不必重建索引
            clearTimeout(this.scoreRefreshDebounce);
            this.scoreRefreshDebounce = this.supervisor.setTimeout(() => {
                this.updateFilterBar();
                document.dispatchEvent(new Event(STATUS_FILTER_DATA_EVENT));
            }, 200);
        });
    }

    /**
     * 初始化：等待 document.body → tryBuild → startObserving。
     * 对应原 L250-280。含 10s 超时兜底（最终回退位置强行挂载）。
     */
    private init(): void {
        console.log(`${LOG} 初始化, pathname:`, window.location.pathname);

        if (!document.body) {
            console.warn(`${LOG} document.body 不存在，延后初始化`);
            this.supervisor.setTimeout(() => this.init(), 100);
            return;
        }

        // 首次尝试构建筛选栏
        if (this.tryBuild()) {
            this.startObserving();
            return;
        }

        console.log(`${LOG} 未找到挂载目标，开始 MutationObserver 等待`);

        // 若挂载目标尚未渲染，通过防抖 MutationObserver 持续等待 DOM 变化
        let mountDebounce = 0;
        const mountObserver = this.supervisor.observe(document.body, () => {
            clearTimeout(mountDebounce);
            mountDebounce = this.supervisor.setTimeout(() => {
                if (this.tryBuild()) {
                    console.log(`${LOG} MutationObserver 挂载成功`);
                    mountObserver.disconnect();
                    this.startObserving();
                    clearTimeout(mountTimeout);
                }
            }, 100);
        }, { childList: true, subtree: true });

        // 超时兜底（10 秒后强制结束等待，用最终回退位置强行挂载）
        const mountTimeout = this.supervisor.setTimeout(() => {
            mountObserver.disconnect();
            if (!queryFilterControls('.status-tag-filter-bar').length) {
                // 有锚点 → 走入栈（顺序正确）；连锚点都没有 → 直挂到 body 顶部
                const hasAnchor = findListMountPoint() !== null;
                const fallback: ListMountPoint | null = hasAnchor
                    ? null
                    : document.body.firstElementChild
                      ? { target: document.body, position: 'afterbegin' }
                      : null;
                if (hasAnchor || fallback) {
                    doBuild(fallback ?? undefined);
                    this.startObserving();
                    console.warn(`${LOG} 通过最终回退挂载`);
                } else {
                    console.warn(`${LOG} 超时后仍无挂载目标`);
                }
            }
        }, 10000);
    }

    /**
     * 尝试构建筛选栏。对应原 L225-232。
     *
     * @returns 是否成功构建
     */
    private tryBuild(): boolean {
        if (queryFilterControls('.status-tag-filter-bar').length) return true;

        if (!ensureFilterStack()) return false;

        doBuild();
        return true;
    }

    /**
     * 批量加载结束后补一次筛选栏计数与筛选应用。
     * 加载期间观察器跳过逐页全量 applyFilter。
     */
    refreshAfterBulkLoad(): void {
        this.updateFilterBar();
    }

    /**
     * 刷新筛选器：更新芯片列表并重新应用筛选。对应原 L234-240。
     */
    private updateFilterBar(): void {
        const filterBar = queryFilterControls<StatusFilterBar>('.status-tag-filter-bar')[0];
        if (filterBar?._refreshChips) {
            filterBar._refreshChips();
            applyFilter();
        }
    }

    /**
     * 启动内容 MutationObserver：监听新增/移除 .item 与 status-tag 注入/移除（jhs 异步改写）、
     * 以及基础屏蔽 `data-hide` 变化，防抖 150ms 后刷新筛选器。
     *
     * 移除与属性变化同样要刷新：取消收藏/取消已读时站点标签只被移除不新增，
     * 开关「显示已收藏/已观看」时会改写 `data-hide`，两者都会改变芯片计数与可见集合。
     */
    private startObserving(): void {
        this.supervisor.observe(
            document.body,
            (mutations: MutationRecord[]) => {
                // 虚拟瀑布流下筛选栏读取离屏全量元信息池，不响应滚屏挂载/卸载引发的 DOM 抖动
                if (hasPrimaryFilterDatasetProvider()) return;
                let shouldRefresh = false;
                for (const mutation of mutations) {
                    if (mutation.type === 'attributes') {
                        shouldRefresh = true;
                        break;
                    }
                    if (
                        this.touchesTrackedNodes(mutation.addedNodes) ||
                        this.touchesTrackedNodes(mutation.removedNodes)
                    ) {
                        shouldRefresh = true;
                        break;
                    }
                }

                if (shouldRefresh) {
                    // 批量加载期间每次 append 都会触发；applyFilter 会遍历全部卡片，
                    // 17 页退化成 O(页数×卡片数)。加载结束后统一刷新一次。
                    if (this.isBulkLoading()) return;
                    clearTimeout(this.observerDebounce);
                    this.observerDebounce = this.supervisor.setTimeout(() => {
                        this.updateFilterBar();
                    }, 150);
                }
            },
            { childList: true, subtree: true, attributes: true, attributeFilter: ['data-hide'] }
        );
    }

    /** 变动节点是否包含列表卡片或状态标签（新增与移除共用判定）。 */
    private touchesTrackedNodes(nodes: NodeList): boolean {
        for (const node of Array.from(nodes)) {
            if (node.nodeType !== Node.ELEMENT_NODE) continue;
            const el = node as Element;
            if (
                el.matches?.('.item') ||
                el.querySelectorAll?.('.item').length > 0 ||
                el.matches?.('.tag.is-success.status-tag') ||
                el.querySelectorAll?.('.tag.is-success.status-tag').length > 0
            ) {
                return true;
            }
        }
        return false;
    }

    /** 销毁插件：一次性清理所有 supervisor 管理的资源。 */
    destroy(): void {
        // 注销评分缓存监听（避免插件销毁后仍引用本实例）
        this.ratingCacheUnsubscribe?.();
        this.ratingCacheUnsubscribe = null;
        this.supervisor.abort();
    }
}
