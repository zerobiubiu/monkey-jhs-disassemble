# 持久数据懒加载、car_list 分桶存储与 VLT 热路径去冗余 IO

> **文档类型**：变更记录 / 性能优化
> **文档状态**：✅ 已执行
> **影响范围**：存储层（`PersistentDataStore`、`StorageManager` car_list 仓储、`favorite_actresses` 热清理）、VLT IndexedDB 读写与跨站发布、诊断菜单；备份导入导出格式保持兼容
> **前置文档**：[`storage-io-optimization-plan.md`](../../architecture/storage-io-optimization-plan.md)、[`01-gm-snapshot-small-keys-and-io-scheduling.md`](01-gm-snapshot-small-keys-and-io-scheduling.md)、[`16-upgrade-auto-migration-legacy-data.md`](../02-foundation/16-upgrade-auto-migration-legacy-data.md)
> **替代文档**：无
> **生效版本**：v2.20.0

## 1. 背景

2026-12-17 用户实测（`javdb.com/actors/RnZg`）确认存储 IO 已是主要瓶颈：

- `JAV-JHS-PersistentData/records`：133,680 条 / 27.59MB，`getAll()` 436–592.7ms；每次页面加载全表读取，其中 `translate` 81,425 条 / 17.29MB 占 62.7%。
- `JAV-JHS/appData.car_list`：86,419 条 / 15.93MB；冷读 31.5–54.3ms、写 36.1–41.6ms，单条收藏/已看保存读写整表约 80ms。
- VLT 四键 `vlt_movies` 2.7MB + `vlt_inventory` 132KB + `vlt_movie_inventory` 132KB + `vlt_meta`：`readListSnapshot()` 与对账/删除/改名/回填等 `withState` 无条件读四键、写回四键；VLT 内容未变时每次清单变更后仍重新 gzip+base64 写整包 GM 快照。
- `favorite_actresses` 590KB / 1,440 条：`removeNewVideoList` 在每次 `saveCar` 后经 `getFavoriteActressList` 深拷贝整表再扫描，无命中时也重复读/拷贝。
- 沙箱内无法从页面控制台测 GM 存储，缺少可重复的脚本内基线入口。

方案总览与阶段目标见 [`storage-io-optimization-plan.md`](../../architecture/storage-io-optimization-plan.md)；v2.19.8/v2.19.9 已完成 GM 小键与旧数据自动迁移。

## 2. 方案

### WS-A：PersistentDataStore 懒加载与按需读取

- `boot.ts` 初始化改为 `initialize({ lazyNamespaces: LAZY_PERSISTENT_NAMESPACES })`：启动同步加载 7 个关键小 namespace（`actressInfo`、`scoreInfo`、`syncSession`、`carSyncIntent`、`vltPending`、`reflowJournal`、`reflowRollback`）以及因同步读写 API 暂保留 eager 的 `externalVisit`（约 0.64MB）；`translate`、`dmmVideo`、`otherSite`、`otherSiteDmm`、`visitHistory`、`screenShot` 6 个大缓存改为按需加载/单键读取。
- `IndexedDbBackend` 新增单键 `getRecord(id)`；`PersistentDataStore` 增加 `loadedNamespaces`、`ensureNamespaceLoaded` 单飞、`ensureAllNamespacesLoaded`、`readEntry` 单键优先读取；`getNamespace` 对未加载 lazy namespace 显式抛错，避免静默返回空对象后整表替换覆盖旧数据。
- 写入、替换、刷新、清理在 lazy 未加载时先按需加载或按 namespace 索引操作；迁移/回读校验兼容全量或 lazy 模式。
- localStorage → PersistentData 迁移保持「先复制校验、后删除源键」；`verifyEntries` 只校验本次迁移条目全部回读一致且存在（允许目标 namespace 保留更早迁移或新写入的额外记录），避免 `cleanup-pending` 重试或部分迁移后因额外记录误判失败并停用持久存储；回读失败时旧 localStorage 键保留不删。
- 调用点迁移：`translate` / `lp-translate` 改为单键读取与页面内按需缓存；`dmm-resolver`、`screenshot-plugin` 单键读取；`external-visit-ops` 因同步读写 API 保留 eager 与同步 `readPersistentMap`；`osp-preload` / `osp-preload-observer` / `osp-probe`、`visit-history`、列表页、详情页只在需要时加载对应 namespace。
- 周边适配：备份导出 `collectPersistentDataBackup` 导出前加载全部 namespace；导入 `replaceNamespace` 在 lazy 下先加载旧记录再替换并校验；设置页缓存统计/清理前加载所需 namespace。

