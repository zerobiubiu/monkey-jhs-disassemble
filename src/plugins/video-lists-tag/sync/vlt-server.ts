/**
 * 服务端变更管线 —— JavDB API 请求 + 恢复日志 + 权威状态校验。
 *
 * 实现已拆分至：
 * - vlt-server-api.ts — postJavdbListMutation + fetchAuthoritativeCheckboxState + 恢复日志
 * - vlt-server-recover.ts — recoverPendingServerSyncs + commitAuthoritativeState
 *
 * 本文件保留：
 * - setupCheckboxListener：接管 JavDB 原生清单 checkbox change 事件
 * - enqueueServerCheckboxMutation / performServerCheckboxMutation：串行化变更管线
 * - re-export fetchAuthoritativeCheckboxState（vlt-create-list.tsx 依赖）
 */

import { showToast } from '@plugins/video-lists-tag/ui/vlt-toast';
import {
    reconcileAfterConfirmedMutation,
    reconcileListBeforeMutation,
    setupAutomaticListReconciliation
} from '@plugins/video-lists-tag/vlt-reconcile';
import { enqueueAssociationTask, listAssociationKey } from '@plugins/video-lists-tag/vlt-lock-queue';
import { handleCheckboxChange } from '@plugins/video-lists-tag/sync/vlt-checkbox';
import {
    getListInfo,
    getMovieInfo,
    flashListPanelResult,
    LOG_PREFIX,
    markListPanelPending,
    setListCheckboxBusy,
    setListCheckboxState,
    setListDisplayedCount
} from '@plugins/video-lists-tag/vlt-helpers';
import type { ListInfo, MovieInfo } from '@plugins/video-lists-tag/vlt-helpers';
import {
    createPendingJournal,
    fetchAuthoritativeCheckboxState,
    postJavdbListMutation,
    removePendingJournal
} from '@plugins/video-lists-tag/server/vlt-server-api';
import type { PendingServerSync } from '@plugins/video-lists-tag/server/vlt-server-api';
import { commitAuthoritativeState, recoverPendingServerSyncs } from '@plugins/video-lists-tag/server/vlt-server-recover';
import { isCurrentListIntent } from '@plugins/video-lists-tag/server/vlt-intent';
import { registerServerMutationImpl } from '@plugins/video-lists-tag/server/vlt-server-port';

export { fetchAuthoritativeCheckboxState };

let checkboxListenerInstalled = false;

