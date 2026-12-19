/**
 * 详情页按钮插件 DetailPageButtonPlugin —— 对应原脚本 archetype/jhs.user.js L5118-6440。
 *
 * 在影片详情页注入顶部工具按钮组（屏蔽/收藏/已观看/磁力过滤/字幕搜索）、
 * 自动同步 JavDB 原生「想看/看過」状态到 JHS IndexedDB（MutationObserver 监听
 * .review-buttons 变化，三重通道广播）、注入星星评分组件与清单平铺面板、
 * 绑定快捷键（屏蔽/收藏/已观看/快进预览视频）、迅雷/SubTitleCat 字幕搜索与预览。
 *
 * 方法实现已按功能域拆分至 ./detail-page-button/ 子目录：
 * - dpb-want-watched.ts — 想看/已观看 MutationObserver 同步 + 广播
 * - dpb-rating.ts — 星星评分组件 + javdb 原生评价 API
 * - dpb-review-sync.ts — 评价状态自动校验同步（doc/234）
 * - dpb-list-panel.ts — 清单平铺面板（ensure/init/分页/渲染）
 * - dpb-subtitle.ts — 迅雷字幕搜索与预览
 * - dpb-helpers.ts — 纯 DOM 轮询辅助
 * - dpb-types.ts — 共享类型
 *
 * 本文件保留所有公共方法签名（getBean 可达面），方法体委托至对应辅助模块。
 */
import {
    FILTER_ACTION,
    FAVORITE_ACTION,
    HAS_WATCH_ACTION,
    DETAIL_CONVERT_TO_FAV_EVENT,
    YES,
    NO
} from '@constants/status';

import { carNumEquals } from '@kernel/car-num';
import { featureFlags } from '@platform/runtime/feature-flags';
import type { PageType } from '@platform/runtime/page-context';

import { BasePlugin } from '@plugins/base-plugin';
import {
    hookWantAndWatchedButtons as _hookWantAndWatchedButtons,
    detectWantWatchedState as _detectWantWatchedState,
    refreshWantWatchedBaseline as _refreshWantWatchedBaseline,
    onWantAdded as _onWantAdded,
    onWantRemoved as _onWantRemoved,
    onWatchedAdded as _onWatchedAdded,
    onWatchedRemoved as _onWatchedRemoved,
    removeCarIfStatus as _removeCarIfStatus,
    broadcastWantWatchedSync as _broadcastWantWatchedSync,
    setupWantWatchedSyncListener as _setupWantWatchedSyncListener,
    refreshItemStatusTag as _refreshItemStatusTag
} from '@plugins/detail-page-button/dpb-want-watched';
import {
    addQuickActionButtons as _addQuickActionButtons,
    buildRatingBar as _buildRatingBar,
    injectRatingStyles as _injectRatingStyles,
    syncRatingBar as _syncRatingBar,
    setRatingBusy as _setRatingBusy,
    quickSetHasWatch as _quickSetHasWatch,
    quickBlock as _quickBlock,
    quickConvertToFav as _quickConvertToFav,
    triggerJavdbReview as _triggerJavdbReview,
    triggerJavdbWant as _triggerJavdbWant
} from '@plugins/detail-page-button/dpb-rating';
import { setupAutoReviewSync as _setupAutoReviewSync } from '@plugins/detail-page-button/dpb-review-sync';
import {
    ensureListPanel as _ensureListPanel,
    bindListPanelControls as _bindListPanelControls,
    forwardListPanelChange as _forwardListPanelChange,
    initListPanel as _initListPanel,
    syncListPanelInputState as _syncListPanelInputState,
    updateListPanelEntryState as _updateListPanelEntryState,
    scheduleListPanelSync as _scheduleListPanelSync,
    renderListPanel as _renderListPanel,
    createListPanelEntry as _createListPanelEntry,
    applyListPanelView as _applyListPanelView,
    showListPanelLoading as _showListPanelLoading,
    showListPanelError as _showListPanelError,
    loadAllListPages as _loadAllListPages,
    fetchAllListPageEntries as _fetchAllListPageEntries,
} from '@plugins/detail-page-button/dpb-list-panel';
import type {
    DetailListPanelElement,
    DetailListEntry,
    ListPanelPageCallback
} from '@plugins/detail-page-button/dpb-list-panel';
import {
    isListContainerLoaded as _isListContainerLoaded,
    startListPanelLoadTimeout as _startListPanelLoadTimeout,
    clearListPanelLoadTimeout as _clearListPanelLoadTimeout,
    showListPanelNotice as _showListPanelNotice,
    clearListPanelNotice as _clearListPanelNotice
} from '@plugins/detail-page-button/dpb-list-panel-notice';
import {
    createDetailMenuButton,
    showDetailMenuStatus
} from '@plugins/detail-page-button/dpb-menu';
import { compileMergePattern, DEFAULT_LIST_MERGE_PATTERN } from '@kernel/list-merge';
import type { ListMergeConfig } from '@kernel/list-merge';
import { loadListMergeConfig } from '@plugins/detail-page-button/dpb-list-merge-ui';
import {
    searchXunLeiSubtitle as _searchXunLeiSubtitle,
    previewSubtitle as _previewSubtitle
} from '@plugins/detail-page-button/dpb-subtitle';
import { waitForDomChange as _waitForDomChange, waitForEl as _waitForEl } from '@plugins/detail-page-button/dpb-helpers';
import type { WantWatchedState, WantWatchedSyncPayload, ListDisplayConfig } from '@plugins/detail-page-button/domain/dpb-types';


