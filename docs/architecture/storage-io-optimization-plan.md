# 存储 IO 与启动性能优化方案

> **文档类型**：架构规划（性能优化）
> **文档状态**：已执行（代码与全量测试已落地；真实浏览器长任务 trace 与用户现场 GM 计时待复测）
> **影响范围**：`PersistentDataStore` 启动加载、大 namespace 缓存、`car_list` 存储读写、VLT DB/发布、GM 同步残留 IO、测量工具
> **前置文档**：[`01-gm-snapshot-small-keys-and-io-scheduling.md`](../changes/15-storage-io-perf/01-gm-snapshot-small-keys-and-io-scheduling.md)、[`16-upgrade-auto-migration-legacy-data.md`](../changes/02-foundation/16-upgrade-auto-migration-legacy-data.md)、[`missav-cross-site-flow.md`](missav-cross-site-flow.md)、[`tech-debt.md`](tech-debt.md)
> **生效版本**：v2.20.0（阶段 v2.19.8–v2.20.0）；详细变更见 [`02-persistent-lazy-car-list-chunk-vlt-io.md`](../changes/15-storage-io-perf/02-persistent-lazy-car-list-chunk-vlt-io.md)

## 1. 背景与基线

### 1.1 已完成（本方案不重复）

- v2.19.7：黑名单迁移兼容 `actress`/`names`，`lp-filter` 孤儿记录降级过滤，不再输出 console.error（[`15-blacklist-migration-names-and-orphan-fallback.md`](../changes/02-foundation/15-blacklist-migration-names-and-orphan-fallback.md)）。
- v2.19.8：GM 快照小键（`jhs_car_status_schema` / `jhs_car_status_snapshot_rev` / `jhs_vlt_lists_snapshot_rev` / `jhs_vlt_lists_last_sync`）；页面加载不再读 MB 级整包；`needsSync` 收敛为仅 schema 升级或 24h 兜底（[`01-gm-snapshot-small-keys-and-io-scheduling.md`](../changes/15-storage-io-perf/01-gm-snapshot-small-keys-and-io-scheduling.md)）。
- v2.19.9：升级自动迁移旧数据（schema v7 孤儿黑名单补建；旧 GM 整包自动补写小键，旧键保留；[`16-upgrade-auto-migration-legacy-data.md`](../changes/02-foundation/16-upgrade-auto-migration-legacy-data.md)）。

### 1.2 实测基线（2026-12-17，`/actors/RnZg` 页面）

| 对象 | 数据量 | 实测耗时 | 触发频率 |
| :--- | :--- | :--- | :--- |
| `JAV-JHS-PersistentData/records` | 133,680 条 / 27.59MB | `getAll()` 436–592.7ms | 每次页面加载（`boot.ts:51`） |
| ↳ `translate` | 81,425 条 / 17.29MB（62.7%） | 含在上行；`getNamespace()` 每次全表扫描并重建对象 | 每次启动 + 每次读缓存 |
| ↳ `dmmVideo` | 8,340 条 / 3.51MB | 含在上行 | 每次启动 |
| ↳ `otherSite` / `otherSiteDmm` | 12,843 条 / 2.21MB；9,841 条 / 1.60MB | 含在上行 | 每次启动 |
| ↳ `visitHistory` / `screenShot` / `externalVisit` | 1.30MB / 0.94MB / 0.64MB | 含在上行 | 每次启动 |
| `car_list` | 86,419 条 / 15.93MB | 读 31.5–54.3ms；写基准 36.1–41.6ms；`stringify` 22.7ms；`parse` 16.3ms | 单条保存读+写整表（约 80ms/次） |
| `vlt_movies` 等 4 键 | 2.7MB / 132.5KB / 2.9KB / 0.4KB | `get` 9.1ms + 3.3ms + …；写回 4 键 | 每次清单变更 `withState` |
| `favorite_actresses` | 590KB / 1,440 条 | get 2.1ms | 伴随部分 car 保存 |
| GM 快照整包（旧路径） | gzip 1.67MB → base64 约 2,274KB / 87.9ms（raw `car_list`） | v2.19.8 已去掉每页/每次发布回读与每次变更重发；仍需在脚本内实测 GM 读写耗时 | 阈值/每日/手动全量发布 |
| `localStorage` | 27 键，最大 2.7KB | 可忽略 | — |

