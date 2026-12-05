# 运行时性能热点治理：滚动、预加载解析与缓存写入、徽标刷新、大库读取

> **文档类型**：变更记录
> **状态**：已执行
> **生效版本**：v2.7.3
> **影响范围**：`AutoPagePlugin` 滚动路径、OtherSite 预加载请求与缓存写入、预加载徽标渲染、`getCarList` 读取语义
> **前置文档**：`docs/05-list-preload-and-history.md`、`docs/11-missav-and-finale.md`（§1.2 MissAV 首屏渲染提速）、`docs/76-filter-live-sync-and-status-list-linkage.md`

## 1. 背景

对真实站点（javdb.com / missav.ws）做全量性能取证后确认四处可优化点：

| 热点 | 证据 |
|---|---|
| AutoPage 滚动处理器无节流，每次 scroll 读 `loader.getBoundingClientRect()` | 120 帧滚动：不注入对照 72ms / 0 次 rect；注入后 264ms / **119 次 rect** |
| 预加载失败路径按 `httpRetryCount`（默认 3）重试，40 张卡 × 3 次排队 | 失败时队列排空约 20s；徽标 40 张全部 failed |
| 预加载命中缓存时「读整个 namespace → 改一条 → 整表替换」；徽标文本用 `.text()` 整体替换产生 childList mutation | 匹配到 200KB 搜索页时追加 517ms；追加期 DOM 记录 1075 条 |
| `getCarList()` 每次深拷贝整表（flag `storageCacheDeepCopy` 默认 true） | 2 万条：冷读 10.7ms、连续 5 次 25.3ms、heap 59.1MB |

此前的三个假设经实测修正：「幂等短路能消除大部分成本」被证伪（R3 全量包 `setAttribute`/`textContent` 无收益，同值写仅占 class 240 次中的 40 次）；同值/未变守卫只作为**零副作用的小优化**保留在 §2.4 / §2.6。O(n²) 扫描与观察者 rAF 合并证伪，未采用。

## 2. 方案

1. **滚动**：`TaskSupervisor` 新增 `intersectionObserver()`（abort 自动 disconnect）；AutoPage 用 `IntersectionObserver`（rootMargin = `preloadDistance`）维护 `loaderInRange`，滚动回调改为 rAF 合并且只在 `loaderInRange` 时 `checkLoad()`。`checkLoad` 对游离 loader 提前返回。保留「区间内滚动可重试」语义。
2. **预加载请求**：`GmHttp.get/gmRequest` 增加可选 `retryCount` 覆盖；预加载传 `1`（纯缓存预热失败不重试），失败徽标语义不变。
3. **缓存写入**：命中时改用 `writePersistentEntry` 单条增量写，不再整表替换。
4. **徽标刷新**：状态更新只改 `class`（值变化时）与既有文本节点的 `nodeValue`；整段文本替换改为 characterData mutation，页面级 childList observer 不再把徽标刷新当作新增内容。
5. **大库读取**：`getCarList()` 改为返回**数组浅拷贝**（`slice()`）：列表结构隔离、记录对象共享；记录字段写入本就集中在 `saveCar/updateCarInfo` 等存储操作。
6. **列表过滤的重复写**：`filterMovieList` 与 `renderItemStatusTag` 在 status-tag 内容未变时跳过「移除+重建」；`translate()` 命中缓存且 `title` 已是译文时跳过标题文本重写（此前每轮全量过滤都会重写每张卡）。
7. **清单阅读进度存储**：`getRatingMap/getLastUriMap/getReadSet` 增加按原始串命中的 memo；排序比较器每轮 O(n log n) 次取值不再重复 `JSON.parse`（写入改变原始串即自然失效）。

## 3. 实施

