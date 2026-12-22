/** 批量任务控制端口实现：把持久日志投影为设置页视图，并转发暂停/放弃/修复动作。 */
import type { BatchListFailure, BatchListJob, BatchTaskRepairResult, BatchTaskStatus, BatchTaskView } from '@types-app/batch-lists';

import { registerBatchTaskControl } from '@platform/sync/batch-task-control';
import { withRatingStateLock } from '@platform/sync/rating-locks';
import { listOpSyncRecords, releaseRetainedOpSync, setOpSyncState, type OpSyncRecord } from '@platform/sync/op-sync-records';

import { discardBatchListJobs, isBatchListItemPending, isBatchListJobPending, readBatchListJobs, setBatchListJobsPaused,
    updateBatchListItemState, withBatchListJournalLock, writeBatchListJobs } from '@plugins/list-page/batch-lists/journal';
import { matchesBatchRatingVideo } from '@plugins/list-page/batch-lists/ratings';

const STATUS_RANK: Record<BatchTaskStatus, number> = {
    failed: 0,
    paused: 1,
    pending: 2,
    completed: 3,
    discarded: 4
};

/** 单个任务投影；失败原因仅收集仍未完成且带错误的视频。 */
export function toBatchTaskView(job: BatchListJob): BatchTaskView {
    const pendingItems = job.items.filter(isBatchListItemPending);
    const failures: BatchListFailure[] = pendingItems
        .filter((item) => item.error.trim())
        .map((item) => ({ jobId: job.id, videoId: item.videoId, carNum: item.carNum, error: item.error.trim() }));
    const pending = isBatchListJobPending(job);
    const status: BatchTaskStatus = job.discarded ? 'discarded'
        : !pending ? 'completed'
            : job.paused ? 'paused'
                : failures.length > 0 ? 'failed' : 'pending';
    return {
        id: job.id, status, createdAt: job.createdAt, updatedAt: job.updatedAt, retryAt: job.retryAt, attempts: job.attempts,
        desiredChecked: job.desiredChecked, listNames: job.lists.map((list) => list.name),
        total: job.items.length, succeeded: job.items.filter((item) => !isBatchListItemPending(item) && item.state !== 'superseded').length,
        // 已放弃任务不再计入待恢复；失败原因保留用于追溯。
        pending: status === 'discarded' ? 0 : pendingItems.length, failed: failures.length, failures,
        canPause: pending && !job.paused, canResume: pending && !!job.paused, canDiscard: pending && failures.length > 0
    };
}

export function listBatchTaskViews(): BatchTaskView[] {
    return readBatchListJobs('all').map(toBatchTaskView).sort((left, right) =>
        STATUS_RANK[left.status] - STATUS_RANK[right.status] || right.updatedAt - left.updatedAt);
}

function recordIdentity(record: Pick<OpSyncRecord, 'carNum' | 'kind'>): string {
    return record.carNum.trim().toLowerCase() + '|' + record.kind;
}

/**
 * 一键修复卡在评价确认的任务：取消阻塞评价同步并跳过评价，保留本地状态，
 * 解除暂停、重置退避，让剩余清单由自动恢复继续。
 */
