/** 设置页批量任务视图：状态投影、失败原因、暂停/恢复与限定放弃。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drainBatchRatings } from '@plugins/list-page/lp-batch-sync';
import { applyBatchListItem } from '@plugins/list-page/batch-lists/site';
import { readBatchListJobs } from '@plugins/list-page/batch-lists/journal';
import { captureBatchRating, finishBatchRatings, prepareBatchRatings } from '@plugins/list-page/batch-lists/ratings';
import { getBatchTaskControl } from '@platform/sync/batch-task-control';
import { listOpSyncRecords, setOpSyncStorageForTest, type OpSyncRecord } from '@platform/sync/op-sync-records';
import '@plugins/list-page/batch-lists/task-control';
import type * as RatingsModule from '@plugins/list-page/batch-lists/ratings';
import { installBatchListEnvironment, journalItem, list, origin, pendingJob, type BatchListTestEnvironment } from './batch-lists-test-env';

vi.mock('@plugins/list-page/lp-batch-sync', () => ({ drainBatchRatings: vi.fn() }));
vi.mock('@plugins/list-page/batch-lists/site', () => ({ applyBatchListItem: vi.fn() }));
vi.mock('@plugins/list-page/batch-lists/ratings', async (importOriginal) => ({
    ...await importOriginal<typeof RatingsModule>(),
    captureBatchRating: vi.fn(), prepareBatchRatings: vi.fn(), finishBatchRatings: vi.fn()
}));

let env: BatchListTestEnvironment;
let disk: OpSyncRecord[];
beforeEach(() => {
    env = installBatchListEnvironment();
    disk = [];
    setOpSyncStorageForTest({ read: () => structuredClone(disk), write: (rows) => { disk = structuredClone(rows); } });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); setOpSyncStorageForTest(null); });

const ratingIntent = (revision: string) => ({
    revision, requestedAt: 123, baseline: '[]', before: { status: '', score: 0 }, phase: 'registered' as const
});

const failedRating = (overrides: Partial<OpSyncRecord> = {}): OpSyncRecord => ({
    carNum: 'TEST-001', url: `${origin}/v/v1`, kind: 'favorite', score: 0, state: 'failed', attempts: 2,
    error: '网站回读尚未确认目标评价', origin: 'list', enqueuedAt: 100, updatedAt: 200,
    revision: 'r1', requestedAt: 123, retained: true, ...overrides
});

describe('批量任务设置页控制面', () => {
    it('投影失败、暂停、等待恢复和已完成状态，并携带失败原因', async () => {
        env.seed(
            pendingJob({ id: 'failed', items: [journalItem(1, { error: '网站拒绝该清单操作',
                operations: [{ listId: list.id, state: 'pending', error: '网站拒绝该清单操作' }] })] }),
            pendingJob({ id: 'paused', paused: true, items: [journalItem(2)] }),
            pendingJob({ id: 'waiting', items: [journalItem(3)] })
        );
        const control = getBatchTaskControl();
        const tasks = control.list();
        expect(tasks.map((task) => [task.id, task.status, task.canDiscard])).toEqual([
            ['failed', 'failed', true],
            ['paused', 'paused', false],
            ['waiting', 'pending', false]
        ]);
        expect(tasks.find((task) => task.id === 'failed')).toMatchObject({
            failures: [{ jobId: 'failed', videoId: 'v1', carNum: 'TEST-001', error: '网站拒绝该清单操作' }],
            pending: 1, failed: 1, canPause: true
        });
        expect(tasks.find((task) => task.id === 'paused')).toMatchObject({ canResume: true, canPause: false });

        expect(await control.discard(new Set(['failed']))).toBe(1);
        expect(control.list().find((task) => task.id === 'failed')).toMatchObject({ status: 'discarded', pending: 0, failed: 1 });
        expect(readBatchListJobs('pending').map((job) => job.id)).toEqual(['paused', 'waiting']);

        expect(await control.pause(new Set(['paused']), false)).toBe(1);
        expect(control.list().find((task) => task.id === 'paused')?.status).toBe('pending');
    });

    it('只允许放弃带失败原因的任务，不误伤等待恢复的任务', async () => {
        env.seed(
            pendingJob({ id: 'waiting', items: [journalItem(2)] }),
            pendingJob({ id: 'failed', items: [journalItem(1, { error: '拒绝',
                operations: [{ listId: list.id, state: 'pending', error: '拒绝' }] })] })
        );
        const control = getBatchTaskControl();
        expect(await control.discard(new Set(['waiting']))).toBe(0);
        expect(readBatchListJobs('pending').map((job) => job.id).sort()).toEqual(['failed', 'waiting']);
        expect(await control.discard(new Set(['failed', 'waiting']))).toBe(1);
        expect(readBatchListJobs('pending').map((job) => job.id)).toEqual(['waiting']);
    });

    it('一键修复评价未确认：取消失败评价记录、保留本地状态并完成任务', async () => {
        env.seed(pendingJob({ id: 'stuck', rating: { kind: 'favorite', score: 0 }, ratingsComplete: false,
            items: [journalItem(1, { state: 'success', ratingsComplete: false, rating: ratingIntent('r1'), error: '评价尚未确认',
                operations: [{ listId: list.id, state: 'success', error: '' }] })] }));
        disk = [failedRating()];
        expect(await getBatchTaskControl().repair()).toEqual({ tasks: 1, items: 1, completed: 1, pending: 0 });
        expect(listOpSyncRecords()[0]).toMatchObject({ state: 'cancelled' });
        expect(listOpSyncRecords()[0].retained).toBeUndefined();
        expect(readBatchListJobs('pending')).toEqual([]);
        expect(readBatchListJobs()[0]).toMatchObject({ ratingsComplete: true, paused: false,
            items: [{ ratingsComplete: true, error: '', rating: { phase: 'superseded' } }] });
        expect(getBatchTaskControl().list()[0]).toMatchObject({ status: 'completed', pending: 0, failed: 0 });
    });

    it('修复暂停任务的全部待评价项并解除暂停，不影响无关任务', async () => {
        env.seed(
            pendingJob({ id: 'stuck', paused: true, rating: { kind: 'favorite', score: 0 }, ratingsComplete: false,
                items: [
                    journalItem(1, { ratingsComplete: false, rating: ratingIntent('r1'), error: '评价尚未确认' }),
                    journalItem(2, { ratingsComplete: false, rating: ratingIntent('r2'), error: '评价尚未确认' })
                ] }),
            pendingJob({ id: 'normal', items: [journalItem(3)] })
        );
        disk = [
            failedRating({ carNum: 'TEST-001', url: `${origin}/v/v1`, revision: 'r1' }),
            failedRating({ carNum: 'TEST-002', url: `${origin}/v/v2`, revision: 'r2' })
        ];
        expect(await getBatchTaskControl().repair()).toEqual({ tasks: 1, items: 2, completed: 0, pending: 1 });
        const job = readBatchListJobs().find((entry) => entry.id === 'stuck')!;
        expect(job).toMatchObject({ paused: false, attempts: 0, ratingsComplete: true });
        expect(job.retryAt).toBeLessThanOrEqual(Date.now());
        expect(job.items.every((item) => item.ratingsComplete && item.rating?.phase === 'superseded')).toBe(true);
        expect(listOpSyncRecords()).toHaveLength(2);
        expect(listOpSyncRecords().every((record) => record.state === 'cancelled' && !record.retained)).toBe(true);
        expect(readBatchListJobs('pending').map((entry) => entry.id).sort()).toEqual(['normal', 'stuck']);
    });

    it('没有评价失败记录时不改动仅有清单失败的任务', async () => {
        env.seed(pendingJob({ id: 'list-fail', items: [journalItem(1, { error: '网站拒绝该清单操作',
            operations: [{ listId: list.id, state: 'pending', error: '网站拒绝该清单操作' }] })] }));
        expect(await getBatchTaskControl().repair()).toEqual({ tasks: 0, items: 0, completed: 0, pending: 0 });
        expect(readBatchListJobs('pending')).toHaveLength(1);
        expect(readBatchListJobs()[0].items[0]).toMatchObject({ ratingsComplete: true, error: '网站拒绝该清单操作' });
    });

    it('评价失败原因被清单错误覆盖时仍按失败记录修复并保留清单错误', async () => {
        env.seed(pendingJob({ id: 'mixed', rating: { kind: 'favorite', score: 0 }, ratingsComplete: false,
            items: [journalItem(1, { ratingsComplete: false, rating: ratingIntent('r1'), error: '网站拒绝该清单操作',
                operations: [{ listId: list.id, state: 'pending', error: '网站拒绝该清单操作' }] })] }));
        disk = [failedRating()];
        expect(await getBatchTaskControl().repair()).toEqual({ tasks: 1, items: 1, completed: 0, pending: 1 });
        expect(listOpSyncRecords()[0].state).toBe('cancelled');
        expect(readBatchListJobs()[0].items[0]).toMatchObject({ ratingsComplete: true, error: '网站拒绝该清单操作',
            rating: { phase: 'superseded' }, operations: [{ state: 'pending', error: '网站拒绝该清单操作' }] });
    });
});
