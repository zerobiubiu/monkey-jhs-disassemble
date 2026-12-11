// @vitest-environment jsdom
/**
 * 「加载全部」在途等待（doc/81 P1-19）。
 *
 * 修复前自动加载在途时点「加载全部」：loadNextPage 因 isLoading 立即返回、
 * 无进展检测误报「✓ 已全部加载」并移除按钮。修复后先等待在途加载落地。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { loadNextPage } from '@plugins/auto-page/ap-fetch';
import {
    checkLoad,
    holdForPreview,
    loadAllPages,
    markPreviewInteraction,
    PREVIEW_INTERACTION_HOLD_MS,
    updateLoadAllBtn
} from '@plugins/auto-page/ap-scroll';

afterEach(() => {
    // 复位模块级暂停窗口，避免测试间串扰。
    markPreviewInteraction(0);
    vi.useRealTimers();
});

describe('加载全部的在途等待', () => {
    it('先等自动加载结束再继续，不误报已全部加载', async () => {
        vi.useFakeTimers();
        const pageItems = [{ id: 1 }];
        const pagination = {
            isLoading: true,
            hasMore: true,
            phase: 'idle',
            retry: vi.fn()
        };
        const loadNextPage = vi.fn(async () => {
            if (pagination.isLoading) return;
            pageItems.push({ id: 2 });
            pagination.hasMore = false;
        });
        const updateLoadAllBtn = vi.fn();
        const plugin = {
            isLoadingAll: false,
            pagination,
            nextUrl: '/page2',
            pageItems,
            currentPage: 1,
            loader: null,
            loadAllBtn: null,
            updateLoadAllBtn,
            setState: vi.fn(),
            loadNextPage,
            supervisor: { setTimeout: vi.fn() }
        };

        const pending = loadAllPages(plugin as never);

        // 在途未结束时不得抢跑。
        await vi.advanceTimersByTimeAsync(50);
        expect(loadNextPage).not.toHaveBeenCalled();

        pagination.isLoading = false;
        await vi.advanceTimersByTimeAsync(100);
        await pending;

        expect(loadNextPage).toHaveBeenCalledTimes(1);
        expect(pageItems).toHaveLength(2);
        expect(updateLoadAllBtn).toHaveBeenCalledWith('加载第 2 页', true, 'loading');
        expect(updateLoadAllBtn).toHaveBeenLastCalledWith('已全部加载', true, 'success');
    });

    it('预览暂停窗口结束后放行，并发调用只放行一个等待者', async () => {
        vi.useFakeTimers();
        const plugin = { supervisor: { setTimeout: vi.fn() } };

        markPreviewInteraction();
        const first = holdForPreview(plugin as never);
        const second = await holdForPreview(plugin as never);
        expect(second).toBe(false);

        let settled = false;
        void first.then(() => {
            settled = true;
        });
        await vi.advanceTimersByTimeAsync(PREVIEW_INTERACTION_HOLD_MS - 300);
        expect(settled).toBe(false);

        await vi.advanceTimersByTimeAsync(500);
        expect(await first).toBe(true);
    });

    it('loadNextPage 在预览暂停结束前不启动加载，覆盖自动/按钮两条路径', async () => {
        vi.useFakeTimers();
        const pagination = {
            canLoad: true,
            isLoading: false,
            hasMore: true,
            phase: 'idle',
            startLoading: vi.fn(),
            loadError: vi.fn(),
            loadSuccess: vi.fn(),
            retry: vi.fn()
        };
        const plugin = {
            pagination,
            nextUrl: '/lists/demo?page=2',
            currentPage: 1,
            pageItems: [],
            loader: null,
            loadAllBtn: null,
            updateLoadAllBtn: vi.fn(),
            setState: vi.fn(),
            supervisor: { setTimeout: vi.fn() }
        };

        markPreviewInteraction();
        const pending = loadNextPage(plugin as never);
        await vi.advanceTimersByTimeAsync(PREVIEW_INTERACTION_HOLD_MS - 400);
        expect(pagination.startLoading).not.toHaveBeenCalled();

        // 让等待结束后的重查直接返回，避免测试触网。
        pagination.canLoad = false;
        await vi.advanceTimersByTimeAsync(600);
        await pending;
        expect(pagination.startLoading).not.toHaveBeenCalled();
    });

    it('批量加载结束后统一刷新一次，刷新完成前保持 isLoadingAll', async () => {
        let resolveRefresh!: () => void;
        const refreshAfterBulkLoad = vi.fn(
            () =>
                new Promise<void>((resolve) => {
                    resolveRefresh = resolve;
                })
        );
        const pagination = {
            isLoading: false,
            hasMore: true,
            phase: 'idle',
            retry: vi.fn()
        };
        const pageItems: Array<{ id: number }> = [{ id: 1 }];
        const plugin = {
            isLoadingAll: false,
            pagination,
            nextUrl: '/page2',
            pageItems,
            currentPage: 1,
            loader: null,
            loadAllBtn: null,
            updateLoadAllBtn: vi.fn(),
            setState: vi.fn(),
            loadNextPage: vi.fn(async () => {
                pageItems.push({ id: 2 });
                pagination.hasMore = false;
            }),
            supervisor: { setTimeout: vi.fn() },
            getBean: (name: string) =>
                name === 'ListPagePlugin' ? { refreshAfterBulkLoad } : undefined
        };

        await loadAllPages(plugin as never);

        expect(refreshAfterBulkLoad).toHaveBeenCalledTimes(1);
        // 刷新仍在进行：不能提前把 isLoadingAll 置回 false，否则刷新自身的
        // mutation 会被观察器当成新一轮全量过滤。
        expect(plugin.isLoadingAll).toBe(true);
        expect(plugin.updateLoadAllBtn).toHaveBeenCalledWith('整理中', true, 'working');

        resolveRefresh();
        // 只推进微任务直到刷新链走完；不使用真实计时器。
        for (let i = 0; i < 10 && plugin.isLoadingAll; i++) await Promise.resolve();
        expect(plugin.isLoadingAll).toBe(false);
    });

    it('isLoadingAll 时 checkLoad 不再起新页', () => {
        const loadNextPage = vi.fn();
        const plugin = {
            isLoadingAll: true,
            loadMode: 'auto',
            preloadDistance: 500,
            loader: {
                isConnected: true,
                getBoundingClientRect: () => ({ top: 0 })
            },
            loadNextPage,
            pagination: { isLoading: false, hasMore: true, phase: 'idle' },
            nextUrl: '/page2'
        };

        checkLoad(plugin as never);

        expect(loadNextPage).not.toHaveBeenCalled();
    });

    it('更新按钮生命周期状态与无障碍属性', () => {
        const btn = document.createElement('button');
        const plugin = { loadAllBtn: btn } as never;

        updateLoadAllBtn(plugin, '加载第 2 页', true, 'loading');
        expect(btn.textContent).toBe('加载第 2 页');
        expect(btn.dataset.state).toBe('loading');
        expect(btn.disabled).toBe(true);
        expect(btn.getAttribute('aria-busy')).toBe('true');
        expect(btn.getAttribute('aria-label')).toBe('正在加载第 2 页');

        updateLoadAllBtn(plugin, '重试', false, 'error');
        expect(btn.dataset.state).toBe('error');
        expect(btn.disabled).toBe(false);
        expect(btn.getAttribute('aria-busy')).toBe('false');
        expect(btn.getAttribute('aria-label')).toBe('加载失败，点击重试');

        updateLoadAllBtn(plugin, '整理中', true, 'working');
        expect(btn.dataset.state).toBe('working');
        expect(btn.getAttribute('aria-label')).toBe('正在整理列表，请稍候');
    });
});
