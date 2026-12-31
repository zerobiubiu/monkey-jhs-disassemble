/**
 * 列表页插件 ListPagePlugin —— 对应原脚本 archetype/jhs.user.js L8279-9069。
 *
 * 列表页（window.isListPage）主插件：监听跨标签页 BroadcastChannel 刷新/清缓存
 * 消息；替换高清封面图、挂载分页跳页控件；
 * 依 IndexedDB 的收藏/屏蔽/已观看/关键词/演员黑名单数据对 .item 卡片做显隐
 * 过滤并注入 status-tag；绑定卡片点击；记忆演员页标签展开态；
 * DOM 变更后自动重过滤；并对 JavDb 标题做 Google 翻译（带持久数据缓存）。
 *
 * 单字母局部变量（原 e/t/n/a/i/s/o 等）已语义化；顶层站点/状态常量
 * o/r/c/d/h/p/B/C/_ 改由 ../constants 引入（currentHref/isJavdbSite/
 * isSearchOrUserPage/FILTER_ACTION/FAVORITE_ACTION/
 * HAS_WATCH_ACTION/ACTOR/NO/YES）。原顶层 Te（状态标签配置）改写为模块级
 * STATUS_TAG_CONFIG；原 _e（Google 翻译）改写为模块级 translateText；
 *
 *
 * 注意：原顶层常量 g（"hasDown"，「已下载」动作状态）已在 archetype/doc/
 * 09-remove-hasdown-constants.md 中作为「已删除」定稿移除。filterMovieList
 * 中原 {[g]: new Set()} 的键集合从未被读取（仅 filter/favorite/hasWatch
 * 被解构使用），属残留死代码；已同步原版删除该行，不再还原 HAS_DOWN_ACTION
 * 本地常量（避免运行时 ReferenceError 导致弹窗方式打开页面失效）。
 *
 * 构造函数中 i(this,"field",val)（Object.defineProperty，[[Define]] 语义）
 * 注入的字段改为 class 字段语法（useDefineForClassFields:true，语义一致）。
 * $ / utils / storageManager / show / clog / gmHttp 已由 ../types/globals.d.ts
 * 声明为 any；内联 CSS/HTML 模板字符串原样保留（仅替换 ${} 插值变量名）。
 *
 * 方法实现已按功能域拆分至 ./list-page/ 子目录：
 * - lp-filter.tsx — filterMovieList + renderItemStatusTag（IDB 过滤 + status-tag）
 * - lp-translate.ts — translate + revertTranslation（Google 翻译 + localStorage 缓存）
 * - lp-dom.ts — findCarNumAndHref + replaceHdImg + showCarNumBox + bindClick
 *   （+ 共享辅助 replaceTitleTextNodes，合并三处重复的标题文本节点替换）
 * - lp-jump-page.tsx — addJumpPageControl（跳页控件）
 *
 * 本文件保留所有公共方法签名（getBean 可达面），方法体委托至对应辅助模块。
 */
import { TaskSupervisor } from '@platform/runtime/task-supervisor';
import { hasPrimaryFilterDatasetProvider } from '@platform/site/filter-scope';
import { siteSelector } from '@platform/site/selectors';
import { isVideoListContext, type PageType } from '@platform/runtime/page-context';
import { storageRevision } from '@platform/storage/storage-revision';

import { BasePlugin } from '@plugins/base-plugin';
import { filterMovieList as _filterMovieList, renderItemStatusTag as _renderItemStatusTag } from '@plugins/list-page/lp-filter';
import { translate as _translate, revertTranslation as _revertTranslation } from '@plugins/list-page/lp-translate';
import {
    findCarNumAndHref as _findCarNumAndHref,
    replaceHdImg as _replaceHdImg,
    showCarNumBox as _showCarNumBox,
    bindClick as _bindClick,
    fixMissingMoreTranslation as _fixMissingMoreTranslation,
    injectCopyCarNumButtons as _injectCopyCarNumButtons,
    injectCoverHoverZones as _injectCoverHoverZones
} from '@plugins/list-page/lp-dom';
import { collapseCardTags, initCardTagCollapse } from '@plugins/list-page/lp-card-tags';
import { addJumpPageControl as _addJumpPageControl } from '@plugins/list-page/lp-jump-page';
import { applyPublishDateTone, initPublishDates } from '@plugins/list-page/lp-publish-date';
import { WeeklyRecommendController } from '@plugins/list-page/weekly-recommend';
import {
    destroyBatchToolbar as _destroyBatchToolbar,
    initBatchToolbar as _initBatchToolbar,
    mountBatchSideBar as _mountBatchSideBar,
    syncBatchCheckboxes as _syncBatchCheckboxes
} from '@plugins/list-page/lp-batch';

