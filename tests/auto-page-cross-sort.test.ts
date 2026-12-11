// @vitest-environment jsdom
/**
 * 跨排序补全回归测试。
 *
 * 覆盖：
 * 1. 非默认排序：只插入当前 DOM 缺失的 videoId，重复 videoId 不重复插入；
 * 2. 按卡片 `.meta` 发布日期插到降序正确位置；
 * 3. 达到标题总数后立即停止，不再抓下一页；
 * 4. 当前已是默认排序（忽略 page/locale）时直接跳过，不重排。
 */
import $ from 'jquery';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@platform/net/util-fetch-html', () => ({
    fetchJavdbPageHtml: vi.fn()
}));

import { fetchJavdbPageHtml } from '@platform/net/util-fetch-html';
import type { AutoPagePlugin } from '@plugins/auto-page-plugin';
import { fillMissingFromDefaultSort } from '@plugins/auto-page/ap-cross-sort';

const fetchMock = vi.mocked(fetchJavdbPageHtml);

/** 构造一张卡片。 */
function card(videoId: string, date: string): string {
    return (
        `<div class="item"><a href="/v/${videoId}">` +
        `<div class="video-title"><strong>${videoId.toUpperCase()}</strong></div></a>` +
        `<div class="meta">${date}</div></div>`
    );
}

/** 构造 AutoPagePlugin 的最小替身。 */
function fakePlugin(container: Element): AutoPagePlugin {
    return {
        container,
        getSelector: () => ({
            itemSelector: '.movie-list .item',
            requestDomItemSelector: '.movie-list .item',
            coverImgSelector: '.cover img',
            nextPageSelector: '.pagination-next'
        }),
        getBean: () => ({ replaceHdImg: vi.fn() })
    } as unknown as AutoPagePlugin;
}

/** 当前 DOM 中的 videoId 顺序。 */
function domVideoIds(container: Element): string[] {
    return Array.from(container.querySelectorAll('.item')).map((element) => {
        const href = element.querySelector('a')?.getAttribute('href') || '';
        return href.match(/\/v\/([^/?#]+)/)?.[1] ?? '';
    });
}

beforeEach(() => {
    document.body.innerHTML = '';
    fetchMock.mockReset();
    vi.stubGlobal('utils', {
        htmlTo$dom: (html: string) => $('<div>').append($.parseHTML(html))
    });
});

describe('跨排序补全', () => {
    it('只补缺失 videoId，按发布日期插入，并在达到总数后停止', async () => {
        window.history.replaceState({}, '', '/lists/L1?sort=publish_date');
        const container = document.createElement('div');
        container.className = 'movie-list';
        container.innerHTML =
            card('v1', '2024-01-03') + card('v2', '2024-01-02') + card('v3', '2024-01-01');
        document.body.append(container);

        fetchMock.mockResolvedValue(
            `<div class="movie-list">` +
                card('v1', '2024-01-03') +
                card('v4', '2024-01-02') +
                card('v2', '2024-01-02') +
                card('v5', '2023-12-31') +
                `</div>` +
                `<a class="pagination-next" href="/lists/L1?locale=zh&amp;page=2">下一页</a>`
        );

        const added = await fillMissingFromDefaultSort(fakePlugin(container), 5);

        expect(added).toBe(2);
        expect(domVideoIds(container)).toEqual(['v1', 'v2', 'v4', 'v3', 'v5']);
        expect(new Set(domVideoIds(container)).size).toBe(5);
        // 达到标题总数即停止，不跟下一页。
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('当前已是默认排序（仅 page/locale 不同）时跳过', async () => {
        window.history.replaceState({}, '', '/lists/L1?locale=zh&page=2');
        const container = document.createElement('div');
        container.className = 'movie-list';
        container.innerHTML = card('v1', '2024-01-03');
        document.body.append(container);

        const added = await fillMissingFromDefaultSort(fakePlugin(container), 5);

        expect(added).toBe(0);
        expect(fetchMock).not.toHaveBeenCalled();
        expect(domVideoIds(container)).toEqual(['v1']);
    });

    it('默认排序带 sort 参数时按「加入時間排序」链接判断并跳过', async () => {
        window.history.replaceState({}, '', '/lists/L1?sort=added&page=2');
        const container = document.createElement('div');
        container.className = 'movie-list';
        container.innerHTML = card('v1', '2024-01-03');
        document.body.append(container);
        document.body.insertAdjacentHTML(
            'beforeend',
            '<a href="/lists/L1?sort=added">加入時間排序</a>'
        );

        const added = await fillMissingFromDefaultSort(fakePlugin(container), 5);

        expect(added).toBe(0);
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
