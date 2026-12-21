# 卡片底部信息行精修：评分左对齐 + 轻量双行徽章 + 固定 88px 时间列

> **文档类型**：变更记录 / UI
> **文档状态**：✅ 已执行
> **影响范围**：JavDB 视频流卡片底部 Row 3 评分区与时间区的排版、字重、配色与尺寸
> **前置文档**：[`29-card-bottom-row-two-line-layout.md`](29-card-bottom-row-two-line-layout.md)、[`30-score-leading-space-alignment.md`](30-score-leading-space-alignment.md)
> **替代文档**：无
> **生效版本**：v2.20.11

## 1. 背景

v2.20.10 虽修复了评分前导空白，但左侧两行节奏仍偏松、字号偏小；右侧双行徽章上下两行均为深色粗体，整体偏高过重，与左侧「星级 + 评分文字」视觉高度失衡；右侧列宽随断点收缩。本次按精修要求调整：评分 12px 常规字重且严格左对齐、徽章减重并建立上下行层级、右侧固定 88px 列宽并严格双居中。

## 2. 方案

- **左侧评分区**：
  - `.score`：`font-size: 12px`、`font-weight: 400`、`line-height: 1.2`、颜色保持 `#64748b`（暗色 `#94a3b8`）；
  - `.value` 两行纵向 flex，`gap: 2px`；对 `.value`、`.score-stars` 及其直接子元素强制 `margin-left/padding-left/text-indent: 0`，清除站点自带的左外边距/内边距/首行缩进；
  - `trimScoreWhitespace` 对 `.score > .value` 首个/最后一个非空文本节点分别去前导/尾部空白（含 `&nbsp;`），保留 `.score-stars` 与内部文字；
  - 窄卡保持完整换行，不设 `overflow: hidden` / 省略号，字号按容器查询收至 11px / 10.5px。
- **右侧时间区**：
  - `.meta` 固定 `width/min-width: 88px`，任何宽度都不收缩；`display: flex; align-items/justify-content: center; text-align: center; padding: 0 4px 8px; font-size: 12px; line-height: 1.2`；
  - 过去日期纯文本在 88px 容器内水平+垂直居中；未来双行徽章同样居中，与过去日期共享中轴。
- **双行徽章减重**：
  - 容器：`padding: 3px 8px`、圆角 6px、行距 1px、行高 1.15、`gap: 1px`；实测整体 73.6×33.1px；
  - 上行 `.jhs-publish-date__countdown`：`font-size: 11px; font-weight: 600; line-height: 1.15; gap: 4px`，前置 5px 实心色点；
  - 下行 `.jhs-publish-date__date`：`font-size: 10px; font-weight: 400; line-height: 1.15; font-variant-numeric: tabular-nums`，色相不变但提高明度、降低色度（亮色 `L 47% / C×0.55`，暗色 `L 82% / C 0.07`），视觉权重约 80%–85%；
  - 底色/描边减重：亮色底 `oklch(97% 0.03 h)`、描边 `oklch(84% 0.07 h / 65%)`；暗色底 `oklch(34% 0.06 h / 45%)`、描边 `oklch(68% 0.09 h / 55%)`；上行文字亮色 `L 43% / C×0.72`，暗色 `L 88% / C 0.09`；
  - 行 3 基准高度 `minmax(44px, auto)`，左右内容整体在行内垂直居中，徽章不顶边。