### WS-B：`car_list` 分桶存储（generation + manifest 两阶段提交，小数据保持单键兼容）

- 新增 [`car-list-store.ts`](../../../src/platform/storage/car-list-store.ts)：
  - 记录数 ≤ 1000：保持旧单键 `car_list` 数组，写入仍为单键原子操作，小库与旧测试行为不变。
  - 超过 1000 条：首次写路径自动迁移为固定 32 个按番号小写哈希分桶 + manifest：
    - manifest `car_list__meta = { version: 2, bucketCount: 32, revision, nextSeq, generations[32] }`；
    - 桶键带 generation：`car_list__b<bucket>__g<generation>`，值为 `{ seq, record }[]`；
    - 迁移时按旧数组下标写入 `seq`，后续新记录递增 `nextSeq`；`getCarList()` 合并全部桶后按 `seq` 排序，完整保留原列表顺序。
  - 迁移顺序：写 gen1 桶 → 逐桶回读与预期条目深比较校验 → 写 manifest → 仅在 `removeItem` 可用时删除旧 `car_list` 键（不支持删除的后端保留旧键，manifest 优先保证旧键不覆盖新数据）；任一写入或校验失败保留旧键与旧数据，可重试。
  - 写路径两阶段提交 `commitCarListChunkUpdates`：先为每个受影响桶写入**新 generation** 键（不原地覆盖旧桶），全部成功后单键原子切换 manifest（推进 `revision`）指向新 generation，最后尽力清理被替换的旧 generation 键。写桶或切 manifest 任一失败时旧 manifest 仍指向完整旧快照；孤儿新代键被忽略并在重试时复用 generation 覆盖。**manifest 切换成功后**的旧 generation / 旧 legacy 删除为 best-effort（`removeItem` 拒绝/抛错只留下可忽略旧键，不使已提交的保存或迁移被调用方误判失败）；`clearCarListChunkStorage` 仅删除 manifest（切换读取路径的关键步骤）失败上抛，后续旧桶清理 best-effort。
  - 分桶读取：`readCarListAll` / `getCar` 单桶读取在读取桶后复核 manifest `revision`，若期间发生切换（或旧单键读取期间完成迁移）则重试，避免拼出新旧混合快照；manifest 存在时始终优先于残留旧单键。
  - 批量保存/删除：按目标番号分桶读取旧条目，先在内存按输入顺序完成全部 `saveSingleCar` 校验（新记录按输入顺序统一分配 `seq`），全部成功后再写新 generation 桶并切 manifest；任一校验失败零写入。
  - 写后缓存失效：分桶模式所有写路径在提交后置 `sm.cacheCarList = null`，下次 `getCarList()` 重新读全桶并按 `seq` 还原顺序，避免写回局部数组污染整表缓存。
- 备份兼容：`StorageManager.exportData()` 检测 manifest 时聚合所有桶并按 `seq` 输出逻辑键 `car_list`，剔除内部 manifest/各代桶键；`StorageManager.importData()` 恢复成功后先移除旧 manifest 再清理旧桶（含各 generation），读取立即回退到备份恢复的 legacy `car_list`。
- 未改动 `JAV-JHS` DB 版本与 object store 结构，避免触发多连接 `versionchange` 升级风险。

### WS-C：VLT 热路径按字段读写 + 发布内容去重

- `withState` 增加可选的 `read` / `write` 字段选项（`write` 支持函数在 callback 后求值；空数组表示不写且不触发 VLT 变更回调）；`write` 缺省与 `read` 一致，未传选项保持读写四键旧行为。
- 精准字段化：
  - `readListSnapshot` / `queryMoviesLists`：只读 `inventory` + `movieInventory`（跳过 2.7MB `vlt_movies` 与 `meta`）。
  - `getListReconcileState`：只读 `inventory` + `movieInventory` + `meta`；`getListAssociationCounts` 只读 `inventory` + `movieInventory`。
  - `deleteList`：不读写 `movies`；`renameList` 只读写 `inventory` + `meta`。
  - `applyServerAssociations`：纯移除不读 `movies`；有新增才读 `movies` 补建记录，未新增影片时不回写 `movies`；无实际变更时零写入。
  - `vlt-db-migrate`：`isImported` 只读 `meta`；`importData` 只读旧 `meta` 后整体写四键。
  - `withState` 未在 `read` 中声明的字段初值为抛错 getter（赋值仍可写入数据属性），回调误读未加载的 `movies`/`meta` 会立即失败，不会静默拿到 `{}` 后被写回覆盖真实数据。
