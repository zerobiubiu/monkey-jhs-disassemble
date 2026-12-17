# 批量「评价与清单」执行/恢复链加固

> **文档类型**：🧾 变更记录 / 执行与恢复
> **文档状态**：✅ 已执行
> **影响范围**：批量清单的开始、预写、执行、停止、继续、自动恢复、结果窗与日志存储
> **前置文档**：[`15-batch-recovery-progress-minimize.md`](../05-audit-backup-recommend/15-batch-recovery-progress-minimize.md)、[`02-batch-lists-lifecycle-ui.md`](02-batch-lists-lifecycle-ui.md)
> **替代文档**：无
> **生效版本**：v2.19.2

## 1. 背景

v2.19.1 的全生命周期 UI 审查发现六类执行/恢复问题：

1. 预写前失败后「立即重试」可能走全局恢复，空任务返回 `0/0 同步完成`，制造假成功。
2. 恢复结果窗只在标签页内单例；执行锁在结果窗关闭前释放，另一标签页可再开恢复窗。
3. 结果窗的「重试/继续」实际恢复全部 pending（含手动停止的旧任务）。
4. 关闭结果窗不会暂停任务，退避到期后自动恢复会再次弹窗，且没有暂停出口。
5. 解除暂停时被较新停止修订跳过的任务仍在恢复批次中，会让整个批次被中止并重新暂停。
6. 日志每次操作全量读/写，大批量近似 O((N*M)²)，且写入没有回读，GM 静默丢弃会让索引指向缺失分片。

本次按上述顺序修复，并补上写后回读与分片回退测试。

## 2. 方案与行为

### 2.1 失败起点与重试

- `BatchListProgress` 新增可选 `jobIds`，开始/恢复的进度携带本次持久任务 id。
- `startBatchListJob` 新增 `onPersisted` 回调；对话框在预写成功后记录当前 job id。
- 结果窗重试顺序：已持久化 → 只恢复该 job；未持久化且有原 start 参数 → 重跑同一 start；否则按进度的 `jobIds` 限定恢复；没有任务 → 显示「没有可恢复的任务」通知。
- `executeInDialog` 对空任务结果（`total=0, phase=done`、无错误/停止）渲染通知，不再进入「同步完成」。

### 2.2 跨标签页结果窗占位

- 新增 `window-claim.ts`：`jhs:batch-list-recovery-window:<origin>` 保存 token + 心跳时间，TTL 120s，心跳 20s。
- `runBatchListProgress` 与 `openBatchListDialog` 都尝试占位；手动窗口发现已被占位时仍允许打开，但不覆盖对方的 token。
- `runAutomaticBatchListRecovery` 在取得执行锁并确认到期任务后检查占位；有占位则跳过本次自动恢复。
- 窗口关闭时按 token 清除占位；崩溃标签页由 TTL 过期。

### 2.3 恢复范围与暂停出口

- `recoverBatchListJobs` 新增可选 `onlyJobIds`；结果窗重试只传当前 `jobIds` / 已持久化 job id。
  自动恢复的 work 在发布意图前先 `notify(progressForBatchListJobs(due))`，让窗口从一开始就带 due jobIds；
  没有 jobIds 的重试只显示「没有可恢复的任务」通知，不再回退到全局恢复。
- 选择窗的「继续未完成操作」仍不限定范围，块内文案明确为全部未完成记录（含手动停止）。
- 结果窗新增「暂停自动恢复」：仅在未运行、未停止、仍有未完成项且 `jobIds` 非空时显示；点击后以 `newIntent` 写入 `paused/pauseRevision`，结果切为「已停止」并保留「继续执行」。
- 直接关闭仍会按退避自动恢复（提示文案已说明）；先暂停再关闭才不再自动弹窗。

### 2.4 混合暂停修订

- 解除暂停后过滤 `job.paused`；被较新修订跳过的任务不再进入执行批次。
- 若过滤后为空：任务已全部完成则返回空结果（UI 通知）；仍有 pending 则返回停止态，保留继续入口。
- 单个任务的新停止不再拖停同批其他任务。

