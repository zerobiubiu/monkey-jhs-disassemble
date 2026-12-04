// 鉴黄师 用户脚本入口
//
// 由 archetype/jhs.user.js（单文件 11000+ 行混淆脚本）拆分重构而来。
// 原整体逻辑曾迁入 src/legacy/jhs.ts（@ts-nocheck）作为过渡载体，
// 现已将其全部内容移入本文件并完成类型化（去 @ts-nocheck），
// src/legacy 目录随之废弃删除。
// 入口负责触发启动序列执行，保证打包产物在功能逻辑与执行效果上
// 与原始脚本一致。后续将逐步把各模块从本文件进一步提取为正式 TS 模块。
//
// 详见 doc/ 目录下的迁移文档。

import './core/libs';

// 常量
import { isJavdbSite, isMissavSite } from './constants/site';

// 核心模块
import { CSS_PLACEHOLDER, fillCssPlaceholder, injectCss } from './core/style-injector';
import { loadGfriends, filetreeDb } from './core/gfriends';
import { WebDavClient } from './core/webdav';
import { createLoading } from './core/loading';
import { show } from './core/toast';
import { VIEWER_CONFIG } from './core/viewer';
import { jsxToString } from './core/jsx-to-string';
import { Logger } from './core/logger';
import { StorageManager } from './core/storage-manager';
import { invalidateCachesFor } from './core/storage/cache-invalidation';
import { CommonUtil } from './core/common-util';
import { GmHttp } from './core/gm-http';
import { setupLayerWrapper } from './core/layer-wrapper';
import { setupTooltip } from './core/tooltip';
import { encryptCredential, decryptCredential } from './core/webdav-crypto';
import { featureFlags } from './core/feature-flags';
import { registerDiagnosticsMenu } from './core/plugin-diagnostics';
import { initPageContext, isJavdbHomePath } from './core/page-context';
import { siteSelector } from './core/util/site/selectors';
import { storageRevision } from './core/storage-revision';
import { persistentDataStore } from './core/storage/persistent-data-store';
import { migratePersistentData } from './core/storage/persistent-data-migration';

// 组件
import { TemporaryImageContainer } from './components/image-preview/temporary-image-container';

// 插件
import { PluginManager } from './plugins/plugin-manager';
import { DetailPagePlugin } from './plugins/detail-page-plugin';
import { HighlightMagnetPlugin } from './plugins/highlight-magnet-plugin';
import { FoldCategoryPlugin } from './plugins/fold-category-plugin';
import { ActressInfoPlugin } from './plugins/actress-info-plugin';
import { HitShowPlugin } from './plugins/hit-show-plugin';
import { Top250Plugin } from './plugins/top250-plugin';
import { NavBarPlugin } from './plugins/nav-bar-plugin';
import { OtherSitePlugin } from './plugins/other-site-plugin';
import { ReviewPlugin } from './plugins/review-plugin';
import { AutoPagePlugin } from './plugins/auto-page-plugin';
import { BlacklistPlugin } from './plugins/blacklist-plugin';
import { WantAndWatchedVideosPlugin } from './plugins/want-and-watched-videos-plugin';
import { RelatedPlugin } from './plugins/related-plugin';
import { FavoriteActressesPlugin } from './plugins/favorite-actresses-plugin';
import { NewVideoPlugin } from './plugins/new-video-plugin';
import { HistoryPlugin } from './plugins/history-plugin';
import { SettingPlugin } from './plugins/setting-plugin';
import { DetailPageButtonPlugin } from './plugins/detail-page-button-plugin';
import { ListReflowPlugin } from './plugins/list-reflow/list-reflow-plugin';
import { ListPagePlugin } from './plugins/list-page-plugin';
import { PreviewVideoPlugin } from './plugins/preview-video-plugin';
import { RatingDisplayPlugin } from './plugins/rating-display/rating-display-plugin';
import { Fc2Plugin } from './plugins/fc2-plugin';
import { KeyPageTurningPlugin } from './plugins/key-page-turning-plugin';
import { ModMyListOpenWayPlugin } from './plugins/mod-my-list-open-way-plugin';
import { PageSortPlugin } from './plugins/page-sort-plugin';
import { SiteTagFilterPlugin } from './plugins/site-tag-filter/site-tag-filter-plugin';
import { StatusTagFilterPlugin } from './plugins/status-tag-filter-plugin';
import { ListWaterfallPlugin } from './plugins/list-waterfall-plugin';
import { ListReadingStatusPlugin } from './plugins/list-reading-status-plugin';
import { ModalListDisablerPlugin } from './plugins/modal-list-disabler-plugin';
import { VideoListsTagPlugin } from './plugins/video-lists-tag/vlt-plugin';
import { CarListReaderPlugin } from './plugins/car-status-sync/car-list-reader-plugin';
import { VisitHistoryPlugin } from './plugins/visit-history-plugin';
import { MissavStatusTagPlugin } from './plugins/car-status-sync/missav-status-tag-plugin';
import { MissavQuickCopyPlugin } from './plugins/missav-quick-copy-plugin';
import { MissavAutoPagePlugin } from './plugins/missav-auto-page/missav-auto-page-plugin';
import { MissavStatusFilterPlugin } from './plugins/missav-status-filter/missav-status-filter-plugin';
import { MissavVideoPreviewPlugin } from './plugins/missav-video-preview/missav-video-preview-plugin';
import { TranslatePlugin } from './plugins/translate-plugin';
import { ScreenShotPlugin } from './plugins/screenshot-plugin';
import { MagnetHubPlugin } from './plugins/magnet-hub-plugin';
import { ImageRecognitionPlugin } from './plugins/image-recognition-plugin';
import { Fc2By123AvPlugin } from './plugins/fc2-by-123av-plugin';

