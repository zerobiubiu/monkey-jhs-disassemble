// @vitest-environment jsdom
/**
 * 批量 UI 委托白名单回归测试（doc/33 §回归）。
 *
 * 起因：v1.46.27 侧栏容器（`.jhs-lp-batch-side`）未列入委托白名单，
 * 导致「全选 / 反选 / 清空 / 请求列表」点了**没反应**（事件被直接忽略）。
 * 本测试锁定：两处容器（浮出操作条 + 左侧常驻竖排栏）内的按钮都必须被识别。
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import $ from 'jquery';
import { destroyBatchToolbar, ensureBatchSideBar, initBatchToolbar, isBatchUiControl } from '@plugins/list-page/lp-batch';
import { ensureBatchSideSlot } from '@plugins/list-page/lp-batch';
import { createShortcutActions } from '@plugins/shortcuts/shortcut-actions';
import type { ListPagePlugin } from '@plugins/list-page-plugin';
import type { ShortcutPlugin } from '@plugins/shortcuts/shortcut-plugin';

// 用户脚本运行时会由 libs.ts 把 jquery 挂到 window.$；jsdom 测试里手动补齐这一全局。
type GlobalWithJQuery = typeof globalThis & { $: unknown };
const testGlobal = globalThis as GlobalWithJQuery;
testGlobal.$ = $;

/** 造一段指定容器类名下的按钮结构。 */
function htmlWith(containerClass: string): HTMLElement {
    document.body.innerHTML = `<div class="${containerClass}"><button data-act="select-all">全选</button></div>`;
    return document.querySelector('button') as HTMLElement;
}

describe('isBatchUiControl（委托白名单）', () => {
    it('左侧常驻竖排栏内的按钮被识别', () => {
        expect(isBatchUiControl(htmlWith('jhs-lp-batch-side'))).toBe(true);
    });

    it('浮出操作条内的按钮被识别', () => {
        expect(isBatchUiControl(htmlWith('jhs-lp-batch-layer'))).toBe(true);
    });

    it('侧栏按钮的子孙元素（如内部 span）也能上溯到容器', () => {
        document.body.innerHTML =
            '<div class="jhs-lp-batch-side"><button data-act="invert"><span>反选</span></button></div>';
        expect(isBatchUiControl(document.querySelector('span'))).toBe(true);
    });

    it('页面其它位置的 [data-act] 不被误认（不越权接管站点按钮）', () => {
        document.body.innerHTML = '<div class="movie-list"><button data-act="select-all">全选</button></div>';
        expect(isBatchUiControl(document.querySelector('button'))).toBe(false);
    });

    it('null / 脱离文档的元素返回 false', () => {
        expect(isBatchUiControl(null)).toBe(false);
        expect(isBatchUiControl(document.createElement('button'))).toBe(false);
    });

    it('状态标签筛选栏内的按钮不属于本插件白名单（各自独立）', () => {
        document.body.innerHTML =
            '<div class="status-tag-filter-bar"><span data-act="x">标签</span></div>';
        expect(isBatchUiControl(document.querySelector('span'))).toBe(false);
    });
});

