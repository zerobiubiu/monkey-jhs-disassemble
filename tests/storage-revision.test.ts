/**
 * 存储修订号单调性（doc/81 P1-02）。
 *
 * 旧实现每会话从 0 计数：长寿命页面已到 5 时会丢弃新页面广播的 1。
 * 修复后修订号以毫秒时间戳为下限，跨会话/跨标签天然可比。
 * 现有 car-list-write-lock 的 `Δ≥2` 对旧实现同样成立，锁不住这条修复。
 */
import { describe, expect, it } from 'vitest';

import { StorageRevision } from '@platform/storage/storage-revision';

describe('StorageRevision 单调性', () => {
    it('新实例的首个修订号不小于当前毫秒时间戳', () => {
        const revision = new StorageRevision();
        const before = Date.now();
        const first = revision.increment();
        expect(first).toBeGreaterThanOrEqual(before);
    });

    it('同一毫秒内连续递增仍严格递增', () => {
        const revision = new StorageRevision();
        const first = revision.increment();
        const second = revision.increment();
        const third = revision.increment();
        expect(second).toBeGreaterThan(first);
        expect(third).toBeGreaterThan(second);
    });

    // 反例记录（不写成断言）：若长寿命页面在同一毫秒内连续写入超过墙钟推进，
    // 它的 current 会短暂超前于新页面的 Date.now()，"新会话必然更大"并不成立。
    // 正常写入频率下不会触发；这里只锁实际承诺的墙钟下限与同会话严格递增。
});