// 样式（最后注入）
import loadingCssRaw from './styles/loading.css?raw';
import viewerCssRaw from './styles/viewer.css?raw';
import loggerCssRaw from './styles/logger.css?raw';
import javdbSiteCssRaw from './styles/javdb-site.css?raw';
import commonToolbarCssRaw from './styles/common-toolbar.css?raw';
import aNormalButtonsCssRaw from './styles/a-normal-buttons.css?raw';
import accessibilityCssRaw from './styles/accessibility.css?raw';
import designTokensCssRaw from './styles/design-tokens.css?raw';
import filterChipBaseCssRaw from './styles/filter-chip-base.css?raw';

// ===== 全局 Window 接口扩展 =====
// 声明启动序列挂载到 window 的运行时属性类型。
// unsafeWindow 由 src/types/globals.d.ts 声明为 any，无需在此声明。
declare global {
    interface Window {
        utils: CommonUtil;
        gmHttp: GmHttp;
        storageManager: StorageManager;
        loadGfriends: typeof loadGfriends;
        filetreeDb: typeof filetreeDb;
        WebDavClient: typeof WebDavClient;
        refresh: () => void;
        cleanCache_filter_actor_actress_car_list: () => void;
        clean_cacheSettingObj: () => void;
        loading: typeof createLoading;
        show: typeof show;
        showImageViewer: (src: string | Element, alt?: string) => void;
        clog: Logger;
        encryptCredential: typeof encryptCredential;
        decryptCredential: typeof decryptCredential;
        isDetailPage: boolean;
        isListPage: boolean;
        isFc2Page: boolean;
    }
}

// ===== CSS replace（原 M/N/j/E/F/H → 语义化命名） =====
let javdbHideNavCss: string = '';
if (window.location.href.includes('hideNav=1')) {
    javdbHideNavCss =
        '\n        .main-nav,#search-bar-container {\n            display: none !important;\n        }\n        \n        html {\n            padding-top:0px!important;\n        }\n    ';
}
// doc/51：首页隐藏站点原生「大封面 / 小封面」切换（选择器取自注册表；非首页替换为空串）
const hideCoverSizeCss = isJavdbHomePath()
    ? `${siteSelector('listCoverSizeSwitch')}{display:none!important;}`
    : '';
