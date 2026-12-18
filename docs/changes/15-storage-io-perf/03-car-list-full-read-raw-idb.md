# 分桶 car_list 全量读取优化：单事务原始 IDB 批量读与线性顺序恢复

> **文档类型**：变更记录 / 性能修复
> **文档状态**：✅ 已执行
> **影响范围**：`car-list-store.ts` 分桶全量读取；存储 IO 诊断输出；不改变存储格式
> **前置文档**：[`02-persistent-lazy-car-list-chunk-vlt-io.md`](02-persistent-lazy-car-list-chunk-vlt-io.md)、[`storage-io-optimization-plan.md`](../../architecture/storage-io-optimization-plan.md)
> **替代文档**：无
> **生效版本**：v2.20.1

## 1. 背景

用户安装 v2.20.0 后实机运行「🧪 存储 IO 诊断（GM / car_list / PersistentData）」，首次拿到新版测得的真实数据（2026-12-18，`javdb.com`，`carList` 86,435 条）：

- **PersistentData 懒加载收益得到验证**：`loadedInStore=false` 覆盖 `translate`（81,433 条 / 10.61MB values）、`dmmVideo`（8,340 / 2.85MB）、`otherSiteDmm`（9,841 / 0.74MB）、`screenShot`（6,223 / 0.42MB）；启动 eager 8 个 namespace（4,325 条）逐项读取耗时相加约 **30.1ms**（`externalVisit` 21.6ms、`vltPending` 6.9ms、其余小项合计 1.6ms），对比旧版全表 `getAll()` 133,680 条 / 27.59MB 的 **436–592.7ms** 明显下降；单键查询命中 0.1ms / miss 0ms。
- **GM 不是瓶颈**：小键 `GM_getValue` 0–0.1ms；`jhs_car_status_data` 1.04MB 读 0.4ms；临时键 586KB JSON `GM_setValue` 3.4ms / 回读 1.5ms / 删除 0.2ms。
- **但分桶全量读取出现回退**：诊断 `carList.readMs=161.7ms`，旧版单键读 31.5–54.3ms；`stringifyMs=30.1ms`（旧 22.7ms）。原因是全表读取走了 32 次 localforage `getItem`（32 个事务）+ 解析时重建 86k 包装对象 + 86k 条目 O(n log n) 排序。该路径影响页面筛选首次 `getCarList()`、全量快照、备份导出等冷读场景。
- v2.20.1 首次优化后实测 `carList.readMs=161.5ms` 仍未下降；用只读探针拆分（同一页面、同一数据库）测得：32 桶单事务原始 IDB 读取仅 **50.8ms**、校验 1ms、`seq` 顺序恢复 3ms（合计约 55ms），`stringify` 36.8ms。说明 structured clone 不是主因，161.5ms 与 55ms 间约 106ms 差额来自 `readRawAppDataMany` 在沙箱中返回 null 后回退 localforage，或每次重新 `indexedDB.open/close` 的连接开销；诊断中尚未暴露原始路径状态。

## 2. 方案

