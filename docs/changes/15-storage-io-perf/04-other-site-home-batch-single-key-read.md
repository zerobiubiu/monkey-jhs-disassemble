# 首页/列表页 otherSite 预加载缓存改为批量单键读取

> **文档类型**：变更记录 / 性能优化
> **文档状态**：✅ 已执行
> **影响范围**：`PersistentDataStore`/`IndexedDbBackend` 新增批量主键读取；`OtherSitePlugin` 首页/列表页徽标同步与预加载缓存检查；按 §10.1 拆分 `osp-preload` 与 `persistent-data-store`；不改变存储格式
> **前置文档**：[`02-persistent-lazy-car-list-chunk-vlt-io.md`](02-persistent-lazy-car-list-chunk-vlt-io.md)、[`03-car-list-full-read-raw-idb.md`](03-car-list-full-read-raw-idb.md)、[`storage-io-optimization-plan.md`](../../architecture/storage-io-optimization-plan.md)
> **替代文档**：无
> **生效版本**：v2.20.2

## 1. 背景

v2.20.0 已将 `otherSite` 纳入 `LAZY_PERSISTENT_NAMESPACES`，但 v2.20.1 最终真机诊断显示首页 `/` 上 `otherSite` 仍然 `loadedInStore=true`，读取 12,844 条 / 0.99MB 耗时 **71.3ms**，是 eager 合计约 35.8ms 之外最大的启动期 PersistentData 开销。

原因：

- `osp-preload-observer.ts` 的 `syncPreloadBadges` 调用 `ensurePersistentNamespaceLoaded('otherSite')` + `readPersistentMap('otherSite')`，为了给首页当前 40 张卡片初始化预加载徽标而加载整个 namespace。
- `osp-preload.tsx` 的 `preloadListPage` 为了判断当前卡片是否有未过期缓存，再次调用 `ensurePersistentNamespaceLoaded('otherSite')` + `readPersistentMap('otherSite')`。
- 首页/列表页实际只需要「当前可见卡片 × 启用站点」的几十个 cache key；PersistentData 已有单键读取 `readEntry` 与主键读取 `getRecord`（诊断 `singleKeyGetMs=0ms`），但缺少一次事务读取多个主键的批量接口。

同时触发了项目 `AGENTS.md` §10.1 大文件拆分规则：改动前 `osp-preload.tsx` 已超过 500 行，`persistent-data-store.ts` 639 行，新增代码前需拆分并记录评估结论。

## 2. 方案

- **批量主键读取接口**：
  - `PersistentDataBackend` 增加可选 `getRecords?(ids)`；`IndexedDbBackend` 在单个 readonly 事务里对每个主键发起 `get`，按请求完成收集记录。
  - `PersistentDataStore.readEntries(namespace, entryKeys)`：先去重；本页内存记录（含尚未落盘写入）优先；lazy namespace 只从后端按主键批量读取，不触发 `loadNamespaceRecords`；后端无批量接口时回退逐主键 `getRecord`，两者都缺失时回退 `ensureNamespaceLoaded`；已加载 namespace 未命中的键直接视为不存在。
  - 导出 `readPersistentEntries(namespace, entryKeys, legacyKey)`：迁移激活时走 `readEntries`；未激活时旧 localStorage 映射只解析一次后返回命中项。
- **共享页面缓存层（避免两处各自读取/反复读取）**：
  - 新增 `osp-preload-cache.ts` 统一缓存键格式、可见卡片收集与批量读取；`syncPreloadBadges` 与 `preloadListPage` 都经由它读取 `otherSite`。
  - 每插件实例使用 `WeakMap` 维护页面缓存：正缓存与负缓存（未命中记为 `undefined`）均复用；同一批 key 在页面内只访问一次后端，`syncAllBadges` 后续 mutation 触发时直接使用缓存。
  - 同一插件实例的读取通过 promise 队列串行化；并发调用（如推荐打开事件同时触发徽标同步与预加载）排队复用前一批结果，不产生重复事务。
  - 本页预加载或探测成功写入 `otherSite` 时调用 `rememberOtherSiteCacheEntry` 更新页面缓存（`doPreloadSite`、`probeSite`），后续徽标同步可直接看到新写入值；读取期间恰好写入同 key 时保留新值。
