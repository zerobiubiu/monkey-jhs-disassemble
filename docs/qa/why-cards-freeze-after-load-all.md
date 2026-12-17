# 为什么「加载全部」到 500 卡后极度卡顿、连鼠标都不流畅？

> **记录日期**：2026-12-17
> **来源**：用户反馈（「还是会出现极度卡顿的现象，鼠标都不流畅了，不知道是什么导致的，是不是加载的太多了」）+ 浏览器 trace 实测
> **关联变更文档**：[`141`](../changes/11-load-all-perf/05-bulk-load-refresh-and-lazy-translation.md)、[`144`](../changes/11-load-all-perf/08-load-all-backdrop-layer-perf.md)、[`146`](../changes/11-load-all-perf/10-load-all-post-refresh-chunking.md)、[`147`](../changes/11-load-all-perf/11-filter-translate-concurrency-restore.md)、[`151`](../changes/11-load-all-perf/15-load-all-preview-pause-and-pagination-observer.md)、[`145`](../changes/11-load-all-perf/09-load-all-perf-probe.md)、[`150`](../changes/11-load-all-perf/14-load-all-chrome-trace.md)
> **状态**：✅ 已缓解（仍有剩余项，见末尾）

## 问题

清单页点「加载全部」到 500 张卡片后页面极度卡顿、鼠标移动都不流畅；后来又在 160–200 张时点开视频卡 1–2 秒。

## 简短回答

不是「DOM 太多」本身。卡顿来自几层叠加，按被发现顺序：

1. **每张卡批量勾选框各带一个 `backdrop-filter: blur(4px)`** → 500 张卡 = 500 个合成层，滚动/悬停时 Chrome 反复 Layerize（doc/144，收益最大）。
2. **逐页追加触发多个观察者全量工作**（O(页数×卡片数)）+ 每张卡各发翻译请求（doc/141）。
3. **追加完成后的「整理中 / success」同步大任务**（588ms / 335ms 长任务）与分片后的翻译串行屏障（doc/146、147）。
4. **加载途中点开预览**：iframe 提交与首屏被续页竞争拖慢（doc/151）。

## 根因与证据

| 问题 | 根因 | 修复与实测 |
| :--- | :--- | :--- |
| 滚动/悬停掉帧 | `.jhs-lp-batch-item` 每卡 `backdrop-filter: blur(4px)` = 512 个合成层（512 卡实测） | 移除 `backdrop-filter`，改 44% 半透明实底。Layerize 253 → 9.5ms；滚动帧 p95 31.1 → 12.4ms；>16.7ms 帧 66/280 → 0/110（doc/144） |
| 加载全程卡 | `ListPage`/`PageSort`/`OtherSite`/`StatusTagFilter` 观察者逐页全量处理；每张未缓存卡发 Google 翻译请求 | `BasePlugin.isBulkLoading()` 批量静默期 + 结束后统一刷新一次；翻译改 600px 视口懒加载，沙箱 510 张卡滚动前 0 请求、滚到底 14 请求（doc/141） |
| 整理中长任务 | `filterMovieList`、`preloadListPage` 同步跑完全部卡片；预加载去重 O(N²) | 每 40 卡分片 + `AsyncTaskQueue.has` O(1)；真机长任务 1106 → 801ms（doc/146） |
| 分片后翻译变慢 | 每片 `await Promise.all` 形成串行屏障 | 启动 16 卡/片后让出，最后统一 await，恢复 500 卡并发（doc/147） |
| 加载途中点开视频卡 | iframe commit / FCP 被加载与强制布局阻塞 | 分页观察器只响应分页栏变更；`loadNextPage` 共享入口暂停 2.5s（预览可见延长上限 15s）。120 卡：commit 289 → 754ms、FCP 412 → 916ms；v2.18.5 240 卡 FCP 916 → 692ms（doc/151） |

排查工具：`scripts/load-all-perf-probe.user.js`（doc/145）、`scripts/record-load-all-trace.mjs`（doc/150）、`scripts/record-click-freeze-trace.mjs`（doc/151）。

## 结论与后续

- 已确认的主矛盾（合成层）与逐页/刷新阶段问题已修复。
- **仍未处理**：500+ 张封面图的 `filter + will-change` 静态合成提示、剩余 312/178ms 级长任务与 success 阶段合成缺口（见 doc/146、147 的已知限制）；属于合成/绘制/图像解码侧，需要单独 A/B 验证。
