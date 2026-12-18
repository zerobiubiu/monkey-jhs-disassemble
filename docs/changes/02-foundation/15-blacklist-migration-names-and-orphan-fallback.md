# 黑名单迁移误清空演员表与孤儿番号降级过滤修复

> **文档类型**：变更记录 / 修复
> **文档状态**：✅ 已执行
> **影响范围**：`src/platform/storage/storage-migrations.ts`（`clean_no_url_blacklist` / `merge_blacklist`）、`src/plugins/list-page/lp-filter.tsx`（演员黑名单映射）
> **前置文档**：[`01-indexeddb-persistent-data-migration.md`](01-indexeddb-persistent-data-migration.md)
> **替代文档**：无
> **生效版本**：v2.19.7

## 1. 背景

javdb.com 列表过滤时反复输出：

```text
黑名单数据源丢失演员信息 {carNum: 'ROE-504', url: 'https://javdb.com/v/82BE5a', names: '木戸薫', status: 'filter', createDate: '2026-06-22 22:48:13', …}
```

只读探测 `JAV-JHS/appData` 的实测数据（2026-12-17）：

- `blacklist` 为 `[]`（0 条）；`blacklist_car_list` 为 6 条，全部带 `starId` 与 `names`：
  - 椿琴葉 `K4WN6`：JUR-771、ROE-493、ROE-528
  - 木戸薫 `neA3w`：ROE-511、ROE-504、ROE-496
- `__jhs_schema_version = 6`。

`lp-filter.tsx` 从 `blacklist` 建 `starId → role` 映射，再遍历 `blacklist_car_list` 按 `item.starId` 查 `role`；查不到即 `clog.error`。演员表为空使 6 条记录全部命中该分支并报错。

根因（v1.22.0 版本化迁移，2026-07-23）：

- target 2 `clean_no_url_blacklist` 只按旧字段 `actress` 计算引用：`new Set(filteredCars.map((item) => item.actress))`。
- 现行番号记录只写 `names`（`actress→names` 的重命名在 target 6 才执行），于是引用集合只剩 `{undefined}`；`blacklist.filter((item) => actressSet.has(item.name))` 把演员表全部清空并写回，而 `filteredCars` 因 `!item.actress` 全部保留。
- 旧版脚本的 `clean_no_url_blacklist` 有首条记录 `!actress` 守卫可跳过该清理；版本化改造移除守卫且旧数据无版本号（按 0）首次即执行。
- 另外 `storage-manager.ts` 的 `importData()` 恢复备份后会再调用 `runMigrations()`：导入 v1.22 前（schema 版本缺失/旧、番号为 `names` 格式）的旧备份也会触发同一清空。

## 2. 方案

- 保留旧数据清理语义，但引用集合同时识别 `actress`（旧）与 `names`（现行）：`item.actress || item.names`；legacy `actress` 跨清单过滤逻辑保持不变。
- `merge_blacklist` 的 `starId` 回填同样兼容两种字段，且仅在命中有效 `starId` 时置 `changed`（消除未命中仍整表写回）。
- `lp-filter` 在演员表缺失时按既有 `role !== ACTOR` 分支降级归入 `actressCarNumToNameMap`，使历史受损数据仍能参与黑名单过滤与状态标签；日志降为 `clog.debug`，不再输出 console.error。
- 不采用「从孤儿记录自动重建 `blacklist` 并猜 role/allName」：`role`/`allName` 已无数据来源，自动填充属于臆造；已丢失的演员元数据仍建议从旧备份或重新打开演员页加入恢复。
- 不递增 `CURRENT_SCHEMA_VERSION`（保持 6）：target 2/4 的修复对首次迁移/旧备份导入生效；已处于 v6 的受损数据由 `lp-filter` 降级兜底，不重跑旧迁移。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/platform/storage/storage-migrations.ts` | `clean_no_url_blacklist`：引用集合改用 `item.actress \|\| item.names`（原仅 `item.actress`）；`merge_blacklist`：`starId` 回填兼容 `actress`/`names`，仅命中且 `starId` 存在时置 `changed` |
| `src/plugins/list-page/lp-filter.tsx` | 演员表缺 `role` 时降级为非男演员黑名单映射（仍参与过滤/标签）；`clog.error` 改为 `clog.debug` |
| `tests/storage-migration.test.ts` | 新增 2 条回归：`names` 新格式迁移不清空演员表；`merge_blacklist` 双字段回填且未命中不赋 `starId` |
| `tests/lp-filter-compose.test.ts` | 新增 1 条回归：演员表缺失时按女演员黑名单降级隐藏，且 `clog.error` 不被调用 |
| `vite.config.ts`、`package.json`、`CHANGELOG.md` | 版本 v2.19.7 与更新日志 |
| `docs/changes/02-foundation/README.md`、`docs/changes/README.md` | 新文档索引、篇数与序号范围 |

## 4. 执行验证记录

### 执行环境

2026-12-18，Windows，仓库现有 Bun / TypeScript 6 / Vite 8 / Vitest 4；Node v26.15.0。未使用真实浏览器做界面验收（本次改动无 UI 结构/样式变化，列表过滤行为以 jsdom 回归测试覆盖）。

### 验证命令与实际输出

| 命令 | 实际输出 | 结论 |
| :--- | :--- | :--- |
| `bunx tsc -b --pretty false` | 无输出，退出码 0 | 通过 |
| `bunx vitest run tests/storage-migration.test.ts tests/lp-filter-compose.test.ts` | `Test Files 2 passed (2)`；`Tests 14 passed (14)` | 定向回归通过 |
| `bun run lint` | 无输出，退出码 0 | 通过 |
| `bun run lint:css` | 无输出，退出码 0 | 通过 |
| `bun run test` | `Test Files 137 passed (137)`；`Tests 1504 passed (1504)`（37.22s） | 全量通过 |
| `bun run build` | `641 modules transformed`；`dist/monkey-jhs-disassemble.user.js 2,191.68 kB │ gzip: 541.39 kB`；`built in 970ms`；产物头部 `// @version 2.19.7` | 构建通过 |
| `bun run check:structure` | `check-structure: OK (493 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| `bun run check:arch` | `check-arch: OK (569 modules, 493 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)` | 通过 |
| `bun run check:alias` | `check-alias: OK (8 个架构别名在 tsconfig.app.json / vite.config.ts / vitest.config.ts 三处一致)` | 通过 |
| `bun run check:selectors` | `check-site-selectors: OK (79 files, 235 literals; 0 file(s) below baseline — 可下调基线)` | 通过 |
| `bun run check:version` | `check-version-sync: OK (userscript 2.19.7 = package.json 2.19.7)` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 98 core files)`；`check-doc-links: OK (234 个文档链接有效; 22 个目录 README 齐备; 14 个主题目录 / 164 个编号文档按层级编号并已入索引)` | 通过 |

### 已知限制

- 用户当前 `blacklist = []` 的库已是 schema 6，不会重跑迁移；更新脚本后列表过滤会走降级分支，不再产生 console.error，且 6 条记录仍按非男演员黑名单生效。`blacklist` 演员表本身需从旧备份或通过演员页（`/actors/K4WN6`、`/actors/neA3w`）重新加入恢复；恢复后 `role`/`allName` 等元数据才完整。
- 若历史孤儿记录原本是男演员，降级会按「女演员屏蔽」显示与归类；这是元数据已丢失后的兜底，不影响是否进入黑名单过滤。
- 修复前已导入过旧备份并再次触发清空的场景需要用户重新修复数据；修复代码后再次导入旧备份不会再清空演员表。