import reviewConflictCssRaw from '@styles/detail-page-button/review-conflict.css?raw';

export class DetailPageButtonPlugin extends BasePlugin {
    /** .review-buttons MutationObserver 是否已安装（hookWantAndWatchedButtons）。 */
    _wantWatchedObserved: boolean = false;
    /** 上一次检测到的「想看/已观看」状态（用于差异比对）。 */
    _lastWantState: WantWatchedState | null = null;
    /** 正在执行同步操作（阻断 MutationObserver 防递归）。 */
    _wantWatchedSyncing: boolean = false;
    /** .review-buttons 变化防抖计时器。 */
    _wantWatchedDebounce: ReturnType<typeof setTimeout> | null = null;
    /** 同步监听器是否已安装（setupWantWatchedSyncListener）。 */
    _wantWatchedListenerInstalled: boolean = false;
    /** 星星评分组件是否已注入（addQuickActionButtons）。 */
    _quickActionAdded: boolean = false;
    /** 清单面板是否已确保创建（_ensureListPanel）。 */
    _listPanelEnsured: boolean = false;
    /** 清单面板是否正在初始化（_initListPanel）。 */
    _listPanelIniting: boolean = false;
    /** 清单 ajax 是否已触发加载（_initListPanel）。 */
    _listAjaxTriggered: boolean = false;
    /** 观察稳定 modal 外壳，支持其内部 listContainer 被整体替换。 */
    _listPanelObserver: MutationObserver | null = null;
    /** 清单面板重绘防抖计时器。 */
    _listPanelSyncTimer: number | null = null;
    /** 清单原生数据加载超时计时器。 */
    _listPanelLoadTimer: number | null = null;
    /** 聚合 `/users/simple_lists` 全部分页的单飞任务。 */
    _listPanelPaginationPromise: Promise<void> | null = null;
    /** modal 源条目被替换时递增，阻止旧分页快照覆盖新容器。 */
    _listPanelPaginationGeneration: number = 0;
    /** 序号清单合并运行时配置（handle 时从设置加载，默认关闭直至加载完成）。 */
    _listMergeConfig: ListMergeConfig = {
        enabled: false,
        pattern: compileMergePattern(DEFAULT_LIST_MERGE_PATTERN),
        excludeNames: new Set()
    };
    /** 详情页清单面板显示配置（doc/207：默认排序 + 排序字段，handle 时加载）。 */
    _listDisplayConfig: ListDisplayConfig = {
        defaultSort: 'name-desc'
    };
    /** 评分组件重建防抖计时器。 */
    _ratingSyncDebounce: ReturnType<typeof setTimeout> | null = null;
    /** javdb 原生评价操作串行化链（quickSetHasWatch / quickConvertToFav）。 */
    _reviewChain: Promise<void> | null = null;
    /** 评价状态自动校验是否已执行（setupAutoReviewSync 单页只校验一次）。 */
    _autoSyncChecked: boolean = false;
    /** 「转为收藏」兜底事件是否已安装（vlt-checkbox 在评分条缺失时派发）。 */
    _convertToFavListenerInstalled: boolean = false;

