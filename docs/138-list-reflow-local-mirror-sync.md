# 138 编号清单整理同步 VLT 本地镜像

> **文档类型**：变更记录
> **状态**：已执行
> **生效版本**：v2.14.0
> **影响范围**：`list-reflow`（编号清单整理）、`video-lists-tag`（清单本地镜像）

## 背景与根因

编号清单整理（`/lists/{id}` 页「执行整理 / 撤销 / 续传」）直接调用 JavDB
`POST /users/save_video_to_list` 搬运影片，只写服务器，没有更新 VLT 的
IndexedDB 本地镜像（`movies` / `inventory` / `movie_inventory`）。

由此产生两类错乱：

1. **标签与计数滞后**：整理完成后列表卡片仍显示旧归属，清单计数也不是服务端真实值。
2. **整理结果被反向覆盖**：VLT 的详情页自动对账（doc/234）发现「本地有关联、服务器未勾选」
   会把旧关联补推回 JavDB，同时把「服务器已勾选、本地无关联」重新写回本地，
   最终同一部影片同时留在来源与目标清单。
3. 撤销同样只改服务器；回滚后本地镜像仍停留在整理后的状态。

用户实际反馈：「编号清单整理整理完之后数据混乱，修改了王者的视频归属清单位置，
但是没将脚本中存储的数据同步更新。」

### 「强制校验完成：成功 0，跳过 5」根因（2026-12）

`/users/lists` 的实际结构是：

```html
<div class="column is-10">
  <a href="...?id=xxx"><strong class="list-name">等待更新1</strong></a>
  <span class="meta">501 部影片, 被點擊了 2003 次</span>
</div>
```

旧 `fetchAllUserLists` 只从 `anchor.textContent` 匹配 `(N)`，该页的 anchor 文本里
没有数量 → 5 个 `member.count` 全为 `null` → 校准的数量守卫全部跳过。

修复：

- 数量优先从同级 `span.meta` 匹配 `/(\d+)\s*部影片/`，保留 anchor `(N)` 兜底；
- 名称优先取 `strong.list-name`，缺失时回退 anchor 文本；
- 校准完整性优先使用清单页标题「N 部影片」总数，`/users/lists` 计数仅作兜底；
- 抓取统一走 `fetchJavdbPageHtml`（Cloudflare/登录页检测），并输出
  `[编号整理][抓取/组发现/枚举/校准/强制校验]` 实时日志。

## 方案

1. **服务端确认即回填本地**：`executeMove` 只收集已确认的关联变更（加入目标 +
   已成功移除的来源），每个批检查点（默认 20 步）在单个 IndexedDB 事务中回填，
   并同步清单计数、清单 revision 与缺失的影片记录。任一步未能确认的变更不写入本地。
2. **撤销对称回填**：撤销按回滚日志反向执行，成功的加回/移出同样回填本地镜像；
   每 20 步提交一次，中止或结束时 flush 剩余。
3. **最新意图同步**：执行/撤销在回填本地前，把每条服务端确认状态发布为最新清单意图；
   否则详情页自动对账会按整理前的旧意图把移出的关联重新补推回服务器。
   生成计划校准时，只改写「早于枚举开始时间且与服务器状态矛盾」的组内旧意图；
   枚举开始后产生的新意图不覆盖，校准会以 `conflict` 跳过而不是冒进覆盖。
4. **标签刷新**：实际改变关联的每条变更广播 `jdb:last-sync`，列表页/详情页按番号合批刷新。
5. **历史错乱自愈**：生成整理计划时已完整枚举组内清单；枚举结果与**清单页标题显示的
   「N 部影片」总数**一致时，直接把这份服务端快照校准到本地（缺失标题总数时回退
   `/users/lists` 的数量）。复用 `reconcileListSnapshot` 的 revision/fingerprint 守卫
   与跨入口意图校验，修复此前整理留下的旧归属，并让自动对账不再把旧关联补推回服务器。
   数量不一致、番号缺失或并发冲突时放弃本次校准，把逐清单原因写入面板报告并输出
   `[编号整理][校准]` 日志。
6. **强制校验同步入口**：识别编号组后显示「强制校验同步」按钮。确认后重新读取
   `/users/lists` 刷新组数量、枚举组内清单，并按服务端成员重建这些清单的本地镜像。
   不写 JavDB，只动组内清单；组内尚未推送到服务器的本地关联会被服务器状态覆盖，
   组外清单与其他分类归属不受影响。
   校验完成后直接用同一轮枚举生成压实计划：组内仍有重复归属或待搬运时，计划区
   显示「组内重复 N 部」并开放「执行整理」，执行走「先加后删」清服务器重复；
   校验本身不会删除服务器上的任何关联。
