/**
 * 跨标签页远程同步 —— GM_addValueChangeListener 接收广播并应用到本地状态。
 *
 * 提取自 vlt-sync.tsx：
 * - setupListMgmtBroadcastListener：监听清单管理广播（删除/改名），
 *   三重通道（GM / localStorage / CustomEvent）接收并分发回调。
 */
import { broadcastSubscribe } from '@platform/util/broadcast';

import { TAGS_REFRESH_KEY } from '@plugins/video-lists-tag/sync/vlt-broadcast';

/** 日志前缀。 */
const LOG_PREFIX = '[JavDB]';

/** 清单管理广播键（独立通道，不与 jdb:last-sync 混用）。 */
const LIST_MGMT_KEY = 'jdb:list-mgmt';

/** 清单管理广播 payload 结构。 */
interface ListMgmtPayload {
    type?: string;
    listId?: string;
    newName?: string;
}

/**
 * 注册清单管理广播监听器（三重通道：GM / localStorage / CustomEvent）。
 *
 * 在详情页调用时，onDelete 移除对应清单 checkbox，onRename 更新标签文本；
 * 在列表页调用时，onDelete/onRename 均触发 refreshAllTags。
 *
 * @param onDelete 删除回调
 * @param onRename 改名回调
 */
export function setupListMgmtBroadcastListener(
    onDelete: (listId: string) => void,
    onRename: (listId: string, newName: string) => void,
    opts: { signal?: AbortSignal } = {}
): void {
    /** 处理收到的广播 payload */
    const handlePayload = (payload: ListMgmtPayload | null): void => {
        if (!payload || !payload.type || !payload.listId) return;
        console.log(`${LOG_PREFIX} 收到清单管理广播:`, payload);
        if (payload.type === 'delete') {
            onDelete(payload.listId);
        } else if (payload.type === 'rename' && payload.newName) {
            onRename(payload.listId, payload.newName);
        }
    };

    // 三重通道（CustomEvent / storage / GM）接收并解析广播 payload
    broadcastSubscribe<ListMgmtPayload>(LIST_MGMT_KEY, (payload) => handlePayload(payload), {
        signal: opts.signal
    });
}

/**
 * 注册「清单标签全量刷新」广播监听器（三重通道）。
 *
 * 用于批量本地镜像变更（编号整理校准等）后一次性刷新所有卡片标签，
 * 避免逐番号广播产生数百次 GM/localStorage 写入。
 *
 * @param onRefresh 刷新回调（列表页通常为 VltTags.refreshAllTags）
 * @param opts 可选取消信号（插件销毁时自动停止接收）
 */
export function setupTagsRefreshListener(
    onRefresh: () => void,
    opts: { signal?: AbortSignal } = {}
): void {
    broadcastSubscribe<{ time?: number }>(TAGS_REFRESH_KEY, () => onRefresh(), {
        signal: opts.signal
    });
}
