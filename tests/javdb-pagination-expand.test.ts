// @vitest-environment jsdom
/**
 * JavDB 分页栏增强回归测试：
 * 1. 省略号补全（左 / 右 / 双侧）与末尾未知总页数省略保留；
 * 2. URL 模板完整保留 query 参数与其他查询键；
 * 3. 跳页控件（gemini / form.pagination-jump）不被当作数字页或删除；
 * 4. Top250（handleTop=）整体跳过、重复执行幂等；
 * 5. 滚轮纵向转横向（deltaMode 0/1、ctrlKey 放行、未溢出放行、preventDefault）；
 * 6. 当前页水平居中不触碰纵向滚动，且不调用 scrollIntoView；
 * 7. enhanceJavdbPagination 汇总清理函数解绑全部监听。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    attachPaginationHorizontalWheel,
    buildPageHref,
    centerCurrentPage,
    enhanceJavdbPagination,
    expandPaginationList,
    MAX_GAP_EXPAND,
    observeJavdbPagination,
    updateScrollOverflowState
} from '@plugins/key-page-turning/pagination-expand';

const BASE = 'https://javdb.com/actors/demo?page=2';

afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
});

/** 单个数字页 li。 */
function page(n: number, href = `?page=${n}`, cls = ''): string {
    return `<li><a class="pagination-link ${cls}" href="${href}">${n}</a></li>`;
}

/** 省略号 li。 */
const ELLIPSIS = '<li><span class="pagination-ellipsis">…</span></li>';

/** 在 body 内构建 nav.pagination > ul.pagination-list。 */
function buildList(inner: string): { nav: HTMLElement; ul: HTMLElement } {
    document.body.innerHTML = `<nav class="pagination"><ul class="pagination-list">${inner}</ul></nav>`;
    const nav = document.querySelector<HTMLElement>('nav.pagination')!;
    const ul = document.querySelector<HTMLElement>('ul.pagination-list')!;
    return { nav, ul };
}

/** 数字页文本列表（忽略省略号与跳页控件）。 */
function pageTexts(ul: HTMLElement): string[] {
    return Array.from(ul.querySelectorAll('a.pagination-link')).map((a) => a.textContent ?? '');
}

/** 覆盖 jsdom 无布局的尺寸/滚动属性。 */
function defineLayout(
    el: HTMLElement,
    layout: { clientWidth: number; scrollWidth: number; scrollLeft?: number }
): void {
    Object.defineProperty(el, 'clientWidth', { configurable: true, value: layout.clientWidth });
    Object.defineProperty(el, 'scrollWidth', { configurable: true, value: layout.scrollWidth });
    Object.defineProperty(el, 'scrollLeft', {
        configurable: true,
        writable: true,
        value: layout.scrollLeft ?? 0
    });
}

/** 构造并派发滚轮事件（补 jsdom 的 deltaMode 初始化缺口）。 */
function dispatchWheel(target: HTMLElement, init: WheelEventInit): WheelEvent {
    const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, ...init });
    if (init.deltaMode !== undefined && event.deltaMode !== init.deltaMode) {
        Object.defineProperty(event, 'deltaMode', { configurable: true, value: init.deltaMode });
    }
    target.dispatchEvent(event);
    return event;
}

describe('buildPageHref', () => {
    it('覆写 page 并完整保留其余 query 与 hash', () => {
        const href = buildPageHref(
            'https://javdb.com/vaults/abc?f=all&q=123&vft=1&vst=2&page=3#list',
            8,
            BASE
        );
        expect(href).toBe('/vaults/abc?f=all&q=123&vft=1&vst=2&page=8#list');
    });

    it('相对模板按基准 URL 保留当前路径', () => {
        expect(buildPageHref('?page=2', 9, BASE)).toBe('/actors/demo?page=9');
    });
});