const javdbSiteCss = fillCssPlaceholder(
    fillCssPlaceholder(javdbSiteCssRaw, CSS_PLACEHOLDER.hideNav, javdbHideNavCss),
    CSS_PLACEHOLDER.hideCoverSize,
    hideCoverSizeCss
);
function generateScrollbarCss(): string {
    const scrollbarSelectors: string[] = [
        '.jhs-scrollbar',
        '.content-panel',
        '.tabulator-tableholder',
        '.has-navbar-fixed-top',
        '.layui-layer-content'
    ];
    const appendPseudo = (selectors: string[], pseudo: string) =>
        selectors.map((selector: string) => `${selector}${pseudo}`).join(',');
    const trackPseudo = '::-webkit-scrollbar-track';
    const thumbPseudo = '::-webkit-scrollbar-thumb';
    const thumbHoverPseudo = '::-webkit-scrollbar-thumb:hover';
    return `\n    ${appendPseudo(scrollbarSelectors, '::-webkit-scrollbar')}{width:6px;height:6px;}\n    ${appendPseudo(scrollbarSelectors, trackPseudo)}{background:#f1f1f1;border-radius:10px;}\n    ${appendPseudo(scrollbarSelectors, thumbPseudo)}{background:#888;border-radius:10px;}\n    ${appendPseudo(scrollbarSelectors, thumbHoverPseudo)}{background:#555;}\n    `
        .trim()
        .replace(/\n/g, '');
}
const commonToolbarCss = fillCssPlaceholder(
    commonToolbarCssRaw,
    CSS_PLACEHOLDER.scrollbar,
    generateScrollbarCss()
);
if (isJavdbSite) {
    injectCss(javdbSiteCss);
}
injectCss(aNormalButtonsCssRaw);
injectCss(commonToolbarCss);
injectCss(accessibilityCssRaw);
injectCss(designTokensCssRaw);
injectCss(filterChipBaseCssRaw);

// ===== 运行时全局挂载（utils/gmHttp/storageManager/gt/lt/De） =====
window.utils = new CommonUtil();
window.gmHttp = new GmHttp();
window.storageManager = new StorageManager();
window.loadGfriends = loadGfriends;
window.filetreeDb = filetreeDb;
window.WebDavClient = WebDavClient;

// ===== BroadcastChannel 跨标签页刷新/清缓存（原 G → refreshChannel） =====
const refreshChannel = new BroadcastChannel('channel-refresh');
window.refresh = function () {
    refreshChannel.postMessage({
        type: 'refresh'
    });
};
window.cleanCache_filter_actor_actress_car_list = function () {
    refreshChannel.postMessage({
        type: 'cleanCache_filter_actor_actress_car_list'
    });
};
window.clean_cacheSettingObj = function () {
    refreshChannel.postMessage({
        type: 'clean_cacheSettingObj'
    });
};

// ===== loading CSS 注入 + loading/show 挂载 =====
injectCss(loadingCssRaw);
window.loading = createLoading;
window.show = show;

// ===== 图片查看器（原 window.showImageViewer） =====
(function () {
    function resetOverflow(delay = 10) {
        setTimeout(() => {
            const shadeCount = document.querySelectorAll('.layui-layer-shade').length;
            document.documentElement.style.overflow = shadeCount > 0 ? 'hidden' : '';
        }, delay);
    }
    injectCss(viewerCssRaw);
    window.showImageViewer = function (src: string | Element, alt: string = '') {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- jQuery object from untyped $
        let container: any;
        let isTemporary = false;
        if (typeof src == 'string' || src instanceof String) {
            container = $(
                jsxToString(<TemporaryImageContainer src={String(src)} alt={alt} />)
            ).appendTo('body');
            isTemporary = true;
        } else {
            container = $(src);
        }
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Viewer.js instance, untyped global
        const viewerRef: { current: any } = { current: null };
        const viewerOptions = VIEWER_CONFIG({
            container,
            isTemporary,
            resetOverflow,
            viewerRef
        });
        viewerRef.current = new Viewer(container[0], viewerOptions as unknown as Viewer.Options);
        viewerRef.current.show();
    };
})();

