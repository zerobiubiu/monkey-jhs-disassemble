# 修复封面状态标签浮起过渡被遮挡与批量勾选框错位

> **文档类型**：🧾 变更记录
> **文档状态**：✅ 已执行
> **影响范围**：JavDB 列表/每周推荐卡片样式（`src/styles/list-page/lp-card.css`）
> **前置文档**：[`21-javdb-card-cover-status-and-inline-tags.md`](21-javdb-card-cover-status-and-inline-tags.md)
> **替代文档**：无
> **生效版本**：v2.13.14

## 1. 背景

v2.13.13 实机验证发现两处定位与层级回归：

1. **视频状态标签浮起隐藏动画被瞬间遮挡**：悬停封面触发放大时，封面 `img` 立即跳升至 `z-index: 60`，而 `.cover > .status-tag` 存在内联 `z-index: 10`（且 CSS 仅写 `z-index: 12` 无 `!important`），导致第 0ms 即被封面盖住，无法看到 `200ms` 缩小淡出过渡；
2. **批量勾选框 `.jhs-lp-batch-item` 位置错乱并被裁切**：`lp-batch.tsx` 经 `injectStatusTag()` 将勾选框注入在 `.tags.has-addons` 内；v2.13.13 为 `.tags.has-addons` 添加了 `position: relative`，使其成为勾选框的包含块，将原本锚定在 `a.box` 左上角的勾选框拉到番号右侧标签上并被 `overflow-y: hidden` 裁切。

## 2. 方案

1. **抬升状态标签层叠层级**：将 `.cover > .status-tag` 与 `.cover > .jhs-user-rating` 的 `z-index` 设为 `61 !important`（高于浮起封面 `60`、低于内缩热区 `62` 与勾选框 `65`），确保封面浮起时状态胶囊在封面上方完整呈现 `scale(0)` / `opacity: 0` 淡出动画。
2. **恢复勾选框包含块**：移除 `.tags.has-addons` 上的 `position: relative`（CSS Grid 子项在 `position: static` 下 `z-index: 6` 依然生效），使 `.jhs-lp-batch-item` 重新以 `a.box` 为包含块回到封面左上角 `top: 8px; left: 8px`。

## 3. 实施清单

- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 修正 `.cover > .status-tag` / `.jhs-user-rating` 的 `z-index: 61 !important`，移除 `.tags.has-addons` 的 `position: relative`
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.13.14` 与变更索引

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
- `check-doc-links`：OK（144 个文档链接有效；98 个编号文档已入索引；分类目录 README 齐备）
- `check-version-sync`：OK（`userscript 2.13.14 = package.json 2.13.14`）
- `check-arch`：OK（563 modules, 487 source files；存量违规 0 条）
- `check-structure`：OK（487 files, 99 dirs within limits）
- `tsc -b && vite build`：构建成功，`dist/monkey-jhs-disassemble.user.js`（2,105.24 kB，`@version 2.13.14`）

### 前端或调用方验证
- 纯 CSS 层叠与包含块修复，未改动任何 JS/DOM 结构。

### 验证结论
通过。

### 已知限制
- 需在真实 JavDB 列表页实测悬停封面动画与批量勾选框落位。

## 5. 后续验证建议

- 在 JavDB 列表页悬停已收藏/已观看卡片封面中心，确认状态胶囊在浮起封面上方完整缩小淡出、移出时丝滑恢复；
- 确认卡片批量勾选框回到封面左上角 `8px, 8px` 且未遮挡番号右侧标签。