- VLT 发布去重：`publishVltSnapshot` 先规范化紧凑快照（`lists` 按 id 排序并重映射 `byCarNum` 下标、`byCarNum` 键排序）再计算双 32 位哈希 + 长度的内容指纹，发布时写入小键 `jhs_vlt_lists_content_hash`；非强制发布若指纹与已发布一致，直接返回 `ok:true, unchanged:true`（跳过分配修订号、gzip、整包 GM 写入），同时刷新小键 `jhs_vlt_lists_last_sync` 避免 24h 兜底反复调度；锁内再次校验避免压缩期间并发重复写。手动「同步到 MissAV」按钮传 `force: true` 保持显式重发；调度发布 `scheduleVltPublish` 走默认去重。
- 保持 `jhs_car_status_delta` journal 与全量快照载荷格式不变；GM delta journal 写入协议未在缺实测证据前改动（按方案 C3 留待诊断实测后再决策）。

### WS-D：`favorite_actresses` 热路径与小项

- `removeNewVideoList` 不再调用 `getFavoriteActressList` 深拷贝整表：有缓存直接只读遍历缓存，无缓存读一次后写入缓存；仅命中目标番号时才复制数组与受影响演员条目；无命中不写库、不递增修订号。
- `filterMovieList` 每次筛选只调用一次 `storageManager.getCarList()`，依赖既有 `storageCacheDeepCopy` 缓存与跨标签失效；未引入重复冷读。

### WS-E：脚本内存储 IO 诊断

- 新增 [`storage-io-diagnostics.ts`](../../../src/platform/ui/diagnostics/storage-io-diagnostics.ts)，在诊断菜单注册 `🧪 存储 IO 诊断（GM / car_list / PersistentData）`，沙箱内执行并复制 JSON 到剪贴板（各基准串行执行，避免并发争抢掩盖单项耗时）：
  - `GM_getValue` 读取小键（schema/修订号/指纹）与大键（journal/快照）耗时与近似体积；
  - GM 写基准：使用独立临时键分别写入小值与约 512KB+ JSON，测量 `GM_setValue` / 回读 / `GM_deleteValue` 耗时，测后立即删除（在 `vite.config.ts` grant、`globals.d.ts` 与 `ARCHITECTURE.md` 增加 `GM_deleteValue` 声明）；
  - `car_list` 模式（legacy/chunked）、条数、整表读取耗时、JSON 序列化耗时与体积；
  - `JAV-JHS-PersistentData` 各 namespace 的记录数、读取耗时、近似体积与加载状态，以及主键单键命中 `get` 与不存在键 miss `get` 耗时、meta 读取耗时；
  - 独立临时 IndexedDB 的 500 条样本写入/读取基准（结束删除临时库，不触碰业务键）；`localStorage` 键数/字节统计。
