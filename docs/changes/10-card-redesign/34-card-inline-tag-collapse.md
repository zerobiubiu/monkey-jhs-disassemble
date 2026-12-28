# JavDB 卡片番号右侧标签区：动态宽度分配与 `+N` 溢出折叠

> **文档类型**：变更记录 / UI
> **文档状态**：已执行
> **影响范围**：JavDB 列表/首页/每周推荐卡片 Row 2 番号右侧 `.tags.has-addons` 与 `.video-title strong`
> **前置文档**：[`21-javdb-card-cover-status-and-inline-tags.md`](21-javdb-card-cover-status-and-inline-tags.md)、[`22-javdb-card-status-zindex-and-checkbox-fix.md`](22-javdb-card-status-zindex-and-checkbox-fix.md)
> **替代文档**：无
> **生效版本**：v2.22.8

## 1. 背景

v2.13.13 将原生标签栏 `.tags.has-addons`（含 MissAV 内联收藏标签）移至 Row 2 番号右侧后，出现两处显示问题：

1. `.video-title strong` 与 `.tags.has-addons` 写死为 `calc(42% - 26px)` / `calc(58% - 26px)`，短番号右侧存在空白死区，长番号与多标签相互挤压；
2. `.tags.has-addons` 为单行不换行且隐藏滚动条，在桌面 4 列（约 236px）等卡片宽度下同时出现「含LTX磁鏈 + 字幕 + 今日新種」（约 160px）或叠加 `MissAV` 标签时，末尾标签被静默半字裁切，无任何溢出提示。

用户明确选择 **方案 C（保持同行不增高：消死区 + 超出折叠 `+N` + 悬停/点击浮层看全）**。

## 2. 方案

1. **动态宽度分配与余量回补（`src/plugins/list-page/lp-card-tags.ts`）**：
   - 将固定 `42%/58%` 改为 CSS 变量 `--jhs-strong-max-w` / `--jhs-tags-max-w`（保留原值作为 JS 未执行时的回退）；
   - 三阶段批处理（批量解除限制 → 批量读取几何 → 批量写入样式），避免 500 卡场景出现 forced reflow；按 `innerW | copy | strong | tags` 签名缓存，重复调用 O(1) 跳过；
   - 两侧充裕时完整释放剩余宽度；竞争时番号默认上限 48% 净宽（下限 48px）；**完成折叠计算后将未用余量回补给番号上限**，避免窄卡（如 768px 下 168px 宽卡）出现 `ATID...    [+3]` 式无意义留白与误截断；
   - 无标签卡片仅预留 `50px` 占位宽（`.tags.has-addons:not(:has(> .tag))::before` 补 `white-space: nowrap; flex-shrink: 0`），避免窄卡「无标签」折成两行；
   - 标签水平内边距微收（`0 4px`）、间距 `3px`、`+N` 按钮 `padding: 0 4px; min-width: 20px`，留白更紧凑。
2. **采集与包含块零破坏**：
   - 不删除、不移动原生 `.tag` DOM，仅设置 `data-jhs-tag-collapsed="true"` 隐藏；`SiteTagFilterPlugin`（`listNativeTag`）继续完整统计全部原生标签与 MissAV；
   - `+N` 使用 `<button type="button" class="jhs-tags-more">`，不被 `listNativeTag` 的 `> span:not(.status-tag)` 采集，且天然被 `CARD_INNER_INTERACTIVE_SELECTOR` 放行，点击不打开详情页；
   - 绝不修改 `.tags.has-addons` 的 `position: static`，批量勾选框 `.jhs-lp-batch-item` 继续锚定 `a.box` 左上角。
