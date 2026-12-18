// @vitest-environment jsdom
/**
 * 基础过滤与多栏筛选的显隐交集回归：
 * `filterMovieList` 在 hide 模式下不得用 `show()` 冲掉其他筛选栏设置的隐藏标记，
 * 否则列表重过滤（瀑布流/分页/跨页刷新）会把已筛选掉的卡片重新显示出来。
 */
import $ from 'jquery';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import { FAVORITE_ACTION } from '@constants/status';
import { filterMovieList } from '@plugins/list-page/lp-filter';
import type { ListPagePlugin } from '@plugins/list-page-plugin';

function card(id: string, attrs = ''): string {
    return `<div class="item" id="${id}" ${attrs}><a class="box" href="/v/${id}">
        <div class="video-title"><strong>${id}</strong></div>
        <div class="tags has-addons"></div>
    </a></div>`;
}

interface FilterTestGlobals {
    storageManager: {
        getCarList: Mock;
        getTitleFilterKeyword: Mock;
        getBlacklist: Mock;
        getBlacklistCarList: Mock;
        getSetting: Mock;
    };
    clog: { log: Mock; warn: Mock; error: Mock; debug: Mock };
}

beforeEach(() => {
    (globalThis as unknown as Record<string, unknown>).$ = $;
    (globalThis as unknown as Record<string, unknown>).clog = {
        log: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        debug: vi.fn()
    };
    (globalThis as unknown as Record<string, unknown>).show = {
        ok: vi.fn(),
        error: vi.fn(),
        info: vi.fn()
    };
    (globalThis as unknown as Record<string, unknown>).utils = {
        time: (): number => 0,
        getNowStr: (): string => '2026-01-01 00:00:00'
    };
    (globalThis as unknown as Record<string, unknown>).storageManager = {
        getCarList: vi.fn(async () => [{ carNum: 'V-2', status: FAVORITE_ACTION }]),
        getTitleFilterKeyword: vi.fn(async () => []),
        getBlacklist: vi.fn(async () => []),
        getBlacklistCarList: vi.fn(async () => []),
        getSetting: vi.fn(async () => ({
            showFilterItem: 'yes',
            showFilterActorItem: 'yes',
            showFilterKeywordItem: 'yes',
            showFavoriteItem: 'no',
            showHasWatchItem: 'yes',
            showAllItem: 'no',
            tagPosition: 'rightTop',
            movieShowType: 'hide'
        }))
    };
});

afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
});

describe('filterMovieList 与筛选栏显隐交集', () => {
    it('保留筛选栏隐藏标记，基础过滤只追加自己的隐藏决定', async () => {
        document.body.innerHTML = `<section><div><div class="movie-list">
            ${card('V-1', 'data-video-lists-tag-hidden style="display:none"')}
            ${card('V-2')}
            ${card('V-3')}
        </div></div></section>`;

        const plugin = {
            findCarNumAndHref: ($item: JQuery) => ({
                carNum: ($item.find('.video-title strong').text() || '').trim(),
                title: '',
                aHref: '',
                url: ''
            }),
            translate: async (): Promise<void> => {}
        } as unknown as ListPagePlugin;

        await filterMovieList(
            plugin,
            Array.from(document.querySelectorAll<HTMLElement>('.item')),
            false
        );

        // 被清单筛选隐藏的卡片：重过滤后仍保持隐藏
        expect(document.getElementById('V-1')!.style.display).toBe('none');
        // 收藏项按设置隐藏
        expect(document.getElementById('V-2')!.style.display).toBe('none');
        // 普通卡片保持可见
        expect(document.getElementById('V-3')!.style.display).toBe('');
    });

    it('已脱离文档的旧快照卡片不参与过滤，也不解析番号', async () => {
        document.body.innerHTML = `<section><div><div class="movie-list">${card('V-7')}</div></div></section>`;
        const items = Array.from(document.querySelectorAll<HTMLElement>('.item'));
        document.body.innerHTML = '';
        const findCarNumAndHref = vi.fn(() => {
            throw new Error('不应解析已脱离文档的卡片');
        });
        const plugin = {
            findCarNumAndHref,
            translate: async (): Promise<void> => {}
        } as unknown as ListPagePlugin;

        await filterMovieList(plugin, items, true);

        expect(findCarNumAndHref).not.toHaveBeenCalled();
    });

    it('无筛选标记时基础过滤正常恢复显示', async () => {
        document.body.innerHTML = `<section><div><div class="movie-list">
            ${card('V-1', 'data-hide="yes" style="display:none" data-movieShowType="hide"')}
        </div></div></section>`;

        const plugin = {
            findCarNumAndHref: ($item: JQuery) => ({
                carNum: ($item.find('.video-title strong').text() || '').trim(),
                title: '',
                aHref: '',
                url: ''
            }),
            translate: async (): Promise<void> => {}
        } as unknown as ListPagePlugin;

        await filterMovieList(
            plugin,
            Array.from(document.querySelectorAll<HTMLElement>('.item')),
            false
        );

        expect(document.getElementById('V-1')!.style.display).toBe('');
        expect(document.getElementById('V-1')!.hasAttribute('data-hide')).toBe(false);
    });

    it('演员黑名单演员表缺失：按非男演员降级过滤，不输出 console.error', async () => {
        const g = globalThis as unknown as FilterTestGlobals;
        g.storageManager.getBlacklist.mockResolvedValue([]);
        g.storageManager.getBlacklistCarList.mockResolvedValue([
            { carNum: 'ROE-504', names: '木戸薫', starId: 'neA3w' }
        ]);
        g.storageManager.getSetting.mockResolvedValue({
            showFilterItem: 'yes',
            showFilterActorItem: 'no',
            showFilterKeywordItem: 'yes',
            showFavoriteItem: 'yes',
            showHasWatchItem: 'yes',
            showAllItem: 'no',
            tagPosition: 'rightTop',
            movieShowType: 'hide'
        });
        document.body.innerHTML = `<section><div><div class="movie-list">${card('ROE-504')}</div></div></section>`;
        const plugin = {
            findCarNumAndHref: ($item: JQuery) => ({
                carNum: ($item.find('.video-title strong').text() || '').trim(),
                title: '',
                aHref: '',
                url: ''
            }),
            translate: async (): Promise<void> => {}
        } as unknown as ListPagePlugin;

        await filterMovieList(
            plugin,
            Array.from(document.querySelectorAll<HTMLElement>('.item')),
            false
        );

        expect(document.getElementById('ROE-504')!.getAttribute('data-hide')).toBe('yes');
        expect(g.clog.error).not.toHaveBeenCalled();
    });
});