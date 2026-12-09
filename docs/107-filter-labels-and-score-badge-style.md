# 107 - 优化筛选行文案与评星芯片样式

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.10.8
> **影响范围**：`src/plugins/video-lists-tag/ui/vlt-filter-bar.ts`、`src/plugins/status-tag-filter/stf-ui.ts`、`src/plugins/status-tag-filter/stf-score.ts`、`src/plugins/missav-status-filter/mstf-collect.ts`、`src/plugins/missav-status-filter/mstf-render.ts`、`src/styles/filter-shell/filter-shell.css`、`tests/stf-score.test.ts`、`tests/missav-status-filter-ui.test.ts`、`tests/weekly-recommend-status-filters.test.ts`
> **前置文档**：[`106-filter-chip-pill-shape.md`](106-filter-chip-pill-shape.md)

## 1. 背景

用户希望筛选栏细节更准确直观：清单筛选栏前缀明确标为「清单:」，状态栏「无状态标签」精简为「无状态」，评星筛选在文案与配色上对齐封面右下角的评分徽标（`★ N` 橙金渐变胶囊）。

## 2. 方案

- `vlt-filter-bar.ts`：行标签从 `筛选:` 改为 `清单:`；
- `stf-ui.ts` / `mstf-render.ts`：`无状态标签` 改为 `无状态`；
- `stf-score.ts` / `mstf-collect.ts`：`formatScoreLabel(score)` 改为 `★ ${score}`；
- `filter-shell.css`：为 `.score-chip` 添加封面右下角同源橙金配色（未选态中性底 + `#f57c00` 外框与橙金字，选中态 `linear-gradient(145deg, #ffc107, #f57c00)` + 白字 + 轻字影）。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/plugins/video-lists-tag/ui/vlt-filter-bar.ts` | 行标签 `筛选:` → `清单:` |
| `src/plugins/status-tag-filter/stf-ui.ts`、`src/plugins/missav-status-filter/mstf-render.ts` | `无状态标签` → `无状态`；星级色调改 `#f57c00` |
| `src/plugins/status-tag-filter/stf-score.ts`、`src/plugins/missav-status-filter/mstf-collect.ts` | `formatScoreLabel` 返回 `★ ${score}` |
| `src/styles/filter-shell/filter-shell.css` | 新增 `.score-chip` 橙金渐变选中态与亮/暗外框字色 |
| `tests/stf-score.test.ts`、`tests/missav-status-filter-ui.test.ts`、`tests/weekly-recommend-status-filters.test.ts` | 同步 `★ N` 文案断言 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/README.md` | 版本递增至 `2.10.8` 并补索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun / Vitest 4.1.10 / Stylelint / TypeScript 6 / Vite 8
- **验证命令与实际输出**：
  - `bun run test tests/stf-score.test.ts tests/missav-status-filter-ui.test.ts tests/weekly-recommend-status-filters.test.ts tests/filter-shell.test.ts tests/filter-chip-interactions.test.ts`：5 文件 / 47 用例全部通过
  - `bun run lint` & `bun run lint:css` & `bun run check:docs` & `bun run check:version` & `bun run build`：全部通过，产物 `@version 2.10.8`
- **验证结论**：通过
- **已知限制**：需在实站刷新确认评星胶囊与封面右下角评分徽标的视觉一致性。

## 5. 后续验证建议

- 在 JavDB 与 MissAV 列表页检查清单行标题、无状态文案以及评星筛选的未选/选中态。
