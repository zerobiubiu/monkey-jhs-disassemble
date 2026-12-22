# 批量评价与清单执行加固：升级兼容与运行中安全放弃

> **文档类型**：变更记录 / 执行与升级
> **文档状态**：已执行
> **影响范围**：批量任务执行器、v1/v2/v3 日志迁移、旧版单键与 v3 分片并存、恢复热路径、放弃/暂停跨版本行为
> **前置文档**：[设置批量任务页](08-batch-tasks-settings-panel.md)
> **替代关系**：强化现有执行与迁移边界；不改变 v3 分片必填格式与自动恢复规则。
> **生效版本**：v2.21.1

## 1. 背景

脚本升级后旧版批量任务需要继续可读、可恢复；同时设置页/其他标签页放弃运行中任务时，不能让执行页继续提交后续请求。进一步审查发现三类边界：旧版 v1 日志的顶层评价完成态可能与逐项评价阶段不一致；旧版标签页写入的单键快照可能与当前 v3 索引分叉；执行器或发布意图异常退出时若未写回退避，任务会保持旧 `retryAt` 被 30 秒自动恢复反复拉起。此外自动恢复与「继续未完成操作」热路径原先会先加载全部待办视频分片再过滤到期任务。

## 2. 方案

- **旧 v1 日志迁移**：转换 v1 单键任务时按逐项 `rating.phase` 计算 `ratingsComplete`；顶层完成态与逐项事实不一致时降级为待完成，不拒绝整份旧日志；未知评价阶段仍按损坏拒绝。
- **旧 v2/v3 兼容**：缺少 `:v3:pending` 时按逐项回执判断待办；缺少 `discarded` 时按普通任务读取；已有 v3 日志升级后可直接自动恢复。
- **旧版单键快照与 v3 索引并存**：v3 索引增加可选 `legacyDigest`（旧索引缺省仍可读），记录对应单键快照摘要。读取发现摘要不一致时按任务字段合并：保留 v3 新任务及已完成/已放弃状态，不把已完成任务复活为待办；暂停状态按 `pauseRevision` 合并（同修订下不复活旧暂停，同时保留旧页恢复结果），逐项评价与同视频同清单操作保留 `success/superseded` 终态，不以旧快照回退 v3 终态，也不因旧页暂停/替代不更新 `updatedAt` 而丢失；自动恢复、手动恢复及执行前通过 `reconcileLegacyBatchListJournal` 在日志锁内落盘合并并重写摘要，避免旧版页面更新被忽略。全量写入先作废旧索引再写单键快照，索引失效写失败时保留旧索引与旧快照，不把半新状态误判成旧页更新。
- **待办恢复热路径**：新增 `readBatchListPendingJobs`，先读取索引、`:v3:pending`、暂停映射与任务元数据筛出命中项，再只加载命中任务的视频分片；窗口入口改用轻量 `hasPendingBatchListJobs`；缺少待办映射或索引与单键分叉时回退完整读取，保证旧日志不漏任务。
- **异常退避**：worker 异常拒绝或自动/手动/预写后执行通路的 `publishJobIntents` 失败时，先尽力调用 `settleBatchListJobs` 写回退避（仅单键日志时先迁移 v3）；回退写失败只记录日志，保留原始错误，不掩盖更早的暂停持久化错误。
- **运行中放弃**：`discardBatchListJobs` 除 `discarded=true` 外同时写入 `paused=true` 与递增 `pauseRevision`；执行页 `observePause` 读到暂停后在途请求确认后停止，不再启动后续视频/清单；旧版本标签也会把该任务视为已暂停，不再自动恢复。
- **执行热路径优化**：已替代（superseded）视频无需读取分片即可跳过；失败汇总跳过已放弃任务，避免把放弃项重新列为失败待办。

## 3. 实施

| 文件 | 变更 |
| :--- | :--- |
| `src/plugins/list-page/batch-lists/journal.ts` | v1 迁移降级、旧记录校验放宽、`legacyDigest` 合并与落盘收敛、元数据预筛待办接口、轻量待办判断、结算前迁移仅单键日志、放弃同步暂停与修订号 |
| `src/plugins/list-page/batch-lists/executor.ts` | 跳过非待办分片的无效读取、失败汇总排除已放弃任务、worker 异常拒绝前写回退避 |
| `src/plugins/list-page/batch-lists/service.ts` | 排队任务已放弃时明确返回已放弃结果；执行前合流旧单键日志；自动/手动恢复改用元数据预筛；发布意图失败写回退避 |
| `src/plugins/list-page/batch-lists/dialog.tsx` | 继续未完成入口改用轻量待办判断 |
| `tests/batch-lists-journal.test.ts`、`tests/batch-lists-execution.test.ts`、`tests/batch-lists-service.test.ts`、`tests/batch-lists-ui.test.ts` | 旧 v1 不一致完成态迁移、旧 v3 缺待办映射恢复、单键与 v3 分叉合并/不复活完成项、同 `updatedAt` 旧页暂停/恢复与 supersede 合并、v3 终态不回退、热路径不读未命中分片、worker/发布失败退避、旧版单键新待办接纳 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/architecture/batch-lists-flow.md`、本目录与上级 `README.md` | 版本 2.21.1 与文档同步 |

## 4. 执行验证记录

Windows，Bun 1.5.0、Vitest 4.1.10、Vite 8.2.1。

| 命令 | 实际输出 |
| :--- | :--- |
| `bun run test tests/batch-lists-journal.test.ts tests/batch-lists-execution.test.ts tests/batch-lists-service.test.ts tests/batch-lists-ui.test.ts` | 4 文件、127 用例通过 |
| `bun run test` | 144 文件、1608 用例通过 |
| `bun run build`、`bun run check:version`、检查产物头 | 652 模块，2,289.05 kB，gzip 561.32 kB；`@version 2.21.1` 与版本字段一致 |
| `bun run lint`、`bun run lint:css`、`bun run check:structure`、`bun run check:arch`、`bun run check:alias`、`bun run check:selectors` | ESLint/Stylelint 退出码 0；503 文件、99 目录；580 模块、跨域违规 0；8 个别名一致；78 文件/233 字面量 |
| `bun run check:docs`、`bun run check:version` | `check-doc-catalog: OK (47 plugins, 102 core files)`；`check-doc-links: OK (256 个文档链接有效, 184 个编号文档)`；`check-version-sync: OK (2.21.1)` |

限制：使用 GM/锁替身验证旧日志、旧单键与 v3 并存以及运行中放弃竞态；未在真实 Tampermonkey 中做跨版本升级实测。

## 5. 后续验证建议

1. 保留一个旧版本创建的 v2/v3 待办任务，升级后刷新页面，确认任务自动恢复且只续做未确认项。
2. 新版本已生成 v3 索引时，让旧版本标签页创建或推进一个单键任务，确认新页面能接纳旧页新增/暂停并尽快收敛，不复活已完成任务。
3. 任务运行中从设置「批量任务」点击放弃，确认在途请求结算后不再提交后续视频或清单。
4. 模拟执行通路异常（视频分片写入失败或清单意图写入失败），确认任务写入退避，30 秒恢复轮询不会立即反复拉起。
