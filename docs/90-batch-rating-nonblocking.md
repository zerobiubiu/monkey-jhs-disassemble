# 90 · 批量已读/收藏改为本地优先后台同步（消除批量按钮阻塞）

> **文档类型**：变更记录
> **状态**：已执行
> **生效版本**：v2.7.4
> **影响范围**：列表页批量评价（收藏/已读/取消已读/拉黑）、op-sync 评价账本持久化
> **前置文档**：`docs/31-batch-push-to-javdb-background-queue.md`、`docs/38-operation-sync-status-panel.md`、`docs/89-performance-runtime-hotspots.md`

## 1. 背景

设计预期：批量调整已读/收藏时**先写脚本本地状态并立即返回**，再放入后台队列与网站对齐，`设置 → 视频操作同步状态` 页展示该队列。

实际实现里存在两层阻塞：

1. `lp-batch-actions.applyPlan` 在本地 `saveCarList` 之后 `await enqueueIfServerSyncEnabled(...)`，toast 与 busy 解除都排在其后；
2. `enqueueBatchPush` 在跨标签页 Web Lock（`jhs:batch-ratings`）内**逐条** `upsertOpSync`，而 `persist()` 每条都整表 `JSON.stringify` + `GM_setValue`（真实扩展还有 IPC/落盘）。40 项即 40 次整表写，且全程占锁；详情页评价、清单批量预写、30s 恢复调度共用同一把锁，任一持锁就会让批量按钮排队等待。

## 2. 方案

- 前台只做本地写入与即时反馈：本地成功 → toast → 返回；账本登记改为后台 `void` 执行，失败仅记录日志；`autoServerSync` 关闭时不登记；提示中的条数用纯计算 `planBatchPush` 预估。
- 后台批量登记合并落盘：`op-sync-records` 新增 `withOpSyncBatch()`，批内只改内存缓存，退出统一 `persist()` 一次；`refreshOpSyncRecords()` 在批内复用缓存（批内尚未落盘，重新读存储会丢掉同批已改记录）。
- 账本、修订号、后台队列、`操作同步状态` 页数据来源与语义不变。

## 3. 实施

| 文件 | 改动 |
|---|---|
| `src/plugins/list-page/lp-batch-actions.ts` | `applyPlan` / 取消已读分支：本地写入后立即返回，后台登记不 await；新增 `isServerSyncEnabled()` 复用开关判断 |
| `src/plugins/list-page/lp-batch-sync.ts` | `enqueueBatchPush` 的登记循环包进 `withOpSyncBatch` |
| `src/platform/sync/op-sync-records.ts` | 新增 `withOpSyncBatch`；`persist()` 批内延后；`refreshOpSyncRecords()` 批内复用缓存 |
| `tests/lp-batch-actions.test.ts` | 按新契约用 `vi.waitFor` 等待后台入队；补齐 `planBatchPush` mock |

## 4. 验证

| 命令 / 场景 | 结果 |
|---|---|
| `bun run build` | 通过，1,590.24 kB（gzip 407.78 kB） |
| `bun run test` | 102 文件 / 1114 用例通过（含 `lp-batch-ratings-drain`：批内回读覆盖回归） |
| `bun run verify:userscript:e2e` | PASS（8 页面 / 89 项） |
| 真实列表页，全选 40 → 收藏（清空 toast、20ms 轮询） | toast **26ms**，无长任务 |
| 同上，`GM_setValue` 加 2ms 模拟扩展写 | 账本写入 **2 次**（批登记 1 + 后台首步 1），修复前约 40+；40 条 pending 正常生成 |
| eslint（三个改动文件） | 通过 |

## 5. 已知限制

- **持久化窗口**：toast 后立即关页时，后台意图可能尚未写入账本。本地 `car_list` 已是权威状态，下次详情页校验或操作同步页会补齐；要零窗口必须把登记放回前台，与“不阻塞”冲突。
- 详情页快捷评价仍在写账本时 `await` 同一把锁（单条，窗口短）；批量清单弹窗为 server-first 设计（先回查网站再提交本地关联），本次未改。
- 无登录态测量：站点推送走失败路径；队列成功路径由既有单测覆盖。