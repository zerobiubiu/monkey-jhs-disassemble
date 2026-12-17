# 修复状态筛选栏漏检状态项与已读卡片胶囊重叠

- **状态**：已执行
- **生效版本**：v2.12.1
- **影响范围**：状态筛选栏采集选择器（`stf-collect.ts`）、JavDB 已读卡片评分与状态胶囊排布（`lp-card.css`）
- **前置文档**：[`05-javdb-card-plan-b-clean-cover-redesign.md`](05-javdb-card-plan-b-clean-cover-redesign.md)

## 1. 背景

v2.12.0 将 `.status-tag` 挂入 `.cover` 共用封面锚点后，实机反馈暴露两处回归：

1. 状态筛选栏中看不到「已收藏 / 已观看」筛选项——根因为 `stf-collect.ts` 的 `STATUS_TAG_SELECTOR` 写死为 `.tags.has-addons .tag.is-success.status-tag`，无法命中位于 `.cover` 内的 `.status-tag`；
2. 已读卡片中 `.jhs-user-rating`（`★ 0`）与 `.status-tag`（`🔍 已观看`）发生重叠且高度略不齐（`right: 80px` 小于 `.status-tag` 实际右缘占用宽度）。

## 2. 方案

1. **放宽状态采集选择器**：`src/plugins/status-tag-filter/stf-collect.ts` 将 `STATUS_TAG_SELECTOR` 改为 `.tag.is-success.status-tag`，同时兼容位于 `.cover` 与 `.tags.has-addons` 的状态标签。
2. **修复已读双胶囊对齐与间距**：`src/styles/list-page/lp-card.css` 将 `.status-tag` 与 `.jhs-user-rating` 统一为 `box-sizing: border-box; height: 22px; line-height: 1`，同卡存在 `.status-tag` 时 `.jhs-user-rating` 改为 `right: 98px`（稳定留出 ~8px 呼吸间隙），番号预留宽度同步增至 `padding-right: 148px`，并统一微投影质感。

## 3. 实施清单

- [`src/plugins/status-tag-filter/stf-collect.ts`](../../../src/plugins/status-tag-filter/stf-collect.ts) — `STATUS_TAG_SELECTOR` 改为 `.tag.is-success.status-tag`
- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 统一 `.status-tag` 与 `.jhs-user-rating` 为 22px 同高、拉开 `right: 98px` 杜绝重叠、加宽番号 `padding-right: 148px`
- [`tests/filter-live-sync.test.ts`](../../../tests/filter-live-sync.test.ts) — 补充 `.status-tag` 位于 `.cover` 内时的状态筛选回归用例
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.12.1` 与变更索引

## 4. 执行验证记录

- **执行环境**：Windows 11 / Bun / Vitest 4.1.10 / Vite 8
- **验证命令**：
  - `bun run test tests/filter-live-sync.test.ts tests/filter-chip-interactions.test.ts tests/javdb-missav-saved.test.ts tests/weekly-recommend-card-processing.test.ts tests/site-tag-filter.test.ts`
  - `bun run lint && bun run lint:css`
  - `bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build`
- **实际输出**：5 个测试文件 57 用例全绿；ESLint、Stylelint、文档/版本/架构/结构门禁全绿；`tsc -b && vite build` 成功，构建产物 `@version 2.12.1`。
- **验证结论**：通过。
- **已知限制**：无。

## 5. 后续验证建议

- 刷新 JavDB 列表页，核对状态筛选栏「已收藏 / 已观看 / ★N」全部正常出现且点击筛选生效，同时确认已读卡片 `★ N` 与 `🔍 已观看` 同高对齐、无重叠。
