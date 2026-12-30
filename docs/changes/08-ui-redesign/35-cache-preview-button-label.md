# 35 · 缓存管理操作文案：查看改为预览

> **生效版本**：v2.25.14  
> **范围**：设置 → 缓存管理行操作按钮文案  
> **前置**：[大缓存查看改为有界截断预览](34-cache-preview-truncation.md)

## 背景

缓存管理每行的操作按钮文案为「查看」，展开（尤其是大缓存截断预览）本质上是预览而非完整查看，用户要求将文案改为「预览」。

## 方案

- `src/components/setting/cache-item-html.tsx`：行操作按钮文案 `查看` → `预览`。
- `src/plugins/setting/cache-management.ts`：`collapsePreview()` 恢复按钮文案为 `预览`（展开态仍为 `收起`）。
- 保留 `.view-btn` 类名、`aria-controls`、`aria-expanded` 与点击逻辑不变。

## 改动文件

- `src/components/setting/cache-item-html.tsx`
- `src/plugins/setting/cache-management.ts`
- `tests/setting/cache-management.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/changes/README.md`、`docs/changes/08-ui-redesign/README.md`

## 执行验证记录

执行环境：Windows x64，bun / vitest 4.1.10 / vite 8.2.1。

验证命令：`bunx vitest run tests/setting/cache-management.test.ts`，通过。

验证命令：`bun run lint && bun run lint:css && bun run check:selectors && bun run check:version && bun run check:arch && bun run check:structure && bun run check:docs`，通过。

验证命令：`bun run build`，通过。

验证结论：通过。
