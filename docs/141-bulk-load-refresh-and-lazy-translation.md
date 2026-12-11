# 141 加载全部大列表卡顿：批量静默刷新与翻译懒加载

> **文档类型**：变更记录 / 性能优化
> **状态**：已执行
> **生效版本**：v2.16.0（未提交）
> **影响范围**：`auto-page` 加载全部、`list-page` 全量过滤/翻译、PageSort 排序守卫、OtherSite 预加载、状态标签筛选

## 背景

清单页「加载全部」到 500 张卡片后明显变卡。逐页 append 时，多个 `MutationObserver` 各自执行全量工作：

| 观察者 | 每页 append 的工作 | 复杂度 |
|---|---|---|
| `ListPagePlugin.checkDom` | `replaceHdImg` + `doFilter` 全量卡片 + `syncBatchCheckboxes` + `sortItems` | O(页数×卡片数) |
| `PageSortPlugin.sortGuard` | 有激活排序时对全部卡片重排（重试 5 次后放弃） | O(页数×卡片数) |
| `OtherSitePlugin` 容器观察器 | `syncAllBadges` 扫描全部卡片 + 预加载调度 | O(页数×卡片数) |
| `StatusTagFilterPlugin` 防抖 | `applyFilter` 遍历全部卡片 | O(页数×卡片数) |
| `ListPagePlugin.translate` | 每张未缓存卡各发一个 Google 翻译请求 | O(卡片数) 网络请求 |

另有功能问题：PageSort 守卫在加载 5 页后达到重试上限，后续页不再重排，激活排序下顺序不完整。

## 方案

### 1. 批量加载静默期

- `BasePlugin.isBulkLoading()`：安全读取 `AutoPagePlugin.isLoadingAll`；单元测试直接 `new` 插件、未注入 `pluginManager` 时返回 `false`。
- 批量加载期间，上述观察器检测 `isBulkLoading()` 后直接返回，不再逐页做全量工作。
- `AutoPagePlugin.loadAllPages` 的 `finally` 不再立即把 `isLoadingAll` 置 `false`，而是先执行一次统一刷新，全部完成后再置回 `false`：
  1. `PageSortPlugin.refreshAfterBulkLoad()`：按当前激活排序重排一次；
  2. `await ListPagePlugin.refreshAfterBulkLoad()`：全量 `doFilter`/`sortItems`/计数；
  3. `StatusTagFilterPlugin.refreshAfterBulkLoad()`：刷新芯片并应用筛选；
  4. `OtherSitePlugin.refreshAfterBulkLoad()`：补徽标同步与预加载。
- 刷新期间保持 `isLoadingAll=true`，使刷新自身产生的 mutation 不会被观察器二次全量处理。
- `checkLoad()` 在 `isLoadingAll=true` 时直接返回：结束刷新里的 `checkLoad()` 或滚动都不能再起一页，避免新页落在最终过滤之后。
- `ListPagePlugin.refreshAfterBulkLoad()` 若发现旧的全量刷新仍在跑，先等它结束，再强制做一次包含新卡片的刷新。

### 2. 翻译改为视口懒加载

- 未缓存译文不再在 `filterMovieList` 中立即请求；登记到 `IntersectionObserver`（`rootMargin: 600px`）。
- 卡片进入视口附近时才调用 `translate(..., true)` 发请求；已缓存译文仍直接应用。
- 批量加载 500 卡时，只翻译当前视口附近的少量卡片，其余滚动到那里再翻译。

## 实施

| 文件 | 改动 |
|------|------|
| `src/plugins/base-plugin.ts` | 新增 `isBulkLoading()`，测试环境无 `pluginManager` 时安全返回 `false` |
| `src/plugins/auto-page/ap-scroll.ts` | 新增 `scheduleBulkLoadRefresh`；`finally` 中统一刷新四类插件，完成后才结束 `isLoadingAll`；`checkLoad()` 批量期直接返回 |
| `src/plugins/list-page-plugin.tsx` | `checkDom` 批量期跳过；抽出 `refreshList` / `refreshAfterBulkLoad`；新增翻译 IntersectionObserver 与 `observeTranslation` |
| `src/plugins/list-page/lp-translate.ts` | 未缓存且非立即模式时登记可见性观察器；`immediate` 参数供观察器回调使用 |
| `src/plugins/page-sort-plugin.ts` | `sortGuard` 批量期跳过；新增 `refreshAfterBulkLoad` 统一重排 |
| `src/plugins/other-site/osp-preload-observer.ts` | 容器观察器批量期跳过 |
| `src/plugins/other-site-plugin.tsx` | 新增 `refreshAfterBulkLoad`：补一次 `syncAllBadges` + `preloadListPage` |
| `src/plugins/status-tag-filter-plugin.ts` | 观察器批量期跳过；新增 `refreshAfterBulkLoad` |
| `tests/auto-page-load-all.test.ts` | 新增「批量加载结束后统一刷新一次，刷新完成前保持 isLoadingAll」用例 |