- 业务存储键只读，不修改任何业务数据，供升级前后真实页面复测取证。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/platform/storage/persistent-data-backend.ts`、`persistent-data-store.ts`、`persistent-data-migration.ts` | 单键读取接口、lazy namespace 状态/单飞加载/按需读取与 fail-fast、迁移与回填校验适配 |
| `src/bootstrap/boot.ts`、`src/platform/storage/backup-extra-storage.ts`、`src/plugins/setting/{cache-management,data-import-export}.ts`、`src/plugins/setting-plugin.tsx` | 启动传入 lazy 列表；备份导出/缓存统计前加载；导入适配 |
| `src/plugins/{list-page-plugin.tsx,list-page/lp-filter.tsx,list-page/lp-translate.ts,translate-plugin.tsx,preview-video/dmm-resolver.tsx,screenshot-plugin.tsx,visit-history-plugin.ts,other-site-plugin.tsx,other-site/osp-preload.tsx,other-site/osp-preload-observer.ts,other-site/osp-probe.tsx}` | 改为按需加载/单键读取持久数据 |
| `src/platform/storage/car-list-store.ts`（新增） | `car_list` 单键/32 桶自适应存储、迁移回读校验、按桶读写与清理导出辅助 |
| `src/platform/storage/car-list-ops.ts`、`storage-manager.ts`、`favorite-actress-ops.ts` | 接入分桶读写与缓存桶更新、单条/批量操作按桶分组、导出聚合/导入清理旧桶；`removeNewVideoList` 去深拷贝 |
| `src/plugins/video-lists-tag/db/{vlt-db-core,vlt-db-reconcile,vlt-db-migrate,vlt-db-association}.ts` | `withState` 字段选项与按字段读写；对账/删除/改名/回填/迁移收窄字段 |
| `src/plugins/car-status-sync/vlt-sync-protocol.ts`、`car-status-sync/car-list-reader-plugin.ts` | VLT 内容指纹小键与未变化跳过发布；`force` 手动同步；日志区分跳过 |
| `src/platform/ui/diagnostics/{storage-io-diagnostics.ts（新增）,plugin-diagnostics.tsx}` | 存储 IO 诊断模块与 GM 菜单命令（GM 读写/删除基准、Persistent 单键计时、串行执行） |
| `src/types/globals.d.ts`、`ARCHITECTURE.md` | `GM_deleteValue` 声明与 grant 说明同步 |
| `src/plugins/setting/data-import-export.ts` | 手动同步按钮强制 VLT 发布 |
| `src/platform/storage/storage-migrations.ts`、`src/plugins/car-status-sync/*`、`vite.config.ts`、`package.json` | v2.19.8–2.19.9 既有迁移/小键改动；版本号 v2.20.0 |
| `tests/{car-list-chunk-store,vlt-with-state-fields,vlt-sync-publish}.test.ts`、`tests/car-list-ops-match.test.ts`、`tests/car-list-write-lock.test.ts`、`tests/weekly-recommend-preload.test.ts`、`tests/storage-migration.test.ts`、`tests/setting/storage-import.test.ts`、`tests/lp-filter-compose.test.ts`、`tests/browser/backup-restore.ts` 等 | 新增分桶/按字段/去重回归，更新既有懒加载/导入导出/迁移测试替身 |
| `docs/architecture/storage-io-optimization-plan.md`、`docs/architecture/{README,missav-cross-site-flow}.md`、`docs/changes/15-storage-io-perf/README.md`、`docs/changes/README.md`、`CHANGELOG.md` | 方案状态与实施结果、架构数据流、变更索引、更新日志 |

## 4. 执行验证记录

### 执行环境

2026-12-18，Windows，仓库现有 Bun / TypeScript / Vite 8 / Vitest 4；Node v26.x。所有验证在最终源码编辑后执行。真实浏览器长任务 trace 与用户本机 GM IO 实测未在本机自动执行（需用户在 Tampermonkey 更新脚本后运行诊断菜单采集）。

### 验证命令与实际输出

| 命令 | 实际输出 | 结论 |
| :--- | :--- | :--- |
| `bunx tsc -b --pretty false` | 无输出，退出码 0 | 通过 |
| `bun run lint` | `$ eslint src/` 无告警/错误，退出码 0（已修复诊断模块一处 `no-useless-assignment` 警告） | 通过 |
| `bun run lint:css` | `$ stylelint "src/styles/**/*.css"` 无输出，退出码 0 | 通过 |
| `bunx vitest run tests/car-list-chunk-store.test.ts` | `Test Files 1 passed (1)`；`Tests 13 passed (13)` | 分桶/顺序/gen 切换失败恢复/删除拒绝 best-effort/校验失败零写/备份往返用例通过 |
| `bunx vitest run tests/vlt-with-state-fields.test.ts` | `Test Files 1 passed (1)`；`Tests 10 passed (10)` | 按字段读写/未加载字段快速失败/零写入用例通过 |
| `bun run test` | `Test Files 140 passed (140)`；`Tests 1544 passed (1544)`；`Duration 10.21s` | 全量测试通过（含 lazy localStorage 迁移与已有记录保留用例） |
| `bun run build` | `643 modules transformed`；`dist/monkey-jhs-disassemble.user.js 2,237.01 kB │ gzip: 551.30 kB`；`✓ built in 809ms` | 构建通过 |
| `bun run check:structure` | `check-structure: OK (495 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| `bun run check:arch` | `check-arch: OK (571 modules, 495 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)` | 通过 |
| `bun run check:alias` | `check-alias: OK (8 个架构别名在 tsconfig.app.json / vite.config.ts / vitest.config.ts 三处一致)` | 通过 |
| `bun run check:selectors` | `check-site-selectors: OK (79 files, 235 literals; 0 file(s) below baseline — 可下调基线)` | 通过 |
| `bun run check:version` | `check-version-sync: OK (userscript 2.20.0 = package.json 2.20.0)` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 100 core files)`；`check-doc-links: OK (239 个文档链接有效; 23 个目录 README 齐备; 15 个主题目录 / 167 个编号文档按层级编号并已入索引)` | 通过 |