- **徽标与预加载解耦**：
  - `syncPreloadBadges` 通过共享缓存助手只读取当前可见卡片 × 启用站点的 cache key，按原逻辑渲染 `success` / `queued` / `requesting`；读取异常保持原行为（`clog.warn` 并返回）。
  - `preloadListPage` 收集当前可见卡片、跳过 `data-hide` 与番号提取失败项，生成启用站点（排除 `initUrl`）的 cache key 并批量读取；随后沿用原有 40 卡分片、`yieldToMain()`、可见范围复核、`condition`/`blockedSiteIds` 判断与 `enqueuePreloadTask` 入队逻辑；日志计数与顺序保持。
- **写入路径不变**：命中后仍通过 `writePersistentEntry` 写单条 `otherSite` 记录；`otherSite` namespace 在首页/列表页保持未加载状态，只有备份导出/缓存统计等显式整表场景才加载。不改变 PersistentData 存储格式与旧数据。
- **§10.1 文件拆分评估与执行**：
  - `osp-preload.tsx` 585 行 → **447 行**：抽出 `osp-preload-cache.ts`（135 行，缓存批量读取/复用/负缓存/串行队列）与 `osp-preload-badge.tsx`（123 行，徽标 DOM 渲染）。职责分别为编排、缓存读取、徽标展示，拆分后均 <500 行。
  - `persistent-data-store.ts` 720 行 → **292 行**：抽出 `persistent-data-store-core.ts`（448 行，`PersistentDataStore` 类与 namespace 常量）。门面文件保留 `persistentDataStore` 单例与旧 localStorage 兼容读写 helper。未把 legacy helper 再拆为独立文件：helper 依赖该单例，独立文件会与门面形成循环导入或需要改动全部调用方导入路径；当前按「核心类 vs 门面/单例/兼容层」拆分后两个文件均 <500 行，公共 API 与现有导入路径保持不变。
  - 相关文档同步：`docs/modules/other-site.md` 文件清单与规模、`docs/reference/plugin-catalog.md` §2 文件数、`ARCHITECTURE.md` 平台文件数。
- **未采用方案**：没有把 `otherSite` 缓存改成 DOM 内联或独立小库；没有在首页取消徽标检查（会丢失缓存命中提示）；没有继续全量加载后裁剪（71ms 读取仍存在）；没有做成全局跨插件缓存或跨标签实时失效（原实现加载后同样不主动感知其他标签页写入，保持页面级读取语义）。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/platform/storage/persistent-data-backend.ts` | `PersistentDataBackend` 增加可选 `getRecords(ids)`；`IndexedDbBackend` 单事务批量 `get` 主键实现 |
| `src/platform/storage/persistent-data-store-core.ts` | 由原 store 拆出的核心模块：`PersistentNamespace`、`PERSISTENT_DATA_NAMESPACES`、`LAZY_PERSISTENT_NAMESPACES`、legacy key 映射、`recordId`、`PersistentDataStore` 类 |
| `src/platform/storage/persistent-data-store.ts` | 改为门面：re-export 核心与后端公共 API；保留 `persistentDataStore` 单例、启动/备份协调、旧 localStorage 兼容读写 helper；新增 `readPersistentEntries`（localStorage 兼容一次解析） |
| `src/plugins/other-site/osp-preload-cache.ts` | 新增共享缓存层：`OTHER_SITE_PRELOAD_CACHE_KEY`、`buildOtherSiteCacheKey`、`collectVisiblePreloadItems`、`readOtherSitePreloadCache`（WeakMap 正/负缓存 + 串行队列）、`rememberOtherSiteCacheEntry` |
| `src/plugins/other-site/osp-preload-badge.tsx` | 新增徽标渲染模块：`updatePreloadStatus` 及徽标节点缓存/样式切换（原 `osp-preload.tsx` 移出） |
| `src/plugins/other-site/osp-preload-observer.ts` | `syncPreloadBadges` 改用 `collectVisiblePreloadItems` / `readOtherSitePreloadCache`，仅查可见卡片 cache key，不再 `ensurePersistentNamespaceLoaded('otherSite')` / `readPersistentMap` |
| `src/plugins/other-site/osp-preload.tsx` | `preloadListPage` 改用共享缓存助手与 `buildOtherSiteCacheKey`；`doPreloadSite` 写入时 `rememberOtherSiteCacheEntry`；移除徽标渲染实现；`$item` 参数去 `any` |
| `src/plugins/other-site/osp-probe.tsx` | 成功写入 `otherSite` 缓存时同步 `rememberOtherSiteCacheEntry` |
| `tests/weekly-recommend-preload.test.ts` | 持久化模块替身改为 `readPersistentEntries`/`readPersistentEntry` 单键读取并统计调用次数；新增「首页徽标同步与预加载复用同一批缓存读取」用例；更新 `updatePreloadStatus` 导入位置 |
| `tests/persistent-namespace-refresh.test.ts` | 新增 `readEntries` 用例：lazy namespace 批量主键读取不加载整表；本页未落盘写入优先；无批量/单键后端回退整表加载 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md` | 版本 v2.20.2、更新日志与文档索引 |
| `docs/modules/other-site.md`、`docs/reference/plugin-catalog.md`、`ARCHITECTURE.md` | 同步拆分后文件清单/文件计数（other-site 15 文件；platform 92、基座合计 101；storage 21） |