| 文件 | 改动 |
|---|---|
| `src/platform/runtime/task-supervisor.ts` | 新增 `intersectionObserver(callback, options)`，纳入 abort 清理 |
| `src/plugins/auto-page-plugin.ts` | 新增 `loaderInRange` / `scrollFrame`、`observeLoaderRange()`、`scheduleScrollCheck()`；`destroy()` 取消 rAF |
| `src/plugins/auto-page/ap-scroll.ts` | `checkLoad` 增加 `loader.isConnected` 守卫 |
| `src/platform/net/gm-http.ts` | `get`/`gmRequest` 新增可选 `retryCount` 覆盖 |
| `src/plugins/other-site/osp-preload.tsx` | 预加载 `retryCount=1`；缓存写改单条增量；徽标改 characterData 更新 |
| `src/plugins/list-page/lp-filter.tsx` | status-tag 内容未变时跳过移除/重建（过滤循环与单卡刷新两处） |
| `src/plugins/list-page/lp-translate.ts` | 缓存命中且标题已是译文时跳过重写 |
| `src/plugins/list-reading-status/lrs-storage.ts` | 评分/最近访问/已读集合按原始串 memo，消除排序期重复 `JSON.parse` |
| `src/platform/util/util-dom.ts` | `htmlTo$dom` 复用共享 `DOMParser`（惰性创建） |
| `src/platform/storage/car-list-ops.ts` | `getCarList` 深拷贝 → 数组浅拷贝 |
| `tests/weekly-recommend-preload.test.ts` | 补齐 `writePersistentEntry` mock 与 5 参调用断言 |

## 4. 验证

### 4.1 命令与结果

| 命令 | 结果 |
|---|---|
| `bun run build` | 通过，产物 1,588.40 kB（gzip 407.33 kB） |
| `bun run test` | 102 文件 / 1114 用例全部通过 |
| `bun run verify:userscript:e2e` | PASS（8 页面 / 89 项断言） |
| `bun run check:arch` | OK（528 modules / 467 source，跨域边全部登记） |
| `bun run check:structure` | OK |

### 4.2 真实站点前后对比（headless Chrome，禁缓存，前后取差）

| 指标 | 改动前 | 改动后 |
|---|---:|---:|
| 120 帧滚动主线程（对照 59–72ms） | 264ms，119 次 rect | 164–174ms，**0 次 rect** |
| 预加载失败排空时间 | ~20s | **~2.0s**（重试 3→1） |
| 追加 40 卡，预加载成功（2KB 页面） | — | 370ms / 60 布局 / 1075 记录 |
| 追加 40 卡，预加载成功（50KB 页面） | — | 392–418ms / 57–63 布局 / **795 记录** |
| 追加 40 卡，预加载成功（200KB 页面） | — | 517ms / 56 布局 / 1075 记录 |
| 2 万条 `car_list`：`getCarList` 冷读 / 连续 5 次 | 10.7ms / 25.3ms | **5.6ms / ~0ms** |
| 2 万条 `car_list`：启动后 heap | 59.1MB | **25.5MB** |
| 已有 40 个 status-tag 时，追加 1 卡触发的整页过滤（同一 profile 两轮） | DOM 记录 509 / 521，status-tag 变更 83 / 85 | **17 / 17 记录，status-tag 变更 1 / 1** |

说明：真实 missav 搜索页在 headless + CORS 下不可直接取得，尺寸用 CDP `Fetch.fulfillRequest`（带 `Access-Control-Allow-Origin`）合成的 2KB / 50KB / 200KB 三档测量；200KB 一档追加多出约 120ms 为 40 次整页解析成本。大库对比为同一 profile 第二次导航（模块已解析），heap 绝对值受上一场景缓存影响，趋势可信。

## 5. 已知限制

- 清单详情页 `processAllItems()` 每批 mutation 全量扫描 `li` 的 O(n²) 风险**未验证**：未登录访问清单详情 302 到 `/login`，无法在真实站点测量，本轮未改。
- missav 在 headless 落在 Cloudflare 挑战页且 CSP 拦截 CDN，相关页面数据无意义，已剔除。
- 详情页 / 排行榜 / 清单页均需登录，未覆盖。
- 未采集真实用户 RUM / INP，以上均为实验室数据。