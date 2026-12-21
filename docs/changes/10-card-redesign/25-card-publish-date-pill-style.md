# 发布日期色阶可读性增强：胶囊徽标样式

> **文档类型**：变更记录 / UI
> **文档状态**：✅ 已执行
> **影响范围**：JavDB 视频流卡片 `.item > a.box > .meta` 的日期显示样式与 OKLCH 色阶
> **前置文档**：[`24-card-publish-date-tone.md`](24-card-publish-date-tone.md)
> **替代文档**：[`26-card-publish-date-bold-text.md`](26-card-publish-date-bold-text.md)（移除胶囊，改为加大加粗深色文字）
> **生效版本**：v2.20.5

## 1. 背景

v2.20.4 仅给日期文字上色。用户实机截图反馈文字颜色不够显眼、难以区分色阶，要求做额外视觉设计提高辨识度。

## 2. 方案

- **胶囊徽标**：只要 `.meta` 带 `data-jhs-publish-tone`（今天及未来 8 天内），就加粗为 11px/700，并用 `::before` 绝对定位渲染同色胶囊：18% 同色浅底 + 1.5px 60% 同色内描边 + 999px 圆角，高 16px。胶囊使用 `color-mix(in oklch, currentcolor 18%, transparent)`，亮/暗主题自动适配，且不改变原 grid 排布与 Row 3 底部分割线；通过绝对定位兼容带/不带 `.jhs-preload-status-bar` 的卡片。
- **过去/无效日期**：不设属性，保持默认灰色普通字（11.5px/400），不加胶囊。
- **色板重调**：由于同色浅底会降低文字对比度，重算亮/暗两套 9 档 OKLCH 色阶（仍按绿 150° → 黄 95°/92° → 红 27° 逐日线性过渡）：
  - 亮色：`46% → 50% → 47%` 亮度锚点，饱和度沿用 `0.16 → 0.16 → 0.22`；
  - 暗色：`80% → 86% → 74%` 亮度锚点，饱和度 `0.16 → 0.16 → 0.19`；
  - 按 sRGB 合成模拟 18% 同色胶囊底色，文字对胶囊底色对比度最低为亮色 4.59:1、暗色 4.64:1（均 ≥ WCAG AA 4.5:1）。
- **样式拆分**：按 v2.20.4 变更文档记录的大文件预案，将日期色阶与胶囊规则（共 20 条）从 `lp-card.css` 拆到独立 `src/styles/list-page/lp-publish-date.css`，由 `ListPagePlugin.initCss()` 追加注入；`lp-card.css` 由 781 行回到 708 行，新文件约 103 行。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/styles/list-page/lp-publish-date.css` | 新增：未来日期胶囊外形 + 亮/暗主题各 9 档 OKLCH 色阶 |
| `src/styles/list-page/lp-card.css` | 移出日期色阶规则（781 → 708 行） |
| `src/plugins/list-page-plugin.tsx` | 引入 `lp-publish-date.css?raw` 并追加到 `initCss()` 返回串 |
| `vite.config.ts` / `package.json` | 版本递增至 2.20.5 |

### 大文件体积评估（AGENTS §10.1）

- `lp-card.css`：781 → 708 行（>500，仍低于 800 硬上限）；本次已按前期预案完成日期色阶拆分，剩余内容为卡片统一骨架与分区样式，单一职责，不再拆分。
- `lp-publish-date.css` 103 行、`lp-publish-date.ts` 79 行、`list-page-plugin.tsx` 484 行、`lp-filter.tsx` 352 行，均在 500 行以内。

## 4. 执行验证记录

### 执行环境

- Windows 10.0.26300 x64，Bun，Vitest 4.1.10，项目 `monkey-jhs-disassemble`。
- 界面验证：`dev-sandbox`（`SANDBOX_PORT=4199 bun run scripts/dev-sandbox.ts`）+ omp 托管无头 Chromium，访问 `http://javdb.localhost:4199/tags`（本地夹具）。

### 验证命令

