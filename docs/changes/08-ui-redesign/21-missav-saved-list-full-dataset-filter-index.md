# 21 · 虚拟瀑布流全量离屏筛选元信息池

> **状态**：已执行
> **生效版本**：v2.25.0
> **影响范围**：`platform/site/filter-scope`、`other-site/osp-filter-bar`、`status-tag-filter/stf-render`、`site-tag-filter/site-tag-filter-plugin`、`car-status-sync/javdb-saved/*`

## 背景

v2.24.0 改为无分页虚拟瀑布流后，屏外卡片不再挂载到 DOM，导致顶部四根宿主筛选栏（清单 / 状态 / 预加载 / 标签）只能统计当前视口挂载的约 20 张卡片，筛选也无法覆盖全量集合。

## 方案

1. **统一筛选数据集钩子**（`src/platform/site/filter-scope.ts`）：
   - 新增 `FilterDatasetProvider` 与 `setPrimaryFilterDatasetProvider()`；
   - `queryFilterItems()` 在主列表注册了提供器时返回全量离屏节点（普通 JavDB 页面行为不变）；
   - `reconcileFilterVisibility()` 在修改离屏节点隐藏标记时以微任务合并回调提供器。
2. **全量离屏元信息池**（`src/plugins/car-status-sync/javdb-saved/missav-saved-list-filter-index.ts`）：
   - 为全量 `orderedCars` 构建**永不挂进 `document`** 的轻量 stub 元素（无图片、无布局、无回流、不触发 `ListPagePlugin` 扫描）；
   - 聚合四类本地元数据：`car_list`（状态）、`VltDb.queryMoviesLists`（所属清单，复用既有 `car-status-sync → video-lists-tag` 白名单契约）、`missavSavedJavdb` 缓存（原生标签 + `MissAV`）、`otherSite` 缓存（预加载状态）；
   - 缓存条目更新或重建时保留既有 `data-*-hidden` 筛选标记，不打断用户当前选中芯片。
3. **筛选栏全量收口与无空洞重排**：
   - `osp-filter-bar.ts` 的 `collectPreloadCounts` 与 `applyPreloadFilter` 改用 `queryFilterItems()`；
   - `stf-render.ts` 的 `syncStatusTagsWithCarList` 跳过离屏节点补写（`!item.isConnected`）；
   - 顺手修复 `site-tag-filter-plugin.ts:70` 事件名错位（`jhs:missav-saved-index-updated` → `jhs:missav-saved-index`）；
   - `list-mount.ts` 新增 `setMainListCountProvider()` 由 `setPrimaryFilterDatasetProvider()` 同步注入/清除，确保筛选壳层摘要 `visible/total` 也读取全量集合且无循环依赖；
   - 四根筛选栏均暴露 `_applyFilter`，`notifyFilterBarsRefresh(true)` 在 `sync()`/`updateEntry()` 后先重应用筛选标记再刷新芯片计数，防止新增 stub 漏筛；
   - `missav-saved-list-page.ts` 改为基于 `filteredCars` 渲染视口窗口与总数（筛选后紧密重排，无 CSS 网格空洞）。

## 实施（改动文件清单）

- `src/platform/site/filter-scope.ts`
- `src/plugins/other-site/osp-filter-bar.ts`
- `src/plugins/status-tag-filter/stf-render.ts`
- `src/plugins/site-tag-filter/site-tag-filter-plugin.ts`
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-filter-index.ts`（新增）
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`
- `tests/missav-saved-list.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md`

## 执行验证记录

- **执行环境**：Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1`
- **验证命令与实际输出**：见最终回复（覆盖定向单测、`lint`、`lint:css`、`check:selectors`、`check:docs`、`check:version`、`check:arch`、`check:structure`、`build`）。
- **已知限制**：
  1. 尚未缓存的番号在查出 JavDB 卡片标签前暂只有 `car_list` / `VltDb` / `MissAV` / `otherSite` 元信息，命中后会即时补入原生标签并刷新筛选计数；
  2. 未在真实登录态浏览器对四栏交叉筛选计数与瀑布流重排做端到端视觉验收。
