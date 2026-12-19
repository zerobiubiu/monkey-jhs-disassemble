// @vitest-environment jsdom
/**
 * 详情页清单面板流式分页：每取得一页立即补进隐藏 modal 并重绘，不再等全部分页完成才显示。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchSimpleListsPage } from '@platform/util/util-simple-lists';
import { applyListPanelView } from '@plugins/detail-page-button/dpb-list-panel';
import {
    fetchAllListPageEntries,
    loadAllListPages
} from '@plugins/detail-page-button/dpb-list-panel-fetch';

vi.mock('@platform/util/util-simple-lists', () => ({ fetchSimpleListsPage: vi.fn() }));

const row = (id: string, name = `清单${id}`) =>
    `<label><input type="checkbox" data-list-id="${id}">${name}<span>(1)</span></label>`;

function mountModal(initialIds: string[]): HTMLElement {
    document.body.innerHTML = '<div id="modal-save-list"><div data-list-target="listContainer"></div></div>';
    const container = document.querySelector<HTMLElement>(
        '#modal-save-list [data-list-target="listContainer"]'
    )!;
    container.innerHTML = initialIds.map((id) => row(id)).join('');
    return container;
}

function makePlugin() {
    return {
        _listPanelPaginationPromise: null as Promise<void> | null,
        _listPanelPaginationGeneration: 0,
        _fetchAllListPageEntries: vi.fn((videoId: string, onPage?: (entries: Element[], page: number) => boolean | void) =>
            fetchAllListPageEntries(videoId, onPage)
        ),
        _scheduleListPanelSync: vi.fn(),
        _showListPanelNotice: vi.fn()
    };
}

const flush = async (): Promise<void> => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
};

const idsIn = (container: Element): string[] =>
    Array.from(container.querySelectorAll<HTMLInputElement>('input[data-list-id]')).map(
        (input) => input.dataset.listId ?? ''
    );

beforeEach(() => {
    window.history.replaceState({}, '', '/v/DEMO01');
    vi.mocked(fetchSimpleListsPage).mockReset();
    vi.stubGlobal('clog', { warn: vi.fn(), error: vi.fn(), log: vi.fn(), debug: vi.fn() });
});

afterEach(() => {
    document.body.replaceChildren();
    vi.unstubAllGlobals();
    window.history.replaceState({}, '', '/');
});

describe('清单面板流式聚合', () => {
    it('每页到达立即追加，完成前保持 streaming 且下一状态不被重复条目污染', async () => {
        const page2 = Promise.withResolvers<{ entries: string; nextUrl: string | null }>();
        vi.mocked(fetchSimpleListsPage)
            .mockResolvedValueOnce({
                entries: row('L0') + row('L1'),
                nextUrl: `${window.location.origin}/users/simple_lists?vid=DEMO01&page=2`
            })
            .mockReturnValueOnce(page2.promise);

        const container = mountModal(['L0']);
        const plugin = makePlugin();
        const panel = document.createElement('section');

        loadAllListPages(plugin as never, panel as never, container);
        expect(container.dataset.jhsPagesStatus).toBe('streaming');

        // 第 1 页到达：无需等第 2 页，缺失的 L1 立刻进入容器并触发一次重绘。
        await flush();
        expect(idsIn(container)).toEqual(['L0', 'L1']);
        expect(container.dataset.jhsPagesStatus).toBe('streaming');
        expect(plugin._scheduleListPanelSync).toHaveBeenCalled();

        // 第 2 页到达：追加 L2，L0 重复不再追加；完成后才标记 complete。
        page2.resolve({
            entries: row('L0') + row('L2'),
            nextUrl: null
        });
        await flush();
        expect(idsIn(container)).toEqual(['L0', 'L1', 'L2']);
        expect(container.dataset.jhsPagesStatus).toBe('complete');
        expect(plugin._listPanelPaginationPromise).toBeNull();
    });

    it('中途失败保留已载入页并标记 partial，不丢弃已显示条目', async () => {
        vi.mocked(fetchSimpleListsPage)
            .mockResolvedValueOnce({
                entries: row('L1'),
                nextUrl: `${window.location.origin}/users/simple_lists?vid=DEMO01&page=2`
            })
            .mockRejectedValueOnce(new Error('HTTP 500'));

        const container = mountModal(['L0']);
        const plugin = makePlugin();
        loadAllListPages(plugin as never, document.createElement('section') as never, container);
        await flush();

        expect(idsIn(container)).toEqual(['L0', 'L1']);
        expect(container.dataset.jhsPagesStatus).toBe('partial');
        expect(plugin._showListPanelNotice).toHaveBeenCalledWith(
            expect.anything(),
            '部分清单未载入，排序与搜索仅覆盖已显示项'
        );
    });

    it('容器被站点替换后停止追加，不污染新容器', async () => {
        const page2 = Promise.withResolvers<{ entries: string; nextUrl: string | null }>();
        vi.mocked(fetchSimpleListsPage)
            .mockResolvedValueOnce({
                entries: row('L1'),
                nextUrl: `${window.location.origin}/users/simple_lists?vid=DEMO01&page=2`
            })
            .mockReturnValueOnce(page2.promise);

        const oldContainer = mountModal(['L0']);
        const plugin = makePlugin();
        loadAllListPages(plugin as never, document.createElement('section') as never, oldContainer);
        await flush();
        expect(idsIn(oldContainer)).toEqual(['L0', 'L1']);

        // 站点替换 modal 容器：旧分页结果必须丢弃。
        const newContainer = document.createElement('div');
        newContainer.dataset.listTarget = 'listContainer';
        newContainer.innerHTML = row('N0');
        document.querySelector('#modal-save-list')!.replaceChildren(newContainer);

        page2.resolve({ entries: row('L2'), nextUrl: null });
        await flush();

        expect(idsIn(newContainer)).toEqual(['N0']);
        expect(newContainer.dataset.jhsPagesStatus).toBeUndefined();
        expect(idsIn(oldContainer)).toEqual(['L0', 'L1']);
        expect(plugin._listPanelPaginationPromise).toBeNull();
    });

    it('onPage 返回 false 时提前停止后续分页请求', async () => {
        vi.mocked(fetchSimpleListsPage).mockResolvedValue({
            entries: row('L1'),
            nextUrl: `${window.location.origin}/users/simple_lists?vid=DEMO01&page=2`
        });
        const pages: number[] = [];
        await fetchAllListPageEntries('DEMO01', (_entries, page) => {
            pages.push(page);
            return false;
        });
        expect(pages).toEqual([1]);
        expect(fetchSimpleListsPage).toHaveBeenCalledTimes(1);
    });
});

describe('清单面板流式状态展示', () => {
    it('streaming 时汇总保留读取提示，complete 后移除', () => {
        document.body.innerHTML = `<section class="jhs-list-panel" data-list-coverage="streaming">
            <span class="jhs-list-panel__summary"></span>
            <select class="jhs-list-panel__sort-select"><option value="name-desc">名称降序</option></select>
            <input class="jhs-list-panel__search">
            <button class="jhs-list-panel__search-clear" hidden></button>
            <div class="jhs-list-panel__items">
                <div class="jhs-list-item" data-list-id="L1" data-list-name="清单甲">
                    <label class="jhs-list-item__label">
                        <input type="checkbox" data-list-id="L1" checked>
                        <span class="jhs-list-item__name">清单甲</span>
                        <span class="jhs-list-item__count">12</span>
                    </label>
                </div>
            </div>
            <p class="jhs-list-panel__empty" hidden></p>
        </section>`;
        const panel = document.querySelector<HTMLElement>('.jhs-list-panel')!;
        const summary = panel.querySelector('.jhs-list-panel__summary')!;

        applyListPanelView(panel as never);
        expect(summary.textContent).toBe('已加入 1 / 1 · 正在读取…');

        panel.dataset.listCoverage = 'complete';
        applyListPanelView(panel as never);
        expect(summary.textContent).toBe('已加入 1 / 1');
    });
});