遗留的 Phase 2/3（PersistentData 懒加载、`car_list` 拆分、VLT/GM 残余）均未开始。

## 2. 目标与验收口径

- **启动**：`PersistentDataStore.initialize()` 不再读取 27.59MB 全量；按需加载 namespace / 单键读取；actor 页不加载 `translate`。
- **交互**：单次收藏/已看/屏蔽不再整表读写 `car_list`；列表过滤/清单勾选的 IDB 与 GM IO 不随历史数据总量线性放大。
- **兼容**：旧版数据自动迁移且不丢失；旧 GM 键、旧备份格式、旧版 MissAV 消费端继续可用；任何优化不得要求用户手动清库。
- **可验收**：每阶段给出探针/诊断数据对比、受影响测试与全量门禁结果；不以“看起来更快”为验收依据。

## 3. 方案总览

| 工作流 | 优先级 | 内容 | 依赖 | 风险 |
| :--- | :---: | :--- | :--- | :--- |
| WS-E | P0 前置 | 脚本内 GM/IDB IO 测量入口与基准确认 | 无 | 低 |
| WS-A | P0 | `PersistentDataStore` 懒加载 + `translate` 单键异步读取 + 其余大 namespace 去启动加载 | WS-E 基线；`persistent-data-backend` 现有 namespace 索引 | 中高（跨调用面） |
| WS-B | P1 | `car_list` 拆分存储（分块/按条）+ 自动迁移 | WS-E；与 WS-A 分开发布避免存储层双改 | 中高（数据一致性） |
| WS-C | P2 | VLT `withState` 减写 / VLT 发布去重 / GM delta journal 与快照压缩 | WS-E 测量 | 中（跨站协议） |
| WS-D | P3 | `favorite_actresses`、`getCarList` 调用次数、小缓存细节 | WS-A/WS-B 后复测 | 低 |

## 4. 详细方案

### 4.1 WS-E：测量与诊断（P0 前置）

1. **脚本内诊断入口**（临时或保留在诊断菜单）：在 `CarListReaderPlugin` 或独立诊断菜单注册命令，于沙箱内测量：
   - `GM_getValue` / `GM_setValue`：`jhs_car_status_data`、`jhs_car_status_delta`、`jhs_vlt_lists_data`、小键与大 JSON 的耗时；
   - `storageManager.forage.getItem/setItem('car_list')`（读、写、stringify/parse）；
   - `persistentDataStore` 各 namespace 的 `loadNamespaceRecords` / 单键 `get` 耗时；
   - 输出到控制台并复制到剪贴板（与既有诊断菜单风格一致）。
   - 页面控制台无法访问 GM 存储，脚本内诊断是 GM 计时的唯一可靠入口；不引入生产网络/存储写副作用（写基准使用独立临时键并删除）。
2. **页面探针复测**：复用已用过的只读控制台探针，记录 `PersistentDataStore` 各 namespace、`car_list`、`localStorage` 基线；每次阶段发布前后各测 2–3 次取区间，注意冷/热盘波动。
3. **真实交互 trace**：Chrome Performance 录制页面加载、收藏/已看切换、清单勾选、列表筛选，记录长任务与主线程阻塞；作为最终验收证据。

**验收**：诊断命令可重复输出稳定数据；至少完成当前版本（已含 v2.19.8 小键优化）的复测基线，确认剩余大头排名仍为 `PersistentDataStore` > `car_list` > VLT/GM。

### 4.2 WS-A：PersistentData 懒加载与按需读取（P0）

#### A1 存储层接口与状态

