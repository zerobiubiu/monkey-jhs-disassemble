# JavDB 视频流卡片满幅出血视觉重构（消除白花花感）

- **状态**：已执行
- **生效版本**：v2.11.3
- **影响范围**：JavDB 列表/首页与每周推荐浮层卡片（`.movie-list .item` / `#recommend-container .item`）视觉布局与排版
- **前置文档**：[`03-javdb-card-topbar-polish-and-inline-missav-jump.md`](03-javdb-card-topbar-polish-and-inline-missav-jump.md)

## 1. 背景

实机截图显示 v2.11.2 卡片仍存在明显的「屏幕白花花一片」问题：

1. Bulma `.box` 默认四周内边距叠加顶部状态带，把封面缩在厚白框内；
2. `javdb-site.css` 为 `.video-title` 固定 `height: 80px` + 3 行刺眼链接蓝，加上预加载、评分、日期、清单标签（带 22px 冗余上下边距）及底部空 `.tags` 占位，导致纯白文字区高度超过封面；
3. 顶部 `#f8fafc` 与纯白底色几乎融为一体，卡片之间层次偏平。

## 2. 方案

遵循 Refactoring UI 的满幅图片、三层排版对比与紧凑间距原则，在 `src/styles/list-page/lp-card.css` 中做纯 CSS 视觉重构（零 DOM 改动、零功能回归）：

1. **封面满幅出血**：`a.box` 设为 `padding: 32px 0 8px !important`，封面左右 100% 贴齐卡片边缘；统一 `border-radius: 8px`、`1px` 细描边与双层柔和阴影（悬停微抬升 `translateY(-2px)`）。
2. **三段式层次结构**：顶部 `32px` 改用明确分层的石板灰工具头（亮 `#eef2f6` / 暗 `#14171b`）+ `1px` 分隔线，勾选框、MissAV 胶囊、原版橙金渐变评分胶囊、状态胶囊垂直居中排布。
3. **大幅压缩白底文字区**：
   - 正文子元素统一 `padding-inline: 10px`；
   - `.video-title` 覆盖为 2 行紧凑排版（`height: auto; min-height: 2.7em; line-height: 1.35; font-size: 13px`），正文用沉稳深墨灰 `#334155`，番号 `strong` 用高对比 `#0f172a` 加粗，悬停高亮品牌蓝；
   - 收紧 `.jhs-preload-status-bar`、`.score`、`.meta`、`.jhs-vlt-tags-display` 垂直间距，并移除无原生标签卡片的底部强制空洞高度。

## 3. 实施清单

- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 满幅出血封面、32px 石板灰工具头、2 行深墨灰标题与紧凑元数据排版
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.11.3` 与变更索引

## 4. 执行验证记录

- **执行环境**：Windows 11 / Bun / Vite 8 / Stylelint
- **验证命令**：
  - `bun run lint && bun run lint:css`
  - `bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build`
- **实际输出**：ESLint、Stylelint、文档/版本/架构/结构门禁全绿；`tsc -b && vite build` 成功，构建产物 `dist/monkey-jhs-disassemble.user.js` 头部 `@version 2.11.3`。
- **验证结论**：通过。
- **已知限制**：纯视觉 CSS 重构，需在真实 JavDB 亮色/暗色页面复核屏幕整体留白与卡片密度观感。

## 5. 后续验证建议

- 刷新 JavDB 演员页与首页，对比亮色与暗色模式下封面占比、卡片层次与悬停反馈。
