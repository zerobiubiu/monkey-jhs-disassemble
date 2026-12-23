// @vitest-environment jsdom
/**
 * WS-B car_list 分桶存储回归（v2 generation + manifest）：
 * - 超过阈值自动迁移为 32 桶 + manifest，保留原列表顺序；
 * - 写桶 → 回读校验 → 切 manifest；写失败保留旧 manifest 可重试；
 * - 单条保存/更新/删除只读写目标桶，commit 写新 generation 后切 manifest；
 * - 批量保存校验失败零写入；写后缓存失效、getCarList 还原完整顺序；
 * - 备份导出聚合逻辑 car_list；导入清理旧分桶并读取恢复数据。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HAS_WATCH_ACTION, FAVORITE_ACTION } from '@constants/status';
import {
    CAR_LIST_BUCKET_COUNT,
    CAR_LIST_CHUNK_META_KEY,
    CAR_LIST_CHUNK_VERSION,
    carListBucketIndex,
    carListBucketKey,
    clearCarListChunkStorage,
    convertLegacyToChunks,
    readCarListAll,
    readCarListChunkMeta,
    readCarListRawReadDebug
} from '@platform/storage/car-list-store';
import { StorageManager } from '@platform/storage/storage-manager';
import { storageRevision } from '@platform/storage/storage-revision';

const CAR_LIST_KEY = 'car_list';
const THRESHOLD = 1000;

class FakeForage {
    protected store = new Map<string, unknown>();
    reads: string[] = [];
    writes: string[] = [];
    failKey: string | null = null;
    failRemoveKeys = new Set<string>();

    seed(key: string, value: unknown): void {
        this.store.set(key, structuredClone(value));
    }

    rawHas(key: string): boolean {
        return this.store.has(key);
    }

    async getItem(key: string): Promise<unknown> {
        this.reads.push(key);
        return this.store.has(key) ? structuredClone(this.store.get(key)) : null;
    }

    async setItem(key: string, value: unknown): Promise<void> {
        this.writes.push(key);
        if (this.failKey === key) throw new Error(`模拟写入失败：${key}`);
        this.store.set(key, structuredClone(value));
    }

    async removeItem(key: string): Promise<void> {
        this.writes.push(`remove:${key}`);
        if (this.failRemoveKeys.has(key)) throw new Error(`模拟删除失败：${key}`);
        this.store.delete(key);
    }

    async clear(): Promise<void> {
        this.store.clear();
    }

    async keys(): Promise<string[]> {
        return [...this.store.keys()];
    }

    async iterate(callback: (value: unknown, key: string) => unknown): Promise<void> {
        for (const [key] of [...this.store.entries()]) {
            const result = callback(await this.getItem(key), key);
            if (result !== undefined) await result;
        }
    }
}

function makeRecord(index: number): Record<string, unknown> {
    return {
        carNum: `TEST-${index}`,
        url: `https://javdb.com/v/test${index}`,
        names: `演员${index}`,
        status: HAS_WATCH_ACTION,
        score: 1,
        createDate: '2026-01-01 00:00:00',
        updateDate: '2026-01-01 00:00:00'
    };
}

function makeLargeLegacy(count = THRESHOLD + 1): Array<Record<string, unknown>> {
    return Array.from({ length: count }, (_, index) => makeRecord(index));
}

let sm: StorageManager;
let forage: FakeForage;

beforeEach(() => {
    StorageManager.__resetForTesting();
    forage = new FakeForage();
    sm = new StorageManager(forage);
    vi.stubGlobal('utils', {
        getNowStr: (): string => '2026-12-18 12:00:00',
        copyObj: (value: unknown): unknown => structuredClone(value)
    });
    vi.stubGlobal('show', { ok: vi.fn(), error: vi.fn(), info: vi.fn() });
    vi.stubGlobal('clog', { log: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() });
    vi.stubGlobal('Toastify', () => ({ showToast: vi.fn(), toastElement: { remove: vi.fn() } }));
});

afterEach(() => {
    StorageManager.__resetForTesting();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

async function convert(seed: Array<Record<string, unknown>>): Promise<void> {
    forage.seed(CAR_LIST_KEY, seed);
    await sm.saveCar({
        carNum: 'TEST-0',
        url: 'https://javdb.com/v/test0',
        actionType: HAS_WATCH_ACTION,
        score: 5
    });
    sm.cacheCarList = null;
}

describe('car_list 分桶迁移', () => {
    it('超过阈值首次保存自动迁移：保留全部记录与原顺序，生成 generation manifest', async () => {
        const legacy = makeLargeLegacy();
        forage.seed(CAR_LIST_KEY, legacy);

        await sm.saveCar({
            carNum: 'TEST-0',
            url: 'https://javdb.com/v/test0',
            actionType: HAS_WATCH_ACTION,
            score: 5
        });

        expect(forage.rawHas(CAR_LIST_KEY)).toBe(false);
        const meta = await readCarListChunkMeta(forage);
        expect(meta).toMatchObject({
            version: CAR_LIST_CHUNK_VERSION,
            bucketCount: CAR_LIST_BUCKET_COUNT,
            revision: 1,
            nextSeq: legacy.length
        });
        expect(meta?.generations.every((gen) => gen === 0 || gen === 1)).toBe(true);
        expect(meta?.generations.some((gen) => gen === 1)).toBe(true);

        const all = await readCarListAll(forage);
        expect(all).toHaveLength(legacy.length);
        expect(all.map((row) => row.carNum)).toEqual(legacy.map((row) => row.carNum));
        expect(all.find((row) => row.carNum === 'TEST-0')?.score).toBe(5);
    });

    it('迁移写入失败时保留旧单键，不写 manifest，可重试成功', async () => {
        const records = makeLargeLegacy(20);
        forage.seed(CAR_LIST_KEY, records);
        const nonEmptyBucket = carListBucketIndex('TEST-0');
        forage.failKey = carListBucketKey(nonEmptyBucket, 1);

        await expect(convertLegacyToChunks(forage, records)).rejects.toThrow(/模拟写入失败/);
        expect(forage.rawHas(CAR_LIST_KEY)).toBe(true);
        expect(await readCarListChunkMeta(forage)).toBeNull();
        expect(await readCarListAll(forage)).toHaveLength(20);

        forage.failKey = null;
        await convertLegacyToChunks(forage, records);
        expect(forage.rawHas(CAR_LIST_KEY)).toBe(false);
        expect((await readCarListAll(forage)).map((row) => row.carNum)).toEqual(
            records.map((row) => row.carNum)
        );
    });

    it('阈值内小数据仍保持单键原子写入（不触发分桶）', async () => {
        forage.seed(CAR_LIST_KEY, [makeRecord(0)]);
        await sm.saveCar({
            carNum: 'TEST-0',
            url: 'https://javdb.com/v/test0',
            actionType: FAVORITE_ACTION
        });
        expect(forage.rawHas(CAR_LIST_KEY)).toBe(true);
        expect(await readCarListChunkMeta(forage)).toBeNull();
        const rows = (await forage.getItem(CAR_LIST_KEY)) as Array<Record<string, unknown>>;
        expect(rows).toHaveLength(1);
        expect(rows[0].status).toBe(FAVORITE_ACTION);
    });
});

describe('car_list 分桶读写', () => {
    it('单条保存/更新/删除只读写目标桶；getCar 未建缓存时只读目标桶', async () => {
        await convert(makeLargeLegacy());
        sm.cacheFavoriteActressList = [];
        sm.cacheCarList = null;
        const metaBefore = await readCarListChunkMeta(forage);
        forage.reads = [];
        forage.writes = [];

        await sm.saveCar({
            carNum: 'NEW-1',
            url: 'https://javdb.com/v/new1',
            actionType: HAS_WATCH_ACTION,
            score: 4
        });
        const targetBucket = carListBucketIndex('NEW-1');
        const oldGeneration = metaBefore?.generations[targetBucket] ?? 0;
        const newBucketKey = carListBucketKey(targetBucket, oldGeneration + 1);
        expect(forage.writes).toContain(newBucketKey);
        expect(forage.writes).toContain(CAR_LIST_CHUNK_META_KEY);
        expect(sm.cacheCarList).toBeNull();
        const bucketReads = forage.reads.filter((key) =>
            key.startsWith(`car_list__b${targetBucket}__g`)
        );
        expect(bucketReads).toEqual(
            oldGeneration > 0 ? [carListBucketKey(targetBucket, oldGeneration)] : []
        );
        expect(forage.reads).not.toContain(CAR_LIST_KEY);

        const metaAfter = await readCarListChunkMeta(forage);
        expect(metaAfter?.revision).toBe((metaBefore?.revision ?? 0) + 1);
        expect(metaAfter?.generations[targetBucket]).toBe(oldGeneration + 1);

        sm.cacheCarList = null;
        forage.reads = [];
        const found = await sm.getCar('new-1');
        expect(found?.carNum).toBe('NEW-1');
        expect(
            forage.reads.filter((key) => key.startsWith('car_list__b'))
        ).toEqual([newBucketKey]);
    });

    it('批量保存跨分桶失败不改 generation/manifest，写后缓存失效且 getCarList 返回全量顺序', async () => {
        await convert(makeLargeLegacy());
        const metaBefore = await readCarListChunkMeta(forage);
        sm.cacheFavoriteActressList = [];
        sm.cacheCarList = await sm.getCarList();
        forage.reads = [];
        forage.writes = [];

        await expect(
            sm.saveCarList([
                {
                    carNum: 'BATCH-OK',
                    url: 'https://javdb.com/v/batchok',
                    actionType: HAS_WATCH_ACTION
                },
                {
                    carNum: 'BATCH-BAD',
                    url: 'https://javdb.com/v/batchbad',
                    actionType: 'invalid-action'
                }
            ])
        ).rejects.toThrow('actionType错误');

        expect(forage.writes).toEqual([]);
        expect((await readCarListChunkMeta(forage))?.revision).toBe(metaBefore?.revision);
        expect(await sm.getCar('BATCH-OK')).toBeUndefined();

        forage.writes = [];
        await sm.saveCarList([
            {
                carNum: 'BATCH-1',
                url: 'https://javdb.com/v/batch1',
                actionType: HAS_WATCH_ACTION
            },
            {
                carNum: 'BATCH-2',
                url: 'https://javdb.com/v/batch2',
                actionType: HAS_WATCH_ACTION
            }
        ]);
        expect(sm.cacheCarList).toBeNull();
        const listed = await sm.getCarList();
        expect(listed).toHaveLength(THRESHOLD + 3);
        // 新记录按输入顺序追加在末尾
        expect(listed.slice(-2).map((row) => row.carNum)).toEqual(['BATCH-1', 'BATCH-2']);
        expect(listed.slice(0, 3).map((row) => row.carNum)).toEqual([
            'TEST-0',
            'TEST-1',
            'TEST-2'
        ]);
    });

    it('更新/删除/批量删除/清除已读保留剩余记录顺序并兼容大小写', async () => {
        await convert(makeLargeLegacy());

        await sm.updateCarInfo({
            carNum: 'test-1',
            url: 'https://javdb.com/v/test1',
            names: '新名字',
            remark: '备注',
            actionType: HAS_WATCH_ACTION
        });
        expect(await sm.removeCar('test-2')).toBe(true);
        const removed = await sm.batchRemoveCars(['test-3', 'TEST-4']);
        expect(removed).toBe(2);
        const cleared = await sm.clearCarWatchStatus(['test-5']);
        expect(cleared).toBe(1);

        const all = await readCarListAll(forage);
        expect(all).toHaveLength(THRESHOLD + 1 - 3);
        expect(all.slice(0, 5).map((row) => row.carNum)).toEqual([
            'TEST-0',
            'TEST-1',
            'TEST-5',
            'TEST-6',
            'TEST-7'
        ]);
        expect(all.find((row) => row.carNum === 'TEST-1')).toMatchObject({
            names: '新名字',
            remark: '备注'
        });
        expect(all.find((row) => row.carNum === 'TEST-2')).toBeUndefined();
        expect(all.find((row) => row.carNum === 'TEST-3')).toBeUndefined();
        expect(all.find((row) => row.carNum === 'TEST-4')).toBeUndefined();
        expect(all.find((row) => row.carNum === 'TEST-5')).toMatchObject({ status: '' });
    });

    it('迁移切 manifest 后旧键删除失败不使迁移失败，manifest 优先读取新分桶', async () => {
        const records = makeLargeLegacy(20);
        forage.seed(CAR_LIST_KEY, records);
        forage.failRemoveKeys.add(CAR_LIST_KEY);

        await expect(convertLegacyToChunks(forage, records)).resolves.toBeUndefined();
        await expect(readCarListChunkMeta(forage)).resolves.toMatchObject({ revision: 1 });
        expect(forage.rawHas(CAR_LIST_KEY)).toBe(true);
        expect((await readCarListAll(forage)).map((row) => row.carNum)).toEqual(
            records.map((row) => row.carNum)
        );
    });

    it('分桶提交后旧 generation 清理失败不使保存失败，缓存失效、修订号与事件仍更新', async () => {
        await convert(makeLargeLegacy());
        sm.cacheFavoriteActressList = [];
        const beforeMeta = await readCarListChunkMeta(forage);
        const targetBucket = carListBucketIndex('TEST-0');
        const oldGeneration = beforeMeta?.generations[targetBucket] ?? 0;
        expect(oldGeneration).toBeGreaterThan(0);
        const oldKey = carListBucketKey(targetBucket, oldGeneration);
        forage.failRemoveKeys.add(oldKey);

        const events: unknown[] = [];
        sm.addCarListChangeListener((event) => events.push(event));
        sm.cacheCarList = await sm.getCarList();
        const revisionBefore = storageRevision.current;

        await expect(
            sm.saveCar({
                carNum: 'TEST-0',
                url: 'https://javdb.com/v/test0',
                actionType: HAS_WATCH_ACTION,
                score: 9
            })
        ).resolves.toBeUndefined();

        expect(sm.cacheCarList).toBeNull();
        expect(storageRevision.current).toBeGreaterThan(revisionBefore);
        expect(events).toHaveLength(1);
        expect(forage.rawHas(oldKey)).toBe(true);
        const afterMeta = await readCarListChunkMeta(forage);
        expect(afterMeta?.revision).toBe((beforeMeta?.revision ?? 0) + 1);
        const all = await readCarListAll(forage);
        expect(all.find((row) => row.carNum === 'TEST-0')?.score).toBe(9);
    });

    it('clearCarListChunkStorage 仅 manifest 删除失败上抛，旧桶清理失败 best-effort', async () => {
        await convert(makeLargeLegacy());
        const meta = await readCarListChunkMeta(forage);
        const targetBucket = carListBucketIndex('TEST-0');
        const generation = meta?.generations[targetBucket] ?? 0;
        const bucketKey = carListBucketKey(targetBucket, generation);

        forage.failRemoveKeys.add(CAR_LIST_CHUNK_META_KEY);
        await expect(clearCarListChunkStorage(forage)).rejects.toThrow(/模拟删除失败/);
        expect(await readCarListChunkMeta(forage)).not.toBeNull();

        forage.failRemoveKeys.clear();
        forage.failRemoveKeys.add(bucketKey);
        await expect(clearCarListChunkStorage(forage)).resolves.toBeUndefined();
        expect(await readCarListChunkMeta(forage)).toBeNull();
        expect(forage.rawHas(bucketKey)).toBe(true);
    });

    it('commit 切换 manifest 失败时旧快照完整保留，重试写入成功', async () => {
        await convert(makeLargeLegacy());
        sm.cacheFavoriteActressList = [];
        const before = await readCarListAll(forage);
        forage.failKey = CAR_LIST_CHUNK_META_KEY;

        await expect(
            sm.saveCar({
                carNum: 'RETRY-1',
                url: 'https://javdb.com/v/retry1',
                actionType: HAS_WATCH_ACTION
            })
        ).rejects.toThrow(/模拟写入失败/);

        const afterFailure = await readCarListAll(forage);
        expect(afterFailure).toHaveLength(before.length);
        expect(afterFailure.find((row) => row.carNum === 'RETRY-1')).toBeUndefined();

        forage.failKey = null;
        await sm.saveCar({
            carNum: 'RETRY-1',
            url: 'https://javdb.com/v/retry1',
            actionType: HAS_WATCH_ACTION
        });
        const afterRetry = await readCarListAll(forage);
        expect(afterRetry).toHaveLength(before.length + 1);
        expect(afterRetry.find((row) => row.carNum === 'RETRY-1')).toBeTruthy();
    });

    it('saveCarListGuarded 空 inputs 在分桶模式只读不写、不递增修订号', async () => {
        await convert(makeLargeLegacy());
        forage.writes = [];
        const revision = storageRevision.current;
        const guard = vi.fn((records: readonly { carNum: string }[]) => {
            expect(records).toHaveLength(THRESHOLD + 1);
            expect(records[0].carNum).toBe('TEST-0');
            return true;
        });

        await expect(sm.saveCarList([])).rejects.toThrow('记录列表为空');
        expect(guard).not.toHaveBeenCalled();

        const { saveCarListGuarded } = await import('@platform/storage/car-list-ops');
        await expect(saveCarListGuarded(sm, [], guard)).resolves.toBe(true);
        expect(guard).toHaveBeenCalledTimes(1);
        expect(forage.writes).toEqual([]);
        expect(storageRevision.current).toBe(revision);
    });

    it('分桶全量读取优先单事务原始 IDB 批量读取，并保持原顺序', async () => {
        await convert(makeLargeLegacy());
        const meta = await readCarListChunkMeta(forage);
        const bucketKeys = (meta?.generations ?? [])
            .map((generation, index) =>
                generation > 0 ? carListBucketKey(index, generation) : null
            )
            .filter((key): key is string => key !== null);
        const rawValues = new Map<string, unknown>();
        for (const key of bucketKeys) rawValues.set(key, await forage.getItem(key));
        // 清掉 localforage 替身里的桶键：若未走原始 IDB 单事务读取，回退路径只能读到空桶
        for (const key of bucketKeys) await forage.removeItem(key);
        forage.reads = [];

        let openCalls = 0;
        const fakeIndexedDB = {
            open: () => {
                openCalls++;
                const db = {
                    objectStoreNames: { contains: () => true },
                    close: () => undefined,
                    transaction: () => {
                        let pending = 0;
                        let generation = 0;
                        const scheduleComplete = (): void => {
                            const current = ++generation;
                            queueMicrotask(() => {
                                if (current !== generation) return;
                                if (pending > 0) {
                                    queueMicrotask(scheduleComplete);
                                    return;
                                }
                                tx.oncomplete?.({ target: tx });
                            });
                        };
                        const store = {
                            get: (key: string) => {
                                const request = {
                                    result: undefined as unknown,
                                    onsuccess: null as ((event: unknown) => void) | null,
                                    onerror: null as ((event: unknown) => void) | null
                                };
                                pending++;
                                queueMicrotask(() => {
                                    request.result = structuredClone(rawValues.get(key));
                                    request.onsuccess?.({ target: request });
                                    pending--;
                                    if (pending === 0) scheduleComplete();
                                });
                                return request;
                            }
                        };
                        const tx = {
                            oncomplete: null as ((event: unknown) => void) | null,
                            onerror: null as ((event: unknown) => void) | null,
                            onabort: null as ((event: unknown) => void) | null,
                            objectStore: () => store
                        };
                        return tx;
                    }
                };
                const request = {
                    result: db,
                    onsuccess: null as ((event: unknown) => void) | null,
                    onerror: null as ((event: unknown) => void) | null,
                    onblocked: null as ((event: unknown) => void) | null
                };
                queueMicrotask(() => request.onsuccess?.({ target: request }));
                return request;
            }
        };
        vi.stubGlobal('indexedDB', fakeIndexedDB);

        sm.cacheCarList = null;
        const records = await sm.getCarList();
        expect(records.map((row) => row.carNum)).toEqual(
            makeLargeLegacy().map((row) => String(row.carNum))
        );
        expect(forage.reads).not.toContain(bucketKeys[0]);
        expect(openCalls).toBe(1);
        expect(readCarListRawReadDebug()).toMatchObject({
            attempted: true,
            usedFallback: false,
            keys: bucketKeys.length,
            error: null
        });
        sm.cacheCarList = null;
        await sm.getCarList();
        expect(openCalls).toBe(1);
    });

    it('manifest 存在时忽略残留旧单键（迁移切 manifest 后崩溃恢复一致）', async () => {
        await convert(makeLargeLegacy());
        forage.seed(CAR_LIST_KEY, makeLargeLegacy(3));

        sm.cacheCarList = null;
        await sm.updateCarInfo({
            carNum: 'TEST-9',
            url: 'https://javdb.com/v/test9',
            names: '分桶新值',
            actionType: HAS_WATCH_ACTION
        });
        const all = await readCarListAll(forage);
        expect(all).toHaveLength(THRESHOLD + 1);
        expect(all.find((row) => row.carNum === 'TEST-9')?.names).toBe('分桶新值');
        const exported = await sm.exportData();
        expect((exported.car_list as unknown[]).length).toBe(THRESHOLD + 1);
    });

    it('导出聚合成逻辑 car_list；导入后清理旧分桶并读取恢复数据', async () => {
        await convert(makeLargeLegacy(THRESHOLD + 1));
        const exported = await sm.exportData();
        expect(Object.keys(exported).some((key) => key.startsWith('car_list__'))).toBe(false);
        expect(Array.isArray(exported.car_list)).toBe(true);
        expect((exported.car_list as unknown[]).length).toBe(THRESHOLD + 1);

        StorageManager.__resetForTesting();
        const forage2 = new FakeForage();
        const oldKey = carListBucketKey(0, 1);
        forage2.seed(CAR_LIST_CHUNK_META_KEY, {
            version: CAR_LIST_CHUNK_VERSION,
            bucketCount: CAR_LIST_BUCKET_COUNT,
            revision: 1,
            nextSeq: 1,
            generations: [1, ...Array.from({ length: CAR_LIST_BUCKET_COUNT - 1 }, () => 0)]
        });
        forage2.seed(oldKey, [
            { seq: 0, record: { carNum: 'OLD-ONLY', url: 'https://javdb.com/v/old' } }
        ]);
        const sm2 = new StorageManager(forage2);

        const backup = {
            __jhs_schema_version: 7,
            car_list: [{ carNum: 'IMPORTED-1', url: 'https://javdb.com/v/i1', status: '' }]
        };
        await sm2.importData(backup);

        expect(await readCarListChunkMeta(forage2)).toBeNull();
        expect(forage2.rawHas(oldKey)).toBe(false);
        const restored = await sm2.getCarList();
        expect(restored.map((row) => row.carNum)).toEqual(['IMPORTED-1']);
    });
});
