# 批量评价与清单只在原页执行，完成后退出恢复范围

> **文档类型**：变更记录 / 修复
> **文档状态**：已执行
> **影响范围**：列表批量「评价与清单」的首次登记、跨页互斥、暂停与中断恢复
> **前置文档**：[执行与恢复链加固](03-batch-execution-hardening.md) · [批量操作与恢复](../../architecture/batch-lists-flow.md)
> **替代关系**：替代前置变更 §2.2 的心跳占位；保留分片回执、重试范围和手动暂停约束。
> **生效版本**：v2.20.12

## 1. 背景

用户反馈执行中切到其他页面也会弹出恢复进度，已经完成的任务有时仍提示未完成。原先网络执行有排他锁，但首次登记至排队之间依赖 30 秒宽限，窗口占位依赖 20 秒心跳和 120 秒有效期。后台暂停计时器、多个手动窗口先后关闭，都可能导致占位与窗口生命周期不一致。进度每次变化还会写入一个没有恢复消费者的 GM 键。

逐视频成功回执写在分片中，单键回退点可能仍是执行前的待办快照。原恢复逻辑没有独立结算记录，读回该快照就会重新把已确认的批次列为待办。这里列的是代码与隔离故障注入可验证的路径，未取得用户当时的真实存储快照。

## 2. 方案

- 首次登记之前取得同源共享占位，覆盖预写、等锁和执行。窗口另持同名共享锁，最小化或切后台不释放；关窗释放自身占位，销毁页面由浏览器释放。自动恢复先非阻塞取得排他执行锁，再非阻塞检查占位；任何一项忙即退出，不监听进度、不排队。只在顶层列表页自动检查。结果窗仍可手动重试，不占执行锁。
- 初次预写保留执行所需的目标、评价身份和逐项待办，实时进度只通知本页。恢复时仍须核实逐项回执，未确认的评价不会因为清单已成功而消失。执行页退出后，未完成、未暂停的任务才能在到期时被接管。取消排队中的继续操作不再向当前执行页写暂停指令。
- `:v3:pending` 只记录任务 ID 与是否待办；全量登记和结算时更新并回读。已完成 ID 不因旧分片或单键回退变回待办。缺少标记的旧版日志依旧按逐项状态判断。部分失败从结算时起退避，不把运行时间计入重试等待。
- 旧页面整个 GM 视图滞后时，再用同源 `localStorage` 的 `jhs:batch-list-completed` 排除最近 20 个已完成批次 ID。只保存 ID，不保存影片、清单、评分或进度，不据此生成任务。该辅助记录不可用时仍依据 GM 待办和逐项回执判断。

## 3. 实施

| 文件 | 变更 |
| :--- | :--- |
| `src/plugins/list-page/batch-lists/window-claim.ts`、`execution-state.ts` | 共享占位、排他探测和运行状态；移除窗口心跳与全局进度发布 |
| 同目录 `service.ts`、`recovery.ts` | 首次登记先占位，恢复时限定剩余任务、取消等待不影响持锁页，避免嵌套页面自动接管 |
| 同目录 `executor.ts`、`journal.ts` | 本页通知、完成回执、待办筛选、失败退避与旧快照兼容 |
| 同目录 `dialog.tsx` | 手动和恢复窗口共用真实关闭信号，关闭完成时已释放占位；移除重复打开逻辑，回到 500 行以内，无需拆分视图 |
| `tests/batch-lists-test-env.ts`、`tests/batch-lists-{composition,execution,journal,ui}.test.ts` | 共享/排他锁竞争、原页销毁、旧快照、混合结算、窗口释放及取消等待回归 |
| `vite.config.ts`、`package.json`、`CHANGELOG.md`、`docs/architecture/batch-lists-flow.md`、`docs/modules/list-page.md`、本主题及上级 `README.md` | 版本、行为说明和文档索引 |

变更局部性：恢复规则与新增入口复用服务层，锁实现独立于持久日志；日志格式兼容留在 `journal.ts`，窗口只关心关闭信号。网站侧评价和清单写入、筛选、单独的快捷评价及其他插件均不变。

## 4. 执行验证记录

### 执行环境

Windows，仓库现有 Bun 1.5.0、Vitest 4.1.10、Vite 8.2.1，OMP 托管 WebKit。未安装依赖，未使用网站账号或真实用户数据。

### 验证命令与实际输出

| 命令 | 实际输出 |
| :--- | :--- |
| `bun run test tests/batch-lists-execution.test.ts tests/batch-lists-service.test.ts tests/batch-lists-journal.test.ts tests/batch-lists-composition.test.ts tests/batch-lists-ui.test.ts tests/batch-lists-groups.test.ts tests/batch-lists-ratings.test.ts tests/batch-lists-shortcuts.test.ts` | `Test Files 8 passed (8)`，`Tests 169 passed (169)` |
| `bun run build` | `648 modules transformed`；`dist/monkey-jhs-disassemble.user.js 2,262.27 kB`，gzip `556.62 kB` |
| `bun run check:version`、检查产物头 | `userscript 2.20.12 = package.json 2.20.12`，产物 `@version 2.20.12` |
| `bun run lint`、`bun run check:structure`、`bun run check:arch`、`bun run check:alias`、`bun run check:selectors` | ESLint 退出码 0；结构 499 文件 / 99 目录，架构 576 模块、违规 0，8 个别名一致，选择器 78 文件 / 233 字面量 |

### 浏览器验证与限制

隔离站加载真实窗口、执行器、恢复调度、日志与浏览器 Web Locks，以独立的模拟 GM 和网站回执控制在途请求。测试后移除临时服务脚本。

1. A 页确认第 1 条、第 2 条等待回执。B 页能看到同源执行锁与占位锁，恢复检查没有弹窗、提交数 0，手动打开选择窗无继续入口。
2. A 页结算为 2/2、待完成 0，结果窗关闭后无持锁者。B 页固定的旧快照仍是 `pending=true`，实际记录为 `false`，能读到同源完成 ID；再次检查仍无弹窗、无提交、无继续入口。
3. 另一次关闭所有受管标签时隔离浏览器的临时存储也消失，不能用该轮证明恢复。保留同一浏览器会话重测：A 在 1/2 时销毁，另一标签仍能读到 7 个模拟日志键、锁数 0；重载后自动恢复只提交 `demo2`，显示 1/1。最小化保留窗口占位，关闭后释放，再开页面无重复提交。
4. 原生 Web Locks 的互斥范围为同源同一存储分区。没有验证真实 Tampermonkey 存储传递时序或线上网站回执。构建中 Vite 配置加载提示、第三方 `layui-layer` 旧 CSS 语法警告和 Node 的 localStorage 实验提示未影响检查结果。

## 5. 后续验证建议

升级时先让旧版执行中的批次完成，再刷新旧标签。真实站点若仍有待办，区分“视频已处理”和“评价与清单均确认成功”，保留未确认项供核对，勿直接清空任务日志。
