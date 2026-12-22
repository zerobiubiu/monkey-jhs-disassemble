import type { BatchListChoice, BatchListItem, BatchListJob, BatchListProgress, BatchRatingChoice } from '@types-app/batch-lists';
import { enqueueAssociationTask, listAssociationKey } from '@plugins/video-lists-tag/video-lists-tag.contract';
import { publishListIntent } from '@plugins/video-lists-tag/video-lists-tag.contract';
import { isBatchListChoice, isBatchListJobPending, isBatchRatingChoice, readBatchListJobs, readBatchListPendingJobs,
    reconcileLegacyBatchListJournal, setBatchListJobsPaused, settleBatchListJobs, updateBatchListItemState,
    withBatchListJournalLock, writeBatchListJobs } from '@plugins/list-page/batch-lists/journal';
import { captureBatchRating } from '@plugins/list-page/batch-lists/ratings';
import { emptyBatchListProgress, executeBatchListJobs, pauseBatchListJobs, progressForBatchListJobs } from '@plugins/list-page/batch-lists/executor';
import { batchListExecutionLockName, requireBatchListLocks, withBatchListExecutionLock } from '@plugins/list-page/batch-lists/execution-state';
import { readIfUnowned, withBatchListOwner } from '@plugins/list-page/batch-lists/window-claim';

export { emptyBatchListProgress } from '@plugins/list-page/batch-lists/executor';
export { isBatchListExecutionRunning } from '@plugins/list-page/batch-lists/execution-state';

/** 点击开始后先完整预写所有视频与所选清单，再排队取得执行权。 */
export async function startBatchListJob(
    items: BatchListItem[], lists: BatchListChoice[], desiredChecked: boolean,
    notify: (progress: BatchListProgress) => void, signal?: AbortSignal, rating?: BatchRatingChoice,
    onPersisted?: (jobId: string) => void
): Promise<BatchListProgress> {
    const now = Date.now();
    const id = crypto.randomUUID();
    requireBatchListLocks();
    if (!Array.isArray(lists) || !lists.length || !lists.every(isBatchListChoice)) throw new Error('请选择有效的视频清单');
    if (rating !== undefined && !isBatchRatingChoice(rating)) throw new Error('请选择有效的批量评价及星级');
    const uniqueLists = [...new Map(lists.map((list) => [list.id, { ...list,
        ...(list.group ? { group: { ...list.group, excludeNames: [...list.group.excludeNames] } } : {}),
        ...(list.members ? { members: list.members.map((member) => ({ ...member })) } : {})
    }])).values()];
    const unique = new Map<string, BatchListItem>();
    for (const item of items) {
        if (!item.carNum.trim() || !/^[\w-]+$/.test(item.videoId) ||
            !item.url.includes('/v/' + item.videoId)) throw new Error('视频信息不完整，未开始任何清单修改');
        unique.set(item.videoId, { ...item });
    }
    if (!unique.size) throw new Error('请先选择视频');
    const job: BatchListJob = {
        version: 2, id, origin: window.location.origin, lists: uniqueLists,
        rating: rating ? { ...rating } : undefined, desiredChecked, createdAt: now, updatedAt: now,
        attempts: 0, retryAt: now, ratingsComplete: false,
        items: [...unique.values()].map((item) => ({ ...item, state: 'pending', error: '', ratingsComplete: false,
            operations: uniqueLists.map((list) => ({ listId: list.id, state: 'pending', error: '' })) }))
    };
    const progress = { ...emptyBatchListProgress(), current: '正在保存完整操作记录', total: job.items.length, pending: job.items.length,
        jobIds: [id] };
    notify({ ...progress });
    if (rating) await Promise.all(job.items.map(async (item) => {
        item.rating = await captureBatchRating(item, `${id}:${item.videoId}`, now);
    }));
    // 先占位再公开待办，覆盖预写后尚未排入执行锁的间隙。排队中关页则允许接管。
    return withBatchListOwner(async () => {
        await withBatchListJournalLock(async () => {
            const jobs = readBatchListJobs();
            if (job.rating) {
                const newest = [...jobs, job].reduce((latest, entry) => entry.items.reduce((value, item) =>
                    Math.max(value, item.rating?.requestedAt ?? 0), latest), 0) + 1;
                if (!Number.isSafeInteger(newest)) throw new Error('无法安全登记组合评价顺序，尚未开始执行');
                for (const item of job.items) item.rating!.requestedAt = newest;
            }
            const listIds = new Set(job.lists.map((list) => list.id));
            for (const old of jobs) {
                if (old.createdAt > now) continue;
                for (const item of old.items) {
                    if (!unique.has(item.videoId)) continue;
                    for (const operation of item.operations) {
                        if (operation.state === 'pending' && listIds.has(operation.listId)) {
                            operation.state = 'superseded'; operation.error = '';
                        }
                    }
                    updateBatchListItemState(item);
                }
            }
            const pending = jobs.filter(isBatchListJobPending);
            const finished = jobs.filter((entry) => !isBatchListJobPending(entry)).slice(-19);
            writeBatchListJobs([...finished, ...pending, job]);
        });
        onPersisted?.(id);
        progress.current = '已登记，等待执行';
        notify({ ...progress });
        return runRegisteredJob(id, progress, notify, signal);
    });
}

