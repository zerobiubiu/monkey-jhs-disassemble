/**
 * 编号清单整理 —— 撤销按服务端回执结算回归测试（doc/81 P1-13）。
 *
 * 锁定的旧行为：undoSession 丢弃 postJavdbListMutation 的 rejected/unknown 返回，
 * 无论加回来源是否成功都继续移除目标并 undone++ → 会话失效或源清单满员时虚报「撤销完成」。
 * 现在每一步必须按回执结算：rejected 直接 fail；unknown 必须权威回查确认。
 *
 * 用 vi.mock 隔离 VLT 网络层与回滚日志，单条回滚记录 {addedTo:'B', removedFrom:['A']}。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { undoSession } from '@plugins/list-reflow/lr-execute';
import type { RollbackEntry } from '@plugins/list-reflow/lr-journal';
import { loadRollback } from '@plugins/list-reflow/lr-journal';
import {
    applyServerAssociationChanges,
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
const mockApply = vi.mocked(applyServerAssociationChanges);
const mockLoadRollback = vi.mocked(loadRollback);

const ENTRY: RollbackEntry = { videoId: 'v1', addedTo: 'B', removedFrom: ['A'] };

const run = () =>
    undoSession('s', { interval: 0, signal: { aborted: false } });

/** 所有 kind 都返回同一结果的假服务端（add/remove 同款）。 */
const always = (kind: 'confirmed' | 'rejected' | 'unknown', message = 'msg') =>
    mockPost.mockResolvedValue({ kind, message });

beforeEach(() => {
    mockPost.mockReset();
    mockAuth.mockReset();
    mockApply.mockReset();
    mockApply.mockResolvedValue({ applied: [], skipped: 0 });
    mockLoadRollback.mockReset();
    mockLoadRollback.mockReturnValue([ENTRY]);
});

describe('undoSession 回执结算（P1-13）', () => {
    it('加回来源被拒 → failed，且不再移出目标', async () => {
        always('rejected', '清单已满');

        const result = await run();

        expect(result.undone).toBe(0);
        expect(result.failed).toBe(1);
        expect(result.errors[0]).toContain('加回来源被拒');
        // 旧实现忽略 rejected：会继续 remove B 并 undone++。
        expect(mockPost.mock.calls).toEqual([['v1', 'A', true]]);
    });

    it('加回来源 unknown 且权威回查失败（null）→ failed，不当作已加回', async () => {
        always('unknown');
        mockAuth.mockResolvedValue(null);

        const result = await run();

        expect(result.undone).toBe(0);
        expect(result.failed).toBe(1);
        expect(result.errors[0]).toContain('加回来源未确认');
        expect(mockAuth).toHaveBeenCalledWith('v1', 'A');
        expect(mockPost.mock.calls).toEqual([['v1', 'A', true]]);
    });

    it('加回来源 unknown 但权威回查确认已加回 → 继续移出目标并计入 undone', async () => {
        mockPost.mockImplementation(async (_videoId, _listId, checked) =>
            checked ? { kind: 'unknown', message: '?' } : { kind: 'confirmed', message: 'ok' }
        );
        mockAuth.mockResolvedValue({ checked: true, count: 1, name: 'A' });

        const result = await run();

        expect(result.undone).toBe(1);
        expect(result.failed).toBe(0);
        expect(mockPost.mock.calls).toEqual([
            ['v1', 'A', true],
            ['v1', 'B', false]
        ]);
    });

    it('移出目标被拒 → failed，不虚报撤销完成', async () => {
        mockPost.mockImplementation(async (_videoId, _listId, checked) =>
            checked
                ? { kind: 'confirmed', message: 'ok' }
                : { kind: 'rejected', message: '清单已满' }
        );

        const result = await run();

        expect(result.undone).toBe(0);
        expect(result.failed).toBe(1);
        expect(result.errors[0]).toContain('移出目标被拒');
        expect(mockPost.mock.calls).toEqual([
            ['v1', 'A', true],
            ['v1', 'B', false]
        ]);
    });

    it('移出目标 unknown 且权威回查仍勾选 → failed', async () => {
        mockPost.mockImplementation(async (_videoId, _listId, checked) =>
            checked ? { kind: 'confirmed', message: 'ok' } : { kind: 'unknown', message: '?' }
        );
        mockAuth.mockResolvedValue({ checked: true, count: 1, name: 'B' });

        const result = await run();

        expect(result.undone).toBe(0);
        expect(result.failed).toBe(1);
        expect(result.errors[0]).toContain('移出目标未确认');
        expect(mockAuth).toHaveBeenCalledWith('v1', 'B');
    });

    it('全部 confirmed → undone=1', async () => {
        always('confirmed');

        const result = await run();

        expect(result).toEqual({ undone: 1, failed: 0, errors: [] });
        expect(mockPost.mock.calls).toEqual([
            ['v1', 'A', true],
            ['v1', 'B', false]
        ]);
    });

    it('撤销确认后同步本地镜像（先加回来源、再移出目标）', async () => {
        always('confirmed');
        mockLoadRollback.mockReturnValue([{ ...ENTRY, designation: 'ABC-123' }]);

        const result = await run();

        expect(result.undone).toBe(1);
        expect(mockApply).toHaveBeenCalledTimes(1);
        expect(mockApply.mock.calls[0][0]).toEqual([
            { videoId: 'v1', designation: 'ABC-123', listId: 'A', checked: true, listName: 'A' },
            { videoId: 'v1', designation: 'ABC-123', listId: 'B', checked: false, listName: 'B' }
        ]);
    });

    it('加回来源被拒时不同步本地镜像（服务器未变）', async () => {
        always('rejected', '清单已满');
        mockLoadRollback.mockReturnValue([{ ...ENTRY, designation: 'ABC-123' }]);

        const result = await run();

        expect(result.failed).toBe(1);
        expect(mockApply).not.toHaveBeenCalled();
    });
});
