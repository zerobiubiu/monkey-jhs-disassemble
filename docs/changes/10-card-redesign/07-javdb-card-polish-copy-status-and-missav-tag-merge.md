# JavDB 卡片七项精修：上部 1/4 状态色带、清透评分、复制番号、MissAV 并入标签筛选与多清单/多标签全宽优化

- **状态**：已执行
- **生效版本**：v2.12.2
- **影响范围**：JavDB 卡片样式（`lp-card.css` / `javdb-missav-saved.css`）、状态语义属性（`status-tag-html.tsx`）、卡片复制交互（`lp-dom.ts` / `list-page-plugin.tsx`）、标签筛选合并（`selectors.ts` / `site-tag-filter-plugin.ts` / `javdb-missav-saved-*` / `weekly-recommend-filters.ts`）
- **前置文档**：[`06-status-filter-cover-selector-and-watched-badge-gap.md`](06-status-filter-cover-selector-and-watched-badge-gap.md)

## 1. 背景

v2.12.1 实机使用中，用户进一步提出 7 项细节精修需求：

1. 已读分值胶囊与「已观看」两个实心暖色块并排视觉偏腻，需要更清爽的设计；
2. 番号旁增加纯图标「复制番号」按钮（不带文字）；
3. 既然 MissAV 收藏已融合到卡片标签中，删除筛选组件独立的「MissAV:」行，并入「标签:」行以单枚 `MissAV` 芯片支持包含/排除；
4. 给卡片 `MissAV` 标签增加明显的可点击悬停动效，并固定排在标签最右侧；
5. 修复标签过多时左侧标签被裁切的问题；
6. 优化多个清单并存时文字被截断的问题；
7. 强化视频状态辨识度，使只看到卡片上部 1/4 时即可一眼知晓状态。

## 2. 方案

1. **上部 1/4 一眼辨状态**：`StatusTagHtml` 按文案输出 `data-jhs-status="fav|watched|blocked"`；`lp-card.css` 为有状态卡片叠加 `4px` 全宽顶部色带（蓝/金/红）+ 封面右上角 `11px` 发光微圆标 + 卡片边框微染。
2. **清透暖琥珀已读分值**：`.jhs-user-rating` 改为浅琥珀底 + 细金边无重投影轻胶囊（暗色半透明金），与右侧实心 `.status-tag` 形成主次反差。
3. **纯图标复制番号按钮**：`lp-dom.ts` 新增 `injectCopyCarNumButtons()` 紧跟 `.video-title > strong` 注入零文字 SVG 按钮（不污染标题文本），并在 `bindClick` 绑定剪贴板写入与绿色对勾 1.2s 反馈。
4. **MissAV 并入「标签:」筛选行**：`selectors.ts` 的 `listNativeTag` 收编 `.jhs-javdb-missav-inline-tag`；`SiteTagFilterPlugin` 监听 `jhs:missav-saved-index-updated` 同步刷新；`JavdbMissavSavedPlugin` 与 `WeeklyRecommendFilters` 停止挂载独立第五栏。
5. **MissAV 标签最右与悬停动效**：`.jhs-javdb-missav-inline-tag` 设 `order: 99; margin-left: auto`，附 `↗` 外链微标，悬停玫瑰红实底反转 + 上浮微影，按下微缩。
6. **多清单与多标签各自独占全宽**：Row 5 清单栏全宽支持滚轮横向滚动 + 右缘渐隐（无真实清单且有标签时隐藏空行）；Row 6 标签栏全宽 `flex-wrap: wrap` 自动换行彻底杜绝裁切。

## 3. 实施清单

- [`src/platform/ui/status-tag-html.tsx`](../../../src/platform/ui/status-tag-html.tsx) — 新增 `data-jhs-status` 语义属性
- [`src/platform/site/selectors.ts`](../../../src/platform/site/selectors.ts) — `listNativeTag` 收编 `.jhs-javdb-missav-inline-tag`
- [`src/plugins/site-tag-filter/site-tag-filter-plugin.ts`](../../../src/plugins/site-tag-filter/site-tag-filter-plugin.ts) — 放行内联 MissAV 标签变动并监听 `jhs:missav-saved-index-updated`
- [`src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-render.ts`](../../../src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-render.ts) / [`javdb-missav-saved-plugin.ts`](../../../src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin.ts) / [`src/plugins/list-page/weekly-recommend-filters.ts`](../../../src/plugins/list-page/weekly-recommend-filters.ts) — 停止挂载独立第五栏「MissAV:」
- [`src/plugins/list-page/lp-dom.ts`](../../../src/plugins/list-page/lp-dom.ts) / [`src/plugins/list-page-plugin.tsx`](../../../src/plugins/list-page-plugin.tsx) — 注入并委托纯图标「复制番号」按钮
- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) / [`src/styles/car-status-sync/javdb-missav-saved.css`](../../../src/styles/car-status-sync/javdb-missav-saved.css) — 上部 1/4 状态色带、清透已读分值、复制图标按钮、MissAV 最右动效及多清单/多标签全宽排版
- [`tests/javdb-missav-saved.test.ts`](../../../tests/javdb-missav-saved.test.ts) / [`tests/site-tag-filter.test.ts`](../../../tests/site-tag-filter.test.ts) — 对齐独立第五栏移除并新增 MissAV 并入标签筛选回归用例
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.12.2` 与变更索引

## 4. 执行验证记录

- **执行环境**：Windows 11 / Bun / Vitest 4.1.10 / Vite 8
- **验证命令**：
  - `bun run test tests/javdb-missav-saved.test.ts tests/site-tag-filter.test.ts tests/weekly-recommend-card-processing.test.ts tests/filter-live-sync.test.ts tests/filter-chip-interactions.test.ts`
  - `bun run lint && bun run lint:css`
  - `bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build`
- **实际输出**：5 个测试文件 58 用例全绿；ESLint、Stylelint、文档/版本/架构/结构门禁全绿；`tsc -b && vite build` 成功，构建产物 `@version 2.12.2`。
- **验证结论**：通过。
- **已知限制**：需在真实 JavDB 页面实机确认上部 1/4 状态色带与多清单/多标签混排观感。

## 5. 后续验证建议

- 在 JavDB 演员页与列表页依次验证：上部 1/4 状态辨识度、点击番号旁复制图标、在「标签:」行左键包含/右键排除 `MissAV`、悬停点击底部最右 `MissAV ↗`、以及 3+ 清单与 3+ 标签卡片的完整显示。
