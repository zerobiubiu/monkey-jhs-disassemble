# 88 · 设置页图标清理与缓存卡片统一

> **文档类型**：变更记录（不可变）
> **状态**：已执行
> **版本**：v2.7.2
> **影响范围**：设置面板组件、诊断表格、缓存卡样式、端到端断言

## 1. 背景

v2.6.0 统一设置页外壳后，`SettingSection.icon` 已停止渲染，但按钮文案、缓存项标题、诊断徽章与摘要、操作同步状态仍使用 emoji；缓存卡为内联 `#eee` 边框 + 8px 圆角、网格固定两列，与「无 emoji 图标、卡片 1px/6px、窄容器单列」标准不一致。

## 2. 方案

- 设置页可见 emoji 全部移除，状态改用文字 + 颜色表达（成功/失败/已取消、收藏/拉黑）。
- `SettingSection` 删除 `icon` 兼容字段与全部传参；`SyncPanel` 同步删除 `icon` 属性。
- 缓存卡样式收归 `.cache-item`（1px `#e2e8f0`、6px 圆角、白底）；新增 `.cache-grid`（`repeat(auto-fill, minmax(220px, 1fr))`）与 `@container setting-content (≤560px)` 单列；标题改用 `.cache-item-title`。
- 诊断报告标题/摘要/徽章改为纯文字。

## 3. 实施（改动文件）

- `src/plugins/setting-plugin.tsx`：缓存项标题去 emoji。
- `src/components/setting-panels/*.tsx`、`src/components/setting/setting-dialog.tsx`：按钮与 `SettingSection` / `SyncPanel` 的 `icon` 传参清理。
- `src/components/setting/cache-item-html.tsx`：移除内联边框/圆角/内边距，改用类；标题类。
- `src/components/setting/op-sync-table.tsx`：状态与操作类型改文字。
- `src/platform/ui/diagnostics/diagnostics-table.tsx`：报告标题、摘要、状态徽章去 emoji。
- `src/styles/setting-plugin.css`：`.cache-grid` / `.cache-item` / `.cache-item-title` 与窄容器单列。
- `tests/e2e/run-userscript-smoke.ts`：新增 4 项断言。
- `tests/diagnostics-table.test.ts`：新增 2 例，锁住 skipped 徽章只输出「跳过」。
- `CHANGELOG.md`、`docs/README.md`。

## 4. 执行验证记录

### 环境

Windows、Bun；headless Chrome 独立 profile。

### 命令与结果

1. `bunx tsc -b` / `bun run lint` / `bun run lint:css` —— 通过。
2. `bun run test` —— `Test Files 102 passed`，`Tests 1114 passed`（新增 `diagnostics-table` 2 例）。
3. `bun run build` —— 产物 `@version 2.7.2`。
4. `bun run verify:userscript:e2e` —— PASS（8 页面 / 89 项），新增：
   - `缓存面板无 emoji 图标`
   - `缓存卡片统一边框/圆角`（1px / 6px）
   - `窄容器缓存网格单列` —— columns=451.297px
   - `备份/诊断/操作同步无 emoji 图标`
5. `check:structure` / `check:arch` / `check:alias` / `check:selectors` / `check:docs` / `check:version` —— 全部 OK。

### 结论

设置页可见区域不再出现 emoji 图标；缓存卡片与网格统一，窄容器自动单列；诊断与操作同步状态为文字 + 状态色。

### 已知限制

油猴菜单命令（设置页外）与诊断复制文本 `renderDiagnosticsText` 仍保留原 emoji 文案，不在本次页面视觉范围。

## 5. 后续验证建议

1. 新增面板或按钮文案时，沿用纯文字/内联 SVG，不引入 emoji。
2. 缓存项增加时确认 `.cache-grid` 在 560px 容器下仍为单列。