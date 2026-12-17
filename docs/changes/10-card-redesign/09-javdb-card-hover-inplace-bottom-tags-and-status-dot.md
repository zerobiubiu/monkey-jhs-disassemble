# 修复封面悬停弹出偏移、底部标签贴底与恢复右上角状态圆点

- **状态**：已执行
- **生效版本**：v2.13.1
- **影响范围**：JavDB 列表/首页与每周推荐浮层卡片样式（`src/styles/list-page/lp-card.css`）
- **前置文档**：[`08-unified-watched-7-states-floating-cover-and-fixed-layout.md`](08-unified-watched-7-states-floating-cover-and-fixed-layout.md)

## 1. 背景

v2.13.0 实机反馈三处细节问题：

1. 悬停卡片时 `.cover > img` 脱离原位向下弹出——根因为 `:hover` 规则将原站 `position: absolute` 覆盖为 `position: relative`；
2. 底部原生标签栏（`含磁鏈` / `今日新種`）向上贴住分割线，未贴底齐平；
3. 顶部外伸状态条左右缩进 `10px` 显得像凸起瑕疵，且右上角状态发光圆点缺失。

## 2. 方案

- 删除 `a.box:hover .cover > img` 的 `position: relative` 与 `translateY(-8px)`，保持原站 `position: absolute` 做纯原地 `scale(1.08)` 放大（`z-index: 60` + `a.box { overflow: visible }` 依然突破边框浮在顶层）；
- 保持 Row 4 底部同高分割线不变，Row 6（`.tags.has-addons`）恢复 `align-self: end` 贴底齐平；
- 顶部状态色带拉满卡片全宽（`left: -1px; right: -1px; top: -4px; height: 12px; border-radius: 10px 10px 0 0; z-index: 1`）自然托在悬浮封面背后不遮封面，并恢复右上角 `11px` 发光状态圆点（`a.box::after`）。

## 3. 实施清单

- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 原地悬停缩放、底部标签贴底、全宽顶部状态色带与右上角发光状态圆点
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.13.1` 与变更索引

## 4. 执行验证记录

- **执行环境**：Windows 11 / Bun / Vite 8 / Stylelint
- **验证命令**：`bun run lint && bun run lint:css && bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build`
- **实际输出**：全部检查与构建通过，产物 `@version 2.13.1`。
- **验证结论**：通过。
- **已知限制**：无。

## 5. 后续验证建议

- 刷新 JavDB 列表页验证悬停封面原地放大突破边框、分割线同高且底部标签贴底、顶部状态色带与右上角圆点清晰协调。
