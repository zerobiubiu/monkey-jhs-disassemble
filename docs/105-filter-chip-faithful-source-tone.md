# 105 - 修复亮底黑字筛选标签配色被误改为黑色的问题

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.10.6
> **影响范围**：`src/platform/site/filter-chips.ts`、`src/styles/filter-shell/filter-shell.css`、`tests/filter-shell.test.ts`
> **前置文档**：[`104-list-mount-below-toolbar.md`](104-list-mount-below-toolbar.md)

## 1. 背景

实机对比发现，卡片上原本为黄底黑字（如 `等待更新1` / `含中字磁链`）或青底黑字（如 `等待更新3`）的标签，在筛选栏里显示成了黑框黑字。原因是 `applyChipTone()` 仅在 `fg` 为浅色时才将 `bg` 当作主色，其余情况误把 `fg`（黑色）写入 `--jhs-chip-solid` 且未设置 `--jhs-chip-border`。

## 2. 方案

- 修正 `applyChipTone(el, bg, fg)`：
  - 仅在 `bg` 为极浅洗底（亮度 > 0.86）且 `fg` 为深色时从 `fg` 提取主色相，其余实底标签一律以 `bg` 为主色相；
  - `--jhs-chip-border` 保留标签主色相（极亮色轻微压深保证可见）；
  - `--jhs-chip-fg` 保留主色相并在亮度偏高时同色相压深保证白底可读；
  - `--jhs-chip-solid` / `--jhs-chip-solid-fg` 固定写入原标签的 `bg` / `fg`。
- `filter-shell.css` 在选中态同时应用 `--jhs-chip-solid` 与 `--jhs-chip-solid-fg`，使黄底黑字、青底黑字、蓝底白字选中后 100% 还原卡片原配色。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/platform/site/filter-chips.ts` | 修正 `applyChipTone()` 色相提取并写入 `--jhs-chip-solid-fg` |
| `src/styles/filter-shell/filter-shell.css` | 选中态读取 `--jhs-chip-solid` 与 `--jhs-chip-solid-fg` |
| `tests/filter-shell.test.ts` | 新增 `applyChipTone` 对黄底黑字/青底黑字的单元测试 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/README.md` | 版本递增至 `2.10.6` 并补索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun / Vitest 4.1.10 / Stylelint / TypeScript 6 / Vite 8
- **验证命令与实际输出**：
  - `bun run test tests/filter-shell.test.ts tests/filter-chip-interactions.test.ts`：2 文件 / 16 用例全部通过
  - `bun run lint` & `bun run lint:css` & `bun run check:docs` & `bun run check:version` & `bun run build`：全部通过，产物 `@version 2.10.6`
- **验证结论**：通过
- **已知限制**：需在实站页面刷新确认各自定义清单标签配色还原度。

## 5. 后续验证建议

- 在 JavDB 列表页对照卡片上的清单标签与站内原生标签，检查未选态外框/文字色相及选中态底色/字色是否与卡片一致。
