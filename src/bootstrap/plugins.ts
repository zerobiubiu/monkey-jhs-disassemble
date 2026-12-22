/**
 * 启动序列 · 插件注册（P2 从 `main.tsx` 提取）。
 *
 * 规范 3.3.6：组合根「负责创建适配器、仓储实现、事件总线、事务管理器，
 * 并装配用例与路由」。插件的实例化与注册正是这一步。
 *
 * 站点拆分（doc/139 Runtime V2）：
 *   - JavDB：36 个常驻插件 + 5 个 feature-flag 可插拔插件（共 41）；
 *   - MissAV：6 个专属插件；
 *   - 合计 47 个，与 docs/reference/plugin-catalog.md、check:docs 校验口径一致。
 *
 * 增删插件必须同步：本文件 + `plugins/plugin-registry.ts` + `docs/reference/plugin-catalog.md`，
 * 由 `bun run check:docs` 校验漂移。
 */
import '@plugins/list-page/batch-lists/task-control';

import { featureFlags } from '@platform/runtime/feature-flags';
import { isJavdbSite, isMissavSite } from '@constants/site';
import { PluginManager } from '@plugins/plugin-manager';

// JavDB 常驻插件
import { ActressInfoPlugin } from '@plugins/actress-info-plugin';
import { AutoPagePlugin } from '@plugins/auto-page-plugin';
import { BlacklistPlugin } from '@plugins/blacklist-plugin';
import { CarListReaderPlugin } from '@plugins/car-status-sync/car-list-reader-plugin';
import { JavdbMissavSavedPlugin } from '@plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin';
import { DetailPageButtonPlugin } from '@plugins/detail-page-button-plugin';
import { DetailPagePlugin } from '@plugins/detail-page-plugin';
import { FavoriteActressesPlugin } from '@plugins/favorite-actresses-plugin';
import { Fc2Plugin } from '@plugins/fc2-plugin';
import { FoldCategoryPlugin } from '@plugins/fold-category-plugin';
import { HighlightMagnetPlugin } from '@plugins/highlight-magnet-plugin';
import { HistoryPlugin } from '@plugins/history-plugin';
import { HitShowPlugin } from '@plugins/hit-show-plugin';
import { KeyPageTurningPlugin } from '@plugins/key-page-turning-plugin';
import { ListPagePlugin } from '@plugins/list-page-plugin';
import { ListReadingStatusPlugin } from '@plugins/list-reading-status-plugin';
import { ListReflowPlugin } from '@plugins/list-reflow/list-reflow-plugin';
import { ListWaterfallPlugin } from '@plugins/list-waterfall-plugin';
import { ModMyListOpenWayPlugin } from '@plugins/mod-my-list-open-way-plugin';
import { ModalListDisablerPlugin } from '@plugins/modal-list-disabler-plugin';
import { NavBarPlugin } from '@plugins/nav-bar-plugin';
import { NewVideoPlugin } from '@plugins/new-video-plugin';
import { OtherSitePlugin } from '@plugins/other-site-plugin';
import { PageSortPlugin } from '@plugins/page-sort-plugin';
import { PreviewVideoPlugin } from '@plugins/preview-video-plugin';
import { RatingDisplayPlugin } from '@plugins/rating-display/rating-display-plugin';
import { RelatedPlugin } from '@plugins/related-plugin';
import { ReviewPlugin } from '@plugins/review-plugin';
import { SettingPlugin } from '@plugins/setting-plugin';
import { ShortcutPlugin } from '@plugins/shortcuts/shortcut-plugin';
import { SiteTagFilterPlugin } from '@plugins/site-tag-filter/site-tag-filter-plugin';
import { StatusTagFilterPlugin } from '@plugins/status-tag-filter-plugin';
import { Top250Plugin } from '@plugins/top250-plugin';
import { VideoListsTagPlugin } from '@plugins/video-lists-tag/vlt-plugin';
import { VisitHistoryPlugin } from '@plugins/visit-history-plugin';
import { WantAndWatchedVideosPlugin } from '@plugins/want-and-watched-videos-plugin';

// JavDB 升级新插件（feature flag 可插拔）
import { Fc2By123AvPlugin } from '@plugins/fc2-123av/fc2-by-123av-plugin';
import { ImageRecognitionPlugin } from '@plugins/image-recognition-plugin';
import { MagnetHubPlugin } from '@plugins/magnet-hub-plugin';
import { ScreenShotPlugin } from '@plugins/screenshot-plugin';
import { TranslatePlugin } from '@plugins/translate-plugin';

// MissAV 专属插件
import { MissavAutoPagePlugin } from '@plugins/missav-auto-page/missav-auto-page-plugin';
import { MissavCardGroupPlugin } from '@plugins/missav-card-group/missav-card-group-plugin';
import { MissavQuickCopyPlugin } from '@plugins/missav-quick-copy-plugin';
import { MissavStatusFilterPlugin } from '@plugins/missav-status-filter/missav-status-filter-plugin';
import { MissavStatusTagPlugin } from '@plugins/car-status-sync/missav-status-tag-plugin';
import { MissavVideoPreviewPlugin } from '@plugins/missav-video-preview/missav-video-preview-plugin';

/**
 * 创建插件管理器并按站点注册插件。
 *
 * 注意：`pluginManager` 不暴露到 `unsafeWindow`，只在模块内与
 * `BasePlugin.pluginManager` 中访问。
 */
export function createPluginManager(): PluginManager {
    const manager = new PluginManager();

    if (isJavdbSite) {
        manager.register(ListPagePlugin);
        manager.register(AutoPagePlugin);
        manager.register(FoldCategoryPlugin);
        manager.register(HistoryPlugin);
        manager.register(SettingPlugin);
        manager.register(ShortcutPlugin);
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
        manager.register(JavdbMissavSavedPlugin);
        manager.register(VisitHistoryPlugin);
        manager.register(ListReflowPlugin);
        // 升级新插件（feature flag 可插拔）
        if (featureFlags.translatePlugin) manager.register(TranslatePlugin, 'translatePlugin');
        if (featureFlags.screenShotPlugin) manager.register(ScreenShotPlugin, 'screenShotPlugin');
        if (featureFlags.magnetHubPlugin) manager.register(MagnetHubPlugin, 'magnetHubPlugin');
        if (featureFlags.imageRecognitionPlugin) {
            manager.register(ImageRecognitionPlugin, 'imageRecognitionPlugin');
        }
        if (featureFlags.fc2By123AvPlugin) {
            manager.register(Fc2By123AvPlugin, 'fc2By123AvPlugin');
        }
    }

    // MissAV 只注册自己的插件。
    if (isMissavSite) {
        manager.register(MissavStatusTagPlugin);
        manager.register(MissavQuickCopyPlugin);
        manager.register(MissavAutoPagePlugin);
        manager.register(MissavStatusFilterPlugin);
        manager.register(MissavCardGroupPlugin);
        manager.register(MissavVideoPreviewPlugin);
    }

    return manager;
}