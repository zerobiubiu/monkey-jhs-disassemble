# 双站已观看一体双段胶囊重设计、圆点同步缩小淡出与顶部色带严丝合缝

- **状态**：已执行
- **生效版本**：v2.13.3
- **影响范围**：JavDB 卡片样式（`lp-card.css`）、双站共用状态组件（`util-status-tag.tsx` / `missav-renderer.ts`）
- **前置文档**：[`10-shared-status-badge-component-and-cover-hover-polish.md`](10-shared-status-badge-component-and-cover-hover-polish.md)

## 1. 背景

v2.13.2 实机细节打磨提出三项精修：

1. 封面浮起放大时，右上角发光状态圆点仍停在封面上方，需要在图片放大的同一时间内逐渐缩小直至消失；
2. 顶部 `4px` 状态色带 `left/right: -1px` 在左右顶角比平直封面宽出 1px 形成微小尖角瑕疵；
3. 「已观看 + 评星」当前采用胶囊内再套半透明小胶囊的设计偏生硬，需要更浑然一体的融合组件。

## 2. 方案

1. **右上角圆点同步缩小淡出**：`a.box::after` 增加 `transition: transform 200ms ease, opacity 200ms ease`（与封面缩放 `200ms ease` 同频），命中 `.item:has(.cover:hover) > a.box::after` 时过渡至 `transform: scale(0); opacity: 0`。
2. **顶部色带零阶梯严丝合缝**：`a.box::before` 改为 `left: 0; right: 0; top: -4px; height: 4px; border-radius: 3px 3px 0 0`，同时有状态卡片 `border-top-color: transparent; border-radius: 0 0 10px 10px`，左右边缘与封面像素级齐平。
3. **双站一体双段 Split Pill**：外层胶囊统一 `overflow: hidden`，有明确分值时右半段取消外边距并满高无缝拼接 `linear-gradient(135deg, #f59e0b, #ea580c)` 分值段 + `1px` 细白光分隔线；JavDB（`lp-card.css`）与 MissAV（`util-status-tag.tsx` + `missav-renderer.ts`）完全一致。

## 3. 实施清单

- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 圆点 200ms 同步缩小淡出、顶部色带 `left/right: 0` 齐平与一体双段已观看胶囊
- [`src/platform/ui/util-status-tag.tsx`](../../../src/platform/ui/util-status-tag.tsx) / [`src/plugins/car-status-sync/missav-renderer.ts`](../../../src/plugins/car-status-sync/missav-renderer.ts) — MissAV 同步采用一体双段 Split Pill 视觉
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.13.3` 与变更索引

## 4. 执行验证记录

- **执行环境**：Windows 11 / Bun / Vite 8 / Stylelint
- **验证命令**：`bun run lint && bun run lint:css && bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build`
- **实际输出**：全部检查与构建通过，产物 `@version 2.13.3`。
- **验证结论**：通过。
- **已知限制**：无。

## 5. 后续验证建议

- 刷新 JavDB 与 MissAV 页面，体验悬停封面时右上角圆点同步缩小淡出、核对顶部横条左右齐平与一体双段「已观看 | ★ N」胶囊观感。
