# JavDB 卡片封面右上角状态标签与番号右侧标签栏重构

> **文档类型**：🧾 变更记录
> **文档状态**：✅ 已执行
> **影响范围**：JavDB 列表/每周推荐卡片样式（`src/styles/list-page/lp-card.css`）
> **前置文档**：[`11-split-watched-pill-dot-transition-and-topbar-seam.md`](11-split-watched-pill-dot-transition-and-topbar-seam.md)、[`18-javdb-card-dual-track-fixed-slots.md`](18-javdb-card-dual-track-fixed-slots.md)
> **替代文档**：无
> **生效版本**：v2.13.13

## 1. 背景

v2.13.10 落地双轨底栏后，卡片存在两处可进一步收敛的空间：

1. 封面右上角仅放一个状态圆点，而真正的视频状态胶囊（已收藏 / 已观看 / 已观看含星级 / 已屏蔽）占用了番号右侧位置，形成重复表达；
2. 底部同时堆叠「归属清单 + JavDB 标签（含 MissAV 收藏）」两轨，卡片纵向偏长。

## 2. 方案

纯 CSS 重构卡片布局（零 DOM 改动，不破坏 `StatusTagFilterPlugin`、`SiteTagFilterPlugin`、`JavdbMissavSavedPlugin` 与 `VideoListsTagPlugin` 的既有挂载点与筛选采集契约）：

1. **封面右上角改为视频状态标签并保留浮起隐藏动画**：
   - 移除原 `a.box::after` 状态圆点及其三色分支（保留卡片四边统一状态边框）；
   - 将 `.cover > .status-tag` 与兜底 `.cover > .jhs-user-rating` 锚定至封面右上角（`top: 8px; right: 8px; z-index: 12`），与封面左上角批量勾选框（`top: 8px; left: 8px`）对称，并补双层投影与轻透描边以保证任意封面下的可读性；
   - 保留原圆点的封面内缩热区悬停隐藏动画（进入 `.jhs-cover-hover-zone:hover` 时 70ms 缓冲 + 200ms `scale(0)` / `opacity: 0` 同步淡出，移出热区 110ms 立即恢复；`prefers-reduced-motion: reduce` 同步关闭过渡）。
2. **番号右侧承接 JavDB 原生标签、MissAV 收藏状态与无标签占位**：
   - 将 `> .tags.has-addons` 从原 Row 6 移至 Row 2 右上角（`grid-column: 1 / -1; grid-row: 2; align-self: start; justify-self: end; z-index: 6`），高度 22px 与番号行基线齐平；
   - 单行不换行（`flex-wrap: nowrap; justify-content: safe flex-end; overflow-x: auto`），与左侧番号按 `42% / 58%` 留出安全间距，避免多标签或长番号重叠、且绝不遮挡下方两行标题；
   - 挂在 `.tags.has-addons` 内的 `.jhs-javdb-missav-inline-tag` 随容器同步移动至番号右侧最右端（保留 `order: 99`、取消 `margin-left: auto` 与 hover 位移，消除单行裁切）；
   - 无标签时继续由 `:not(:has(> .tag))::before` 渲染轻虚线「无标签」占位胶囊。
3. **底部收敛为纯视频归属清单轨**：
   - 卡片 Grid 从 6 行收敛为 5 行（`grid-template-rows: auto 72px auto auto 1fr`）；
   - Row 5 仅保留 `.jhs-vlt-tags-display`（归属清单与无清单轻虚线占位），底部空间更紧凑平衡。

## 3. 实施清单

- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 移除右上角圆点、将 `.status-tag` / `.jhs-user-rating` 移至封面右上角并保留浮起隐藏动画、将 `.tags.has-addons`（含 MissAV 收藏标签与无标签占位）移至番号右侧、底部收敛为单轨归属清单
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.13.13` 与变更索引

## 4. 执行验证记录

### 执行环境
Windows 11 / Bun / Vite 8 / Vitest / ESLint / Stylelint

### 验证命令
```bash
bun run lint && bun run lint:css && bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build
bunx vitest run tests/javdb-missav-saved.test.ts tests/site-tag-filter.test.ts tests/filter-live-sync.test.ts tests/lp-filter-compose.test.ts
```

### 实际输出
- `eslint src/`：0 errors / 0 warnings
- `stylelint "src/styles/**/*.css"`：0 errors / 0 warnings
- `check-doc-catalog`：OK（47 plugins [5 flagged], 97 core files）
- `check-doc-links`：OK（143 个文档链接有效；98 个编号文档已入索引；分类目录 README 齐备）
- `check-version-sync`：OK（`userscript 2.13.13 = package.json 2.13.13`）
- `check-arch`：OK（563 modules, 487 source files；存量违规 0 条）
- `check-structure`：OK（487 files, 99 dirs within limits）
- `tsc -b && vite build`：构建成功，`dist/monkey-jhs-disassemble.user.js`（2,105.10 kB，`@version 2.13.13`）
- `vitest run`：4 个测试文件 / 34 项用例全部通过（1.44s）

### 前端或调用方验证
- 静态与契约测试确认 `.status-tag`、`.tags.has-addons`、`.jhs-javdb-missav-inline-tag` 与 `.jhs-vlt-tags-display` 的 DOM 挂载与筛选采集未受破坏。

### 验证结论
通过。

### 已知限制
- 未运行有头真实站点人工目视验收，需在 JavDB 列表页与每周推荐浮层核对多标签/长番号边界。

## 5. 后续验证建议

- 在 JavDB 首页、列表页、演员页及每周推荐浮层检查：
  1. 已收藏 / 已观看（含星级）/ 已屏蔽卡片封面右上角状态胶囊展示，以及鼠标移入封面中心触发浮起放大时的缩小淡出与移出恢复动画；
  2. 番号右侧的 JavDB 原生标签、MissAV 收藏标签（悬停高亮与点击直达）及无标签轻虚线占位；
  3. 卡片最下方仅保留归属清单（或无清单虚线占位）且整排底部齐平。
