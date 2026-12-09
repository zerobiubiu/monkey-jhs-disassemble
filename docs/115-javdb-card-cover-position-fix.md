# 115 - 修复 JavDB 卡片封面图错位遮挡标题的问题

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.11.1
> **影响范围**：`src/styles/list-page/lp-card.css`
> **前置文档**：[`114-javdb-card-redesign-and-open-behavior.md`](114-javdb-card-redesign-and-open-behavior.md)

## 1. 背景

依据用户提供的未加载插件原始页面 `dev-sandbox/fixtures/original-actress.html` 与实机截图排查：JavDB 原站 `.cover` 依赖 `position: relative` 配合内部 `img { position: absolute }` 实现封面比例占位。v2.11.0 将 `.cover` 改为 `position: static !important` 导致封面图脱离 `.cover` 下移并遮挡标题。

## 2. 方案

- 恢复 `.cover` 的 `position: relative` 并设置 `overflow: visible !important`，封面图 100% 回归原位；
- `.jhs-javdb-missav-cover-badge` 与 `.jhs-user-rating` 改以 `.cover` 为包含块，使用 `top: -27px; bottom: auto;` 精准上移至 `a.box` 顶部 `32px` 状态栏内，与勾选框、状态标签处于同一水平线；
- 显式隐藏原站 `.cover > .tag-can-play` 等封面原生角标。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/styles/list-page/lp-card.css` | 恢复 `.cover` 相对定位，徽标改 `top: -27px` 落入顶部 32px 状态栏，显式隐藏 `.tag-can-play` |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/README.md` | 版本递增至 `2.11.1` 并补索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun / Stylelint / TypeScript 6 / Vite 8
- **验证命令与实际输出**：
  - `bun run lint:css` & `bun run check:docs` & `bun run check:version` & `bun run build`：全部通过，产物 `@version 2.11.1`
- **验证结论**：通过
- **已知限制**：需在实站页面刷新确认封面与顶部状态栏贴合效果。

## 5. 后续验证建议

- 在 JavDB 演员页与首页刷新确认封面零错位、顶部四徽标对齐且 `.tag-can-play` 已隐藏。