### 2.5 日志 v3 分片

- 存储键：
  - `…:v3:index`：任务 id + 视频 id 索引；
  - `…:v3:job:<id>`：任务元数据（lists/rating/时间/暂停/聚合完成态）；
  - `…:v3:job:<id>:item:<videoId>`：单视频分片；
  - `…:v3:pause`：暂停映射；
  - 原单键 `jhs:batch-list-journal:<origin>`：旧 v2 快照，保留为迁移与失败回退。
- 全量写顺序：单键快照写后回读 → 索引置 `null`（写后回读）→ 暂停映射 → 任务/视频分片（逐片写后回读）→ 最终索引（写后回读）。
  索引失效写之前失败时旧索引/旧分片保持；索引失效成功后任一分片失败时读取回退到刚写好的单键快照，
  不会进入半新半旧状态。
- `persistBatchListProgress` 热路径只读当前任务元数据 + 当前视频分片 + 暂停映射，写当前视频分片与元数据并回读；不再全量读写所有任务。
- `readBatchListItem` 供执行器只读当前视频；`readBatchListPauseState` 供 `observePause` 只读暂停映射。
- `isIndex` 接受空 jobs，空日志/空暂停集合不再被当作损坏。
- 旧 v2 日志在首次读取时迁移；首次热写前通过 `readLegacyJobs` 建立 v3 分片。

### 2.6 UI 口径与可访问性

- 统计标签改为「确认成功 / 待完成 / 其中失败」，明确失败是待完成的子集，不与「视频处理」已处理数混淆。
- 对话框新增稳定 live region；进度主体重绘只更新其文本，停止按钮在重绘后恢复焦点。
- 结果通知（没有可恢复/可暂停任务）复用进度布局，只保留关闭操作。

## 3. 实施（修改文件清单）

