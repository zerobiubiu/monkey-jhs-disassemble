/**
 * 编号清单整理 —— 续传计划签名回归测试（doc/81 P1-12）。
 *
 * 锁定的旧行为：续传时把旧日志的 nextIndex 直接套在重新生成的计划上，
 * 计划数量/顺序/归属变化后仍照旧执行 → 漏搬/错搬，且最终仍报「完成」。
 * 现在续传必须先通过 computePlanSignature 一致性校验，不一致立即中止且不发写入。
 *
 * 用 vi.mock 隔离 VLT 网络层与持久化日志，只测「续传门禁 + 签名纯函数」。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { computePlanSignature, executeCompactionPlan } from '@plugins/list-reflow/lr-execute';
import type { CompactionPlan, ReflowMove } from '@plugins/list-reflow/domain/lr-types';
import type { JournalEntry } from '@plugins/list-reflow/lr-journal';
import { loadJournal } from '@plugins/list-reflow/lr-journal';
import {
    fetchAuthoritativeCheckboxState,
    postJavdbListMutation
} from '@plugins/video-lists-tag/video-lists-tag.contract';

vi.mock('@plugins/video-lists-tag/video-lists-tag.contract', () => ({
    postJavdbListMutation: vi.fn(),
    fetchAuthoritativeCheckboxState: vi.fn(),
    applyServerAssociationChanges: vi.fn(async () => ({ applied: [], skipped: 0 }))
}));

vi.mock('@plugins/list-reflow/lr-journal', () => ({
    appendRollback: vi.fn(),
    clearJournal: vi.fn(),
    createSessionId: vi.fn(() => 'new-session'),
    loadJournal: vi.fn(() => null),
    loadRollback: vi.fn(() => []),
    saveJournal: vi.fn()
}));

const mockPost = vi.mocked(postJavdbListMutation);
const mockAuth = vi.mocked(fetchAuthoritativeCheckboxState);
const mockLoadJournal = vi.mocked(loadJournal);

/** 构造仅用于签名/执行的最小计划对象。 */
function makePlan(moves: ReflowMove[], base = 'x'): CompactionPlan {
    return {
        base,
        totalUnique: 0,
        duplicateCount: 0,
        duplicates: [],
        targets: [],
        moves,
        addCount: 0,
        removeCount: 0,
        overflow: []
    };
}

/** 两条搬运的基准计划（续传场景：startIndex=1 只跑第二条）。 */
const TWO_MOVES: ReflowMove[] = [
    { videoId: 'v1', addTo: 'B', removeFrom: ['A'] },
    { videoId: 'v2', addTo: 'B', removeFrom: ['A'] }
];

/** 构造旧日志条目（默认签名与当前计划不一致）。 */
function makeJournal(overrides: Partial<JournalEntry> = {}): JournalEntry {
    return {
        sessionId: 's',
        base: 'x',
        totalMoves: TWO_MOVES.length,
        planSignature: 'stale',
        nextIndex: 1,
        completed: 0,
        failed: 0,
        createdAt: 0,
        updatedAt: 0,
        status: 'paused',
        ...overrides
    };
}

const run = (
    plan: CompactionPlan,
    options: { startIndex?: number; sessionId?: string } = {}
) =>
    executeCompactionPlan(plan, {
        startIndex: options.startIndex ?? 0,
        count: 10,
        interval: 0,
        signal: { aborted: false },
        ...(options.sessionId === undefined ? {} : { sessionId: options.sessionId })
    });

beforeEach(() => {
    mockPost.mockReset();
    mockAuth.mockReset();
    mockLoadJournal.mockReset();
    mockLoadJournal.mockReturnValue(null);
});

