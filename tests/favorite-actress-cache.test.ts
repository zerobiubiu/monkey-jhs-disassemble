// @vitest-environment jsdom
/**
 * 收藏演员写穿缓存回归（doc/81 P1-03）。
 *
 * 背景：读路径 `getFavoriteActressList` 在 `storageCacheDeepCopy` 下会把
 * IndexedDB 快照留在 `sm.cacheFavoriteActressList`；若写路径只落库、不回写
 * 缓存，同页的第二次「读改写」会基于旧快照整体覆盖数据库：
 * - 先改名再补头像 → 头像调用读到旧缓存，把名字回退；
 * - 先移除番号 X 再移除 Y → 第二次把 X 复活。
 *
 * 用例直接断言**落库结果**（绕开缓存读 forage），修复被回退时必然失败。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { featureFlags } from '@platform/runtime/feature-flags';
import type { FavoriteActress } from '@platform/storage/favorite-actress-ops';
import {
    removeNewVideoList,
    updateFavoriteActress
} from '@platform/storage/favorite-actress-ops';
import type { StorageManager } from '@platform/storage/storage-manager';

const KEY = 'favorite_actresses';

/** localforage 替身：读写都做结构化克隆，模拟 IndexedDB 的序列化边界。 */
class FakeForage {
    private store = new Map<string, unknown>();

    seed(key: string, value: unknown): void {
        this.store.set(key, structuredClone(value));
    }

    async getItem(key: string): Promise<unknown> {
        return this.store.has(key) ? structuredClone(this.store.get(key)) : null;
    }

    async setItem(key: string, value: unknown): Promise<void> {
        this.store.set(key, structuredClone(value));
    }

    /** 直接读数据库快照，绕过 StorageManager 缓存。 */
    async snapshot<T>(key: string): Promise<T> {
        return structuredClone(this.store.get(key)) as T;
    }
}

/** 只实现被测操作所需的字段（forage / 键名 / 缓存槽）。 */
function createSm(forage: FakeForage): StorageManager {
    return {
        forage,
        favorite_actresses_key: KEY,
        cacheFavoriteActressList: null
    } as unknown as StorageManager;
}

beforeEach(() => {
    (globalThis as unknown as Record<string, unknown>).utils = {
        copyObj: (value: unknown): unknown => structuredClone(value),
        getNowStr: (): string => '2026-12-10 00:00:00'
    };
    (globalThis as unknown as Record<string, unknown>).clog = {
        log: vi.fn(),
        warn: vi.fn(),
        error: vi.fn()
    };
    featureFlags.storageCacheDeepCopy = true;
});

afterEach(() => {
    featureFlags.storageCacheDeepCopy = true;
});

describe('收藏演员写路径回写缓存（doc/81 P1-03）', () => {
    it('先改名再补头像：第二次更新不会把 name 回退到旧缓存', async () => {
        const forage = new FakeForage();
        forage.seed(KEY, [{ starId: '1', name: 'A' }]);
        const sm = createSm(forage);

        await updateFavoriteActress(sm, { starId: '1', name: 'A2' });
        // 旧实现此处读到第一次读留下的旧缓存（name=A），整体落库后名字回退
        await updateFavoriteActress(sm, {
            starId: '1',
            avatar: 'https://x'
        } as FavoriteActress);

        const rows = await forage.snapshot<FavoriteActress[]>(KEY);
        expect(rows).toHaveLength(1);
        expect(rows[0].name).toBe('A2');
        expect(rows[0].avatar).toBe('https://x');
    });

    it('连续移除两个新作品番号：先移除的 X 不会被第二次调用复活', async () => {
        const forage = new FakeForage();
        forage.seed(KEY, [
            { starId: '1', name: 'A', newVideoList: ['X'] },
            { starId: '2', name: 'B', newVideoList: ['Y'] }
        ]);
        const sm = createSm(forage);

        await removeNewVideoList(sm, ['X']);
        // 旧实现此处基于首次读取的旧缓存（仍含 X），落库后 X 复活
        await removeNewVideoList(sm, ['Y']);

        const rows = await forage.snapshot<FavoriteActress[]>(KEY);
        expect(rows).toHaveLength(2);
        expect(rows[0].newVideoList).toEqual([]);
        expect(rows[1].newVideoList).toEqual([]);
    });
});
