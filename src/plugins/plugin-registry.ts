/**
 * 插件注册表类型映射 —— getBean 的类型安全基础。
 *
 * PluginMap 将插件名（getName() 返回值）映射到具体插件类，
 * 使 PluginManager.getBean / BasePlugin.getBean 返回精确类型
 * 而非 any / BasePlugin | undefined。
 *
 * 新增插件时在此添加一行映射即可。
 */
import type { ActressInfoPlugin } from '@plugins/actress-info-plugin';
import type { AutoPagePlugin } from '@plugins/auto-page-plugin';
import type { BlacklistPlugin } from '@plugins/blacklist-plugin';
import type { DetailPageButtonPlugin } from '@plugins/detail-page-button-plugin';
import type { DetailPagePlugin } from '@plugins/detail-page-plugin';
import type { FavoriteActressesPlugin } from '@plugins/favorite-actresses-plugin';
import type { Fc2By123AvPlugin } from '@plugins/fc2-123av/fc2-by-123av-plugin';
import type { Fc2Plugin } from '@plugins/fc2-plugin';
import type { FoldCategoryPlugin } from '@plugins/fold-category-plugin';
import type { HighlightMagnetPlugin } from '@plugins/highlight-magnet-plugin';
import type { HistoryPlugin } from '@plugins/history-plugin';
import type { HitShowPlugin } from '@plugins/hit-show-plugin';
import type { ImageRecognitionPlugin } from '@plugins/image-recognition-plugin';
import type { KeyPageTurningPlugin } from '@plugins/key-page-turning-plugin';
import type { ListPagePlugin } from '@plugins/list-page-plugin';
import type { ListReadingStatusPlugin } from '@plugins/list-reading-status-plugin';
import type { ListReflowPlugin } from '@plugins/list-reflow/list-reflow-plugin';
import type { ListWaterfallPlugin } from '@plugins/list-waterfall-plugin';
import type { MagnetHubPlugin } from '@plugins/magnet-hub-plugin';
import type { MissavAutoPagePlugin } from '@plugins/missav-auto-page/missav-auto-page-plugin';
import type { MissavCardGroupPlugin } from '@plugins/missav-card-group/missav-card-group-plugin';
import type { MissavQuickCopyPlugin } from '@plugins/missav-quick-copy-plugin';
import type { MissavStatusFilterPlugin } from '@plugins/missav-status-filter/missav-status-filter-plugin';
import type { MissavVideoPreviewPlugin } from '@plugins/missav-video-preview/missav-video-preview-plugin';
import type { ModalListDisablerPlugin } from '@plugins/modal-list-disabler-plugin';
import type { ModMyListOpenWayPlugin } from '@plugins/mod-my-list-open-way-plugin';
import type { NavBarPlugin } from '@plugins/nav-bar-plugin';
import type { NewVideoPlugin } from '@plugins/new-video-plugin';
import type { OtherSitePlugin } from '@plugins/other-site-plugin';
import type { PageSortPlugin } from '@plugins/page-sort-plugin';
import type { PreviewVideoPlugin } from '@plugins/preview-video-plugin';
import type { RatingDisplayPlugin } from '@plugins/rating-display/rating-display-plugin';
import type { RelatedPlugin } from '@plugins/related-plugin';
import type { ReviewPlugin } from '@plugins/review-plugin';
import type { ScreenShotPlugin } from '@plugins/screenshot-plugin';
import type { SettingPlugin } from '@plugins/setting-plugin';
import type { ShortcutPlugin } from '@plugins/shortcuts/shortcut-plugin';
import type { SiteTagFilterPlugin } from '@plugins/site-tag-filter/site-tag-filter-plugin';
import type { StatusTagFilterPlugin } from '@plugins/status-tag-filter-plugin';
import type { Top250Plugin } from '@plugins/top250-plugin';
import type { TranslatePlugin } from '@plugins/translate-plugin';
import type { VisitHistoryPlugin } from '@plugins/visit-history-plugin';
import type { WantAndWatchedVideosPlugin } from '@plugins/want-and-watched-videos-plugin';
import type { CarListReaderPlugin } from '@plugins/car-status-sync/car-list-reader-plugin';
import type { JavdbMissavSavedPlugin } from '@plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin';
import type { MissavStatusTagPlugin } from '@plugins/car-status-sync/missav-status-tag-plugin';
import type { VideoListsTagPlugin } from '@plugins/video-lists-tag/vlt-plugin';

/** 插件名 → 插件类映射（getName() 返回值为键） */
export interface PluginMap {
    ActressInfoPlugin: ActressInfoPlugin;
    AutoPagePlugin: AutoPagePlugin;
    BlacklistPlugin: BlacklistPlugin;
    CarListReaderPlugin: CarListReaderPlugin;
    DetailPageButtonPlugin: DetailPageButtonPlugin;
    DetailPagePlugin: DetailPagePlugin;
    FavoriteActressesPlugin: FavoriteActressesPlugin;
    Fc2By123AvPlugin: Fc2By123AvPlugin;
    Fc2Plugin: Fc2Plugin;
    FoldCategoryPlugin: FoldCategoryPlugin;
    HighlightMagnetPlugin: HighlightMagnetPlugin;
    HistoryPlugin: HistoryPlugin;
    HitShowPlugin: HitShowPlugin;
    ImageRecognitionPlugin: ImageRecognitionPlugin;
    JavdbMissavSavedPlugin: JavdbMissavSavedPlugin;
    KeyPageTurningPlugin: KeyPageTurningPlugin;
    ListPagePlugin: ListPagePlugin;
    ListReadingStatusPlugin: ListReadingStatusPlugin;
    ListReflowPlugin: ListReflowPlugin;
    ListWaterfallPlugin: ListWaterfallPlugin;
    MagnetHubPlugin: MagnetHubPlugin;
    MissavAutoPagePlugin: MissavAutoPagePlugin;
    MissavCardGroupPlugin: MissavCardGroupPlugin;
    MissavQuickCopyPlugin: MissavQuickCopyPlugin;
    MissavStatusFilterPlugin: MissavStatusFilterPlugin;
    MissavStatusTagPlugin: MissavStatusTagPlugin;
    MissavVideoPreviewPlugin: MissavVideoPreviewPlugin;
    ModalListDisablerPlugin: ModalListDisablerPlugin;
    ModMyListOpenWayPlugin: ModMyListOpenWayPlugin;
    NavBarPlugin: NavBarPlugin;
    NewVideoPlugin: NewVideoPlugin;
    OtherSitePlugin: OtherSitePlugin;
    PageSortPlugin: PageSortPlugin;
    PreviewVideoPlugin: PreviewVideoPlugin;
    RatingDisplayPlugin: RatingDisplayPlugin;
    RelatedPlugin: RelatedPlugin;
    ReviewPlugin: ReviewPlugin;
    ScreenShotPlugin: ScreenShotPlugin;
    SettingPlugin: SettingPlugin;
    ShortcutPlugin: ShortcutPlugin;
    SiteTagFilterPlugin: SiteTagFilterPlugin;
    StatusTagFilterPlugin: StatusTagFilterPlugin;
    Top250Plugin: Top250Plugin;
    TranslatePlugin: TranslatePlugin;
    VideoListsTagPlugin: VideoListsTagPlugin;
    VisitHistoryPlugin: VisitHistoryPlugin;
    WantAndWatchedVideosPlugin: WantAndWatchedVideosPlugin;
}
