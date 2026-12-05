/**
 * 服务端变更管线 —— 恢复未完成同步 + 权威状态提交。
 *
 * 提取自 vlt-server.ts：
 * - recoverPendingServerSyncs：页面加载时恢复未完成的变更
 * - commitAuthoritativeState：将权威状态写入本地 IDB
 */
import { VltDb } from '@plugins/video-lists-tag/vlt-db';
import { handleCheckboxChange } from '@plugins/video-lists-tag/sync/vlt-checkbox';
import {
    reconcileListWithJavdb
} from '@plugins/video-lists-tag/vlt-reconcile';
import { enqueueAssociationTask, listAssociationKey } from '@plugins/video-lists-tag/vlt-lock-queue';
import {
    LOG_PREFIX,
    setListCheckboxState,
    setListDisplayedCount,
    withListPanelPending
} from '@plugins/video-lists-tag/vlt-helpers';
import type { ListInfo } from '@plugins/video-lists-tag/vlt-helpers';
import {
    fetchAuthoritativeCheckboxState,
    postJavdbListMutation,
    readPendingJournals,
    removePendingJournal
} from '@plugins/video-lists-tag/server/vlt-server-api';
import type { AuthoritativeCheckboxState, PendingServerSync } from '@plugins/video-lists-tag/server/vlt-server-api';
import { isCurrentListIntent, publishListIntent } from '@plugins/video-lists-tag/server/vlt-intent';

/**
 * 权威状态提交结果：
 * - `applied`：服务端状态与本地镜像均已落地；
 * - `pending-calibration`：服务端与当前影片归属已落地，仅整表数量校准未完成；
 * - `failed`：未提交（意图已被替代、权威校验失败或本地写入失败）。
 */
export type AuthoritativeCommitResult = 'applied' | 'pending-calibration' | 'failed';

export async function commitAuthoritativeState(
    entry: PendingServerSync,
    authoritative: AuthoritativeCheckboxState,
    notify: boolean
): Promise<AuthoritativeCommitResult> {
    if (!entry.intentId || !isCurrentListIntent(entry.videoId, entry.listInfo.list_id, entry.intentId)) return 'failed';
    if (!authoritative.name) return 'failed';
    // doc/234：权威状态与用户期望相反 → 服务器大概率未写入该变更（网络抖动等），
    // 按「脚本记录优先」重试推送用户期望状态；重推确认后才以期望状态提交本地。
    if (authoritative.checked !== entry.desiredChecked) {
        const retry = await postJavdbListMutation(
            entry.videoId,
            entry.listInfo.list_id,
            entry.desiredChecked
        );
        if (retry.kind !== 'confirmed') {
            console.warn(
                `${LOG_PREFIX} 权威状态与期望相反且重推未确认，保留恢复日志：` +
                    `${entry.movieInfo.designation} ${entry.listInfo.list_id}`
            );
            return 'failed';
        }
        const recheck = await fetchAuthoritativeCheckboxState(entry.videoId, entry.listInfo.list_id);
        if (!recheck?.name || recheck.checked !== entry.desiredChecked) {
            console.warn(
                `${LOG_PREFIX} 重推后仍无法确认期望状态，保留恢复日志：` +
                    `${entry.movieInfo.designation} ${entry.listInfo.list_id}`
            );
            return 'failed';
        }
        authoritative = recheck;
    }

    const listInfo: ListInfo = {
        ...entry.listInfo,
        info: {
            ...entry.listInfo.info,
            name: authoritative.name || entry.listInfo.info.name
        }
    };
    let reconciledBeforeCommit = false;
    if (authoritative.count !== null) {
        const before = await VltDb.getListReconcileState(
            entry.listInfo.list_id,
            entry.movieInfo.designation
        );
        const projectedCount =
            before.actualCount +
            (authoritative.checked && before.hasDesignation === false
                ? 1
                : !authoritative.checked && before.hasDesignation === true
                  ? -1
                  : 0);
        if (projectedCount !== authoritative.count) {
            reconciledBeforeCommit = await reconcileListWithJavdb(entry.listInfo.list_id, {
                expectedCount: authoritative.count,
                designation: entry.movieInfo.designation,
                checked: authoritative.checked,
                quiet: !notify
            });
            if (!reconciledBeforeCommit) return 'failed';
        }
    }

    if (!isCurrentListIntent(entry.videoId, entry.listInfo.list_id, entry.intentId)) return 'failed';
    const result = await handleCheckboxChange(
        entry.movieInfo,
        listInfo,
        authoritative.checked,
        {
            serverConfirmed: true,
            silent: !notify || reconciledBeforeCommit,
            skipAutomation: !notify
        }
    );
    if (!result) return 'failed';

    setListCheckboxState(entry.listInfo.list_id, authoritative.checked);
    if (authoritative.count !== null) {
        setListDisplayedCount(entry.listInfo.list_id, authoritative.count);
        const state = await VltDb.getListReconcileState(
            entry.listInfo.list_id,
            entry.movieInfo.designation
        );
        if (
            state.inventory &&
            (state.actualCount !== authoritative.count ||
                state.hasDesignation !== authoritative.checked)
        ) {
            // 服务端与本片归属已落地，仅整表数量校准未完成 —— 不能当作「未生效」。
            const calibrated = await reconcileListWithJavdb(entry.listInfo.list_id, {
                expectedCount: authoritative.count,
                designation: entry.movieInfo.designation,
                checked: authoritative.checked,
                quiet: !notify
            });
            return calibrated ? 'applied' : 'pending-calibration';
        }
    }
    return 'applied';
}

export async function recoverPendingServerSyncs(): Promise<void> {
    // 尚无权威记录的升级场景先恢复最新日志，再让旧日志服从最新意图。
    for (const { key, entry } of readPendingJournals().slice().reverse()) {
        const associationKey = listAssociationKey(entry.videoId, entry.listInfo.list_id);
        await withListPanelPending(entry.listInfo.list_id, () =>
            enqueueAssociationTask(associationKey, async () => {
            // 枚举后可能等待另一个标签页的新操作，必须在关联锁内重新确认最新身份。
            entry.intentId ||= `legacy:${key}`;
            publishListIntent(entry.videoId, entry.listInfo.list_id, entry.intentId, entry.createdAt, entry.desiredChecked);
            if (!isCurrentListIntent(entry.videoId, entry.listInfo.list_id, entry.intentId)) {
                removePendingJournal(key);
                return;
            }
            const authoritative = await fetchAuthoritativeCheckboxState(
                entry.videoId,
                entry.listInfo.list_id
            );
            if (!authoritative) return;
            const outcome = await commitAuthoritativeState(entry, authoritative, false);
            if (outcome === 'applied') {
                removePendingJournal(key);
                console.log(
                    `${LOG_PREFIX} 已恢复未完成清单同步：${entry.movieInfo.designation} ` +
                        `${authoritative.checked ? 'add' : 'remove'} ${entry.listInfo.list_id}`
                );
            } else if (outcome === 'pending-calibration') {
                // 服务端与归属已落地，仅整表数量待校准：保留日志留待下次继续核对。
                console.log(
                    `${LOG_PREFIX} 清单数量待校准，保留恢复日志：` +
                        `${entry.movieInfo.designation} ${entry.listInfo.list_id}`
                );
            }
            })
        );
    }
}
