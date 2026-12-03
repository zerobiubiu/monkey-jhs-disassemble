# 77. 详情页清单操作中间态与结果回执

> **文档类型**：🧾 变更记录
> **文档状态**：✅ 已执行
> **影响范围**：详情页清单平铺面板（`.jhs-list-panel`）逐条与合并行的操作状态、`vlt-server` 变更管线回执、`rating-bar.css`
> **前置文档**：`76-filter-live-sync-and-status-list-linkage.md`
> **替代文档**：无
> **生效版本**：v1.53.4

## 1. 背景

详情页清单面板在加入/移除清单期间只有「已勾选 / 未勾选」两种观感：

- 点击后勾选框立即翻到目标态，随后请求要经历「本地对账（可能抓分页）→ 服务端写入 → 权威回查 → 本地提交」，长时间停在目标态却无进度提示；
- 原有忙碌态只有一行 10px 的「同步中」小字与浅黄边框，容易被忽略；用户无法判断是在阻塞、已成功还是已失败；
- 失败或未确认时勾选框回退，与「本来就是这样」难以区分。

## 2. 方案与设计决策

- **进行中保持操作前状态**：请求未结束时勾选框保持用户点击前的勾选态（不提前显示目标态），目标态只在终态（权威提交/服务端回执/回退）落地；避免把「正在处理」误读成「已完成」。
- **进行中三段信号**：勾选框降权（`opacity: .45`）+ 状态芯片显示旋转小圈与「处理中…」+ 行边框保持既有忙碌配色。
- **结果短时回执**：请求结束显示「已加入 / 已移除」（`data-state="done"`）或「未生效」（`data-state="failed"`），1.5s / 2.4s 后自动清除；回执按清单 ID 存在模块级映射中，面板因分页/自动刷新重建后仍能重新渲染。
- **结果区分「已生效待校准」与「真正未生效」**：`commitAuthoritativeState` 改为三态返回 —— `applied`、`pending-calibration`（服务端与当前影片归属已落地，仅整表数量校准未完成）、`failed`；前者显示完成回执并附校准警告，避免出现「已勾选 + 未生效」的矛盾提示。
- **自动联动同样有中间态，且从第一帧成立**：自动移出清单在派发 change 后立即把勾选框恢复为「操作前」态（面板勾选框也不提前置未勾选），点击路径在 `enqueueServerCheckboxMutation` 同步入口即登记进行中标记，因此不会闪现一帧「已取消」；收藏/已看触发的自动移出与清单加入触发的自动收藏走同一条服务端管线；合并行任一成员进行中即显示「处理中…」并禁用组勾选；评分条缺失时的自动收藏兜底也套用 `_setRatingBusy`。
- **进行中标记改为引用计数**：`Map<listId, count>`，用户点击、自动对账、自动补推、恢复可同时持有，任一方清除不会提前结束他人；点击路径的唯一持有者固定在 `enqueueServerCheckboxMutation` 同步入口登记、`.finally` 清除，监听器与 `perform` 不再各自标记。
- **后台写路径同样进入进行中**：打开页面自动对账、本地独有关联自动补推、未完成清单同步恢复都由 `withListPanelPending(listId, task)` 包住，服务端往返期间面板行/合并行显示「处理中…」，结束后清除（不产生 done/failed 回执，因非用户点击动作）。
- **不改动服务端契约**：仍保持「服务端确认 → 权威回查 → 本地提交」顺序，只在成功/失败分支追加回执记录。

## 3. 实施清单

- `src/plugins/video-lists-tag/vlt-helpers.ts`
  - 新增 `flashListPanelResult(listId, outcome, checked)`：写入回执映射、触发 `refreshListPanel()`、按 TTL 自动清除并再次刷新；
  - 新增 `readListPanelResult(listId)`：供面板渲染时读取未过期回执；
  - 新增 `markListPanelPending(listId, pending)` / `isListPanelPending(listId)`：操作进行中标记，面板逐条行与合并行统一读取；
  - 新增 `withListPanelPending(listId, task)`：后台任务期间标记/清除进行中（自动对账、自动补推、恢复共用）；node 环境测试改为 mock 该函数，不在生产代码加 DOM 守卫。
- `src/plugins/video-lists-tag/vlt-reconcile.ts`
  - `pushLocalOnlyAssociation` 与 `runAutomaticReconciliation` 的两处全量校准用 `withListPanelPending` 包裹（打开页面自动补推/自动对账期间面板显示处理中）。
- `src/plugins/video-lists-tag/server/vlt-server-recover.ts`
  - `recoverPendingServerSyncs` 每个恢复任务用 `withListPanelPending` 包裹；
  - `commitAuthoritativeState` 返回三态：顶部失败 → `failed`；尾部整表校准失败 → `pending-calibration`；成功 → `applied`；恢复流程仅 `applied` 时删除恢复日志。
