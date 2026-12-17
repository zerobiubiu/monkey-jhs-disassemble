# 封面阴影平滑渐显、非满幅图片热区收缩与空标签槽清单贴底修复

- **状态**：已执行
- **生效版本**：v2.13.6
- **影响范围**：JavDB 卡片样式（`src/styles/list-page/lp-card.css`）
- **前置文档**：[`13-javdb-cover-hover-zone-vlt-bottom-and-missav-arrow.md`](13-javdb-cover-hover-zone-vlt-bottom-and-missav-arrow.md)

## 1. 背景

v2.13.5 实机复核指出三处底层 CSS 细节：

1. 悬停放大封面时阴影瞬间跳出而非随放大平滑过渡（`filter: none` 到 `drop-shadow(...)` 浏览器不可插值）；
2. 非满幅封面（如正方形 `SIMR-001`）因原站 `img { width: 100%; height: 100%; object-fit: contain; }` 导致两侧空白底色仍属于 `<img>` 盒模型，鼠标放在两侧底色也会触发放大；
3. 无原生标签卡片在原站仍保留空的 `<div class="tags has-addons"></div>`，导致 `:not(:has(> .tags.has-addons))` 失效、清单未贴底齐平。

## 2. 方案

- 默认态 `.cover > img` 预置同构全透明 `drop-shadow(0 0 0 ...)`，使悬停阴影与 `scale(1.08)` 在 `200ms ease` 内同步逐帧平滑渐显；
- `.cover > img` 改为 `inset: 0; width: auto; height: auto; max-width: 100%; max-height: 100%; margin: auto`，将 `<img>` 盒模型收缩至图片真实尺寸居中显示，鼠标移入图片本体才触发放大；
- 判定标签存在改为 `:has(> .tags.has-addons > .tag)` 并隐藏无子 `.tag` 的空 `.tags.has-addons` 容器，确保无原生标签卡片的清单稳稳沉底至 Row 6 与同排标签卡片齐平。

## 3. 实施清单

- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 预置透明 `drop-shadow`、收缩非满幅 `img` 盒模型、精准判定非空 `.tags.has-addons > .tag` 并隐藏空容器
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.13.6` 与变更索引

## 4. 执行验证记录

- **执行环境**：Windows 11 / Bun / Vite 8 / Stylelint
- **验证命令**：`bun run lint && bun run lint:css && bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build`
- **实际输出**：全部检查与构建通过，产物 `@version 2.13.6`。
- **验证结论**：通过。
- **已知限制**：无。

## 5. 后续验证建议

- 在 JavDB 演员页复核：封面浮起时阴影随缩放平滑出现、正方形封面仅鼠标落入图片本体时放大、无原生标签的清单卡片与同排标签卡片底线严格齐平。