### 验证结论与已知限制

- 已完成：WS-A 持久数据懒加载与调用面迁移（迁移校验容忍目标库已有额外记录，旧 localStorage 源键校验通过后才清理）；WS-B car_list 超过 1000 条自动分桶（generation + manifest 两阶段提交、`seq` 还原原顺序、单条写只写目标桶、失败保留旧快照、提交后旧键清理 best-effort）；WS-C VLT 按字段读写/未加载字段快速失败与规范化内容指纹去重；WS-D `favorite_actresses` 热路径去深拷贝/无谓写；WS-E 脚本内存储 IO 诊断菜单（含 GM 写基准与 Persistent 单键耗时）。全量 1544 测试、构建与全部门禁通过。
- 迁移安全与限制：
  - `car_list` 分桶后旧单键 `car_list` 在迁移回读校验通过并切 manifest 后删除（仅 `removeItem` 可用时；否则保留但 manifest 优先忽略）；已打开的旧版标签页未刷新时可能继续读写旧键，升级后需刷新 JavDB 页面。备份导出仍输出逻辑 `car_list`，导入自动清理旧分桶。
  - 分桶写采用按桶 generation 的两阶段提交，没有跨桶单事务；写入新 generation 后若在写 manifest 前崩溃，新桶成为孤儿键，旧 manifest/旧桶完整可读，重试时复用 generation 覆盖；manifest 切换后清理旧桶或旧 legacy 键失败只会留下可忽略旧键，不使已提交的保存/迁移抛错或跳过缓存失效/修订号/事件更新。批量校验失败零写入。
  - 分桶模式下 `getCarList()` 需合并全部桶并按 `seq` 排序还原顺序（8.6 万条量级排序耗时为主线程少量 CPU）；若未来库规模显著增长，可评估独立 object store 按序索引。
  - 超过 1000 条的库首次写操作触发一次性迁移（写 32 个 gen1 桶 + 回读校验），首次保存耗时高于后续单桶保存；小库保持单键旧路径。
  - VLT 内容指纹为规范化后双 32 位哈希 + 长度，理论上存在碰撞概率；碰撞最坏结果是跳过同内容差异发布，属低概率优化取舍，可通过 `force: true` 手动强制重发。
  - GM delta journal（方案 C3）与全量快照压缩级别/分片（C4）遵照方案先测量后决策原则，本次未改协议；GM 写基准会创建并立即删除独立临时键（`GM_deleteValue`），不影响业务 GM 键；待用户运行诊断菜单获取真实 GM 耗时后决定是否继续优化。
- 真实页面 UI/交互 trace 未在本机执行：本次改动为存储层与诊断菜单，已通过 jsdom 单测、构建与门禁；建议更新脚本后在真实 JavDB 页面运行「🧪 存储 IO 诊断」并录制一次收藏/已看切换与清单勾选 trace 复测。

## 5. 后续验证建议

1. 更新 Tampermonkey 脚本到 v2.20.0，打开 JavDB 页面，在脚本菜单执行「🧪 存储 IO 诊断（GM / car_list / PersistentData）」，保存升级前后的 JSON 对比：关注 `carList.readMs`/`mode`/`count`、`persistent.namespaces` 中 lazy namespace 的 `loadedInStore`、GM 小键 vs 大键耗时。
2. 首次收藏/已看切换触发分桶迁移后，再执行一次单条切换并用诊断确认 `carList.mode = chunked`、单条保存不再读写整表；检查 `carList.count` 与备份导出条数一致。
3. 清单勾选/删除/重命名后确认 VLT 发布日志在内容未变时显示「清单内容未变化，跳过发布」，MissAV 端清单徽标与归属仍正确。
4. 做一次 JSON 备份导出 → 新配置导入或不删除数据的导入，确认 `car_list` 与全部 14 个持久数据 namespace 往返完整；再录制 Chrome Performance trace 对比启动与交互长任务。