describe('全选后再次全选：先取消再全选刷新（DOM 委托 + 快捷键）', () => {
    /** jsdom 无布局：可见卡片给非空 rects，隐藏卡片给空 rects（与 offsetParent 判决一致）。 */
    const LAID_OUT_RECTS: DOMRectList = [{ width: 1, height: 1 }] as unknown as DOMRectList;
    const EMPTY_RECTS: DOMRectList = [] as unknown as DOMRectList;

    /**
     * 设置卡片隐藏态：
     * - `display`：`display:none` + 不参与布局（两种判据同时命中）；
     * - `visibility`：仍参与布局，按 `lp-filter` 的真实做法把 hidden 设在 `.item`
     *   的**子元素**上（`.item` 自身仍 visible），勾选框经继承不可见。
     */
    function setCardHidden(card: HTMLElement, hidden: boolean, mode: 'display' | 'visibility'): void {
        card.style.display = mode === 'display' && hidden ? 'none' : '';
        if (mode === 'visibility') {
            const value = hidden ? 'hidden' : '';
            for (const child of Array.from(card.children)) {
                (child as HTMLElement).style.visibility = value;
            }
        }
        const laidOut = !(hidden && mode === 'display');
        Object.defineProperty(card, 'offsetParent', {
            configurable: true,
            get: () => (laidOut ? document.body : null)
        });
        card.getClientRects = () => (laidOut ? LAID_OUT_RECTS : EMPTY_RECTS);
    }

    /** 挂载列表并声明全部卡片可见（结构与 JavDB 卡片一致：`.item > a.box > .tags`）。 */
    function mountList(carNums: string[]): HTMLElement[] {
        document.body.innerHTML = `<div class="movie-list">${carNums
            .map(
                (carNum) =>
                    `<div class="item" data-car-num="${carNum}"><a class="box" href="/v/${carNum}"><div class="tags"></div></a></div>`
            )
            .join('')}</div>`;
        const cards = Array.from(document.querySelectorAll<HTMLElement>('.movie-list .item'));
        for (const card of cards) setCardHidden(card, false, 'display');
        return cards;
    }

    function fakeListPlugin(): ListPagePlugin {
        return {
            getSelector: () => ({ itemSelector: '.movie-list .item' }),
            findCarNumAndHref: ($item: JQuery) => ({
                carNum: $item.attr('data-car-num') ?? '',
                url: `/v/${$item.attr('data-car-num') ?? ''}`,
                publishTime: ''
            })
        } as unknown as ListPagePlugin;
    }

    function clickSelectAll(): void {
        const button = document.querySelector<HTMLButtonElement>('.jhs-lp-batch-side [data-act="select-all"]');
        expect(button).not.toBeNull();
        button!.click();
    }

    function isCardChecked(card: HTMLElement): boolean {
        return card.querySelector<HTMLInputElement>('.jhs-lp-batch-checkbox')?.checked === true;
    }

    beforeEach(() => {
        destroyBatchToolbar();
        document.body.innerHTML = '';
    });

    afterEach(() => {
        destroyBatchToolbar();
        document.body.innerHTML = '';
    });

    it('第二次全选清掉被 display:none 隐藏卡片的勾选', () => {
        const cards = mountList(['A-1', 'B-2']);
        initBatchToolbar(fakeListPlugin());

        clickSelectAll();
        expect(isCardChecked(cards[0])).toBe(true);
        expect(isCardChecked(cards[1])).toBe(true);
        expect(document.querySelector('.jhs-lp-batch-bar')?.textContent).toContain('已选 2');

        setCardHidden(cards[1], true, 'display');
        clickSelectAll();

        expect(isCardChecked(cards[0])).toBe(true);
        expect(isCardChecked(cards[1])).toBe(false);
        expect(document.querySelector('.jhs-lp-batch-bar')?.textContent).toContain('已选 1');
    });

    it('visibility:hidden（movieShowType=visibility）的卡片不纳入全选', () => {
        const cards = mountList(['A-1', 'B-2']);
        initBatchToolbar(fakeListPlugin());
        setCardHidden(cards[1], true, 'visibility');

        // 与规则一致：hidden 在 .item 的子元素上，.item 自身 computed 仍为 visible
        const hiddenBox = cards[1].querySelector<HTMLElement>('.jhs-lp-batch-item');
        expect(hiddenBox).not.toBeNull();
        expect(getComputedStyle(cards[1]).visibility).toBe('visible');
        expect(getComputedStyle(hiddenBox!).visibility).toBe('hidden');

        clickSelectAll();

        expect(isCardChecked(cards[0])).toBe(true);
        expect(isCardChecked(cards[1])).toBe(false);
        expect(document.querySelector('.jhs-lp-batch-bar')?.textContent).toContain('已选 1');
    });

    it('全部卡片被隐藏时再次全选：清空选择并移除浮条', () => {
        const cards = mountList(['A-1', 'B-2']);
        initBatchToolbar(fakeListPlugin());
        clickSelectAll();
        expect(isCardChecked(cards[0])).toBe(true);

        setCardHidden(cards[0], true, 'display');
        setCardHidden(cards[1], true, 'display');
        clickSelectAll();

        expect(isCardChecked(cards[0])).toBe(false);
        expect(isCardChecked(cards[1])).toBe(false);
        expect(document.querySelector('.jhs-lp-batch-bar')).toBeNull();
    });

    it('batch-select-all 快捷键走同一条刷新路径', async () => {
        const cards = mountList(['A-1', 'B-2']);
        initBatchToolbar(fakeListPlugin());
        const action = createShortcutActions({} as ShortcutPlugin).find(
            (item) => item.id === 'batch-select-all'
        );
        expect(action?.available?.()).toBe(true);

        await action!.run();
        expect(isCardChecked(cards[0])).toBe(true);
        expect(isCardChecked(cards[1])).toBe(true);

        setCardHidden(cards[1], true, 'display');
        await action!.run();
        expect(isCardChecked(cards[0])).toBe(true);
        expect(isCardChecked(cards[1])).toBe(false);
        expect(document.querySelector('.jhs-lp-batch-bar')?.textContent).toContain('已选 1');
    });
});

