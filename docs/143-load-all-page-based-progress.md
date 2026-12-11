# 143 「加载全部」改为按页反馈

> **文档类型**：变更记录 / UI 修正
> **状态**：已执行
> **生效版本**：v2.18.0（未提交）
> **影响范围**：列表页「加载全部」按钮 loading / working / success / partial 文案

## 背景

v2.17.0 把页面标题「N 部影片」当作进度总数，显示 `12/500` 与百分比进度条。用户指出：全量加载不应该假定知道总数，这个 500 也不是写死的，而是页面标题里的服务端数量。

同时，原 `第 N 页` 使用 `plugin.currentPage`，但批量加载不滚动，`currentPage` 不会更新，实际一直显示第 1 页，不能作为页进度。

## 修正

- **loading 改为按页**：请求前显示目标页 `plugin.pageItems.length + 1`；完成后显示已加载页 `pageItems.length`；不取滚动同步的 `currentPage`。
- **移除总数/百分比 UI**：
  - 不再显示 `12/500`；
  - 不再显示百分比进度条；
  - 删除 `--jhs-load-all-progress`、`data-progress` 与相关 CSS。
- **working**：仍显示「整理中」，等待批量统一刷新完成。
- **success**：按钮文字「已全部加载」；`aria-label` 用页数「已全部加载，共 N 页」，不再声称总影片数。
- **partial**：显示「已加载 N 页」或「页码受限」，不再用 `489/500`。
- **error**：仍为「重试」/「加载失败」，不涉及总数。

标题总数 `expectedCount` 仅保留在内部逻辑：判断是否提前停止、是否触发跨排序补全；不参与按钮 UI。

## 实施

| 文件 | 改动 |
|------|------|
| `src/plugins/auto-page/ap-scroll.ts` | loading 前显示 `pageItems.length+1` 目标页、完成后显示 `pageItems.length`；移除进度 helper/参数；success/partial 改页数；保留总数仅作内部判断 |
| `src/plugins/auto-page-plugin.ts` | 委托 `updateLoadAllBtn` 移除 progress 参数 |
| `src/styles/auto-page-plugin.css` | 删除 `data-progress`/`--jhs-load-all-progress` 进度条样式 |
| `tests/auto-page-load-all.test.ts` | 断言 `加载第 2 页` loading 文案；移除 progress 断言 |

## 执行验证记录

### 执行环境

- Windows 10.0.26300 x64，Bun + Vitest 4.1.10，项目 `monkey-jhs-disassemble`。

### 验证命令与实际输出

| 命令 | 结果 |
|------|------|
| `bunx tsc -b --pretty false` | 通过 |
| `bun run lint` / `lint:css` | 0 errors / 0 warnings |
| `bunx vitest run tests/auto-page-load-all.test.ts` | 1 文件 / 4 用例通过 |
| `bun run test` | 136 文件 / 1465 用例通过 |
| `bun run build` | 637 modules，2,153.02 kB / gzip 532.67 kB |
| `bun run check:version` | 通过（userscript 2.18.0 = package.json 2.18.0） |
| `check:arch` / `check:structure` / `check:docs` | 通过 |
| `check:selectors` | 仍仅既有漂移（`list-mount.ts` / `lp-batch.tsx` / `lp-dom.ts`） |

### 浏览器实测（dev-sandbox）

- 点击「加载全部」后请求第 2 页：按钮 `加载第 2 页`；
- 第 2 页完成、第 3 页请求开始：按钮 `加载第 3 页`；
- 全程无 `X/500`、无百分比进度条；`aria-label=正在加载第 3 页`。
- success 显示「✓ 已全部加载」；partial/error 沿用现有语义色。

## 验证结论

- 按钮不再暗示知道全量总数；只反馈已经加载到第几页。
- 请求中显示目标页 `pageItems.length+1`，完成后显示已加载页 `pageItems.length`；修复批量加载期间 `currentPage` 不动导致页码不动的问题。
- 最终成功/部分完成文案也不再出现总数。

## 已知限制

- `加载第 N 页` 在请求中表示目标页（已加载页数+1），完成后表示已加载页；不代表当前视口所在页，滚动时仍由原 `currentPage` 同步逻辑处理。
- 失败重试后页数继续从已加载页数累加，不重置。
- 无总数时不再有百分比；等待感由 spinner + 页码承担。