export async function repairStuckBatchRatings(): Promise<BatchTaskRepairResult> {
    const rows = listOpSyncRecords();
    const pendingJobs = readBatchListJobs('pending');
    const selected = new Set<string>();
    for (const job of pendingJobs) {
        if (job.items.some((item) => !item.ratingsComplete && (
            item.error.includes('评价尚未确认') ||
            rows.some((record) => matchesBatchRatingVideo(item, record) && record.state === 'failed')
        ))) selected.add(job.id);
    }
    if (!selected.size) return { tasks: 0, items: 0, completed: 0, pending: 0 };

    const targetItems = pendingJobs.filter((job) => selected.has(job.id))
        .flatMap((job) => job.items.filter((item) => !item.ratingsComplete).map((item) => ({ job, item })));
    const blocking = new Map<string, OpSyncRecord>();
    const releases = new Map<string, OpSyncRecord>();
    for (const { job, item } of targetItems) {
        for (const record of rows) {
            if (!matchesBatchRatingVideo(item, record)) continue;
            const ownRating = !!job.rating && !!item.rating && record.kind === job.rating.kind &&
                record.revision === item.rating.revision;
            if (ownRating) releases.set(recordIdentity(record), record);
            if (['pending', 'running', 'failed'].includes(record.state)) {
                blocking.set(recordIdentity(record), record);
                releases.set(recordIdentity(record), record);
            }
        }
    }
    const canceled: OpSyncRecord[] = [];
    if (blocking.size) {
        await withRatingStateLock(() => {
            for (const [key, snapshot] of blocking) {
                const fresh = listOpSyncRecords().find((record) => recordIdentity(record) === key);
                if (!fresh || !['pending', 'running', 'failed'].includes(fresh.state) || fresh.revision !== snapshot.revision) continue;
                const updated = setOpSyncState(fresh.carNum, fresh.kind, 'cancelled', {
                    error: '', expectedRevision: fresh.revision
                });
                if (updated) canceled.push(updated);
            }
        });
    }

    const latestRows = listOpSyncRecords();
    let tasks = 0;
    let items = 0;
    let completed = 0;
    let pending = 0;
    const now = Date.now();
    await withBatchListJournalLock(async () => {
        const current = readBatchListJobs();
        for (const job of current) {
            if (!selected.has(job.id) || !isBatchListJobPending(job)) continue;
            let changed = false;
            for (const item of job.items) {
                if (item.ratingsComplete) continue;
                if (item.rating && !['success', 'superseded'].includes(item.rating.phase)) {
                    const confirmed = !!job.rating && latestRows.some((record) => record.state === 'success' &&
                        record.kind === job.rating!.kind && record.revision === item.rating!.revision &&
                        matchesBatchRatingVideo(item, record));
                    item.rating.phase = confirmed ? 'success' : 'superseded';
                }
                item.ratingsComplete = true;
                item.error = item.operations.filter((operation) => operation.state === 'pending')
                    .map((operation) => operation.error).filter(Boolean).join('；');
                updateBatchListItemState(item);
                items++;
                changed = true;
            }
            if (!changed) continue;
            job.paused = false;
            job.attempts = 0;
            job.retryAt = now;
            job.updatedAt = now;
            job.ratingsComplete = job.items.every((entry) => entry.ratingsComplete);
            tasks++;
            if (isBatchListJobPending(job)) pending++;
            else completed++;
        }
        if (items > 0) writeBatchListJobs(current);
    });
    if (releases.size || canceled.length) {
        await withRatingStateLock(() => {
            const releaseMap = new Map(releases);
            for (const record of canceled) releaseMap.set(recordIdentity(record), record);
            for (const record of releaseMap.values()) {
                releaseRetainedOpSync({ carNum: record.carNum, kind: record.kind, revision: record.revision });
            }
        });
    }
    return { tasks, items, completed, pending };
}

registerBatchTaskControl({
    list: listBatchTaskViews,
    async discard(ids) {
        const allowed = new Set(listBatchTaskViews().filter((task) => ids.has(task.id) && task.canDiscard).map((task) => task.id));
        if (!allowed.size) return 0;
        return (await discardBatchListJobs(allowed)).length;
    },
    async pause(ids, paused) {
        const allowed = new Set(listBatchTaskViews().filter((task) => ids.has(task.id) &&
            task.status !== 'completed' && task.status !== 'discarded').map((task) => task.id));
        if (!allowed.size) return 0;
        const selected = await setBatchListJobsPaused(allowed, paused, { newIntent: paused });
        return selected.filter((job) => isBatchListJobPending(job) && (!!job.paused) === paused).length;
    },
    repair: repairStuckBatchRatings
});
