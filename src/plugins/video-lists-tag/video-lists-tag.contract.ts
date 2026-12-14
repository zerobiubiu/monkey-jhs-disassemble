/**
 * video-lists-tag 域的唯一公开契约入口（规范 4.3）。
 *
 * 上下文之间**只允许**通过本文件通信：禁止直引本域内部实现文件、
 * 数据库连接、聚合内部实体或内部 helper（R4-public-contract 门禁强制）。
 *
 * 本文件由 P4 契约化流程生成：仅导出**已被跨域使用的符号**，
 * 显式命名导出（不使用 `export *`），修改内部实现时不必改动调用方。
 */

export { withState } from '@plugins/video-lists-tag/db/vlt-db-core';
export { createListForVideo } from '@plugins/video-lists-tag/server/vlt-create-request';
export { isCurrentListIntent, publishListIntent, readCurrentListIntent } from '@plugins/video-lists-tag/server/vlt-intent';
export { fetchAuthoritativeCheckboxState, postJavdbListMutation } from '@plugins/video-lists-tag/server/vlt-server-api';
export { handleCheckboxChange } from '@plugins/video-lists-tag/sync/vlt-checkbox';
export { createList } from '@plugins/video-lists-tag/vlt-create-list-api';
export { VltDb } from '@plugins/video-lists-tag/vlt-db';
export type { InventoryRecord, ListReconcileResult, MigrationData } from '@plugins/video-lists-tag/vlt-db';
export { AUTO_FAVORITE_KEYWORD, extractListNameFromInput, getCheckboxCount, getCode, getListInfo, getMovieInfo, getSeries, isListPanelPending, normalizeListName, readListPanelResult } from '@plugins/video-lists-tag/vlt-helpers';
export type { ListInfo, MovieInfo } from '@plugins/video-lists-tag/vlt-helpers';
export { enqueueAssociationTask, listAssociationKey } from '@plugins/video-lists-tag/vlt-lock-queue';
export { enqueueServerCheckboxMutation } from '@plugins/video-lists-tag/sync/vlt-server';
export { removeFromNonProtectedListsOnWatch } from '@plugins/video-lists-tag/vlt-sync';
export { reconcileListFromServerEntries } from '@plugins/video-lists-tag/vlt-reconcile';
export type { EnumeratedListVideo } from '@plugins/video-lists-tag/vlt-reconcile';
export { applyServerAssociationChanges } from '@plugins/video-lists-tag/vlt-server-association';
export type { ServerAssociationApplyResult, ServerAssociationChange } from '@plugins/video-lists-tag/vlt-server-association';
export { VltTags } from '@plugins/video-lists-tag/ui/vlt-tags';
export { showToast } from '@plugins/video-lists-tag/ui/vlt-toast';
