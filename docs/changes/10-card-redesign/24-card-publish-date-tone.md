# 视频流卡片发布日期色阶

> **文档类型**：变更记录 / UI
> **文档状态**：✅ 已执行
> **影响范围**：JavDB 视频流卡片 `.item > a.box > .meta` 日期文字颜色（主列表与每周推荐容器）
> **前置文档**：无
> **替代文档**：[`25-card-publish-date-pill-style.md`](25-card-publish-date-pill-style.md)（日期胶囊徽标与色板增强）
> **生效版本**：v2.20.4

## 1. 背景

JavDB 视频流卡片 `.item > a.box > .meta` 只显示灰色发布日期，无法一眼区分今天、临近发布与较远未来的作品。用户要求以今天为基准给日期着色：

- 今天为绿色；第 5 天为黄色；第 9 天及以后为红色；
- 第 2–4 天在绿→黄之间逐日过渡，第 6–8 天在黄→红之间逐日过渡（一天一个颜色）；
- 过去日期不做特殊处理，保持默认样式；优先使用 OKLCH / OKLab 色彩空间。

## 2. 方案

- **色阶映射**（`getPublishDateTone`）：解析 `.meta` 文本 `YYYY-MM-DD`（兼容可选 `HH:mm[:ss]`），按本地日历日计算与今天的天数差 `diff`：
  - `diff < 0` 或无效日期 → `null`（不设属性，沿用 `.meta` 原灰色）；
  - `diff 0` → `0`（今天，绿）；
  - `diff 1–3` → `1–3`（绿→黄逐日过渡）；
  - `diff 4` → `4`（第 5 天，黄）；
  - `diff 5–7` → `5–7`（黄→红逐日过渡）；
  - `diff ≥ 8` → `8`（第 9 天及以后，红）。
- **颜色实现**：JS 只写入 `data-jhs-publish-tone`（0–8）属性，颜色由 `lp-card.css` 以 OKLCH 逐日色值声明；锚点为绿 `oklch(50% 0.16 150deg)`、黄 `oklch(54% 0.16 95deg)`、红 `oklch(52% 0.22 27deg)`，偏移 1–3/5–7 分别在 OKLCH 中线性插值，暗色主题另设一套高亮度色值（锚点 `78%/84%/72%` 亮度），亮/暗背景对比度均 ≥ 4.7:1。
- **作用范围**：只匹配 `:is(.movie-list .item, #recommend-container .item) > a.box > .meta[data-jhs-publish-tone]`，不污染其他 `.meta`；过去日期清除属性自动回到默认灰。
- **刷新时机**：
  - `filterMovieList` 入口调用 `applyPublishDateTone(itemEls)`，覆盖首屏过滤、瀑布流/「加载全部」追加后的 `refreshList`、推荐卡片刷新；
  - `ListPagePlugin.handle` 启动时调用 `refreshPublishDateTones()`，并用 `TaskSupervisor` 注册到本地次日零点后 1 秒的定时器，跨天重算后自动续排下一次（`destroy` 时清理）。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/list-page/lp-publish-date.ts` | 新增：日期解析、本地日历日偏移→色阶 0–8、DOM 属性应用与全页刷新 |
| `src/plugins/list-page/lp-filter.tsx` | `filterMovieList` 入口接入 `applyPublishDateTone(itemEls)` |
| `src/plugins/list-page-plugin.tsx` | 启动首屏刷新 + `schedulePublishDateToneRefresh` 次日零点跨天重算 |
| `src/styles/list-page/lp-card.css` | 新增亮/暗主题各 9 档 OKLCH 色阶规则（`data-jhs-publish-tone`） |
| `tests/lp-publish-date-tone.test.ts` | 新增 6 条回归测试：偏移映射、跨年/非法日期、属性写入与清除、主列表与推荐容器刷新 |
| `vite.config.ts` / `package.json` | 版本递增至 2.20.4 |

### 大文件体积评估（AGENTS §10.1）

- `src/styles/list-page/lp-card.css`：708 → 781 行（>500，接近 800 硬上限）。**本次不拆分**：该文件只承担 JavDB 卡片视觉职责，已按 1–7 编号分区组织；新增 73 行是 `data-jhs-publish-tone` 亮/暗两套逐日色阶，仍属同一卡片样式职责，拆出会分散卡片样式与日期色阶的维护入口。后续若再触及 800 行硬上限，优先将日期色阶（18 条规则）拆为独立 `lp-publish-date.css`，由 `ListPagePlugin.initCss()` 注入。
- 其余改动文件均在 500 行以内：`list-page-plugin.tsx` 483、`lp-filter.tsx` 352、`lp-publish-date.ts` 79。

## 4. 执行验证记录

### 执行环境

- Windows 10.0.26300 x64，Bun，Vitest 4.1.10，项目 `monkey-jhs-disassemble`。
- 界面验证：`dev-sandbox`（`SANDBOX_PORT=4199 bun run scripts/dev-sandbox.ts`）+ omp 托管无头 Chromium，访问 `http://javdb.localhost:4199/tags`（本地夹具，非真实 JavDB）。

