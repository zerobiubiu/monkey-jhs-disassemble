# 批量失败结果展示具体原因，放弃范围限定为失败任务

> **文档类型**：变更记录 / 结果展示
> **文档状态**：已执行
> **影响范围**：批量「评价与清单」结果窗、执行器失败汇总、放弃恢复范围
> **前置文档**：[结果窗可单独放弃任务](06-batch-discard-recovery.md)
> **替代关系**：补充失败明细展示，并把「放弃任务」从当前未完成任务收窄为本轮失败任务；保留逐项回执与自动恢复。
> **生效版本**：v2.20.15

## 1. 背景

结果窗此前只显示「待完成 / 其中失败」数量，`item.error` 与 `operation.error` 虽已落盘却未展示，无法判断是网站永久拒绝还是临时失败。自动恢复窗口可能合并多个到期 job，若按当前未完成任务范围放弃，会把同窗其他仍可恢复的任务一并停掉。

## 2. 方案

- `BatchListProgress` 新增 `failures`（失败视频的 jobId、videoId、番号与错误）和 `failedJobIds`（仅本轮失败 job）；移除上一版临时使用的 `pendingJobIds`。
- 执行器在正常结算后从仍未完成且带错误的视频汇总失败项；结果窗展示前三条，其余显示「另有 N 项失败」。
- 「放弃任务」只使用 `failedJobIds`，不读取 `jobIds` 或未完成集合；同窗其他未失败、仍可恢复的任务不会被放弃。
- 失败原因与逐项回执保持一致，不改变暂停、手动继续和自动恢复的重试规则。

## 3. 实施

| 文件 | 变更 |
| :--- | :--- |
| `src/types/batch-lists.ts` | 新增 `BatchListFailure`、`failures`、`failedJobIds`，移除 `pendingJobIds` |
| `src/plugins/list-page/batch-lists/executor.ts` | 结算后汇总失败原因与失败 job id |
| `src/plugins/list-page/batch-lists/dialog.tsx` | 放弃动作限定 `failedJobIds` |
| `src/components/list-page/batch-lists-dialog.tsx`、`src/styles/list-page/batch-lists.css` | 展示失败原因列表、调整放弃按钮说明 |
| `tests/batch-lists-{service,ui}.test.ts`、`tests/browser/batch-lists-ui.ts` | 失败明细、放弃范围、隔离预览失败原因 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/architecture/batch-lists-flow.md`、本目录与上级 `README.md` | 版本与文档同步 |

## 4. 执行验证记录

Windows，Bun 1.5.0、Vitest 4.1.10、Vite 8.2.1。

| 命令 | 实际输出 |
| :--- | :--- |
| `bun run test tests/batch-lists-execution.test.ts tests/batch-lists-service.test.ts tests/batch-lists-journal.test.ts tests/batch-lists-composition.test.ts tests/batch-lists-ui.test.ts tests/batch-lists-groups.test.ts tests/batch-lists-ratings.test.ts tests/batch-lists-shortcuts.test.ts` | 8 文件、174 用例通过 |
| `bun run test` | 142 文件、1592 用例通过 |
| `bun run build`、`bun run check:version`、检查产物头 | 648 模块，2,267.03 kB，gzip 557.46 kB；`@version 2.20.15` 与版本字段一致 |
| `bun run lint`、`bun run lint:css`、`bun run check:structure`、`bun run check:arch`、`bun run check:alias` | ESLint/Stylelint 退出码 0；499 文件、99 目录；576 模块、跨域违规 0；8 个别名一致 |
| `bun run check:docs`、`bun run check:selectors`、`bun run check:version` | `check-doc-catalog: OK (47 plugins, 101 core files)`；`check-doc-links: OK (254 个文档链接有效)`；`check-site-selectors: OK (78 files, 233 literals)`；`check-version-sync: OK (2.20.15)` |

隔离预览（`?scenario=failed`，真实窗口组件与样式）实测结果窗显示失败项 `DEMO-3` 与「模拟失败：网站拒绝该清单操作」，
底部仍为「暂停自动恢复 / 放弃任务 / 关闭 / 立即重试」；截图确认失败列表与按钮布局无溢出。
隔离替身的放弃接口返回空，实际写入、失败 job 限定与提示由 jsdom 用例覆盖；未操作真实账户或 Tampermonkey。

## 5. 后续验证建议

1. 对含多个失败视频的结果窗确认显示番号与错误原因，超过三条时显示剩余数量。
2. 构造同一自动恢复窗口内一个失败 job 和一个仍可恢复 job，点击「放弃任务」后确认只移除失败 job。
3. 检查放弃失败任务后其他待办仍能按退避周期自动恢复。
