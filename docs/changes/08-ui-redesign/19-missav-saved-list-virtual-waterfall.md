# 19 · 「MissAV 收藏清单」无分页虚拟懒加载瀑布流与跨标签限流加固

> **状态**：已执行
> **生效版本**：v2.24.0
> **影响范围**：`src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`、`src/components/car-status-sync/missav-saved-list.tsx`、`src/styles/car-status-sync/javdb-missav-saved.css`

## 背景

用户确认保留慢速随机自动补查，同时要求取消分页、改为懒加载瀑布流（先加载框架和基础信息，未浏览到的条目不渲染 DOM 以提升速度）。另外评审指出 `runSerial` 在等待冷却/配额/随机间隔结束后未复查 `localStorage` 中可能被其他标签页更新的冷却与配额，且会无条件清零 `MSL_COOLDOWN_UNTIL_KEY`。

## 方案

1. **无分页虚拟懒加载瀑布流**：
   - 取消 `page` 参数与分页条，全量番号与状态驻留内存（`orderedCars` / `slotStates`）；
   - 按 `scrollY` + `innerHeight` + `cols` + `rowHeight`（默认 `4` 列 / `360px` 行高，挂载后依真实元素位置动态校准）计算 `[windowStart, windowEnd)`（上下 overscan 各 `2` 行），用列表容器 `paddingTop` / `paddingBottom` 撑开真实滚动高度；
   - 增量协调视口 DOM：复用已挂载节点（保留图片与徽标不闪烁），未入屏节点不创建或立即回收；**首次挂载也执行 `measureListLayout`**，若列数或行高变化则立即按校准后的区间同步重做 `reconcileWindowDom` 并更新 `windowStart`/`windowEnd` 与状态条；屏外条目查询完成仅更新内存状态；
   - 工具栏显示 `视口渲染 X/N`，底部状态条显示当前渲染区间，CSS 对挂载卡片启用 `content-visibility: auto`。
2. **恢复慢速随机自动补查（视口优先）**：
   - `start()` 与 `updateIndex()` 恢复自动调用 `startQueue`，优先补查视口内未缓存条目，再继续补查其余条目；
   - 继续严格执行 `8–15s` 均匀随机间隔、滚动配额 `6 次/分` 与 `40 次/时`、429 单次长退避与连续 2 次停机冷却 10 分钟；
   - 将「刷新本页」收窄为「刷新可见」（仅清理当前视口窗口缓存）。
3. **跨标签页并发限流加固**：
   - 抽离 `awaitCrossTabGates()` 放在循环顶部：等待冷却/分钟配额/随机间隔结束后均重新入队复查 `MSL_COOLDOWN_UNTIL_KEY`、`computeQuotaState` 与 `MSL_NEXT_LAUNCH_AT_KEY`；
   - 仅在 `readStoredNumber(MSL_COOLDOWN_UNTIL_KEY) <= Date.now()` 时清零冷却标记，防止覆盖其他标签页新写入的 10 分钟冷却。

## 实施（改动文件清单）

- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-window.ts`（新增：虚拟窗口计算与增量 DOM 协调，`offsetTop` 链偏移避免滚动回流并保持单文件 ≤800 行）
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`
- `src/components/car-status-sync/missav-saved-list.tsx`
- `src/styles/car-status-sync/javdb-missav-saved.css`
- `tests/missav-saved-list.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md`

## 执行验证记录

- **执行环境**：Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1`
- **验证命令与实际输出**：见最终回复（覆盖定向单测、`lint`、`lint:css`、`check:selectors`、`check:docs`、`check:version`、`check:arch`、`check:structure`、`build`）。
- **已知限制**：
  1. 由于屏外卡片已从 DOM 卸载以节省内存与排版开销，四根宿主筛选栏（清单/状态/预加载/标签）仅统计当前视口挂载窗口内的命中卡片，而非全量未渲染集合；
  2. 未在真实登录态浏览器对多屏滚屏、自适应列数校准与 `paddingTop`/`paddingBottom` 视觉连贯性做截图验收。
