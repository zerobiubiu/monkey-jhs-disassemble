// @vitest-environment jsdom
/**
 * PageSortPlugin「恢复原始顺序」补索引回归测试（doc/81 P1-18）。
 *
 * 锁定的旧行为：恢复原始顺序时按 `parseInt(attr || '0')` 排序，
 * 瀑布流新追加、没有 data-original-index 的卡片被当成 0 → 整页新卡跳到列表最前；
 * 且这些卡片永远不打索引，后续恢复继续错位。
 * 现在先分出未标记卡片：已标记项按索引恢复，未标记项保持 DOM 顺序追加在末尾，
 * 并补打递增索引（接在已有最大索引之后）。
 */
import $ from 'jquery';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PageSortPlugin } from '@plugins/page-sort-plugin';

import { createStorage } from './helpers/storage-stub';

/** 生成与站点一致的影片卡片（compareItems 依赖 a > div.video-title > strong）。 */
const itemHtml = (id: string, title: string, date = ''): string =>
    `<div class="item" id="${id}"><a href="/v/${id}"><div class="video-title"><strong>${title}</strong></div><div class="meta">${date}</div></a></div>`;

/** 精确匹配 page-sort-plugin 的 toolbar / listHome 选择器结构。 */
function mountListPage(): void {
    document.body.innerHTML = `
        <section>
            <div>
                <div class="toolbar"></div>
                <div class="movie-list h cols-4 vcols-8">
                    ${itemHtml('m0', 'B')}
                    ${itemHtml('m1', 'A')}
                </div>
            </div>
        </section>`;
}

beforeEach(() => {
    vi.stubGlobal('$', $);
    // Node 26 的 jsdom 环境不提供 localStorage 全局，插件点击时会 removeItem。
    vi.stubGlobal('localStorage', createStorage());
    window.isListPage = true;
    mountListPage();
});

afterEach(() => {
    window.isListPage = false;
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
});

describe('PageSortPlugin 恢复原始顺序（P1-18）', () => {
    it('新增无索引卡片追加到末尾并补打 2/3，不跳到列表最前', async () => {
        await new PageSortPlugin().handle();

        const container = document.querySelector('body > section > div > div.movie-list')!;
        const buttons = $(
            'body > section > div > div.toolbar .buttons.has-addons .button.is-small'
        );
        // 注入前置：按钮组存在，否则点击是空操作、断言会假通过。
        expect(buttons.length).toBe(6);

        const m0 = document.getElementById('m0')!;
        const m1 = document.getElementById('m1')!;
        expect(m0.getAttribute('data-original-index')).toBe('0');
        expect(m1.getAttribute('data-original-index')).toBe('1');

        // 模拟瀑布流追加：两张卡没有 data-original-index。
        container.insertAdjacentHTML('beforeend', itemHtml('n1', 'C') + itemHtml('n2', 'D'));
        const n1 = document.getElementById('n1')!;
        const n2 = document.getElementById('n2')!;
        expect(n1.hasAttribute('data-original-index')).toBe(false);
        expect(n2.hasAttribute('data-original-index')).toBe(false);

        const clickSort = (label: string): void => {
            buttons.filter((_: number, el: Element) => $(el).text() === label).trigger('click');
        };

        // 先按名称升序（B,A,C,D → A,B,C,D），确认排序入口真实生效。
        clickSort('按照名称升序');
        expect(Array.from(container.children).map((el) => el.id)).toEqual([
            'm1',
            'm0',
            'n1',
            'n2'
        ]);

        // 再点同一项取消排序 → 恢复原始顺序。
        clickSort('按照名称升序');
        const order = Array.from(container.children).map((el) => el.id);
        expect(order).toEqual(['m0', 'm1', 'n1', 'n2']);
        expect(n1.getAttribute('data-original-index')).toBe('2');
        expect(n2.getAttribute('data-original-index')).toBe('3');
    });

    it('按发布时间升序/降序排序，无日期卡片置末尾', async () => {
        const container = document.querySelector('body > section > div > div.movie-list')!;
        container.innerHTML =
            itemHtml('t0', 'B', '2024-01-02') +
            itemHtml('t1', 'A', '2024-01-03') +
            itemHtml('t2', 'C', '2024-01-01') +
            itemHtml('t3', 'D') +
            itemHtml('t4', 'E', '2024-01-02');

        await new PageSortPlugin().handle();

        const buttons = $(
            'body > section > div > div.toolbar .buttons.has-addons .button.is-small'
        );
        expect(buttons.length).toBe(6);
        const clickSort = (label: string): void => {
            buttons.filter((_: number, el: Element) => $(el).text() === label).trigger('click');
        };

        clickSort('按照时间升序');
        expect(Array.from(container.children).map((el) => el.id)).toEqual([
            't2',
            't0',
            't4',
            't1',
            't3'
        ]);

        clickSort('按照时间降序');
        expect(Array.from(container.children).map((el) => el.id)).toEqual([
            't1',
            't0',
            't4',
            't2',
            't3'
        ]);
    });
});
