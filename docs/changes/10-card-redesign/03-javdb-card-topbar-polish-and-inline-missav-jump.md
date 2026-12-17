# JavDB 卡片顶部状态栏精修、原版评分胶囊恢复与底部 MissAV 内联标签直达

- **状态**：已执行
- **生效版本**：v2.11.2
- **影响范围**：JavDB 列表/首页与每周推荐浮层卡片顶部状态栏样式、底部原生标签栏 MissAV 内联标签与点击跳转
- **前置文档**：[`02-javdb-card-cover-position-fix.md`](02-javdb-card-cover-position-fix.md)

## 1. 背景

v2.11.1 修复封面定位后，卡片顶部状态栏仍存在三处体验与设计问题：

1. 顶部 32px 空白带缺少层次与视觉锚点，元素间距不够规整；
2. 已读分值（`.jhs-user-rating`）排在「已观看」状态标签右侧，且被覆写为纯色扁平样式，不如原版橙金渐变胶囊辨识度高；
3. v2.11.0 移除底部原生标签栏中的内联 `MissAV` 标签后，用户希望保留该标签与 JavDB 原生标签并排显示，并支持直接点击跳转对应 MissAV 视频页。

## 2. 方案

1. **顶部 34px 轻柔标题带**：`a.box` 顶部保留 34px 空间，通过 `::before` 渲染低对比标题带底色与底部分隔发丝线（亮 `#f8fafc` / 暗 `rgb(255 255 255 / 3%)`），左右边距统一按 8px 网格对齐。
2. **分值左置与原版风格恢复**：`.status-tag` 固定贴最右（`right: 8px`）；同卡存在 `.status-tag` 时 `.jhs-user-rating` 排在其左侧（`right: 86px`），移除 `lp-card.css` 中对背景色、阴影和文字阴影的扁平覆写，完整沿用 `rating-display.css` 原版橙金渐变立体胶囊样式。
3. **底部内联 MissAV 标签恢复与跳转**：
   - `javdb-missav-saved-render.ts` 在渲染收藏卡片时同步向 `.tags.has-addons` 追加 `.jhs-javdb-missav-inline-tag`（无原生 `.tags` 时创建 `.tags.has-addons.jhs-status-tags` 兜底容器，取消收藏时一并清理空容器）；
   - `javdb-missav-saved-plugin.ts` 的 `MISSAV_LINK_SELECTOR` 扩展匹配 `.jhs-javdb-missav-inline-tag[data-missav-slug]`，捕获阶段支持左键/中键/键盘 Enter 与 Space 直达对应 MissAV 视频页；
   - `lp-dom.ts` 的 `CARD_INNER_INTERACTIVE_SELECTOR` 加入 `.jhs-javdb-missav-inline-tag`，避免触发卡片 JavDB iframe 弹窗。

## 3. 实施清单

- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 顶部 34px 轻柔状态带、`.jhs-user-rating` 左置于 `.status-tag` 并恢复原版橙金渐变胶囊
- [`src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-render.ts`](../../../src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-render.ts) — 恢复底部 `.jhs-javdb-missav-inline-tag` 渲染及取消收藏时清理空兜底容器
- [`src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin.ts`](../../../src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin.ts) — 扩展 `MISSAV_LINK_SELECTOR` 使底部内联 MissAV 标签支持点击与键盘直达
- [`src/plugins/list-page/lp-dom.ts`](../../../src/plugins/list-page/lp-dom.ts) — 将 `.jhs-javdb-missav-inline-tag` 加入卡片内部交互控件排除选择器
- [`tests/javdb-missav-saved.test.ts`](../../../tests/javdb-missav-saved.test.ts) — 补充底部内联 MissAV 标签渲染、点击直达与取消收藏清理回归用例
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.11.2` 与变更索引

## 4. 执行验证记录

- **执行环境**：Windows 11 / Bun / Vitest 4.1.10 / Vite 8
- **验证命令**：
  - `bun run test tests/javdb-missav-saved.test.ts tests/weekly-recommend-card-processing.test.ts tests/site-tag-filter.test.ts tests/filter-shell.test.ts`
  - `bun run lint && bun run lint:css`
  - `bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build`
- **实际输出**：4 个测试文件 47 用例全部通过；ESLint、Stylelint、文档/版本/架构/结构门禁全绿；`tsc -b && vite build` 成功，产出的 `dist/monkey-jhs-disassemble.user.js` 头部 `@version 2.11.2` 与配置一致。
- **验证结论**：通过。
- **已知限制**：未在真实在线站点实机截图复核，建议在 JavDB 列表/演员页与暗色模式下确认顶部状态栏与底部内联标签观感。

## 5. 后续验证建议

- 在 JavDB 演员页与列表页查看同时包含「已观看 + 评分 + MissAV 收藏 + 原生标签」的卡片，核对顶部四项间距与底部 MissAV 标签点击跳转效果。
