# 发布日期色阶改为加大加粗深色文字

> **文档类型**：变更记录 / UI
> **文档状态**：✅ 已执行
> **影响范围**：JavDB 视频流卡片 `.item > a.box > .meta` 的日期文字样式与 OKLCH 色阶
> **前置文档**：[`25-card-publish-date-pill-style.md`](25-card-publish-date-pill-style.md)
> **替代文档**：[`27-card-publish-date-countdown.md`](27-card-publish-date-countdown.md)（浅底胶囊、逐日色点和倒计时）
> **生效版本**：v2.20.6

## 1. 背景

v2.20.5 的胶囊徽标被用户反馈设计过度。用户要求去掉胶囊，只通过**字体变大加粗**和**颜色更重更显眼**来提升日期与色阶辨识度。

## 2. 方案

- **移除胶囊**：删除 `lp-publish-date.css` 中全部 `::before` 胶囊、浅底、内描边与 `color-mix` 规则；不再使用任何背景/边框/伪元素。
- **加大加粗**：带 `data-jhs-publish-tone` 的未来日期文字改为 `13px / 700`，`line-height: 1.25`（16.25px，原 11.5px×1.4=16.1px）以保持 Row 3 高度基本不变；过去/无效日期仍为默认 `11.5px / 400` 灰色。
- **颜色更重更显眼**：重算 9 档 OKLCH 色阶，降低亮色主题亮度并提高饱和度、提高暗色主题亮度与饱和度：
  - 亮色锚点：绿 `oklch(45% 0.17 150deg)` → 黄 `oklch(52% 0.17 88deg)` → 红 `oklch(48% 0.23 27deg)`，对白底对比度 5.51–6.83:1；
  - 暗色锚点：绿 `oklch(84% 0.18 150deg)` → 黄 `oklch(88% 0.17 92deg)` → 红 `oklch(76% 0.21 27deg)`，对深色卡片对比度 6.04–11.42:1；
  - 偏移 1–3 在绿→黄间 OKLCH 线性插值，5–7 在黄→红间线性插值，一天一色；偏移 ≥8 保持红色。
- **样式归属**：规则仍位于独立 `src/styles/list-page/lp-publish-date.css`（由 `ListPagePlugin.initCss()` 注入），本次减少至 89 行。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/styles/list-page/lp-publish-date.css` | 删除胶囊规则；未来日期改为 13px/700/行高 1.25；重写亮/暗 9 档更深高饱和 OKLCH 色值 |
| `vite.config.ts` / `package.json` | 版本递增至 2.20.6 |

### 大文件体积评估（AGENTS §10.1）

- 本次改动文件均低于 500 行：`lp-publish-date.css` 89、`lp-card.css` 708（本次未改动）、`list-page-plugin.tsx` 484、`lp-publish-date.ts` 79；无新增拆分需求。

## 4. 执行验证记录

### 执行环境

- Windows 10.0.26300 x64，Bun，Vitest 4.1.10，项目 `monkey-jhs-disassemble`。
- 界面验证：`dev-sandbox`（`SANDBOX_PORT=4199 bun run scripts/dev-sandbox.ts`）+ omp 托管无头 Chromium，访问 `http://javdb.localhost:4199/tags`（本地夹具）。

### 验证命令

| 命令 | 实际输出 | 结论 |
| :--- | :--- | :--- |
| `bunx vitest run ...（10 个受影响文件）` | `Test Files 10 passed (10)` / `Tests 72 passed (72)` | 通过 |
| `bun run build` | `648 modules transformed`；产物 `dist/monkey-jhs-disassemble.user.js 2,255.94 kB / gzip 555.55 kB`，`@version 2.20.6` | 通过（既有 layui-layer lightningcss 警告保留） |
| `bun run lint` | 退出码 0，无错误 | 通过 |
| `bun run lint:css` | 退出码 0，无错误 | 通过 |
| `bun run check:structure` | `OK (499 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| `bun run check:arch` | `OK (576 modules, 499 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)` | 通过 |
| `bun run check:selectors` | `OK (78 files, 233 literals; 1 file(s) below baseline)` | 通过 |
| `bun run check:version` | `OK (userscript 2.20.6 = package.json 2.20.6)` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 101 core files)`；`check-doc-links: OK (245 个文档链接有效; 23 个目录 README 齐备; 15 个主题目录 / 173 个编号文档按层级编号并已入索引)` | 通过 |

### 浏览器实机验证（dev-sandbox + Chromium，2026-12-19）

- 注入偏移 `-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9` 并追加克隆卡片触发真实 `refreshList → doFilter → filterMovieList` 路径；确认已无临时探针样式（`probeStylePresent=false`）。
- 过去日期（偏移 `-1`）：`color rgb(148, 163, 184)`、`font-size 11.5px`、`font-weight 400`、`::before content: none`、`.meta` 高 24.09px / 宽 80.91px。
- 未来日期（亮色主题）：`font-size 13px`、`font-weight 700`、`line-height 16.25px`、`::before content: none`、背景透明；`.meta` 高 24.25px / 宽 92.5px（与评分行高度基本一致）。
  - 偏移 0：`oklch(0.45 0.17 150)`；偏移 4：`oklch(0.52 0.17 88)`；偏移 8：`oklch(0.48 0.23 27)`。
- 预加载条卡片：在偏移 4 卡片追加 `.jhs-preload-status-bar` 后 `.meta` 高 16.25px，文字对齐正常、无胶囊/伪元素残留。
- 暗色主题：偏移 0/4/8 计算颜色分别切换为 `oklch(0.84 0.18 150)`、`oklch(0.88 0.17 92)`、`oklch(0.76 0.21 27)`，保持 13px/700；明暗截图确认日期明显比原默认灰字更粗、更大、更醒目。
- 对比度核算：亮色 9 档对白底最低 5.51:1（偏移 4），暗色 9 档对 `#1a1d24` 最低 6.04:1（偏移 8），均高于 WCAG AA 4.5:1。

### 验证结论与已知限制

- 已按要求移除胶囊徽标，仅保留字号加大、加粗和更重更饱和的颜色；过去日期默认样式不变；带/不带预加载条卡片行高均稳定。
- 已知限制：13px 粗体日期宽度约 92.5px（原约 80.9px），窄屏列数下会相应压缩评分列宽度（评分列已有省略号处理）；真实 JavDB 页面需重装 v2.20.6 后刷新复测。无头 WebKit 沙箱 IndexedDB 不可用，界面验证使用 Chromium。构建产物 `@version` 为 `2.20.6`，与 `vite.config.ts`、`package.json` 一致。

## 5. 后续验证建议

1. 安装 v2.20.6 后在真实 JavDB 列表/首页确认 13px 粗体日期与评分、底部分割线的视觉平衡。
2. 在移动端窄列下确认评分文本省略不突兀。
