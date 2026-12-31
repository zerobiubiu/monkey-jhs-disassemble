# 修复左侧常驻操作栏分批闪入的异步挂载竞态

> **文档类型**：修复
> **文档状态**：✅ 已执行
> **影响范围**：`plugins/list-page/lp-batch.tsx`、`plugins/list-page-plugin.tsx`、`plugins/auto-page-plugin.ts`、`plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`、`plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin.ts`
> **前置文档**：[`42-preload-queue-panel-redesign-and-skip-on-missav-saved.md`](42-preload-queue-panel-redesign-and-skip-on-missav-saved.md)
> **替代文档**：无
> **生效版本**：v2.25.22

## 1. 背景与根因

用户反馈页面左侧常驻按钮栏仍会**先单独出现「↓ 加载全部」**，稍后才弹出「请求列表 / 全选 / 反选 / 清空」等其余按钮。

排查确认根因：`.jhs-lp-batch-side` 并非单个一体化组件，而是由多个独立插件经 `ensureSideBarContainer(BATCH_SIDE_CLASS)` 共享的 DOM 容器，`PluginManager.processPlugins()` 通过 `Promise.all` 并发启动各插件 `handle()`：
1. `AutoPagePlugin.waterfall()` 仅 `await shouldDisablePaging()`（1 个微任务）与 `await storageManager.getSetting('autoPageLoadMode', 'auto')` 即调用 `showLoadAllBtn()` 创建容器并插入「加载全部」；
2. `ListPagePlugin.handle()` 阻塞在 `await this.doFilter()`（IDB 状态过滤、黑名单、标签渲染与推荐区刷新）之后才调用 `initBatchToolbar()` 挂载选择组；
3. `JavdbMissavSavedPlugin.handle()` 在 `/about?handleMissavSaved=1` 上阻塞在 `await Promise.all([loadMissavBaseUrl(), readMissavSavedIndexFromGM()])` 之后才调用 `progressCtrl.mountButton()`；
4. 容器使用 `top: 50%; transform: translateY(-50%)` 垂直居中，导致后续按钮补齐时整列位置上跳。

## 2. 方案与实施

选择**零新跨域边、最小改动**的同轮同步挂载修复，使三类按钮均在 `processPlugins()` 首个同步执行轮（浏览器首帧绘制前）完成挂载：

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/list-page/lp-batch.tsx` | 拆出幂等 `mountBatchSideBar(plugin)`（设置 `activePlugin`、绑委托、渲染侧栏）；`initBatchToolbar(plugin)` 复用 `mountBatchSideBar` 后继续执行 `syncBatchCheckboxes` 与 `startBatchListRecovery` |
| `src/plugins/list-page-plugin.tsx` | 新增薄委托 `mountBatchSideBar()` 并在 `await this.doFilter()` 之前同步调用；卡片勾选框仍保留在 `doFilter()` 之后注入 |
| `src/plugins/auto-page-plugin.ts` | 新增同步判定 `isPagingDisabled()`（`shouldDisablePaging()` 保留 async 兼容包装）；`waterfall()` 改用 `isPagingDisabled()` 并在 `await storageManager.getSetting('autoPageLoadMode', 'auto')` 之前调用 `showLoadAllBtn()` |
| `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts` | 新增 `mountProgressButton()` 透传幂等 `progressCtrl.mountButton()` |
| `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin.ts` | 虚拟清单页在 `await Promise.all([loadMissavBaseUrl(), readMissavSavedIndexFromGM()])` 前先实例化 `listPageController` 并同步调用 `mountProgressButton()`；`await` 后以 `??=` 复用实例 |
| `tests/batch-concurrency-and-bridge.test.ts` | 新增回归测试，验证在 `doFilter()`、`getSetting('autoPageLoadMode')`、`getSetting('missAvUrl')` 均未 resolve 时，`.jhs-lp-batch-side` 已同步包含完整按钮组（顺序 `['load-all', 'request-list', 'select-all', 'invert', 'clear']`）及虚拟清单页 `.jhs-msl-progress-btn` |
| `vite.config.ts`、`package.json`、`CHANGELOG.md` | 递增 patch 版本 `2.25.21 → 2.25.22` |
| `docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md` | 同步文档清单、序号范围与篇数 |

> 边界说明：首页「每周推荐」若原站骨架节点本身晚于首帧注入，`WeeklyRecommendController` 仍会按 `MutationObserver` 补挂到首位（非脚本内 `await` 造成）。

## 3. 执行验证记录

- `bunx vitest run tests/batch-concurrency-and-bridge.test.ts tests/lp-batch-delegation.test.ts tests/weekly-recommend-panel.test.ts tests/auto-page-load-all.test.ts tests/auto-page-cross-sort.test.ts`：5 个测试文件 / 63 条用例全部通过。
- `bun run lint`、`bun run build`、`bun run check:structure`、`bun run check:arch`、`bun run check:version`、`bun run check:docs`、`git diff --check`：均通过。
- **验证限制**：未在真实浏览器中录制首帧加载过程复核，已通过受控阻塞 Promise 的同轮同步断言覆盖挂载时序。