describe('续传计划签名门禁（P1-12）', () => {
    it('旧日志签名与当前计划不一致 → 中止、报「已变化」且不发任何写入', async () => {
        mockPost.mockResolvedValue({ kind: 'confirmed', message: 'ok' });
        mockLoadJournal.mockReturnValue(makeJournal({ planSignature: 'stale', nextIndex: 1 }));

        const result = await run(makePlan(TWO_MOVES), { startIndex: 1, sessionId: 's' });

        expect(result.status).toBe('aborted');
        expect(result.completed).toBe(0);
        expect(result.failed).toBe(0);
        expect(result.nextIndex).toBe(1);
        expect(result.errors[0]).toContain('已变化');
        // 旧实现直接执行：会调用 add B / remove A，最终 status='done'。
        expect(mockPost).not.toHaveBeenCalled();
        expect(mockAuth).not.toHaveBeenCalled();
    });

    it('签名一致 → 从旧 nextIndex 正常续传', async () => {
        mockPost.mockResolvedValue({ kind: 'confirmed', message: 'ok' });
        const plan = makePlan(TWO_MOVES);
        mockLoadJournal.mockReturnValue(
            makeJournal({ planSignature: computePlanSignature(plan) })
        );

        const result = await run(plan, { startIndex: 1, sessionId: 's' });

        expect(result.status).toBe('done');
        expect(result.completed).toBe(1);
        expect(mockPost.mock.calls).toEqual([
            ['v2', 'B', true],
            ['v2', 'A', false]
        ]);
    });

    it('旧日志没有 planSignature → 按历史行为放行（向后兼容）', async () => {
        mockPost.mockResolvedValue({ kind: 'confirmed', message: 'ok' });
        mockLoadJournal.mockReturnValue(makeJournal({ planSignature: undefined }));

        const result = await run(makePlan(TWO_MOVES), { startIndex: 1, sessionId: 's' });

        expect(result.status).toBe('done');
        expect(result.completed).toBe(1);
        expect(mockPost.mock.calls).toEqual([
            ['v2', 'B', true],
            ['v2', 'A', false]
        ]);
    });

    it('新执行（无 sessionId）不受残留旧日志影响', async () => {
        mockPost.mockResolvedValue({ kind: 'confirmed', message: 'ok' });
        mockLoadJournal.mockReturnValue(makeJournal({ planSignature: 'stale' }));

        const result = await run(makePlan(TWO_MOVES), { startIndex: 1 });

        expect(result.status).toBe('done');
        expect(result.completed).toBe(1);
        expect(mockPost).toHaveBeenCalledTimes(2);
    });
});

describe('computePlanSignature（P1-12 纯签名）', () => {
    it('同一计划重复计算结果稳定', () => {
        const a = makePlan([
            { videoId: 'v1', addTo: 'B', removeFrom: ['A'] },
            { videoId: 'v2', addTo: 'C', removeFrom: ['A'] }
        ]);
        const b = makePlan([
            { videoId: 'v1', addTo: 'B', removeFrom: ['A'] },
            { videoId: 'v2', addTo: 'C', removeFrom: ['A'] }
        ]);
        expect(computePlanSignature(a)).toBe(computePlanSignature(b));
        expect(computePlanSignature(a)).toBe(computePlanSignature(a));
    });

    it('对调两个 move 的顺序 → 签名变化', () => {
        const original = makePlan([
            { videoId: 'v1', addTo: 'B', removeFrom: ['A'] },
            { videoId: 'v2', addTo: 'C', removeFrom: ['A'] }
        ]);
        const swapped = makePlan([
            { videoId: 'v2', addTo: 'C', removeFrom: ['A'] },
            { videoId: 'v1', addTo: 'B', removeFrom: ['A'] }
        ]);
        expect(computePlanSignature(swapped)).not.toBe(computePlanSignature(original));
    });

    it('改 base → 签名变化', () => {
        const moves: ReflowMove[] = [{ videoId: 'v1', addTo: 'B', removeFrom: ['A'] }];
        expect(computePlanSignature(makePlan(moves, 'group-a'))).not.toBe(
            computePlanSignature(makePlan(moves, 'group-b'))
        );
    });

    it('改 addTo → 签名变化', () => {
        const plan = makePlan([{ videoId: 'v1', addTo: 'B', removeFrom: ['A'] }]);
        const changed = makePlan([{ videoId: 'v1', addTo: 'Z', removeFrom: ['A'] }]);
        expect(computePlanSignature(changed)).not.toBe(computePlanSignature(plan));
    });

    it('改 removeFrom → 签名变化', () => {
        const plan = makePlan([{ videoId: 'v1', addTo: 'B', removeFrom: ['A'] }]);
        const changed = makePlan([{ videoId: 'v1', addTo: 'B', removeFrom: ['A', 'C'] }]);
        expect(computePlanSignature(changed)).not.toBe(computePlanSignature(plan));
    });
});
