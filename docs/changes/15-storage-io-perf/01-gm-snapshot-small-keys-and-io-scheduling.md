# GM 快照小键替代整包读取与全量同步门控优化

> **文档类型**：变更记录 / 性能优化
> **文档状态**：✅ 已执行
> **影响范围**：跨站状态同步（`car-status-sync`）与 VLT 清单快照发布/读取；GM 存储键
> **前置文档**：[`missav-cross-site-flow.md`](../../architecture/missav-cross-site-flow.md)
> **替代文档**：无
> **生效版本**：v2.19.8

## 1. 背景

2026-12-17 浏览器只读探测（`javdb.com`）：

- IndexedDB `JAV-JHS`：`car_list` 86,419 条 / 15.93MB，读取 31.5–54.3ms、写基准 36.1–41.6ms、`JSON.stringify` 22.7ms、`JSON.parse` 16.3ms；gzip 后 1.67MB，base64 约 2,274KB，耗时 87.9ms。
- `JAV-JHS-PersistentData/records`：133,680 条 / 27.59MB，`getAll()` 436–592.7ms（`translate` 81,425 条 / 17.29MB 占 62.7%）。
- 页面加载日志出现 `[JHS CarSync] 全量同步开始 … 已写入 GM 存储`，与代码路径一致：
  1. `car-list-reader-plugin.ts` 每次页面加载执行 `GM_getValue(GM_KEY_CAR_STATUS_DATA)` 仅为判断 `schemaVersion`（整包约 2.27MB base64）；`GM_getValue(GM_KEY_VLT_SYNC_DATA)` 仅为判存在（整包 VLT 快照）。
  2. 任意 `car_list` 增量只递增 `jhs_car_list_rev`，而 `jhs_car_status_synced_rev` 仅在整包发布后更新 → 下次页面加载 `currentRev !== syncedRev` 必然调度整包发布；`publishSnapshot` 发布前又 `GM_getValue(GM_KEY_CAR_STATUS_DATA)` 回读整包比较修订号。
  3. VLT 发布 `publishVltSnapshot` 同样在锁内回读整包 `jhs_vlt_lists_data` 比较修订号。

## 2. 方案

- **新增 GM 小键**，把每页/每次发布的 MB 级整包读取替换为 KB 级小键读取，并保留旧库兼容：
  - `jhs_car_status_schema`：已发布快照的 schemaVersion（写入于 `publishSnapshot`）；`car-list-reader-plugin` 页面加载优先读它，缺失时仅首次回退读整包并写回小键。
  - `jhs_car_status_snapshot_rev`：已发布全量快照的修订号；`publishSnapshot` 以此做覆盖保护，缺失时首次回退读整包并写回小键。
  - `jhs_vlt_lists_snapshot_rev`：已发布 VLT 快照修订号；`publishVltSnapshot` 以此门控，缺失时首次回退读整包并写回小键。
  - `jhs_vlt_lists_last_sync`：清单快照存在性/兜底判定改读该时间戳，不再读整包 VLT 快照。
