// @vitest-environment jsdom
/**
 * MissAV「加载全部」错误相位重试回归测试（doc/81 P1-17）。
 *
 * 锁定的旧行为：上一次 fetchNextPage 失败后分页相位停在 error，
 * 「加载全部」按钮只循环调用 fetchNextPage，而后者开头的 canLoad 守卫
 * （phase 必须为 idle）直接 return → 循环检测不到进度而退出，
 * loader 仍是 error 态 → 按钮误报「加载失败，点击重试」，永远点不动。
 * 现在 loadAllPages 进入循环前必须先 pagination.retry() 把相位复位。
 *
 * fetchNextPage 用 mock 复刻真实守卫（map-fetch.ts 前 12 行），
 * 以便在不发网络请求的前提下区分「被守卫挡住」与「真正加载」。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MissavAutoPagePlugin } from '@plugins/missav-auto-page/missav-auto-page-plugin';
import { fetchNextPage } from '@plugins/missav-auto-page/map-fetch';

vi.mock('@plugins/missav-auto-page/map-fetch', () => ({
    fetchNextPage: vi.fn()
}));

const mockFetchNextPage = vi.mocked(fetchNextPage);

beforeEach(() => {
    mockFetchNextPage.mockReset();
    document.body.innerHTML = '';
});

describe('MissavAutoPagePlugin.loadAllPages 错误相位重试（P1-17）', () => {
    it('失败态下点「加载全部」→ 先 retry 再继续抓取，不空转误报完成', async () => {
        // 复刻真实 fetchNextPage 的入口守卫：canLoad=false 时直接返回，无任何进展。
        mockFetchNextPage.mockImplementation(async (plugin) => {
            if (!plugin.pagination.canLoad || !plugin.nextUrl) return;
            plugin.pagination.startLoading();
            plugin.loadedCarNums.add('NEW');
            plugin.pagination.loadSuccess(false);
        });

        const plugin = new MissavAutoPagePlugin();
        // 夹具：初始有下一页 → 开始加载 → 失败（真实失败路径的终态）。
        plugin.pagination.init(true);
        plugin.pagination.startLoading();
        plugin.pagination.loadError();
        plugin.nextUrl = 'https://x/?page=2';

        const loader = document.createElement('div');
        loader.className = 'jhs-map-loader jhs-map-error';
        document.body.appendChild(loader);
        plugin.loader = loader;

        const loadAllBtn = document.createElement('div');
        loadAllBtn.className = 'jhs-map-load-all-btn';
        document.body.appendChild(loadAllBtn);
        plugin.loadAllBtn = loadAllBtn;

        const retrySpy = vi.spyOn(plugin.pagination, 'retry');

        try {
            // 前置确认：确实停在 error 相位（canLoad=false），否则本用例失去意义。
            expect(plugin.pagination.phase).toBe('error');
            expect(plugin.pagination.canLoad).toBe(false);

            await plugin.loadAllPages();

            // 旧实现不调 retry：守卫直接 return，loadedCarNums 无新增，按钮误报失败。
            expect(retrySpy).toHaveBeenCalledTimes(1);
            expect(mockFetchNextPage).toHaveBeenCalledTimes(1);
            expect(mockFetchNextPage).toHaveBeenCalledWith(plugin);
            expect(plugin.loadedCarNums.has('NEW')).toBe(true);
        } finally {
            plugin.destroy();
            document.body.innerHTML = '';
        }
    });
});
