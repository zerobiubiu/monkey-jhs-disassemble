# 146 「加载全部」后两次同步大任务拆分

> **文档类型**：变更记录 / 性能修复
> **状态**：已执行；`filterMovieList` 分片屏障已由 v2.18.3 修正，见 `docs/147-filter-translate-concurrency-restore.md`
> **生效版本**：v2.18.2
> **影响范围**：清单页「加载全部」完成后的列表过滤与预加载入队

## 背景

用户用 `scripts/load-all-perf-probe.user.js` 在真实清单（500 卡）采集到报告：

| 指标 | 数值 |
|---|---:|
| 逐页加载阶段帧 p95 / max | 12.5ms / 50ms |
| 逐页加载阶段长任务 | 0 |
| `working`（整理中）长任务 | **588ms** |
| `success` 后 31ms 长任务 | **335ms** |
| `success` 阶段最大帧间隔 | **668.9ms** |
| 全部长任务 | 4 个 / 1106ms |
| DOM | 500 卡 / 17,443 节点 / 500 图片 / 500 状态标签 / 500 预加载徽标 / 500 VLT 标签 |

结论：卡顿不在逐页拉取和追加，而在所有卡片就位后的「整理中」到 success 前后。

## 报告的限制

- `mutationObservers` 为空：探针在页面上下文包装 `MutationObserver`，主脚本在 Tampermonkey 沙箱中创建观察者，未命中同一构造器。
- `loaf.scripts` 为空、`styleLayoutMs=0`：长任务没有脚本或样式布局归属，不能再向下直接指到函数。
- 因此只能按时间点、代码路径和循环特征推断，不能把 588ms / 335ms 当作已证明的函数耗时。

## 分析与改动

### 1. 588ms 落在 `scheduleBulkLoadRefresh` 窗口

`src/plugins/auto-page/ap-scroll.ts` 在加载结束后进入「整理中」，按 PageSort → ListPage → StatusFilter → OtherSite 顺序刷新一次。其中 `ListPage.refreshAfterBulkLoad()` 会调用 `filterMovieList`，对 500 张卡并发执行 `itemEls.map(async ...)`：

- 每张卡做 `findCarNumAndHref`、状态集合查询、`outerHTML` 比较、可能注入 `status-tag`，直到 `await plugin.translate()` 才让出；
- 500 张卡的同步前段合并在一个任务内，和 588ms 的 `working` 长任务吻合。

改为每 40 张一片：

- `src/platform/util/util-misc.ts` 新增 `yieldToMain()`（`setTimeout(0)` 产生新宏任务）；
- `src/plugins/list-page/lp-filter.tsx` 用 `processItem` + 分片 `Promise.all`，片间 `await yieldToMain()`；
- 过滤结果、计数、注入顺序不变，只是把单个长任务拆成多个短任务。

### 2. 335ms 落在 success 后的预加载入队

`OtherSitePlugin.refreshAfterBulkLoad()` 在成功态之前触发 `preloadListPage(this).then()`，但不等待它：

- `preloadListPage` 读取缓存和 `car_list` 后，对 500 张卡同步遍历、提取番号、逐个站点 `enqueuePreloadTask` 并刷新徽标；
- success 在它完成前就已渲染，后续 500 卡入队形成 success 后的 335ms 长任务，对应报告里的 500 个预加载徽标。

改为每 40 张一片，片间 `await yieldToMain()`；保留首片同步执行，确保同一轮的重复 `preloadListPage` 调用仍能看到已入队任务（首次实现曾在函数入口先 `yield`，测试捕获到同一任务被入队两次，已回退该入口 `yield`）。

另外，`enqueuePreloadTask` 原先每次入队都执行：

```ts
plugin.preloadQueue.getTasks().some((task) => task.key === key)
```

`getTasks()` 每次复制 running + pending 快照；500 卡 × 多站点入队时是 O(N²)，正好可能吞掉 success 后的大部分 335ms。现在 `AsyncTaskQueue` 维护 `key → 未完成计数` 的 Map，新增 `has(key)` 做 O(1) 判定：

- 入队时计数 +1；任务完成/取消等待中任务时计数 -1，归零删除；
- 执行中的任务取消只置标记，仍保留计数到任务真正结束；
- 同一 key 允许重复入队时计数仍正确，`has()` 不会因取消一个副本而误报 false。

`enqueuePreloadTask` 改为 `plugin.preloadQueue.has(key)`，不再逐次复制整队列。新增 `tests/async-task-queue.test.ts` 覆盖等待中/执行中/重复键/空键与完成后清理。

## 实施文件