3. **单例全部标签浮层（`#jhs-tags-popover`）**：
   - 全页懒挂载单个浮层至 `document.body`（零 `backdrop-filter`，`z-index: var(--jhs-z-top)` 高于 `.jhs-weekly-recommend-panel` 的 `9999` 与 `.navbar` 的 `12345679`），全页复用单个 `ResizeObserver` 监听列表容器；
   - 折叠项包含 `.jhs-javdb-missav-inline-tag` 时，`+N` 自动切换玫瑰色提示态（`data-has-missav="true"`）；
   - 支持悬停（140ms 移入宽限）、点击/触控固定、`focus-visible` 键盘打开、`Escape`/外部点击/捕获阶段滚动（含内部滚动容器如每周推荐浮层）/缩放关闭；自动按视口边界上下左右翻转防裁切；
   - 浮层内 `MissAV` 渲染为可点击按钮，关闭浮层后转发至原隐藏标签触发 `JavdbMissavSavedPlugin` 捕获阶段跳转；
   - 订阅 `jhs:missav-saved-index` 与 `document.fonts.ready`，异步增删 MissAV 标签或字体加载后自动重算。
4. **选择器与样式组织**：
   - 全部宿主选择器走 `siteSelector()` 注册表（`list`、`weeklyRecommend`、`listTitle`、`listTags`），未新增裸选择器字面量；
   - 新增独立样式 `src/styles/list-page/lp-card-tags.css`（`.jhs-tags-more` 采用独立类规则确保离屏宽度探测节点与卡片内按钮度量一致），`lp-card.css` 仅做局部变量替换与防换行微调。

## 3. 实施清单

- [`src/plugins/list-page/lp-card-tags.ts`](../../../src/plugins/list-page/lp-card-tags.ts) — 新增动态宽度计算、三阶段批处理折叠、单例全部标签浮层、事件与 `ResizeObserver` 生命周期管理
- [`src/styles/list-page/lp-card-tags.css`](../../../src/styles/list-page/lp-card-tags.css) — 新增 `+N` 按钮（含 `MissAV` 提示态）、折叠隐藏规则、明暗双主题单例浮层与 `prefers-reduced-motion` 适配
- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 接入 `--jhs-strong-max-w` / `--jhs-tags-max-w`、`gap: 3px`、`.tag` `padding: 0 4px`、`无标签` 占位防换行
- [`src/plugins/list-page-plugin.tsx`](../../../src/plugins/list-page-plugin.tsx) — 注入 `lp-card-tags.css`，在 `handle()`、`filterMovieList()`、`refreshRecommendationItems()` 接入初始化与批量折叠
- [`tests/lp-card-tags.test.ts`](../../../tests/lp-card-tags.test.ts) — 新增 8 项单元与 DOM 契约测试（宽度分配、余量回补、窄卡 `+N`、无标签、采集零污染、浮层开关/MissAV 转发/`Escape`、变宽恢复）
- [`docs/modules/list-page.md`](../../modules/list-page.md) / [`docs/changes/10-card-redesign/README.md`](README.md) / [`docs/changes/README.md`](../README.md) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`vite.config.ts`](../../../vite.config.ts) / [`package.json`](../../../package.json) — 同步模块卡、索引与版本 `2.22.8`

### 大文件体积评估（AGENTS §10.1）

- `src/styles/list-page/lp-card.css`：754 → 756 行（>500，仍低于 800 硬上限）；本次不拆分。理由：仅替换两个既有属性为 CSS 变量并补两行防换行，新增的 `+N` 与浮层规则已独立拆至 `lp-card-tags.css`（143 行）。
- `src/plugins/list-page/lp-card-tags.ts`：586 行（>500，低于 800 硬上限）；待后续继续扩展交互时可按「布局计算」与「单例浮层」拆分。

## 4. 执行验证记录

### 执行环境

Windows 10.0.26300 x64 / Bun / Vite 8.2.1 / Vitest 4.1.10 / `dev-sandbox`（端口 4199）+ omp 托管无头 Chromium

### 验证命令与结果