    /** 返回插件名，供 PluginManager 注册去重。对应原 L5119-5121。 */
    getName(): string {
        return 'DetailPageButtonPlugin';
    }

    /** 仅在详情页激活（doc/140）。 */
    get pageTypes(): PageType[] {
        return ['detail'];
    }

    /** 注入评价状态冲突选择弹窗样式（doc/79）。 */
    async initCss(): Promise<string> {
        return reviewConflictCssRaw;
    }

    /**
     * 详情页主处理：隐藏视频控件；仅详情页时创建菜单按钮、挂钩想看/看過同步、
     * 注入快捷评分组件、安装同步监听器。对应原 L5126-5140。
     */
    async handle(): Promise<void> {
        this.hideVideoControls();
        if (window.isDetailPage) {
            try {
                this._listMergeConfig = await loadListMergeConfig();
            } catch (error) {
                clog.error(
                    '[JHS] 清单合并配置加载失败，已按关闭处理: ' +
                        (error instanceof Error ? error.message : String(error))
                );
            }
            try {
                const settings = await storageManager.getSetting();
                const validListSorts = [
                    'name-desc',
                    'name-asc',
                    'count-desc',
                    'count-asc',
                    'num-desc',
                    'num-asc'
                ];
                this._listDisplayConfig = {
                    defaultSort: validListSorts.includes(settings.listDefaultSort)
                        ? settings.listDefaultSort
                        : 'name-desc'
                };
            } catch (error) {
                clog.error(
                    '[JHS] 清单显示配置加载失败，已按默认处理: ' +
                        (error instanceof Error ? error.message : String(error))
                );
            }
            this.createMenuBtn();
            this.hookWantAndWatchedButtons();
            this.addQuickActionButtons();
            this.setupWantWatchedSyncListener();
            this.setupConvertToFavFallback();
            // doc/234：打开页面时自动校验「评分/已读/收藏」脚本与服务器状态并同步（autoServerSync 开关）
            try {
                const syncSettings = await storageManager.getSetting('autoServerSync', YES);
                _setupAutoReviewSync(this, syncSettings !== NO);
            } catch (error) {
                clog.error(
                    '[JHS] 评价状态自动校验配置加载失败，已按默认开启处理: ' +
                        (error instanceof Error ? error.message : String(error))
                );
            }
        }
    }

    /**
     * 创建详情页顶部工具按钮组（屏蔽/收藏/已观看/磁力过滤/字幕搜索）并绑定事件。
     * 对应原 L5141-5182。注入 .tabs 后方。
     */
    async createMenuBtn(): Promise<void> {
        return createDetailMenuButton(this);
    }

    /**
     * 按当前 JHS 记录状态刷新三个菜单按钮文案（屏蔽/收藏/已观看）。
     * 对应原 L5183-5204。末尾 case 无 break 合规（无下一分支可穿透）。
     * @param carNum 番号
     */
    async showStatus(carNum: string): Promise<void> {
        return showDetailMenuStatus(carNum);
    }

    hookWantAndWatchedButtons(): void { _hookWantAndWatchedButtons(this); }
    detectWantWatchedState(container: Element): WantWatchedState { return _detectWantWatchedState(container); }
    refreshWantWatchedBaseline(): void { _refreshWantWatchedBaseline(this); }
    async onWantAdded(): Promise<void> { return _onWantAdded(this); }
    async onWantRemoved(): Promise<void> { return _onWantRemoved(this); }
    async onWatchedAdded(): Promise<void> { return _onWatchedAdded(this); }
    async onWatchedRemoved(): Promise<void> { return _onWatchedRemoved(this); }
    async removeCarIfStatus(carNum: string, status: string): Promise<boolean> { return _removeCarIfStatus(carNum, status); }
    broadcastWantWatchedSync(payload: WantWatchedSyncPayload): void { _broadcastWantWatchedSync(payload); }
    setupWantWatchedSyncListener(): void { _setupWantWatchedSyncListener(this); }
    refreshItemStatusTag(carNum: string): void { _refreshItemStatusTag(this, carNum); }

