/**
 * 服务端关联回填入口（跨域契约）：最新意图 + 本地镜像 + 跨标签页标签刷新。
 *
 * 供「编号清单整理」等直接调用 JavDB 清单接口、不走 VLT checkbox 管线的写入方使用。
 * 调用方只能在服务端已确认后调用：先发布每条变更的最新清单意图（防止自动对账
 * 按旧意图反向补推），再回填本地；实际生效的变更广播 jdb:last-sync 刷新标签。
 */
import {
    applyServerAssociations
} from '@plugins/video-lists-tag/db/vlt-db-association';
import type {
    ServerAssociationApplyResult,
    ServerAssociationChange
} from '@plugins/video-lists-tag/db/vlt-db-association';
import {
    publishListIntent,
    readCurrentListIntent
} from '@plugins/video-lists-tag/server/vlt-intent';
import { broadcastSyncComplete } from '@plugins/video-lists-tag/sync/vlt-broadcast';

export type { ServerAssociationApplyResult, ServerAssociationChange };

/**
 * 把一条服务端确认的清单关联发布为最新意图。
 *
 * 编号整理不走 checkbox 管线；若不更新意图，详情页自动对账会按旧意图把
 * 整理移出的关联重新补推回服务器。已有同向意图时跳过写入。
 *
 * @param videoId JavDB 影片 ID
 * @param listId 清单 ID
 * @param checked 服务端确认的最终状态
 */
export function publishServerAssociationIntent(
    videoId: string,
    listId: string,
    checked: boolean
): void {
    if (!videoId || !listId) return;
    try {
        const current = readCurrentListIntent(videoId, listId);
        if (current && !current.supersedeOnly && current.desiredChecked === checked) return;
        const intentId =
            typeof crypto.randomUUID === 'function'
                ? crypto.randomUUID()
                : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        publishListIntent(videoId, listId, intentId, Date.now(), checked, { explicit: true });
    } catch (error) {
        if (typeof clog !== 'undefined') {
            clog.error('[清单镜像] 发布清单意图失败', error);
        } else {
            console.error('[清单镜像] 发布清单意图失败', error);
        }
    }
}

/**
 * 回填一批服务端确认的清单关联，并广播受影响的番号。
 *
 * @param changes 服务端确认的变更
 * @returns 实际生效的变更与跳过数
 */
export async function applyServerAssociationChanges(
    changes: readonly ServerAssociationChange[]
): Promise<ServerAssociationApplyResult> {
    // 意图先落地：即使本地 IDB 回填失败，自动对账也不会按旧意图反向补推。
    for (const change of changes) {
        publishServerAssociationIntent(change.videoId, change.listId, change.checked);
    }
    const result = await applyServerAssociations(changes);
    for (const change of result.applied) {
        broadcastSyncComplete(
            change.designation,
            change.checked ? 'add' : 'remove',
            change.checked ? 'created' : 'deleted'
        );
    }
    return result;
}