### 验证命令

| 命令 | 实际输出 | 结论 |
| :--- | :--- | :--- |
| `bunx vitest run tests/lp-publish-date-tone.test.ts ...（10 个受影响文件）` | `Test Files 10 passed (10)` / `Tests 72 passed (72)` | 通过 |
| `bun run build` | `tsc -b && vite build` 通过；`647 modules transformed`；产物 `dist/monkey-jhs-disassemble.user.js 2,255.13 kB / gzip 555.19 kB` | 通过（保留既有 layui-layer IE hack lightningcss 警告） |
| `bun run lint` | 退出码 0，无错误 | 通过 |
| `bun run lint:css` | 退出码 0，无错误（OKLCH 亮度用百分比、色相用 `deg`） | 通过 |
| `bun run check:structure` | `OK (499 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| `bun run check:arch` | `OK (575 modules, 499 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)` | 通过 |
| `bun run check:selectors` | `OK (78 files, 233 literals; 1 file(s) below baseline)` | 通过 |
| `bun run check:version` | `OK (userscript 2.20.4 = package.json 2.20.4)` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 101 core files)`；`check-doc-links: OK (243 个文档链接有效; 23 个目录 README 齐备; 15 个主题目录 / 171 个编号文档按层级编号并已入索引)` | 通过 |

### 浏览器实机验证（dev-sandbox + Chromium，2026-12-19）

- 在夹具列表卡片上注入相对今天的日期偏移 `-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9`，并追加卡片触发主列表 `childList` 观察器（真实 `refreshList → doFilter → filterMovieList` 路径）。
- 偏移 `-1`：无 `data-jhs-publish-tone` 属性，计算颜色保持默认 `rgb(148, 163, 184)`（亮）/ `rgb(100, 116, 139)`（暗）。
- 偏移 `0–8`：属性分别为 `0`…`8`，9 个计算颜色两两不同（`new Set(colors).size = 9`）；偏移 `9` 与 `8` 同为 `tone=8` 红色。
- 亮色主题计算值：`oklch(0.5 0.16 150)`（今天）→ `oklch(0.54 0.16 95)`（第 5 天）→ `oklch(0.52 0.22 27)`（第 9 天及以后）。
- 暗色主题（`document.documentElement.dataset.theme = 'dark'`）：`oklch(0.78 0.16 150)` → `oklch(0.84 0.16 92)` → `oklch(0.72 0.19 27)`。
- 截图目视确认亮/暗主题下日期呈绿→黄→红连续过渡。

### 验证结论与已知限制

- 色阶映射、过去日期默认样式、主列表与推荐容器作用范围、亮/暗主题色值均与需求一致；跨天重算由次日零点定时器保障。构建产物 `@version` 为 `2.20.4`，与 `vite.config.ts`、`package.json` 一致。
- 已知限制：夹具日期为固定历史日期，实机验证通过向沙箱 DOM 注入相对当前日期的测试数据完成；真实 JavDB 页面仍需安装新版后刷新复测。无头 WebKit 沙箱环境 IndexedDB 不可用会导致 `ListPagePlugin` 初始化提前失败，因此界面验证使用 Chromium。

## 5. 后续验证建议

1. 在真实 JavDB 列表页/首页重新安装脚本后刷新，确认今天/未来日期的颜色与默认灰色过去日期。
2. 保持列表页跨过本地零点，确认日期色阶自动整体前移一天（无需刷新）。

## 后继说明

- 日期样式可读性增强见后继文档 [`25-card-publish-date-pill-style.md`](25-card-publish-date-pill-style.md)：未来日期改为加粗胶囊徽标并重调色板对比度，色阶样式拆分至 `lp-publish-date.css`。本文档原始结论保留。
