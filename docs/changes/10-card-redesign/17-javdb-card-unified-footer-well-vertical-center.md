# 卡片底部统一柔和底栏（Footer Well）与单行垂直居中

- **状态**：已执行
- **生效版本**：v2.13.9
- **影响范围**：JavDB 卡片底部清单/标签区域布局（`src/styles/list-page/lp-card.css`）
- **前置文档**：[`16-javdb-cover-inset-hover-zone-and-fast-return.md`](16-javdb-cover-inset-hover-zone-and-fast-return.md)

## 1. 背景

同排卡片同时出现「单行（仅有清单或仅有标签）」与「双行（清单 + 标签）」时，单行卡片沉底会导致分割线与单行内容之间出现一大块空白断层，视觉极不协调。

## 2. 方案

将分割线下方 Row 5–6 重设计为贴齐卡片底角的统一柔和底栏（Footer Well）：

- 取消 `a.box` 底部冗余白内边距，由底栏（亮 `#f8fafc` / 暗 `rgb(255 255 255 / 3%)` / 选中态 `rgb(37 99 235 / 6%)`）无缝贴合卡片底部 `9px` 圆角；
- 双行卡片中清单行与标签行在底栏内紧凑上下衔接；
- 单行卡片（只有清单或只有标签）跨占 `grid-row: 5 / 7; height: 100%` 铺满整块底栏并**垂直居中**，上下留白对称均匀，彻底消除单双行混排断层感。

## 3. 实施清单

- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 卡片底部柔和底栏与单行跨轨垂直居中布局
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.13.9` 与变更索引

## 4. 执行验证记录

- **执行环境**：Windows 11 / Bun / Vite 8 / Stylelint
- **验证命令**：`bun run lint && bun run lint:css && bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build`
- **实际输出**：全部检查与构建通过，产物 `@version 2.13.9`。
- **验证结论**：通过。
- **已知限制**：无。

## 5. 后续验证建议

- 在 JavDB 列表页找包含「单行清单 + 单行标签 + 双行清单与标签」混排的一行卡片，核对柔和底栏同高与单行垂直居中观感。
