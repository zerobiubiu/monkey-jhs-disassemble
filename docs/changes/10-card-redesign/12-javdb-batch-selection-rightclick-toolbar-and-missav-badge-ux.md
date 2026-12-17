# 已观看纯色融合、上方直角下方圆角、批量选中/右键/悬浮操作条与 MissAV 跳转动效

- **状态**：已执行
- **生效版本**：v2.13.4
- **影响范围**：JavDB 卡片样式（`lp-card.css`）、批量选择交互与底栏（`lp-batch.tsx` / `lp-batch.css`）、共用状态组件（`util-status-tag.tsx`）、MissAV 状态标签动效（`missav-card-meta.css`）
- **前置文档**：[`11-split-watched-pill-dot-transition-and-topbar-seam.md`](11-split-watched-pill-dot-transition-and-topbar-seam.md)

## 1. 背景

v2.13.3 实机反馈 7 项交互与视觉精修点：

1. 双色拼接已观看胶囊显得生硬；
2. 顶部特殊加粗状态条不再需要，改用与左右下一致的统一边框，卡片改为上方直角、下方圆角；
3. 批量选中态不清晰且旧 `.item` `outline` 外框错位；
4. 勾选框热区过小、无悬停可选提示，且不应移入卡片就高亮，应仅悬停勾选框自身时高亮；
5. 增加鼠标右键卡片快速切换选中/取消选中；
6. 选中后底部弹出操作条过于松散高大，需要紧凑精修；
7. MissAV 卡片右上角可跳转 JavDB 的状态标签缺少明显可点击交互反馈。

## 2. 方案

1. **纯净竖线融合已观看胶囊**：`lp-card.css` 与 `util-status-tag.tsx` 移除双色拼接，同一底色内以 `1px solid rgb(255 255 255 / 38%)` 竖线自然分隔「已观看」与「`★ N`」。
2. **上方直角下方圆角 + 四边统一边框**：移除顶部外伸色带 `a.box::before` 与 `.item` 顶内边距，卡片 `border-radius: 0 0 10px 10px`，有状态时四边统一状态色边框，保留右上角同步淡出圆点。
3. **高辨识批量选中态 + 38×38px 勾选热区 + 右键切换**：
   - `lp-batch.css` 移除旧 `.item` `outline`，`lp-card.css` 在 `a.box` 上施以 `2px` 主色实框 + 蓝色外光晕 + 浅蓝底色微染；
   - `.jhs-lp-batch-item` 视觉 `22px`、透明 `::before` 外扩 `8px` 热区至 `38×38px`，仅 `:hover` 自身或 `.is-checked` 高亮（悬停放大 `1.12` + 淡白对勾预览）；
   - `lp-batch.tsx` 新增 `contextmenu` 委托：右键 `.movie-list .item` 切换选中态（按住 `Shift + 右键` 放行原生右键菜单）。
4. **单行毛玻璃悬浮操作条**：`lp-batch.css` 将 `.jhs-lp-batch-bar` 重构为单行毛玻璃浮栏（蓝色 `已选 N` 计数胶囊 + 分隔线 + 紧凑五星 + 精巧按钮与主色实心「评价与清单」）。
5. **MissAV 右上角状态跳转动效**：`missav-card-meta.css` 为 `a.missav-status-tag[href]` 增设 `↗` 外链微标及悬停提亮、上浮微放大、光晕与按下微缩反馈。

## 3. 实施清单

- [`src/platform/ui/util-status-tag.tsx`](../../../src/platform/ui/util-status-tag.tsx) — 双站共用已观看纯色竖线融合胶囊
- [`src/plugins/list-page/lp-batch.tsx`](../../../src/plugins/list-page/lp-batch.tsx) — 新增卡片右键切换选中态与卸载清理
- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 上方直角下方圆角、统一四边边框、高辨识选中态、38px 勾选热区与自身悬停高亮、纯色融合已观看
- [`src/styles/list-page/lp-batch.css`](../../../src/styles/list-page/lp-batch.css) — 移除旧 outline、重构单行毛玻璃悬浮操作条
- [`src/styles/car-status-sync/missav-card-meta.css`](../../../src/styles/car-status-sync/missav-card-meta.css) — MissAV 右上角 JavDB 状态标签 `↗` 外链与悬停动效
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.13.4` 与变更索引

## 4. 执行验证记录

- **执行环境**：Windows 11 / Bun / Vite 8 / Vitest 4.1.10 / Stylelint
- **验证命令**：
  - `bun run test tests/batch-selection-and-chip-visibility.test.ts tests/missav-status-filter.test.ts`
  - `bun run lint && bun run lint:css && bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build`
- **实际输出**：测试、ESLint、Stylelint、文档/版本/架构/结构门禁全绿；`tsc -b && vite build` 成功，构建产物 `@version 2.13.4`。
- **验证结论**：通过。
- **已知限制**：无。

## 5. 后续验证建议

- 在 JavDB 列表页体验：右键卡片快速切换选中/取消、悬停勾选框热区与高亮、底部单行毛玻璃操作条、卡片上方直角下方圆角；在 MissAV 列表页悬停右上角 JavDB 状态标签确认可点击动效。
