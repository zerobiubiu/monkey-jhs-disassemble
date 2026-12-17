# 封面放大热区隔离、无标签卡片清单贴底与移除 MissAV 外链图标

- **状态**：已执行
- **生效版本**：v2.13.5
- **影响范围**：JavDB 卡片样式（`src/styles/list-page/lp-card.css`）、MissAV 状态标签样式（`src/styles/car-status-sync/missav-card-meta.css`）
- **前置文档**：[`12-javdb-batch-selection-rightclick-toolbar-and-missav-badge-ux.md`](12-javdb-batch-selection-rightclick-toolbar-and-missav-badge-ux.md)

## 1. 背景

v2.13.4 实机验证反馈三处细节问题：

1. 鼠标停在视频状态胶囊（如 `⭐ 已收藏`）上时因 `.status-tag` 位于 `.cover` 内而误触发封面放大，且封面热区过于灵敏，需要与左上角 checkbox 热区隔离；
2. 卡片下方无 javdb 原生标签（仅有清单）时，清单停在 Row 5 导致底部空出一截，未与「只有标签无清单」卡片底部齐平；
3. MissAV 右上角 JavDB 状态标签仅需悬停动效，不需要额外右侧 `↗` 图标。

## 2. 方案

- `lp-card.css` 将封面放大与圆点淡出选择器均收窄为 `.cover > img:hover` 并以 `:not(:has(.jhs-lp-batch-item:hover))` 与 checkbox 38×38px 热区隔离，附加 `transition-delay: 90ms` 防止鼠标划过误触；
- 无 `.tags.has-addons` 时将 `.jhs-vlt-tags-display` 置入 `grid-row: 6; align-self: end`，与只有标签的卡片底线对齐；
- `missav-card-meta.css` 移除 `a.missav-status-tag[href]::after` 的 `↗` 图标，保留纯悬停提亮/微上浮/按下微缩动效。

## 3. 实施清单

- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 收窄封面放大热区（隔离状态胶囊与 checkbox + 90ms 防误触）、无原生标签卡片清单贴底
- [`src/styles/car-status-sync/missav-card-meta.css`](../../../src/styles/car-status-sync/missav-card-meta.css) — 移除 MissAV 状态标签右侧 `↗` 图标
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.13.5` 与变更索引

## 4. 执行验证记录

- **执行环境**：Windows 11 / Bun / Vite 8 / Stylelint
- **验证命令**：`bun run lint && bun run lint:css && bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build`
- **实际输出**：全部检查与构建通过，产物 `@version 2.13.5`。
- **验证结论**：通过。
- **已知限制**：无。

## 5. 后续验证建议

- 在 JavDB 页面核对：鼠标移到 `⭐ 已收藏` 与左上角 checkbox 区域绝不触发封面放大，无原生标签的清单卡片与纯标签卡片底线齐平；在 MissAV 页面确认右上角状态标签无箭头仅保留纯悬停动效。