| 文件 | 改动 |
|---|---|
| `src/platform/util/util-misc.ts` | 新增 `yieldToMain()` |
| `src/plugins/list-page/lp-filter.tsx` | `filterMovieList` 500 卡分片处理，每 40 卡让出主线程 |
| `src/plugins/other-site/osp-preload.tsx` | `preloadListPage` 500 卡分片入队，每 40 卡让出主线程；去重改 `preloadQueue.has(key)` |
| `src/kernel/async-task-queue.ts` | 新增 O(1) `has(key)`，维护 key 计数并在完成/取消时清理 |
| `tests/async-task-queue.test.ts` | 覆盖 `has` 的等待中/执行中/重复键/取消/空键 |
| `package.json` / `vite.config.ts` | 版本 2.18.1 → 2.18.2 |
| `CHANGELOG.md` | v2.18.2 条目 |

## 验证

| 命令 | 结果 |
|---|---|
| `bunx tsc -b` | 通过 |
| `bun run lint` | 通过 |
| 定向测试 5 文件 | 46 用例通过（含首次分片入口导致重复入队的失败，已修复后复跑） |
| `bun run test` | 136 文件 / 1466 用例通过 |
| `bun run build` | 637 modules，2,154.33 kB / gzip 533.13 kB |
| dev-sandbox 512 卡 | 「加载全部」success，512 卡，无 pageerror；长任务 0，帧 max 24.9ms（克隆卡无真实状态/预加载徽标，只验证分片未破坏流程） |
| `check:version` | 通过（userscript 2.18.2 = package.json 2.18.2） |

## v2.18.2 真机复测（2026-12-11）

同一清单、同一浏览器（Chrome 159，1206×828，DPR 2.2），501 卡：

| 指标 | v2.18.1 | v2.18.2 | 变化 |
|---|---:|---:|---|
| 加载阶段帧 p95 | 12.5ms | 6.4ms | 更好 |
| 长任务总数 / 总时长 | 4 / 1106ms | 6 / 801ms | 总时长 -27% |
| 最长长任务 | 588ms | **312ms** | -47% |
| LoAF blocking | 760.3ms | 410.3ms | -46% |
| `working` 帧 p95 | 137.5ms | 131.3ms | 仍高 |
| `success` 最大帧 | 668.9ms | **368.8ms** | -45% |
| 总时长 | 6244.9ms | 6944.3ms | +699ms |

结论：

- 原 588ms 的 `working` 任务已拆成 109/88/58/56ms 等片段；原 success 后的 335ms 长任务已消失。
- 但 `working` 期间仍有 **312ms（5.19s）** 和 **178ms（5.50s）** 两个大任务；40 卡分片仍不够细，或还有未分片步骤（优先怀疑 `syncAllBadges`）。
- `success` 的 368.8ms 最大帧发生在 5.70s 后，**之后没有 >50ms 长任务**，说明剩余冻结主要是合成/绘制，不是 JS 长任务；501 张封面仍带 `filter + will-change`，必须做 A/B，不能直接改 CSS。
- 分片使总时长增加约 0.7s，换取了 success 长任务消失；是否接受这个权衡，要看用户对总加载时间的容忍度。

## 后续验证建议

1. 安装 v2.18.2，重新运行 `__JHS_PERF__.start()`；预期 `working` 的 588ms 与 success 后的 335ms 分裂为多个 <50ms 任务，`success` 最大帧不应再接近 668.9ms。
2. 若长任务仍未下降，说明 588ms/335ms 不是这两个循环：在 `scheduleBulkLoadRefresh` 四个步骤前后加 `performance.mark`，或录 DevTools Performance 看具体函数。
3. 500 张封面仍带 `filter + will-change`；若长任务已消失但鼠标仍卡，再做一次移除静态 `will-change` 的 A/B（`docs/144` 记录过沙箱 Layerize 51→42ms，不能据此断言真机收益）。

## 已知限制

- v2.18.2 真机复测仍有 312ms（5.19s）与 178ms（5.50s）长任务；探针缺脚本归属，尚未证明是 `syncAllBadges`、某个 40 卡分片还是 GC。
- `success` 的 368.8ms 最大帧后没有 >50ms 长任务，说明剩余冻结主要是合成/绘制/图像解码，不在 JS 长任务内；本次未改 501 张封面的 `filter + will-change`，需按 `docs/144` 的 A/B 方法单独验证 CSS。
- 分片让总时长从 6244.9ms 增加到 6944.3ms（约 +0.7s），换取 success 长任务消失；这是明确的性能取舍。
- 预加载分片只拆分主线程入队，不改变网络并发或缓存策略。
