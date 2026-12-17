# JavDB 视频流卡片方案 B 大规模重构（纯净封面 + 身份栏下置）

- **状态**：已执行
- **生效版本**：v2.12.0
- **影响范围**：JavDB 列表/首页与每周推荐浮层卡片布局（`lp-card.css`）、状态标签注入点（`util-status-tag.tsx`）
- **前置文档**：[`04-javdb-card-fullbleed-visual-redesign.md`](04-javdb-card-fullbleed-visual-redesign.md)

## 1. 背景

用户对比旧版与 v2.11.3 后指出顶部状态栏白条破坏了封面顶头的视觉冲击力，确认采用交互预览中的 **方案 B（纯净封面 + 身份栏下置）** 进行大规模视觉与信息架构重构，并强调每个卡片的清单标签与 MissAV 标签均须保持点击直达能力。

## 2. 方案

1. **纯净满幅顶头封面**：
   - 取消顶部 32px 工具头，封面 100% 满幅顶头出血；
   - 隐藏原站 `.tag-can-play` 与封面叠标 `.jhs-javdb-missav-cover-badge`（MissAV 收藏在底部标签栏可点击展示）；
   - 批量勾选框 `.jhs-lp-batch-item` 改为半透明磨砂悬浮封面左上角（默认 `opacity: 0.45`，悬停或选中变清晰）。
2. **身份栏下置（封面正下方第 1 行）**：
   - `util-status-tag.tsx` 的 `injectStatusTag()` 对含 `.status-tag` 的状态标签优先挂入 `.cover`，与 `.jhs-user-rating` 共用 `.cover` 定位锚点；
   - `.video-title strong` 独占封面正下方第 1 行左侧（右侧预留 `132px`），`.status-tag` 与原版橙金渐变 `.jhs-user-rating` 以 `top: calc(100% + 9px)` 精准落位在同一行右侧，跨任意屏幕列宽永不错位。
3. **CSS Grid 紧凑信息流（零插件 DOM 破坏）**：
   - `a.box` 升级为 2 列 5 行 CSS Grid：
     - Row 1：满幅纯净封面；
     - Row 2：番号身份栏 + 2 行沉稳深灰标题；
     - Row 3：站内评分（左）+ 发行日期（右）合并为单行；
     - Row 4：轻量预加载状态条；
     - Row 5（`1fr` 自动沉底齐平）：左侧 `.jhs-vlt-tags-display`（保留全部 `<a class="jhs-vlt-tag-link" href="...">` 点击跳转对应清单，弱化静态无清单占位 `<span>—</span>`）+ 右侧 `.tags.has-addons`（原站标签 + 可点击直达 MissAV 视频页的 `.jhs-javdb-missav-inline-tag`）。
   - 亮色列表页画布柔化为 `#ebedf0` 搭配 `10px` 圆角阴影卡片，彻底消除「白花花一片」。

## 3. 实施清单

- [`src/platform/ui/util-status-tag.tsx`](../../../src/platform/ui/util-status-tag.tsx) — `injectStatusTag` 对 `.status-tag` 优先注入 `.cover` 共用封面定位锚点
- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 方案 B 全量 CSS Grid 重构（纯净封面、身份栏下置、评分/日期合行、底部双栏标签与柔和画布）
- [`tests/filter-live-sync.test.ts`](../../../tests/filter-live-sync.test.ts) — 对齐预加载芯片 `.jhs-chip-count` 结构的文本读取断言
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.12.0` 与变更索引

## 4. 执行验证记录

- **执行环境**：Windows 11 / Bun / Vitest 4.1.10 / Vite 8
- **验证命令**：
  - `bun run test tests/javdb-missav-saved.test.ts tests/weekly-recommend-card-processing.test.ts tests/site-tag-filter.test.ts tests/filter-live-sync.test.ts tests/filter-chip-interactions.test.ts`
  - `bun run lint && bun run lint:css`
  - `bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build`
- **实际输出**：5 个测试文件 56 用例全绿；ESLint、Stylelint、文档/版本/架构/结构门禁全绿；`tsc -b && vite build` 成功，构建产物 `@version 2.12.0`。
- **验证结论**：通过。
- **已知限制**：需在真实 JavDB 亮色/暗色列表页实机确认封面下身份栏与底部清单/MissAV 双跳转标签观感。

## 5. 后续验证建议

- 在 JavDB 演员页与首页验证：① 封面零遮挡、② 番号与 `★ N` + `已观看` 水平对齐、③ 底部清单标签点击跳清单、④ 底部 `MissAV` 标签点击跳 MissAV 视频页、⑤ 暗色模式层次。
