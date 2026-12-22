/** 执行权、完成回执和停止/继续的跨页行为。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BatchListProgress } from '@types-app/batch-lists';
import { drainBatchRatings } from '@plugins/list-page/lp-batch-sync';
import { applyBatchListItem } from '@plugins/list-page/batch-lists/site';
import { discardBatchListJobs, readBatchListJobs, setBatchListJobsPaused, writeBatchListJobs } from '@plugins/list-page/batch-lists/journal';
import { isBatchListExecutionRunning, recoverBatchListJobs, runAutomaticBatchListRecovery, startBatchListJob } from '@plugins/list-page/batch-lists/service';
import { withBatchListOwner } from '@plugins/list-page/batch-lists/window-claim';
import { executionLock, finishTimers, installBatchListEnvironment, item, journalItem, journalKey, list, origin, pendingJob,
    secondList, type BatchListTestEnvironment } from './batch-lists-test-env';

vi.mock('@plugins/list-page/lp-batch-sync', () => ({ drainBatchRatings: vi.fn() }));
vi.mock('@plugins/list-page/batch-lists/site', () => ({ applyBatchListItem: vi.fn() }));
vi.mock('@plugins/list-page/batch-lists/ratings', () => ({ captureBatchRating: vi.fn(), prepareBatchRatings: vi.fn(), finishBatchRatings: vi.fn() }));
let env: BatchListTestEnvironment;
beforeEach(() => { env = installBatchListEnvironment(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('原子自动恢复与执行状态', () => {
    it('活页面执行时新页面不打开恢复窗、不排队重放，不按运行时长接管', async () => {
        let settle!: () => void;
        vi.mocked(applyBatchListItem).mockImplementationOnce(() => new Promise<void>((resolve) => { settle = resolve; }));
        const notify = vi.fn();
        const running = startBatchListJob([item(1)], [list], true, notify);
        await vi.advanceTimersByTimeAsync(0);
        expect(await isBatchListExecutionRunning()).toBe(true);
        expect(notify).toHaveBeenLastCalledWith(expect.objectContaining({ total: 1, pending: 1, phase: 'lists' }));
        expect(env.gmSet.mock.calls.some(([key]) => key.startsWith('jhs:batch-list-running:'))).toBe(false);
        vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000);
        const open = vi.fn();
        expect(await runAutomaticBatchListRecovery(open)).toBe(false);
        expect(open).not.toHaveBeenCalled();
        settle();
        await running;
        expect(applyBatchListItem).toHaveBeenCalledTimes(1);
        expect(await isBatchListExecutionRunning()).toBe(false);
    });

    it('即使query曾显示空闲，真正尝试时有持锁者也不会打开恢复窗', async () => {
        env.seed(pendingJob());
        expect(await isBatchListExecutionRunning()).toBe(false);
        let release!: () => void;
        const held = navigator.locks.request(executionLock, { mode: 'exclusive' }, async () => {
            await new Promise<void>((resolve) => { release = resolve; });
        });
        await vi.advanceTimersByTimeAsync(0);
        const open = vi.fn();
        expect(await runAutomaticBatchListRecovery(open)).toBe(false);
        expect(open).not.toHaveBeenCalled();
        release(); await held;
        expect(applyBatchListItem).not.toHaveBeenCalled();
    });

    it('旧GM运行标记不会阻止真正中断恢复，持锁读取最新due且UI只打开一次', async () => {
        env.seed(pendingJob());
        env.persisted.set('jhs:batch-list-running:' + origin, JSON.stringify({ token: 'dead-tab', jobIds: ['persisted-job'], progress: {} }));
        let settle!: () => void;
        vi.mocked(applyBatchListItem).mockImplementationOnce(() => new Promise<void>((resolve) => { settle = resolve; }));
        const open = vi.fn(async (work) => {
            expect(await isBatchListExecutionRunning()).toBe(true);
            await work(vi.fn());
        });
        const first = runAutomaticBatchListRecovery(open);
        await vi.advanceTimersByTimeAsync(0);
        expect(await runAutomaticBatchListRecovery(open)).toBe(false);
        expect(open).toHaveBeenCalledTimes(1);
        settle();
        expect(await first).toBe(true);
        expect(applyBatchListItem).toHaveBeenCalledTimes(1);
    });

    it('任务结算即释放锁，仍打开的结果窗内手动继续不等待自身锁', async () => {
        env.seed(pendingJob());
        vi.mocked(applyBatchListItem).mockRejectedValueOnce(new Error('首轮失败'));
        let close!: () => void;
        let workFinished = false;
        const automatic = runAutomaticBatchListRecovery(async (work) => {
            await work(vi.fn()); workFinished = true;
            await new Promise<void>((resolve) => { close = resolve; });
        });
        await vi.advanceTimersByTimeAsync(0);
        expect(workFinished).toBe(true);
        expect(await isBatchListExecutionRunning()).toBe(false);
        expect(await recoverBatchListJobs(vi.fn(), true)).toMatchObject({ succeeded: 1, pending: 0 });
        close(); expect(await automatic).toBe(true);
    });

    it('预写后尚未排队，即使超过旧心跳和退避期限也不把任务交给新页', async () => {
        const automatic: Promise<boolean>[] = [];
        const open = vi.fn();
        await startBatchListJob([item(1)], [list], true, vi.fn(), undefined, undefined, () => {
            vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000);
            automatic.push(runAutomaticBatchListRecovery(open));
        });
        expect(await Promise.all(automatic)).toEqual([false]);
        expect(open).not.toHaveBeenCalled();
        expect(applyBatchListItem).toHaveBeenCalledTimes(1);
    });

    it('预写后原页意外退出，两个新页面只有一个能接手，成功后不再弹窗', async () => {
        await expect(startBatchListJob([item(1)], [list], true, vi.fn(), undefined, undefined, () => {
            throw new Error('原页已退出');
        })).rejects.toThrow('原页已退出');
        expect(applyBatchListItem).not.toHaveBeenCalled();
        const open = vi.fn(async (work) => { await work(vi.fn()); });
        expect(await Promise.all([runAutomaticBatchListRecovery(open), runAutomaticBatchListRecovery(open)])).toEqual([true, false]);
        vi.setSystemTime(Date.now() + 600000);
        expect(await runAutomaticBatchListRecovery(open)).toBe(false);
        expect(open).toHaveBeenCalledOnce();
        expect(applyBatchListItem).toHaveBeenCalledOnce();
    });

    it.each(['旧单键回退', '整页 GM 仍为执行前快照'])('成功后不重复恢复：%s', async (scenario) => {
        let before!: Map<string, unknown>;
        const result = await startBatchListJob([item(1)], [list], true, vi.fn(), undefined, { kind: 'favorite', score: 0 },
            () => { before = new Map(env.persisted); });
        expect(result).toMatchObject({ pending: 0, succeeded: 1 });
        if (scenario === '旧单键回退') {
            env.persisted.set(journalKey + ':v3:index', 'null');
            Reflect.deleteProperty(window, 'localStorage');
        } else {
            env.persisted.clear();
            before.forEach((value, key) => env.persisted.set(key, value));
        }
        vi.setSystemTime(Date.now() + 600000);
        const open = vi.fn();
        expect(await runAutomaticBatchListRecovery(open)).toBe(false);
        expect(open).not.toHaveBeenCalled();
        expect(readBatchListJobs('pending')).toEqual([]);
        expect(await recoverBatchListJobs(vi.fn(), true)).toMatchObject({ total: 0 });
        expect(drainBatchRatings).toHaveBeenCalledOnce();
        expect(applyBatchListItem).toHaveBeenCalledOnce();
    });

    it('结算标记丢写时仍报告完成并保留同源回执，不从预写快照重放', async () => {
        const key = journalKey + ':v3:pending';
        const write = env.gmSet.getMockImplementation()!;
        env.gmSet.mockImplementation((name, value) => {
            if (name === key && Object.values(JSON.parse(String(value))).includes(false)) return;
            write(name, value);
        });
        const notify = vi.fn();
        const result = await startBatchListJob([item(1)], [list], true, notify, undefined, { kind: 'favorite', score: 0 });
        expect(result).toMatchObject({ phase: 'done', succeeded: 1, pending: 0, failed: 0, current: expect.stringContaining('待办标记未保存') });
        expect(notify).toHaveBeenLastCalledWith(result);
        expect(readBatchListJobs()[0].items[0]).toMatchObject({ ratingsComplete: true, state: 'success' });
        expect(JSON.parse(String(env.persisted.get(key)))[result.jobIds![0]]).toBe(true);
        env.persisted.set(journalKey + ':v3:index', 'null');
        vi.setSystemTime(Date.now() + 600000);
        const open = vi.fn();
        expect(await runAutomaticBatchListRecovery(open)).toBe(false);
        expect(open).not.toHaveBeenCalled();
        expect(readBatchListJobs('pending')).toEqual([]);
        expect(applyBatchListItem).toHaveBeenCalledOnce();
        expect(drainBatchRatings).toHaveBeenCalledOnce();
    });

    it('运行中放弃任务会通过暂停标记停止后续操作', async () => {
        env.getSetting.mockResolvedValue(1);
        const inFlight = Promise.withResolvers<void>();
        vi.mocked(applyBatchListItem).mockImplementationOnce(() => inFlight.promise);
        const running = startBatchListJob([item(1), item(2)], [list], true, vi.fn());
        await vi.advanceTimersByTimeAsync(0);
        const jobId = readBatchListJobs()[0].id;
        expect(await discardBatchListJobs(new Set([jobId]))).toHaveLength(1);
        inFlight.resolve();
        const result = await finishTimers(running);
        expect(applyBatchListItem).toHaveBeenCalledTimes(1);
        expect(result.stopped).toBe(true);
        expect(readBatchListJobs()[0]).toMatchObject({ id: jobId, discarded: true, paused: true });
    });

    it('旧版 v3 分片缺少待办映射和放弃字段时升级后仍可自动恢复', async () => {
        env.seed(pendingJob({ id: 'old-v3' }));
        writeBatchListJobs(readBatchListJobs());
        env.persisted.delete(journalKey + ':v3:pending');
        vi.setSystemTime(Date.now() + 60000);
        const open = vi.fn(async (work) => { await work(vi.fn()); });
        expect(await runAutomaticBatchListRecovery(open)).toBe(true);
        expect(applyBatchListItem).toHaveBeenCalledOnce();
        expect(readBatchListJobs('pending')).toEqual([]);
    });

    it('放弃持续失败的任务后，其他待办仍会自动恢复', async () => {
        env.seed(
            pendingJob({ id: 'bad' }),
            pendingJob({ id: 'good', retryAt: Date.now() + 30000, items: [journalItem(2)] })
        );
        vi.mocked(applyBatchListItem).mockRejectedValueOnce(new Error('永久失败'));
        const open = vi.fn(async (work) => { await work(vi.fn()); });
        expect(await runAutomaticBatchListRecovery(open)).toBe(true);
        expect(readBatchListJobs('pending').map((job) => job.id)).toEqual(['bad', 'good']);
        expect(await discardBatchListJobs(new Set(['bad']))).toHaveLength(1);
        expect(readBatchListJobs('pending').map((job) => job.id)).toEqual(['good']);
        vi.setSystemTime(Date.now() + 60000);
        expect(await runAutomaticBatchListRecovery(open)).toBe(true);
        expect(vi.mocked(applyBatchListItem).mock.calls.map(([video]) => video.videoId)).toEqual(['v1', 'v2']);
        expect(readBatchListJobs('pending')).toEqual([]);
    });

    it('长任务从结算后退避，到期仅恢复失败批次，成功批次不重放', async () => {
        env.seed(pendingJob({ id: 'a' }), pendingJob({ id: 'b', items: [journalItem(2)] }));
        vi.mocked(applyBatchListItem).mockImplementationOnce(async () => {
            vi.setSystemTime(Date.now() + 600000);
            throw new Error('清单未确认');
        });
        const open = vi.fn(async (work) => { await work(vi.fn()); });
        expect(await runAutomaticBatchListRecovery(open)).toBe(true);
        expect(readBatchListJobs('pending').map((job) => job.id)).toEqual(['a']);
        expect(await runAutomaticBatchListRecovery(open)).toBe(false);
        vi.setSystemTime(Date.now() + 60000);
        expect(await runAutomaticBatchListRecovery(open)).toBe(true);
        expect(vi.mocked(applyBatchListItem).mock.calls.map(([video]) => video.videoId)).toEqual(['v1', 'v2', 'v1']);
        expect(readBatchListJobs('pending')).toEqual([]);
    });

    it('自动恢复在发布意图前先播报 due jobIds，发布失败仍可限定重试', async () => {
        env.seed(pendingJob({ id: 'due-a', items: [journalItem(1)] }));
        const original = env.gmSet.getMockImplementation()!;
        env.gmSet.mockImplementation((key, value) => {
            if (key.startsWith('jhs:list-intent:')) throw new Error('意图写入失败');
            original(key, value);
        });
        const notified: BatchListProgress[] = [];
        const open = vi.fn(async (work) => { await work((progress) => notified.push(progress)); });
        await expect(runAutomaticBatchListRecovery(open)).rejects.toThrow('意图写入失败');
        expect(notified[0]).toMatchObject({ jobIds: ['due-a'], total: 1, pending: 1 });
        expect(readBatchListJobs('pending')[0].retryAt).toBeGreaterThan(Date.now());
        expect(await runAutomaticBatchListRecovery(open)).toBe(false);
    });

    it('执行器异常退出时写回退避，不被自动恢复每 30 秒反复拉起', async () => {
        env.getSetting.mockResolvedValue(1);
        vi.mocked(applyBatchListItem).mockImplementationOnce(async () => {
            const original = env.gmSet.getMockImplementation()!;
            env.gmSet.mockImplementation((key, value) => {
                if (key.includes(':item:')) throw new Error('分片写入失败');
                original(key, value);
            });
        });
        await expect(startBatchListJob([item(1)], [list], true, vi.fn())).rejects.toThrow('分片写入失败');
        expect(readBatchListJobs('pending')[0].retryAt).toBeGreaterThan(Date.now());
        const open = vi.fn();
        expect(await runAutomaticBatchListRecovery(open)).toBe(false);
        expect(open).not.toHaveBeenCalled();
    });

    it('v3 索引存在时仍接纳旧版页面新写入的单键待办', async () => {
        writeBatchListJobs([]);
        env.seed(pendingJob({ id: 'legacy-new' }));
        const open = vi.fn(async (work) => { await work(vi.fn()); });
        expect(await runAutomaticBatchListRecovery(open)).toBe(true);
        expect(applyBatchListItem).toHaveBeenCalledOnce();
        expect(readBatchListJobs('pending')).toEqual([]);
        expect(String(env.persisted.get(journalKey + ':v3:index'))).toContain('legacyDigest');
    });

    it('两个手动窗口独立占位，后台冻结一天也要等最后一个窗口退出才能接管', async () => {
        env.seed(pendingJob());
        const a = Promise.withResolvers<void>();
        const b = Promise.withResolvers<void>();
        const first = withBatchListOwner(() => a.promise);
        const second = withBatchListOwner(() => b.promise);
        await vi.advanceTimersByTimeAsync(0);
        vi.setSystemTime(Date.now() + 86400000);
        const open = vi.fn(async (work) => { await work(vi.fn()); });
        expect(await runAutomaticBatchListRecovery(open)).toBe(false);
        a.resolve();
        await first;
        expect(await runAutomaticBatchListRecovery(open)).toBe(false);
        expect(open).not.toHaveBeenCalled();
        b.resolve();
        await second;
        expect(await runAutomaticBatchListRecovery(open)).toBe(true);
        expect(applyBatchListItem).toHaveBeenCalledOnce();
    });

    it('未到期及明确暂停的任务不会自动弹窗', async () => {
        env.seed(pendingJob({ retryAt: Date.now() + 30000 }), pendingJob({ id: 'paused', paused: true }));
        const open = vi.fn();
        expect(await runAutomaticBatchListRecovery(open)).toBe(false);
        expect(open).not.toHaveBeenCalled();
    });
});

describe('停止与持久继续', () => {
    it('两条已发请求结算前不能返回或释放锁，停止后下一视频及下一清单不启动', async () => {
        const controller = new AbortController();
        const settles: (() => void)[] = [];
        vi.mocked(applyBatchListItem).mockImplementation(async () => new Promise<void>((resolve) => { settles.push(resolve); }));
        let finished = false;
        const running = startBatchListJob([item(1), item(2), item(3)], [list, secondList], true, vi.fn(), controller.signal)
            .then((result) => { finished = true; return result; });
        await vi.advanceTimersByTimeAsync(0);
        expect(settles).toHaveLength(2);
        controller.abort();
        await vi.advanceTimersByTimeAsync(0);
        expect(readBatchListJobs()[0].paused).toBe(true);
        expect(finished).toBe(false);
        settles[0]();
        await vi.advanceTimersByTimeAsync(0);
        expect(finished).toBe(false);
        expect(await isBatchListExecutionRunning()).toBe(true);
        settles[1]();
        expect(await running).toMatchObject({ stopped: true, succeeded: 0, pending: 3 });
        expect(applyBatchListItem).toHaveBeenCalledTimes(2);
        expect(readBatchListJobs()[0].items.slice(0, 2).every((entry) => entry.operations[0].state === 'success' && entry.operations[1].state === 'pending')).toBe(true);
        vi.mocked(applyBatchListItem).mockResolvedValue(undefined).mockClear();
        await recoverBatchListJobs(vi.fn());
        expect(applyBatchListItem).not.toHaveBeenCalled();
        expect(await finishTimers(recoverBatchListJobs(vi.fn(), true))).toMatchObject({ succeeded: 3, pending: 0 });
        expect(applyBatchListItem).toHaveBeenCalledTimes(4);
    });

    it('单并发已发项目确认成功后才停止，成功计数保留且不会启动下一视频', async () => {
        env.getSetting.mockResolvedValue(1);
        const controller = new AbortController();
        let settle!: () => void;
        vi.mocked(applyBatchListItem).mockImplementationOnce(() => new Promise<void>((resolve) => { settle = resolve; }));
        const running = startBatchListJob([item(1), item(2)], [list], true, vi.fn(), controller.signal);
        await vi.advanceTimersByTimeAsync(0);
        controller.abort(); settle();
        expect(await running).toMatchObject({ stopped: true, done: 1, succeeded: 1, pending: 1 });
        expect(applyBatchListItem).toHaveBeenCalledTimes(1);
    });

    it('较早排队的继续不能清除同毫秒较新的停止修订', async () => {
        env.getSetting.mockResolvedValue(1);
        const controller = new AbortController();
        let settle!: () => void;
        vi.mocked(applyBatchListItem).mockImplementationOnce(() => new Promise<void>((resolve) => { settle = resolve; }));
        const first = startBatchListJob([item(1), item(2)], [list], true, vi.fn(), controller.signal);
        await vi.advanceTimersByTimeAsync(0);
        const earlierResume = recoverBatchListJobs(vi.fn(), true);
        await vi.advanceTimersByTimeAsync(0);
        controller.abort();
        await vi.advanceTimersByTimeAsync(0);
        const revision = readBatchListJobs()[0].pauseRevision;
        settle(); await first;
        expect(await earlierResume).toMatchObject({ stopped: true, pending: 1, succeeded: 0 });
        expect(readBatchListJobs()[0]).toMatchObject({ paused: true, pauseRevision: revision });
        expect(applyBatchListItem).toHaveBeenCalledTimes(1);
        expect(await recoverBatchListJobs(vi.fn(), true)).toMatchObject({ succeeded: 1, pending: 0 });
    });

    it('较新停止只暂停对应任务，不拖停同一恢复批次中的其他任务', async () => {
        env.getSetting.mockResolvedValue(1);
        env.seed(
            pendingJob({ id: 'a', items: [journalItem(1)] }),
            pendingJob({ id: 'b', items: [journalItem(2)] })
        );
        let release!: () => void;
        const held = navigator.locks.request(executionLock, { mode: 'exclusive' }, async () => {
            await new Promise<void>((resolve) => { release = resolve; });
        });
        await vi.advanceTimersByTimeAsync(0);
        const resume = recoverBatchListJobs(vi.fn(), true);
        await vi.advanceTimersByTimeAsync(0);
        await setBatchListJobsPaused(new Set(['b']), true, { newIntent: true });
        release(); await held;
        expect(await finishTimers(resume)).toMatchObject({ succeeded: 1, pending: 0 });
        expect(applyBatchListItem).toHaveBeenCalledOnce();
        expect(vi.mocked(applyBatchListItem).mock.calls[0][0].videoId).toBe('v1');
        expect(readBatchListJobs().find((job) => job.id === 'b')).toMatchObject({ paused: true });
    });

    it('取消另一页排队的继续操作，不暂停原页仍在执行的批次', async () => {
        const inFlight = Promise.withResolvers<void>();
        vi.mocked(applyBatchListItem).mockImplementationOnce(() => inFlight.promise);
        env.getSetting.mockResolvedValue(1);
        const first = startBatchListJob([item(1), item(2)], [list], true, vi.fn());
        await vi.advanceTimersByTimeAsync(0);
        const controller = new AbortController();
        const waiting = recoverBatchListJobs(vi.fn(), true, controller.signal);
        await vi.advanceTimersByTimeAsync(0);
        controller.abort();
        expect(await waiting).toMatchObject({ stopped: true });
        expect(readBatchListJobs()[0].paused).not.toBe(true);
        inFlight.resolve();
        expect(await finishTimers(first)).toMatchObject({ succeeded: 2, pending: 0 });
        expect(applyBatchListItem).toHaveBeenCalledTimes(2);
    });

    it('等待其他任务执行锁时可以即时停止，且不影响持锁任务', async () => {
        let settle!: () => void;
        vi.mocked(applyBatchListItem).mockImplementationOnce(() => new Promise<void>((resolve) => { settle = resolve; }));
        const first = startBatchListJob([item(1)], [list], true, vi.fn());
        await vi.advanceTimersByTimeAsync(0);
        const controller = new AbortController();
        const second = startBatchListJob([item(2)], [list], true, vi.fn(), controller.signal);
        await vi.advanceTimersByTimeAsync(0);
        controller.abort();
        expect(await second).toMatchObject({ stopped: true, succeeded: 0, pending: 1 });
        expect(applyBatchListItem).toHaveBeenCalledTimes(1);
        settle(); expect(await first).toMatchObject({ succeeded: 1, pending: 0 });
    });

    it('开始时已停止仍完整预写，但无评价或清单副作用', async () => {
        const controller = new AbortController(); controller.abort();
        expect(await startBatchListJob([item(1)], [list], true, vi.fn(), controller.signal)).toMatchObject({ stopped: true, pending: 1 });
        expect(readBatchListJobs()[0].paused).toBe(true);
        expect(drainBatchRatings).not.toHaveBeenCalled();
        expect(applyBatchListItem).not.toHaveBeenCalled();
    });

    it('评价中停止保留评价和清单责任，明确继续恢复', async () => {
        const controller = new AbortController();
        vi.mocked(drainBatchRatings).mockImplementationOnce(async () => {
            controller.abort(); return { total: 1, succeeded: 1, failed: 0, stopped: true };
        });
        expect(await startBatchListJob([item(1)], [list], true, vi.fn(), controller.signal)).toMatchObject({ stopped: true, pending: 1, ratingDone: 1 });
        expect(readBatchListJobs()[0]).toMatchObject({ paused: true, ratingsComplete: false });
        expect(applyBatchListItem).not.toHaveBeenCalled();
        expect(await recoverBatchListJobs(vi.fn(), true)).toMatchObject({ succeeded: 1, pending: 0 });
    });

    it('暂停短锁前的新路由必须保留，停止不回写旧执行快照', async () => {
        const ordinary = env.lockRequest.getMockImplementation()!;
        let writes = 0;
        env.lockRequest.mockImplementation((name, options, task) => ordinary(name, options, async (lock) => {
            if (name === journalKey && ++writes === 2) {
                const latest = readBatchListJobs();
                latest[0].items[0].operations[0].route = { listIds: ['L2'], createName: '清单二', createAttempted: true, uncertain: true };
                writeBatchListJobs(latest);
            }
            return task(lock);
        }));
        const controller = new AbortController(); controller.abort();
        await startBatchListJob([item(1)], [list], true, vi.fn(), controller.signal);
        expect(readBatchListJobs()[0].items[0].operations[0].route).toEqual({ listIds: ['L2'], createName: '清单二', createAttempted: true, uncertain: true });
    });

    it('一个worker日志永久失败也等待另一个已发请求结算后才释放执行锁', async () => {
        const settles = new Map<string, () => void>();
        vi.mocked(applyBatchListItem).mockImplementation(async (video) => {
            await new Promise<void>((resolve) => { settles.set(video.videoId, resolve); });
            if (video.videoId === 'v1') env.gmSet.mockImplementation((key, value) => {
                if (key.includes(':v3:item:') || key.includes(':v3:job:')) throw new Error('日志永久不可写');
                env.persisted.set(key, value);
            });
        });
        let finished = false;
        const running = startBatchListJob([item(1), item(2), item(3)], [list], true, vi.fn())
            .catch((error: unknown) => { finished = true; return error; });
        await vi.advanceTimersByTimeAsync(0);
        expect(settles.size).toBe(2);
        settles.get('v1')!();
        await vi.advanceTimersByTimeAsync(0);
        expect(finished).toBe(false);
        expect(await isBatchListExecutionRunning()).toBe(true);
        settles.get('v2')!();
        expect(await running).toEqual(new Error('日志永久不可写'));
        expect(applyBatchListItem).toHaveBeenCalledTimes(2);
        expect(await isBatchListExecutionRunning()).toBe(false);
    });

    it('暂停持久化失败必须报告，不能伪装为安全停止', async () => {
        const controller = new AbortController();
        vi.mocked(drainBatchRatings).mockImplementationOnce(async () => {
            controller.abort();
            env.gmSet.mockImplementation((key, value) => {
                if (key === journalKey) throw new Error('暂停存储失败');
                env.persisted.set(key, value);
            });
            return { total: 0, succeeded: 0, failed: 0, stopped: true };
        });
        await expect(startBatchListJob([item(1)], [list], true, vi.fn(), controller.signal)).rejects.toThrow('暂停存储失败');
        expect(applyBatchListItem).not.toHaveBeenCalled();
        expect(await isBatchListExecutionRunning()).toBe(false);
    });
});
