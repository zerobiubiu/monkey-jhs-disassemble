# Module / Context: list-page

> 初版由重构流程从代码事实生成（文件清单 / 契约导出 / 白名单边 / 测试）；之后随本域演进手工维护。
> 规范依据：3.3（分层）、4.3（公开契约）、8.1（模块声明卡）、附录 A。

- **合规级别**：L3（全域，见 [全域 L3 分级决策](../decisions/full-l3-dev-frame.md)）
- **物理规模**：26 个 TS/TSX 文件
- **公开契约**：`list-page.contract.ts`

## 1. 职责

本域是 JavDB/MissAV 增强工具箱中的一个边界模块；具体职责以目录内实现与下方文件清单为准。
**明确不负责**：其他域的规则、共享基座（`src/kernel`、`src/platform`）与组合根装配。

## 2. 文件与分层

### (根目录)

- `list-page.contract.ts`
- `lp-batch-actions.ts`
- `lp-batch-state.ts`
- `lp-batch-sync.ts`
- `lp-batch.tsx`
- `lp-card-tags.ts`
- `lp-dom.ts`
- `lp-filter.tsx`
- `lp-jump-page.tsx`
- `lp-publish-date.ts`
- `lp-translate.ts`
- `weekly-recommend-filters.ts`
- `weekly-recommend.tsx`

### batch-lists/

- `batch-lists/dialog.tsx`
- `batch-lists/directory.ts`
- `batch-lists/execution-state.ts`
- `batch-lists/executor.ts`
- `batch-lists/groups.ts`
- `batch-lists/journal.ts`
- `batch-lists/ratings.ts`
- `batch-lists/recovery.ts`
- `batch-lists/service.ts`
- `batch-lists/shortcuts.ts`
- `batch-lists/task-control.ts`：设置页任务投影与暂停/放弃/一键修复评价未确认
- `batch-lists/site.ts`
- `batch-lists/window-claim.ts`

## 3. 公开契约（跨域唯一入口）

跨上下文只能通过这些导出通信（R4 门禁强制）：

- `@plugins/list-page/lp-batch-sync`：`cancelOpSync`、`isOpSyncQueued`、`retryFailedOpSync`、`retryOpSync`
- `@plugins/list-page/lp-batch`：`PRELOAD_QUEUE_TOGGLE_EVENT`

## 4. 上下文关系（实际协作边）

**出边（本域依赖）**：

- → `video-lists-tag`（6 条，处置：`keep-contract`）
- → `detail-page-button`（1 条，处置：`keep-contract`）
- → `other-site`（1 条，处置：`extract-readonly`）
- → `site-tag-filter`（1 条，处置：`extract-readonly`）
- → `status-tag-filter`（1 条，处置：`extract-readonly`）

**入边（依赖本域）**：

- ← `setting`（2 条，处置：`lift-composition`）
- ← `other-site`（1 条，处置：`keep-contract`）

权威登记：[`arch/boundary-whitelist.json`](../../arch/boundary-whitelist.json)。

## 5. 数据归属与一致性

存储键与聚合归属见 [`ARCHITECTURE.md`](../../ARCHITECTURE.md) §4.3。
GM 存储无事务、无唯一约束的缺口已在该文档登记，本域不另行假设更强保证。

## 6. 相关测试

- `tests/batch-lists-{execution,service,journal,composition,ui}.test.ts`、`tests/batch-task-control.test.ts`：窗口占位、排队与中断接管、陈旧快照、逐项回执、组合评价、暂停/放弃/评价修复与设置页任务投影。执行与恢复规则见[批量操作与恢复](../architecture/batch-lists-flow.md)。

- `tests/lp-publish-date-tone.test.ts`：发布日期色阶与实际倒计时、双行徽章结构与旧版单行徽标迁移、评分文本前导空白清理、日期原文保留、主列表追加与重排、推荐卡片、本地跨日更新、首页列表晚到挂载及销毁。
- `tests/lp-card-tags.test.ts`：卡片番号右侧标签区动态宽度分配、余量回补、窄卡 `+N` 折叠、无标签宽裕占位、站点标签筛选采集零污染、单例浮层与 MissAV 点击转发。
- 其余覆盖率以 `bun run test` 全量结果为准。
