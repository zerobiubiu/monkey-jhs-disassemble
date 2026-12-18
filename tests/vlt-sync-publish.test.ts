/**
 * JavDB 清单跨站快照发布侧回归：
 * - 小键修订号 `jhs_vlt_lists_snapshot_rev` 优先门控，避免发布前回读整包快照；
 * - 旧版本无小键时回退读取整包修订号并写入小键兼容。
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    GM_KEY_VLT_SYNC_CONTENT_HASH,
    GM_KEY_VLT_SYNC_DATA,
    GM_KEY_VLT_SYNC_LAST_TS,
    GM_KEY_VLT_SYNC_SNAPSHOT_REV,
    migrateLegacyVltMetaKeys,
    publishVltSnapshot,
    __resetVltPublisherForTest
} from '@plugins/car-status-sync/vlt-sync-protocol';

const gm = new Map<string, unknown>();

const emptySnapshot = async (): Promise<{ inventory: Record<string, never>; movieInventory: Record<string, boolean> }> => ({
    inventory: {},
    movieInventory: {}
});

beforeEach(() => {
    gm.clear();
    (globalThis as unknown as Record<string, unknown>).GM_getValue = (key: string, fallback?: unknown): unknown =>
        gm.has(key) ? gm.get(key) : fallback;
    (globalThis as unknown as Record<string, unknown>).GM_setValue = (key: string, value: unknown): void => {
        gm.set(key, value);
    };
    __resetVltPublisherForTest();
});

afterEach(() => {
    delete (globalThis as unknown as Record<string, unknown>).GM_getValue;
    delete (globalThis as unknown as Record<string, unknown>).GM_setValue;
});

describe('publishVltSnapshot：小键修订号门控', () => {
    it('首次发布写全量载荷、小键修订号与时间戳', async () => {
        const result = await publishVltSnapshot(emptySnapshot);

        expect(result.ok).toBe(true);
        const payload = gm.get(GM_KEY_VLT_SYNC_DATA) as { revision: number };
        expect(payload.revision).toBe(result.revision);
        expect(gm.get(GM_KEY_VLT_SYNC_SNAPSHOT_REV)).toBe(result.revision);
        expect(typeof gm.get(GM_KEY_VLT_SYNC_LAST_TS)).toBe('number');
    });

    it('小键已记录更高修订号时拒绝覆盖且不回读整包载荷', async () => {
        const futureRevision = Date.now() + 10_000_000;
        gm.set(GM_KEY_VLT_SYNC_SNAPSHOT_REV, futureRevision);

        const result = await publishVltSnapshot(emptySnapshot);

        expect(result.ok).toBe(false);
        expect(result.reason).toBe('superseded');
        expect(gm.has(GM_KEY_VLT_SYNC_DATA)).toBe(false);
    });

    it('旧版本无小键时回退读取整包修订号、写入小键并拒绝旧发布', async () => {
        const futureRevision = Date.now() + 10_000_000;
        gm.set(GM_KEY_VLT_SYNC_DATA, { revision: futureRevision });

        const result = await publishVltSnapshot(emptySnapshot);

        expect(result.ok).toBe(false);
        expect(result.reason).toBe('superseded');
        expect(gm.get(GM_KEY_VLT_SYNC_SNAPSHOT_REV)).toBe(futureRevision);
    });
});

describe('publishVltSnapshot：内容未变化去重', () => {
    const nonEmptySnapshot = async (): Promise<{
        inventory: Record<string, { listId: string; name: string; url: string; count: number; style: null }>;
        movieInventory: Record<string, boolean>;
    }> => ({
        inventory: {
            L1: { listId: 'L1', name: '清单一', url: '/lists/L1', count: 1, style: null }
        },
        movieInventory: { 'ABC-001::L1': true }
    });

    it('内容未变化时跳过修订号分配与整包重写', async () => {
        const first = await publishVltSnapshot(nonEmptySnapshot);
        expect(first.ok).toBe(true);
        expect(first.unchanged).toBeUndefined();
        const payload = gm.get(GM_KEY_VLT_SYNC_DATA);
        const hash = gm.get(GM_KEY_VLT_SYNC_CONTENT_HASH);
        expect(typeof hash).toBe('string');

        const second = await publishVltSnapshot(nonEmptySnapshot);
        expect(second).toMatchObject({
            ok: true,
            unchanged: true,
            revision: first.revision
        });
        expect(gm.get(GM_KEY_VLT_SYNC_DATA)).toBe(payload);
        expect(gm.get(GM_KEY_VLT_SYNC_CONTENT_HASH)).toBe(hash);
        expect(gm.get(GM_KEY_VLT_SYNC_SNAPSHOT_REV)).toBe(first.revision);
    });

    it('force=true 显式手动同步：内容未变仍重新发布并递增修订号', async () => {
        const first = await publishVltSnapshot(nonEmptySnapshot);
        const second = await publishVltSnapshot(nonEmptySnapshot, { force: true });
        expect(second.ok).toBe(true);
        expect(second.unchanged).toBeUndefined();
        expect(second.revision).toBeGreaterThan(first.revision ?? 0);
        expect(gm.get(GM_KEY_VLT_SYNC_SNAPSHOT_REV)).toBe(second.revision);
    });

    it('相同内容但清单/关联键顺序不同：规范化指纹判定为未变化', async () => {
        const orderedA = async (): Promise<{
            inventory: Record<string, { listId: string; name: string; url: string; count: number; style: null }>;
            movieInventory: Record<string, boolean>;
        }> => ({
            inventory: {
                L1: { listId: 'L1', name: '清单一', url: '/lists/L1', count: 1, style: null },
                L2: { listId: 'L2', name: '清单二', url: '/lists/L2', count: 1, style: null }
            },
            movieInventory: { 'ABC-001::L1': true, 'ABC-002::L2': true }
        });
        const orderedB = async (): Promise<{
            inventory: Record<string, { listId: string; name: string; url: string; count: number; style: null }>;
            movieInventory: Record<string, boolean>;
        }> => ({
            inventory: {
                L2: { listId: 'L2', name: '清单二', url: '/lists/L2', count: 1, style: null },
                L1: { listId: 'L1', name: '清单一', url: '/lists/L1', count: 1, style: null }
            },
            movieInventory: { 'ABC-002::L2': true, 'ABC-001::L1': true }
        });
        const first = await publishVltSnapshot(orderedA);
        const second = await publishVltSnapshot(orderedB);
        expect(second).toMatchObject({
            ok: true,
            unchanged: true,
            revision: first.revision
        });
    });

    it('内容未变化跳过发布时仍刷新上次同步时间戳（避免 24h 兜底反复触发）', async () => {
        const first = await publishVltSnapshot(nonEmptySnapshot);
        gm.set(GM_KEY_VLT_SYNC_LAST_TS, 111);
        const second = await publishVltSnapshot(nonEmptySnapshot);
        expect(second).toMatchObject({ ok: true, unchanged: true, revision: first.revision });
        expect(gm.get(GM_KEY_VLT_SYNC_LAST_TS)).toBeGreaterThan(111);
    });

    it('内容变化时指纹变化并重新发布', async () => {
        const first = await publishVltSnapshot(emptySnapshot);
        const second = await publishVltSnapshot(nonEmptySnapshot);
        expect(second.ok).toBe(true);
        expect(second.unchanged).toBeUndefined();
        expect(second.revision).toBeGreaterThan(first.revision ?? 0);
        expect(second.listCount).toBe(1);
        expect(second.movieCount).toBe(1);
    });
});

describe('migrateLegacyVltMetaKeys：旧版整包快照自动迁移小键', () => {
    it('小键缺失时从旧整包回填修订号与时间戳，旧整包保留', () => {
        const legacy = {
            data: 'x',
            revision: 123,
            ts: 456,
            listCount: 0,
            movieCount: 0,
            ready: true
        };
        gm.set(GM_KEY_VLT_SYNC_DATA, legacy);

        migrateLegacyVltMetaKeys(999);

        expect(gm.get(GM_KEY_VLT_SYNC_SNAPSHOT_REV)).toBe(123);
        expect(gm.get(GM_KEY_VLT_SYNC_LAST_TS)).toBe(456);
        expect(gm.get(GM_KEY_VLT_SYNC_DATA)).toBe(legacy);
    });

    it('已有小键时不覆盖旧值', () => {
        gm.set(GM_KEY_VLT_SYNC_SNAPSHOT_REV, 1);
        gm.set(GM_KEY_VLT_SYNC_LAST_TS, 2);
        gm.set(GM_KEY_VLT_SYNC_DATA, { revision: 9, ts: 9 });

        migrateLegacyVltMetaKeys(999);

        expect(gm.get(GM_KEY_VLT_SYNC_SNAPSHOT_REV)).toBe(1);
        expect(gm.get(GM_KEY_VLT_SYNC_LAST_TS)).toBe(2);
    });
});