7. **失败不阻断服务器结果**：本地回填失败只追加 `[本地镜像]` 警告并提示重新生成计划校准；
   不回滚已生效的服务器搬运（丢片风险高于镜像滞后）。

## 实施

### 新增文件

| 文件 | 职责 |
|------|------|
| `src/plugins/video-lists-tag/db/vlt-db-association.ts` | `applyServerAssociationsToState` 纯状态回填 + 单事务 `applyServerAssociations`；重算清单计数、递增 revision、补齐影片记录 |
| `src/plugins/video-lists-tag/vlt-server-association.ts` | 契约入口：发布最新清单意图 + 回填本地并广播 `jdb:last-sync` |
| `tests/vlt-db-association.test.ts` | 关联回填纯逻辑 6 用例（加入/移除/幂等/缺清单名/元数据保护） |
| `tests/vlt-server-association.test.ts` | 意图发布与标签广播 4 用例（含本地失败前意图已落盘） |
| `tests/lr-list-count-parse.test.ts` | `/users/lists` 的 `span.meta` 数量/`strong.list-name` 名称与清单页「N 部影片」总数解析 2 用例 |

### 修改文件

| 文件 | 改动 |
|------|------|
| `video-lists-tag.contract.ts` | 导出 `applyServerAssociationChanges`、`reconcileListFromServerEntries`、`ServerAssociationChange`、`ListReconcileResult` 等 |
| `video-lists-tag/vlt-reconcile.ts` | 新增 `reconcileListFromServerEntries`（清单页枚举 → 本地快照校准，含意图守卫与标签广播） |
| `video-lists-tag/sync/vlt-broadcast.ts` | 新增 `broadcastTagsRefresh`（批量变更时单次全量刷新广播） |
| `video-lists-tag/sync/vlt-remote-sync.ts` | 新增 `setupTagsRefreshListener`（三重通道订阅全量刷新） |
| `video-lists-tag/vlt-plugin.ts` | 列表页接入全量刷新订阅，随 `TaskSupervisor` 回收 |
| `video-lists-tag/db/vlt-db-core.ts` | `ListReconcileResult` 增 `addedDesignations` / `removedDesignations` |
| `video-lists-tag/db/vlt-db-reconcile.ts` | 对账结果返回实际新增/移除番号；新增 `getListMemberEntries`（校准前读取本地成员与 videoId） |
| `video-lists-tag/vlt-db.ts` | 暴露 `VltDb.getListMemberEntries` |
| `list-reflow/domain/lr-types.ts` | `ListVideoEntry`（videoId + 番号）；`PlannerListInput.videos`；`ReflowMove.designation` |
| `list-reflow/lr-data.ts` | 抓取统一走 `fetchJavdbPageHtml`（Cloudflare/登录页检测）；枚举时用注册表 `listTitleStrong` 解析番号，并读取清单页「N 部影片」总数；输出 `[编号整理]` 实时日志 |
| `list-reflow/lr-planner.ts` | 搬运明细携带番号 |
| `list-reflow/lr-plan.ts` | 提取组枚举/校准助手；计划预览自动校准；新增 `calibrateGroupLocalMirror` 强制校验入口；逐清单输出数量/跳过/收敛日志并收集报告原因 |
| `list-reflow/lr-panel.tsx` | 「强制校验同步」按钮接线：重识别组、确认、校准、统计结果 |
| `components/list-reflow/reflow-panel.tsx` | 新增 `[data-reflow-force-sync]` 按钮 |
| `styles/list-reflow/list-reflow.css` | 强制校验按钮复用主按钮样式与 hidden 规则 |
| `list-reflow/lr-execute.ts` | 执行/撤销批次回填本地镜像；历史回滚日志缺番号时跳过回填 |
| `list-reflow/lr-journal.ts` | `RollbackEntry.designation` |
| `src/plugins/video-lists-tag/MODULE.md` | 文件清单、契约导出与测试登记 |
| `tests/lr-execute.test.ts` | 新增回填顺序、缺番号跳过、回填失败不改变服务器结果、中止先 flush 4 用例 |
| `tests/lr-undo-settlement.test.ts` | 新增撤销回填与拒绝时不同步 2 用例 |
| `tests/lr-planner.test.ts` | 规划器输入改为条目结构，新增番号透传用例 |

### 调试日志

控制台（F12 浏览器 console 与脚本日志面板同时输出）按前缀过滤 `[编号整理]` 可看到实时链路：

