# 142 「加载全部」按钮全生命周期 UI

> **文档类型**：变更记录 / UI 设计
> **状态**：已被 docs/143 修正（不再使用总数/百分比）
> **生效版本**：v2.17.0（未提交）
> **影响范围**：列表页「加载全部」按钮、左侧批量竖排栏、移动端底部横排栏

## 背景

原按钮只有文字变化：`加载全部 → 加载中...（第 N 页）→ ✓ 已全部加载 / 已加载 X/Y / 加载失败，点击重试`。存在：

- 白字在 `#5d87c2` 上对比度 **3.68:1**，12px 文字不满足 WCAG AA；
- loading 无进度条/计数，只有页码，长任务缺少进度反馈；
- 成功态 2s 后移除，容易错过；
- 失败文案过长挤进左侧 66px 窄栏，且禁用只用 class、无 `disabled/aria-busy`；
- 自动加载到末尾后按钮仍显示「加载全部」，点击无反应；
- 停靠/浮层、暗色、移动端没有统一的状态视觉。

## 生命周期设计

| 状态 | 视觉 | 文案 | 行为 |
|---|---|---|---|
| hidden | — | — | 无下一页 / 自动加载到末尾：淡出 300ms 后移除 |
| idle | 主色 `#4a73b0` + `↓` | 加载全部 | 可点击，白字 4.81:1 |
| loading | 主色 + 11px spinner + 2px 进度条 | `12/500`；总数未知时 `第 N 页` | `disabled`、`aria-busy=true`，显示进度 |
| 跨排序补全 | 同 loading | `补全 489/500` | 继续显示进度 |
| working | 主色 + spinner | 整理中 | 等待 PageSort→ListPage→Status→OtherSite 统一刷新完成 |
| success | 浅绿底 + `✓` | 已全部加载 | 统一刷新完成后才出现；保留 **5s** 再淡出；`aria-label` 带总数 |
| partial | 浅琥珀底 + `!` | `489/500` 或 `页码受限` | 禁用；说明 JavDB 分页受限 |
| error | 浅红底 + `↻` | 重试 | 可重试时启用；无下一页时「加载失败」禁用 |

停靠形态固定 `min-width: 96px`，避免计数变化导致左侧栏宽度跳动；移动端 `width:auto`，高度沿用 44px 触控目标。

## 实施

| 文件 | 改动 |
|------|------|
| `src/plugins/auto-page/ap-scroll.ts` | 新增 `LoadAllButtonState`（含 working）、计数/进度 helper；`updateLoadAllBtn` 增加 state/progress、`disabled/aria-busy/aria-label/title`；`scheduleBulkLoadRefresh` 返回 Promise，终态在刷新完成后统一渲染；`finishLoadAllSuccess`；`setState` 自动末尾淡出；loadAll 各阶段传入真实进度 |
| `src/plugins/auto-page-plugin.ts` | 委托方法同步 5 参数签名 |
| `src/styles/auto-page-plugin.css` | 状态图标/配色/进度条/disabled/focus/fade/暗色/hover/移动端/reduced-motion；主色底改 `#4a73b0`，状态用浅底深字；working 复用 spinner |
| `tests/auto-page-load-all.test.ts` | 新增按钮 state/progress/aria 用例、checkLoad 守卫；适配 success 文案 |

## 验证

| 命令 | 结果 |
|------|------|
| `bunx tsc -b --pretty false` | 通过 |
| `bun run lint` / `lint:css` | 0 errors |
| `bun run test` | 136 文件 / 1465 用例通过 |
| `bun run build` | 637 modules，2,152.83 kB / gzip 532.62 kB |
| `check:arch` / `check:structure` / `check:docs` / `check:version` | 通过 |
| `check:selectors` | 仍仅既有漂移（`list-mount.ts` / `lp-batch.tsx` / `lp-dom.ts`） |

### 浏览器实测（dev-sandbox）

- idle：96×32，`#4a73b0` 底、白字、`↓`、`aria-label=加载全部`。
- loading：spinner 11×11、`第 1 页`/`6/12`、进度条 50%、`disabled`、`aria-busy=true`。
- success：`#edf7ee` 底 / `#2f6b33` 字 / 绿色边框、`✓`、5s 保留。
- error：`#fdecec` 底 / `#9b1c1c` 字、`↻ 重试`、`aria-label=加载失败，点击重试`。
- partial：`#fff8e1` 底 / `#7a5b00` 字、`!`、禁用。
- 600px 视口：底部横排 584×44，按钮 96×44，无横向溢出。
- 对比度：白字/#4a73b0 4.81，success 5.85，partial 5.95，error 7.14；暗色 success/partial/error 使用低饱和语义底，文字对比保持。

## 后续验证建议

1. 真实清单页验证 idle → loading（多页计数）→ success 5s 淡出、auto no-more 300ms 淡出。
2. 构造网络失败与 489/500 分页受限，确认「重试」可点击、「489/500」为禁用状态且 title 可读。
3. 键盘 Tab 到按钮，确认加载中禁用后的焦点去向可接受；读屏确认 `aria-live` 能播报进度与完成。
4. 暗色主题、600px 以下横排、悬浮封面/侧栏不遮挡；确认 `prefers-reduced-motion` 下 spinner 停止。
5. 真实 500 卡加载时确认进度条更新频率不会造成额外布局抖动。

## 已知限制

- 沙箱无真实「500 部影片」标题时，loading 退化为「第 N 页」；真实页面显示 `已加载/总数`。
- 进度条依赖标题总数；总数读取失败时只显示 spinner + 页码，不显示不确定进度动画。
- 批量加载结束先显示 working「整理中」；统一刷新完成后才出现 success/partial/error，5s 计从终态出现时开始。
- Native `disabled` 在加载中会移出 Tab 顺序；若读屏需要持续聚焦，可后续改 `aria-disabled` + 点击守卫。
