# 110 - 移除已生效摘要条、统一五栏数量样式并修复位移与水平对齐

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.10.11
> **影响范围**：`src/platform/site/filter-shell.ts`、`src/styles/filter-shell/filter-shell.css`、`src/components/car-status-sync/javdb-missav-saved.tsx`、`src/plugins/other-site/osp-filter-bar.ts`、`tests/filter-shell.test.ts`、`tests/javdb-missav-saved.test.ts`
> **前置文档**：[`109-filter-chip-flat-active.md`](109-filter-chip-flat-active.md)

## 1. 背景

实机精查发现四项细节问题：
1. 底部「已生效」摘要条多余，需移除；
2. MissAV 收藏行（带括号）与预加载行（含 `.pf-dot`）未接入统一的数量细竖线样式；
3. `MissAV:` 标签在激活变粗时撑宽首列 `max-content`，导致整个筛选区芯片整体右移抖动；
4. 单个芯片内文字（12px / 1.4）与右侧数字（11px / 1）在视觉上不在同一水平线。

## 2. 方案

- `filter-shell.ts`：移除 `activeStrip` DOM 与 `renderActiveStrip()`；
- `javdb-missav-saved.tsx` & `osp-filter-bar.ts`：统一改用 `<span class="jhs-chip-label">` + 空格 + `<span class="jhs-chip-count">`，去掉 MissAV 数量括号；
- `filter-shell.css`：
  - 栈容器首列改为 `grid-template-columns: minmax(76px, max-content) minmax(0, 1fr)`，预留充足间隙防止任一行激活加粗引起右侧位移；
  - 芯片、`.jhs-chip-label` 与 `.jhs-chip-count` 统一 `12px` / `line-height: 1` 与 `align-items: center`，分隔竖线改为独立居中 `1px × 10px` 伪元素。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/platform/site/filter-shell.ts` | 移除 `activeStrip` 摘要条 |
| `src/components/car-status-sync/javdb-missav-saved.tsx` | 改用 `.jhs-chip-label` + `.jhs-chip-count` 并去括号 |
| `src/plugins/other-site/osp-filter-bar.ts` | 改用 `.jhs-chip-label` + `.jhs-chip-count` 并写 `dataset.count` |
| `src/styles/filter-shell/filter-shell.css` | 固定首列最小宽防右移；对齐芯片文字与数字水平中线 |
| `tests/filter-shell.test.ts`、`tests/javdb-missav-saved.test.ts` | 同步移除摘要条与去括号断言 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/README.md` | 版本递增至 `2.10.11` 并补索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun / Vitest 4.1.10 / Stylelint / TypeScript 6 / Vite 8
- **验证命令与实际输出**：
  - `bun run test tests/filter-shell.test.ts tests/javdb-missav-saved.test.ts tests/filter-chip-interactions.test.ts tests/missav-status-filter-ui.test.ts`：4 文件 / 43 用例全部通过
  - `bun run lint` & `bun run lint:css` & `bun run check:docs` & `bun run check:version` & `bun run build`：全部通过，产物 `@version 2.10.11`
- **验证结论**：通过
- **已知限制**：无

## 5. 后续验证建议

- 在实站页面切换激活 `MissAV:` 行确认零右移，并检查全部五栏芯片文字与数字的水平对齐效果。