describe('ensureBatchSideBar（侧栏渲染一次，停靠按钮不被冲掉）', () => {
    it('首次渲染写入选择组四键，且仅渲染一次（重复调用不重建）', () => {
        document.body.innerHTML = '<div class="jhs-lp-batch-side"></div>';
        const container = document.querySelector('.jhs-lp-batch-side') as HTMLElement;
        ensureBatchSideBar(container);
        const clearBtn = container.querySelector('[data-act="clear"]') as HTMLButtonElement;
        expect(container.querySelector('[data-act="request-list"]')).not.toBeNull();
        expect(container.querySelectorAll('button')).toHaveLength(4);
        expect(clearBtn.disabled).toBe(true); // 无选择

        ensureBatchSideBar(container);
        expect(container.querySelectorAll('button')).toHaveLength(4); // 没重建
    });

    it('停靠在组内第一位的按钮（加载全部）在多次刷新后仍存活且仍在首位', () => {
        document.body.innerHTML = '<div class="jhs-lp-batch-side"></div>';
        const container = document.querySelector('.jhs-lp-batch-side') as HTMLElement;
        ensureBatchSideBar(container);

        // 模拟 auto-page 原生挂载到组内第一位
        const loadAll = document.createElement('button');
        loadAll.className = 'jhs-load-all-btn jhs-lp-batch-side-btn';
        loadAll.textContent = '加载全部';
        container.prepend(loadAll);

        ensureBatchSideBar(container);
        ensureBatchSideBar(container);

        expect(container.querySelector('.jhs-load-all-btn')).toBe(loadAll);
        expect(loadAll.isConnected).toBe(true);
        expect(container.firstElementChild).toBe(loadAll); // 组内第一位
        expect(container.querySelectorAll('button')).toHaveLength(5);
    });

    it('选择组被外部清空时才会重建（不会丢停靠按钮以外的状态）', () => {
        document.body.innerHTML = '<div class="jhs-lp-batch-side"></div>';
        const container = document.querySelector('.jhs-lp-batch-side') as HTMLElement;
        ensureBatchSideBar(container);
        container.querySelector('[data-act="request-list"]')?.remove();
        ensureBatchSideBar(container);
        expect(container.querySelector('[data-act="request-list"]')).not.toBeNull();
    });

    it('原生加载全部按钮仍属白名单（它与选择组同容器）', () => {
        document.body.innerHTML =
            '<div class="jhs-lp-batch-side"><button class="jhs-load-all-btn jhs-lp-batch-side-btn">加载全部</button></div>';
        expect(isBatchUiControl(document.querySelector('.jhs-load-all-btn'))).toBe(true);
    });
});
