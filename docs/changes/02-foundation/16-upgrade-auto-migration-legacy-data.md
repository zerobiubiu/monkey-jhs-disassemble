# 升级自动迁移旧版数据：孤儿黑名单修复与 GM 小键回填

> **文档类型**：变更记录 / 修复
> **文档状态**：✅ 已执行
> **影响范围**：`src/platform/storage/storage-migrations.ts`（schema v7）、`src/plugins/car-status-sync/`（GM 快照小键迁移与启动调用）
> **前置文档**：[`15-blacklist-migration-names-and-orphan-fallback.md`](15-blacklist-migration-names-and-orphan-fallback.md)、[`01-gm-snapshot-small-keys-and-io-scheduling.md`](../15-storage-io-perf/01-gm-snapshot-small-keys-and-io-scheduling.md)
> **替代文档**：无
> **生效版本**：v2.19.9

## 1. 背景

v2.19.7 修复了 `clean_no_url_blacklist` 按旧字段 `actress` 误清空 `names` 格式 `blacklist` 的问题，但已升级到 schema v6 的受损库不会重跑旧迁移，孤儿 `blacklist_car_list` 只能靠筛选降级兜底，演员表本身仍为空（用户实测：`blacklist=[]`，6 条番号带 `starId`/`names` 分属椿琴葉 `K4WN6`、木戸薫 `neA3w`）。v2.19.8 新增了 GM 小键，也需要确保旧版整包快照（`jhs_car_status_data` / `jhs_vlt_lists_data`）升级后不丢失、可自动迁移。

## 2. 方案

### 2.1 Schema v7：`repair_orphan_blacklist`

- 读取原始 `blacklist` 与 `blacklist_car_list`：
  - 为缺失 `starId` 的番号记录按演员名匹配现有 `blacklist` 回填 `starId`；
  - 对带 `starId` 但 `blacklist` 无对应条目的孤儿番号，按 `starId` 分组自动补建演员条目。
- 补建字段：
  - 普通演员：`name` 取番号 `names`（回退 `actress`），`allName=[name]`，`role=ACTRESS`（`actress`），`movieType=CENSORED`，`url=https://javdb.com/actors/<starId>`，`createTime` 取首条 `createDate`；
  - 标签虚拟演员（`starId` 以 `no-` 开头）：`role='虚拟演员'`，`allName=['虚拟演员']`，`movieType` 取 `starId` 去掉 `no-`，URL 为尽力重建的 tags 查询链接。
- **只增不删、不覆盖既有演员条目**；幂等可重跑；`CURRENT_SCHEMA_VERSION` 6→7，v6 老库下次启动/导入时自动执行一次。
- 角色无法从番号记录恢复时默认按女演员处理（展示/筛选分类可能偏差，不影响黑名单命中）；可通过旧备份或重新打开演员页加入校正。

### 2.2 GM 快照小键升级自动迁移