- 现状：`boot.ts:51` → `persistentDataStore.initialize()` → `backend.loadRecords()`（`getAll()` 全表）→ `records: Map<id, record>`；所有 `readPersistentMap` / `getNamespace` / `exportNamespaces` 都是同步依赖全量 Map。
- 目标模型：
  - 初始化参数化：`initialize({ lazyNamespaces })`（或等价配置）只加载**核心小 namespace**（`syncSession`、`carSyncIntent`、`vltPending`、`reflowJournal`、`reflowRollback`、`actressInfo`、`scoreInfo`），把大缓存列为 lazy：
    `translate`、`dmmVideo`、`otherSite`、`otherSiteDmm`、`visitHistory`、`screenShot`。
    （原计划还包含 `externalVisit`；实施时因其同步读写 API 暂保留 eager，实际见 §9。）
  - `IndexedDbBackend` 复用已有 `namespace` 索引：
    - `loadNamespaceRecords(namespace)` 已存在；
    - 新增 `getRecord?(id)`（主键 `records.get(id)`）供单键异步读取；
    - 可选 `loadRecords` 仅作兼容/迁移路径。
  - `PersistentDataStore` 增加：
    - `loadedNamespaces: Set`、`lazyNamespaces: Set`、单飞 `loadingNamespaces: Map<string, Promise<void>>`；
    - `ensureNamespaceLoaded(namespace)`：按需用 `loadNamespaceRecords` 合并进 `records`；
    - `readEntry<T>(namespace, entryKey)`：先查内存（覆盖尚未落盘的写入），未加载且 backend 有 `getRecord` 时直接读单条；无则 `ensureNamespaceLoaded` 后查内存；
    - `getNamespace()` 改为按 namespace 索引（`byNamespace`）遍历，未加载且为 lazy 时**显式抛错**（fail fast，避免静默返回空对象造成漏读/误覆盖）；仅对 eager namespace 保持同步可用；
    - 写入路径（`set` / `setMany` / `delete`）不需要预加载：先写内存镜像再排队后端写，保持现有写队列与回滚/校验语义；
    - `replaceNamespace` / `clearNamespace` / `refreshNamespace`：若目标 namespace 未加载，先 `await ensureNamespaceLoaded(namespace)` 或在后端按 namespace 索引删除；禁止在未加载时只替换内存导致旧后端记录残留；
    - 保留 `readPersistentMap` 等同步包装的现有语义，但 lazy namespace 的调用点必须改为 `await ensureNamespaceLoaded(...)` 或 `readPersistentEntry` 异步接口；旧 localStorage 未激活回退路径不变。
- 迁移安全：`migratePersistentData` 执行期间（迁移未完成/清理阶段）不受懒加载影响——这些阶段仍需加载待迁移 namespace，或保持全量加载直到迁移完成。

#### A2 调用点迁移清单

| namespace | 现状调用点 | 方案 |
| :--- | :--- | :--- |
| `translate` | `list-page-plugin.tsx:141`（handle 全量读取）；`translate-plugin.tsx:76`（每次翻译全量读取+复制）；`lp-translate.ts` 读写 | 去掉列表页全量加载；`translate-plugin` 与 `lp-translate` 用 `readPersistentEntry('translate', carNum)` 单键异步查；列表页按当前卡片按需查并缓存到 `plugin.cache`，用已查集合避免重复 miss 查询；写入仍走 `writePersistentEntry` |
| `dmmVideo` | `dmm-resolver.tsx:68,82` | `_checkCache` / `_updateCache` 改为异步（或调用前 `readPersistentEntry` 单键查），写入不变；仅预览解析时访问 |
| `screenShot` | `screenshot-plugin.tsx:49` | 单键 `readPersistentEntry('screenShot', carNum)`；仅详情页访问 |
| `externalVisit` | `external-visit-ops.ts:59` | 实施后仍保留 eager（未加入 `LAZY_PERSISTENT_NAMESPACES`，启动加载约 0.64MB）；读取走同步 `readPersistentMap`，写入 `writePersistentEntry` 不变，见 §9 |
| `otherSite` / `otherSiteDmm` | `osp-preload.tsx:73`、`osp-preload-observer.ts:25`、`osp-probe.tsx:40,61,131`（含 `replacePersistentMap` 整表替换） | 仅在实际执行外站预加载/探测时 `await ensureNamespaceLoaded(...)` 或按需读取；`replacePersistentMap`/`clear` 前确保已加载后再删除旧记录；其余页面不加载 |
| `visitHistory` | `visit-history-plugin.ts:255` `readHistory()` 同步全表读取，另有 `refreshNamespace` 回读 | 优先改为按需加载 / 页面需要悬浮提示时 preload；至少移出启动加载；`refreshNamespace` 异步路径保持；写入 `writePersistentEntry` 单条 |
| `actressInfo`、`scoreInfo` | `actress-info-plugin`、`hit-show-plugin` | 数据极小（约 0.02MB），保持 eager |
| `syncSession`、`carSyncIntent`、`vltPending`、`reflowJournal`、`reflowRollback` | 同步/恢复日志路径 | 保持 eager（小且关键） |

