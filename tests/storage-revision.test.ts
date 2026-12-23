/**
 * 存储修订号单调性（doc/81 P1-02）。
 *
 * 旧实现每会话从 0 计数：长寿命页面已到 5 时会丢弃新页面广播的 1。
 * 修复后修订号以毫秒时间戳为下限，跨会话/跨标签天然可比。
 * 现有 car-list-write-lock 的 `Δ≥2` 对旧实现同样成立，锁不住这条修复。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { StorageRevision } from '@platform/storage/storage-revision';

/** 模拟同源多标签页 BroadcastChannel 投递（不回送发送方自身）。 */
class FakeBroadcastChannel {
    static peers = new Map<string, Set<FakeBroadcastChannel>>();
    private listeners: Array<(event: MessageEvent) => void> = [];

    constructor(private readonly name: string) {
        let group = FakeBroadcastChannel.peers.get(name);
        if (!group) {
            group = new Set();
            FakeBroadcastChannel.peers.set(name, group);
        }
        group.add(this);
    }

    addEventListener(type: string, listener: (event: MessageEvent) => void): void {
        if (type === 'message') this.listeners.push(listener);
    }

    postMessage(data: unknown): void {
        const group = FakeBroadcastChannel.peers.get(this.name);
        if (!group) return;
        for (const peer of group) {
            if (peer === this) continue;
            for (const listener of peer.listeners) {
                listener({ data } as MessageEvent);
            }
        }
    }

    close(): void {
        FakeBroadcastChannel.peers.get(this.name)?.delete(this);
        this.listeners = [];
    }
}

afterEach(() => {
    FakeBroadcastChannel.peers.clear();
    vi.unstubAllGlobals();
});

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
});

describe('统一跨标签通知通道', () => {
    it('revision 与 settingsRevision 隔离广播，refresh 仅投递给远端且支持退订', () => {
        vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
        const sender = new StorageRevision();
        const receiver = new StorageRevision();
        sender.init();
        receiver.init();

        const dataChanges: number[] = [];
        const settingsChanges: number[] = [];
        const refreshes: number[] = [];
        const senderRefreshes: number[] = [];

        receiver.onRemoteChange((rev) => dataChanges.push(rev));
        receiver.onSettingsChange((rev) => settingsChanges.push(rev));
        const unsubRefresh = receiver.onRefresh(() => refreshes.push(1));
        sender.onRefresh(() => senderRefreshes.push(1));

        sender.increment();
        expect(dataChanges).toHaveLength(1);
        expect(settingsChanges).toHaveLength(0);

        sender.incrementSettings();
        expect(dataChanges).toHaveLength(1);
        expect(settingsChanges).toHaveLength(1);

        sender.notifyRefresh();
        expect(refreshes).toHaveLength(1);
        expect(senderRefreshes).toHaveLength(0);

        unsubRefresh();
        sender.notifyRefresh();
        expect(refreshes).toHaveLength(1);

        sender.destroy();
        receiver.destroy();
    });
});
