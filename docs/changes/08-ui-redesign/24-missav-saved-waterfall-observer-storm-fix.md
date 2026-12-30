# 24 · 消除虚拟瀑布流滚屏观察器风暴与停滚晃动

> **状态**：已执行
> **生效版本**：v2.25.3
> **影响范围**：`platform/site/filter-scope.ts`、`plugins/list-page/lp-card-tags.ts`、`plugins/list-page-plugin.tsx`、`plugins/status-tag-filter-plugin.ts`、`plugins/site-tag-filter/site-tag-filter-plugin.ts`、`plugins/other-site/osp-preload-observer.ts`、`plugins/page-sort-plugin.ts`、`plugins/car-status-sync/javdb-saved/missav-saved-list-window.ts`、`missav-saved-list-page.ts`

## 背景

`v2.25.2` 消除 `content-visibility: auto` 与 `scrollBy` 误算后，用户仍反馈「滑动卡顿、快速滚轮停止时有轻微晃动」。全量排查 `.observe(` 后确认：虚拟瀑布流每滚过一行触发 `#jhs-msl-list` 节点增删，同时唤醒 7 处观察器并在停滚 150ms 后集中重排：

1. `ListPagePlugin.checkDom()` 每次执行整页 `refreshList()`（全量 `replaceHdImg` / `doFilter` / `collapseCardTags` / `syncBatchCheckboxes` / `AutoPagePlugin.checkLoad`）；
2. `lp-card-tags.ts` 的 `ResizeObserver` 不区分宽高，纵向高度变动反复触发强制重排；
3. `StatusTagFilterPlugin`、`SiteTagFilterPlugin` 在停滚 150ms 后对离屏池重复 `applyFilter()`；
4. `OtherSitePlugin.observePreloadLists()` 每次增删无防抖同步调用 `syncBadges()` + `refreshFilterBar()`；
5. `PageSortPlugin` 排序守卫对虚拟节点增删触发重排；
6. `missav-saved-list-page.ts` 的 `onVisibilityChange` 未比较列表是否变化，无条件执行 `syncVisibleWindow(true)` 重建整窗口 DOM（含封面 `<img>`）。

## 方案

- 新增 `hasPrimaryFilterDatasetProvider()` 作为虚拟瀑布流统一判定信号；
- `ListPagePlugin.checkDom()` 改为 `requestAnimationFrame` 合批只增强当帧仍挂载的新增卡片；
- `StatusTagFilterPlugin`、`SiteTagFilterPlugin`、`PageSortPlugin` 在虚拟瀑布流下跳过滚动增删触发的观察器回调；
- `OtherSitePlugin.observePreloadLists()` 在虚拟瀑布流下不再重刷筛选栏，并将 `syncBadges()` + `preload()` 合批防抖 160ms；
- `lp-card-tags.ts` 的 `ResizeObserver` 记录各容器 `Math.round(contentRect.width)`，忽略纯高度变化；
- `missav-saved-list-window.ts` 新增 `areCarListsEqual()`，`onVisibilityChange` 列表未变时跳过整窗口重建；
- `queueVirtualAddedItems()` 改调 `_filterMovieList(this, batch, false)`（`trackCounts=false`），`lp-filter.tsx` 在虚拟瀑布流下跳过对已挂载卡片写 `display:none`（仅保留状态标签，避免网格空格洞）；
- `JavdbMissavSavedPlugin.scheduleCardRender()` 改调 `renderAllMissavSavedCards(this.index)`，不再在 `index` 未变时派发 `jhs:missav-saved-index`，消除 `lp-card-tags.ts` 的 `scheduleCollapseAll(true)` 全页强制重排与 `site-tag-filter-plugin.ts` / `weekly-recommend-filters.ts` 延迟重刷。

## 实施（改动文件清单）

- `src/platform/site/filter-scope.ts`
- `src/plugins/list-page/lp-card-tags.ts`
- `src/plugins/list-page-plugin.tsx`
- `src/plugins/list-page/lp-filter.tsx`
- `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin.ts`
- `src/plugins/status-tag-filter-plugin.ts`
- `src/plugins/site-tag-filter/site-tag-filter-plugin.ts`
- `src/plugins/other-site/osp-preload-observer.ts`
- `src/plugins/page-sort-plugin.ts`
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-window.ts`
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`
- `tests/missav-saved-list.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md`

## 执行验证记录

- **执行环境**：Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1`
- **验证命令与实际输出**：见最终回复。
