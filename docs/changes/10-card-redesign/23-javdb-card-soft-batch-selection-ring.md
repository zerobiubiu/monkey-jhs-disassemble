# 柔和化卡片批量选中外框，消除相邻卡片视觉干扰

> **文档类型**：🧾 变更记录
> **文档状态**：✅ 已执行
> **影响范围**：JavDB 列表/每周推荐卡片批量选中态样式（`src/styles/list-page/lp-card.css`）
> **前置文档**：[`12-javdb-batch-selection-rightclick-toolbar-and-missav-badge-ux.md`](12-javdb-batch-selection-rightclick-toolbar-and-missav-badge-ux.md)
> **替代文档**：无
> **生效版本**：v2.13.15

## 1. 背景

卡片批量选中态原采用 `1px` 边框叠加 `2px` 实蓝外环 + `5px` 外扩光晕 + `24px` 蓝色大阴影，相邻两张卡片同时选中时外框过粗且溢入卡片间隙，造成视觉黏连并干扰邻卡。

## 2. 方案

收窄外扩尺寸并降低饱和度与阴影扩散，依靠「柔和细蓝边 + 轻蓝底微染 + 左上角实心勾选框」维持清晰辨识：

- **亮色模式**：`border-color: #3b82f6`、`background-color: #f4f8ff`，外阴影收敛为 `0 0 0 1px rgb(59 130 246 / 55%), 0 3px 10px rgb(37 99 235 / 10%)`；
- **暗色模式**：`border-color: rgb(96 165 250 / 78%)`、`background-color: #192233`，外阴影收敛为 `0 0 0 1px rgb(96 165 250 / 35%), 0 4px 12px rgb(0 0 0 / 36%)`。

## 3. 实施清单

- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 收窄并柔和化批量选中态亮/暗色外框与阴影
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.13.15` 与变更索引

## 4. 执行验证记录

### 执行环境
Windows 11 / Bun / Vite 8 / ESLint / Stylelint

### 验证命令
```bash
bun run lint && bun run lint:css && bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build
```

### 实际输出
- `eslint src/`：0 errors / 0 warnings
- `stylelint "src/styles/**/*.css"`：0 errors / 0 warnings
- `check-doc-catalog`：OK（47 plugins [5 flagged], 97 core files）
- `check-doc-links`：OK（145 个文档链接有效；98 个编号文档已入索引；分类目录 README 齐备）
- `check-version-sync`：OK（`userscript 2.13.15 = package.json 2.13.15`）
- `check-arch`：OK（563 modules, 487 source files；存量违规 0 条）
- `check-structure`：OK（487 files, 99 dirs within limits）
- `tsc -b && vite build`：构建成功，`dist/monkey-jhs-disassemble.user.js`（2,105.21 kB，`@version 2.13.15`）

### 前端或调用方验证
- 纯 CSS 视觉收敛，未改动任何 JS/DOM 结构。

### 验证结论
通过。

### 已知限制
- 需在真实 JavDB 列表页连续多选相邻卡片确认明暗主题下的边界留白。

## 5. 后续验证建议

- 在 JavDB 列表页连续选中多张相邻卡片，分别在亮色与暗色模式下检查卡片间距清爽度与选中辨识度。