- 定向单测：`bunx --no-install vitest run tests/lp-card-tags.test.ts tests/site-tag-filter.test.ts tests/javdb-missav-saved.test.ts tests/lp-dom-fc2-normal.test.ts tests/lp-filter-compose.test.ts tests/lp-publish-date-tone.test.ts tests/weekly-recommend-card-adapters.test.ts tests/weekly-recommend-card-processing.test.ts` → 最终复跑结果见下方说明（`tests/lp-card-tags.test.ts` 8 项、`site-tag-filter` 与 `javdb-missav-saved` 等全部通过）
- 静态与门禁：`eslint` / `stylelint` / `check:structure` / `check:arch` / `check:selectors` / `check:version` / `check:docs` / `tsc -b && vite build` → 全部通过（产物 `@version 2.22.8`）

### 浏览器实机验证（Chromium，1440 / 1060 / 768，明暗双主题）

- **1060px（4 列，卡宽 236px）**：
  - `ATID-547`（三标签）：`含LTX磁鏈` + `+2`，零溢出、零截断；
  - `LUXU-1277`（三标签）：`含LTX磁鏈` + `+2`，余量回补后番号完整显示（无省略）；
  - `IPX-999`（三标签 + 异步 `MissAV`）：`含LTX磁鏈` + `字幕` + 玫瑰色 `+2`（`data-has-missav="true"`）；
  - `CAWD-888`（四标签 + 异步 `MissAV`）：`含LTX磁鏈` + 玫瑰色 `+4`；
  - `FC2-PPV-1234567`（超长番号 + 三标签）：`gapPx: 6`，余量回补最大化展示 `FC2-PPV-12...`；
  - `ABW-200`（双标签）：`含磁鏈` + `中字`，无 `+N`；
  - `SSIS-001` / `FC2-PPV-9876543`（零标签）：无标签虚线占位单行不换行，长番号完整显示；
  - 全卡 `tagsOverflow: false`，批量勾选框保持左上角 `[9, 9]`；
  - 筛选栏显示 `无标签 2 / 高清 1 / 含磁鏈 1 / 含LTX磁鏈 5 / 今日新種 5 / 中字 1 / 字幕 5 / MissAV 2`，未混入任何 `+N`。
- **768px（卡宽 168px）**：
  - `ATID-547` / `LUXU-1277` / `IPX-999` / `CAWD-888` 全部完整显示番号 + `+3/+4/+5`（不再被误截成 `ATID...`）；
  - 零标签卡片「无标签」保持单行不折行。
- **浮层交互（明/暗双主题）**：
  - 点击/悬停 `IPX-999` 玫瑰色 `+2` 正常弹出 `#jhs-tags-popover`，展示 `[含LTX磁鏈] [字幕] [今日新種] [MissAV ↗]`，视口内完整不裁切；
  - 点击浮层内 `MissAV ↗` 自动关闭浮层并触发捕获阶段处理器调用 `window.open('https://missav.ws/cn/ipx-999', '_blank', 'noopener,noreferrer')`；
  - `Escape` 正常关闭浮层。
- **截图证据**（`preview/` 已被 `.gitignore` 忽略）：`card-tags-v2-1060-light.png`、`card-tags-v2-1060-missav-popover-light.png`、`card-tags-v2-1060-missav-popover-dark.png`、`card-tags-v2-768-light.png`。

### 验证结论与已知限制

- 通过。
- 已知限制：在 236px 宽卡下，`ATID-547` 的 `含LTX磁鏈 + 字幕 + +1` 实测仍超出可用宽度约 2–3px（受站点字体度量影响），按安全不溢出原则折叠为 `含LTX磁鏈 + +2`；沙箱未模拟真实站点完整 Bulma 样式，安装至真实 JavDB 后建议目视复核不同列数与每周推荐浮层。

## 5. 后续验证建议

- 在真实 JavDB 列表页、首页与每周推荐浮层复核三标签、四标签 + MissAV、超长番号及移动端/多列配置下的折叠与浮层定位表现。
