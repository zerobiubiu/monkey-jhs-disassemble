# 103 - 未选中筛选标签统一中性背景色

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.10.4
> **影响范围**：`src/styles/filter-shell/filter-shell.css`
> **前置文档**：[`102-filter-shell-transparent-and-chevron.md`](102-filter-shell-transparent-and-chevron.md)

## 1. 背景

v2.10.3 将未选中芯片设为完全透明后，芯片直接透出页面底色，边界感偏弱。需要为全部未选中标签提供统一的中性底色（不采用各异的彩色浅底），同时保持外层筛选区透明融入网站底色。

## 2. 方案

- 在 `filter-shell.css` 为三套宿主主题定义统一中性芯片底色令牌 `--jhs-fs-chip-bg` / `--jhs-fs-chip-hover`：
  - JavDB 亮色：`#fff` / `#fafafa`（对齐原站 Bulma 按钮底色）
  - JavDB 暗色：`#242424` / `#2c2f36`
  - MissAV Nord：`#2e3440` / `#3b4252`
- 全部未选中芯片与收起态维度按钮统一使用 `var(--jhs-fs-chip-bg)`，保留各自的来源外框色、文字色与字符图标；选中态仍为实心色底 + 白字。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/styles/filter-shell/filter-shell.css` | 新增 `--jhs-fs-chip-bg` / `--jhs-fs-chip-hover` 并应用于未选芯片与收起态维度按钮 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/README.md` | 版本递增至 `2.10.4` 并补索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun / Stylelint / TypeScript 6 / Vite 8
- **验证命令与实际输出**：
  - `bun run lint:css`：0 errors / 0 warnings
  - `bun run check:docs` & `bun run check:version` & `bun run build`：全部通过，产物 `@version 2.10.4`
- **验证结论**：通过
- **已知限制**：需在实站刷新确认实际观感。

## 5. 后续验证建议

- 在 JavDB 亮/暗与 MissAV 列表页刷新验证未选中芯片的统一底色与选中态的强对比效果。
