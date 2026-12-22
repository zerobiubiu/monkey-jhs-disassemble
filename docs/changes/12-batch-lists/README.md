# 变更档案 · 批量评价与清单

> **分类**：历史变更档案（不可变正文）
> **目录序号**：12（`changes/` 层一套序号） · **文档序号**：本目录 `01`–`10`（本目录自主维护，共 10 篇）
> **主题**：批量「评价与清单」窗口与执行加固（v2.19.0–v2.19.2、v2.20.12–v2.22.0）
> **上级索引**：[changes/README.md](../README.md)；写作与新增流程见 [guides/writing-docs.md](../../guides/writing-docs.md)

## 文档清单

| 文档 | 类型 | 版本 / 阶段 | 内容概览 |
| :--- | :--- | :--- | :--- |
| [`01-batch-pending-update-quick-action.md`](01-batch-pending-update-quick-action.md) | 变更 / 快捷操作 | v2.19.0 | 批量「评价与清单」新增「加入「等待更新」并收藏」一键入口：合并组优先（同关键词多个组时精确匹配），按集合成员序号路由、满员续建；未合并时按末尾序号取实体清单；点击即固定收藏评价开始，不使用当前表单选择 |
| [`02-batch-lists-lifecycle-ui.md`](02-batch-lists-lifecycle-ui.md) | 变更 / UI | v2.19.1 | 批量「评价与清单」全生命周期重构：固定标题 + 滚动主体 + 贴底操作栏；选择页三段结构、紧凑快捷条、选中摘要与重新读取；进度页阶段色调、当前项、视频/评价双进度与统计卡；完成/待完成/已停止/执行未完成四种结算与主次操作；浮钮状态点与进度条；窄屏 44px 与减动适配 |
| [`03-batch-execution-hardening.md`](03-batch-execution-hardening.md) | 变更 / 执行与恢复 | v2.19.2 | 批量执行/恢复链加固：预写前失败重跑原 start、空恢复不再假成功；手动/恢复窗跨页占位；结果重试按 jobIds 限定；新增「暂停自动恢复」；混合 pauseRevision 不再拖停；journal v3 分片（索引/meta/item/暂停）与写后回读、单键快照回退；统计口径与稳定 live region |
| [`04-batch-owner-and-settlement.md`](04-batch-owner-and-settlement.md) | 变更 / 执行与恢复 | v2.20.12 | 以窗口生命期保护执行页、进度留在本页，完成回执拦截旧快照；中断后只恢复待办 |
| [`05-batch-settlement-warning.md`](05-batch-settlement-warning.md) | 变更 / 结算 | v2.20.13 | 区分逐项回执与辅助索引，索引丢写保留真实结果及同源回执 |
| [`06-batch-discard-recovery.md`](06-batch-discard-recovery.md) | 变更 / 恢复控制 | v2.20.14 | 结果窗可单独放弃当前未完成任务，其他任务继续自动恢复 |
| [`07-batch-failure-details.md`](07-batch-failure-details.md) | 变更 / 结果展示 | v2.20.15 | 结果窗展示失败原因，放弃范围限定为本轮失败任务 |
| [`08-batch-tasks-settings-panel.md`](08-batch-tasks-settings-panel.md) | 变更 / 设置面板 | v2.21.0 | 设置中心新增「批量任务」页：查看任务状态/失败原因，暂停、恢复或放弃失败任务 |
| [`09-execution-upgrade-compat.md`](09-execution-upgrade-compat.md) | 变更 / 执行与升级 | v2.21.1 | 旧版批量日志迁移修正、运行中放弃同步暂停、跳过无效分片读取 |
| [`10-batch-task-repair.md`](10-batch-task-repair.md) | 变更 / 任务修复 | v2.22.0 | 设置「批量任务」新增一键修复评价未确认：取消阻塞评价同步、跳过评价并解锁任务，保留本地状态与清单进度 |

## 维护约定

- 本目录文档为已执行变更档案：正文不回改，后续变化新建后继文档并标注替代关系；仅修复相对链接。
- 本目录新增文档序号取本目录当前最大序号 + 1（仅本目录内连续，不跨主题目录累计编号）；同时更新本目录清单与 [`changes/README.md`](../README.md)。
- 相关问答与排障记录见 [`qa/README.md`](../../qa/README.md)。