- **单事务原始 IndexedDB 批量读取**：`readCarListChunks` 在浏览器环境优先在单个 readonly 事务里对全部活跃 generation 桶键同时发起 `get`；复用 module 级 `IDBDatabase` 连接（`onversionchange` 关闭重置，`indexedDB` 工厂变化时重置），避免每次读取重新 open/close；任何失败返回 null 回退 localforage 逐桶读取，保持测试替身与异常环境兼容。
- **原始路径诊断可见**：去掉 `objectStoreNames.contains` 前置预检（改为直接发起事务并记录事务真实错误，同时把 contains 仅作为调试信息采集）；为每次原始读取记录 `CarListRawReadDebug`（`attempted/usedFallback/keys/openMs/readMs/fallbackMs/containsAppData/error/parseMs/orderMs/attempts/metaReadMs/chunksMs/totalReadMs`），诊断输出 `carList.rawRead`，不再静默吞错；阶段耗时字段用于定位 raw 读之外剩余开销（meta 读取/解析/顺序/重试）。
- **零重建与去校验循环**：`parseBucketEntries` 只确认桶值是数组并直接复用结构化克隆结果，不再在读取热路径逐条校验/重建 86k 个 `{ seq, record }` 包装对象（三连测证明沙箱内该循环占 90.9–160.2ms）；非法条目由顺序恢复快路径校验失败后回退安全排序分支。
- **线性顺序恢复（精简属性访问）**：`seq` 是唯一递增整数，正常情况（`nextSeq` 在合理窗口内）用长度 `nextSeq` 的数组直接落位：每条目只读一次 `entry.seq`/`entry.record`，再用定长数组写出结果，O(n) 还原原顺序（三连测旧实现 orderMs 30–52.5ms，主因是每条目多次跨沙箱属性访问与判断）；异常/重复/越界回退安全排序逻辑。
- **诊断增强**（不改变业务数据）：`carList` 输出 manifest 摘要（`revision/nextSeq/bucketCount/nonEmptyBuckets`）、单桶读取样本 `bucketSample`；`writeBench` 改为使用真实桶记录数（分桶模式取首桶约 2,700 条 / 0.5MB；legacy 取前 2,700 条）做临时 IDB 写读基准；输出补 `path` 以便定位页面。
- 不改变 `car_list` 存储格式、manifest、数据迁移与备份兼容性；已有 v2 分桶数据直接生效。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/platform/storage/car-list-store.ts` | 新增 `readRawAppDataMany` 单事务批量读；复用原始 IDB 连接并暴露 `CarListRawReadDebug`；去掉 `contains` 预检改直接事务+错误记录；`parseBucketEntries` 无重建快路径；`orderBucketEntries` 线性 `seq` 落位；`readCarListChunks` 使用原始 IDB 优先、localforage 回退并记录回退耗时 |
| `src/platform/ui/diagnostics/storage-io-diagnostics.ts` | 诊断输出 `path`、`carList.rawRead`、carList manifest 摘要、`bucketSample` 单桶读取耗时；`writeBench` 使用真实桶级样本；GM 大 JSON 样本仍限制前 500 条 |
| `tests/car-list-chunk-store.test.ts` | 新增单事务原始 IDB 批量读取、连接复用、`rawRead` 调试状态与顺序恢复测试（localforage 替身桶键移除后仍从 raw IDB 读全量且保序） |
| `vite.config.ts`、`package.json`、`CHANGELOG.md` | 版本 v2.20.1 与更新日志 |
| 文档索引 | 本目录 README、`docs/changes/README.md`、架构方案实施摘要同步 |

## 4. 执行验证记录

### 执行环境

2026-12-18，Windows，仓库 Bun / TypeScript / Vite 8 / Vitest 4；Node v26.x。实机诊断数据来自用户浏览器（v2.20.0 功能版本，`version` 字段显示 dev），优化后 v2.20.1 真机复测需用户更新脚本后执行。

### 验证命令与实际输出

| 命令 | 实际输出 | 结论 |
| :--- | :--- | :--- |
| `bunx tsc -b --pretty false` | 无输出，退出码 0 | 通过 |
| `bun run lint` | 无告警/错误，退出码 0 | 通过 |
| `bun run lint:css` | 无输出，退出码 0 | 通过 |
| `bunx vitest run tests/car-list-chunk-store.test.ts` | `Test Files 1 passed (1)`；`Tests 14 passed (14)` | 分桶/迁移/原始 IDB 批量读取/顺序测试通过 |
| `bun run test` | `Test Files 140 passed (140)`；`Tests 1545 passed (1545)`；`Duration 19.67s` | 全量测试通过 |
| `bun run build` | `643 modules transformed`；`dist/monkey-jhs-disassemble.user.js 2,244.57 kB │ gzip: 553.10 kB`；`✓ built in 953ms` | 构建通过 |
| `bun run check:structure` | `check-structure: OK (495 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| `bun run check:arch` | `check-arch: OK (571 modules, 495 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)` | 通过 |
| `bun run check:alias` | `check-alias: OK (8 个架构别名在 tsconfig.app.json / vite.config.ts / vitest.config.ts 三处一致)` | 通过 |
| `bun run check:selectors` | `check-site-selectors: OK (79 files, 235 literals; 0 file(s) below baseline — 可下调基线)` | 通过 |
| `bun run check:version` | `check-version-sync: OK (userscript 2.20.1 = package.json 2.20.1)` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 100 core files)`；`check-doc-links: OK (240 个文档链接有效; 23 个目录 README 齐备; 15 个主题目录 / 168 个编号文档按层级编号并已入索引)` | 通过 |

### 验证结论与已知限制

- 实机数据确认 PersistentData 懒加载与 GM 小键/写基准有效；用户三连测定位（`path=/`）：
  - `attempts=1`、`metaReadMs=0.8–1.1ms`、`rawRead.usedFallback=false`、`rawRead.readMs=45.5/63.8/93.9ms`（三次逐步升高，受诊断自身反复分配 15MB+ 的 GC/负载影响）；
  - **`parseMs=90.9/146.5/160.2ms`、`orderMs=30.0/51.6/52.5ms`** 是主要耗时，`totalReadMs=167.3/262.9/307.8ms`；沙箱内逐条访问 86k 包装对象属性远慢于 page console 原生循环（1ms/3ms）+ GC 压力；
  - 已移除读取热路径的 86k 条校验循环并精简顺序快路径的属性访问次数；**最终单次刷新后真机复测**：`carList.readMs=49.3ms`、`rawRead.readMs=47.9ms`、`parseMs=0.1ms`、`orderMs=0.6ms`、`metaReadMs=0.7ms`、`attempts=1`、`bucketSample=4.1ms`、`stringifyMs=30.5ms`，与旧版单键读取 31.5–54.3ms 同区间，全表读回退已解决。
- 三连测 `PersistentData` eager 合计约 30.4/45.8/45.0ms；最终单次复测约 35.8ms；`otherSite`（首页插件加载）63.1/97.7/102.1→最终 71.3ms，`visitHistory=false`，`translate`（404.9/658.2/653.2→最终 558.6ms）保持未加载；`singleKeyGetMs=0–0.2ms`。GM 小键 0–0.2ms、`jhs_car_status_data` 1MB 读 0–0.8ms、`gmWriteBench` 600KB set 3.5–5.4ms；`jhs_vlt_lists_content_hash` 已有 23 字节字符串（VLT 去重已实际触发）；`writeBench` 2714 条/0.48MB put 3–4.3ms/get 1.4–2.1ms（最终 single run open 3 / put 4.2 / get 1.4ms）。
- 最终单次复测 `carList`：86,440 条、`meta.revision=6`、`nextSeq=86440`、`nonEmptyBuckets=32`；`readMs=49.3ms`（旧版单键 31.5–54.3ms 区间内），`parseMs=0.1ms`、`orderMs=0.6ms`、`rawRead.readMs=47.9ms`、`bucketSample=4.1ms`、`stringifyMs=30.5ms`、`carList.totalMs=111.5ms`。刷新后只跑一次诊断，避免背靠背 GC 使 rawRead/stringify 上涨。
- 原始 IDB 路径与 localforage 混用同一 `JAV-JHS/appData` 存储，不改变数据格式；任何原始读取失败自动回退 localforage，不会导致功能不可用；未改为并行数组 v3 格式（拆分结果已排除包装对象 clone 为主因）。
- 诊断 `writeBench` 现使用真实桶样本（约 2,700 条 / 0.5MB）写入临时独立 IDB，可近似单桶写耗时，但仍非真实业务写入事务（业务写入还包含 manifest 切换与旧 generation 清理）；真实单条保存耗时继续以 Chrome Performance trace 或后续埋点为准。
- 仍需 v2.20.1 真机诊断确认优化幅度，并记录 `bucketSample`、`writeBench`、`persistent.singleKeyGetMs`；GM/VLT 发布路径与持久化数据格式未改。

## 5. 后续验证建议

1. 重新安装/更新 `dist/monkey-jhs-disassemble.user.js`（v2.20.1），刷新 JavDB 页面。
2. 运行「🧪 存储 IO 诊断」，对比：
   - `carList.readMs` 是否从 161.7ms 明显下降；
   - 新增 `carList.meta`（revision/nextSeq/nonEmptyBuckets）、`carList.bucketSample` 单桶读耗时；
   - `writeBench.payloadCount/payloadMB/putMs/getMs`（现为真实桶量级）。
3. 录制一次收藏/已看切换的 Performance trace 确认真实单条保存耗时。