function runRegisteredJob(id: string, progress: BatchListProgress, notify: (progress: BatchListProgress) => void,
    signal?: AbortSignal): Promise<BatchListProgress> {
    return withStopPersistence(new Set([id]), signal, async () => {
        try {
            return await withBatchListExecutionLock(async (): Promise<BatchListProgress> => {
                await reconcileLegacyBatchListJournal();
                const registered = readBatchListJobs().find((entry) => entry.id === id);
                if (!registered) throw new Error('未找到已预写的批量清单任务，已停止网站请求');
                if (registered.discarded) {
                    return { ...emptyBatchListProgress(), phase: 'done', jobIds: [registered.id], current: '任务已放弃' };
                }
                if (signal?.aborted || registered.paused) return pauseBatchListJobs([registered], progress, notify);
                if (!isBatchListJobPending(registered)) {
                    const superseded = registered.items.filter((item) => item.state === 'superseded').length;
                    return { ...emptyBatchListProgress(), total: registered.items.length, done: registered.items.length,
                        succeeded: registered.items.length - superseded, superseded, phase: 'done', jobIds: [registered.id] };
                }
                try { await publishJobIntents(registered, true); }
                catch (error: unknown) { await settleAfterFailure([registered]); throw error; }
                return executeBatchListJobs([registered], notify, signal);
            }, signal);
        } catch (error: unknown) {
            if (!signal?.aborted || error !== signal.reason) throw error;
            const registered = readBatchListJobs().find((entry) => entry.id === id);
            if (!registered) throw error;
            return pauseBatchListJobs([registered], progress, notify);
        }
    });
}

/** 手动继续沿用同一执行锁；等锁后重新读取状态，较早的继续不能清除较新的停止。 */
export async function recoverBatchListJobs(
    notify: (progress: BatchListProgress) => void, force = false, signal?: AbortSignal,
    onlyJobIds?: ReadonlySet<string>
): Promise<BatchListProgress> {
    const requested = readBatchListPendingJobs((meta) => (!onlyJobIds || onlyJobIds.has(meta.id)) &&
        (force || (!meta.paused && meta.retryAt <= Date.now())));
    if (!requested.length) return executeBatchListJobs([], notify, signal);
    const expectedRevisions = new Map(requested.map((job) => [job.id, job.pauseRevision ?? 0]));
    try {
        return await withBatchListExecutionLock(async (): Promise<BatchListProgress> => {
            await reconcileLegacyBatchListJournal();
            const fresh = readBatchListPendingJobs((meta) => expectedRevisions.has(meta.id));
            if (!fresh.length) return executeBatchListJobs([], notify, signal);
            const due = force
                ? await setBatchListJobsPaused(new Set(fresh.map((job) => job.id)), false, { signal, expectedRevisions })
                : fresh.filter((job) => job.retryAt <= Date.now());
            const ready = due.filter((job) => !job.paused && isBatchListJobPending(job));
            if (!ready.length) {
                const paused = due.filter((job) => job.paused && isBatchListJobPending(job));
                if (!paused.length) return executeBatchListJobs([], notify, signal);
                return pauseBatchListJobs(paused, progressForBatchListJobs(paused), notify);
            }
            // 只有取得执行权的页面才能暂停任务。取消排队不能向正在执行的另一页发停止指令。
            return withStopPersistence(new Set(ready.map((job) => job.id)), signal, async () => {
                if (signal?.aborted) return pauseBatchListJobs(ready, progressForBatchListJobs(ready), notify);
                try { for (const job of ready) await publishJobIntents(job); }
                catch (error: unknown) { await settleAfterFailure(ready); throw error; }
                return executeBatchListJobs(ready, notify, signal);
            });
        }, signal);
    } catch (error: unknown) {
        if (!signal?.aborted || error !== signal.reason) throw error;
        return { ...progressForBatchListJobs(requested), phase: 'done', stopped: true, current: '已取消等待，未停止其他页面的任务' };
    }
}

