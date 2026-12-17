# 压制原站自带封面悬停缩放，根治正方形/窄幅封面二次放大

- **状态**：已执行
- **生效版本**：v2.13.7
- **影响范围**：JavDB 卡片样式（`src/styles/list-page/lp-card.css`）
- **前置文档**：[`14-javdb-cover-shrinkwrap-shadow-and-empty-tags-align.md`](14-javdb-cover-shrinkwrap-shadow-and-empty-tags-align.md)

## 1. 背景

v2.13.6 收缩非满幅封面 `<img>` 盒模型后，实机发现鼠标移入两侧灰棕底色区时仍会先放大一次（无阴影），移入图片本体后再放大第二次（带阴影）——根因为 JavDB 原站样式自带 `a:hover .cover img` / `.cover:hover img` 缩放规则未被压制。

## 2. 方案

在 `lp-card.css` 中对 `.cover > img`、`a.box:hover .cover > img` 及 `.cover:hover > img` 显式置 `transform: none !important`，仅在更高特异性的 `.item:not(:has(.jhs-lp-batch-item:hover)) .cover > img:hover` 时应用 `transform: scale(1.08) !important`，杜绝二次放大。

## 3. 实施清单

- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 压制原站自带悬停缩放，保证仅图片本体悬停触发唯一一次放大与阴影渐显
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.13.7` 与变更索引

## 4. 执行验证记录

- **执行环境**：Windows 11 / Bun / Vite 8 / Stylelint
- **验证命令**：`bun run lint && bun run lint:css && bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build`
- **实际输出**：全部检查与构建通过，产物 `@version 2.13.7`。
- **验证结论**：通过。
- **已知限制**：无。

## 5. 后续验证建议

- 在正方形/窄幅封面卡片（如 `SIMR-001`）上将鼠标移入左右灰棕底色区域确认不再放大，移入图片本体后同步触发唯一一次平滑放大与阴影渐显。
