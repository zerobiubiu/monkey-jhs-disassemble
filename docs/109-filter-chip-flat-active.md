# 109 - 筛选标签选中态彻底扁平化

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.10.10
> **影响范围**：`src/styles/filter-shell/filter-shell.css`
> **前置文档**：[`108-filter-count-display-and-cross-counting.md`](108-filter-count-display-and-cross-counting.md)

## 1. 背景

用户指出筛选标签选中后呈现内阴影、渐变与字影等立体效果，要求保持纯粹扁平化设计。

## 2. 方案

- 在 `filter-shell.css` 中统一清除全部选中/排除态芯片的 `box-shadow`、`text-shadow` 与 `transform`；
- 评星芯片选中态由 `linear-gradient(145deg, #ffc107, #f57c00)` + `text-shadow` 改为纯平 `#f57c00` 实底 + `#fff` 白字。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/styles/filter-shell/filter-shell.css` | 统一选中/排除态扁平化规则并去评星渐变与字影 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/README.md` | 版本递增至 `2.10.10` 并补索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun / Stylelint / TypeScript 6 / Vite 8
- **验证命令与实际输出**：
  - `bun run lint:css` & `bun run check:docs` & `bun run check:version` & `bun run build`：全部通过，产物 `@version 2.10.10`
- **验证结论**：通过
- **已知限制**：无

## 5. 后续验证建议

- 在页面点选各栏筛选芯片，确认选中态纯平无立体阴影。
