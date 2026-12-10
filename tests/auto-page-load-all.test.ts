// @vitest-environment jsdom
/**
 * 「加载全部」在途等待（doc/81 P1-19）。
 *
 * 修复前自动加载在途时点「加载全部」：loadNextPage 因 isLoading 立即返回、
 * 无进展检测误报「✓ 已全部加载」并移除按钮。修复后先等待在途加载落地。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { loadAllPages } from '@plugins/auto-page/ap-scroll';

afterEach(() => {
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
        expect(updateLoadAllBtn).toHaveBeenLastCalledWith('✓ 已全部加载', false);
    });
});
