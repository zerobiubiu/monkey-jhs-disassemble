# JavDB 视频流卡片重设计、打开交互升级与原生翻译缺词修复

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.11.0
> **影响范围**：`src/styles/list-page/lp-card.css`、`src/plugins/list-page-plugin.tsx`、`src/plugins/list-page/lp-dom.ts`、`src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-render.ts`、`tests/filter-shell.test.ts`
> **前置文档**：[`15-missav-filter-drag-reorder.md`](../09-filter-shell/15-missav-filter-drag-reorder.md)

## 1. 背景

用户对 JavDB 视频流卡片（`.item`）提出四项系统性升级：
1. 部分影片缺少站点原生 `.tags.has-addons` 导致卡片比同行短一截；
2. 卡片向上扩展顶部状态条，将勾选框、MissAV 收藏状态、视频状态、已读分值全部上移至顶部条，同时隐藏站点原生附带的封面右下角角标（如「可播放」），保留纯净封面；
3. 鼠标左键单击卡片任意位置（封面、标题等）均弹出 iframe，鼠标中键单击和 `Ctrl+左键` 单击在后台新标签页打开且不切过去；
4. 修复演员页等处站点原生未翻译的 `[missing "en.more" translation]`。

## 2. 方案

- **`src/styles/list-page/lp-card.css`**（在 `ListPagePlugin.initCss()` 注入）：
  - 等高：`.item` 与 `a.box` 纵向 flex 拉伸，底部 `.tags.has-addons` 设 `margin-top: auto; min-height: 24px;`；
  - 顶部 32px 状态条：`a.box` 设 `padding-top: 32px !important` + `::before` 顶部分隔发丝线；解除 `.cover` 的 `position: relative`，使 `.jhs-user-rating`、`.jhs-javdb-missav-cover-badge` 与 `.jhs-lp-batch-item`、`.status-tag` 统一排布在顶部 32px 区域内（左：勾选框 + MissAV；右：状态 + 分值，有分值时状态自动左移防重叠）；
  - 纯净封面：隐藏 `.cover > :not(img, video, .jhs-user-rating, .jhs-javdb-missav-cover-badge)`；
  - 移除上一轮临时并存的 `.tags` 内联 MissAV 标签注入。
- **`src/plugins/list-page/lp-dom.ts`**：
  - `bindClick()` 改为委托 `a.box`（排除内部交互控件），左键单击弹出 iframe，`Ctrl/Meta + 左键` 与中键 `auxclick` 调用 `GM_openInTab(absUrl, { active: false, insert: true })` 后台新标签打开；
  - 新增 `fixMissingMoreTranslation()` 并在 `ListPagePlugin.handle()` 调用，自动将 `[missing "en.more" translation]` 替换为 `更多`。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/styles/list-page/lp-card.css` | 新增：卡片等高、顶部 32px 状态条、纯净封面与四徽标防重叠定位 |
| `src/plugins/list-page-plugin.tsx` | 注入 `lp-card.css` 并在 `handle()` 调用 `fixMissingMoreTranslation()` |
| `src/plugins/list-page/lp-dom.ts` | 卡片全区左键 iframe / 中键与 Ctrl+左键后台新标签；新增 `fixMissingMoreTranslation()` |
| `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-render.ts` | 移除临时 `.tags` 内联 MissAV 标签（统一归位至顶部状态条） |
| `tests/filter-shell.test.ts` | 新增 `fixMissingMoreTranslation` 单元测试 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/README.md` | 版本递增至 `2.11.0` 并补索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun / Vitest 4.1.10 / Stylelint / TypeScript 6 / Vite 8
- **验证命令与实际输出**：
  - `bun run test tests/javdb-missav-saved.test.ts tests/weekly-recommend-card-processing.test.ts tests/filter-shell.test.ts tests/site-tag-filter.test.ts`：4 文件 / 46 用例全部通过
  - `bun run lint` & `bun run lint:css` & `bun run check:structure` & `bun run check:arch` & `bun run check:docs` & `bun run check:version` & `bun run build`：全部通过，产物 `@version 2.11.0`
- **验证结论**：通过
- **已知限制**：需在实站页面验证顶部 32px 状态条四徽标间距及中键/Ctrl 后台开页手感。

## 5. 后续验证建议

- 在 JavDB 首页、演员页与榜单页检查卡片等高效果、纯净封面、顶部四徽标排布、点击打开行为及「更多」按钮文案。