- `src/plugins/video-lists-tag/vlt-server.ts`
  - `performServerCheckboxMutation` 起始改为 `setListCheckboxState(listId, checkedBeforeMutation)`：进行中保持操作前勾选态，目标态只在终态落地；
  - 进行中标记由 `enqueueServerCheckboxMutation` 在同步入口登记、返回 Promise 的 `.finally` 清除（引用计数）；
  - 自动移出清单等非面板点击路径经同一函数，天然覆盖；
  - 各终态追加回执：权威提交 `applied`/兜底提交成功 → `done`；权威提交 `pending-calibration` → `done` + 校准警告（保留恢复日志）；服务端拒绝、结果未知、权威未对齐、异常 → `failed`。
- `src/plugins/detail-page-button/dpb-list-panel.tsx`
  - `updateListPanelEntryState` 增加 `done / failed` 状态与文案（已加入 / 已移除 / 未生效），忙碌文案改为「处理中…」；回执读取按 `data-list-id`。
- `src/plugins/detail-page-button-plugin.tsx`
  - 评分条缺失时的自动收藏兜底（`jhs:convert-to-fav`）套用 `_setRatingBusy` 并刷新菜单状态，避免无反馈。
- `src/plugins/detail-page-button/dpb-list-merge-ui.ts`
  - 合并行忙碌文案同步为「处理中…」；任一成员处于进行中标记时显示「处理中…」并禁用组勾选。
- `src/styles/rating-bar.css`
  - `.jhs-list-item__status[data-state='busy']` 增加旋转小圈（`@keyframes jhs-list-panel-spin`，`prefers-reduced-motion` 下停止动画）；
  - 忙碌时勾选框降权；新增 `done`（绿）与 `failed`（红）芯片配色。
- 测试：新增 `tests/list-panel-pending-state.test.ts`（5 项）与 `tests/vlt-server-pending-state.test.ts`（4 项：进行中保持原态、成功落地、拒绝回退、已生效待校准不标未生效）。
- 元数据：版本 1.53.2、`CHANGELOG.md`、`docs/README.md`；同时修正 `doc/76` §3 中与实现不符的 `renderItemStatusTag` 描述。

## 4. 后续验证建议

1. 真实站点详情页：慢速网络下勾选/取消清单，确认「处理中…」与勾选框降权持续到请求结束，随后出现「已加入/已移除」。
2. 制造失败（断网或服务端拒绝）：确认勾选框回退、出现红色「未生效」与既有 toast。
3. 清单较多、面板分页加载中操作：确认回执在面板重建后仍显示，且 1.5s 后自动消失。

## 5. 执行验证记录

### 执行环境
Windows x64、Bun 1.4.5、Vite 8.2.1、Vitest 4.1.10、ESLint 10.8.1、Stylelint 17.14.1、TypeScript 6。未安装新依赖。

### 验证命令
1. `bunx tsc -b`
2. `bun run lint && bun run lint:css`
3. `bunx vitest run tests/list-panel-pending-state.test.ts tests/vlt-server-pending-state.test.ts tests/dpb-list-merge-ui.test.ts tests/dpb-list-merge.test.ts tests/vlt-watch-removal.test.ts tests/lr-execute.test.ts tests/vlt-list-intent.test.ts tests/vlt-reconcile-intent.test.ts`
4. `bun run build`
5. `bun run check:version && bun run check:docs && bun run check:structure`

### 实际输出
- `tsc -b`：通过（无输出）。
- `lint` / `lint:css`：通过，0 errors / 0 warnings。
- 定向测试：8 个文件 / 97 项通过（含新增 `tests/list-panel-pending-state.test.ts` 7 项、`tests/vlt-server-pending-state.test.ts` 3 项）。
- 全量测试：87 文件 / 1012 项中 1010 项通过；仅 `tests/setting/backup-extra-restore.test.ts` 2 项失败，为 doc/70、doc/71 已记录的 Node v26 `localStorage` spy 差异（与本轮无关）。
- `build`：通过，产物头部 `@version 1.53.4`。
- `check:version`：OK（1.53.4 = 1.53.4）；`check:docs` / `check:structure`：OK。
- 视觉核对：以真实 `rating-bar.css` + 面板 DOM 生成独立预览页（Chrome devtools MCP 截图），确认
  - busy 行：保持原未勾选态（降权）+ 黄色芯片含旋转小圈与「处理中…」，未溢出标签；
  - done 行：已勾选 + 绿色「已加入」；failed 行：未勾选 + 红色「未生效」；
  - 静止行状态芯片保持隐藏。
  计算样式实测：busy `rgb(114,85,0)` / `rgb(255,243,205)`，done `rgb(31,107,59)` / `rgb(230,247,236)`，failed `rgb(141,41,41)` / `rgb(253,232,232)`，`status.right <= label.right` 全部成立。
- 对比度（WCAG AA，10px 粗体按普通文本 4.5:1）：busy 6.29:1、done 5.86:1、failed 7.21:1，全部通过；状态同时有文字与图标（非仅靠颜色），`prefers-reduced-motion` 下停止旋转。

### 验证结论
静态检查、样式检查、定向测试与构建通过；行为变化集中在面板状态显示，未触及服务端同步语义。

### 已知限制
未在真实站点做慢网络下的视觉验收（旋转动画与回执时长手感需实机确认）。