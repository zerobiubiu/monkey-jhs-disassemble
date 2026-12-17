# 变更档案 · 预加载与批量操作

> **分类**：历史变更档案（不可变正文）
> **目录序号**：03（`changes/` 层一套序号） · **文档序号**：本目录 `01`–`13`（本目录自主维护，共 13 篇）
> **主题**：预加载、列表批量操作与操作同步记录（v1.46.18–v1.47.0）
> **上级索引**：[changes/README.md](../README.md)；写作与新增流程见 [guides/writing-docs.md](../../guides/writing-docs.md)

## 文档清单

| 文档 | 类型 | 版本 / 阶段 | 内容概览 |
| :--- | :--- | :--- | :--- |
| [`01-preload-request-list-panel.md`](01-preload-request-list-panel.md) | 变更 | v1.46.18 | 批量预加载请求列表面板（第 2 项下半）：`AsyncTaskQueue` 增任务句柄（getTasks/cancel/prioritize + 取消自检）；新增 `PreloadTaskRegistry`（失败留存/容量淘汰）与浮层面板（「请求列表」入口 → 队列可视化 + 重试/取消/置顶）；`enqueuePreloadTask` 抽取供首轮与重试共用；取消同步清除卡片徽标。新增 20 用例 |
| [`02-list-batch-actions.md`](02-list-batch-actions.md) | 变更 | v1.46.19 | 列表页勾选式批量操作（第 3 项，收口）：纯逻辑 `lp-batch-state.ts`（勾选集合 + 收藏/已读/取消已读三类写入计划）+ 卡片勾选框与底部工具栏（复用 status-tag 注入点）+ 新增存储原语 `clearCarWatchStatus`（**只清 status、保留记录**）。新增 9 用例 |
| [`03-missing-score-fallback-ratingcache.md`](03-missing-score-fallback-ratingcache.md) | ⚠️ 部分过期 | 对 doc/24 需求③的修正已被 24 的实现吸收 | undefined |
| [`04-rating-persistence-and-backup-audit.md`](04-rating-persistence-and-backup-audit.md) | 变更 | v1.46.21 | 评分持久化 + 全插件评分存储审计：新增 `rating-persist.ts`（抓到评分后**落库 car_list**，只补空缺、不覆盖）；`watched-from-javdb` 不再写死 `score: 0`（遮蔽回退的污染源）；`RatingCache.onChange` 单槽→ `addChangeListener` 监听器集合；审计确认 car_list / RatingCache / VltDb / lrs 均已在备份范围。新增 7 用例 |
| [`05-ui-polish-from-field-testing.md`](05-ui-polish-from-field-testing.md) | 变更 | v1.46.22 | 实测反馈打磨（impeccable polish）：请求列表入口改**紧凑硬按钮 + 发丝线分隔**（不再像芯片），面板**屏幕居中 + 可拖动**；星级芯片改为 `visibleScoreChips` **只显示当前页存在的档位**；勾选框画**白对号 + 卡片选中描边**、新增 `全选/反选/清空`、操作按钮复用既有 `.a-*` 语义色（收藏橙 / 已读绿 / 取消已读红）。新增 8 用例 |
| [`06-batch-push-to-javdb-background-queue.md`](06-batch-push-to-javdb-background-queue.md) | 变更 | v1.46.23–1.46.24 | 批量操作 → JavDB **后台推送队列**：新增 `lp-batch-sync.ts`（入队即返回，900ms/项节流串行 + 每项重试 2 次 + 汇总提示），复用 `sync-common` 的 `postWantToWatch`/`postWatched`；尊重 `autoServerSync` 开关；`destroy` 终止队列。v1.46.24 起**取消已读也推送**（`findReviewIdInHtml` 取 reviewId → `deleteReview` 删评价记录；用户已确认不写评价正文）。新增 12 用例 |
| [`07-batch-bar-docked-ratingbar.md`](07-batch-bar-docked-ratingbar.md) | 变更 | v1.46.26 | 实测反馈二轮（impeccable polish）：批量操作条改为**常驻**挂筛选栏尾部（不再浮出、不随勾选数出现）；操作组与详情页快捷评分条**同构**（五颗星 + 收藏/已读/拉黑，复用 `rating-bar.css` 类名与配色）；新增 `planFilterBatch`（拉黑批量）与 `BatchActionKind='filter'` |
| [`08-batch-ui-layering.md`](08-batch-ui-layering.md) | 变更 | v1.46.27 | 批量操作 **UI 分层**（实测反馈三轮）：选择类（请求列表/全选/反选/清空）改**常驻竖排栏**固定在视频流左侧屏幕中部、不随滚动；内容操作（五星+收藏/已读/拉黑）保持**浮出条**；请求列表入口迁至侧栏并经自定义事件解耦。含 §3 回归：**修复侧栏按钮「点了没反应」**（委托白名单漏配侧栏容器 → 抽 `isBatchUiControl` + 6 用例） |
| [`09-load-all-docked-in-side-column.md`](09-load-all-docked-in-side-column.md) | 变更 | v1.46.28 | 「加载全部」**并入左侧常驻竖排栏**（同风格 + 主色区分）：侧栏新增「选择组槽位」（容器+槽位，刷新不再冲掉外部停靠按钮）；auto-page 停靠（带重试/降级）；停靠形态几何沿用 `.jhs-lp-batch-side-btn`、仅覆写配色为**主色实底**。新增 3 用例（槽位刷新保活） |
| [`10-batch-ui-structure-and-responsive-fix.md`](10-batch-ui-structure-and-responsive-fix.md) | 变更 | v1.46.30 | 修正三处叠加回归 + 响应式：**①** `LpBatchSideBar` 改返回 Fragment（去掉自带容器类，消除同名嵌套）；**③** 恢复 `.jhs-lp-batch-layer` 浮窗定位与面板双影样式（doc/32 误删导致操作条落到页面底部）；**②** 新增 ≤768px 响应式（选择栏转底部横排、操作条上移让开）。新增 1 断言 |
| [`11-batch-bar-ratingbar-parity.md`](11-batch-bar-ratingbar-parity.md) | 变更 | v1.46.31 | 批量操作条**与详情页快捷评分条完全同构**（实测反馈六轮）：删除本地紧凑类/覆盖，星(26px)与三态按钮(`padding 5px 16px`/14px/6px 圆角)直接用 `rating-bar.css`（并补由 `ListPagePlugin.initCss()` 在列表页注入该样式表）；结构改两行（星行 + 动作行）；**悬停预览补 JS**（`pointerover` → 第 N 颗及其前面全部 `is-preview`，`pointerleave` 清除）。新增 2 用例 |
| [`12-detail-page-status-ops-non-blocking.md`](12-detail-page-status-ops-non-blocking.md) | 变更 | v1.46.33 | 详情页状态操作**不阻塞**（实测：关详情页/切弹窗要等站点响应）：定位到真正阻塞点是 `closePage()` 前 `await waitForPendingPush()` —— 该 pending 把「本地 journal 写入」与「全量快照**上传**」混在一个 Promise 里（doc/195 初衷是保护本地 GM 写入）；拆为 `pendingJournal`（关页只等它，毫秒级）/ `pendingPush`（含上传，由修订号门控在下次加载自愈续传）；三处静默 `.catch(() => {})` 改为 `clog.warn` + 非阻塞 `show.error`；`quickBlock` 关页前补本地持久化等待。含未决项：站点**原生**想看/看过按钮的乐观写入需真实 DOM 样本，不猜选择器 |
| [`13-operation-sync-status-panel.md`](13-operation-sync-status-panel.md) | 变更 | v1.47.0 | 「视频操作同步状态」设置面板（可查 + 可操作）：批量/详情页的网站推送原只有**内存队列 + 聚合计数**（关页即失、无逐条信息、失败原因只能翻日志）→ 新增**持久化逐条记录** `op-sync-records`（状态机 pending/running/success/failed/cancelled，GM 键单存，容量 400、优先淘汰终态，不进备份、不改 schema）；`lp-batch-sync` 入队/step/缺 videoId 均记账并暴露 `retryOpSync`/`retryFailedOpSync`/`cancelOpSync`；详情页三条路径带 `origin:'detail'` 记账；新增设置面板（摘要 + 表格 + 刷新/重试全部失败/清理已结束 + 行内重试/取消），取消与失败**不回滚**本地状态。新增 17 用例 |

## 替代与废弃说明

- [`03-missing-score-fallback-ratingcache.md`](03-missing-score-fallback-ratingcache.md)（部分过期）：对 [`../02-foundation/13-read-status-score-filter.md`](../02-foundation/13-read-status-score-filter.md) 需求③的修正已被其实现吸收。

## 维护约定

- 本目录文档为已执行变更档案：正文不回改，后续变化新建后继文档并标注替代关系；仅修复相对链接。
- 本目录新增文档序号取本目录当前最大序号 + 1（仅本目录内连续，不跨主题目录累计编号）；同时更新本目录清单与 [`changes/README.md`](../README.md)。
- 相关问答与排障记录见 [`qa/README.md`](../../qa/README.md)。
