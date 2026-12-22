# 批量任务一键修复评价未确认

> **文档类型**：变更记录 / 任务修复
> **文档状态**：已执行
> **影响范围**：设置「批量任务」面板、批量任务控制端口、评价同步账本与任务日志联动
> **前置文档**：[设置批量任务页](08-batch-tasks-settings-panel.md)、[执行升级兼容](09-execution-upgrade-compat.md)
> **替代关系**：在现有逐条暂停/恢复/放弃操作之外新增一键跳过卡住评价的修复入口；不替换原有手动控制。
> **生效版本**：v2.22.0

## 1. 背景

设置「批量任务」中的失败/暂停任务常见错误为「评价尚未确认」。根因不是任务日志损坏：组合评价先写入本地状态与 `jhs:op-sync-records` 账本，再由 `drainBatchRatings` 推送 JavDB 并重新读取详情页确认目标状态。若登录态、Cloudflare/网络、详情页解析或视频定位失败，账本记录会停在 `failed`，连续尝试耗尽后任务项保持 `ratingsComplete=false`；即使该视频的清单操作已成功，任务仍显示待完成。仅靠自动恢复会反复重试同一条失败评价，任务长期阻塞；用户手动到「操作同步」逐条取消再恢复也较繁琐。

## 2. 方案

- **一键修复入口**：设置 → 同步与诊断 → 批量任务工具栏新增「修复评价未确认」按钮；点击后调用 `BatchTaskControl.repair()`，完成后自动刷新任务表并提示跳过评价数、已完成任务数与待继续清单任务数。
- **修复范围判定**：只选择仍待办、且存在未完成评价并满足以下任一条件的任务：视频错误包含「评价尚未确认」，或操作同步账本中存在匹配该视频的 `failed` 记录。仅有清单错误且无评价失败记录的任务不被改动。
- **跳过卡住评价**：对命中任务的未完成评价：
  - 在评价状态锁内把匹配的 `pending/running/failed` 账本记录置为 `cancelled`（保留本地评价状态，不回滚）；
  - 在任务日志锁内写回 `ratingsComplete=true`，评价意图尚未终态时置为 `superseded`（若账本已有匹配的成功回执则保留 `success`）；
  - 以剩余待办清单错误重算 `item.error`，保留清单失败原因；
  - 解除任务暂停、清零 `attempts`、把 `retryAt` 设为当前时间并更新 `updatedAt`；重新计算任务级 `ratingsComplete`；
  - 写入后释放已取消/匹配评价的保留回执，避免 `retained` 记录永久滞留。
- **完成或继续**：清单操作已全部完成的任务修复后立即变为已完成；仍有清单待办的任务保持待办且到期，由列表页自动恢复继续执行清单，不再重复处理评价。

## 3. 实施

| 文件 | 变更 |
| :--- | :--- |
| `src/types/batch-lists.ts` | 新增 `BatchTaskRepairResult` 摘要类型 |
| `src/platform/sync/batch-task-control.ts` | 控制端口新增 `repair()` 方法 |
| `src/plugins/list-page/batch-lists/ratings.ts` | 导出 `matchesBatchRatingVideo` 统一视频匹配规则 |
| `src/plugins/list-page/batch-lists/task-control.ts` | 实现 `repairStuckBatchRatings`：判定卡住任务、取消账本记录、写回任务日志、解除暂停与释放保留回执 |
| `src/components/setting-panels/batch-tasks-panel.tsx` | 新增「修复评价未确认」按钮并更新面板说明 |
| `src/plugins/setting/setting-form-bind.ts` | 绑定修复按钮、执行修复、刷新任务表与结果提示 |
| `tests/batch-task-control.test.ts`、`tests/batch-tasks-panel.test.ts` | 覆盖完成任务、暂停任务继续清单、无关任务不受影响、清单错误保留与按钮渲染 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、相关文档 | 版本 2.22.0 与索引同步 |

## 4. 执行验证记录

Windows，Bun 1.5.0、Vitest 4.1.10、Vite 8.2.1。

| 命令 | 实际输出 |
| :--- | :--- |
| `bun run test tests/batch-task-control.test.ts tests/batch-tasks-panel.test.ts` | 2 文件、9 用例通过 |
| `bun run test` | 144 文件、1612 用例通过 |
| `bun run build`、`bun run check:version`、检查产物头 | 652 模块，2,294.03 kB，gzip 562.78 kB；`@version 2.22.0` 与版本字段一致 |
| `bun run lint`、`bun run lint:css`、`bun run check:structure`、`bun run check:arch`、`bun run check:alias`、`bun run check:selectors` | ESLint/Stylelint 退出码 0；503 文件、99 目录；580 模块、跨域违规 0；8 个别名一致；78 文件/233 字面量 |
| `bun run check:docs`、`bun run check:version`、`git diff --check` | `check-doc-catalog: OK (47 plugins, 102 core files)`；`check-doc-links: OK (257 个文档链接有效, 185 个编号文档)`；`check-version-sync: OK (2.22.0)`；差异格式通过（仅既有 CRLF 提示） |

限制：使用 GM/操作同步存储与 Web Locks 替身验证任务修复与账本状态；未在真实 Tampermonkey 中对截图中的旧任务执行点击验证。

## 5. 后续验证建议

1. 在设置「批量任务」点击「修复评价未确认」，确认存在失败评价记录的任务被解除暂停并完成，清单操作未完成的任务随后由自动恢复继续。
2. 确认「操作同步」中被取消的记录不再保留，成功记录与仅清单失败的任务未被误改。
3. 若用户确实需要评价同步到网站，修复后应使用「操作同步」重试或详情页手动确认，而不是依赖跳过评价。