#### A3 周边能力适配

- **备份导出**：`backup-extra-storage.ts:80 collectPersistentDataBackup()` 目前同步调用 `persistentDataStore.exportNamespaces(PERSISTENT_DATA_NAMESPACES)`；改为导出前 `await persistentDataStore.ensureAllNamespacesLoaded()`（或提供异步 `exportNamespacesAsync`），调用方 `data-import-export.ts:66` 同步/异步化调整；备份仍包含全部 14 个 namespace。
- **备份导入**：`applyBackupExtras` 的 `replaceNamespace` 对 lazy namespace 走“加载旧记录→替换→校验”，或由后端按 namespace 删除旧记录；保持 `verifyNamespaces` 校验。
- **设置页缓存统计/清理**：`setting/cache-management.ts` 的 `readCacheValue` / `getCacheStats` / `refreshAllCacheStats` / `refreshPreloadCacheStats` 对 lazy namespace 需异步预加载（打开缓存面板/统计时）或从后端单 namespace 统计；`clearPersistentNamespace` 必须真正清除后端记录。保持 UI 显示与清理行为不变。
- **旧 localStorage 兼容回退**：`persistentDataStore.isActive === false` 时所有 `readPersistent...` 继续走旧 localStorage 逻辑，不依赖映射加载状态。

#### A4 验收与测试

- 单测（fake backend，覆盖 `loadNamespaceRecords` 存在/缺失回退）：惰性初始化不触发整表读取；`ensureNamespaceLoaded` 幂等与并发单飞；单键读取优先内存、次选后端；未加载 lazy namespace 调用同步 `getNamespace` 显式失败；`replaceNamespace/clear` 不遗留后端旧记录；备份导出/导入/设置缓存统计仍完整。
- 迁移测试：旧 schema（含旧 localStorage 迁移步骤）在懒加载模式下仍通过 `verifyNamespaces` 校验；`importData` 恢复旧备份后自动迁移可用。
- 实测对比：actor 页启动不读取 `translate`/`dmmVideo`/`otherSite*`/`screenShot`；列表/详情页按需加载；探针 `getAll` 耗时/体积明显下降（记录数值）。
- 回滚：可通过配置/feature flag 回退到旧全量 `loadRecords()` 路径（若实现成本高，至少保留旧 `initialize` 分支可一键切回），旧数据格式不变。

### 4.3 WS-B：`car_list` 拆分存储（P1）

#### B1 现状与问题

`car_list` 是 `appData` 中单个 key 的 86k 数组（15.93MB）：`getCarList`/`getCar`/`saveCar`/`updateCarInfo`/`removeCar`/`batchRemoveCars` 等全部整表读写；单条保存 `readFreshCarList` + `forage.setItem` 约 45+38ms（`car-list-ops.ts:212-214` 等）；同步侧与 `filterMovieList` 也读整表。

#### B2 方案对比与选型

| 方案 | 做法 | 优点 | 风险/代价 | 结论 |
| :--- | :--- | :--- | :--- | :--- |
| B-chunk | 仍在 `JAV-JHS/appData`，把 `car_list` 拆为固定大小分块键（如每块 512/1000 条）+ manifest（版本、顺序、分块索引键、修订号）；单条保存只重写所属块 + manifest | 不升 IDB 版本/不动 `appData` 结构；单条写入从 16MB → 单块级；可保留 `car_list` 旧键兼容迁移 | 需要 carNum→块索引；整表读仍为多块合并；manifest 与分块一致性/崩溃恢复需设计 | **推荐先做** |
| B-store | 在 `JAV-JHS` 新增按 `carNum` 主键的 object store；`getCar` O(1)，单条 put 单条 | 最干净的按条模型，长期最优 | 需升级 IDB 版本（当前库 v6，多连接 `versionchange` 风险）、备份/导出格式与本地迁移复杂；冲突 vlt/lrs 共用 `JAV-JHS` | 长期备选，需先画清 DB 版本升级方案 |
| B-journal | 保留 `car_list` 主快照，热写追加 journal 小键，启动/同步前合并压实 | 热路径写入几乎 O(1) | journal 重放/跨标签一致性/同步侧需要完整数组；复杂度和旧脚本兼容高 | 不单独采用，可作为 chunk 的补充 |

