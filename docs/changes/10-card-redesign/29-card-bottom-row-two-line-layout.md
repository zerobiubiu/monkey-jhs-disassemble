# 卡片底部信息行：左评分双行 + 右时间双行居中徽章

> **文档类型**：变更记录 / UI
> **文档状态**：✅ 已执行
> **影响范围**：JavDB 视频流卡片底部 Row 3（左侧评分区 + 右侧时间区）及日期徽章结构
> **前置文档**：[`27-card-publish-date-countdown.md`](27-card-publish-date-countdown.md)、[`28-card-publish-date-async-list.md`](28-card-publish-date-async-list.md)
> **替代文档**：无
> **生效版本**：v2.20.9

## 1. 背景

v2.20.7 的单行日期胶囊宽度约 123px，在桌面 4 列卡片上挤压左侧评分区，导致「4.6分, 由120人評價」被省略号截断；同时过去日期的单行文本与未来日期的双行内容在高度与中轴上不一致。用户要求重排底部信息行：左区统一两行居左、右区固定列宽单双行均居中，保留 OKLCH 9 天逐日渐变与浅底 + 色点 + 细描边方案。

## 2. 方案

- **整体行**：`.item > a.box` 的 Row 3 改为 `minmax(46px, auto)`，所有卡片（过去/今天/未来）共享 46px 基准高度；左右两区 `margin: 0`，底部 `padding-bottom: 8px`，无预加载条时保留 1px 分割线。
- **左侧评分区**：`.score` 为横向 flex 垂直居中、左对齐；`.value` 改为纵向 flex、`align-items: stretch`（星级自身 `align-self: flex-start`），使真实站点的 `.score-stars` 与分值文本自然分为两行，间距 `gap: 2px`；取消 `overflow: hidden` 与 `text-overflow: ellipsis`，文字过长时完整换行不截断。
- **右侧时间区**：`.meta` 固定 `width/min-width: 100px`（容器查询窄卡 96 / 86 / 80px），`display: flex; align-items/justify-content: center; text-align: center`，保证过去纯文本与未来徽章共享同一水平中轴并在内容区垂直居中。
- **双行徽章**：`.jhs-publish-date` 改为 6px 小圆角矩形，`padding: 2px 7px`，内部纵向居中：
  - 上行 `.jhs-publish-date__countdown`：12px/600 + 6px 实心色点（`::before`）+ 倒计时（`::after { content: attr(data-jhs-countdown) }`）；
  - 下行 `.jhs-publish-date__date`：11px/600 等宽数字，明度压低（亮色 L 38%，暗色 L 82%）；
  - OKLCH 9 档色值、浅底（L 96%）、1px 细描边（L 81%）与暗色半透明底/亮边沿用原有方案；
  - `.meta.textContent` 仍只包含原日期文本（倒计时仅 CSS 生成），不影响排序、翻页与收藏读取。
- **幂等与迁移**：`ensureBadge` 复用已有徽章并补齐双行子节点，兼容旧版单行徽章；过去/无效日期 `unwrapBadge` 还原原始日期节点并清除属性；重复执行不会产生多层嵌套。
- **响应式**：`<220px` 评分 11px、时间列 96px；`<190px` 评分 10.5px、时间列 86px；`<160px` 时间列 80px、徽章内边距 4px、星级行允许换行；所有宽度均无省略号截断。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/list-page/lp-publish-date.ts` | 徽章改为 `countdown + date` 双行结构；`ensureBadge` / `unwrapBadge` 幂等与旧版迁移；`data-jhs-countdown` 同步到徽章与倒计时节点 |
| `src/styles/list-page/lp-card.css` | Row 3 固定基准高度、左评分两行居左不截断、右时间固定列宽居中、容器查询声明 |
| `src/styles/list-page/lp-publish-date.css` | 双行小圆角徽章、色点、倒计时与日期文字样式、暗色适配及窄卡响应式 |
| `tests/lp-publish-date-tone.test.ts` | 断言双行结构与原文保留；新增旧版单行徽标迁移与多层嵌套防重测试 |
| `vite.config.ts` / `package.json` | 版本递增至 2.20.9 |

### 大文件体积评估（AGENTS §10.1）

- `src/styles/list-page/lp-card.css`：708 → 741 行（>500，仍低于 800 硬上限）；本次不拆分。理由：文件只负责 JavDB 卡片样式，Row 3 布局与既有卡片骨架、分割线、容器查询紧密耦合；新增/调整集中在 Section 4 与网格行定义。后续若触及 800 行，优先将 Row 3 评分/日期区拆为独立样式文件。
- `lp-publish-date.css` 135 行、`lp-publish-date.ts` 173 行、`list-page-plugin.tsx` 474 行，均在 500 行以内。

## 4. 执行验证记录

### 执行环境

- Windows 10.0.26300 x64，Bun，Vitest 4.1.10，项目 `monkey-jhs-disassemble`。
- 界面验证：`dev-sandbox`（`SANDBOX_PORT=4199 bun run scripts/dev-sandbox.ts`）+ omp 托管无头 Chromium；通过路由夹具注入真实站点结构的 `.score-stars` 星级图标与相对日期样本。

### 验证命令

| 命令 | 实际输出 | 结论 |
| :--- | :--- | :--- |
| `bunx --no-install vitest run ...（8 个受影响文件）` | `Test Files 8 passed (8)` / `Tests 69 passed (69)` | 通过 |
| `bun run build` | `648 modules transformed`；`2,261.43 kB / gzip 556.52 kB`，`@version 2.20.9` | 通过（既有 layui-layer lightningcss 警告保留） |
| `bunx --no-install stylelint src/styles/list-page/lp-card.css src/styles/list-page/lp-publish-date.css`、`bunx --no-install eslint ...` | 退出码 0 | 通过 |
| `bun run check:structure`、`bun run check:arch`、`bun run check:selectors`、`bun run check:version` | 均通过；`userscript 2.20.9 = package.json 2.20.9` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 101 core files)`；`check-doc-links: OK (248 个文档链接有效; 23 个目录 README 齐备; 15 个主题目录 / 176 个编号文档按层级编号并已入索引)` | 通过 |

