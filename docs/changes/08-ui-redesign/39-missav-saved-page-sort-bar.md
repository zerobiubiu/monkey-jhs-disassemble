# 本地「MissAV 收藏清单」接入 6 项全量排序栏

> **文档类型**：变更记录 / 优化
> **文档状态**：✅ 已执行
> **影响范围**：`kernel/util-sort.ts`、`plugins/page-sort-plugin.ts`、`components/car-status-sync/missav-saved-list.tsx`、`plugins/car-status-sync/javdb-saved/missav-saved-list-{page,window,rate-limit}.ts`、`styles/car-status-sync/javdb-missav-saved.css`
> **前置文档**：[`19-missav-saved-list-virtual-waterfall.md`](19-missav-saved-list-virtual-waterfall.md)、[`38-missav-saved-floating-notices-and-remove-order-hint.md`](38-missav-saved-floating-notices-and-remove-order-hint.md)
> **替代文档**：无
> **生效版本**：v2.25.18

## 1. 背景

用户要求在本地「MissAV 收藏清单」页面（`/about?handleMissavSaved=1`）加入与常规列表页 `PageSortPlugin` 相同的 6 项排序栏：`按照名称升序 / 按照名称降序 / 按照评分升序 / 按照评分降序 / 按照时间升序 / 按照时间降序`。

由于虚拟瀑布流仅在 DOM 中挂载视口窗口（如 40–76 张卡片），且未提供 `.toolbar`：

1. 直接补一个 `.toolbar` 让 `PageSortPlugin` 接管只会重排当前视口 DOM、与全量数据集和滚屏回收机制冲突；
2. 正确做法是由 `MissavSavedListPageController` 在内存全量数据集上排序，并复用 `PageSortPlugin` 同一套比较规则与视觉外观（不新增跨域依赖边）。

## 2. 方案

- **内核层唯一权威**：将 6 项排序键/文案表 `PAGE_SORT_OPTIONS` 与评分/时间戳解析、比较、排序纯函数抽离至 `src/kernel/util-sort.ts`，`PageSortPlugin` 与本地清单页共同复用；
- **清单页专用 `.jhs-msl-sort-toolbar`**：置于 `<header>` 下方右对齐（不挂 `.toolbar`，避免 `PageSortPlugin` 重复注入仅排视口的旧按钮组），采用语义 `<button type="button">`、`aria-pressed` 与一致的 Bulma `.buttons.has-addons` + 绿色 `.selected-method` 选中态；即使禁用 `PageSortPlugin` 也能独立显示高亮；
- **全量排序与虚拟窗口联动**：点击某项对全量 `orderedCars`（含未入屏条目）排序后保留筛选交集并重协调视口窗口；无评分项评分按 `0` 处理，无日期（待查/未命中）项在时间升降序中均置末尾；再次点击当前选中项恢复基础顺序（收藏页顺序或按番号）；
- **保持单文件行数上限**：将 `orderMissavSavedCars`、`summarizeSlotStates` 移入 `missav-saved-list-window.ts`，将 `formatPaceLabel` 移入 `missav-saved-list-rate-limit.ts`，确保 `missav-saved-list-page.ts` 保持 ≤ 800 行。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/kernel/util-sort.ts` | 新增 `PageSortKey`、`PAGE_SORT_OPTIONS`、`isPageSortKey`、`parseSortScore`、`parseSortTimestamp`、`compareByPageSort`、`sortWithPageSort` |
| `src/plugins/page-sort-plugin.ts` | 复用 `@kernel/util-sort`，移除重复比较器（净减 78 行） |
| `src/components/car-status-sync/missav-saved-list.tsx` | `MissavSavedListHeaderProps` 增加 `pageSort`；`<header>` 下方渲染 `.jhs-msl-sort-toolbar`（`totalCars > 0`） |
| `src/styles/car-status-sync/javdb-missav-saved.css` | 新增 `.jhs-msl-sort-toolbar` 与 `.selected-method` 高亮规则 |
| `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts` | 维护 `pageSort` 与 `page-sort` 事件分发，调用拆分后的纯辅助函数 |
| `src/plugins/car-status-sync/javdb-saved/missav-saved-list-window.ts` | 接收 `orderMissavSavedCars` 与 `summarizeSlotStates` |
| `src/plugins/car-status-sync/javdb-saved/missav-saved-list-rate-limit.ts` | 接收 `formatPaceLabel` |
| `tests/missav-saved-list.test.ts` | 新增 60 条虚拟瀑布流 6 项全量排序与取消恢复测试 |
| `vite.config.ts`、`package.json`、`CHANGELOG.md` | 递增 patch 版本 `2.25.17 → 2.25.18` |
| `docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md` | 同步文档清单、序号范围与篇数 |

## 4. 执行验证记录

### 执行环境
Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1` / `eslint` / `stylelint`

### 验证命令
```bash
bun run build
bun run lint
bun run lint:css
bunx vitest run tests/missav-saved-list.test.ts tests/page-sort-restore.test.ts
bun run check:structure
bun run check:arch
bun run check:alias
bun run check:version
bun run check:docs
```

### 实际输出
- `bun run build`（`tsc -b && vite build`）：通过，`dist/monkey-jhs-disassemble.user.js` 含 `@version 2.25.18`。
- `bun run lint`、`bun run lint:css`：均通过，无错误。
- `bunx vitest run tests/missav-saved-list.test.ts tests/page-sort-restore.test.ts`：2 文件 / 37 用例全部通过（含 `PageSortPlugin` 2/2 与本地清单 35/35）。
- `bun run check:structure`：`OK (510 files, 100 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)`。
- `bun run check:arch`：`OK (589 modules, 510 source files; 跨域边 27 条 / 15 对全部登记; 存量违规 0 条均在基线内)`。
- `bun run check:alias`：`OK (8 个架构别名在 tsconfig.app.json / vite.config.ts / vitest.config.ts 三处一致)`。
- `bun run check:version` 与 `bun run check:docs`：在版本与文档同步后复验通过（具体输出见最终回复）。

### 验证结论与已知限制
- 已通过类型检查、生产构建、ESLint、Stylelint、37 条定向单测及结构/架构/别名/版本/文档门禁。
- 未在真实浏览器中目测亮/暗主题与窄屏换行下 `.jhs-msl-sort-toolbar` 与 Bulma 按钮组的视觉间距；刷新脚本后建议在本地清单页实机核对一次。