import lpBatchCssRaw from '@styles/list-page/lp-batch.css?raw';
import lpCardCssRaw from '@styles/list-page/lp-card.css?raw';
import lpCardTagsCssRaw from '@styles/list-page/lp-card-tags.css?raw';
import lpPublishDateCssRaw from '@styles/list-page/lp-publish-date.css?raw';
import ratingBarCssRaw from '@styles/rating-bar.css?raw';
import weeklyRecommendCssRaw from '@styles/list-page/weekly-recommend.css?raw';

export class ListPagePlugin extends BasePlugin {
    // —— 当前页各类计数（原 i(this,"currentPage*",n)） ——
    currentPageFilterCount = 0;
    currentPageFavoriteCount = 0;
    currentPageHasWatchCount = 0;
    currentPageKeywordFilterCount = 0;
    currentPageActorFilterCount = 0;
    currentPageWaitCheckCount = 0;
    currentPageTotalCount = 0;

    /** 统一生命周期管理：MutationObserver 等资源由此 supervisor 管控。 */
    private supervisor = new TaskSupervisor();
    /** 跨标签页刷新订阅退订函数（destroy 时退订，避免销毁后仍接收消息）。 */
    private unsubscribeRefresh: (() => void) | null = null;
    private weeklyRecommend = new WeeklyRecommendController(
        () => { void this.refreshRecommendationItems(); },
        () => this.getBean('OtherSitePlugin')
    );
    private recommendationRefresh = Promise.resolve();

    /** 列表容器观察器（批量加载结束时需要临时 disconnect 后做一次全量刷新）。 */
    private listObserver: MutationObserver | null = null;
    /** 列表容器观察目标（refresh 后按原节点重连）。 */
    private listObserverTarget: Element | null = null;
    /** 正在进行的列表全量刷新（观察器与批量结束刷新共用，避免并发全量过滤）。 */
    private listRefreshPromise: Promise<void> | null = null;
    /** 虚拟瀑布流滚屏时合批处理的新增卡片（仅处理当帧仍挂载的新入屏节点）。 */
    private pendingVirtualItems = new Set<HTMLElement>();
    private virtualFlushRaf = 0;
    /** 可见性驱动的标题翻译观察器（只翻译视口附近卡牌，避免 500 卡并发请求）。 */
    private translationObserver: IntersectionObserver | null = null;
    /** 已登记待翻译的卡牌（避免每轮全量过滤重复 observe）。 */
    private translationObserved = new WeakSet<Element>();

    /** 翻译缓存（IndexedDB persistentDataStore，番号→译文）。 */
    cache: Record<string, string> = {};
    /** 本页已向后端单键查过的番号（避免未翻译卡片每轮重复查库）。 */
    translationChecked = new Set<string>();

    /** 翻译写入队列，串行化持久数据写入。 */
    writeQueue: Promise<void> = Promise.resolve();

    /** 返回插件名，供 PluginManager 注册去重。对应原 L8298-8300。 */
    getName(): string {
        return 'ListPagePlugin';
    }

    /** 销毁插件，清理 supervisor 管理的所有资源（MutationObserver 等）。 */
    destroy(): void {
        $(document).off('.jhsListCard');
        this.unsubscribeRefresh?.();
        this.unsubscribeRefresh = null;
        if (this.virtualFlushRaf && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(this.virtualFlushRaf);
            this.virtualFlushRaf = 0;
        }
        this.pendingVirtualItems.clear();
        this.weeklyRecommend.destroy();
        _destroyBatchToolbar();
        this.supervisor.abort();
    }

    /** 仅在列表页与 JavDB 首页激活（doc/140；首页见 doc/47）。 */
    get pageTypes(): PageType[] {
        return ['list', 'home'];
    }

