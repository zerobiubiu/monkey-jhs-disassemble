// @vitest-environment jsdom
/** list-reading-status IDB 备份统一走 storageManager.getAppData/setAppData，不再直开原生 IDB。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    LAST_URI_KEY,
    RATING_STORAGE_KEY,
    STORAGE_KEY,
    getLastUriMap,
    getRatingMap,
    getReadSet,
    restoreFromIndexedDB,
    syncToIndexedDB
} from '@plugins/list-reading-status/lrs-storage';

let gm: Map<string, string>;
let idbStore: Map<string, unknown>;
let warn: ReturnType<typeof vi.fn>;
let openSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
    gm = new Map();
    idbStore = new Map();
    warn = vi.fn();
    openSpy = vi.fn(() => {
        throw new Error('不应直接调用 indexedDB.open');
    });
    vi.stubGlobal('indexedDB', { open: openSpy });
    vi.stubGlobal('clog', { warn, error: vi.fn(), log: vi.fn() });
    vi.stubGlobal('GM_getValue', vi.fn((key: string) => gm.get(key)));
    vi.stubGlobal('GM_setValue', vi.fn((key: string, value: string) => gm.set(key, value)));
    vi.stubGlobal('storageManager', {
        getAppData: vi.fn(async (key: string) => idbStore.get(key) ?? null),
        setAppData: vi.fn(async (key: string, value: unknown) => {
            idbStore.set(key, value);
            return value;
        })
    });
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('lrs-storage 备份统一走 storageManager', () => {
    it('syncToIndexedDB 写入 storageManager.setAppData 且不直开 indexedDB', async () => {
        gm.set(STORAGE_KEY, JSON.stringify(['list-1']));
        gm.set(RATING_STORAGE_KEY, JSON.stringify({ 'list-1': 5 }));
        gm.set(LAST_URI_KEY, JSON.stringify({ 'list-1': { path: '/lists/1', timestamp: 100 } }));

        syncToIndexedDB();
        await Promise.resolve();

        expect(openSpy).not.toHaveBeenCalled();
        expect(idbStore.get('listReadingStatus_data')).toMatchObject({
            readingStatus: ['list-1'],
            ratings: { 'list-1': 5 },
            lastUris: { 'list-1': { path: '/lists/1', timestamp: 100 } }
        });
    });

    it('restoreFromIndexedDB 缺少 readingStatus 时仍可恢复 ratings 与 lastUris，不丢数据', async () => {
        idbStore.set('listReadingStatus_data', {
            ratings: { 'list-2': 4 },
            lastUris: { 'list-2': { path: '/lists/2', timestamp: 200 } }
        });

        const restored = await restoreFromIndexedDB();

        expect(restored).toBe(true);
        expect(openSpy).not.toHaveBeenCalled();
        expect(getReadSet().size).toBe(0);
        expect(getRatingMap()).toEqual({ 'list-2': 4 });
        expect(getLastUriMap()).toEqual({ 'list-2': { path: '/lists/2', timestamp: 200 } });
    });

    it('写入失败时记录 clog.warn 而非静默吞掉', async () => {
        vi.stubGlobal('storageManager', {
            getAppData: vi.fn(async () => {
                throw new Error('IDB 不可用');
            }),
            setAppData: vi.fn(async () => {
                throw new Error('配额已满');
            })
        });

        syncToIndexedDB();
        await Promise.resolve();
        await Promise.resolve();
        const restored = await restoreFromIndexedDB();

        expect(restored).toBe(false);
        expect(warn).toHaveBeenCalledTimes(2);
    });
});
