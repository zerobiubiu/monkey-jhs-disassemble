# 批量任务支持单独放弃，不再为持续失败的任务反复弹窗

> **文档类型**：变更记录 / 恢复控制
> **文档状态**：已执行
> **影响范围**：批量「评价与清单」结果窗、任务日志与自动恢复资格
> **前置文档**：[执行页归属与完成回执](04-batch-owner-and-settlement.md)、[结算提示](05-batch-settlement-warning.md)
> **替代关系**：补充结果窗恢复控制；保留暂停、手动继续与自动恢复的既有语义。
> **生效版本**：v2.20.14

## 1. 背景

持续失败的任务会按退避周期反复被自动恢复打开；用户只想停止这组失败任务的恢复，不想使用「暂停自动恢复」影响其他真正需要恢复的任务。此前没有单独放弃当前任务的入口，关闭结果窗仍会继续自动重试。

## 2. 方案

- 任务元数据增加可选 `discarded` 标记；放弃时只把当前结果中仍未完成的任务标记为放弃并写入待办映射，其他任务保持不变。
- `isBatchListJobPending`、`progressForBatchListJobs` 与自动/手动恢复统一跳过已放弃任务；已确认的逐项回执继续保留，不伪造成功，也不撤销网站操作。
- 结果窗新增「放弃任务」按钮，仅在未运行、未停止且存在未完成任务时显示；点击后提示已放弃，其他任务仍会自动恢复。保留「暂停自动恢复」用于可手动继续的暂停场景。
- 放弃操作沿用日志锁与写后回读；同源最近完成 ID 同步记录，拦截旧页读取滞后快照时的重复恢复。

## 3. 实施

| 文件 | 变更 |
| :--- | :--- |
| `src/types/batch-lists.ts` | `BatchListProgress.pendingJobIds`、`BatchListJob.discarded` |
| `src/plugins/list-page/batch-lists/journal.ts` | `discardBatchListJobs`、待办过滤与字段校验 |
| `src/plugins/list-page/batch-lists/executor.ts` | 进度携带未完成任务 ID，跳过已放弃任务 |
| `src/plugins/list-page/batch-lists/service.ts` | 排队任务遇到已放弃记录时不再伪报成功 |
| `src/plugins/list-page/batch-lists/dialog.tsx` | 结果窗「放弃任务」动作与提示 |
| `src/components/list-page/batch-lists-dialog.tsx`、`src/styles/list-page/batch-lists.css` | 按钮、提示文案与窄屏换行 |
| `tests/batch-lists-{journal,execution,ui}.test.ts`、`tests/browser/batch-lists-ui.ts` | 放弃指定任务、其他任务自动恢复、窗口交互与隔离预览替身 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/architecture/batch-lists-flow.md`、本目录与上级 `README.md` | 版本与文档同步 |

## 4. 执行验证记录

Windows，Bun 1.5.0、Vitest 4.1.10、Vite 8.2.1。

| 命令 | 实际输出 |
| :--- | :--- |
| `bun run test tests/batch-lists-execution.test.ts tests/batch-lists-service.test.ts tests/batch-lists-journal.test.ts tests/batch-lists-composition.test.ts tests/batch-lists-ui.test.ts tests/batch-lists-groups.test.ts tests/batch-lists-ratings.test.ts tests/batch-lists-shortcuts.test.ts` | 8 文件、173 用例通过 |
| `bun run test` | 142 文件、1591 用例通过 |
| `bun run build`、`bun run check:version`、检查产物头 | 648 模块，2,265.28 kB，gzip 557.13 kB；`@version 2.20.14` 与版本字段一致 |
| `bun run lint`、`bun run lint:css`、`bun run check:structure`、`bun run check:arch`、`bun run check:alias` | ESLint/Stylelint 退出码 0；499 文件、99 目录；576 模块、跨域违规 0；8 个别名一致 |
| `bun run check:docs`、`bun run check:selectors`、`bun run check:version` | `check-doc-catalog: OK (47 plugins, 101 core files)`；`check-doc-links: OK (253 个文档链接有效)`；`check-site-selectors: OK (78 files, 233 literals)`；`check-version-sync: OK (2.20.14)` |

隔离预览（`?scenario=failed`，真实窗口组件与样式）实测结果窗显示「暂停自动恢复 / 放弃任务 / 关闭 / 立即重试」四个按钮，
提示文案为「未完成记录已保留，可立即重试、放弃任务或等待自动继续。」；截图确认桌面布局无溢出。隔离替身的放弃接口返回空，
实际写入与「已放弃未完成任务」提示由 jsdom 用例覆盖；未操作真实账户或 Tampermonkey。

## 5. 后续验证建议

1. 对持续失败的任务点击「放弃任务」，确认关闭后不再自动弹窗，其他未完成任务仍按计划恢复。
2. 检查放弃后的任务记录仍保留已完成项，但不会出现在选择窗「继续未完成操作」中。
3. 若放弃写入失败，结果窗提示失败且保留任务，可再次尝试或稍后处理。
