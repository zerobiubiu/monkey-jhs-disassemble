# 重设计「预加载请求列表」浮层与本地清单页跳过外站预加载

> **文档类型**：优化 / 变更
> **文档状态**：✅ 已执行
> **影响范围**：`plugins/other-site-plugin.tsx`、`plugins/other-site/osp-preload-panel.tsx`、`components/other-site/preload-queue-panel.tsx`、`styles/other-site/preload-queue-panel.css`、`components/list-page/lp-batch-bar.tsx`、`plugins/list-page/lp-batch.tsx`、`plugins/car-status-sync/javdb-saved/missav-saved-list-filter-index.ts`
> **前置文档**：[`41-missav-saved-divider-javdb-blue.md`](41-missav-saved-divider-javdb-blue.md)
> **替代文档**：无
> **生效版本**：v2.25.21

## 1. 背景

用户反馈两点问题：
1. 原「预加载请求列表」浮层表头在窄宽下尴尬折成两行、左侧大面积留空、空态仅为单行灰字。
2. 本地「MissAV 收藏清单」（`/about?handleMissavSaved=1`）中的条目本身全部来自 MissAV 收藏，无需外站探测、预加载缓存读取与左侧「请求列表」入口，可减少无谓开销。

## 2. 方案与实施

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/other-site-plugin.tsx` | 引入 `isMissavSavedListPath`，在 `handle()` 早期直接返回，跳过 `syncAllBadges`、`preloadListPage`、`startPreloadObserver`、`initFilterBar` 与 `PRELOAD_QUEUE_TOGGLE_EVENT` 监听 |
| `src/components/list-page/lp-batch-bar.tsx` | `LpBatchSideBar` 新增可选 prop `showRequestList = true`，为 `false` 时不渲染 `[data-act="request-list"]` |
| `src/plugins/list-page/lp-batch.tsx` | `ensureBatchSideBar()` 传入 `showRequestList={!isMissavSavedListPath()}`，并按 `anchorSelector`（`[data-act="request-list"]` 或 `[data-act="select-all"]`）保持侧栏幂等挂载 |
| `src/plugins/car-status-sync/javdb-saved/missav-saved-list-filter-index.ts` | 移除 `readPersistentEntries` 对 `otherSite` 预加载缓存的批量读取、`preloadByCar`、`.jhs-preload-status` stub HTML 及 `.preload-filter-bar` 刷新选择器 |
| `src/components/other-site/preload-queue-panel.tsx` | 改为两段式表头（`.jhs-pqp-head-top` 标题 + `并发 N` + 右对齐单行「全部重试 / 清空已结束 / ×」；`.jhs-pqp-stats` 语义圆点统计条），行内使用圆点状态徽标并为截断 `siteLabel` 补 `title`，空态采用 `EMPTY_QUEUE_ICON_SVG`（kebab-case SVG 属性，经 `dangerouslySetInnerHTML` 注入）与引导文案，补齐 `role="dialog" aria-modal="false"` |
| `src/styles/other-site/preload-queue-panel.css` | 以 CSS 变量重构样式：宽 `480px`（`max-width: min(480px, 94vw)`）、`10px` 圆角、`--jhs-z-top`、亮/暗双主题实底与 `prefers-reduced-motion` 保护 |
| `src/plugins/other-site/osp-preload-panel.tsx` | 新增模块级 `keydownTarget` 追踪单次 `Escape` 监听并在 `destroyPreloadQueuePanel()` 中精确卸载，防止反复开关叠加监听 |
| `tests/batch-concurrency-and-bridge.test.ts` | 新增本地清单页跳过 `OtherSitePlugin.handle()`、侧栏省略「请求列表」且幂等、新面板 DOM 结构标记回归测试 |
| `tests/batch-ui-render.test.ts` | 更新统计条与空态文案断言以匹配新结构 |
| `tests/weekly-recommend-panel.test.ts` | `@platform/runtime/page-context` mock 补齐 `isMissavSavedListPath: () => false` |
| `vite.config.ts`、`package.json`、`CHANGELOG.md` | 递增 patch 版本 `2.25.20 → 2.25.21` |
| `docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md` | 同步文档清单、序号范围与篇数 |

## 3. 执行验证记录

- `bun run build`（`tsc -b && vite build`）：通过，`dist/monkey-jhs-disassemble.user.js` 含 `@version 2.25.21`。
- `bun run lint`、`bun run lint:css`：均通过。
- `bunx vitest run tests/batch-concurrency-and-bridge.test.ts tests/batch-ui-render.test.ts tests/lp-batch-delegation.test.ts tests/missav-saved-list.test.ts tests/weekly-recommend-panel.test.ts tests/weekly-recommend-preload-filters.test.ts`：6 个测试文件 / 107 条用例全部通过。
- `bun run check:structure`、`bun run check:arch`、`bun run check:alias`、`bun run check:version`、`bun run check:docs`、`git diff --check`：均通过。
- **验证限制**：未在真实浏览器中对明/暗主题下的 `PreloadQueuePanel` 浮层及实际 `/about?handleMissavSaved=1` 页面做视觉截图复核，已通过组件渲染单测、CSS lint 与构建校验覆盖结构与样式语法。