// ===== 日志控制台 clog + 全局异常捕获（原 async IIFE） =====
(async function () {
    injectCss(loggerCssRaw);
    try {
        if (unsafeWindow.parent.clog && typeof unsafeWindow.parent.clog.log == 'function') {
            window.clog = unsafeWindow.parent.clog;
        } else {
            window.clog = new Logger();
        }
    } catch (err) {
        console.error('创建日志控制台出现异常', err);
        window.clog = new Logger();
    }
    (function () {
        const logger = window.clog || console;
        window.addEventListener('error', function (event) {
            const filename = event.filename;
            const message = event.message;
            if (!filename.includes('javdb')) {
                logger.error(`[全局 Error 异常捕获] ${message} 来源: ${filename}`);
            }
        });
        window.addEventListener('unhandledrejection', function (event) {
            const reason = event.reason;
            const reasonMessage = (reason == null ? undefined : reason.message) ?? '';
            if (reasonMessage.includes('play()')) {
                return;
            }
            if (reasonMessage.includes('The element has no supported sources')) {
                show.error('播放失败, 请检查是否已对节点分流?');
                logger.error('播放失败, 请检查是否已对节点分流?');
                return;
            }
            if (reasonMessage.includes('<span>1005</span>') && reasonMessage.includes('fc2ppvdb')) {
                return;
            }
            const logMessage = `[全局 Promise 异常捕获] ${reason.message || reason}`;
            logger.error(logMessage, reason);
            event.preventDefault();
        });
    })();
    document.addEventListener('mousedown', (event) => {
        const clog = window.clog;
        if (!clog.isInitialized || !clog.container) {
            return;
        }
        const target = event.target as HTMLElement;
        const loggerSelectors = [
            '.console-logger-container',
            '.layui-layer-shade',
            '.loading-container'
        ].join(',');
        if (target.closest(loggerSelectors)) {
            clog.highZIndex();
        } else {
            clog.lowZIndex();
        }
    });
})();

// ===== Tooltip =====
setupTooltip();

// WebDav 加密/解密辅助函数挂载到 window，供 setting-plugin 以 window.encryptCredential / .decryptCredential 访问
window.encryptCredential = encryptCredential;
window.decryptCredential = decryptCredential;
setupLayerWrapper();

// 库 CSS（layer/toastify/viewer/tabulator）已由 src/core/libs.ts 以 ESM import
// 打包进产物，运行时注入 <style>，不再走 utils.importResource CDN 动态加载。

// ===== 启动序列：按站点注册常驻插件与可选插件 =====
const pluginManager: PluginManager = (function () {
    const manager = new PluginManager();
    // pluginManager 仅通过模块级 const + this.pluginManager 内部访问，不暴露到 unsafeWindow
    if (isJavdbSite) {
        manager.register(ListPagePlugin);
        manager.register(AutoPagePlugin);
        manager.register(FoldCategoryPlugin);
        manager.register(HistoryPlugin);
        manager.register(SettingPlugin);
        manager.register(NavBarPlugin);
        manager.register(HitShowPlugin);
        manager.register(Top250Plugin);
        manager.register(DetailPagePlugin);
        manager.register(ReviewPlugin);
        manager.register(DetailPageButtonPlugin);
        manager.register(HighlightMagnetPlugin);
        manager.register(PreviewVideoPlugin);
        manager.register(ActressInfoPlugin);
        manager.register(OtherSitePlugin);
        manager.register(WantAndWatchedVideosPlugin);
        manager.register(RelatedPlugin);
        manager.register(BlacklistPlugin);
        manager.register(FavoriteActressesPlugin);
        manager.register(NewVideoPlugin);
        manager.register(RatingDisplayPlugin);
        manager.register(Fc2Plugin);
        manager.register(KeyPageTurningPlugin);
        manager.register(ModMyListOpenWayPlugin);
        manager.register(PageSortPlugin);
        manager.register(StatusTagFilterPlugin);
        manager.register(SiteTagFilterPlugin);
        manager.register(ListWaterfallPlugin);
        manager.register(ListReadingStatusPlugin);
        manager.register(ModalListDisablerPlugin);
        manager.register(VideoListsTagPlugin);
        manager.register(CarListReaderPlugin);
        manager.register(VisitHistoryPlugin);
        manager.register(ListReflowPlugin);
        // 升级新插件（feature flag 可插拔）
        if (featureFlags.translatePlugin) manager.register(TranslatePlugin, 'translatePlugin');
        if (featureFlags.screenShotPlugin) manager.register(ScreenShotPlugin, 'screenShotPlugin');
        if (featureFlags.magnetHubPlugin) manager.register(MagnetHubPlugin, 'magnetHubPlugin');
        if (featureFlags.imageRecognitionPlugin) manager.register(ImageRecognitionPlugin, 'imageRecognitionPlugin');
        if (featureFlags.fc2By123AvPlugin) manager.register(Fc2By123AvPlugin, 'fc2By123AvPlugin');
    }
    // MissAV 只注册自己的插件。
    if (isMissavSite) {
        manager.register(MissavStatusTagPlugin);
        manager.register(MissavQuickCopyPlugin);
        manager.register(MissavAutoPagePlugin);
        manager.register(MissavStatusFilterPlugin);
        manager.register(MissavVideoPreviewPlugin);
    }
    return manager;
})();

