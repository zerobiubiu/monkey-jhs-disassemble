# 108 - 筛选芯片数量清晰分隔显示与全维度交叉实时重算计数

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.10.9
> **影响范围**：`src/styles/filter-shell/filter-shell.css`、`src/platform/site/filter-scope.ts`、`src/platform/site/filter-chips.ts`、`src/platform/site/filter-shell.ts`、`src/plugins/status-tag-filter/stf-collect.ts`、`src/plugins/status-tag-filter/stf-score.ts`、`src/plugins/status-tag-filter/stf-ui.ts`、`src/plugins/video-lists-tag/ui/vlt-filter-apply.ts`、`src/plugins/video-lists-tag/ui/vlt-filter-bar.ts`、`src/plugins/site-tag-filter/stgf-collect.ts`、`src/plugins/missav-status-filter/mstf-collect.ts`、`src/plugins/missav-status-filter/mstf-render.ts`
> **前置文档**：[`107-filter-labels-and-score-badge-style.md`](107-filter-labels-and-score-badge-style.md)

## 1. 背景

用户反馈两项体验痛点：
1. 芯片名称与数量仅以空格相连，末尾带数字的标签（如 `等待更新1 2`、`★ 1 1`）难以一眼辨认数量；
2. 此前只有预加载与 MissAV 收藏栏会受其他筛选影响，状态、清单、站内标签及 MissAV 三栏的数量彼此独立、不会随其他栏的筛选状态动态重算。

## 2. 方案

- **数量清晰分隔**：`.jhs-chip-count` 增加左细竖线（`border-left` + `padding-left: 6px`）与 `11px` / `600` 等宽数字，亮/暗/Nord/选中/排除态均具备清晰边界；当前交叉筛选下归零的未选芯片以 `opacity: 0.48` 优雅淡化并保留原位不跳动。
- **多维交叉实时重算（Faceted Counts）**：
  - `filter-scope.ts` 新增 `isHiddenByOtherFilters(item, ownHiddenAttr)`：跳过除本栏隐藏属性外其他所有筛选栏与基础屏蔽隐藏的卡片；
  - `filter-chips.ts` 新增 `refreshOtherFilterBars(container, sourceBar)` 与 `syncFilterChipCount(chip, count)`；
  - `filter-shell.ts` 监听 `FILTER_CHANGE_EVENT`，任意一栏变更后自动刷新同栈内其他所有栏的计数；
  - JavDB 状态/星级、清单、站内标签与 MissAV 三栏统一保留全量标签名（不销毁删除芯片防止整行跳动）并按交叉可见卡片实时原地更新计数。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/styles/filter-shell/filter-shell.css` | `.jhs-chip-count` 细竖线分隔与零计数芯片淡化态 |
| `src/platform/site/filter-scope.ts` | 新增 `isHiddenByOtherFilters` 交叉计数判定 |
| `src/platform/site/filter-chips.ts` | 新增 `refreshOtherFilterBars` 与 `syncFilterChipCount` |
| `src/platform/site/filter-shell.ts` | 监听 `FILTER_CHANGE_EVENT` 触发同栈其他栏交叉刷新 |
| `stf-collect.ts`、`stf-score.ts`、`stf-ui.ts`、`vlt-filter-apply.ts`、`vlt-filter-bar.ts`、`stgf-collect.ts` | JavDB 各栏接入交叉计数与原地更新 |
| `mstf-collect.ts`、`mstf-render.ts` | MissAV 三栏接入交叉计数与原地更新 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/README.md` | 版本递增至 `2.10.9` 并补索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun / Vitest 4.1.10 / Stylelint / TypeScript 6 / Vite 8
- **验证命令与实际输出**：
  - `bun run test tests/filter-shell.test.ts tests/filter-chip-interactions.test.ts tests/missav-status-filter-ui.test.ts tests/site-tag-filter.test.ts tests/javdb-missav-saved.test.ts tests/weekly-recommend-filter-integration.test.ts tests/weekly-recommend-status-filters.test.ts tests/stf-score.test.ts`：8 文件 / 81 用例全部通过
  - `bun run lint` & `bun run lint:css` & `bun run check:docs` & `bun run check:version` & `bun run build`：全部通过，产物 `@version 2.10.9`
- **验证结论**：通过
- **已知限制**：需在实站页面验证多栏连续切换时的数字刷新体验。

## 5. 后续验证建议

- 在 JavDB 列表页先选中某一清单或状态，观察其余四栏的数量是否实时同步重算并在归零时优雅淡化。
