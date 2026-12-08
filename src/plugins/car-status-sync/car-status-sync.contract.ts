/**
 * car-status-sync 域的唯一公开契约入口（规范 4.3）。
 *
 * 上下文之间**只允许**通过本文件通信：禁止直引本域内部实现文件、
 * 数据库连接、聚合内部实体或内部 helper（R4-public-contract 门禁强制）。
 *
 * 本文件由 P4 契约化流程生成：仅导出**已被跨域使用的符号**，
 * 显式命名导出（不使用 `export *`），修改内部实现时不必改动调用方。
 */

export { buildJavdbUrl, columnarToFlat } from '@plugins/car-status-sync/car-status-columnar';
export { exportLocalDB, importLocalDB } from '@plugins/car-status-sync/car-status-db-io';
export { publishFullSnapshot } from '@plugins/car-status-sync/car-status-publish';
export type { PublishFailureReason } from '@plugins/car-status-sync/car-status-publish';
export { STATUS_CONFIG } from '@plugins/car-status-sync/domain/car-status-config';
export {
    MISSAV_SAVED_HIDDEN_ATTR,
    MISSAV_SAVED_INDEX_EVENT,
    destroyMissavSavedFilterScope,
    refreshMissavSavedFilterBar
} from '@plugins/car-status-sync/javdb-saved/javdb-missav-saved-filter';
export { applyMissavSavedIndex } from '@plugins/car-status-sync/javdb-saved/javdb-missav-saved-render';
export { isVideoPage } from '@plugins/car-status-sync/missav-renderer';
export { syncAllMissavSavedPages } from '@plugins/car-status-sync/missav-saved-sync';
export { publishVltSnapshot } from '@plugins/car-status-sync/vlt-sync-protocol';