describe('expandPaginationList', () => {
    it('左侧省略号补全（1 … 5）', () => {
        const { ul } = buildList(page(1) + ELLIPSIS + page(5));
        expect(expandPaginationList(ul, { locationHref: BASE })).toBe(3);
        expect(pageTexts(ul)).toEqual(['1', '2', '3', '4', '5']);
        expect(ul.querySelector('.pagination-ellipsis')).toBeNull();
    });

    it('右侧省略号补全（1 2 3 … 28），插入链接走同一模板', () => {
        const { ul } = buildList(page(1) + page(2) + page(3) + ELLIPSIS + page(28));
        expect(expandPaginationList(ul, { locationHref: BASE })).toBe(24);
        expect(pageTexts(ul)).toEqual(
            Array.from({ length: 28 }, (_v, i) => String(i + 1))
        );
        const inserted = ul.querySelector<HTMLAnchorElement>('[data-jhs-expanded-page="1"]')!;
        expect(inserted.getAttribute('href')).toBe('/actors/demo?page=4');
    });

    it('双侧省略号同时补全（1 … 3 4 5 … 8）', () => {
        const { ul } = buildList(page(1) + ELLIPSIS + page(3) + page(4) + page(5) + ELLIPSIS + page(8));
        expect(expandPaginationList(ul, { locationHref: BASE })).toBe(3);
        expect(pageTexts(ul)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
        expect(ul.querySelector('.pagination-ellipsis')).toBeNull();
    });

    it('末尾省略号（总页数未知）保留且不猜测', () => {
        const { ul } = buildList(page(1) + page(2) + page(3) + page(4) + page(5) + ELLIPSIS);
        expect(expandPaginationList(ul, { locationHref: BASE })).toBe(0);
        expect(pageTexts(ul)).toEqual(['1', '2', '3', '4', '5']);
        expect(ul.querySelectorAll('.pagination-ellipsis')).toHaveLength(1);
    });

    it('间隔超过 MAX_GAP_EXPAND 不展开', () => {
        const { ul } = buildList(page(1) + ELLIPSIS + page(MAX_GAP_EXPAND + 3));
        expect(expandPaginationList(ul, { locationHref: BASE })).toBe(0);
        expect(ul.querySelectorAll('.pagination-ellipsis')).toHaveLength(1);
    });

    it('保留 gemini 跳页控件与 form.pagination-jump', () => {
        const extra =
            '<li id="gemini-jump-page-control"><input type="number" /></li>' +
            '<li><form class="pagination-jump"><input name="page" /></form></li>';
        const { ul } = buildList(page(1) + ELLIPSIS + page(4) + extra);
        expect(expandPaginationList(ul, { locationHref: BASE })).toBe(2);
        expect(pageTexts(ul)).toEqual(['1', '2', '3', '4']);
        expect(ul.querySelector('#gemini-jump-page-control')).not.toBeNull();
        expect(ul.querySelector('form.pagination-jump')).not.toBeNull();
    });

    it('Top250（handleTop=）整体跳过', () => {
        const { ul } = buildList(page(1) + ELLIPSIS + page(5));
        expect(
            expandPaginationList(ul, { locationHref: 'https://javdb.com/rankings/top?handleTop=1' })
        ).toBe(0);
        expect(ul.querySelectorAll('.pagination-ellipsis')).toHaveLength(1);
    });

    it('幂等：重复执行不再插入', () => {
        const { ul } = buildList(page(1) + ELLIPSIS + page(5));
        expect(expandPaginationList(ul, { locationHref: BASE })).toBe(3);
        const count = ul.querySelectorAll('li').length;
        expect(expandPaginationList(ul, { locationHref: BASE })).toBe(0);
        expect(ul.querySelectorAll('li')).toHaveLength(count);
    });

    it('模板优先取带 page= 的链接，保留 f/q 等参数', () => {
        const { ul } = buildList(
            page(1, '/vaults/abc?f=all&q=123&page=1') + ELLIPSIS + page(3, '/vaults/abc?f=all&q=123&page=3')
        );
        expect(expandPaginationList(ul, { locationHref: BASE })).toBe(1);
        const link = ul.querySelector<HTMLAnchorElement>('a.pagination-link[href*="page=2"]')!;
        expect(link.getAttribute('href')).toBe('/vaults/abc?f=all&q=123&page=2');
    });
});

describe('updateScrollOverflowState', () => {
    it('按可滚动余量切换左右溢出类', () => {
        const { ul } = buildList(page(1));
        defineLayout(ul, { clientWidth: 100, scrollWidth: 300, scrollLeft: 0 });
        updateScrollOverflowState(ul);
        expect(ul.classList.contains('is-overflow-left')).toBe(false);
        expect(ul.classList.contains('is-overflow-right')).toBe(true);

        ul.scrollLeft = 200;
        updateScrollOverflowState(ul);
        expect(ul.classList.contains('is-overflow-left')).toBe(true);
        expect(ul.classList.contains('is-overflow-right')).toBe(false);
    });
});

describe('attachPaginationHorizontalWheel', () => {
    it('纵向滚轮（deltaMode=0）转横向并阻止页面滚动', () => {
        const { ul } = buildList(page(1));
        defineLayout(ul, { clientWidth: 100, scrollWidth: 500 });
        const cleanup = attachPaginationHorizontalWheel(ul);

        const event = dispatchWheel(ul, { deltaY: 120, deltaMode: 0 });
        expect(ul.scrollLeft).toBe(120);
        expect(event.defaultPrevented).toBe(true);
        cleanup();
    });

    it('deltaMode=1（行）按 16px 归一化', () => {
        const { ul } = buildList(page(1));
        defineLayout(ul, { clientWidth: 100, scrollWidth: 500 });
        const cleanup = attachPaginationHorizontalWheel(ul);

        dispatchWheel(ul, { deltaY: 2, deltaMode: 1 });
        expect(ul.scrollLeft).toBe(32);
        cleanup();
    });

    it('横向增量优先于纵向增量', () => {
        const { ul } = buildList(page(1));
        defineLayout(ul, { clientWidth: 100, scrollWidth: 500, scrollLeft: 200 });
        const cleanup = attachPaginationHorizontalWheel(ul);

        dispatchWheel(ul, { deltaX: -100, deltaY: 30 });
        expect(ul.scrollLeft).toBe(100);
        cleanup();
    });

    it('ctrlKey 放行浏览器缩放', () => {
        const { ul } = buildList(page(1));
        defineLayout(ul, { clientWidth: 100, scrollWidth: 500 });
        const cleanup = attachPaginationHorizontalWheel(ul);

        const event = dispatchWheel(ul, { deltaY: 120, ctrlKey: true });
        expect(ul.scrollLeft).toBe(0);
        expect(event.defaultPrevented).toBe(false);
        cleanup();
    });

    it('未溢出时放行页面纵向滚动', () => {
        const { ul } = buildList(page(1));
        defineLayout(ul, { clientWidth: 300, scrollWidth: 300 });
        const cleanup = attachPaginationHorizontalWheel(ul);

        const event = dispatchWheel(ul, { deltaY: 120 });
        expect(ul.scrollLeft).toBe(0);
        expect(event.defaultPrevented).toBe(false);
        cleanup();
    });

    it('滚动位置钳位在 [0, max]', () => {
        const { ul } = buildList(page(1));
        defineLayout(ul, { clientWidth: 100, scrollWidth: 200, scrollLeft: 50 });
        const cleanup = attachPaginationHorizontalWheel(ul);

        dispatchWheel(ul, { deltaY: 500 });
        expect(ul.scrollLeft).toBe(100);
        dispatchWheel(ul, { deltaY: -500 });
        expect(ul.scrollLeft).toBe(0);
        cleanup();
    });
});

describe('centerCurrentPage', () => {
    it('只用 scrollLeft 居中当前页，不触碰纵向滚动', () => {
        const { ul } = buildList(page(1) + page(5, '?page=5', 'is-current') + page(9));
        defineLayout(ul, { clientWidth: 200, scrollWidth: 1000, scrollLeft: 0 });
        const current = ul.querySelector<HTMLElement>('.pagination-link.is-current')!;
        Object.defineProperty(current, 'offsetLeft', { configurable: true, value: 500 });
        Object.defineProperty(current, 'offsetWidth', { configurable: true, value: 40 });

        const scrollIntoView = vi.fn();
        Object.defineProperty(current, 'scrollIntoView', { configurable: true, value: scrollIntoView });
        ul.scrollTop = 0;

        centerCurrentPage(ul);

        expect(ul.scrollLeft).toBe(420);
        expect(ul.scrollTop).toBe(0);
        expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it('无溢出时不动', () => {
        const { ul } = buildList(page(1, '?page=1', 'is-current'));
        defineLayout(ul, { clientWidth: 300, scrollWidth: 300, scrollLeft: 0 });
        centerCurrentPage(ul);
        expect(ul.scrollLeft).toBe(0);
    });
});

describe('enhanceJavdbPagination', () => {
    it('补全、加类、居中并返回可解绑的清理函数', () => {
        const { nav, ul } = buildList(
            page(1) + page(2) + page(3) + page(4) + page(5, '?page=5', 'is-current') + ELLIPSIS + page(28)
        );
        defineLayout(ul, { clientWidth: 160, scrollWidth: 900 });
        const current = ul.querySelector<HTMLElement>('.pagination-link.is-current')!;
        Object.defineProperty(current, 'offsetLeft', { configurable: true, value: 400 });
        Object.defineProperty(current, 'offsetWidth', { configurable: true, value: 30 });

        const cleanup = enhanceJavdbPagination(document);

        expect(nav.classList.contains('jhs-pagination-nav')).toBe(true);
        expect(ul.classList.contains('jhs-pagination-scroll')).toBe(true);
        expect(pageTexts(ul)).toHaveLength(28);
        expect(ul.scrollLeft).toBe(335);

        ul.scrollLeft = 0;
        dispatchWheel(ul, { deltaY: 100 });
        expect(ul.scrollLeft).toBe(100);

        cleanup();
        const event = dispatchWheel(ul, { deltaY: 100 });
        expect(ul.scrollLeft).toBe(100);
        expect(event.defaultPrevented).toBe(false);
    });
});
describe('observeJavdbPagination', () => {
    it('整块 nav 被替换后自动重补全并保持滚轮横向滑动', async () => {
        const { ul } = buildList(page(1) + page(2) + page(3) + ELLIPSIS + page(6));
        defineLayout(ul, { clientWidth: 100, scrollWidth: 500 });

        const cleanup = observeJavdbPagination(document);
        expect(pageTexts(ul)).toEqual(['1', '2', '3', '4', '5', '6']);

        // 模拟瀑布流自动加载整块替换分页栏 DOM。
        document.querySelector('nav.pagination')!.outerHTML =
            `<nav class="pagination"><ul class="pagination-list">${page(1) + ELLIPSIS + page(4)}</ul></nav>`;
        await new Promise((resolve) => setTimeout(resolve, 0));

        const replaced = document.querySelector<HTMLElement>('ul.pagination-list')!;
        expect(replaced).not.toBe(ul);
        expect(replaced.classList.contains('jhs-pagination-scroll')).toBe(true);
        expect(pageTexts(replaced)).toEqual(['1', '2', '3', '4']);

        defineLayout(replaced, { clientWidth: 100, scrollWidth: 500 });
        const event = dispatchWheel(replaced, { deltaY: 120 });
        expect(replaced.scrollLeft).toBe(120);
        expect(event.defaultPrevented).toBe(true);

        cleanup();
        const afterCleanup = dispatchWheel(replaced, { deltaY: 120 });
        expect(replaced.scrollLeft).toBe(120);
        expect(afterCleanup.defaultPrevented).toBe(false);
    });

    it('追加卡片不会触发分页栏重新测量', async () => {
        const { ul } = buildList(page(1) + page(2));
        defineLayout(ul, { clientWidth: 100, scrollWidth: 200 });

        const cleanup = observeJavdbPagination(document);
        expect(ul.classList.contains('is-overflow-right')).toBe(true);

        // 模拟瀑布流逐页追加卡片：变更与分页栏无关，不得重新读取布局。
        // 若观察器未过滤，这里会读到新的 100/100 布局并移除溢出类。
        defineLayout(ul, { clientWidth: 100, scrollWidth: 100 });
        const list = document.createElement('div');
        list.className = 'movie-list';
        list.innerHTML = '<div class="item">卡片</div>';
        document.body.appendChild(list);
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(ul.classList.contains('is-overflow-right')).toBe(true);
        cleanup();
    });
});