- **OKLCH 9 天逐日渐变**：三个锚点与 `color-mix(in oklch, …)` 逐日插值完全不变。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/list-page/lp-publish-date.ts` | `trimScoreWhitespace` 首尾去空白（含 NBSP），`updatePublishDate` 调用 |
| `src/styles/list-page/lp-card.css` | 评分 12px/400/行高 1.2、左缘重置、两行 gap 2px；时间列固定 88px 双居中；Row 3 基准 44px |
| `src/styles/list-page/lp-publish-date.css` | 徽章减重：3px 8px 内边距、11px/600 上行 + 5px 色点、10px/400 下行、柔和描边/浅底、暗色适配；移除时间列宽度断点覆盖 |
| `tests/lp-publish-date-tone.test.ts` | 前导+尾部 NBSP/空白清理回归（保留星级、重复调用幂等） |
| `vite.config.ts` / `package.json` | 版本递增至 2.20.11 |

### 大文件体积评估（AGENTS §10.1）

- `lp-card.css` 754 行（>500，仍低于 800 硬上限）；本次不拆分，改动集中在 Row 3 与网格行定义；后续触及 800 行时优先将 Row 3 拆为独立样式文件。
- `lp-publish-date.css` 105 行、`lp-publish-date.ts` 194 行、`list-page-plugin.tsx` 474 行，均在 500 行以内。

## 4. 执行验证记录

### 执行环境

- Windows 10.0.26300 x64，Bun，Vitest 4.1.10，项目 `monkey-jhs-disassemble`。
- 界面验证：`dev-sandbox`（`SANDBOX_PORT=4199 bun run scripts/dev-sandbox.ts`）+ omp 托管无头 Chromium；路由夹具注入真实 `.score-stars` 星级结构与 `&nbsp; ` 文本、相对日期样本。

### 验证命令

| 命令 | 实际输出 | 结论 |
| :--- | :--- | :--- |
| `bunx --no-install vitest run ...（8 个受影响文件）` | `Test Files 8 passed (8)` / `Tests 70 passed (70)` | 通过 |
| `bun run build` | `648 modules transformed`；`2,261.92 kB / gzip 556.69 kB`，`@version 2.20.11` | 通过（既有 layui-layer lightningcss 警告保留） |
| `bunx --no-install eslint ...`、`bunx --no-install stylelint ...` | 退出码 0 | 通过 |
| `bun run check:structure`、`bun run check:arch`、`bun run check:selectors`、`bun run check:version` | 均通过；`userscript 2.20.11 = package.json 2.20.11` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 101 core files)`；`check-doc-links: OK (250 个文档链接有效; 23 个目录 README 齐备; 15 个主题目录 / 178 个编号文档按层级编号并已入索引)` | 通过 |

### 浏览器实机验证（Chromium，1440/1024/768/680/640/590）

- 左侧对齐：`.score` 计算 `12px / 400 / line-height 14.4px`；`.value` `gap 2px`、`margin-left/padding-left/text-indent = 0`；星级左缘与可见文字 Range 左缘偏差 **0px**，文本 `leading=0`；所有宽度（含 680 两行、590 多行）逐行 `lineLeftDelta=0`，无溢出、无省略号。
- 徽章减重：桌面徽章 **73.6×33.1px**，列宽 **88px**（全宽度 `metaW=88` 不收缩）；上行 11px/600/12.65px 行高 + 5px 色点；下行 10px/400/11.5px 行高且颜色更浅（`L47 C0.1045` vs 上行 `L43 C0.1368`）；圆角 6px，描边 `oklch(0.84 0.07 145 / 0.65)`，底色 `oklch(0.97 0.03 145)`。
- 垂直/水平居中：桌面 Row 3 高度统一 **44px**（过去与未来一致）；评分块高 27.4px、徽章高 33.1px 同处内容中心（`metaCenterY=502.27`，徽章中心 `502.26`）；过去日期文本中心 `501.56`（字形包围盒与行盒差异 <1px）；水平中轴偏差 **0.01px**。
- 长倒计时/无效日期（第二页）：`+7天`…`+366天` 徽章均 73.6×33.1、`metaW=88`、`dx=-0.01`、完整位于容器内；`待定`/非法日期保持纯文本居中。
- 窄卡：768/680 评分 2 行、640/590 3–5 行均完整显示、无截断、无溢出；时间列保持 88px，徽章 73.6px 完整居中。
- 对比度：亮色上行最低 7.05:1、下行 6.02:1；暗色上行 10.03:1、下行 8.41:1，均满足 WCAG AA。明暗截图确认徽章更轻、上下行层级清晰。
- 截图证据：`preview/release-dates-2.20.11-light.png`、`preview/release-dates-2.20.11-dark.png`。

### 验证结论与已知限制

- 左侧评分文字与星级严格左对齐；右侧时间列固定 88px 且双行/单行同轴居中；徽章体积、字重与配色完成减重提精致；原有 OKLCH 9 天逐日渐变保持不变。
- 已知限制：桌面 UA 强制 4 列且视口 ≤640px 时卡片极窄，评分文本会换行 3–5 行并撑高 Row 3（仍不截断、不溢出、时间列不收缩）；真实 JavDB 页面需重装 v2.20.11 后刷新复测。

## 5. 后续验证建议

1. 在真实 JavDB 列表/首页确认站点字体下 12px 评分与 11/10px 徽章文字的视觉比例。
2. 在自定义列数下确认 88px 时间列与评分换行的稳定性。
