# 101 - 筛选壳层工具条精简：移除排除模式与搜索框、弱化展开态横条

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.10.2
> **影响范围**：`src/platform/site/filter-chips.ts`、`src/platform/site/filter-shell-state.ts`、`src/platform/site/filter-shell.ts`、`src/styles/filter-shell/filter-shell.css`、`tests/filter-shell.test.ts`
> **前置文档**：[`100-filter-shell-palette-and-default-expand.md`](100-filter-shell-palette-and-default-expand.md)

## 1. 背景

用户希望展开态下筛选区尽量克制、不抢画面：排除模式按钮与芯片搜索框多余，展开态顶部的横条和「收起面板」按钮过于显眼。

## 2. 方案

- 移除工具条「点击排除」模式按钮及 `filter-chips.ts` 中对应的排除模式分支（右键排除与双击单选不变）；
- 移除展开态与 Popover 内的芯片搜索框及 `filter-shell-state.ts` 搜索过滤逻辑；
- 展开态 `.jhs-fs-toolbar[data-jhs-fs-expanded='true']` 压缩为极窄 `padding: 2px 14px 0` 且去掉底边，无缝融入下方底板；「收起 ▴」与「重置」改为 `11px` / `min-height: 20px` / `opacity: 0.72` 无框 ghost 轻文字样式，计数弱化为 `11px`。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/platform/site/filter-chips.ts` | 移除 `FILTER_EXCLUDE_MODE_ATTR` 与排除模式分支 |
| `src/platform/site/filter-shell-state.ts` | 移除搜索过滤属性与 `applyChipSearchFilter` |
| `src/platform/site/filter-shell.ts` | 移除排除模式按钮、展开态与 Popover 搜索框；展开态「收起 ▴」改用 ghost 样式 |
| `src/styles/filter-shell/filter-shell.css` | 压缩展开态横条与收起/重置按钮尺寸并弱化透明度，清理搜索框样式 |
| `tests/filter-shell.test.ts` | 同步验证无搜索框/排除模式按钮及右键包含/排除、摘要条与卸载 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/README.md` | 版本递增至 `2.10.2` 并补索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun / Vitest 4.1.10 / TypeScript 6 / Vite 8
- **验证命令与实际输出**：
  - `bun run test tests/filter-shell.test.ts tests/filter-chip-interactions.test.ts tests/missav-status-filter-ui.test.ts`：3 文件 / 24 用例全部通过
  - `bun run lint` & `bun run lint:css`：0 errors / 0 warnings
  - `bun run check:docs` & `bun run check:version` & `bun run build`：全部通过，产物 `@version 2.10.2`
- **验证结论**：通过
- **已知限制**：需在页面刷新验证最终紧凑观感。

## 5. 后续验证建议

- 在 JavDB 亮/暗与 MissAV 列表页检查展开态顶部轻横条高度及收起态 Popover 切换手感。
