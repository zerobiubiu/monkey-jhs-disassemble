# Module / Context: setting

> 初版由重构流程从代码事实生成（文件清单 / 契约导出 / 白名单边 / 测试）；之后随本域演进手工维护。
> 规范依据：3.3（分层）、4.3（公开契约）、8.1（模块声明卡）、附录 A。

- **合规级别**：L3（全域，见 [全域 L3 分级决策](../decisions/full-l3-dev-frame.md)）
- **物理规模**：18 个 TS/TSX 文件
- **公开契约**：`setting.contract.ts`

## 1. 职责

本域是 JavDB/MissAV 增强工具箱中的一个边界模块；具体职责以目录内实现与下方文件清单为准。
**明确不负责**：其他域的规则、共享基座（`src/kernel`、`src/platform`）与组合根装配。

## 2. 文件与分层

### (根目录)

- `backup-provider.ts`
- `cache-management.ts`
- `data-import-export.ts`
- `git-backup-client.ts`
- `git-operations.ts`
- `setting-autobackup.ts`
- `setting-form-bind.ts`
- `setting-form-binder.ts`
- `setting-form-load.ts`
- `setting-tag-ops.ts`
- `shortcut-panel-dom.ts`
- `shortcut-recorder.ts`
- `webdav-operations.ts`

### domain/

- `domain/setting-keys.ts`

### jhs-sync/

- `jhs-sync/fav-sync-bind.ts`
- `jhs-sync/index.ts`
- `jhs-sync/sync-engine.ts`
- `jhs-sync/sync-session.ts`

## 3. 公开契约（跨域唯一入口）

本域当前没有跨域消费者，故无契约导出；契约文件保留为占位与未来入口。

## 4. 上下文关系（实际协作边）

**出边（本域依赖）**：

- → `list-page`（2 条，处置：`lift-composition`）
- → `car-status-sync`（1 条，处置：`keep-contract`）
- → `video-lists-tag`（1 条，处置：`keep-contract`）

权威登记：[`arch/boundary-whitelist.json`](../../arch/boundary-whitelist.json)。

## 5. 数据归属与一致性

存储键与聚合归属见 [`ARCHITECTURE.md`](../../ARCHITECTURE.md) §4.3。
GM 存储无事务、无唯一约束的缺口已在该文档登记，本域不另行假设更强保证。

## 6. 相关测试

- `tests/setting/backup-extra-restore.test.ts`
- `tests/setting/backup-restore.test.ts`
- `tests/setting/batch-concurrency.test.ts`
- `tests/setting/storage-import.test.ts`
- `tests/setting-switch-hit-area.test.ts`
- `tests/shortcut-panel-state.test.ts`
- `tests/shortcut-panel-render.test.ts`
- `tests/batch-tasks-panel.test.ts`（设置页「批量任务」面板、修复按钮与任务表格）