## 4. 执行验证记录

### 执行环境

2026-12-18，Windows，仓库 Bun / TypeScript / Vite 8 / Vitest 4；Node v26.x。真机验证需用户更新 v2.20.2 构建后在 JavDB 首页运行诊断。

### 验证命令与实际输出

| 命令 | 实际输出 | 结论 |
| :--- | :--- | :--- |
| `bunx tsc -b --pretty false` | 无输出，退出码 0 | 通过 |
| `bun run lint` | 无告警/错误，退出码 0 | 通过 |
| `bun run lint:css` | 无告警/错误，退出码 0 | 通过 |
| `bunx vitest run tests/weekly-recommend-preload.test.ts tests/persistent-namespace-refresh.test.ts tests/persistent-data-migration.test.ts` | `Test Files 3 passed (3)`；`Tests 28 passed (28)`；`Duration 1.39s` | 预加载、缓存复用与批量读取相关测试通过 |
| `bun run test` | `Test Files 140 passed (140)`；`Tests 1549 passed (1549)`；`Duration 10.96s` | 全量测试通过（较 v2.20.1 新增 4 条：3 条 `readEntries` + 1 条首页缓存复用） |
| `bun run build` | `646 modules transformed`；`dist/monkey-jhs-disassemble.user.js 2,249.82 kB │ gzip: 554.08 kB`；`✓ built in 926ms` | 构建通过 |
| `bun run check:structure` | `check-structure: OK (498 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过（拆分后全部文件 <500 行；软上限已评估） |
| `bun run check:arch` | `check-arch: OK (574 modules, 498 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)` | 通过 |
| `bun run check:alias` | `check-alias: OK (8 个架构别名在 tsconfig.app.json / vite.config.ts / vitest.config.ts 三处一致)` | 通过 |
| `bun run check:selectors` | `check-site-selectors: OK (78 files, 233 literals; 1 file(s) below baseline — 可下调基线)` | 通过（新徽标模块改用注册表 `listTitle`，未新增裸选择器） |
| `bun run check:version` | `check-version-sync: OK (userscript 2.20.2 = package.json 2.20.2)` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 101 core files)`；`check-doc-links: OK (241 个文档链接有效; 23 个目录 README 齐备; 15 个主题目录 / 169 个编号文档按层级编号并已入索引)` | 通过 |

### 验证结论与已知限制

