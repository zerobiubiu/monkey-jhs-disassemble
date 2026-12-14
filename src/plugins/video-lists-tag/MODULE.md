# Module / Context: video-lists-tag

> 初版由重构流程从代码事实生成（文件清单 / 契约导出 / 白名单边 / 测试）；之后随本域演进手工维护。
> 规范依据：3.3（分层）、4.3（公开契约）、8.1（MODULE.md）、附录 A。

- **合规级别**：L3（全域，见 [ADR-0001](../../../../docs/decisions/0001-full-l3-dev-frame.md)）
- **物理规模**：33 个 TS/TSX 文件
- **公开契约**：`video-lists-tag.contract.ts`

## 1. 职责

本域是 JavDB/MissAV 增强工具箱中的一个边界模块；具体职责以目录内实现与下方文件清单为准。
**明确不负责**：其他域的规则、共享基座（`src/kernel`、`src/platform`）与组合根装配。

## 2. 文件与分层

### (根目录)

- `video-lists-tag.contract.ts`
- `vlt-create-list-api.ts`
- `vlt-create-list.tsx`
- `vlt-db.ts`
- `vlt-helpers.ts`
- `vlt-list-mgmt.ts`
- `vlt-lock-queue.ts`
- `vlt-plugin.ts`
- `vlt-reconcile.ts`
- `vlt-server-association.ts`
- `vlt-sync.tsx`

### db/

- `db/vlt-db-association.ts`
- `db/vlt-db-core.ts`
- `db/vlt-db-migrate.ts`
- `db/vlt-db-reconcile.ts`

### server/

- `server/vlt-create-confirm.ts`
- `server/vlt-create-request.ts`
- `server/vlt-intent.ts`
- `server/vlt-reconcile-snapshot.ts`
- `server/vlt-server-api.ts`
- `server/vlt-server-port.ts`
- `server/vlt-server-recover.ts`

### sync/

- `sync/vlt-broadcast.ts`
- `sync/vlt-checkbox.ts`
- `sync/vlt-remote-sync.ts`
- `sync/vlt-server.ts`
- `sync/vlt-sync-listener.ts`

### ui/

- `ui/vlt-create-list-ui.tsx`
- `ui/vlt-filter-apply.ts`
- `ui/vlt-filter-bar.ts`
- `ui/vlt-tag-renderer.ts`
- `ui/vlt-tags.ts`
- `ui/vlt-toast.tsx`

## 3. 公开契约（跨域唯一入口）

跨上下文只能通过这些导出通信（R4 门禁强制）：

- `@plugins/video-lists-tag/db/vlt-db-core`：`withState`
- `@plugins/video-lists-tag/server/vlt-create-request`：`createListForVideo`
- `@plugins/video-lists-tag/server/vlt-intent`：`isCurrentListIntent`、`publishListIntent`、`readCurrentListIntent`
- `@plugins/video-lists-tag/server/vlt-server-api`：`fetchAuthoritativeCheckboxState`、`postJavdbListMutation`
- `@plugins/video-lists-tag/sync/vlt-checkbox`：`handleCheckboxChange`
- `@plugins/video-lists-tag/vlt-create-list-api`：`createList`
- `@plugins/video-lists-tag/vlt-db`：`VltDb`
- `@plugins/video-lists-tag/vlt-db`：`InventoryRecord`、`ListReconcileResult`、`MigrationData`
- `@plugins/video-lists-tag/vlt-helpers`：`AUTO_FAVORITE_KEYWORD`、`extractListNameFromInput`、`getCheckboxCount`、`getCode`、`getListInfo`、`getMovieInfo`、`getSeries`、`isListPanelPending`、`normalizeListName`、`readListPanelResult`
- `@plugins/video-lists-tag/vlt-helpers`：`ListInfo`、`MovieInfo`
- `@plugins/video-lists-tag/vlt-lock-queue`：`enqueueAssociationTask`、`listAssociationKey`
- `@plugins/video-lists-tag/sync/vlt-server`：`enqueueServerCheckboxMutation`
- `@plugins/video-lists-tag/vlt-reconcile`：`reconcileListFromServerEntries`、`EnumeratedListVideo`
- `@plugins/video-lists-tag/vlt-server-association`：`applyServerAssociationChanges`、`ServerAssociationChange`、`ServerAssociationApplyResult`
- `@plugins/video-lists-tag/vlt-sync`：`removeFromNonProtectedListsOnWatch`
- `@plugins/video-lists-tag/ui/vlt-tags`：`VltTags`
- `@plugins/video-lists-tag/ui/vlt-toast`：`showToast`

## 4. 上下文关系（实际协作边）

**入边（依赖本域）**：

- ← `list-page`（6 条，处置：`keep-contract`）
- ← `detail-page-button`（4 条，处置：`keep-contract`）
- ← `car-status-sync`（1 条，处置：`keep-contract`）
- ← `list-reflow`（2 条，处置：`keep-contract`）
- ← `setting`（1 条，处置：`keep-contract`）

权威登记：[`arch/boundary-whitelist.json`](../../../../arch/boundary-whitelist.json)。

## 5. 数据归属与一致性

存储键与聚合归属见 [`docs/architecture/README.md`](../../../../docs/architecture/README.md) §6。
GM 存储无事务、无唯一约束的缺口已在该文档登记，本域不另行假设更强保证。

## 6. 相关测试

- `tests/vlt-db-association.test.ts`：服务端确认关联回填本地镜像的纯状态逻辑（计数/revision/影片记录/缺清单名跳过）。
- `tests/vlt-server-association.test.ts`：意图发布、同向意图去重、标签广播范围与本地失败前意图落盘。
