# 双站已读 7 种子状态融合重构、悬浮顶层封面与固定布局对齐

- **状态**：已执行
- **生效版本**：v2.13.0
- **影响范围**：JavDB 卡片布局与悬浮封面（`lp-card.css`）、JavDB/MissAV 已读融合渲染（`rating-renderer.tsx` / `missav-renderer.ts` / `status-tag-html.tsx`）、双站状态筛选底层模型（`stf-collect.ts` / `stf-score.ts` / `stf-ui.ts` / `stf-apply.ts` / `mstf-collect.ts` / `mstf-render.ts` / `mstf-apply.ts`）
- **前置文档**：[`07-javdb-card-polish-copy-status-and-missav-tag-merge.md`](07-javdb-card-polish-copy-status-and-missav-tag-merge.md)

## 1. 背景

用户针对 v2.12.2 提出 6 项视觉与底层架构升级需求：

1. 1 行/2 行标题长度差异导致下方评分与分割线高低不齐；
2. 番号改为蓝色，标题字体样式与番号保持同步；
3. 同排卡片底部分割线未处于同一水平高度；
4. 顶部状态颜色标记不得盖住封面，封面需明确悬在顶层，悬停放大突破卡片边框浮起（可覆盖相邻卡片）；
5. 评星与已观看融合为单枚胶囊（未知评分仅显纯「已观看」，0–5 星融合显示分值），底层将已读细分为 7 种子状态（未知评分 + 0–5 星）且全部归属「已观看」总状态；
6. 状态筛选支持总状态「已观看」+ `未知评分` + `★ 0..5`，并完整同步至 MissAV 站点。

## 2. 方案

1. **双站已读 7 种子状态底层重构**：
   - `StatusTagHtml` 写入 `data-jhs-status-label` 保存纯净总状态文案，`stf-collect.ts` / `stf-apply.ts` 经 `getStatusTagLabel()` 读取，不受内嵌评分节点影响；
   - `stf-score.ts` 修正 `getScore()` 在无明确分值时返回 `null`（不再误归 `0星`），新增 `SCORE_UNKNOWN_VALUE = 'score:unknown'`、`isWatchedUnknownScore()` 与 `countWatchedUnknownScore()`；
   - `rating-renderer.tsx` 与 `missav-renderer.ts` 将明确评分 `0..5` 直接融合内嵌于「已观看」状态胶囊（`.jhs-status-score`），未知评分保持纯「已观看」且不额外渲染独立评分胶囊；
   - `stf-ui.ts` / `stf-apply.ts` 与 MissAV `mstf-collect.ts` / `mstf-render.ts` / `mstf-apply.ts` 同步提供总状态「已观看」+「未知评分」+ `★ 0..5` 筛选。
2. **JavDB 卡片布局锁定与顶层悬浮封面（`lp-card.css`）**：
   - `.video-title` 固定 `height: 72px`，番号默认 `#2563eb`（暗 `#60a5fa`），标题字体族与字重与番号同步；
   - 分割线固定在 Row 4（预加载条，无预加载条则 Row 3）底部，清单与标签紧贴其下 `align-self: start`，整排分割线 100% 同高；
   - `a.box` 改 `overflow: visible`，状态色带外伸为卡片正上方 `5px` 顶翼（`top: -5px; z-index: 1`）绝不盖封面，封面（`z-index: 4`）自带圆角与轻浮影；悬停卡片抬升 `z-index: 40`，`.cover > img` 放大上浮（`translateY(-8px) scale(1.1); z-index: 60`）突破卡片边框覆盖相邻卡片。

## 3. 实施清单

- [`src/platform/ui/status-tag-html.tsx`](../../../src/platform/ui/status-tag-html.tsx) — 写入 `data-jhs-status-label`
- [`src/plugins/rating-display/rating-renderer.tsx`](../../../src/plugins/rating-display/rating-renderer.tsx) — 将 0–5 星评分融合内嵌到 `.status-tag`，未知评分保留纯「已观看」
- [`src/plugins/status-tag-filter/stf-collect.ts`](../../../src/plugins/status-tag-filter/stf-collect.ts) / [`stf-score.ts`](../../../src/plugins/status-tag-filter/stf-score.ts) / [`stf-ui.ts`](../../../src/plugins/status-tag-filter/stf-ui.ts) / [`stf-apply.ts`](../../../src/plugins/status-tag-filter/stf-apply.ts) — 底层 7 种子状态模型（`score:unknown` + `score:0..5`）与总状态筛选
- [`src/plugins/car-status-sync/missav-renderer.ts`](../../../src/plugins/car-status-sync/missav-renderer.ts) — MissAV `.missav-status-tag` 融合分值，移除独立右下角评分双显示
- [`src/plugins/missav-status-filter/mstf-collect.ts`](../../../src/plugins/missav-status-filter/mstf-collect.ts) / [`mstf-render.ts`](../../../src/plugins/missav-status-filter/mstf-render.ts) / [`mstf-apply.ts`](../../../src/plugins/missav-status-filter/mstf-apply.ts) — 同步 MissAV 7 种子状态筛选
- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 固定标题行高、蓝色番号、同高分割线、外伸顶翼状态条与悬停突破边框悬浮放大封面
- [`tests/missav-status-filter.test.ts`](../../../tests/missav-status-filter.test.ts) — 对齐融合状态标签 `data-score` 与 `unknown` 计数断言
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.13.0` 与变更索引

## 4. 执行验证记录

- **执行环境**：Windows 11 / Bun / Vitest 4.1.10 / Vite 8
- **验证命令**：
  - `bun run test tests/filter-chip-interactions.test.ts tests/filter-live-sync.test.ts tests/missav-status-filter.test.ts tests/site-tag-filter.test.ts tests/javdb-missav-saved.test.ts`
  - `bun run lint && bun run lint:css`
  - `bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build`
- **实际输出**：5 个测试文件 87 用例全绿；ESLint（0 errors / 0 warnings）、Stylelint、文档/版本/架构/结构门禁全绿；`tsc -b && vite build` 成功，构建产物 `@version 2.13.0`。
- **验证结论**：通过。
- **已知限制**：需在真实 JavDB 与 MissAV 页面实机核对悬停悬浮放大封面和融合态「已观看 ★ N」观感。

## 5. 后续验证建议

- 在 JavDB 与 MissAV 双站核对：已观看（未知评分 / 0–5 星）融合胶囊与筛选芯片、标题固定对齐、同高分割线及封面悬停浮起突破边框效果。