// ===== 启动序列：页面判定（先于 CSS/插件）+ storage 迁移 + 插件执行 =====
(async function () {
  try {
    // 页面判定先于 processCss（doc/139 Runtime V2：PluginManager 按 pageType 过滤）
    const ctx = initPageContext();
    window.isDetailPage = ctx.isDetailPage;
    window.isListPage = ctx.isListPage;
    window.isFc2Page = ctx.isFc2Page;
    await pluginManager.processCss();
    // 版本化数据迁移（doc/135）：首次升级执行全部迁移，后续启动仅读取版本号（~1ms）。
    // 迁移失败不能拖垮整个启动序列——否则所有插件都不会执行（doc/81 P2-7）。
    if (isJavdbSite) {
        try {
            await storageManager.runMigrations();
        } catch (error: unknown) {
            window.clog.error('存储迁移失败，继续启动其余插件', error);
        }
        try {
            await persistentDataStore.initialize();
            await migratePersistentData(persistentDataStore);
        } catch (error: unknown) {
            let migrationPhase: string | undefined;
            try {
                migrationPhase = (
                    await persistentDataStore.getMeta<{ key: string; phase?: string }>(
                        'persistent-data-v1'
                    )
                )?.phase;
            } catch {
                migrationPhase = undefined;
            }
            if (
                migrationPhase === 'verified' ||
                migrationPhase === 'cleanup-pending' ||
                migrationPhase === 'complete'
            ) {
                persistentDataStore.activate();
            } else {
                persistentDataStore.deactivate();
            }
            window.clog.error('大型持久数据迁移失败，将保留可用的持久数据路径', error);
        }
    }
    // 存储修订号追踪（doc/144 Storage V2：跨标签页缓存失效）
    storageRevision.init();
    storageRevision.onRemoteChange(() => {
        // doc/39：数据写入（car_list/清单）**只**清数据缓存 —— 不再连带清设置缓存，
        // 否则详情页 iframe 的每次写库都会让父页下次点卡片时走 IndexedDB 读，
        // 而该读会排在写事务之后 → 表现为「打开新视频弹窗要等旧视频操作落库完成」。
        invalidateCachesFor('data', storageManager);
    });
    // 设置缓存由**设置写入**单独失效（storageRevision.incrementSettings）
    storageRevision.onSettingsChange(() => {
        invalidateCachesFor('settings', storageManager);
    });
    if (isJavdbSite && /(^|;)\s*locale\s*=\s*en\s*($|;)/i.test(document.cookie)) {
        show.error('请切换到中文语言下才可正常使用本脚本', {
            duration: -1
        });
    }
    await pluginManager.processPlugins();
    // 自动备份：插件执行后触发（每天第一次打开 / 每次打开，由设置控制）
    if (isJavdbSite) {
        const settingPlugin = pluginManager.getBean('SettingPlugin');
        if (settingPlugin) {
            settingPlugin.autoBackup().catch((err: unknown) => window.clog.error('自动备份失败', err));
        }
    }
    // 插件诊断菜单（doc/133 提取至 src/core/plugin-diagnostics.ts）
    registerDiagnosticsMenu(pluginManager);
    // 页面卸载时销毁所有插件资源（doc/139 Runtime V2）
    window.addEventListener('beforeunload', () => pluginManager.destroyAll());
  } catch (error: unknown) {
    // 启动序列总兜底：任何未预期异常都记录而非静默中断（doc/81 P2-7）
    window.clog.error('启动序列未预期失败', error);
  }
})();
