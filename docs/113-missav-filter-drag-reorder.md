# 113 - MissAV 三栏筛选同步支持拖拽调整行顺序

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.10.14
> **影响范围**：`src/platform/site/filter-bar-order.ts`、`src/plugins/missav-status-filter/missav-status-filter-plugin.ts`、`src/styles/missav-status-filter/missav-status-filter.css`
> **前置文档**：[`112-missav-filter-sync-parity.md`](112-missav-filter-sync-parity.md)

## 1. 背景

v2.10.13 将 JavDB 筛选组件优化同步到 MissAV 时，尚未为 MissAV 三栏（状态 / MissAV / 清单）接入垂直拖拽调整行顺序及抓手样式。

## 2. 方案

- `filter-bar-order.ts`：`stackWeight()` 对无 `data-jhs-filter-row` 且无 `data-jhs-filter-priority` 的附属控件（如 `.jhs-missav-group-inline-toggle`）返回 `Number.MAX_SAFE_INTEGER`，确保其始终留在栈末尾；
- `missav-status-filter-plugin.ts`：为三行分别标记 `data-jhs-filter-row="status" | "missav-saved" | "vlt"` 与 `draggable = true`，挂载后调用 `applyFilterStackOrder(stack)` 与 `bindFilterStackDragReorder(stack)`；
- `missav-status-filter.css`：补齐左侧 `⋮⋮` 抓手、`cursor: grab / grabbing`、生效行 Nord frost `#81a1c1` 点亮及拖拽落点指示线。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/platform/site/filter-bar-order.ts` | 无优先级附属节点默认排末尾，避免重排时挤到筛选栏前 |
| `src/plugins/missav-status-filter/missav-status-filter-plugin.ts` | 三栏写入行键与 `draggable`，接入 `applyFilterStackOrder` 与 `bindFilterStackDragReorder` |
| `src/styles/missav-status-filter/missav-status-filter.css` | 新增抓手 `⋮⋮`、悬停/生效态与 Nord frost 落点指示线 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/README.md` | 版本递增至 `2.10.14` 并补索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun / Vitest 4.1.10 / Stylelint / TypeScript 6 / Vite 8
- **验证命令与实际输出**：
  - `bun run test tests/missav-status-filter-ui.test.ts tests/missav-card-group.test.ts tests/filter-shell.test.ts`：3 文件 / 32 用例全部通过
  - `bun run lint` & `bun run lint:css` & `bun run check:docs` & `bun run check:version` & `bun run build`：全部通过，产物 `@version 2.10.14`
- **验证结论**：通过
- **已知限制**：无

## 5. 后续验证建议

- 在 MissAV 列表页拖动三栏行标签，确认排序即时生效、刷新持久化且同番号折叠开关保持在末尾。