type RecoveryWork = (notify: (progress: BatchListProgress) => void, signal?: AbortSignal) => Promise<BatchListProgress>;

/** 原子尝试取得执行权后才检查到期记录及打开窗口，不查询后排队唤醒活页面任务。 */
export async function runAutomaticBatchListRecovery(open: (work: RecoveryWork) => Promise<void>): Promise<boolean> {
    let opened: Promise<void> | undefined;
    const started = await requireBatchListLocks().request(batchListExecutionLockName(), { mode: 'exclusive', ifAvailable: true }, async (lock) => {
        if (!lock) return false;
        await reconcileLegacyBatchListJournal();
        const due = await readIfUnowned(() => readBatchListPendingJobs((meta) => !meta.paused && meta.retryAt <= Date.now()));
        if (!due.length) return false;
        let finish!: () => void;
        const settled = new Promise<void>((resolve) => { finish = resolve; });
        let execution: Promise<BatchListProgress> | undefined;
        opened = Promise.resolve().then(() => open((notify, signal) => {
            if (execution) return execution;
            execution = withStopPersistence(new Set(due.map((job) => job.id)), signal, async () => {
                // 发布意图可能失败；先把 due jobIds 交给窗口，重试才能限定范围。
                notify(progressForBatchListJobs(due));
                try { for (const job of due) await publishJobIntents(job); }
                catch (error: unknown) { await settleAfterFailure(due); throw error; }
                return executeBatchListJobs(due, notify, signal);
            }).finally(finish);
            return execution;
        }));
        // 执行结束即释放锁；结果窗关闭在锁外等待，窗口中的手动继续不会等待自身锁。
        void opened.then(() => { if (!execution) finish(); }, () => { if (!execution) finish(); });
        await settled;
        return true;
    });
    if (opened) await opened;
    return started;
}

/** 停止意图即时单独落盘；网络结算和暂停持久化互不等待。 */
async function withStopPersistence<T>(ids: Set<string>, signal: AbortSignal | undefined, work: () => Promise<T>): Promise<T> {
    let pauseWrite: Promise<BatchListJob[]> | undefined;
    const persistStop = (): void => {
        pauseWrite ??= setBatchListJobsPaused(ids, true, { newIntent: true });
        void pauseWrite.catch(() => undefined);
    };
    signal?.addEventListener('abort', persistStop, { once: true });
    if (signal?.aborted) persistStop();
    try { return await work(); }
    finally {
        signal?.removeEventListener('abort', persistStop);
        if (pauseWrite) await pauseWrite;
    }
}

/** 执行通路异常时先写回退避，避免任务保持旧 retryAt 被 30 秒自动恢复反复拉起。 */
async function settleAfterFailure(jobs: readonly BatchListJob[]): Promise<void> {
    try { await settleBatchListJobs(jobs); }
    catch (error: unknown) { clog.error('[批量清单] 执行异常后写入退避失败，保留原始错误', error); }
}

/** 只发布待执行关联，未重叠的其他清单和独立评价不随某个清单被替代。 */
async function publishJobIntents(job: BatchListJob, explicit = false): Promise<void> {
    for (const item of job.items) for (const operation of item.operations) {
        if (operation.state !== 'pending') continue;
        const list = job.lists.find((choice) => choice.id === operation.listId);
        if (!list) throw new Error('缺少已预写的目标清单');
        const ids = new Set([list.id, ...(list.members?.map((member) => member.id) ?? []), ...(operation.route?.listIds ?? [])]);
        for (const id of ids) await enqueueAssociationTask(listAssociationKey(item.videoId, id), async () => {
            const supersedeOnly = !!list.group && job.desiredChecked && id !== list.id && !operation.route?.listIds.includes(id);
            publishListIntent(item.videoId, id, job.id, job.createdAt, job.desiredChecked, { explicit, supersedeOnly });
        });
    }
}