### 浏览器实机验证（Chromium，1440/1024/768/720/680/640/590）

- 桌面 1440：卡片宽 236px，右侧 `.meta` 固定 100px；评分区 130px，文字单行无截断（`scrollWidth = clientWidth = 115`）；未来徽章 79.9×34.6px，`dx = 0`（徽章中心与时间区中轴完全一致）；所有 8 张卡片 Row 3 高度统一 46px；评分内容中心与时间内容中心一致（503.27px）。
- 星级与文字：真实 `.score-stars` 行左缘与评分文字左缘一致（x=233px），行间距 2px；无省略号与截断。
- 过去日期：无徽章、保持默认灰蓝纯文本，水平中心与未来徽章一致（`dx = 0`）；字形包围盒中心与内容中心偏差 <1px（字体度量）。
- 768 / 720 / 680：卡片 168 / 156 / 146px；右侧列宽自动 86 / 80 / 80px，评分文字完整换行 2 行、无省略号，Row 3 高度统一 49.3px，卡片高度一致。
- 640 / 590：极窄卡（136 / 123.5px）评分换行 2–3 行、星级在 590 宽度下换行且不与时间区重叠；无横向溢出、无截断。
- 第二页（`+7天`…`+366天`、`待定`、非法日期）：长倒计时徽章宽度仍为 79.9px、`dx = 0`、`metaW = 100px`、信息行高 46px；无效/过去日期保持纯文本居中。
- 明暗主题：9 档色点沿用 OKLCH 锚点；首屏亮色日期文字最低对比度 8.48:1、倒计时 6.27:1；暗色日期文字最低 8.08:1、倒计时 9.57:1，均满足 WCAG AA。明暗截图确认左双行评分、右双行徽章/单行日期均居中对齐。
- 截图证据：`preview/release-dates-2.20.9-light.png`、`preview/release-dates-2.20.9-dark.png`。

### 验证结论与已知限制

- 底部信息行已实现左区两行居左、右区固定列宽居中；过去单行日期与未来双行徽章共享中轴与统一高度基准；评分人数不再被截断或省略。
- 已知限制：在非标准极窄卡片（如桌面 UA 下强制 4 列、视口 <640px 时卡片约 123–136px）下评分文字会换行 2–3 行并撑高 Row 3（仍不截断、不重叠）；真实 JavDB 页面需重装 v2.20.9 后刷新复测。

## 5. 后续验证建议

1. 在真实 JavDB 列表页/首页确认站点字体下星级行、评分人数与日期徽章的对齐。
2. 在自定义列数（如 8/10 列）下检查窄卡换行与中轴一致性。

## 后继说明

- v2.20.9 的 Range 测量包含了真实站点评分文本节点的前导 `&nbsp; `，可见首字实际比星级右缩进约 5px；该问题由后继文档 [`30-score-leading-space-alignment.md`](30-score-leading-space-alignment.md) 修复。
- 评分与徽章的视觉精修（12px 常规评分、减重徽章、固定 88px 时间列）见后继文档 [`31-card-bottom-row-refinement.md`](31-card-bottom-row-refinement.md)。本文档原始结论保留。
