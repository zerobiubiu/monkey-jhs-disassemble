/**
 * filter-surface —— 只读筛选上下文（规范 4.3 四步法第 1 步「只读投影放错位置 → 抽独立只读上下文」）。
 *
 * ## 为什么存在
 *
 * 列表页的「每周推荐」浮层需要**复用**三套筛选栏的构建与刷新能力：
 *   - 状态/星级筛选（`status-tag-filter`）
 *   - 站点原生标签筛选（`site-tag-filter`）
 *   - 外站预加载筛选（`other-site`）
 *
 * 改造前这三条边由 `list-page` 直接持有，导致「只读消费方」反向承担了三个
 * 写侧域的内部知识（筛选栏如何构建、刷新时机、隐藏属性名）。规范要求把只读
 * 投影独立成上下文，让写侧域只被一个门面依赖。
 *
 * ## 边界
 *
 * - 本上下文**只读**：不持有存储、不写任何筛选域的状态，只做构建/刷新的转接；
 * - 下游（`list-page`）只依赖本文件的导出，不再认识三个筛选域；
 * - 三个筛选域的实现变更只需保证本门面的导出签名稳定。
 *
 * 依赖方向登记于 `arch/boundary-whitelist.json`（`filter-surface → *`，keep-contract）。
 */

export { applyFilter as applyStatusFilter, doBuild as buildStatusFilterBar } from '@plugins/status-tag-filter/status-tag-filter.contract';

export { SITE_TAG_HIDDEN_ATTR, refreshSiteTagFilterBar } from '@plugins/site-tag-filter/site-tag-filter.contract';

export {
    MISSAV_SAVED_HIDDEN_ATTR,
    MISSAV_SAVED_INDEX_EVENT,
    destroyMissavSavedFilterScope,
    refreshMissavSavedFilterBar
} from '@plugins/car-status-sync/car-status-sync.contract';

export {
    buildFilterBar as buildPreloadFilterBar,
    refreshScopedPreloadFilter
} from '@plugins/other-site/other-site.contract';

export type { OtherSitePlugin } from '@plugins/other-site/other-site.contract';