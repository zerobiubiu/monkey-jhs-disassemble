// @vitest-environment jsdom
/**
 * 清单变更进行中保持「操作前」勾选态：
 * - 请求未完成时不得显示目标态（避免把处理中误读为已完成）；
 * - 成功后才落地目标态并给出 done 回执；被拒绝时保持原态并给出 failed 回执。
 */
import type * as VltHelpers from '../src/plugins/video-lists-tag/vlt-helpers';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
    post: vi.fn(),
    createJournal: vi.fn(async () => 'j1'),
    removeJournal: vi.fn(),
    authoritative: vi.fn(async () => null),
    commit: vi.fn(async () => 'applied'),
    handleCheckboxChange: vi.fn(async () => ({ association: 'created' })),
    currentIntent: vi.fn(() => true),
    enqueue: vi.fn(async (_key: string, task: () => Promise<void>) => task()),
    reconcileBefore: vi.fn(async () => {}),
    reconcileAfter: vi.fn(async () => true),
    toast: vi.fn(),
    flash: vi.fn()
}));

vi.mock('../src/plugins/video-lists-tag/vlt-toast', () => ({ showToast: m.toast }));
vi.mock('../src/plugins/video-lists-tag/vlt-reconcile', () => ({
    reconcileListBeforeMutation: m.reconcileBefore,
    reconcileAfterConfirmedMutation: m.reconcileAfter,
    setupAutomaticListReconciliation: vi.fn()
}));
vi.mock('../src/plugins/video-lists-tag/vlt-lock-queue', () => ({
    enqueueAssociationTask: m.enqueue,
    listAssociationKey: (videoId: string, listId: string) => `video:${videoId}::${listId}`
}));
vi.mock('../src/plugins/video-lists-tag/vlt-checkbox', () => ({
    handleCheckboxChange: m.handleCheckboxChange
}));
vi.mock('../src/plugins/video-lists-tag/server/vlt-server-api', () => ({
    createPendingJournal: m.createJournal,
    removePendingJournal: m.removeJournal,
    postJavdbListMutation: m.post,
    fetchAuthoritativeCheckboxState: m.authoritative
}));
vi.mock('../src/plugins/video-lists-tag/server/vlt-server-recover', () => ({
    commitAuthoritativeState: m.commit,
    recoverPendingServerSyncs: vi.fn()
}));
vi.mock('../src/plugins/video-lists-tag/server/vlt-intent', () => ({
    isCurrentListIntent: m.currentIntent
}));
vi.mock('../src/plugins/video-lists-tag/vlt-helpers', async (importOriginal) => {
    const actual =
        await importOriginal<typeof VltHelpers>();
    return { ...actual, flashListPanelResult: m.flash };
});

import { enqueueServerCheckboxMutation } from '../src/plugins/video-lists-tag/vlt-server';
import {
    __resetListPanelStateForTesting,
    isListPanelPending
} from '../src/plugins/video-lists-tag/vlt-helpers';

const movie = {
    designation: 'TEST-001',
    info: {
        href: 'https://javdb.com/v/v1',
        title: '',
        release_date: '',
        cover_src: '',
        score: 0,
        series: 'TEST',
        code: '001'
    }
};
const list = { list_id: 'L1', info: { url: 'https://javdb.com/lists/L1', name: '清单一' } };

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((done) => {
        resolve = done;
    });
    return { promise, resolve };
}

function inputs(): { modal: HTMLInputElement; panel: HTMLInputElement } {
    return {
        modal: document.querySelector<HTMLInputElement>('#modal-save-list input[data-list-id="L1"]')!,
        panel: document.querySelector<HTMLInputElement>('.jhs-list-panel input[data-list-id="L1"]')!
    };
}

beforeEach(() => {
    __resetListPanelStateForTesting();
    document.body.innerHTML = `<div id="modal-save-list"><label>清单一
        <input type="checkbox" data-list-id="L1" data-action="change->list#listCheckboxChanged" value="v1">
    </label></div>
    <div class="jhs-list-panel"><input type="checkbox" data-list-id="L1"></div>`;
    m.post.mockReset();
    m.authoritative.mockReset().mockResolvedValue(null);
    m.handleCheckboxChange.mockReset().mockResolvedValue({ association: 'created' });
    m.currentIntent.mockReset().mockReturnValue(true);
    m.flash.mockReset();
    m.toast.mockReset();
    m.removeJournal.mockReset();
    m.createJournal.mockReset().mockResolvedValue('j1');
    m.commit.mockReset().mockResolvedValue('applied');
    (globalThis as unknown as Record<string, unknown>).clog = {
        log: vi.fn(),
        warn: vi.fn(),
        error: vi.fn()
    };
});

afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('清单变更进行中保持原勾选态', () => {
    it('请求未完成时显示操作前状态；确认后才落地目标态并给出完成回执', async () => {
        const gate = deferred<{ kind: string; message: string }>();
        m.post.mockReturnValue(gate.promise);

        const run = enqueueServerCheckboxMutation(movie, list, true, inputs().modal, false);
        await vi.waitFor(() => expect(m.post).toHaveBeenCalled());
        await Promise.resolve();

        // 进行中：保持未勾选 + 忙碌（目标态 true 不得提前出现）
        expect(inputs().modal.checked).toBe(false);
        expect(inputs().panel.checked).toBe(false);
        expect(inputs().modal.disabled).toBe(true);
        expect(inputs().panel.disabled).toBe(true);
        expect(isListPanelPending('L1')).toBe(true);

        gate.resolve({ kind: 'confirmed', message: 'ok' });
        await run;

        expect(inputs().modal.checked).toBe(true);
        expect(inputs().panel.checked).toBe(true);
        expect(inputs().modal.disabled).toBe(false);
        expect(isListPanelPending('L1')).toBe(false);
        expect(m.flash).toHaveBeenCalledWith('L1', 'done', true);
    });

    it('服务端拒绝时保持原态并给出失败回执', async () => {
        m.post.mockResolvedValue({ kind: 'rejected', message: '上限' });

        await enqueueServerCheckboxMutation(movie, list, true, inputs().modal, false);

        expect(inputs().modal.checked).toBe(false);
        expect(inputs().panel.checked).toBe(false);
        expect(inputs().modal.disabled).toBe(false);
        expect(isListPanelPending('L1')).toBe(false);
        expect(m.flash).toHaveBeenCalledWith('L1', 'failed', true);
    });
});
describe('已生效但整表校准未完成', () => {
    it('显示完成回执与校准警告，而不是「未生效」，并保留恢复日志', async () => {
        m.post.mockResolvedValue({ kind: 'confirmed', message: 'ok' });
        m.authoritative.mockResolvedValue({ checked: true, count: 12, name: '清单一' });
        m.commit.mockImplementation(async () => {
            // 提交已把勾选态落到权威值，只是尾部整表校准失败
            const current = inputs();
            current.modal.checked = true;
            current.panel.checked = true;
            return 'pending-calibration';
        });

        await enqueueServerCheckboxMutation(movie, list, true, inputs().modal, false);

        expect(inputs().modal.checked).toBe(true);
        expect(m.flash).toHaveBeenCalledWith('L1', 'done', true);
        expect(m.flash).not.toHaveBeenCalledWith('L1', 'failed', true);
        expect(m.toast).toHaveBeenCalledWith(expect.stringContaining('数量'), 'warning');
        expect(m.removeJournal).not.toHaveBeenCalled();
    });
});