- **页面加载全量同步门控收敛**：`needsSync` 从「schema 升级 ∨ 修订号不一致 ∨ 24h 兜底」改为「schema 升级 ∨ 24h 兜底」。增量仍由 `jhs_car_status_delta` journal 实时发布并在 MissAV 端实时消费；单次变更 >500 条或 journal 计数 >256 条时 `pushDeltaAsync` 仍会立即触发全量快照并裁剪旧增量；手动「全量同步」菜单不变。MissAV 启动消费链路（`consumeFull` 后 `consumeDeltaJournal`）保持不变，快照陈旧期内由保留的 journal 补齐。
- 不改变 `jhs_car_status_data` / `jhs_car_status_delta` / `jhs_vlt_lists_data` 的载荷格式与消费端协议；旧用户首次升级只多一次整包回退读，随后全部走小键。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/car-status-sync/domain/car-status-config.ts` | 新增 `GM_KEY_CAR_STATUS_SCHEMA`、`GM_KEY_CAR_STATUS_SNAPSHOT_REV` |
| `src/plugins/car-status-sync/car-status-publish.ts` | 新增 `readSnapshotSchemaVersion`、`DAILY_SYNC_INTERVAL`、`shouldScheduleFullSync`；`publishSnapshot` 使用小键修订号门控（旧库一次回退）并写入 schema/snapshot_rev 小键 |
| `src/plugins/car-status-sync/car-list-reader-plugin.ts` | schema 检查改读小键（旧库一次回退并缓存）；`needsSync` 改由 `shouldScheduleFullSync` 仅判 schema 升级/24h；VLT 存在性改读 `jhs_vlt_lists_last_sync` |
| `src/plugins/car-status-sync/vlt-sync-protocol.ts` | 新增 `GM_KEY_VLT_SYNC_SNAPSHOT_REV`；`publishVltSnapshot` 小键修订号门控（旧库一次回退并写回小键） |
| `tests/car-status-publish.test.ts` | 断言小键写入；新增「小键更高修订号拒绝旧发布且不写整包」；新增 `readSnapshotSchemaVersion` / `shouldScheduleFullSync` 用例 |
| `tests/vlt-sync-publish.test.ts` | 新增 VLT 小键发布/旧库回退 3 条用例 |
| `docs/architecture/missav-cross-site-flow.md` | 数据流图与说明同步：小键与「仅 schema 升级/24h 兜底调度全量」 |
| `vite.config.ts`、`package.json`、`CHANGELOG.md` | 版本 v2.19.8 与更新日志 |

## 4. 执行验证记录

### 执行环境

2026-12-18，Windows，仓库现有 Bun / TypeScript 6 / Vite 8 / Vitest 4；Node v26.15.0。未在真实浏览器重新测量 GM IO 耗时（需用户更新脚本后实测）。

### 验证命令与实际输出

| 命令 | 实际输出 | 结论 |
| :--- | :--- | :--- |
| `bunx tsc -b --pretty false` | 无输出，退出码 0 | 通过 |
| `bunx vitest run tests/car-status-publish.test.ts tests/vlt-sync-publish.test.ts tests/car-status-consume.test.ts tests/missav-vlt-and-saved.test.ts tests/lp-filter-compose.test.ts tests/storage-migration.test.ts` | `Test Files 6 passed (6)`；`Tests 109 passed (109)` | 定向通过 |
| `bun run lint` | 无输出，退出码 0 | 通过 |
| `bun run lint:css` | 无输出，退出码 0 | 通过 |
| `bun run test` | `Test Files 138 passed (138)`；`Tests 1510 passed (1510)` | 全量通过 |
| `bun run build` | `641 modules transformed`；`dist/monkey-jhs-disassemble.user.js 2,193.31 kB │ gzip: 541.73 kB`；`built in 877ms`；产物头部 `// @version 2.19.8` | 构建通过 |
| `bun run check:structure` | `check-structure: OK (493 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| `bun run check:arch` | `check-arch: OK (569 modules, 493 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)` | 通过 |
| `bun run check:alias` | `check-alias: OK (8 个架构别名在三处一致)` | 通过 |
| `bun run check:selectors` | `check-site-selectors: OK (79 files, 235 literals; 0 file(s) below baseline — 可下调基线)` | 通过 |
| `bun run check:version` | `check-version-sync: OK (userscript 2.19.8 = package.json 2.19.8)` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 98 core files)`；`check-doc-links: OK (236 个文档链接有效; 23 个目录 README 齐备; 15 个主题目录 / 165 个编号文档按层级编号并已入索引)` | 通过 |

### 验证结论与已知限制

- 页面加载路径已不再读取整包 `jhs_car_status_data` / `jhs_vlt_lists_data` 做 schema 或存在性判断（旧库仅首次回退一次）；增量变更后的下一次页面加载不再必然触发全量快照。
- 仍需后续处理：`JAV-JHS-PersistentData/records` 每次启动全量 `getAll()`（实测 436–592.7ms），其中 `translate` 81,425 条 / 17.29MB 占 62.7%；以及 `car_list` 15.93MB 单键整表读写。
- 协议风险提示：新的全量快照兜底依赖 journal 保留窗口（计数 >256 即强制全量）；若未来降低阈值或改动裁剪逻辑，需同步复核新设备补齐路径。