| 前缀 | 内容 |
|------|------|
| `[编号整理][抓取]` / `[抓取失败]` | 每次页面请求的 URL、字节数；失败时抛出的原因（Cloudflare/登录页/HTTP） |
| `[编号整理][组发现]` | `/users/lists` 每页条目数、每个清单的 id/名称/meta 原文/anchor 原文/解析出的数量、最终组内成员 |
| `[编号整理][枚举]` | 每个清单首页标题与「N 部影片」总数、每页卡片数/有效 `/v/` 链接/新增/累计/本页番号空值/HTML 字节/下一页、最终数量与番号样本 |
| `[编号整理][校准]` | `/users/lists` 数量 vs 清单页总数 vs 实际枚举、跳过原因、reconcile 尝试/冲突/新增移除数 |
| `[编号整理][强制校验]` | 强制校验开始/结束统计、重识别后的组成员 |

强制校验结束后，面板报告区会列出逐清单的跳过/失败原因，无需只依赖控制台。

### 关键不变式

- 本地镜像只接受**服务端已确认**的变更；`unknown` 仍以权威回查结果为准。
- 回填失败不回滚服务器，也不计入 `failed`（服务器搬运已生效）。
- 校准本地镜像前必须数量核对通过（优先清单页「N 部影片」总数），并用
  `reconcileListSnapshot` 的 revision/fingerprint 守卫与 `readCurrentListIntent`
  防止覆盖并发中的新勾选。
- 不创建名称为清单 ID 的伪清单条目；缺清单名时不登记关联。

## 执行验证记录

### 执行环境

- Windows 10.0.26300 x64，Bun + Vitest 4.1.10，项目 `monkey-jhs-disassemble`。

### 验证命令与实际输出

| 命令 | 结果 |
|------|------|
| `bunx tsc -b --pretty false` | 退出码 0，无输出（增量构建通过） |
| `bun run test` | 136 个测试文件 / 1461 个用例全部通过 |
| `bunx vitest run tests/lr-execute.test.ts tests/lr-planner.test.ts tests/lr-resume-signature.test.ts tests/lr-undo-settlement.test.ts tests/lr-list-count-parse.test.ts tests/vlt-db-association.test.ts tests/vlt-server-association.test.ts tests/vlt-reconcile-intent.test.ts` | 8 个文件 / 61 用例全部通过（最终一次定向回归） |
| `bun run lint` | 0 errors / 0 warnings |
| `bun run build` | 通过（637 modules，产物 2,139.80 kB / gzip 529.46 kB） |
| `bun run check:arch` | 通过（565 模块；跨域边 25 条 / 15 对全部登记） |
| `bun run check:structure` | 通过（489 文件 / 99 目录，0 file-ceilings） |
| `bun run check:docs` | 通过（148 个文档链接有效，98 个编号文档已入索引） |
| `bun run check:version` | 通过（userscript 2.14.0 = package.json 2.14.0） |
| `bun run check:selectors` | 失败，但均为既有文件漂移（`platform/site/list-mount.ts`、`list-page/lp-batch.tsx`、`list-page/lp-dom.ts`）；本次新增代码已改用 `siteSelector('listTitleStrong')`，不再出现在失败列表 |

### 验证结论

- 服务端确认的搬运会按批写入本地镜像，回填失败仅告警。
- 撤销按回执反向回填；被拒操作不污染本地。
- 生成计划时的本地校准受数量核对、revision 守卫与意图校验保护。
- 浏览器内真实登录清单页整理与跨站自动对账需用户在有账号环境复核（见下）。
- 「强制校验同步」按钮属于登录态清单页交互，未做自动化浏览器验收；其复用的校准链路由既有对账逻辑与本次定向测试覆盖。

### 已知限制

- 旧版回滚日志没有 `designation`，撤销时无法回填本地镜像；重新生成计划可校准。
- 本地清单数量与 `/users/lists` 显示不一致时跳过自动校准，只记录 `clog.warn`。
- 校准只覆盖编号组内的清单，组外清单仍由既有自动对账维护。
- 「强制校验同步」只修本地镜像，不删除服务器上的组内重复归属；校验后会直接生成计划，
  组内重复/待搬运会显示并开放「执行整理」，由先加后删收敛。不提供「清空所有清单再添加一个」的服务器端操作，避免短暂无归属和误删组外清单。

## 后续验证建议

1. 在真实账号选一个小组（2–3 个清单、少量影片）执行一次整理，确认卡片清单标签
   与 JavDB `/lists/{id}` 页面归属一致，且清单计数同步。
2. 整理后逐部打开详情页，确认自动对账不再把旧关联补推回来源清单。
3. 撤销一次整理，确认服务器与本地镜像同时回到整理前状态。
4. 整理期间关闭标签页再重新生成计划，确认校准能修复未 flush 的本地滞后。
