# 双站视频流筛选组件重新设计（方案 A 统一壳层）

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.10.0
> **影响范围**：`src/platform/site/filter-chips.ts`、`src/platform/site/filter-shell-state.ts`、`src/platform/site/filter-shell.ts`、`src/platform/site/list-mount.ts`、`src/platform/site/filter-scope.ts`、`src/plugins/list-page/weekly-recommend-filters.ts`、`src/plugins/missav-status-filter/missav-status-filter-plugin.ts`、`src/styles/filter-shell/filter-shell.css`、`src/bootstrap/css.ts`、`tests/filter-shell.test.ts`
> **前置文档**：[`08-filter-chip-source-colors.md`](../08-ui-redesign/08-filter-chip-source-colors.md)

## 1. 背景

双站筛选组件此前存在四类痛点：
1. 五栏全展开占据 180–260px 首屏高度，挤压影片流；
2. 缺少当前已选条件汇总、实时命中计数与一键重置入口，右键排除和空白区双击清空过于隐蔽；
3. 未选芯片彩色块铺满屏幕，视觉噪音削弱了已激活条件的对比度，且芯片文本与计数数字粘连；
4. 清单或标签维度芯片较多时难以快速定位。

经三套交互式原型（方案 A / B / C）对比确认，最终选定 **方案 A（双层工具条 + 维度 Popover + 按需展开全览面板）**，并在 JavDB（亮/暗 + 每周推荐浮层）与 MissAV（Nord 暗色）双站同构落地。

## 2. 方案

- **非侵入式壳层（`filter-shell.ts` / `filter-shell-state.ts`）**：顶部工具条 `.jhs-fs-toolbar` 与底部已选摘要条 `.jhs-fs-active-strip` 作为栈容器的紧邻前后兄弟挂载，绝不污染 `stack.children`，完整保留 `placeFilterBar`、`applyFilterStackOrder`、`clearFilterContainer`、`FilterScope` 隔离及 MissAV 同番号内联开关。
- **默认收起 + 维度 Popover**：默认收起为单行紧凑工具条（~40px），展示各非空维度胶囊（带包含蓝角标 / 排除红角标）、点击排除模式钮、实时命中计数 `显示 X / Y`、一键重置与「展开全部」按钮（主列表偏好持久化至 `jhs_filter_shell_expanded_v1`，推荐浮层独立默认收起）。点击维度胶囊直接托起对应原筛选栏作为 Popover 浮层（芯片 >6 个时自动附带搜索框与单栏清空，Escape 或点击外部关闭）。
- **展开态与芯片降噪**：展开态保留 `subgrid` 两列对齐与 `⋮⋮` 拖放排序，并启用全局芯片搜索框；芯片通过 `filter-chips.ts` 温和拆分为 `.jhs-chip-label` + 空格 + `.jhs-chip-count` 并附加空文本 `.jhs-chip-ban`（CSS `::before` 渲染 `−`，保持 `chip.textContent` 精确不变），未选态统一中性底 + 6px 来源色圆点。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/platform/site/filter-chips.ts` | 芯片计数拆分与 `.jhs-chip-ban` 显式排除钮；支持排除模式；导出 `getFilterBarMeta` / `clearFilterBar` / `resetFilterChip` |
| `src/platform/site/filter-shell-state.ts` | 新增：展开偏好持久化、维度快照提取、芯片关键词过滤纯逻辑 |
| `src/platform/site/filter-shell.ts` | 新增：方案 A 统一壳层控制器 `attachFilterShell` / `detachFilterShell` |
| `src/platform/site/list-mount.ts` | 主列表 `.jhs-filter-stack` 接入方案 A 壳层与主列表卡片计数 |
| `src/platform/site/filter-scope.ts` | 每周推荐浮层局部作用域接入方案 A 壳层（`persistExpanded: false, scoped: true`） |
| `src/plugins/list-page/weekly-recommend-filters.ts` | 浮层销毁时调用 `detachFilterShell` 清理壳层 |
| `src/plugins/missav-status-filter/missav-status-filter-plugin.ts` | MissAV 三栏筛选栈接入方案 A 壳层（`theme: 'missav'`）及销毁清理 |
| `src/styles/filter-shell/filter-shell.css` | 新增：JavDB 亮/暗与 MissAV Nord 双站同构壳层样式、Popover、摘要条与灰度优先芯片样式 |
| `src/bootstrap/css.ts` | 启动全局样式序列注入 `filter-shell.css` |
| `tests/filter-shell.test.ts` | 新增：覆盖 Popover 开关/Escape、显式排除钮与排除模式、摘要条单项移除/重置、展开持久化与搜索、销毁清理 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`AGENTS.md`、`docs/plugin-catalog.md`、`docs/README.md` | 版本递增至 `2.10.0` 并同步架构与文档索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun / Vitest 4.1.10 / TypeScript 6 / Vite 8
- **验证命令与实际输出**：
  - `bun run test tests/filter-shell.test.ts tests/filter-chip-interactions.test.ts tests/missav-status-filter-ui.test.ts tests/site-tag-filter.test.ts tests/javdb-missav-saved.test.ts tests/weekly-recommend-filter-integration.test.ts tests/weekly-recommend-filter-boundary.test.ts`：7 个测试文件 / 64 个用例全部通过
  - `bun run lint` & `bun run lint:css`：0 errors / 0 warnings
  - `bun run check:structure` / `bun run check:arch` / `bun run check:selectors` / `bun run check:alias` / `bun run check:docs` / `bun run check:version`：全部通过
  - `bun run build`：`tsc -b && vite build` 通过，产物 `@version 2.10.0`
- **验证结论**：通过
- **已知限制**：本次仅跑单元测试与全量静态/构建门禁，未启动真实浏览器做真站视觉走查。

## 5. 后续验证建议

- 在 `bun run dev:sandbox` 或真实 JavDB（亮/暗主题、含每周推荐浮层）与 MissAV 列表页中，验证收起态 Popover 定位、展开态拖拽排序以及窄屏移动端触控体验。