- `migrateLegacySnapshotMetaKeys()`（`car-status-publish.ts`）：升级后首次加载若缺 `jhs_car_status_schema` / `jhs_car_status_snapshot_rev`，从旧 `jhs_car_status_data` 一次性读取 `schemaVersion` 与 `revision` 补写小键；无旧快照时记录当前 schema，避免重复回退。
- `migrateLegacyVltMetaKeys()`（`vlt-sync-protocol.ts`）：缺 `jhs_vlt_lists_snapshot_rev` / `jhs_vlt_lists_last_sync` 时从旧 `jhs_vlt_lists_data` 回填修订号与发布时间戳。
- 两者都在 `CarListReaderPlugin.handle` 启动时调用：**旧整包键保留不删除，小键已有值不覆盖**，幂等。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/platform/storage/storage-migrations.ts` | `CURRENT_SCHEMA_VERSION` 6→7；新增 `repair_orphan_blacklist(sm)` 并加入迁移步骤表 target 7 |
| `src/plugins/car-status-sync/car-status-publish.ts` | 新增 `migrateLegacySnapshotMetaKeys()`（旧快照→schema/修订号小键，保留旧键） |
| `src/plugins/car-status-sync/vlt-sync-protocol.ts` | 新增 `migrateLegacyVltMetaKeys()`（旧 VLT 快照→修订号/时间戳小键，保留旧键） |
| `src/plugins/car-status-sync/car-list-reader-plugin.ts` | 启动时先调用两个迁移函数，再按小键做 schema 判定/VLT 兜底判定 |
| `tests/storage-migration.test.ts` | 版本断言升级到 v7；新增 v7 孤儿演员补建/starId 回填/标签演员用例；既有版本门控/全量/幂等用例同步 |
| `tests/car-status-publish.test.ts`、`tests/vlt-sync-publish.test.ts` | 新增旧整包→小键自动迁移与幂等不覆盖用例 |
| `tests/setting/storage-import.test.ts` | 测试夹具 schema 版本同步到 7 |
| `docs/architecture/missav-cross-site-flow.md`、`vite.config.ts`、`package.json`、`CHANGELOG.md` | 架构说明补充自动迁移；版本 v2.19.9、日志与索引 |

## 4. 执行验证记录

### 执行环境

2026-12-18，Windows，仓库现有 Bun / TypeScript 6 / Vite 8 / Vitest 4；Node v26.15.0。未在真实浏览器执行升级验收。

### 验证命令与实际输出

| 命令 | 实际输出 | 结论 |
| :--- | :--- | :--- |
| `bunx tsc -b --pretty false` | 无输出，退出码 0 | 通过 |
| `bunx vitest run tests/storage-migration.test.ts tests/car-status-publish.test.ts tests/vlt-sync-publish.test.ts tests/setting/storage-import.test.ts` | `Test Files 4 passed (4)`；`Tests 60 passed (60)` | 定向通过 |
| `bun run lint` / `bun run lint:css` | 无输出，退出码 0 | 通过 |
| `bun run test`（首次） | `137 passed / 1 failed (138)`：`arch-gate-negative.test.ts` 2 例 5s 超时（并行负载） | 偶发超时 |
| `bunx vitest run tests/arch-gate-negative.test.ts` | `Test Files 1 passed (1)`；`Tests 10 passed (10)` | 复跑通过 |
| `bun run test`（复跑） | `Test Files 138 passed (138)`；`Tests 1515 passed (1515)` | 全量通过 |
| `bun run build` | `641 modules transformed`；`dist/monkey-jhs-disassemble.user.js 2,197.51 kB │ gzip: 542.65 kB`；`built in 4.24s`；产物头部 `// @version 2.19.9` | 构建通过 |
| `bun run check:structure` | `check-structure: OK (493 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| `bun run check:arch` | `check-arch: OK (569 modules, 493 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)` | 通过 |
| `bun run check:alias` | `check-alias: OK (8 个架构别名在三处一致)` | 通过 |
| `bun run check:selectors` | `check-site-selectors: OK (79 files, 235 literals; 0 file(s) below baseline — 可下调基线)` | 通过 |
| `bun run check:version` | `check-version-sync: OK (userscript 2.19.9 = package.json 2.19.9)` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 98 core files)`；`check-doc-links: OK (237 个文档链接有效; 23 个目录 README 齐备; 15 个主题目录 / 166 个编号文档按层级编号并已入索引)` | 通过 |

### 已知限制

- 已丢失的 `role`/`allName` 无法从番号记录可靠还原：普通演员默认补为女演员（`actress`）；若原为男演员，标签/筛选分类会显示为女演员，但不影响黑名单命中；建议从旧备份或重新打开演员页加入校正。
- 标签虚拟演员的 `url` 为尽力重建，可能不是原页面链接。
- 用户数据库在升级到 v2.19.9 后首次加载会自动跑 v7 修复；若同时导入了 v1.22 之前的旧备份，也会在 `importData` 的 `runMigrations` 中修复而非清空。