    /**
     * 安装「转为收藏」兜底监听：清单自动收藏在评分条缺失时经自定义事件触发，
     * 与点击 `.jhs-fav-btn` 等价（同一 `quickConvertToFav` 路径，含服务器状态校验）。
     */
    setupConvertToFavFallback(): void {
        if (this._convertToFavListenerInstalled) return;
        this._convertToFavListenerInstalled = true;
        document.addEventListener(DETAIL_CONVERT_TO_FAV_EVENT, (event: Event) => {
            const carNum = (event as CustomEvent<{ carNum?: string }>).detail?.carNum;
            const currentCarNum = this.getPageInfo().carNum;
            if (
                !carNum ||
                !currentCarNum ||
                !carNumEquals(carNum, currentCarNum, featureFlags.caseInsensitiveCarNum)
            ) {
                return;
            }
            this._setRatingBusy(true);
            void this.quickConvertToFav().finally(() => {
                this._setRatingBusy(false);
                void this.showStatus(currentCarNum);
            });
        });
    }

    // ── 星星评分 + javdb 原生评价 API（dpb-rating.ts）─────────────────────

    addQuickActionButtons(): void { _addQuickActionButtons(this); }
    _buildRatingBar(nav: Element): void { _buildRatingBar(this, nav); }
    _injectRatingStyles(): void { _injectRatingStyles(); }
    _syncRatingBar(): void { _syncRatingBar(this); }
    _setRatingBusy(busy: boolean): void { _setRatingBusy(busy); }
    async quickSetHasWatch(score: number): Promise<void> { return _quickSetHasWatch(this, score); }
    async quickBlock(): Promise<void> { return _quickBlock(this); }
    async quickConvertToFav(): Promise<void> { return _quickConvertToFav(this); }
    async _triggerJavdbReview(score: number): Promise<void> { return _triggerJavdbReview(this, score); }
    async _triggerJavdbWant(): Promise<void> { return _triggerJavdbWant(this); }

    // ── 清单平铺面板（dpb-list-panel.ts）──────────────────────────────────

    _ensureListPanel(nav: HTMLElement): void { _ensureListPanel(this, nav); }
    _bindListPanelControls(panel: DetailListPanelElement): void { _bindListPanelControls(this, panel); }
    _forwardListPanelChange(panel: DetailListPanelElement, displayInput: HTMLInputElement): void { _forwardListPanelChange(this, panel, displayInput); }
    _initListPanel(forceReload = false): void { _initListPanel(this, forceReload); }
    _syncListPanelInputState(sourceInput: HTMLInputElement): void { _syncListPanelInputState(this, sourceInput); }
    _updateListPanelEntryState(input: HTMLInputElement): void { _updateListPanelEntryState(input); }
    _scheduleListPanelSync(delay = 48): void { _scheduleListPanelSync(this, delay); }
    _renderListPanel(): void { _renderListPanel(this); }
    _createListPanelEntry(source: Element): DetailListEntry | null { return _createListPanelEntry(this, source); }
    _applyListPanelView(panel: DetailListPanelElement): void { _applyListPanelView(panel); }
    _showListPanelLoading(panel: DetailListPanelElement): void { _showListPanelLoading(this, panel); }
    _showListPanelError(panel: DetailListPanelElement, message: string): void { _showListPanelError(this, panel, message); }
    _isListContainerLoaded(container: Element | null): container is Element { return _isListContainerLoaded(container); }
    _startListPanelLoadTimeout(panel: DetailListPanelElement): void { _startListPanelLoadTimeout(this, panel); }
    _clearListPanelLoadTimeout(): void { _clearListPanelLoadTimeout(this); }
    _loadAllListPages(panel: DetailListPanelElement, container: HTMLElement): void { _loadAllListPages(this, panel, container); }
    async _fetchAllListPageEntries(videoId: string, onPage?: ListPanelPageCallback): Promise<Element[]> { return _fetchAllListPageEntries(videoId, onPage); }
    _showListPanelNotice(panel: DetailListPanelElement, message: string): void { _showListPanelNotice(this, panel, message); }
    _clearListPanelNotice(panel: DetailListPanelElement): void { _clearListPanelNotice(panel); }

    // ── 字幕搜索与预览（dpb-subtitle.ts）──────────────────────────────────

    searchXunLeiSubtitle(carNum: string): void { _searchXunLeiSubtitle(this, carNum); }
    async previewSubtitle(url: string, filename: string): Promise<void> { return _previewSubtitle(url, filename); }

    // ── 纯 DOM 辅助（dpb-helpers.ts）──────────────────────────────────────