推荐 **B-chunk** 并明确以下设计点：

- 新增独立仓储模块（例如 `src/platform/storage/car-list-store.ts`）封装 `readAll/getOne/putMany/remove/batch`；`car-list-ops` 保持现有公开异步签名不变，内部改走仓储，避免上层插件改动。
- 分块键命名与 manifest 记录（例如 `car_list__meta`、`car_list__chunk_<i>` 或按 hash 桶）；`car_list` 旧键作为 legacy 数据：首次初始化存在旧键时自动生成分块和 manifest，**校验回读一致后才删除旧键**（导出/回滚期间保留备份）。
- 索引：manifest 内保存 `carNum → chunkIndex`（或内存加载时重建），`getCar` 直接定位单块单条；`saveCar`/`updateCarInfo` 在 `withExclusiveLock('jhs:car-list-write')` 内只改目标块 + manifest；批量保存按涉及分块分组一次事务/合并写。
- 事务/崩溃恢复：先写新分块（写临时键或版本化块），再原子更新 manifest 指向新修订；读时始终以 manifest 引用块为准；启动发现临时块未提交则清理或回退。
- 跨标签页：继续使用现有 `storageRevision` + BroadcastChannel 失效缓存；分块/ manifest 写入仍在 Web Lock 内。
- 备份兼容：`StorageManager.exportData()` 输出逻辑键 `car_list`（聚合分块）；`importData` 检测 `car_list`/分块格式并自动迁移；`backup-restore` 逐键对比保持通过。
- 调用面审计：`getCarList`、`getCar`、`saveSingleCar`、`saveCar`、`updateCarInfo`、`removeCar`、`batchRemoveCars`、`saveCarList`、`removeNewVideoList`（`favorite_actresses` 另见 WS-D）；同步侧 `CarListReaderPlugin` 继续通过 `getCarList()` 取全量。
- 测试：分块边界（512/1000 条）、单条更新跨块、批量删除、重复 carNum、legacy `car_list` 自动迁移与回读校验、备份导入导出往返、失败中断恢复、与 `storageRevision` 失效联动；探针测单条保存 IDB 耗时与整表读取耗时。
- 注意：实施前先核查 `JAV-JHS` 当前 DB version 6 的来源与多连接升级策略，避免 B-store 路线踩 `versionchange` 阻塞；B-chunk 不触发该问题。

### 4.4 WS-C：VLT 与 GM 同步残余（P2）

- **C1 `vlt-db-core.withState` 减读/减写**（`vlt-db-core.ts:211+`）：
  - `readListSnapshot()` 只需 `inventory` + `movieInventory`，不要读取 2.7MB `vlt_movies`；拆出专用只读读取，避免每次发布读取 4 键。
  - `withState('readwrite')` 当前无条件写回 4 键（含 `vlt_movies` 2.7MB + `vlt_movie_inventory` 132KB + `meta`）；为各写操作提供按需写回（仅写被修改的键），或分离 `vlt_movies` 与清单关联键。
  - 数据格式不变，无需迁移。
- **C2 VLT 发布**：`scheduleVltPublish` 每次清单变更 300ms 后整包 gzip+base64 发布；增加“内容未变不发布”（比较快照指纹/修订）与合并窗口；若需要增量 VLT 协议属于跨站协议新版本（需同步改 MissAV 消费端与兼容逻辑），本方案暂缓，只做同协议去重/合批。
- **C3 GM delta journal**：`appendDeltaJournal` 每次 car 变更读+写整个 `jhs_car_status_delta`；先由 WS-E 实测单次耗时/大小，再决定是否（a）减少冗余键读写、（b）更小 compaction 粒度、（c）保持实时性而不改协议。禁止在未测量前改动跨站实时通道语义。
- **C4 全量快照压缩/编码**：当前仅阈值/每日/手动触发；若实测仍显著，再评估列存序列化、压缩实现/级别优化或分片传输；不改协议字段（`data` 仍为 gzip+base64，MissAV 兼容）。
- **验收**：清单勾选/删除一次路径测速对比；VLT 快照载荷与原消费端（`missav-status-consume`/`validateVltSnapshot`）回归全绿；GM delta 实时性用例（双端）保持。

