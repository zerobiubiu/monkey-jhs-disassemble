# 修复评分文字前导 NBSP 导致与星级左缘不齐

> **文档类型**：变更记录 / 修复
> **文档状态**：✅ 已执行
> **影响范围**：JavDB 视频流卡片 `.score > .value` 评分文本行（全部日期状态卡片）
> **前置文档**：[`29-card-bottom-row-two-line-layout.md`](29-card-bottom-row-two-line-layout.md)
> **替代文档**：无
> **生效版本**：v2.20.10

## 1. 背景

真实站点评分 DOM 为 `<span class="value"><span class="score-stars">…</span>&nbsp; 4.6分, 由120人評價</span>`。v2.20.9 的 Range 测量包含了文本节点前导 `&nbsp; `，可见首字实际比星级行右缩进约 5px，不符合「第二行文字与上方星级严格居左」的要求。

## 2. 方案

- 在 `lp-publish-date.ts` 新增 `trimScoreLeadingWhitespace(item)`：通过 `siteSelector('listScore')` 定位 `:scope > a > .score > .value`，遍历文本节点并用 `/^[\s\u00a0]+/` 去掉前导空白（含 NBSP），遇到首个非空文本节点后停止。
- 在 `updatePublishDate` 入口调用，覆盖首屏、动态追加、推荐卡片与过去/未来/无效日期卡片；重复执行幂等，仅去除前导空白，不改动 `.score-stars` 与评分文字内容。
- 不使用 CSS 负 `text-indent`，避免在没有前导空白的卡片上把文字左移出容器。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/list-page/lp-publish-date.ts` | 新增 `SCORE_VALUE_SELECTOR` 与 `trimScoreLeadingWhitespace`，在 `updatePublishDate` 入口调用 |
| `tests/lp-publish-date-tone.test.ts` | 新增前导 NBSP/空白清理回归（保留星级节点、重复调用幂等） |
| `vite.config.ts` / `package.json` | 版本递增至 2.20.10 |

### 大文件体积评估（AGENTS §10.1）

- `lp-publish-date.ts` 188 行、`lp-publish-date.css` 135 行、`list-page-plugin.tsx` 474 行，均低于 500 行；`lp-card.css` 741 行（>500，仍低于 800，本次未改动，沿用 29 的不拆分评估）。

## 4. 执行验证记录

### 执行环境

- Windows 10.0.26300 x64，Bun，Vitest 4.1.10，项目 `monkey-jhs-disassemble`。
- 界面验证：`dev-sandbox`（`SANDBOX_PORT=4199 bun run scripts/dev-sandbox.ts`）+ omp 托管无头 Chromium；路由夹具注入真实站点结构 `.score-stars` 与 `&nbsp; ` 前导文本。

### 验证命令

| 命令 | 实际输出 | 结论 |
| :--- | :--- | :--- |
| `bunx --no-install vitest run ...（8 个受影响文件）` | `Test Files 8 passed (8)` / `Tests 70 passed (70)` | 通过 |
| `bun run build` | `648 modules transformed`；`2,261.95 kB / gzip 556.67 kB`，`@version 2.20.10` | 通过（既有 layui-layer lightningcss 警告保留） |
| `bunx --no-install eslint src/plugins/list-page/lp-publish-date.ts`、`bunx --no-install stylelint ...` | 退出码 0 | 通过 |
| `bun run check:structure`、`bun run check:arch`、`bun run check:selectors`、`bun run check:version` | 均通过；`userscript 2.20.10 = package.json 2.20.10` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 101 core files)`；`check-doc-links: OK (249 个文档链接有效; 23 个目录 README 齐备; 15 个主题目录 / 177 个编号文档按层级编号并已入索引)` | 通过 |

### 浏览器实机验证（Chromium，真实 `.score-stars` + `&nbsp; ` 文本）

- 1440px：文本节点 `leading=0`；星级左缘 233px，可见文字 Range 左缘 233px，偏差 `0px`，单行无溢出。
- 680px（2 行）：星级左缘 27px，两行文字左缘均为 27px，偏差 `0px`，无溢出。
- 590px（3 行）：星级左缘 27px，三行文字左缘均为 27px，偏差 `0px`，无溢出。
- 8 张卡片全部满足 `delta=0`、`maxLineLeftDelta=0`、`leading=0`、`noOverflow=true`。

### 验证结论与已知限制

- 评分文字可见首字与星级行严格左对齐，换行后的每一行均保持同一左缘；过去/未来日期卡片统一生效。
- 已知限制：只清理 `.score > .value` 文本节点的前导空白；真实 JavDB 页面需重装 v2.20.10 后刷新复测。

## 5. 后续验证建议

1. 在真实 JavDB 列表/首页确认星级行与评分文字在站点字体下的左缘对齐。
2. 在窄列与换行场景确认各行文字左缘一致。

## 后继说明

- 评分文本首尾空白清理与底部信息行视觉精修见后继文档 [`31-card-bottom-row-refinement.md`](31-card-bottom-row-refinement.md)。本文档原始结论保留。
