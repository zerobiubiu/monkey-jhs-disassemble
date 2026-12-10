// @vitest-environment jsdom
/**
 * 本地番号删除主键口径（doc/81 P1-16）。
 *
 * upsert 走 normalizeLocalRecord（主键大写）；删除旧实现只 trim 不 upper，
 * 小写番号永远删不掉，但消费侧仍推进修订号 → 记录永久残留且不再重试。
 * jsdom 30 无 IndexedDB，这里用最小 fake 精确记录 delete(key) 的实参。
 */
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';

import { deleteLocalCars } from '@plugins/car-status-sync/car-status-db';

interface FakeTx {
    objectStore: () => { delete: (key: string) => void };
    oncomplete?: () => void;
    onerror?: () => void;
    error?: Error;
}

function installFakeIndexedDB(options: { fail?: boolean } = {}): {
    deleted: string[];
    close: Mock;
} {
    const deleted: string[] = [];
    const close = vi.fn();

    const db = {
        transaction: vi.fn((): FakeTx => {
            const tx: FakeTx = {
                objectStore: () => ({
                    delete: (key: string): void => {
                        deleted.push(key);
                    }
                })
            };
            // 事务回调由调用方在同步执行完 delete 后挂上；微任务触发时已就绪。
            queueMicrotask(() => {
                if (options.fail) {
                    tx.error = new Error('tx boom');
                    tx.onerror?.();
                } else {
                    tx.oncomplete?.();
                }
            });
            return tx;
        }),
        close
    };

    const request = {
        result: db,
        error: null,
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onblocked: null as (() => void) | null,
        onupgradeneeded: null as (() => void) | null
    };
    queueMicrotask(() => request.onsuccess?.());

    vi.stubGlobal('indexedDB', { open: vi.fn(() => request) });
    return { deleted, close };
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('deleteLocalCars 主键口径', () => {
    it('小写/带空白番号按 upper 主键删除', async () => {
        const { deleted, close } = installFakeIndexedDB();
        await deleteLocalCars(['abc-1', '  xyz-2  ', '']);

        expect(deleted).toEqual(['ABC-1', 'XYZ-2']);
        expect(close).toHaveBeenCalledTimes(1);
    });

    it('删除事务失败必须 reject，不能静默推进修订号', async () => {
        installFakeIndexedDB({ fail: true });
        await expect(deleteLocalCars(['abc-1'])).rejects.toThrow('tx boom');
    });

    it('空数组直接返回，不打开数据库', async () => {
        const open = vi.fn();
        vi.stubGlobal('indexedDB', { open });
        await deleteLocalCars([]);
        expect(open).not.toHaveBeenCalled();
    });
});