### 4.5 WS-D：小项与收尾（P3）

- `favorite_actresses`（590KB）在 `removeNewVideoList` 中被反复整表读改写：先审计调用频率，改为仅当命中需要删除时写回，批量操作合并一次；必要时纳入 WS-B 的分块模式。
- `getCarList` 调用次数与缓存：`filterMovieList` 每次读取 `car_list`（冷缓存 45ms）+ 其他四表；配合列表筛选/跨标签同步缓存，避免重复冷读；增加调用计数验证不重复。
- `jhsRatingDisplay_data`（285KB，5ms）暂可保留；若后续仍显著再单独处理。
- `localStorage` 仅 27 键/2.7KB，**不做优化**。
- 清理：临时探针/诊断菜单若仅用于本轮测量，最终决定保留为诊断命令或移除；变更记录与文档同步。

## 5. 实施顺序与里程碑

| 阶段 | 内容 | 交付与门禁 | 回退 |
| :--- | :--- | :--- | :--- |
| M0 | WS-E 诊断入口 + 基线复测 | 诊断可运行；探针数据存档；`bunx tsc -b` | 无数据变更 |
| M1 | WS-A1 基础设施 + A2 `translate` 单键化 + A3 备份/设置适配 | 定向测试（persistent-data、backup、migration、translate/list 相关）+ 全量 test/build/门禁；探针确认启动不再加载 `translate` | 保留全量加载分支/配置回退；数据格式不变 |
| M2 | WS-A 其余大 namespace（dmmVideo/otherSite/otherSiteDmm/screenShot/visitHistory；`externalVisit` 实施时因同步 API 暂留 eager） | 同上；actor/详情/列表页启动体积与耗时对比 | 同上 |
| M3 | WS-B `car_list` 分块存储与自动迁移 | 分块/迁移/备份回归 + 探针单条保存与整表读取对比 | 保留 legacy `car_list` 读取路径；迁移双写/校验后再切 |
| M4 | WS-C VLT 减写/发布去重 + GM 实测后的残余优化 | VLT/同步消费端回归 + GM 诊断数据对比 | 发布去重可开关；协议字段不变 |
| M5 | WS-D 小项 + 全量真实浏览器验收 + 文档收尾 | 全量 test、build、全门禁、真实交互 trace、探针 | 各子项独立小提交 |

每个 M 阶段独立完成：源代码修改 → `bun run build` / `bun run lint` / `bun run lint:css` / 定向测试 → 全量 `bun run test` → `check:structure` / `check:arch` / `check:alias` / `check:selectors` / `check:version` / `check:docs` → 变更文档与 CHANGELOG（按项目版本规则递增 patch/minor）→ 真实浏览器/探针对比。

## 6. 风险与回退

1. **数据丢失风险（最高）**：懒加载未加载 namespace 被同步读取时若返回空对象，可能被后续整表替换覆盖。强制“未加载 lazy namespace 的 `getNamespace` 抛错”并全量迁移调用点；备份导出前必须加载全部 namespace；替换/清理前确保旧记录可读。
2. **跨标签页/崩溃一致性**：`car_list` 分块与 manifest 提交需要单写入队列 + Web Lock + 版本化分块 + 启动恢复；先写新块再切 manifest，旧块暂不删直到确认。
3. **旧版本兼容**：不删除旧 `car_list`/旧 GM 整包键；备份格式保持逻辑 `car_list` 与 14 个 namespace；旧版脚本/旧版 MissAV 消费端继续读原键；GM 协议载荷不改。
4. **迁移安全**：新增迁移前必须保证连续版本升级路径（v6→v7→…）与 `importData` 自动迁移回归；迁移只增不删、幂等、可重试。
5. **性能噪声**：IDB 冷/热盘差异、GM 无法从页面控制台计时；用脚本内诊断 + 多次探针取区间；先测后改，避免以局部微基准替代真实页面。
6. **改动面大**：WS-A 影响约 10 个插件/存储调用点、备份与设置页；WS-B 影响保存链路与同步；建议独立提交/独立验证，不做一次性大合并。

