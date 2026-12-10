/**
 * MissAV 增量消费的批量重渲染回归（doc/81 P1-15）。
 *
 * 背景：`consumeDeltaJournal` 逐条串行应用增量；旧实现每条 `applyDelta`
 * 都各自触发一次全页 `processAll`，N 条增量 = N 次全页扫描。现在批内统一
 * 传 `{ skipRender: true }`，仅在至少一条成功推进水位线后统一渲染一次。
 *
 * 测试替身刻意复刻真实 `applyDelta` 的渲染策略：未收到 skipRender 就立即
 * 渲染。这样「去掉 skipRender」或「去掉统一渲染」任一回归都会体现为次数错误。
 */
import { describe, expect, it, vi } from 'vitest';

import type {
    CarStatusDeltaPayload,
    CarStatusSyncKind
} from '@plugins/car-status-sync/domain/car-status-config';
import {
    consumeDeltaJournal,
    type ApplyDeltaOptions,
    type MissavConsumeHost
} from '@plugins/car-status-sync/missav-status-consume';

/** 构造一条合法的 upsert 增量。 */
function makeUpsert(revision: number, carNum: string): CarStatusDeltaPayload {
    return {
        action: 'upsert',
        items: [{ carNum, status: 'favorite', url_path: `/v/${carNum.toLowerCase()}` }],
        ts: revision,
        revision
    };
}

/**
 * 消费宿主替身。
 * @param failingCarNums 模拟 applyDelta 内部 catch 吞掉错误：不推进水位线、不渲染
 */
function createPlugin(failingCarNums: ReadonlySet<string> = new Set()) {
    const processAll = vi.fn(async (): Promise<void> => {});

    const applyDelta = vi.fn(
        async (delta: CarStatusDeltaPayload, options?: ApplyDeltaOptions): Promise<void> => {
            if (failingCarNums.has(delta.items[0].carNum)) {
                // 真实 applyDelta 在 catch 分支不调用 markApplied，水位线保持不变
                return;
            }
            const revision = delta.revision ?? delta.ts;
            plugin.lastAppliedRevision = Math.max(plugin.lastAppliedRevision, revision);
            plugin.lastAppliedKind = 'delta';
            // 真实实现：批量消费时由调用方统一渲染，否则逐条立即渲染
            if (!options?.skipRender) await processAll();
        }
    );

    const plugin = {
        lastAppliedRevision: 0,
        lastAppliedKind: null as CarStatusSyncKind | null,
        lastAppliedVltRevision: 0,
        consumeQueue: {
            enqueue: <T>(_key: string, task: () => Promise<T>): Promise<T> => task()
        },
        applyDelta,
        applyFull: vi.fn(async (): Promise<void> => {}),
        applyVltLists: vi.fn(async (): Promise<void> => {}),
        processAll
    } satisfies MissavConsumeHost;

    return { plugin, applyDelta, processAll };
}

describe('consumeDeltaJournal 批量应用后统一重渲染（doc/81 P1-15）', () => {
    it('一批乱序增量：逐条 skipRender 应用，processAll 恰好 1 次', async () => {
        const { plugin, applyDelta, processAll } = createPlugin();

        await consumeDeltaJournal(plugin, [
            makeUpsert(3, 'C-3'),
            makeUpsert(1, 'A-1'),
            makeUpsert(2, 'B-2')
        ]);

        expect(applyDelta).toHaveBeenCalledTimes(3);
        // 每条都必须带 skipRender，否则替身会按真实语义立即渲染
        for (const call of applyDelta.mock.calls) {
            expect(call[1]).toEqual({ skipRender: true });
        }
        // 乱序 journal 按修订号升序应用
        expect(applyDelta.mock.calls.map((call) => call[0].revision)).toEqual([1, 2, 3]);
        expect(processAll).toHaveBeenCalledTimes(1);
        expect(plugin.lastAppliedRevision).toBe(3);
    });

    it('空增量 / 非法载荷：不应用也不重渲染', async () => {
        const { plugin, applyDelta, processAll } = createPlugin();

        await consumeDeltaJournal(plugin, []);
        await consumeDeltaJournal(plugin, 'garbage');
        await consumeDeltaJournal(plugin, [makeUpsert(1, 'A-1'), { action: 'upsert', items: [], ts: 1 }]);

        // 第二条 journal 里的非法载荷在 readDeltaJournal 阶段被过滤；
        // 只有合法的那一条被应用
        expect(applyDelta).toHaveBeenCalledTimes(1);
        expect(processAll).toHaveBeenCalledTimes(1);
    });

    it('增量全部失败（水位线未前进）：不触发统一重渲染', async () => {
        const { plugin, processAll } = createPlugin(new Set(['FAIL-1']));

        await consumeDeltaJournal(plugin, [makeUpsert(1, 'FAIL-1')]);

        expect(plugin.lastAppliedRevision).toBe(0);
        expect(processAll).not.toHaveBeenCalled();
    });

    it('部分失败：成功条目仍让整批统一重渲染 1 次', async () => {
        const { plugin, processAll } = createPlugin(new Set(['FAIL-2']));

        await consumeDeltaJournal(plugin, [
            makeUpsert(1, 'OK-1'),
            makeUpsert(2, 'FAIL-2')
        ]);

        expect(plugin.lastAppliedRevision).toBe(1);
        expect(processAll).toHaveBeenCalledTimes(1);
    });
});