| 文件 | 变更 |
|---|---|
| `src/types/batch-lists.ts` | 进度增加 `jobIds` |
| `src/plugins/list-page/batch-lists/service.ts` | `onPersisted`、`onlyJobIds`、混合暂停过滤、空结果/停止态 |
| `src/plugins/list-page/batch-lists/executor.ts` | 进度携带 `jobIds`；暂停/刷新改用分片读取 |
| `src/plugins/list-page/batch-lists/journal.ts` | v3 分片、单键回退、写后回读、热路径、暂停映射、空索引 |
| `src/plugins/list-page/batch-lists/window-claim.ts` | **新增** 跨标签页结果窗占位（心跳 + TTL） |
| `src/plugins/list-page/batch-lists/dialog.tsx` | 手动/恢复窗占位、限定重试、暂停动作、空结果通知、稳定 live region、焦点保持 |
| `src/components/list-page/batch-lists-dialog.tsx` | 暂停按钮、统计标签、通知组件、live region |
| `src/styles/list-page/batch-lists.css` | live region 视觉隐藏 |
| `tests/batch-lists-journal.test.ts` | 分片热写、回读失败、索引失效丢弃、空索引、暂停读取 |
| `tests/batch-lists-service.test.ts` | 按 job id 限定恢复 |
| `tests/batch-lists-execution.test.ts` | 跨页占位、混合暂停修订、发布意图前播报 due jobIds、分片写失败注入 |
| `tests/batch-lists-ui.test.ts` | 预写前重试、空结果通知、限定重试与无 id 通知、暂停、焦点/live region、手动窗口占位 |
| `tests/browser/batch-lists-ui.ts` | 隔离预览补 `setBatchListJobsPaused`、执行器占位与 `jobIds` |
| `AGENTS.md`、`src/plugins/list-page/MODULE.md` | 架构与文件清单同步 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/README.md` | 版本 2.19.2、更新日志与索引 |

未新增插件、目录或依赖；`batch-lists/` 直接子文件 11 → 12（新增 `window-claim.ts`）。

`dialog.tsx` 当前 506 行，超过 500 行软上限：本次不拆分。`createDialog` 的窗口生命周期、
`activeDialog` 单例、选择/结果视图与 `executeInDialog` 的执行闭包强耦合，拆分需要同时移动
`BatchDialogView` 契约并补跨文件接线用例；硬上限 800 与 `bun run check:structure` 均通过。
后续若继续改动，优先把 `createDialog` 的渲染层抽到 `dialog-view.ts`。

## 4. 执行验证记录

### 执行环境

2026-12-14，Windows，仓库现有 Bun 1.4.5 / TypeScript 6 / Vite 8 / Vitest 4 / ESLint / Stylelint / Chrome。
不安装依赖，不访问真实网站，不读写账户与 GM 数据（隔离预览为内存替身）。

### 命令与实际输出

| 命令 | 实际输出或关键摘录 | 结论 |
|---|---|---|
| `bunx tsc -b --pretty false` | 无输出，退出码 0 | 类型通过 |
| `bun run test` | `Test Files 137 passed`；`Tests 1494 passed` | 全量通过 |
| `bunx vitest run`（8 个 batch-lists 测试文件） | `Test Files 8 passed`；`Tests 162 passed` | 批量链定向通过 |
| `bun run lint` | 无输出，退出码 0 | ESLint 通过 |
| `bun run lint:css` | 无输出，退出码 0 | Stylelint 通过 |
| `bun run build` | `dist/monkey-jhs-disassemble.user.js 2,186.38 kB │ gzip 539.95 kB`；头部 `@version 2.19.2` | 构建通过 |
| `bun run check:structure` | `OK (492 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| `bun run check:arch` | `OK (568 modules, 492 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)` | 通过 |
| `bun run check:alias` | `OK (8 个架构别名在三处一致)` | 通过 |
| `bun run check:version` | `OK (userscript 2.19.2 = package.json 2.19.2)` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 97 core files)`；`check-doc-links: OK (163 个文档链接有效; 98 个编号文档已入索引)` | 通过 |
| `bun run check:selectors` | `FAIL`：`list-mount.ts`（2）、`lp-batch.tsx`（1）、`lp-dom.ts`（6 > 2） | **既有失败**；本次新增/修改文件均不在失败清单 |

### 隔离浏览器视觉验收

按 `jhs-isolated-batch-dialog-preview` 用临时补丁副本启动 `127.0.0.1:4178`，`?scenario=failed` 执行后：

- 结果统计显示「确认成功 4 / 待完成 1 / 其中失败 1」；底部同时出现「暂停自动恢复 / 关闭 / 立即重试」。
- 隔离 fixture 的 `setBatchListJobsPaused` 为返回空的替身，点击暂停显示「没有可暂停的任务」通知；真实暂停写入与「已停止 + 继续执行」由 jsdom 用例覆盖。
- 验收后已停止服务、删除临时副本并关闭标签页；`git status` 无临时文件。

### 验证结论与限制

- 6 类问题均有对应代码路径与测试：假成功、跨页占位、限定恢复、暂停出口、混合暂停、分片写后回读/索引回退。
- 分片写失败测试使用 GM 替身模拟静默丢弃；真实 Tampermonkey 存储驱动的故障注入未执行。
- 跨标签页占位用 GM 替身 + 假计时器验证 token/释放/自动恢复跳过；未开两个真实标签页复测。
- 未访问真实 JavDB 清单与账户；真实站点确认、容量续建、网络失败分支仍需上线后按 §5 复测。

## 5. 后续验证建议

1. 两个标签页同时打开：A 打开批量窗口后，B 的自动恢复不应再开窗；A 关闭且选择继续后，B 可正常接管。
2. 在失败结果窗点「暂停自动恢复」再关闭，等待退避周期，确认不再自动弹窗；重新打开选择窗可继续。
3. 在大批量（≥100 视频 × 多清单）上观察执行：日志写入应只更新当前视频分片，进度不因全量日志重写明显卡顿。
4. 手动制造 GM 写入失败（或使用诊断工具）验证：分片写失败会报错并回退单键快照，恢复仍可读取完整任务。
5. 真实站点复测失败重试：预写前失败重跑同一批，已持久化失败只恢复当前 job，不复活其他手动停止任务。