async function performServerCheckboxMutation(
    movieInfo: MovieInfo,
    listInfo: ListInfo,
    checked: boolean,
    input: HTMLInputElement | null,
    checkedBeforeMutation: boolean,
    createdAt: number,
    intentId: string
): Promise<void> {
    const listId = listInfo.list_id;
    let confirmedChecked: boolean | null = null;
    // 进行中保持操作前的勾选态：目标态只在终态（权威提交/服务端回执/回退）落地。
    // 若此刻就显示目标态，用户会把「正在处理」误读成「已完成」，失败回退时更困惑。
    setListCheckboxState(listId, checkedBeforeMutation);
    setListCheckboxBusy(listId, true);

    try {
        if (input) {
            await reconcileListBeforeMutation(input, movieInfo.designation, checkedBeforeMutation);
        }

        const pending: PendingServerSync = {
            version: 1,
            videoId: input?.value || movieInfo.info.href.match(/\/v\/([^/?#]+)/)?.[1] || '',
            desiredChecked: checked,
            movieInfo,
            listInfo,
            createdAt,
            intentId
        };
        if (!pending.videoId) throw new Error('无法识别 JavDB 影片 ID');
        const journalKey = await createPendingJournal(pending);
        if (!journalKey) throw new Error('无法确认清单恢复日志与最新意图，本次未发送网站请求');
        if (!pending.intentId || !isCurrentListIntent(pending.videoId, listId, pending.intentId)) return;
        const serverResult = await postJavdbListMutation(pending.videoId, listId, checked);

        if (serverResult.kind === 'rejected') {
            removePendingJournal(journalKey);
            setListCheckboxState(listId, checkedBeforeMutation);
            flashListPanelResult(listId, 'failed', checked);
            showToast(`✗ JavDB 清单更新失败：${serverResult.message}`, 'error');
            return;
        }

        if (serverResult.kind === 'unknown') {
            const observed = await fetchAuthoritativeCheckboxState(pending.videoId, listId);
            setListCheckboxState(listId, observed?.checked ?? checkedBeforeMutation);
            if (observed?.count !== null && observed?.count !== undefined) {
                setListDisplayedCount(listId, observed.count);
            }
            flashListPanelResult(listId, 'failed', checked);
            showToast(
                `⚠ 无法确认 JavDB 最终状态（${serverResult.message}），本地未改动；下次打开页面会自动核对`,
                'warning'
            );
            return;
        }

        confirmedChecked = checked;
        const authoritative = await fetchAuthoritativeCheckboxState(pending.videoId, listId);
        if (authoritative) {
            confirmedChecked = authoritative.checked;
            const outcome = await commitAuthoritativeState(pending, authoritative, true);
            if (outcome === 'applied') {
                removePendingJournal(journalKey);
                flashListPanelResult(listId, 'done', authoritative.checked);
            } else if (outcome === 'pending-calibration') {
                // 服务端与当前影片归属已落地，仅整表数量待校准 —— 不能显示「未生效」。
                flashListPanelResult(listId, 'done', authoritative.checked);
                showToast('⚠ JavDB 已更新，本地清单数量将在下次打开页面时继续校准', 'warning');
            } else {
                flashListPanelResult(listId, 'failed', checked);
                showToast(
                    '⚠ JavDB 已更新，本地完整清单将在下次打开页面时继续校准',
                    'warning'
                );
            }
            return;
        }

        setListCheckboxState(listId, checked);
        const reconciled = await reconcileAfterConfirmedMutation(
            listId,
            movieInfo.designation,
            checked
        );
        const result = reconciled
            && pending.intentId && isCurrentListIntent(pending.videoId, listId, pending.intentId)
            ? await handleCheckboxChange(movieInfo, listInfo, checked, {
                  serverConfirmed: true
              })
            : null;
        if (result) {
            removePendingJournal(journalKey);
            flashListPanelResult(listId, 'done', checked);
        } else {
            flashListPanelResult(listId, 'failed', checked);
            showToast(
                '⚠ JavDB 已更新，但暂时无法复核最终清单；恢复日志已保留',
                'warning'
            );
        }
    } catch (error) {
        setListCheckboxState(
            listId,
            confirmedChecked === null ? checkedBeforeMutation : confirmedChecked
        );
        flashListPanelResult(listId, 'failed', checked);
        const message = error instanceof Error ? error.message : String(error);
        console.error(`${LOG_PREFIX} JavDB 清单同步失败`, error);
        showToast(
            confirmedChecked === null
                ? `✗ JavDB 清单同步失败：${message}`
                : `⚠ JavDB 已更新，本地镜像将在下次打开页面时继续恢复：${message}`,
            confirmedChecked === null ? 'error' : 'warning'
        );
    } finally {
        setListCheckboxBusy(listId, false);
    }
}

export function enqueueServerCheckboxMutation(
    movieInfo: MovieInfo,
    listInfo: ListInfo,
    checked: boolean,
    input: HTMLInputElement | null,
    checkedBeforeMutation: boolean
): Promise<void> {
    const videoId = input?.value || movieInfo.info.href.match(/\/v\/([^/?#]+)/)?.[1] || '';
    const key = listAssociationKey(videoId, listInfo.list_id);
    // 点击时即确定顺序；等待关联锁期间不能把旧操作重新标为比后来的操作更新。
    const createdAt = Date.now();
    const intentId = crypto.randomUUID();
    // 进行中标记在同步入口登记、随任务结束清除（唯一持有者，避免监听器与 perform 各记一次）。
    markListPanelPending(listInfo.list_id, true);
    return enqueueAssociationTask(key, () =>
        performServerCheckboxMutation(
            movieInfo,
            listInfo,
            checked,
            input,
            checkedBeforeMutation,
            createdAt,
            intentId
        )
    ).finally(() => {
        markListPanelPending(listInfo.list_id, false);
    });
}

// 装配端口实现（规范 4.3 第 4 步「需要反转依赖 → 端口 + 适配器」）：
// vlt-checkbox 经 `server/vlt-server-port` 调用本函数，从而不再直接依赖本模块，
// 破解 vlt-server ⇄ vlt-checkbox 的运行时环。注册发生在模块初始化阶段，
// 早于任何用户交互触发的调用。
registerServerMutationImpl(enqueueServerCheckboxMutation);

/**
 * 接管 JavDB 原生清单 checkbox：先等待 `/users/save_video_to_list` 明确成功，
 * 再写本地 IDB。网络结果不确定时保留恢复日志，下次加载后用
 * `/users/simple_lists` 的最终权威状态恢复。
 */
export function setupCheckboxListener(): void {
    if (checkboxListenerInstalled) return;
    checkboxListenerInstalled = true;

    document.addEventListener(
        'change',
        (event: Event) => {
            const input = event.target as HTMLInputElement;
            if (
                input.tagName !== 'INPUT' ||
                input.type !== 'checkbox' ||
                input.dataset.action !== 'change->list#listCheckboxChanged' ||
                !input.closest('#modal-save-list')
            ) {
                return;
            }

            event.preventDefault();
            event.stopImmediatePropagation();

            const checked = input.checked;
            const checkedBeforeMutation = !checked;
            const movieInfo = getMovieInfo(input.value);
            const listInfo = getListInfo(input.dataset.listId || '');
            if (!movieInfo || !listInfo.list_id || !listInfo.info.name) {
                setListCheckboxState(listInfo.list_id, checkedBeforeMutation);
                showToast('✗ 无法读取影片或清单信息，本次操作已取消', 'error');
                return;
            }

            enqueueServerCheckboxMutation(
                movieInfo,
                listInfo,
                checked,
                input,
                checkedBeforeMutation
            ).then();
        },
        true
    );

    const currentVideoId = window.location.pathname.match(/\/v\/([^/?#]+)/)?.[1];
    const currentMovie = currentVideoId ? getMovieInfo(currentVideoId) : null;
    if (currentMovie) setupAutomaticListReconciliation(currentMovie.designation);
    recoverPendingServerSyncs().catch((error: unknown) => {
        clog.error(`${LOG_PREFIX} 未完成清单恢复暂时停止`, error);
    });
}
