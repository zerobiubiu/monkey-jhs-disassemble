# 左侧常驻操作栏重构为独立申报制注册中心

> **文档类型**：架构重构 / 变更
> **文档状态**：✅ 已执行
> **影响范围**：`platform/site/side-bar-registry.ts`、`platform/site/list-mount.ts`、`plugins/list-page/*`、`plugins/other-site-plugin.tsx`、`plugins/other-site/osp-filter-bar.ts`、`plugins/auto-page-plugin.ts`、`plugins/auto-page/ap-scroll.ts`、`plugins/car-status-sync/javdb-saved/missav-saved-list-progress.ts`、`components/list-page/*`、`arch/boundary-whitelist.json`
> **前置文档**：[`43-sync-sidebar-mount-before-async.md`](43-sync-sidebar-mount-before-async.md)
> **替代文档**：无
> **生效版本**：v2.25.23

## 1. 背景

用户确认希望参考通知系统的「独立运行、按需调用」模式，将左侧常驻按钮栏（`.jhs-lp-batch-side`）重构为统一的**申报制按钮注册系统**：不同功能各自向注册中心申报按钮，不再共同操作裸 DOM 容器、彼此探测节点或经 `list-page` 特判与自定义事件绕路。

## 2. 方案与实施

### 2.1 唯一宿主与申报协议

新增 `src/platform/site/side-bar-registry.ts`（不依赖任何业务插件）：
- 唯一顺序权威 `SIDE_BAR_ORDER`：`weeklyRecommend (10)` → `loadAll (20)` → `mslProgress (30)` → `requestList (40)` → `selectAll (50)` → `invert (60)` → `clear (70)`。
- 申报接口 `registerSideBarButton(spec)` 返回 `{ element, update(patch), dispose() }`：
  - 同一 JS 轮次内的同步申报在首帧绘制前即有序就位；异步就绪按钮按 `order` 原位插入，不打乱顺序；
  - 同 ID 重复申报原地复用节点并更新定义与回调；
  - 全部注销后自动清理空 `.jhs-lp-batch-side` 容器；
  - 保留 `.jhs-lp-batch-side`、`.jhs-lp-batch-side-btn` 与 `data-act`，CSS 与 `ShortcutPlugin` 零改动兼容。

### 2.2 全量迁移与历史包袱清理

| 文件 | 改动 |
| :--- | :--- |
| `src/platform/site/side-bar-registry.ts` | 新增独立注册中心服务 |
| `src/platform/site/list-mount.ts` | 删除已被取代的 `ensureSideBarContainer` |
| `src/plugins/list-page/lp-batch.tsx`、`src/components/list-page/lp-batch-bar.tsx`、`src/plugins/list-page/list-page.contract.ts` | 只申报 `select-all` / `invert` / `clear`；删除 `LpBatchSideBar`、`ensureBatchSideBar`、`ensureBatchSideBarContainer`、`PRELOAD_QUEUE_TOGGLE_EVENT` 及 `request-list` 分支 |
| `src/plugins/other-site-plugin.tsx`、`src/plugins/other-site/osp-filter-bar.ts` | 由 `OtherSitePlugin` 在预加载开启时自主申报 `request-list`（清单页早退或开关关闭时不申报即隐藏），移除 `queueToggleBound` 事件监听 |
| `src/plugins/auto-page-plugin.ts`、`src/plugins/auto-page/ap-scroll.ts` | 申报 `load-all` 并通过句柄原地更新进度/禁用态；删除 `mountLoadAllBtn` |
| `src/plugins/list-page/weekly-recommend.tsx`、`src/components/list-page/weekly-recommend-panel.tsx` | 申报 `weekly-recommend` 并通过句柄维护 `aria-expanded`；组件只保留 dialog 浮层 |
| `src/plugins/car-status-sync/javdb-saved/missav-saved-list-progress.ts` | 申报 `msl-progress` 并通过句柄维护 `is-active` 与卸载清理（同时移除未使用的 `sideBtn` 字段） |
| `arch/boundary-whitelist.json` | 移除已彻底消除的 `other-site -> list-page` 白名单边（`27 条 / 15 对 → 26 条 / 14 对`） |
| `docs/reference/plugin-catalog.md`、`docs/modules/list-page.md` | 同步 `site/` 文件数与职责、`list-page` 契约与入边 |
| `tests/side-bar-registry.test.ts` 等 8 个测试文件 | 新增注册中心单测，迁移旧 helper 用例并验证清单页不申报 `request-list` 与同轮同步挂载；顺带修复全量回归中暴露的 3 个旧测试（`batch-ui-render` 移除已删 `LpBatchSideBar` 断言、`weekly-recommend-preload` 补齐 `isMissavSavedListPath` mock、`lp-rating-concurrency` 锁替身补齐 `ifAvailable` 语义） |

## 3. 执行验证记录

- `bun run test`：**152 个测试文件 / 1711 条用例全部通过**。
- `bun run lint`、`bun run build`、`bun run check:structure`（516 files, 100 dirs）、`bun run check:arch`（跨域边 `26 条 / 14 对` 全部登记，0 违规）、`bun run check:alias`、`bun run check:version`（`2.25.23 = 2.25.23`）、`bun run check:docs`、`git diff --check`：均通过。
- **验证限制**：未在真实浏览器中对首页、普通列表页与 `/about?handleMissavSaved=1` 三类场景做实机点击与首帧视觉复核；已通过全量 1711 条单测及 `check:arch` 覆盖结构、排序、回调与生命周期。
