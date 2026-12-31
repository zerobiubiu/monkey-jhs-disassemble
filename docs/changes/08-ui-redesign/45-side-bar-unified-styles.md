# 左侧按钮栏统一样式收归注册中心独立管理

> **文档类型**：重构 / 优化
> **文档状态**：✅ 已执行
> **影响范围**：`styles/site/side-bar-registry.css`、`platform/site/side-bar-registry.ts`、`styles/list-page/lp-batch.css`、`styles/list-page/weekly-recommend.css`、`styles/auto-page-plugin.css`、`styles/car-status-sync/javdb-missav-saved.css`、`ARCHITECTURE.md`
> **前置文档**：[`44-side-bar-button-registry.md`](44-side-bar-button-registry.md)
> **替代文档**：无
> **生效版本**：v2.25.24

## 1. 背景

用户对比三类页面截图发现左侧按钮栏 UI 不一致，并明确要求：**按钮的样式与挂载应由左侧按钮管理系统统一处理，不受不同页面 CSS 管理**。此前差异来源于两处页面级 CSS 私货：
1. `lp-batch.css` 仅设 `min-width: 44px`，而 `auto-page-plugin.css` 额外设 `min-width: 96px`，导致有「加载全部」的页面被撑宽到 `96px`，没有的页面缩回约 `72px`；
2. `weekly-recommend.css` 单独给 `.jhs-weekly-recommend-toggle` 加 `margin-bottom: 12px` 和几乎隐形的 `::after` 灰线，使首页「每周推荐」下方拉出 `16px` 断层空隙。

## 2. 方案与实施

新建语义子目录 `src/styles/site/side-bar-registry.css`（规避 `src/styles/` 根目录 37 文件的 `DIR_CEILINGS` 棘轮），由 `src/platform/site/side-bar-registry.ts` 经 `?raw` 直接引入并在首次申报时向 `document.head` 幂等注入 `<style data-jhs-style="side-bar-registry">`。

| 文件 | 改动 |
| :--- | :--- |
| `src/styles/site/side-bar-registry.css` | 统一定义 `.jhs-lp-batch-side`（`min-width: 100px; align-items: stretch; gap: var(--jhs-space-xs)`）、`.jhs-lp-batch-side-btn`（`width: 100%; min-height: 32px; padding: 4px 10px; box-sizing: border-box`）、通用 `.is-active` / `[aria-expanded='true']`、`.jhs-load-all-btn` 全套状态色/暗色/降级动效与 `≤768px` 横排响应 |
| `src/platform/site/side-bar-registry.ts` | 新增 `ensureSideBarStyle()` 独立懒注入统一样式（幂等） |
| `src/styles/list-page/lp-batch.css` | 删除 `.jhs-lp-batch-side`、`.jhs-lp-batch-side-btn` 及移动端横排规则 |
| `src/styles/list-page/weekly-recommend.css` | 删除 `.jhs-weekly-recommend-toggle` 的 `margin-bottom`、`::after`、展开态、`focus-visible` 与移动端覆盖 |
| `src/styles/auto-page-plugin.css` | 删除 `.jhs-load-all-btn` 整段按钮规则与 `@keyframes jhs-load-all-spin`，仅保留 `.jhs-scroll` 瀑布流底部文案样式 |
| `src/styles/car-status-sync/javdb-missav-saved.css` | 删除 `.jhs-msl-progress-btn.is-active` |
| `tests/side-bar-registry.test.ts` | 新增唯一 `<style>` 懒注入与权威宽度/样式断言 |
| `ARCHITECTURE.md`、`CHANGELOG.md`、`vite.config.ts`、`package.json` | 同步 §3.6 说明与 patch 版本 `2.25.23 → 2.25.24` |

## 3. 执行验证记录

- `bunx vitest run tests/side-bar-registry.test.ts tests/lp-batch-delegation.test.ts tests/weekly-recommend-panel.test.ts tests/weekly-recommend-filter-integration.test.ts tests/batch-concurrency-and-bridge.test.ts tests/missav-saved-list.test.ts`：6 个测试文件 / 101 条用例全部通过。
- `bun run lint`、`bun run lint:css`、`bun run build`（666 模块，`2,483.02 kB`）、`bun run check:structure`（516 files, 101 dirs）、`bun run check:arch`（`26 条 / 14 对`，0 违规）、`bun run check:alias`、`bun run check:version`、`bun run check:docs`、`git diff --check`：均通过。
- **验证限制**：未在真实浏览器重新截图复核首页、清单页与 MissAV 收藏清单页的最终视觉宽度与间距。