    /**
     * 注入列表页批量操作样式（仅列表页）。
     * @returns CSS 文本
     */
    async initCss(): Promise<string> {
        // rating-bar.css：批量操作条与详情页快捷评分条**同构**（星 / 收藏 / 已读 / 拉黑
        // 复用同一套类名与样式契约），列表页也需注入；lp-batch.css 负责容器与选择栏。
        return `${ratingBarCssRaw}\n${lpBatchCssRaw}\n${lpCardCssRaw}\n${lpCardTagsCssRaw}\n${lpPublishDateCssRaw}\n${weeklyRecommendCssRaw}`;
    }

    /** 列表页主处理。对应原 L8301-8339。 */
    async handle(): Promise<void> {
        this.weeklyRecommend.init();
        this.cache = {};
        this.translationChecked.clear();
        initPublishDates(this.supervisor);
        // 订阅统一跨标签通道的 refresh 信号（数据/设置缓存失效由 boot.ts 全局统一处理）。
        this.unsubscribeRefresh?.();
        this.unsubscribeRefresh = storageRevision.onRefresh(async () => {
            storageManager.clearCarListCache();
            await this.doFilter();
            const historyPlugin = this.getBean('HistoryPlugin');
            if (historyPlugin.tableObj) {
                historyPlugin.tableObj.setData();
            }
            const newVideoPlugin = this.getBean('NewVideoPlugin');
            if (newVideoPlugin) {
                newVideoPlugin.showNewVideoCount().then();
                newVideoPlugin.loadData();
            }
        });
        this.replaceHdImg();
        this.addJumpPageControl();
        // 先同步挂载左侧常驻操作栏，避免被异步 doFilter() 阻塞而晚于「加载全部」闪入
        this.mountBatchSideBar();
        await this.doFilter();
        this.initBatchToolbar();
        this.bindClick().then();
        _fixMissingMoreTranslation();
        _injectCopyCarNumButtons();
        _injectCoverHoverZones();
        initCardTagCollapse(this.supervisor);
        this.rememberTagExpand();
        $(this.getSelector().itemSelector + ' a').attr('target', '_blank');
        this.checkDom();
        // 列表页挂载"想看/观看"同步监听器，刷新本页 .item 卡片 status-tag
        this.getBean('DetailPageButtonPlugin').setupWantWatchedSyncListener();
    }

    /** 记忆演员页标签展开态（localStorage["jhs_tag_expand"]）。对应原 L8340-8359。 */
    rememberTagExpand(): void {
        if (!window.location.href.includes('actors')) {
            return;
        }
        const expandBtn = $(siteSelector('tagExpand'));
        if (expandBtn.length === 0) {
            return;
        }
        const storageKey = 'jhs_tag_expand';
        const wasExpanded = localStorage.getItem(storageKey) === 'true';
        const contentEl = $(siteSelector('actorTagsContent'));
        if (wasExpanded && contentEl.hasClass('collapse')) {
            expandBtn[0].click();
        }
        expandBtn.on('click', function () {
            const isExpanded = !contentEl.hasClass('collapse');
            localStorage.setItem(storageKey, isExpanded.toString());
        });
    }

    /** 监听列表容器 DOM 变更并自动重过滤。对应原 L8360-8392。 */
    checkDom(): void {
        // doc/48：与 doFilter 同口径（列表页或 JavDB 首页），此前仍用一次性 window.isListPage
        if (!isVideoListContext()) {
            return;
        }
        const selectorConfig = this.getSelector();
        const containerEl = document.querySelector(selectorConfig.boxSelector);
        if (!containerEl) {
            // 首页/改版页可能没有该容器：不报错，交给过滤/批量栏各自的选择器兜底
            clog.debug('未找到列表容器节点，跳过 DOM 变更监听');
            return;
        }
        const observerOptions: MutationObserverInit = {
            childList: true,
            subtree: false
        };
        const observer = this.supervisor.observe(containerEl, async (mutations: MutationRecord[]) => {
            // 批量加载期间逐页 append 会触发本观察器；每次全量过滤/排序是 O(卡片数)，
            // 17 页会退化成 O(页数×卡片数)。加载期间跳过，结束时由 refreshAfterBulkLoad 统一做一次。
            if (this.isBulkLoading()) return;
            if (hasPrimaryFilterDatasetProvider()) {
                // 虚拟瀑布流滚屏仅按帧增量处理新增入屏卡片，跳过整页重扫/跳页控件/自动翻页/全量批量复选框
                this.queueVirtualAddedItems(mutations, selectorConfig.itemSelector);
                return;
            }
            await this.refreshList();
        }, observerOptions);
        this.listObserver = observer;
        this.listObserverTarget = containerEl;
    }

