# 为什么关掉旧详情页再点下一个视频，弹窗仍要等旧操作落库？

> **记录日期**：2026-12-17
> **来源**：用户反馈（「异步请求没有修复，现在打开新视频还是需要等待旧视频的操作加载完毕」）+ 代码定位
> **关联变更文档**：[`12-detail-page-status-ops-non-blocking.md`](../changes/03-preload-batch/12-detail-page-status-ops-non-blocking.md)、[`01-cache-invalidation-split-by-write-kind.md`](../changes/04-refactor-cleanup/01-cache-invalidation-split-by-write-kind.md)
> **状态**：✅ 已修复（v1.46.33 + v1.47.1）

## 问题

详情页（列表 iframe 弹层内）点完收藏/已读/评分后，关闭详情页或点下一张卡片要等旧操作完成；用户体感是「打开新视频要等旧视频的操作加载完毕」。

## 简短回答

这是**两段独立的等待链**，doc/37 修了第一段，doc/39 才找到第二段：

1. **关页在等网络上传**：`closePage()` 前 `await waitForPendingPush()`，而该 Promise 把「本地 GM 日志写入」与「全量快照上传」混在一起 → 拆成 `pendingJournal`（关页只等它）与 `pendingPush`（上传由修订号门控，下次加载自愈续传）。
2. **点卡片在等 IndexedDB 读**：打开路径 `await getSetting('dialogOpenDetail')` 本该命中内存缓存，但 `storageRevision.onRemoteChange` 对任何远程变更都清空全部缓存；详情页 iframe 每写一次 `car_list` 就清掉父页设置缓存 → 下次点卡片变成真正的 IndexedDB 读，而同源 IDB 读写串行，排在 iframe 写事务之后。

## 根因与证据

### 第一段：关页等上传（doc/37）

- 定位到 `favoriteOne` / `hasWatchOne` / `filterOne` / `quickBlock` 在 `closePage()` 前 `await clr.waitForPendingPush()`。
- `CarListReaderPlugin.pendingPush` 混合了本地持久化（GM 同步写）和增量超阈值时的全量快照 POST。
- 修法：拆为 `pendingJournal`（毫秒级，关页只等它）与 `pendingPush`；三处静默 `.catch(() => {})` 改 `clog.warn` + 非阻塞 `show.error`。

### 第二段：设置缓存被数据写入连带清空（doc/39）

排查排除项：关闭后 `.layui-layer-shade / .layui-layer` = `0 / 0`（无残留遮罩）；关页路径已无站点请求等待。命中点：`list-page/lp-dom.ts` 打开卡片前 `await storageManager.getSetting('dialogOpenDetail', YES)`。

- 修订号由一条拆为两条：`revision`（数据，写 `car_list` 等 16 处）与 `settingsRevision`（仅 `saveSetting`）。
- 新增 `invalidateCachesFor(kind: 'data' | 'settings', target)`，分别注册回调：数据写入不再清设置缓存；设置写入仍跨帧传播。

## 结论与后续

- 症状体感特征是延迟短（几十~几百 ms）、无网络等待、无遮罩残留 —— 看到这类组合应先查「缓存失效粒度」而不是请求。
- 相关问答：[`why-batch-buttons-stall.md`](why-batch-buttons-stall.md)（另一类「本地优先但后台队列阻塞 UI」问题）。
