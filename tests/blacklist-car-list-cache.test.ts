// @vitest-environment jsdom
/**
 * 黑名单番号清单写穿缓存回归（doc/81 P1-04）。
 *
 * 背景：`batchSaveBlacklistCarList` / `removeBlacklistCarList` 会经
 * `getBlacklistCarList` 读取整表后整体落库；写入时只广播缓存失效（其他标签页
 * 生效），却不清、不回写本页 `sm.cache_filter_actor_actress_car_list`。
 * 于是同页连续两次批量写都基于首次读到的旧快照，后一次覆盖前一次：
 * - 先存 A 再存 B → A 被覆盖丢失；
 * - 先删 s1 再删 s2 → s1 的记录复活。
 *
 * 用例直接断言**落库结果**，修复被回退时必然失败。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FILTER_ACTION } from '@constants/status';
import { featureFlags } from '@platform/runtime/feature-flags';
import {
    batchSaveBlacklistCarList,
    removeBlacklistCarList
} from '@platform/storage/blacklist-car-list-ops';
import type { StorageManager } from '@platform/storage/storage-manager';

const KEY = 'blacklist_car_list';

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

/** 只实现被测操作所需的字段（forage / 键名 / 缓存槽 / 关联清理）。 */
function createSm(forage: FakeForage): StorageManager {
    return {
        forage,
        blacklist_car_list_key: KEY,
        cache_filter_actor_actress_car_list: null,
        removeNewVideoList: vi.fn(async (): Promise<void> => {})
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
    (window as unknown as Record<string, unknown>).cleanCache_filter_actor_actress_car_list =
        vi.fn();
    // P1-04 的复现前提：关闭深拷贝，缓存以引用形式共享，写路径必须显式回写
    featureFlags.storageCacheDeepCopy = false;
});

afterEach(() => {
    featureFlags.storageCacheDeepCopy = true;
});

describe('黑名单番号批量写回写缓存（doc/81 P1-04）', () => {
    it('连续两次 batchSave 互不覆盖：OLD / A / B 同时落库', async () => {
        const forage = new FakeForage();
        forage.seed(KEY, [
            { carNum: 'OLD', url: 'https://javdb.com/v/old', status: 'filter' }
        ]);
        const sm = createSm(forage);

        await batchSaveBlacklistCarList(sm, [
            {
                carNum: 'A',
                url: 'https://javdb.com/v/a',
                actionType: FILTER_ACTION
            }
        ]);
        // 旧实现此处基于首次读取的旧缓存（只有 OLD），整体落库后 A 丢失
        await batchSaveBlacklistCarList(sm, [
            {
                carNum: 'B',
                url: 'https://javdb.com/v/b',
                actionType: FILTER_ACTION
            }
        ]);

        const rows = await forage.snapshot<Array<{ carNum: string }>>(KEY);
        expect(rows.map((row) => row.carNum).sort()).toEqual(['A', 'B', 'OLD']);
    });

    it('连续两次按演员移除：先删的 s1 不会在第二次调用中复活', async () => {
        const forage = new FakeForage();
        forage.seed(KEY, [
            { carNum: 'A', url: 'https://javdb.com/v/a', status: 'filter', starId: 's1' },
            { carNum: 'B', url: 'https://javdb.com/v/b', status: 'filter', starId: 's2' }
        ]);
        const sm = createSm(forage);

        await removeBlacklistCarList(sm, 's1');
        // 旧实现此处基于首次读取的旧缓存（仍含 s1），落库后 s1 复活
        await removeBlacklistCarList(sm, 's2');

        const rows = await forage.snapshot<unknown[]>(KEY);
        expect(rows).toEqual([]);
    });
});
