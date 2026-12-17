# 卡片底部模式 2：双轨固定语义槽（轻空态占位）

- **状态**：已执行
- **生效版本**：v2.13.10
- **影响范围**：JavDB 卡片底部清单/标签区域（`src/styles/list-page/lp-card.css`）
- **前置文档**：[`17-javdb-card-unified-footer-well-vertical-center.md`](17-javdb-card-unified-footer-well-vertical-center.md)

## 1. 背景

用户对比 4 套底部布局交互样板后，选定 **模式 2 · 双轨固定语义槽（轻空态占位）** 替代单行垂直居中方案，以获得整排双轨严格对齐的秩序感与清晰的缺失项识别度。

## 2. 方案

纯 CSS 落地双轨固定语义槽（零 DOM 污染，不影响 `SiteTagFilterPlugin` 采集）：

- **上轨清单槽（Row 5）**：固定 `min-height: 29px`，有清单时横向展示并支持滚轮滚动；无清单时将 `vlt-tag-renderer` 的静态 `span.jhs-vlt-tag-link` 精修为轻虚线 `无清单` 占位胶囊；
- **下轨标签槽（Row 6）**：固定 `min-height: 34px`，有原生/MissAV 标签时流式换行展示且 `MissAV ↗` 固定最右；无实际 `.tag` 子元素时由 `::before` 渲染与 `无清单` 同构的轻虚线 `无标签` 占位胶囊（暗色模式同步低对比虚线适配）。

## 3. 实施清单

- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 落地双轨固定语义槽与轻虚线「无清单 / 无标签」占位样式
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.13.10` 与变更索引

## 4. 执行验证记录

- **执行环境**：Windows 11 / Bun / Vite 8 / Stylelint
- **验证命令**：`bun run lint && bun run lint:css && bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build`
- **实际输出**：全部检查与构建通过，产物 `@version 2.13.10`。
- **验证结论**：通过。
- **已知限制**：无。

## 5. 后续验证建议

- 在 JavDB 演员页与列表页查看单双行混排卡片，核对上轨清单/「无清单」与下轨标签/「无标签」的双轨对齐观感。
