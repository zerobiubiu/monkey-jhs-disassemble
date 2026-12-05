// @vitest-environment jsdom
/**
 * 「收藏 → 已读」自动移出非保护清单的联动回归：
 * DOM 勾选框不可用时应直接用本地关联记录走服务端移除（清单名来自 VltDb），
 * 不再空等约 3 秒轮询；并立即把已渲染的勾选框置为未勾选。
 */
import type * as VltHelpers from '@plugins/video-lists-tag/vlt-helpers';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    queryMoviesLists: vi.fn(),
    enqueueServerCheckboxMutation: vi.fn()
}));

vi.mock('@plugins/video-lists-tag/vlt-db', () => ({
    VltDb: { queryMoviesLists: mocks.queryMoviesLists }
}));
vi.mock('@plugins/video-lists-tag/ui/vlt-toast', () => ({ showToast: vi.fn() }));
vi.mock('@plugins/video-lists-tag/sync/vlt-broadcast', () => ({
    broadcastSyncComplete: vi.fn()
}));
vi.mock('@plugins/video-lists-tag/sync/vlt-server', () => ({
    enqueueServerCheckboxMutation: mocks.enqueueServerCheckboxMutation
}));
// P5 端口反转：vlt-checkbox 已改为依赖 server/vlt-server-port（不再直接依赖 vlt-server）。
// mock 目标必须跟随端口，否则真实实现会绕过 mock（调用计数恒为 0）。
vi.mock('@plugins/video-lists-tag/server/vlt-server-port', () => ({
    enqueueServerCheckboxMutation: mocks.enqueueServerCheckboxMutation,
    registerServerMutationImpl: vi.fn()
}));
vi.mock('@plugins/video-lists-tag/vlt-helpers', async (importOriginal) => {
    const actual = await importOriginal<typeof VltHelpers>();
    return {
        ...actual,
        getMovieInfo: () => ({
            designation: 'ABC-001',
            info: {
                href: 'https://javdb.com/v/VID1',
                title: '',
                release_date: '',
                cover_src: '',
                score: 0,
                series: 'ABC',
                code: '001'
            }
        })
    };
});

import { removeFromNonProtectedListsOnWatch } from '@plugins/video-lists-tag/sync/vlt-checkbox';

beforeEach(() => {
    document.body.replaceChildren();
    history.replaceState({}, '', '/v/VID1');
    mocks.queryMoviesLists.mockReset().mockResolvedValue({
        'ABC-001': [
            { name: '清单甲', url: 'https://javdb.com/lists/L1?locale=zh', style: null }
        ]
    });
    mocks.enqueueServerCheckboxMutation.mockReset().mockResolvedValue(undefined);
    (globalThis as unknown as Record<string, unknown>).clog = {
        log: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        debug: vi.fn()
    };
});

describe('已读后的清单联动', () => {
    it('面板未加载时直接按本地关联移除，并用 VltDb 清单名提交', async () => {
        document.body.innerHTML =
            '<div class="jhs-list-panel"><input type="checkbox" data-list-id="L1" checked></div>';

        await removeFromNonProtectedListsOnWatch();

        expect(mocks.enqueueServerCheckboxMutation).toHaveBeenCalledTimes(1);
        const call = mocks.enqueueServerCheckboxMutation.mock.calls[0];
        expect(call[1]).toMatchObject({
            list_id: 'L1',
            info: { name: '清单甲' }
        });
        expect(call[2]).toBe(false);
        // 中间态保持原勾选态：最终移除由服务端管线落地，不在 enqueue 前提前置未勾选
        expect(document.querySelector<HTMLInputElement>('input[data-list-id="L1"]')!.checked).toBe(
            true
        );
    });

    it('清单面板已加载时只触发一次原生取消勾选，不再走服务端兜底', async () => {
        document.body.innerHTML = `<div id="modal-save-list"><input type="checkbox" data-list-id="L1"
            data-action="change->list#listCheckboxChanged" checked></div>`;

        await removeFromNonProtectedListsOnWatch();

        const modalInput = document.querySelector<HTMLInputElement>(
            '#modal-save-list input[data-list-id="L1"]'
        )!;
        // 派发后立即恢复原态（中间态显示「处理中…」而非「已取消」）
        expect(modalInput.checked).toBe(true);
        expect(mocks.enqueueServerCheckboxMutation).not.toHaveBeenCalled();
    });
});