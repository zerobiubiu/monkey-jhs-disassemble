// @vitest-environment jsdom
/**
 * WS-C1 VLT 按字段读写回归：
 * - readListSnapshot 不再读取/写入 2.7MB 的 vlt_movies；
 * - renameList / deleteList / 对账读取只触碰必要字段；
 * - applyServerAssociations 纯移除不读 movies，新增已有影片时仍不回写 movies；
 * - 无实际变更时零写入、不触发 VLT 变更回调。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { applyServerAssociations } from '@plugins/video-lists-tag/db/vlt-db-association';
import {
    deleteList,
    readListSnapshot,
    renameList,
    setVltChangeCallback,
    withState
} from '@plugins/video-lists-tag/db/vlt-db-core';
import { isImported, importData } from '@plugins/video-lists-tag/db/vlt-db-migrate';
import { getListReconcileState } from '@plugins/video-lists-tag/db/vlt-db-reconcile';

const MOVIES = 'vlt_movies';
const INVENTORY = 'vlt_inventory';
const MOVIE_INVENTORY = 'vlt_movie_inventory';
const META = 'vlt_meta';

class FakeIndexedDb {
    data = new Map<string, unknown>();
    getKeys: string[] = [];
    putKeys: string[] = [];

    seedInitial(): void {
        this.data = new Map<string, unknown>([
            [
                MOVIES,
                {
                    'A-001': { designation: 'A-001', href: 'https://javdb.com/v/a1' },
                    'B-002': { designation: 'B-002', href: 'https://javdb.com/v/b2' }
                }
            ],
            [
                INVENTORY,
                {
                    L1: {
                        listId: 'L1',
                        name: '清单1',
                        url: 'https://javdb.com/lists/L1',
                        count: 2,
                        style: null
                    }
                }
            ],
            [MOVIE_INVENTORY, { 'A-001::L1': true, 'B-002::L1': true }],
            [META, { epoch: 1, listRevisions: { L1: 2 } }]
        ]);
    }

    resetLog(): void {
        this.getKeys = [];
        this.putKeys = [];
    }

    createFactory(): IDBFactory {
        return {
            open: () => this.openRequest()
        } as unknown as IDBFactory;
    }

    private openRequest(): IDBOpenDBRequest {
        const db = {
            objectStoreNames: { contains: () => true },
            createObjectStore: () => undefined,
            transaction: (_storeName: string) => this.createTransaction(),
            close: () => undefined
        };
        const request = {
            result: db,
            error: null,
            onsuccess: null as ((event: unknown) => void) | null,
            onerror: null as ((event: unknown) => void) | null,
            onblocked: null as ((event: unknown) => void) | null,
            onupgradeneeded: null as ((event: unknown) => void) | null
        };
        queueMicrotask(() => request.onsuccess?.({ target: request }));
        return request as unknown as IDBOpenDBRequest;
    }

    private createTransaction(): IDBTransaction {
        let pendingGets = 0;
        let generation = 0;
        const scheduleComplete = (): void => {
            const current = ++generation;
            queueMicrotask(() => {
                if (current !== generation) return;
                queueMicrotask(() => {
                    if (current !== generation) return;
                    tx.oncomplete?.({ target: tx } as unknown as Event);
                });
            });
        };
        const makeRequest = <T>(): {
            result: T | undefined;
            error: null;
            onsuccess: ((event: unknown) => void) | null;
            onerror: ((event: unknown) => void) | null;
        } => ({
            result: undefined,
            error: null,
            onsuccess: null,
            onerror: null
        });
        const store = {
            get: (key: string) => {
                const request = makeRequest<unknown>();
                pendingGets++;
                queueMicrotask(() => {
                    this.getKeys.push(key);
                    request.result = structuredClone(this.data.get(key));
                    request.onsuccess?.({ target: request });
                    pendingGets--;
                    if (pendingGets === 0) scheduleComplete();
                });
                return request as unknown as IDBRequest<unknown>;
            },
            put: (value: unknown, key: string) => {
                this.putKeys.push(key);
                this.data.set(key, structuredClone(value));
                scheduleComplete();
                return makeRequest<IDBValidKey>() as unknown as IDBRequest<IDBValidKey>;
            }
        };
        const tx = {
            oncomplete: null as ((event: unknown) => void) | null,
            onabort: null as ((event: unknown) => void) | null,
            onerror: null as ((event: unknown) => void) | null,
            objectStore: () => store,
            abort: () => {
                tx.onabort?.({ target: tx } as unknown as Event);
            }
        };
        scheduleComplete();
        return tx as unknown as IDBTransaction;
    }
}

let fakeDb: FakeIndexedDb;
let callback: ReturnType<typeof vi.fn>;

beforeEach(() => {
    fakeDb = new FakeIndexedDb();
    fakeDb.seedInitial();
    vi.stubGlobal('indexedDB', fakeDb.createFactory());
    callback = vi.fn();
    setVltChangeCallback(callback);
});

afterEach(() => {
    setVltChangeCallback(null);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const sorted = (keys: string[]): string[] => [...keys].sort();

describe('VLT 按字段读写', () => {
    it('readListSnapshot 只读 inventory + movieInventory，不读 movies/meta', async () => {
        const snapshot = await readListSnapshot();
        expect(sorted(fakeDb.getKeys)).toEqual(sorted([INVENTORY, MOVIE_INVENTORY]));
        expect(fakeDb.putKeys).toEqual([]);
        expect(snapshot.inventory.L1?.name).toBe('清单1');
        expect(snapshot.movieInventory['A-001::L1']).toBe(true);
    });

    it('renameList 只读写 inventory + meta，不触碰 movies', async () => {
        await expect(renameList('L1', '新名字')).resolves.toBe(true);
        expect(sorted(fakeDb.getKeys)).toEqual(sorted([INVENTORY, META]));
        expect(sorted(fakeDb.putKeys)).toEqual(sorted([INVENTORY, META]));
        const inventory = fakeDb.data.get(INVENTORY) as Record<string, { name: string }>;
        expect(inventory.L1.name).toBe('新名字');
        const meta = fakeDb.data.get(META) as { listRevisions: Record<string, number> };
        expect(meta.listRevisions.L1).toBe(3);
        expect(callback).toHaveBeenCalledTimes(1);
    });

    it('deleteList 不读写 movies，只清理关联与清单', async () => {
        const result = await deleteList('L1');
        expect(result).toEqual({ inventory: true, associations: 2 });
        expect(fakeDb.getKeys).not.toContain(MOVIES);
        expect(fakeDb.putKeys).not.toContain(MOVIES);
        expect(sorted(fakeDb.putKeys)).toEqual(
            sorted([INVENTORY, MOVIE_INVENTORY, META])
        );
        expect(fakeDb.data.get(MOVIE_INVENTORY)).toEqual({});
    });

    it('getListReconcileState 只读 inventory / movieInventory / meta', async () => {
        const state = await getListReconcileState('L1', 'A-001');
        expect(sorted(fakeDb.getKeys)).toEqual(
            sorted([INVENTORY, MOVIE_INVENTORY, META])
        );
        expect(state.actualCount).toBe(2);
        expect(state.hasDesignation).toBe(true);
        expect(state.guard.revision).toBe(2);
    });

    it('applyServerAssociations 纯移除不读 movies，仅回写必要字段', async () => {
        const result = await applyServerAssociations([
            { videoId: 'a1', designation: 'A-001', listId: 'L1', checked: false }
        ]);
        expect(result.applied).toHaveLength(1);
        expect(fakeDb.getKeys).not.toContain(MOVIES);
        expect(fakeDb.putKeys).not.toContain(MOVIES);
        expect(sorted(fakeDb.putKeys)).toEqual(
            sorted([INVENTORY, MOVIE_INVENTORY, META])
        );
        const inventory = fakeDb.data.get(INVENTORY) as Record<string, { count: number }>;
        expect(inventory.L1.count).toBe(1);
    });

    it('applyServerAssociations 新增已有影片：读 movies 但不回写 movies', async () => {
        const result = await applyServerAssociations([
            {
                videoId: 'a1',
                designation: 'A-001',
                listId: 'L2',
                checked: true,
                listName: '清单2'
            }
        ]);
        expect(result.applied).toHaveLength(1);
        expect(fakeDb.getKeys).toContain(MOVIES);
        expect(fakeDb.putKeys).not.toContain(MOVIES);
        expect(fakeDb.putKeys).toContain(INVENTORY);
        expect(fakeDb.putKeys).toContain(MOVIE_INVENTORY);
        expect(fakeDb.putKeys).toContain(META);
    });

    it('applyServerAssociations 需要补建影片记录时写回 movies 全部字段', async () => {
        const result = await applyServerAssociations([
            {
                videoId: 'c3',
                designation: 'C-003',
                listId: 'L1',
                checked: true
            }
        ]);
        expect(result.applied).toHaveLength(1);
        expect(fakeDb.putKeys).toContain(MOVIES);
        expect(fakeDb.putKeys).toContain(INVENTORY);
        expect(fakeDb.putKeys).toContain(MOVIE_INVENTORY);
        expect(fakeDb.putKeys).toContain(META);
        const movies = fakeDb.data.get(MOVIES) as Record<string, { href: string }>;
        expect(movies['C-003']?.href).toBe('https://javdb.com/v/c3');
    });

    it('applyServerAssociations 无实际变更时零写入且不触发回调', async () => {
        const result = await applyServerAssociations([
            { videoId: 'x', designation: 'Z-999', listId: 'L1', checked: false }
        ]);
        expect(result.applied).toHaveLength(0);
        expect(fakeDb.putKeys).toEqual([]);
        expect(callback).not.toHaveBeenCalled();
    });

    it('回调访问未在 read 中声明的字段时快速失败，不返回空对象', async () => {
        await expect(
            withState('readonly', (state) => state.movies, { read: ['inventory'] })
        ).rejects.toThrow('VLT 字段未加载：movies');
        expect(fakeDb.putKeys).toEqual([]);
    });

    it('isImported 只读 meta；importData 只读旧 meta 后整体写四个键', async () => {
        fakeDb.resetLog();
        expect(await isImported()).toBe(false);
        expect(fakeDb.getKeys).toEqual([META]);
        expect(fakeDb.putKeys).toEqual([]);

        fakeDb.resetLog();
        await importData({
            _version: 1,
            _exportedAt: '2026-01-01T00:00:00.000Z',
            _source: 'test',
            movies: {},
            inventory: {},
            movieInventory: {}
        });
        expect(fakeDb.getKeys).toEqual([META]);
        expect(sorted(fakeDb.putKeys)).toEqual(
            sorted([MOVIES, INVENTORY, MOVIE_INVENTORY, META])
        );
        expect(await isImported()).toBe(true);
    });
});
