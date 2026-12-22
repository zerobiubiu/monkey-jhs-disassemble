/** 旧版仅在迁移专用用例中出现；新格式负责逐关联完成态和逐视频评价责任。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BatchListJob } from '@types-app/batch-lists';
import { hasPendingBatchListJobs, isBatchListJobPending, persistBatchListProgress, readBatchListJobs, readBatchListPauseState,
    readBatchListItem, readBatchListPendingJobs, reconcileLegacyBatchListJournal, discardBatchListJobs, setBatchListJobsPaused,
    settleBatchListJobs, writeBatchListJobs } from '@plugins/list-page/batch-lists/journal';

const origin = 'https://javdb.com';
const key = 'jhs:batch-list-journal:' + origin;
const list = { id: 'L1', name: '清单一', url: `${origin}/lists/L1` };
let persisted: Map<string, unknown>;

function legacyJob() {
    return { version: 1, id: 'legacy', origin, list, desiredChecked: true, createdAt: 10, updatedAt: 20,
        attempts: 2, retryAt: 300, ratingsComplete: false, paused: true, pauseRevision: 7,
        rating: { kind: 'watched', score: 4 }, items: [
            { carNum: 'TEST-001', url: `${origin}/v/v1`, videoId: 'v1', state: 'success', error: '',
                route: { listIds: ['L1'], uncertain: false },
                rating: { revision: 'r1', requestedAt: 12, baseline: 'old', before: { status: '', score: 0 }, phase: 'success' } },
            { carNum: 'TEST-002', url: `${origin}/v/v2`, videoId: 'v2', state: 'pending', error: '创建未知',
                route: { listIds: [], createName: '清单2', createAttempted: true },
                rating: { revision: 'r2', requestedAt: 12, baseline: 'old2', before: { status: '', score: 0 }, phase: 'applying' } }
        ] };
}

function currentJob(): BatchListJob {
    return { version: 2, id: 'current', origin, lists: [list], desiredChecked: true, createdAt: 10, updatedAt: 20,
        attempts: 1, retryAt: 30, ratingsComplete: true, items: [1, 2].map((id) => ({
            carNum: `TEST-00${id}`, url: `${origin}/v/v${id}`, videoId: `v${id}`, state: 'pending', error: '', ratingsComplete: true,
            operations: [{ listId: list.id, state: 'pending', error: '' }]
        })) };
}

beforeEach(() => {
    persisted = new Map();
    vi.stubGlobal('window', { location: { origin } });
    vi.stubGlobal('GM_getValue', (name: string, fallback: unknown) => persisted.get(name) ?? fallback);
    vi.stubGlobal('GM_setValue', (name: string, value: unknown) => { persisted.set(name, value); });
    let tail = Promise.resolve();
    vi.stubGlobal('navigator', { locks: { request: (_name: string, _options: unknown, task: () => Promise<void>) => {
        const next = tail.then(task); tail = next.catch(() => undefined); return next;
    } } });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('version1严格迁移', () => {
    it('保留任务身份、时间、暂停修订、确认态、路由和评价稳定身份，新写只留version2', () => {
        const old = legacyJob();
        const raw = JSON.stringify([old]); persisted.set(key, raw);
        const jobs = readBatchListJobs();
        expect(jobs[0]).toMatchObject({ version: 2, id: 'legacy', lists: [list], createdAt: 10, updatedAt: 20,
            paused: true, pauseRevision: 7, attempts: 2, retryAt: 300, ratingsComplete: false });
        expect(jobs[0]).not.toHaveProperty('list');
        expect(jobs[0].items[0]).toMatchObject({ state: 'success', ratingsComplete: false,
            rating: old.items[0].rating, operations: [{ listId: 'L1', state: 'success', route: old.items[0].route }] });
        expect(jobs[0].items[1]).toMatchObject({ state: 'pending', ratingsComplete: false,
            rating: old.items[1].rating, operations: [{ listId: 'L1', state: 'pending', route: old.items[1].route }] });
        expect(jobs[0].items[0]).not.toHaveProperty('route');
        expect(persisted.get(key)).toBe(raw);
        expect(isBatchListJobPending(jobs[0])).toBe(true);
        writeBatchListJobs(jobs);
        expect(JSON.parse(persisted.get(key) as string)[0].version).toBe(2);
    });

    it('旧任务全部评价已确认时逐视频继承完成态，已确认清单不退回pending', () => {
        const old = legacyJob();
        old.ratingsComplete = true;
        old.items[1].rating.phase = 'superseded';
        old.items[1].state = 'superseded';
        persisted.set(key, [old]);
        const [job] = readBatchListJobs();
        expect(job.items.every((entry) => entry.ratingsComplete)).toBe(true);
        expect(job.items.map((entry) => entry.operations[0].state)).toEqual(['success', 'superseded']);
        expect(isBatchListJobPending(job)).toBe(false);
    });

    it('旧版顶层评价完成但逐项阶段未完成时迁移为待完成，不拒绝旧日志', () => {
        const old = legacyJob();
        old.ratingsComplete = true;
        persisted.set(key, [old]);
        const [job] = readBatchListJobs();
        expect(job.ratingsComplete).toBe(false);
        expect(job.items.map((item) => item.ratingsComplete)).toEqual([true, false]);
        expect(isBatchListJobPending(job)).toBe(true);
    });

    it.each(['missing-rating', 'bad-route', 'foreign-origin', 'duplicate-video', 'bad-phase'])('拒绝损坏旧记录而不覆盖原始数据：%s', (kind) => {
        const old = legacyJob();
        if (kind === 'missing-rating') Reflect.deleteProperty(old.items[0], 'rating');
        if (kind === 'bad-route') old.items[1].route.createName = '';
        if (kind === 'foreign-origin') old.origin = 'https://foreign.test';
        if (kind === 'duplicate-video') old.items[1] = old.items[0];
        if (kind === 'bad-phase') old.items[0].rating.phase = 'unknown';
        const raw = JSON.stringify([old]); persisted.set(key, raw);
        expect(() => readBatchListJobs()).toThrow('恢复日志损坏');
        expect(persisted.get(key)).toBe(raw);
    });
});

describe('version2完整性与并发合并', () => {
    it.each(['duplicate-list', 'missing-operation', 'wrong-operation', 'wrong-aggregate', 'wrong-rating-aggregate'])('拒绝不完整的新日志：%s', (kind) => {
        const job = currentJob();
        if (kind === 'duplicate-list') job.lists.push(list);
        if (kind === 'missing-operation') job.items[0].operations = [];
        if (kind === 'wrong-operation') job.items[0].operations[0].listId = 'unknown';
        if (kind === 'wrong-aggregate') job.items[0].state = 'success';
        if (kind === 'wrong-rating-aggregate') job.items[0].ratingsComplete = false;
        const raw = JSON.stringify([job]); persisted.set(key, raw);
        expect(() => readBatchListJobs()).toThrow('恢复日志损坏');
        expect(persisted.get(key)).toBe(raw);
    });

    it('不同worker的旧快照只提交自己视频，不抹去另一个视频的成功', async () => {
        writeBatchListJobs([currentJob()]);
        const [first] = readBatchListJobs();
        const [second] = readBatchListJobs();
        first.items[0].operations[0].state = 'success';
        second.items[1].operations[0].state = 'success';
        await Promise.all([persistBatchListProgress(first, [first.items[0]]), persistBatchListProgress(second, [second.items[1]])]);
        expect(readBatchListJobs()[0].items.map((entry) => entry.state)).toEqual(['success', 'success']);
    });

    it('单视频写入只落当前视频分片，不重写整份旧版快照', async () => {
        writeBatchListJobs([currentJob()]);
        const mirror = persisted.get(key);
        const keys: string[] = [];
        const original = GM_setValue;
        vi.stubGlobal('GM_setValue', (name: string, value: unknown) => { keys.push(name); original(name, value); });
        const [job] = readBatchListJobs();
        job.items[0].operations[0].state = 'success';
        await persistBatchListProgress(job, [job.items[0]]);
        expect(keys).not.toContain(key);
        expect(keys.some((name) => name.includes(':item:'))).toBe(true);
        expect(keys.some((name) => name.includes(':v3:job:'))).toBe(true);
        expect(persisted.get(key)).toBe(mirror);
        expect(readBatchListItem(job.id, 'v1')!.operations[0].state).toBe('success');
    });

    it('完成回执不会被旧视频快照撤销，仍可发现新登记的任务', async () => {
        const stale = currentJob();
        writeBatchListJobs([stale]);
        const [job] = readBatchListJobs();
        for (const item of job.items) item.operations[0].state = 'success';
        await persistBatchListProgress(job, job.items);
        await settleBatchListJobs([job]);
        writeBatchListJobs([stale, { ...currentJob(), id: 'next' }]);
        expect(readBatchListJobs('pending').map((each) => each.id)).toEqual(['next']);
    });

    it('旧版分片没有待办标记时以视频回执为准，不漏掉未完成的评价', () => {
        const job = currentJob();
        for (const item of job.items) {
            item.operations[0].state = 'success';
            item.state = 'success';
        }
        job.ratingsComplete = job.items[0].ratingsComplete = false;
        writeBatchListJobs([job]);
        persisted.delete(key + ':v3:pending');
        expect(readBatchListJobs('pending')).toMatchObject([{ id: job.id, ratingsComplete: false }]);
    });

    it('放弃指定任务后不再待办，其他任务仍可恢复', async () => {
        writeBatchListJobs([currentJob(), { ...currentJob(), id: 'other' }]);
        const discarded = await discardBatchListJobs(new Set(['current']));
        expect(discarded.map((job) => job.id)).toEqual(['current']);
        expect(discarded[0].discarded).toBe(true);
        expect(readBatchListJobs('pending').map((job) => job.id)).toEqual(['other']);
        expect(readBatchListJobs().find((job) => job.id === 'current')?.discarded).toBe(true);
        const pending = JSON.parse(String(persisted.get(key + ':v3:pending'))) as Record<string, boolean>;
        expect(pending).toMatchObject({ current: false, other: true });
        persisted.set(key + ':v3:index', 'null');
        expect(readBatchListJobs('pending').map((job) => job.id)).toEqual(['other']);
    });

    it('分片被静默丢弃时停止推进，旧快照仍可回退读取', () => {
        const job = currentJob();
        const original = GM_setValue;
        let dropped = false;
        vi.stubGlobal('GM_setValue', (name: string, value: unknown) => {
            if (!dropped && name.includes(':item:')) { dropped = true; return; }
            original(name, value);
        });
        expect(() => writeBatchListJobs([job])).toThrow('回读不一致');
        expect(readBatchListJobs()[0].id).toBe(job.id);
    });

    it('索引失效写被静默丢弃时保留旧索引与旧分片，不进入半新半旧状态', () => {
        writeBatchListJobs([currentJob()]);
        const [updated] = readBatchListJobs();
        updated.items[0].operations[0].state = 'success';
        updated.items[0].state = 'success';
        const original = GM_setValue;
        let dropped = false;
        vi.stubGlobal('GM_setValue', (name: string, value: unknown) => {
            if (!dropped && name.endsWith(':v3:index') && value === 'null') { dropped = true; return; }
            original(name, value);
        });
        expect(() => writeBatchListJobs([updated])).toThrow('回读不一致');
        expect(readBatchListJobs()[0].items[0].operations[0].state).toBe('pending');
    });

    it('热路径分片被静默丢弃时抛出，不留下指向缺失分片的索引', async () => {
        writeBatchListJobs([currentJob()]);
        const original = GM_setValue;
        let dropped = false;
        vi.stubGlobal('GM_setValue', (name: string, value: unknown) => {
            if (!dropped && name.includes(':item:')) { dropped = true; return; }
            original(name, value);
        });
        const [job] = readBatchListJobs();
        job.items[0].operations[0].state = 'success';
        await expect(persistBatchListProgress(job, [job.items[0]])).rejects.toThrow('回读不一致');
        expect(readBatchListJobs()[0].items[0].operations[0].state).toBe('pending');
    });

    it('空日志索引可写可读，不被当成损坏', async () => {
        writeBatchListJobs([]);
        expect(readBatchListJobs()).toEqual([]);
        await setBatchListJobsPaused(new Set(), true);
        expect(readBatchListJobs()).toEqual([]);
    });

    it('暂停状态独立读取，分片任务仍可恢复完整视频与关联', () => {
        writeBatchListJobs([currentJob()]);
        expect(readBatchListPauseState()).toEqual({ current: { paused: false, pauseRevision: 0 } });
        expect(readBatchListItem('current', 'v2')!.videoId).toBe('v2');
    });

    it('旧worker不能覆盖更新的暂停修订、关联替代和另一个已登记任务', async () => {
        writeBatchListJobs([currentJob()]);
        const [stale] = readBatchListJobs();
        const [fresh] = readBatchListJobs();
        fresh.paused = true; fresh.pauseRevision = 9;
        fresh.items[0].operations[0].state = 'superseded'; fresh.items[0].state = 'superseded';
        writeBatchListJobs([fresh, { ...currentJob(), id: 'new-job' }]);
        stale.items[0].operations[0].state = 'success';
        await persistBatchListProgress(stale, [stale.items[0]]);
        expect(readBatchListJobs()).toHaveLength(2);
        expect(readBatchListJobs()[0]).toMatchObject({ paused: true, pauseRevision: 9,
            items: [{ state: 'superseded', operations: [{ state: 'superseded' }] }, { state: 'pending' }] });
        expect(stale.items[0].operations[0].state).toBe('superseded');
    });

    it('旧版单键快照与 v3 索引分叉时合并旧页进度和新增任务，并重写摘要收敛', async () => {
        writeBatchListJobs([currentJob()]);
        const oldPaused = currentJob();
        oldPaused.paused = true;
        oldPaused.updatedAt = 999;
        const oldNew = currentJob();
        oldNew.id = 'old-new';
        oldNew.updatedAt = 1000;
        persisted.set(key, JSON.stringify([oldPaused, oldNew]));
        expect(readBatchListJobs().find((job) => job.id === 'current')?.paused).toBe(true);
        expect(readBatchListJobs('pending').map((job) => job.id).sort()).toEqual(['current', 'old-new']);
        expect(await reconcileLegacyBatchListJournal()).toBe(true);
        expect(String(persisted.get(key + ':v3:index'))).toContain('legacyDigest');
        expect(await reconcileLegacyBatchListJournal()).toBe(false);
        expect(readBatchListJobs('pending').map((job) => job.id).sort()).toEqual(['current', 'old-new']);
    });

    it('旧版单键快照不会复活 v3 已完成任务', () => {
        const done = currentJob();
        for (const item of done.items) {
            item.operations[0].state = 'success';
            item.state = 'success';
        }
        writeBatchListJobs([done]);
        const stale = currentJob();
        stale.updatedAt = 9999;
        persisted.set(key, JSON.stringify([stale]));
        expect(readBatchListJobs('pending')).toEqual([]);
        expect(readBatchListJobs().find((job) => job.id === 'current')?.items.map((item) => item.state)).toEqual(['success', 'success']);
        expect(hasPendingBatchListJobs()).toBe(false);
    });

    it('同一 updatedAt 下旧页暂停按修订号合并，恢复后的 v3 状态不被旧快照复活', async () => {
        writeBatchListJobs([currentJob()]);
        const paused = currentJob();
        paused.paused = true;
        paused.pauseRevision = 1;
        persisted.set(key, JSON.stringify([paused]));
        expect(readBatchListJobs()[0]).toMatchObject({ paused: true, pauseRevision: 1, updatedAt: 20 });
        expect(await reconcileLegacyBatchListJournal()).toBe(true);
        expect(readBatchListPauseState()).toEqual({ current: { paused: true, pauseRevision: 1 } });

        const resumed = currentJob();
        resumed.paused = false;
        resumed.pauseRevision = 1;
        persisted.set(key, JSON.stringify([resumed]));
        expect(readBatchListJobs()[0]).toMatchObject({ paused: false, pauseRevision: 1, updatedAt: 20 });
        expect(await reconcileLegacyBatchListJournal()).toBe(true);
        expect(readBatchListPauseState()).toEqual({ current: { paused: false, pauseRevision: 1 } });

        const stalePaused = currentJob();
        stalePaused.paused = true;
        stalePaused.pauseRevision = 1;
        persisted.set(key, JSON.stringify([stalePaused]));
        expect(readBatchListJobs()[0]).toMatchObject({ paused: false, pauseRevision: 1, updatedAt: 20 });
    });

    it('同一 updatedAt 旧页替代可推进 pending，但不会回退 v3 的 success 终态', () => {
        const current = currentJob();
        current.items[0].operations[0].state = 'success';
        current.items[0].state = 'success';
        writeBatchListJobs([current]);
        const old = currentJob();
        old.items[0].operations[0].state = 'pending';
        old.items[0].state = 'pending';
        old.items[1].operations[0].state = 'superseded';
        old.items[1].state = 'superseded';
        persisted.set(key, JSON.stringify([old]));
        const [job] = readBatchListJobs();
        expect(job.items[0].operations[0].state).toBe('success');
        expect(job.items[1].operations[0].state).toBe('superseded');
        expect(job.items.map((entry) => entry.state)).toEqual(['success', 'superseded']);
        expect(readBatchListJobs('pending')).toEqual([]);
    });

    it('待办热路径先按元数据过滤，不读取未命中任务的视频分片', () => {
        const other = { ...currentJob(), id: 'other' };
        writeBatchListJobs([currentJob(), other]);
        const original = GM_getValue;
        const reads: string[] = [];
        vi.stubGlobal('GM_getValue', (name: string, fallback: unknown) => { reads.push(name); return original(name, fallback); });
        expect(readBatchListPendingJobs((meta) => meta.id === 'other').map((job) => job.id)).toEqual(['other']);
        expect(reads.some((name) => name.includes(':item:') && name.includes('current'))).toBe(false);
        expect(reads.some((name) => name.includes(':item:') && name.includes('other'))).toBe(true);
    });
});