| 命令 | 实际输出 | 结论 |
| :--- | :--- | :--- |
| `bunx vitest run ...（10 个受影响文件）` | `Test Files 10 passed (10)` / `Tests 72 passed (72)` | 通过 |
| `bun run build` | `648 modules transformed`；产物 `dist/monkey-jhs-disassemble.user.js 2,256.34 kB / gzip 555.59 kB`，`@version 2.20.5` | 通过（既有 layui-layer lightningcss 警告保留） |
| `bun run lint` | 退出码 0，无错误 | 通过 |
| `bun run lint:css` | 退出码 0（`currentcolor` 小写、OKLCH 百分比亮度/`deg` 色相） | 通过 |
| `bun run check:structure` | `OK (499 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| `bun run check:arch` | `OK (576 modules, 499 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)` | 通过 |
| `bun run check:selectors` | `OK (78 files, 233 literals; 1 file(s) below baseline)` | 通过 |
| `bun run check:version` | `OK (userscript 2.20.5 = package.json 2.20.5)` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 101 core files)`；`check-doc-links: OK (244 个文档链接有效; 23 个目录 README 齐备; 15 个主题目录 / 172 个编号文档按层级编号并已入索引)` | 通过 |

### 浏览器实机验证（dev-sandbox + Chromium，2026-12-19）

- 在夹具列表卡片注入偏移 `-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9` 并追加克隆卡片触发真实 `refreshList → doFilter → filterMovieList` 路径；确认已无临时探针样式（`probeStylePresent=false`）。
- 过去日期（偏移 `-1`）：计算颜色 `rgb(148, 163, 184)`、字重 400、`::before content: none`，保持默认灰。
- 未来日期胶囊（亮色主题）：
  - 偏移 0：`color oklch(0.46 0.16 150)`、`font-size 11px`、`font-weight 700`、`::before` 背景 `oklch(0.46 0.16 150 / 0.18)`、内描边 `0 0 0 1.5px oklch(... / 0.6)`、胶囊高 `16px`；
  - 偏移 4：`color oklch(0.5 0.16 95)`；偏移 8：`color oklch(0.47 0.22 27)`。
- 预加载条兼容：在偏移 4 卡片临时追加 `.jhs-preload-status-bar` 后，`.meta` 高度由 24.09px 变为 16.09px，胶囊仍保持 16px 高度且不破版（截图确认）。
- 暗色主题（`data-theme="dark"`）：偏移 0/4/8 计算颜色分别切换为 `oklch(0.8 0.16 150)`、`oklch(0.86 0.16 92)`、`oklch(0.74 0.19 27)`，胶囊底色与描边同步使用对应色；明暗截图目视确认胶囊在卡片日期行清晰可辨。
- 对比度核算：18% 同色胶囊底色下，9 档文字对比度最低亮色 4.59:1、暗色 4.64:1，满足 WCAG AA。

### 验证结论与已知限制

- 日期行由纯文字升级为同色胶囊徽标，今天/近未来/较远未来在明暗主题下均显著可辨；过去日期保持原默认样式；布局与预加载条卡片兼容。
- 已知限制：夹具日期固定，实机验证通过向沙箱 DOM 注入相对当前日期的测试数据完成；真实 JavDB 页面需重装 v2.20.5 后刷新复测。无头 WebKit 沙箱 IndexedDB 不可用，界面验证使用 Chromium。构建产物 `@version` 为 `2.20.5`，与 `vite.config.ts`、`package.json` 一致。

## 5. 后续验证建议

1. 安装 v2.20.5 后在真实 JavDB 列表/首页确认胶囊徽标与卡片标签、状态胶囊并存时的视觉密度。
2. 在窄屏（移动端列数）下确认日期胶囊不挤压评分文本。

## 后继说明

- 用户反馈胶囊徽标设计过度，后继文档 [`26-card-publish-date-bold-text.md`](26-card-publish-date-bold-text.md) 已移除胶囊，改为 13px/700 加大加粗 + 更深高饱和 OKLCH 色彩。本文档原始结论保留。