    /**
     * 批量加载结束后统一刷新列表：先临时 disconnect 观察器，避免自己的
     * 标签/排序 mutation 再次触发全量过滤；结束后按原目标重连。
     */
    async refreshAfterBulkLoad(): Promise<void> {
        // 批量加载开始时可能已有一个旧的全量刷新在跑（其 itemEls 快照不含新卡片）；
        // 先等它结束，再强制做一次包含全部新卡片的全量刷新。旧刷新失败不应阻断新刷新。
        if (this.listRefreshPromise) {
            try {
                await this.listRefreshPromise;
            } catch {
                /* 旧刷新失败由自身日志记录；这里继续做包含新卡片的刷新 */
            }
        }
        await this.refreshList();
    }

    /** 收集虚拟瀑布流滚屏新增的 `.item` 节点并在下一帧批量增强（跳过已挂载旧节点与移除操作）。 */
    private queueVirtualAddedItems(mutations: MutationRecord[], itemSelector: string): void {
        let added = false;
        for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
                if (!(node instanceof HTMLElement)) continue;
                if (node.matches(itemSelector)) {
                    this.pendingVirtualItems.add(node);
                    added = true;
                }
            }
        }
        if (!added || this.virtualFlushRaf) return;
        const flush = (): void => {
            this.virtualFlushRaf = 0;
            if (this.supervisor.aborted) return;
            const batch = Array.from(this.pendingVirtualItems).filter((el) => el.isConnected);
            this.pendingVirtualItems.clear();
            if (batch.length === 0) return;
            const selectorConfig = this.getSelector();
            this.replaceHdImg($(batch).find(selectorConfig.coverImgSelector));
            $(batch).find('a').attr('target', '_blank');
            _injectCopyCarNumButtons(batch);
            _injectCoverHoverZones(batch);
            _syncBatchCheckboxes(this);
            // 虚拟增量路径传 trackCounts=false，避免滚屏覆盖 currentPage* 计数并刷屏 PageCountTable
            void _filterMovieList(this, batch, false).then(() => {
                collapseCardTags(batch);
                _syncBatchCheckboxes(this);
            });
        };
        if (typeof requestAnimationFrame === 'function') {
            this.virtualFlushRaf = requestAnimationFrame(flush);
        } else {
            this.supervisor.setTimeout(flush, 16);
        }
    }

    /** 执行一次列表全量刷新（观察器回调与批量结束共用）。 */
    private refreshList(): Promise<void> {
        if (this.listRefreshPromise) return this.listRefreshPromise;
        const observer = this.listObserver;
        observer?.disconnect();
        this.listRefreshPromise = (async () => {
            try {
                this.replaceHdImg();
                this.addJumpPageControl();
                await this.doFilter();
                this.syncBatchCheckboxes();
                $(this.getSelector().itemSelector + ' a').attr('target', '_blank');
                this.getBean('AutoPagePlugin').checkLoad();
            } finally {
                if (observer && this.listObserverTarget?.isConnected) {
                    observer.observe(this.listObserverTarget, { childList: true, subtree: false });
                }
            }
        })().finally(() => {
            this.listRefreshPromise = null;
        });
        return this.listRefreshPromise;
    }

    /** 触发列表过滤。对应原 L8432-8440。 */
    async doFilter(): Promise<void> {
        if (!isVideoListContext()) {
            return;
        }
        const itemEls = $(this.getSelector().itemSelector).toArray();
        if (itemEls.length) {
            await this.filterMovieList(itemEls);
        }
        await this.refreshRecommendationItems();
    }

    /** 推荐沿用完整卡片解析；串行刷新，避免异步旧结果覆盖后续状态。 */
    private refreshRecommendationItems(): Promise<void> {
        this.recommendationRefresh = this.recommendationRefresh.then(async () => {
            if (this.supervisor.aborted) return;
            const items = Array.from(document.querySelectorAll<HTMLElement>(siteSelector('weeklyRecommendItem')))
                .filter((item) => item.querySelector('a[href]') && (
                    item.querySelector(siteSelector('listTitleStrong'))?.textContent?.trim() ||
                    Array.from(item.querySelectorAll('date')).some((date) =>
                        !!date.textContent?.trim() && !/^\d{4}-\d{1,2}-\d{1,2}$/.test(date.textContent.trim()))
                ));
            if (items.length) {
                this.replaceHdImg($(items).find(this.getSelector().coverImgSelector));
                $(items).find('a').attr('target', '_blank');
                _injectCopyCarNumButtons(items);
                _injectCoverHoverZones(items);
                applyPublishDateTone(items);
                await _filterMovieList(this, items, false);
                collapseCardTags(items);
            }
        }).catch((error: unknown) => clog.error('刷新推荐卡片失败:', error));
        return this.recommendationRefresh;
    }

    // ── 过滤 / status-tag（lp-filter.tsx）─────────────────────────────────

    async renderItemStatusTag(item: HTMLElement, carNum: string): Promise<void> {
        if (item.matches(siteSelector('weeklyRecommendItem'))) return this.refreshRecommendationItems();
        return _renderItemStatusTag(item, carNum);
    }
    async filterMovieList(itemEls: HTMLElement[]): Promise<void> {
        _injectCopyCarNumButtons(itemEls);
        _injectCoverHoverZones(itemEls);
        await _filterMovieList(this, itemEls);
        collapseCardTags(itemEls);
    }

    // ── 翻译（lp-translate.ts）────────────────────────────────────────────

    async translate($item: JQuery, immediate = false): Promise<void> {
        return _translate(this, $item, immediate);
    }

    /**
     * 将未缓存译文的卡牌登记到可见性观察器：只翻译进入视口附近（600px）的卡片。
     * 批量加载 500 卡时不再一次性发起 500 个翻译请求；滚动到哪翻译到哪。
     */
    observeTranslation(item: Element): void {
        if (this.translationObserved.has(item)) return;
        if (!this.translationObserver) {
            this.translationObserver = this.supervisor.intersectionObserver(
                (entries) => {
                    for (const entry of entries) {
                        if (!entry.isIntersecting) continue;
                        this.translationObserver?.unobserve(entry.target);
                        this.translationObserved.delete(entry.target);
                        void this.translate($(entry.target), true).catch((error: unknown) => {
                            clog.error('[JHS] 延迟翻译失败', error);
                        });
                    }
                },
                { rootMargin: '600px 0px' }
            );
        }
        this.translationObserved.add(item);
        this.translationObserver.observe(item);
    }
    async revertTranslation(): Promise<void> {
        return _revertTranslation(this);
    }

    // ── DOM 解析 / 事件绑定（lp-dom.ts）───────────────────────────────────

    findCarNumAndHref($item: JQuery): {
        carNum: string;
        aHref: string;
        url: string;
        title: string;
        publishTime: string;
    } {
        return _findCarNumAndHref($item);
    }
    replaceHdImg(imgEls?: JQuery): void {
        return _replaceHdImg(this, imgEls);
    }
    showCarNumBox(carNum: string): void {
        return _showCarNumBox(carNum);
    }
    async bindClick(): Promise<void> {
        return _bindClick(this);
    }

    // ── 跳页控件（lp-jump-page.tsx）───────────────────────────────────────

    addJumpPageControl(): void {
        return _addJumpPageControl();
    }

    // ── 批量操作（lp-batch.tsx）──────────────────────────────────────────

    /** 初始化勾选式批量操作（勾选框 + 底部工具栏）。 */
    mountBatchSideBar(): void {
        return _mountBatchSideBar(this);
    }
    initBatchToolbar(): void {
        return _initBatchToolbar(this);
    }

    /** 同步卡片勾选框（列表 DOM 变化后调用）。 */
    syncBatchCheckboxes(): void {
        return _syncBatchCheckboxes(this);
    }
}