## 7. 明确不做/暂缓

- 不把大缓存迁移到 `localStorage`（5MB 配额与主线程同步写）。
- 不改为远程/后端存储（离线可用与隐私约束）。
- 不修改 `jhs_car_status_data` / `jhs_vlt_lists_data` / `jhs_car_status_delta` 的已发布载荷格式（消费端兼容面）；VLT 增量协议暂缓。
- 不在没有 GM 计时证据前改动实时 journal 写协议。
- 不针对已可忽略的 `localStorage`/小型缓存做微优化。

## 8. 验证命令与检查表（每阶段）

```bash
bunx tsc -b --pretty false
bun run lint
bun run lint:css
bunx vitest run <受影响测试文件>
bun run test
bun run build
bun run check:structure
bun run check:arch
bun run check:alias
bun run check:selectors
bun run check:version
bun run check:docs
```

真实浏览器：更新脚本后执行探针脚本 + 控制台诊断菜单计时 + Chrome Performance trace；确认无 console.error、无数据丢失、旧数据自动迁移。

## 9. 实施进展（v2.19.8–v2.20.0）

详细改动、文件清单与验证输出见 [`02-persistent-lazy-car-list-chunk-vlt-io.md`](../changes/15-storage-io-perf/02-persistent-lazy-car-list-chunk-vlt-io.md)。

| 工作流 | 状态 | 落地摘要 |
| :--- | :--- | :--- |
| WS-E | ✅ 代码完成 | 诊断菜单「🧪 存储 IO 诊断（GM / car_list / PersistentData）」+ `storage-io-diagnostics.ts`；业务键只读 + GM 临时键写/删基准（`GM_deleteValue`）+ Persistent 主键单键命中/miss 计时 + 临时独立 IDB 写基准，全部串行测量 |
| WS-A | ✅ 代码完成（v2.20.2 首页预加载收口） | `boot.ts` 传入 `LAZY_PERSISTENT_NAMESPACES`；6 个大缓存（`translate`/`dmmVideo`/`otherSite`/`otherSiteDmm`/`visitHistory`/`screenShot`）按需/单键读取，`externalVisit` 因同步读写 API 暂保留 eager（约 0.64MB）；未加载 lazy namespace 同步 `getNamespace` 显式抛错；备份/缓存统计/迁移调用点已适配；`otherSite` 首页/列表页徽标与预加载检查改为 `getRecords`/`readEntries` 批量主键读取，不再全表加载（v2.20.2，见变更 04） |
| WS-B | ✅ 代码完成（v2.20.1 复测优化） | `car-list-store.ts`：≤1000 条保留 legacy 单键；超阈值迁移为 32 桶 + manifest v2（generation/revision/nextSeq，条目 `seq` 还原顺序）；写新 generation 桶后原子切 manifest，失败保留旧快照；单条操作仅写目标桶；全表读改为单事务原始 IDB 批量读 + 零重建解析 + 线性 `seq` 落位（v2.20.1，见变更 03）；导出聚合逻辑 `car_list`，导入清理旧分桶 |
| WS-C | ✅ 代码完成（C3/C4 按门控保留） | VLT `withState` 按字段读写且未加载字段抛错（对账/快照/删除/改名/回填/迁移跳过 `vlt_movies`）；规范化内容指纹小键 `jhs_vlt_lists_content_hash` 未变化跳过压缩/整包并刷新 `jhs_vlt_lists_last_sync`（手动同步 force）；GM delta journal 与快照压缩协议未改，待现场 GM 实测 |
| WS-D | ✅ 代码完成 | `removeNewVideoList` 不再深拷贝整表，无命中不写库；`filterMovieList` 单次 `getCarList()` + 缓存复用 |
| 真实浏览器 | ⏳ 待用户现场复测 | 更新脚本后运行诊断菜单采集 GM/IDB 对比，并录制启动/收藏切换/清单勾选 trace；本机自动化以全量 vitest、构建与门禁覆盖 |
