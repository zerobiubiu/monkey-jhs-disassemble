# 106 - 筛选组件统一改为全圆角胶囊样式

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.10.7
> **影响范围**：`src/styles/filter-shell/filter-shell.css`
> **前置文档**：[`105-filter-chip-faithful-source-tone.md`](105-filter-chip-faithful-source-tone.md)

## 1. 背景

用户要求筛选组件的标签统一采用与卡片清单标签一致的全圆角胶囊形态，替代此前的 4px 方形圆角。

## 2. 方案

- 在 `filter-shell.css` 中将 `[data-jhs-fs-theme] [data-jhs-filter-chip]`、`.jhs-fs-btn` 与 `.jhs-fs-active-pill` 统一设为 `border-radius: var(--jhs-radius-full, 9999px)`，并将芯片与按钮水平内边距微调至 `11px` 以适配胶囊两端弧度。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/styles/filter-shell/filter-shell.css` | 筛选芯片、维度按钮与已选摘要项统一改为全圆角胶囊形态 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/README.md` | 版本递增至 `2.10.7` 并补索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun / Stylelint / TypeScript 6 / Vite 8
- **验证命令与实际输出**：
  - `bun run lint:css` & `bun run check:docs` & `bun run check:version` & `bun run build`：全部通过，产物 `@version 2.10.7`
- **验证结论**：通过
- **已知限制**：需在实站刷新确认双站胶囊观感。

## 5. 后续验证建议

- 在 JavDB 亮/暗与 MissAV 列表页刷新确认五栏/三栏芯片及收起态胶囊形态一致。