- 首页/列表页代码路径不再调用 `ensurePersistentNamespaceLoaded('otherSite')` 或 `readPersistentMap('otherSite')`（全仓 grep 复核无残留调用）；`syncPreloadBadges` 与 `preloadListPage` 只按当前可见卡片 × 启用站点读取主键，典型首页 40 卡 × 1 启用站点约 40 个 key，而不是 12,843 条整表。
- 两处共用 `osp-preload-cache.ts`：首页初始 `handle()` 的徽标同步先完成一次批量读取，随后 `preloadListPage` 与推荐/变更触发的 `syncAllBadges` 复用正/负缓存，不再各自读取存储；并发调用通过队列串行合并。单测已断言典型首页流程 `readPersistentEntries` 仅调用 1 次。
- **已证**：单次真机诊断确认 `otherSite` 没有被整表加载进内存（`loadedInStore=false`）；单测（内存后端）覆盖批量主键读取、内存优先、回退与页面缓存复用；构建/全量测试通过。
- **未证（不可由 `loadedInStore=false` 推出）**：真实浏览器中 `IndexedDbBackend.getRecords` 批量事务是否成功执行、`syncPreloadBadges`/`preloadListPage` 是否没有走 catch 提前返回、首页徽标/预加载队列是否正常、批量事务实际耗时。若 `getRecords` 抛错，两个调用方都会 `catch` 后直接 return，同样保持 `otherSite.loadedInStore=false`，但会打印「加载外站预加载缓存失败」并导致徽标/预加载失效。本次诊断 JSON 不包含控制台日志与徽标/队列状态，无法排除该失败路径。
- 真机预期：刷新首页后诊断输出 `persistent.namespaces.otherSite.loadedInStore=false`（此前为 true）。注意诊断本身直接打开 `JAV-JHS-PersistentData` 扫描 `otherSite` 的 `readMs`（此前约 71ms），那是诊断测量行为而非页面启动加载成本，因此该字段仍会显示约 70ms；应以 `loadedInStore=false` 和页面启动体感/Performance trace 判断优化效果。诊断菜单 `persistent.totalMs` 也仍包含该测量扫描。
- **2026-12-18 07:29 UTC 真机诊断（`version=dev`，`path=/`，v2.20.2 构建；仅证明整表未加载）**：`persistent.namespaces.otherSite.loadedInStore=false`（此前 true；`count=12844`，诊断自身扫描 `readMs=63.7ms` 属测量）；`translate`/`dmmVideo`/`otherSiteDmm`/`screenShot` 均为 false；`visitHistory.loadedInStore=true`（52.3ms）为本次运行中 `VisitHistoryPlugin.refreshHistory()` 的独立行为，与 `otherSite` 改动无关。eager 各 namespace 合计约 **29.3ms**（`externalVisit` 21.4、`vltPending` 6.0、其余约 1.9ms）；`singleKeyGetMs=0.2ms`、miss 0ms。**首页徽标/预加载队列与无「加载外站预加载缓存失败」警告仍待用户现场确认。**
- 同次真机 `carList`：`count=86440`、`meta.revision=8/nextSeq=86441/nonEmptyBuckets=32`、`readMs=79.7ms`（`rawRead.readMs=72.7ms`、`parseMs=0`、`orderMs=1.4ms`、`metaReadMs=5.5ms`、`attempts=1`、`usedFallback=false`、`bucketSample=4.5ms`、`stringifyMs=23.9ms`）；raw IDB 读存在波动但解析/顺序恢复保持近零；`writeBench` 2,714 条 put 3.3ms/get 1.5ms；GM 小键 0ms、1MB 读 0.1ms、600KB 写 3.4ms；`jhs_vlt_lists_content_hash` 23 字节仍有效；localStorage 27 键 / 6,242B。
- 页面缓存为单页生命周期缓存，不主动失效其他标签页写入的 `otherSite` 条目；这与原实现「首次加载 namespace 后读取内存镜像」的可见性一致，后续如需跨标签实时更新可另接刷新机制。
- 未改变 `otherSite` 条目结构、TTL、预加载并发、Cloudflare 拦截与徽标/筛选交互；首页日志的「已缓存 / 入队」计数逻辑保持一致。

## 5. 后续验证建议

1. 更新 `dist/monkey-jhs-disassemble.user.js`（v2.20.2）并刷新 JavDB 首页。
2. 确认首页外站预加载徽标、筛选栏计数与预加载队列行为正常；日志「已缓存 N | 入队 M 个任务」与更新前一致。
3. 运行「🧪 存储 IO 诊断」一次，检查 `persistent.namespaces.otherSite.loadedInStore` 是否变为 `false`（以及 `translate`/`dmmVideo`/`otherSiteDmm`/`screenShot`/`visitHistory` 仍为 `false`）。
4. 如需精确启动收益，录制一次首页加载 Performance trace 对比 v2.20.1；或观察 `car_list` 仍按原逻辑加载 49ms、`otherSite` 71ms 不再计入页面启动。
