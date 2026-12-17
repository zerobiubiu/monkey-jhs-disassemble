# 为什么批量收藏/已读点下去后按钮长时间没反应？

> **记录日期**：2026-12-17
> **来源**：性能排查与批量操作体验反馈（v2.7.4）
> **关联变更文档**：[`06-batch-rating-nonblocking.md`](../changes/07-architecture-v2/06-batch-rating-nonblocking.md)、[`05-performance-runtime-hotspots.md`](../changes/07-architecture-v2/05-performance-runtime-hotspots.md)
> **状态**：✅ 已修复（v2.7.4）

## 问题

设计上批量调整已读/收藏应先写本地状态并立刻返回，再后台同步网站；但实际点完按钮后 toast 与 busy 解除很久才出现，像卡住一样。

## 简短回答

有两层阻塞叠在一起：

1. `applyPlan` 在本地 `saveCarList` 之后仍然 **`await enqueueIfServerSyncEnabled(...)`**，toast 与 busy 解除都排在它后面；
2. `enqueueBatchPush` 在跨标签页 Web Lock（`jhs:batch-ratings`）内**逐条** `upsertOpSync`，每条都把整表 `JSON.stringify` + `GM_setValue` 写一遍（40 项 = 40 次整表写且全程占锁）；该锁还被详情页评价、清单批量预写、30s 恢复调度共用，任一持锁批量按钮就要排队。

## 根因与证据

- 代码定位（doc/90）：`lp-batch-actions.applyPlan` 的 await 位置；`lp-batch-sync.enqueueBatchPush` 在锁内循环调用逐条持久化的账本写入。
- 修复：
  - 前台只做本地写入与即时反馈：本地成功 → toast → 返回；账本登记改后台 `void` 执行，失败仅日志；`autoServerSync` 关闭时不登记。
  - 新增 `op-sync-records.withOpSyncBatch()`：批内只改内存缓存，退出统一 `persist()` 一次（40+ 次账本写 → 2 次）；`refreshOpSyncRecords()` 批内复用缓存，避免重新读存储丢掉同批修改。
  - 账本格式、修订号、后台队列、`操作同步状态` 页数据来源与语义不变。
- 实测：40 项收藏 toast 26ms 返回；相关单测改为 `vi.waitFor` 等待后台入队。

## 结论与后续

- 「本地优先」必须把整条前台路径（含 toast 与 busy 解除）都放在 await 之外；仅把网络请求改成后台不够。
- 共享锁要控制临界区内的 I/O 次数：批内合并落盘是最小改动。
