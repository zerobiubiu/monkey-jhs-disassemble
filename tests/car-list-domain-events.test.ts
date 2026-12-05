// @vitest-environment jsdom
/**
 * car_list 领域事件多播契约（规范 5.7「双事件通道」的进程内一侧）。
 *
 * 背景：`StorageManager` 历史上只有**单槽回调** `carListChangeCallback`，由
 * `CarListReaderPlugin` 独占。L3 要求领域事件「提交后进程内分发」且允许同一事实
 * 有多个消费者，故改为监听器集合。本套件锁住四条不变量：
 *
 * 1. **提交后分发**：事件在 `forage.setItem` 成功之后才发出（写入失败不发）；
 * 2. **多播**：所有监听器都收到同一事件，取消订阅后不再收到；
 * 3. **隔离**：单个监听器抛错不影响写入结果，也不阻断其余监听器；
 * 4. **可去重**：事件携带 `eventId` / `occurredAt` / `revision`。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FAVORITE_ACTION } from '@constants/status';
import { StorageManager } from '@platform/storage/storage-manager';
import { storageRevision } from '@platform/storage/storage-revision';

/** localforage 替身（沿用 tests/ 既有约定）。 */
class FakeForage {
    store = new Map<string, unknown>();
    /** 记录 setItem 的调用顺序，用于断言「提交后分发」。 */
    writes = 0;

    async getItem(key: string): Promise<unknown> {
        return this.store.has(key) ? this.store.get(key) : null;
    }

    async setItem(key: string, value: unknown): Promise<void> {
        this.writes++;
        this.store.set(key, value);
    }

    async removeItem(key: string): Promise<void> {
        this.store.delete(key);
    }
}

const CAR_LIST_KEY = 'car_list';

// car_list-ops 依赖运行时全局（utils.getNowStr / copyObj、Toastify、show）
(globalThis as unknown as Record<string, unknown>).utils = {
    getNowStr: (): string => '2026-12-05 12:00:00',
    copyObj: (value: unknown): unknown => structuredClone(value)
};
(globalThis as unknown as Record<string, unknown>).Toastify = (): { showToast: () => void } => ({
    showToast: (): void => {}
});
(globalThis as unknown as Record<string, unknown>).show = {
    ok: (): void => {},
    error: (): void => {},
    info: (): void => {}
};

function setup(): { sm: StorageManager; forage: FakeForage } {
    StorageManager.__resetForTesting();
    const forage = new FakeForage();
    const sm = new StorageManager(forage);
    return { sm, forage };
}

beforeEach(() => {
    StorageManager.__resetForTesting();
    vi.stubGlobal('clog', { log: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() });
});

afterEach(() => {
    vi.unstubAllGlobals();
    StorageManager.__resetForTesting();
});

describe('car_list 领域事件多播', () => {
    it('写入成功后分发，事件带 eventId / occurredAt / revision', async () => {
        const { sm, forage } = setup();
        const received: Array<Record<string, unknown>> = [];
        sm.addCarListChangeListener((e) => received.push(e as unknown as Record<string, unknown>));

        const writesBefore = forage.writes;
        await sm.saveCar({ carNum: 'ABC-1', url: 'https://javdb.com/v/1', actionType: FAVORITE_ACTION });

        expect(forage.writes).toBeGreaterThan(writesBefore); // 已提交
        expect(received).toHaveLength(1);
        expect(received[0].action).toBe('upsert');
        expect(typeof received[0].eventId).toBe('string');
        expect(String(received[0].eventId).length).toBeGreaterThan(0);
        expect(typeof received[0].occurredAt).toBe('number');
        expect(typeof received[0].revision).toBe('number');
        expect(received[0].revision).toBe(storageRevision.current);
    });

    it('多个监听器都收到同一事件；取消订阅后不再收到', async () => {
        const { sm } = setup();
        const a = vi.fn();
        const b = vi.fn();
        const unsubscribe = sm.addCarListChangeListener(b);
        sm.addCarListChangeListener(a);

        await sm.saveCar({ carNum: 'ABC-1', url: 'https://javdb.com/v/x', actionType: FAVORITE_ACTION });
        expect(a).toHaveBeenCalledTimes(1);
        expect(b).toHaveBeenCalledTimes(1);

        unsubscribe();
        await sm.saveCar({ carNum: 'ABC-2', url: 'https://javdb.com/v/x', actionType: FAVORITE_ACTION });
        expect(a).toHaveBeenCalledTimes(2);
        expect(b).toHaveBeenCalledTimes(1); // 已取消
    });

    it('单个监听器抛错被隔离：写入成功、其余监听器仍收到', async () => {
        const { sm } = setup();
        const broken = vi.fn(() => {
            throw new Error('监听器故障');
        });
        const healthy = vi.fn();
        sm.addCarListChangeListener(broken);
        sm.addCarListChangeListener(healthy);

        await expect(
            sm.saveCar({ carNum: 'ABC-1', url: 'https://javdb.com/v/x', actionType: FAVORITE_ACTION })
        ).resolves.toBeUndefined();

        expect(broken).toHaveBeenCalledTimes(1);
        expect(healthy).toHaveBeenCalledTimes(1);
        expect(await sm.getCar('ABC-1')).toBeTruthy();
        // 故障被记录而非静默
        expect((globalThis as unknown as { clog: { error: ReturnType<typeof vi.fn> } }).clog.error)
            .toHaveBeenCalled();
    });

    it('删除路径同样分发 delete 事件', async () => {
        const { sm } = setup();
        await sm.saveCar({ carNum: 'ABC-1', url: 'https://javdb.com/v/x', actionType: FAVORITE_ACTION });
        const received: Array<{ action: string; deletes?: string[] }> = [];
        sm.addCarListChangeListener((e) => received.push(e));

        await sm.removeCar('ABC-1');

        expect(received).toHaveLength(1);
        expect(received[0].action).toBe('delete');
        expect(received[0].deletes).toEqual(['ABC-1']);
    });

    it('setCarListChangeCallback 兼容旧 API：清空既有监听器', async () => {
        const { sm } = setup();
        const oldListener = vi.fn();
        const legacy = vi.fn();
        sm.addCarListChangeListener(oldListener);
        sm.setCarListChangeCallback(legacy);

        await sm.saveCar({ carNum: 'ABC-1', url: 'https://javdb.com/v/x', actionType: FAVORITE_ACTION });

        expect(oldListener).not.toHaveBeenCalled();
        expect(legacy).toHaveBeenCalledTimes(1);
    });
});

describe('存储修订号单调性（乐观并发基础）', () => {
    it('每次数据写入后修订号严格递增', async () => {
        const { sm } = setup();
        const revisions: number[] = [];
        sm.addCarListChangeListener((e) => revisions.push(e.revision ?? -1));

        await sm.saveCar({ carNum: 'ABC-1', url: 'https://javdb.com/v/x', actionType: FAVORITE_ACTION });
        await sm.saveCar({ carNum: 'ABC-2', url: 'https://javdb.com/v/x', actionType: FAVORITE_ACTION });

        expect(revisions).toHaveLength(2);
        expect(revisions[1]).toBeGreaterThan(revisions[0]);
    });
});