## 执行验证记录

### 执行环境

- Windows 10.0.26300 x64，Bun + Vitest 4.1.10，项目 `monkey-jhs-disassemble`。

### 验证命令与实际输出

| 命令 | 结果 |
|------|------|
| `bunx tsc -b --pretty false` | 退出码 0，无输出 |
| `bun run lint` | 0 errors / 0 warnings |
| `bunx vitest run tests/auto-page-load-all.test.ts` | 1 文件 / 3 用例通过 |
| `bun run test` | 136 文件 / 1464 用例通过 |
| `bun run build` | 637 modules，产物 2,143.97 kB / gzip 530.50 kB |
| `bun run check:arch` | 通过（565 模块；跨域边 25 条 / 15 对全部登记） |
| `bun run check:structure` | 通过（489 文件 / 99 目录，0 file-ceilings） |
| `bun run check:docs` | 通过（150 个文档链接有效，98 个编号文档已入索引） |
| `bun run check:version` | 通过（userscript 2.16.0 = package.json 2.16.0） |
| `bun run check:selectors` | 失败，但均为既有文件漂移（`platform/site/list-mount.ts`、`list-page/lp-batch.tsx`、`list-page/lp-dom.ts`）；本次未新增选择器字面量 |

### 浏览器实测（dev-sandbox，2026-12-11）

- 页面：`http://javdb.localhost:4199/lists/DEMO`，翻译开关 `translateTitle=yes`。
- 先等待首屏翻译稳定，`performance.clearResourceTimings()`，再批量 append **510 张离屏卡片**（每批 30 张、间隔 120ms）。
- 结果：
  - 滚动前 `translate-pa.googleapis.com` 资源条目 **0**；
  - 滚动到列表底部后 **14**（视口附近的卡片按需翻译）；
  - 卡片总数 522，说明未对全部卡片发起翻译。
- 优化前 `filterMovieList` 会对每个未缓存卡片直接 `translateText`；510 张会同时产生数百个翻译请求（此前实测出现大量 `翻译失败`/资源不足日志）。

## 验证结论

- 翻译从「全量并发」改为「视口附近按需」，沙箱 510 张离屏卡滚动前 0 请求、滚到底 14 请求。
- 批量加载期间四类全量工作改为结束后各执行一次，避免逐页 O(N) 重复；新增用例锁定「刷新完成前不提前结束 isLoadingAll」。
- 未改变服务器数据、清单归属或 URL。

## 后续验证建议

1. **真实 500 部清单对照 2.15.0**：加载总耗时、Long Task 总时长/条数、滚动帧间隔（p95/max）；分别记录翻译开启与关闭。
2. **分场景验证**：
   - 关闭 OtherSite 预加载；
   - 激活 PageSort（名称/评分/时间排序）后加载全部，确认最终所有卡片按该排序、取消排序能恢复；
   - 激活状态筛选后加载全部，确认最终标签、筛选计数、可见集合正确。
3. **批量刷新边界**：加载结束刷新期间滚动到 loader，确认 `checkLoad` 不再起新页；最后一张卡也经过最终过滤/标签注入。
4. **翻译懒加载**：未缓存卡片滚动进入视口附近才发请求；已缓存卡片应立即显示译文；关闭翻译开关时不应创建观察器请求。
5. 沙箱夹具只有 3 页，以上 500 卡/17 页数据需在真实清单或临时扩展夹具上完成，并记录是否仍有长任务。

## 已知限制

- 批量加载期间状态标签、筛选、排序、预加载徽标与翻译会延迟到结束/进入视口，加载过程中可能短暂看到未处理卡片。
- 沙箱夹具只有 3 页，无法复现 500 卡「加载全部」的完整时序；批量静默期由代码路径与单元测试验证，真实站点仍需用户体感复测。
- 翻译失败不会自动重试，需下一次过滤或刷新；离线翻译仅按视口触发。
- 同日期排序、跨排序补全与本次优化无冲突；PageSort 结束统一重排一次，修复此前守卫重试耗尽后顺序不完整的问题。