    _waitForDomChange(selector: string, ms: number): Promise<Element | null> { return _waitForDomChange(selector, ms); }
    _waitForEl(fn: () => unknown, ms: number): Promise<unknown> { return _waitForEl(fn, ms); }

    // ── 菜单按钮操作（保留在类内）─────────────────────────────────────────

    /**
     * 收藏当前影片（写入 JHS favorite）。对应原 L6112-6124。
     */
    async favoriteOne(): Promise<void> {
        const pageInfo = this.getPageInfo();
        await storageManager.saveCar({
            carNum: pageInfo.carNum!,
            url: pageInfo.url ?? undefined,
            names: pageInfo.actress ?? undefined,
            actionType: FAVORITE_ACTION,
            publishTime: pageInfo.publishTime ?? undefined
        });
        // 只需等本地持久化（journal/GM 写入）落盘；后台上传不阻塞关页（doc/37）
        const clr = this.getBean('CarListReaderPlugin');
        if (clr) {
            await clr.waitForPendingJournal();
        }
        this.showStatus(pageInfo.carNum!).then();
        refresh();
        utils.closePage();
    }

    /**
     * 标记当前影片为已观看（写入 JHS hasWatch）。对应原 L6125-6137。
     */
    async hasWatchOne(): Promise<void> {
        const pageInfo = this.getPageInfo();
        await storageManager.saveCar({
            carNum: pageInfo.carNum!,
            url: pageInfo.url ?? undefined,
            names: pageInfo.actress ?? undefined,
            actionType: HAS_WATCH_ACTION,
            publishTime: pageInfo.publishTime ?? undefined
        });
        // 只需等本地持久化（journal/GM 写入）落盘；后台上传不阻塞关页（doc/37）
        const clr = this.getBean('CarListReaderPlugin');
        if (clr) {
            await clr.waitForPendingJournal();
        }
        this.showStatus(pageInfo.carNum!).then();
        refresh();
        utils.closePage();
    }

    /**
     * 屏蔽当前影片。对应原 L6267-6306。
     * @param event 点击事件（可 null）
     */
    async filterOne(event: MouseEvent | null): Promise<void> {
        if (event) {
            event.preventDefault();
        }
        const pageInfo = this.getPageInfo();
        utils.q(event, `是否屏蔽${pageInfo.carNum}?`, async () => {
            await storageManager.saveCar({
                carNum: pageInfo.carNum!,
                url: pageInfo.url ?? undefined,
                names: pageInfo.actress ?? undefined,
                actionType: FILTER_ACTION,
                publishTime: pageInfo.publishTime ?? undefined
            });
            // 只需等本地持久化（journal/GM 写入）落盘；后台上传不阻塞关页（doc/37）
            const clr = this.getBean('CarListReaderPlugin');
            if (clr) {
                await clr.waitForPendingJournal();
            }
            this.showStatus(pageInfo.carNum!).then();
            refresh();
            utils.closePage();
        });
    }

    /**
     * 快进预览视频 5 秒（预览视频/iframe/容器/按钮多路径处理）。对应原 L6307-6338。
     */
    speedVideo(): void {
        if ($('#preview-video').is(':visible')) {
            const videoEl = document.getElementById('preview-video') as HTMLVideoElement | null;
            if (videoEl) {
                videoEl.muted = false;
                videoEl.controls = false;
                if (videoEl.currentTime + 5 < videoEl.duration) {
                    videoEl.currentTime += 5;
                } else {
                    show.info('预览视频结束, 已回到开头');
                    videoEl.currentTime = 1;
                }
            }
            return;
        }
        const $iframe = $('iframe[id^="layui-layer-iframe"]');
        if ($iframe.length > 0) {
            ($iframe[0] as HTMLIFrameElement).contentWindow?.postMessage('speedVideo', '*');
            return;
        }
        const $container = $('.preview-video-container');
        if ($container.length > 0) {
            $container[0].click();
            const videoEl = document.getElementById('preview-video') as HTMLVideoElement | null;
            if (videoEl) {
                videoEl.currentTime += 5;
                videoEl.muted = false;
            }
        } else {
            $('#javTrailersBtn').click();
        }
    }

    /**
     * 鼠标移入预览视频时显示原生控件。对应原 L6339-6343。
     */
    hideVideoControls(): void {
        $(document).on('mouseenter', '#preview-video', function (this: HTMLElement) {
            $(this).prop('controls', true);
        });
    }
}
