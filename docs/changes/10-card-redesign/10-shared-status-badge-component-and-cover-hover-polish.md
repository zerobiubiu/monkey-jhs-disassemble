# 双站共用视频状态融合组件与封面悬停细节精修

- **状态**：已执行
- **生效版本**：v2.13.2
- **影响范围**：平台层共用状态组件（`status-tag-html.tsx` / `util-status-tag.tsx`）、JavDB 状态/评分渲染（`lp-filter.tsx` / `stf-render.ts` / `rating-renderer.tsx`）、MissAV 状态渲染（`missav-renderer.ts`）、JavDB 卡片样式（`lp-card.css`）
- **前置文档**：[`09-javdb-card-hover-inplace-bottom-tags-and-status-dot.md`](09-javdb-card-hover-inplace-bottom-tags-and-status-dot.md)

## 1. 背景

v2.13.1 实机反馈五项问题：

1. JavDB 卡片「已观看」未融合评星（MissAV 反而融合了）——根因为 `lp-filter.tsx` 的 `filterMovieList` / `renderItemStatusTag` 与 `stf-render.ts` 重建 `.status-tag` 时未传入 `car_list.score`，且对比 `outerHTML` / `textContent` 时把已融合评分的节点当成脏节点覆盖回纯「已观看」；
2. 鼠标悬停到整个卡片（含标题/标签区）就放大封面，应改为仅鼠标放在封面图片上时才放大；
3. 放大图片带圆角且非满幅封面（如 FC2 正方形封面）因 `box-shadow` 画在 `img` 矩形外框上产生两侧大虚影；
4. 顶部 `12px` 大圆角状态条与平直封面顶角产生露白空隙瑕疵；
5. 要求 JavDB 与 MissAV 共用同一套视频状态融合组件。

## 2. 方案

1. **双站共用视频状态组件**：
   - `src/platform/ui/status-tag-html.tsx`：`StatusTagHtml` 支持 `score?: number`，有明确分值 `0..5` 时直接输出融合态（`data-score`、`.is-watched-rated`、`.jhs-status-score`）；
   - `src/platform/ui/util-status-tag.tsx`：抽出 `normalizeWatchedScore()` 与 `applyWatchedScoreToBadge()` 供 JavDB（`rating-renderer.tsx`）与 MissAV（`missav-renderer.ts`）共用，同时 `buildStatusTagHtml()` 透传 `score`；
   - `lp-filter.tsx` 从 `carList` 构建 `watchedScoreMap` 并在首屏与增量渲染时透传 `score`（若异步评分已存在则保留不回退）；`stf-render.ts` 改用 `getStatusTagLabel()` 校验并传入 `getScore(carNum)`。
2. **封面悬停与顶部边角精修（`lp-card.css`）**：
   - 仅 `.cover:hover > img` 触发原地放大，图片保持 `border-radius: 0` 无圆角、无多余空隙；
   - 以 `filter: drop-shadow(...)` 替换 `box-shadow`，阴影仅沿非透明像素边缘投射，FC2 等非满幅封面零矩形虚影；
   - 顶部状态色带收齐为 `height: 4px; border-radius: 4px 4px 0 0` 并配合卡片顶部 `4px` 圆角，严丝合缝消除顶角瑕疵。

## 3. 实施清单

- [`src/platform/ui/status-tag-html.tsx`](../../../src/platform/ui/status-tag-html.tsx) / [`src/platform/ui/util-status-tag.tsx`](../../../src/platform/ui/util-status-tag.tsx) — 双站共用状态融合组件与 `applyWatchedScoreToBadge` / `normalizeWatchedScore`
- [`src/plugins/list-page/lp-filter.tsx`](../../../src/plugins/list-page/lp-filter.tsx) / [`src/plugins/status-tag-filter/stf-render.ts`](../../../src/plugins/status-tag-filter/stf-render.ts) / [`src/plugins/rating-display/rating-renderer.tsx`](../../../src/plugins/rating-display/rating-renderer.tsx) — JavDB 全链路透传 `score` 并复用共用组件
- [`src/plugins/car-status-sync/missav-renderer.ts`](../../../src/plugins/car-status-sync/missav-renderer.ts) — 移除重复评分渲染，复用平台层共用状态组件
- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 仅 `.cover:hover > img` 无圆角放大、`drop-shadow` 去非满幅虚影与顶部 `4px` 严丝合缝色带
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.13.2` 与变更索引

## 4. 执行验证记录

- **执行环境**：Windows 11 / Bun / Vitest 4.1.10 / Vite 8
- **验证命令**：
  - `bun run test tests/filter-chip-interactions.test.ts tests/filter-live-sync.test.ts tests/missav-status-filter.test.ts tests/site-tag-filter.test.ts tests/javdb-missav-saved.test.ts`
  - `bun run lint && bun run lint:css && bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build`
- **实际输出**：5 个测试文件 87 用例全绿；ESLint、Stylelint、文档/版本/架构/结构门禁全绿；`tsc -b && vite build` 成功，构建产物 `@version 2.13.2`。
- **验证结论**：通过。
- **已知限制**：无。

## 5. 后续验证建议

- 在 JavDB 与 MissAV 双站核对：已观看（含 0–5 星）融合胶囊即时显示一致、仅悬停封面图片时原地无圆角放大、FC2 非满幅封面无两侧矩形虚影、顶部状态条无圆角空隙。
