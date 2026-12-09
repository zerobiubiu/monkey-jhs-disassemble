# 111 - 标签行常驻无标签 0、修复筛选列表上移与 MissAV 卡片徽标双形态对比

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.10.12
> **影响范围**：`src/plugins/site-tag-filter/stgf-ui.ts`、`src/components/car-status-sync/javdb-missav-saved.tsx`、`src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-render.ts`、`src/platform/site/selectors.ts`、`src/styles/car-status-sync/javdb-missav-saved.css`、`src/styles/filter-shell/filter-shell.css`、`tests/site-tag-filter.test.ts`、`tests/javdb-missav-saved.test.ts`
> **前置文档**：[`110-filter-polish-alignment-and-strip-removal.md`](110-filter-polish-alignment-and-strip-removal.md)

## 1. 背景

用户提出四项优化需求：
1. 「标签:」行即使全页均有原生标签也要保留 `无标签 | 0`，与其他筛选栏保持一致；
2. 「MissAV:」行把「未收藏」排在前面，「已收藏」去掉心形符号；
3. 开启筛选后 `.movie-list` 会向上跳移 6px（排查发现是已删除摘要条残留的 `[data-jhs-fs-has-active='true'] { margin-bottom: 2px }` 导致）；
4. JavDB 列表卡片封面左下角 MissAV 收藏徽标不够明显，希望同时提供「封面左下角胶囊」与「原生 `.tags.has-addons` 并排标签」两种样式以便实机对比取舍。

## 2. 方案

- `stgf-ui.ts`：移除 `showNoTagChip` 条件判断，始终渲染 `无标签` 芯片；
- `javdb-missav-saved.tsx`：`SavedFilterChip` 调整为 `未收藏` 在前、`已收藏` 去 `♥ `；封面徽标追加 `MissAV` 文案并新增 `JavdbCardMissavInlineTag`；
- `javdb-missav-saved-render.ts` & `selectors.ts`：卡片渲染时同时写入封面左下角胶囊与 `.tags.has-addons` 末尾内联标签（取消收藏同步清理），`listNativeTag` 选择器排除 `.jhs-javdb-missav-inline-tag` 防止污染原生标签筛选；
- `javdb-missav-saved.css`：封面左下角升级为高对比玫瑰胶囊（`rgb(204 15 53 / 88%)` + 白字 + 轻影），并为 `.jhs-javdb-missav-inline-tag` 提供亮/暗玫瑰配色；
- `filter-shell.css`：删除残留的 `data-jhs-fs-has-active='true'` 缩距规则与废弃 `.jhs-fs-active-*` 样式。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/plugins/site-tag-filter/stgf-ui.ts` | 始终渲染 `无标签` 芯片（含 0） |
| `src/components/car-status-sync/javdb-missav-saved.tsx` | 调整 MissAV 芯片顺序与文案；新增封面胶囊文字与内联标签组件 |
| `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-render.ts` | 并存渲染封面胶囊与原生标签栏内联标签，同步清理 |
| `src/platform/site/selectors.ts` | `listNativeTag` 排除 `.jhs-javdb-missav-inline-tag` |
| `src/styles/car-status-sync/javdb-missav-saved.css` | 玫瑰胶囊与内联标签亮/暗样式 |
| `src/styles/filter-shell/filter-shell.css` | 清理残留的 `margin-bottom: 2px` 与废弃摘要条样式 |
| `tests/site-tag-filter.test.ts`、`tests/javdb-missav-saved.test.ts` | 同步断言 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/README.md` | 版本递增至 `2.10.12` 并补索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun / Vitest 4.1.10 / Stylelint / TypeScript 6 / Vite 8
- **验证命令与实际输出**：
  - `bun run test tests/site-tag-filter.test.ts tests/javdb-missav-saved.test.ts tests/filter-shell.test.ts tests/filter-chip-interactions.test.ts`：4 文件 / 41 用例全部通过
  - `bun run lint` & `bun run lint:css` & `bun run check:docs` & `bun run check:version` & `bun run build`：全部通过，产物 `@version 2.10.12`
- **验证结论**：通过
- **已知限制**：双形态 MissAV 卡片徽标为临时对比态，待用户拍板后收敛保留其一。

## 5. 后续验证建议

- 在 JavDB 列表页对比卡片封面左下角玫瑰胶囊与原生 `.tags` 末尾的 `MissAV` 标签，决定最终保留方案。
