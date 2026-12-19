# 变更档案 · 预加载与加载全部性能

> **分类**：历史变更档案（不可变正文）
> **目录序号**：11（`changes/` 层一套序号） · **文档序号**：本目录 `01`–`16`（本目录自主维护，共 16 篇）
> **主题**：预加载热路径与「加载全部」性能治理（v2.13.16–v2.20.3）
> **上级索引**：[changes/README.md](../README.md)；写作与新增流程见 [guides/writing-docs.md](../../guides/writing-docs.md)

## 文档清单

| 文档 | 类型 | 版本 / 阶段 | 内容概览 |
| :--- | :--- | :--- | :--- |
| [`01-preload-hotpath-and-rule-tests.md`](01-preload-hotpath-and-rule-tests.md) | 变更 | v2.13.16 | 预加载大列表热路径去 O(N²)（400 卡 164.8x / 2000 卡 1140.8x）、番号 `path` 幂等与 FC2 数字修复、收藏演员跨标签失效补齐、22 条 P1 全部补成直接回归测试 + 属性测试；删除零引用 `jhs-sync` barrel |
| [`02-list-reflow-local-mirror-sync.md`](02-list-reflow-local-mirror-sync.md) | 变更 | v2.14.0 | 编号清单整理/撤销在服务端确认后回填 VLT 本地镜像（关联、计数、revision、影片记录）并广播标签刷新；生成计划时按服务端枚举校准历史旧归属，新增「强制校验同步」入口，防止自动对账把整理结果反向补推 |
| [`03-list-full-load-truncation-diagnosis.md`](03-list-full-load-truncation-diagnosis.md) | 变更 | v2.14.0 | 修复「发布时间排序」300 截断（分页重叠不再整轮中止）；DOM 489/500 确认该排序分页到 489 结束，新增跨排序补全：仅非默认排序触发、只补缺失 videoId、按发布日期插入、达总数即停，仅补 DOM；判重改 videoId、计数改 DOM 卡片数；3 条 jsdom 用例；用户实机确认 500/500（跨排序补全 11） |
| [`04-page-sort-time-asc-desc.md`](04-page-sort-time-asc-desc.md) | 变更 | v2.15.0 | PageSort 自定义排序组件新增按发布时间升序/降序：读取 `.item > a > div.meta`，无日期置末尾；按钮 4→6，新增 1 条 jsdom 用例；沙箱实测升降序与选中态（夹具无 `.toolbar`，临时注入） |
| [`05-bulk-load-refresh-and-lazy-translation.md`](05-bulk-load-refresh-and-lazy-translation.md) | 变更 / 性能 | v2.16.0 | 优化「加载全部」大列表卡顿：批量加载期间跳过 ListPage/PageSort/OtherSite/状态筛选的逐页全量工作，结束后统一刷新一次；标题翻译改为 600px 视口懒加载。沙箱 510 张离屏卡滚动前 0 个翻译请求、滚到底 14 个；新增批量刷新协调用例 |
| [`06-load-all-button-lifecycle-ui.md`](06-load-all-button-lifecycle-ui.md) | 变更 / UI | v2.17.0（已被 143 修正） | 「加载全部」按钮全生命周期：idle/loading/跨排序/success/partial/error/hidden，spinner + 已加载/总数 + 进度条，success 5s 淡出、自动末尾 300ms 淡出；aria-live/busy/label、disabled 对比度、96px 停靠稳定宽度、移动端横排与暗色状态；总数/百分比设计已由 143 改为按页 |
| [`07-load-all-page-based-progress.md`](07-load-all-page-based-progress.md) | 变更 / UI 修正 | v2.18.0 | 「加载全部」改为按页：loading `第 N 页`（pageItems.length）、移除 X/500 与百分比进度条；success 只显示已全部加载（aria 共 N 页）、partial 改已加载 N 页/页码受限；总数仅内部判断提前停止/跨排序 |
| [`08-load-all-backdrop-layer-perf.md`](08-load-all-backdrop-layer-perf.md) | 变更 / 性能修复 | v2.18.1 | 移除每卡勾选框的 `backdrop-filter`（500 卡=500 合成层）；512 卡实测 Layerize 253→9.5ms、滚动 p95 31.1→12.4ms、>16.7ms 帧 66→0；勾选框改半透明实底 |
| [`09-load-all-perf-probe.md`](09-load-all-perf-probe.md) | 工具 / 性能诊断 | 诊断脚本 | 独立 Tampermonkey 探针：自动点「加载全部」，记录长任务/LoAF/帧间隔/MutationObserver/CSS 合成提示；沙箱 512 卡实测发现封面图的 filter+will-change 与 31 条 `:has()` 候选；不改产品代码 |
| [`10-load-all-post-refresh-chunking.md`](10-load-all-post-refresh-chunking.md) | 变更 / 性能修复 | v2.18.2 | 真实 500 卡报告：加载阶段 p95 12.5ms，但「整理中」588ms、success 后 335ms 长任务；`filterMovieList`/`preloadListPage` 每 40 卡分片，预加载去重改 `AsyncTaskQueue.has` O(1)；1466 用例通过；v2.18.2 真机复测：长任务 1106→801ms，success 最大帧 668.9→368.8ms；仍有 312/178ms、40 卡分片待细化 |
| [`11-filter-translate-concurrency-restore.md`](11-filter-translate-concurrency-restore.md) | 变更 / 性能修复 | v2.18.3 | 修复 v2.18.2 每片 `await Promise.all` 形成的翻译串行屏障：启动 16 卡/片后让出，最后统一 await，恢复 500 卡并发；1466 用例通过；312/178ms 长任务与 success 合成缺口仍未解决 |
| [`12-click-freeze-probe.md`](12-click-freeze-probe.md) | 工具 / 性能诊断 | 自动探针 | 自动加载到 160–200 卡后点开视频，跨标签记录列表页 + 详情页长任务/帧/DOM；`auto=1` 自动 no-click control→baseline→CSS-off；`sameTab=1` 强制详情前台；支持 JavDB 新标签与 MissAV iframe；OtherSite 开关受 TM 沙箱限制不自动切换 |
| [`13-load-all-phase-marks.md`](13-load-all-phase-marks.md) | 变更 / 性能诊断 | v2.18.3 | AutoPage 增加 `jhs-load-all:page-N:{fetch,parse,dedupe,layout,images,append}` 与 refresh 阶段 marks；probe 报告带 marks，用于把 160–200 卡长任务映射到具体步骤 |
| [`14-load-all-chrome-trace.md`](14-load-all-chrome-trace.md) | 工具 / 性能诊断 | 自动录制 | 独立 CLI 自动导出 Chrome trace，标记 160/200 卡与「整理中」；含 `fetch` 重叠判读更正、沙箱与边界实测 |
| [`15-load-all-preview-pause-and-pagination-observer.md`](15-load-all-preview-pause-and-pagination-observer.md) | 变更 / 性能修复 | v2.18.5 | 真机 120/240 卡 A/B：加载途中点同一视频，iframe commit 289→754ms、FCP 412→916ms；分页观察器只响应分页栏变更（追加卡片不再强制布局）；暂停下沉到 `loadNextPage` 共享入口（按钮 + 自动瀑布流），并发挡重入，点开 `/v/` 预览后暂停 2.5s（可见预览延长，上限 15s）；补入 `scripts/record-click-freeze-trace.mjs`；2.18.5 本地构建实跑 240 卡 FCP 916→692ms；定向 29 用例通过 |
| [`16-list-panel-stream-pages.md`](16-list-panel-stream-pages.md) | 变更 / 修复 | v2.20.3 | 详情页「加入清单」面板改为流式分页：`fetchAllListPageEntries` 逐页回调、`loadAllListPages` 每页去重追加并重绘，`streaming` 状态显示「正在读取…」，完成后 `complete`、失败保留已载入页为 `partial`、容器替换丢弃旧分页；新增 5 条 jsdom 用例，无头 Chromium 路由夹具实测中间态与完成态 |

## 替代与废弃说明

- [`06-load-all-button-lifecycle-ui.md`](06-load-all-button-lifecycle-ui.md)（部分更新）：「加载全部」总数/百分比进度由 [`07-load-all-page-based-progress.md`](07-load-all-page-based-progress.md) 改为按页反馈。
- [`10-load-all-post-refresh-chunking.md`](10-load-all-post-refresh-chunking.md)（部分更新）：`filterMovieList` 分片屏障由 [`11-filter-translate-concurrency-restore.md`](11-filter-translate-concurrency-restore.md) 修正。

## 维护约定

- 本目录文档为已执行变更档案：正文不回改，后续变化新建后继文档并标注替代关系；仅修复相对链接。
- 本目录新增文档序号取本目录当前最大序号 + 1（仅本目录内连续，不跨主题目录累计编号）；同时更新本目录清单与 [`changes/README.md`](../README.md)。
- 相关问答与排障记录见 [`qa/README.md`](../../qa/README.md)。
