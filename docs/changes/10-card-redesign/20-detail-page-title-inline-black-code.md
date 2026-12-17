# 详情页标题调整：黑色番号与中文主标题同行

- **状态**：已执行
- **生效版本**：v2.13.12
- **影响范围**：详情页标题样式（`src/styles/translate-plugin.css`）
- **前置文档**：[`19-detail-page-title-translation-hierarchy.md`](19-detail-page-title-translation-hierarchy.md)

## 1. 背景

用户反馈详情页番号不需要蓝色、应保持黑色，且番号应与中文主标题排在同一行而非单独占行。

## 2. 方案

在 `src/styles/translate-plugin.css` 中将 `.video-detail > h2.title:has(> .translated-title)` 改为两列两行 CSS Grid：

- 第 1 行：深黑加粗番号（`strong:first-child`）与同号中文主标题（`.translated-title`）基线同行对齐；
- 第 2 行：柔和次级灰日文原文（`.current-title` / `.origin-title`）跨两列安静居下。

## 3. 实施清单

- [`src/styles/translate-plugin.css`](../../../src/styles/translate-plugin.css) — 黑色番号与中文主标题同行对齐、日文副标题居下
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.13.12` 与变更索引

## 4. 执行验证记录

- **执行环境**：Windows 11 / Bun / Vite 8 / Stylelint
- **验证命令**：`bun run lint && bun run lint:css && bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build`
- **实际输出**：全部检查与构建通过，产物 `@version 2.13.12`。
- **验证结论**：通过。
- **已知限制**：无。

## 5. 后续验证建议

- 打开 JavDB 视频详情页确认黑色番号与中文主标题同行对齐，日文原文在下方清晰呈现。
