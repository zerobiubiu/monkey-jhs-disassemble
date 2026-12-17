# 优化视频详情页标题与译文排版层级

- **状态**：已执行
- **生效版本**：v2.13.11
- **影响范围**：详情页标题翻译插件（`src/plugins/translate-plugin.tsx`）与样式（`src/styles/translate-plugin.css`）
- **前置文档**：[`18-javdb-card-dual-track-fixed-slots.md`](18-javdb-card-dual-track-fixed-slots.md)

## 1. 背景

JavDB 视频详情页 `div.video-detail > h2.title.is-4` 首节点已有独立番号 `<strong>DVAJ-766</strong>`，但 `TranslatePlugin` 默认将 `carNum + '&nbsp;&nbsp;&nbsp;'` 再次拼接到 `.translated-title` 译文前，导致番号重复出现且与译文混成一团；同时大号粗体全给日文原文、中文译文缩在 14px 灰框里，主次倒置。

## 2. 方案

- `src/plugins/translate-plugin.tsx`：详情页自动翻译改为 `this.translate(undefined, false)`，译文只承载纯净中文，不再重复拼接番号；
- `src/styles/translate-plugin.css`：在 `.video-detail > h2.title:has(> .translated-title)` 下建立三层清晰视觉层级（兼容亮/暗主题，不改动原生 DOM 结构与选择器）：
  1. 顶层（`order: 1`）：品牌蓝加粗番号（`20px`，与列表页蓝色番号一致）；
  2. 主层（`order: 2`）：深墨色中文译文主标题（`18px` 粗体，移除生硬外框）；
  3. 副层（`order: 3`）：低对比日文原文副标题（`13px` 常规体，保留对照与复制）。

## 3. 实施清单

- [`src/plugins/translate-plugin.tsx`](../../../src/plugins/translate-plugin.tsx) — 详情页翻译停止重复拼接番号
- [`src/styles/translate-plugin.css`](../../../src/styles/translate-plugin.css) — 重构详情页三层标题排版与暗色模式适配
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.13.11` 与变更索引

## 4. 执行验证记录

- **执行环境**：Windows 11 / Bun / Vite 8 / Stylelint
- **验证命令**：`bun run lint && bun run lint:css && bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build`
- **实际输出**：全部检查与构建通过，产物 `@version 2.13.11`。
- **验证结论**：通过。
- **已知限制**：无。

## 5. 后续验证建议

- 打开任意 JavDB 视频详情页，确认标题呈现「蓝色番号 → 中文主标题 → 柔和日文副标题」三层结构且无重复番号。
