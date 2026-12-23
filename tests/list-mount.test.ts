// @vitest-environment jsdom
/**
 * 列表页过滤/筛选栏挂载点与五栏独立排布、拖放排序回归测试（doc/48、doc/49、doc/50）。
 *
 * 覆盖：
 * 1. 锚点定位：结构式标签栏 → 影片列表之前（绝不落进网格）→ 演员标签 → 容器首元素；
 * 2. 五栏独立展开：状态 / 筛选 / 预加载 / 标签 / MissAV 均作为 `.jhs-filter-stack` 直接子行，
 *    与异步挂载先后无关，不再融合成紧凑行；
 * 3. 排序持久化：支持五栏任意重排并双写 GM + localStorage，自动迁移旧版 `{ rows, compactSlots }`；
 * 4. 拖放排序：支持任意行垂直拖拽换序、芯片防误触、`dragleave` 划出栈外不丢会话。
 */
import { readFileSync } from 'node:fs';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    DEFAULT_FILTER_BAR_ORDER,
    DEFAULT_FILTER_BAR_ROWS,
    FILTER_BAR_ORDER_STORAGE_KEY,
    FILTER_ROW_KEY_ATTR,
    loadFilterBarOrder,
    normalizeFilterBarOrder,
    reorderKeys,
    resetFilterBarOrderForTest,
    saveFilterBarOrder
} from '@platform/site/filter-bar-order';
import {
    FILTER_BAR_PRIORITY,
    applyListMountPoint,
    findListMountPoint,
    mountFilterBar
} from '@platform/site/list-mount';

/** 构造模拟拖放事件（jsdom 无 DragEvent / DataTransfer）。 */
function fireDrag(
    target: Element,
    type: 'dragstart' | 'dragover' | 'drop' | 'dragend',
    coords: { clientX?: number; clientY?: number } = {}
): Event {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clientX', { configurable: true, value: coords.clientX ?? 0 });
    Object.defineProperty(event, 'clientY', { configurable: true, value: coords.clientY ?? 0 });
    Object.defineProperty(event, 'dataTransfer', {
        configurable: true,
        value: {
            effectAllowed: 'none',
            dropEffect: 'none',
            setData: () => undefined
        }
    });
    target.dispatchEvent(event);
    return event;
}

/** 为元素注入可控的包围盒（供中线判定）。 */
function mockRect(
    el: Element,
    rect: { left: number; top: number; width: number; height: number }
): void {
    vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
        left: rect.left,
        top: rect.top,
        right: rect.left + rect.width,
        bottom: rect.top + rect.height,
        width: rect.width,
        height: rect.height,
        x: rect.left,
        y: rect.top,
        toJSON: () => rect
    });
}

afterEach(() => {
    resetFilterBarOrderForTest();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

describe('findListMountPoint — 列表页/首页', () => {
    it('结构式筛选标签栏存在 → 挂在它之后（既有页面保持既有位置）', () => {
        document.body.innerHTML = `
            <section><div>
                <div class="tabs is-boxed">结构式</div>
                <div class="movie-list"></div>
            </div></section>`;

        const mount = findListMountPoint('/');

        expect(mount?.target).toBe(document.querySelector('.tabs.is-boxed'));
        expect(mount?.position).toBe('afterend');
    });

    it('首页形态：标签栏嵌在网格内、结构式命中 0 → 锚在影片列表之前', () => {
        document.body.innerHTML = `
            <section><div>
                <div class="movie-list">
                    <div class="grid-item"><div class="tabs is-boxed">嵌在网格里的标签栏</div></div>
                </div>
            </div></section>`;

        const mount = findListMountPoint('/');

        expect(mount?.target).toBe(document.querySelector('.movie-list'));
        expect(mount?.position).toBe('beforebegin');
        expect(document.querySelector('body > section > div > div.tabs.is-boxed')).toBeNull();
    });

    it('锚在列表之前时，插入后筛选栏与列表同层（不会成为网格项）', () => {
        document.body.innerHTML = `
            <section><div>
                <div class="movie-list"><div class="item">卡片</div></div>
            </div></section>`;
        const mount = findListMountPoint('/');
        const bar = document.createElement('div');
        bar.className = 'jhs-vlt-filter-bar';

        applyListMountPoint(mount!, bar);

        const list = document.querySelector('.movie-list')!;
        expect(bar.nextElementSibling).toBe(list);
        expect(bar.parentElement).toBe(list.parentElement);
        expect(list.contains(bar)).toBe(false);
    });

    it('演员页 → 演员标签区之后', () => {
        document.body.innerHTML = `
            <section><div>
                <div class="actor-tags tags">演员标签</div>
                <div class="movie-list"></div>
            </div></section>`;

        const mount = findListMountPoint('/actors/MVzk');

        expect(mount?.target).toBe(document.querySelector('.actor-tags.tags'));
        expect(mount?.position).toBe('afterend');
    });

    it('无影片列表容器 → 挂到页面容器顶部（afterbegin）', () => {
        document.body.innerHTML = `
            <section><div>
                <div><div class="toolbar">工具栏</div></div>
            </div></section>`;

        const mount = findListMountPoint('/');

        expect(mount?.position).toBe('afterbegin');
        expect(mount?.target).toBe(document.querySelector('body > section > div > div'));
    });

    it('页面结构完全缺失 → null（调用方自决，如超时强挂）', () => {
        document.body.innerHTML = '';

        expect(findListMountPoint('/')).toBeNull();
    });
});

describe('jhs-filter-stack — 五栏独立展开与顺序权威', () => {
    const LIST_HTML = `
        <section><div>
            <div class="movie-list"><div class="item">卡片</div></div>
        </div></section>`;

    const makeBar = (cls: string): HTMLElement => {
        const bar = document.createElement('div');
        bar.className = cls;
        return bar;
    };

    it('默认优先级：状态 10 → 清单 20 → 预加载 30 → 网站标签 40 → MissAV 收藏 50', () => {
        expect(FILTER_BAR_PRIORITY).toEqual({
            status: 10,
            vlt: 20,
            preload: 30,
            siteTag: 40,
            missavSaved: 50
        });
        expect(DEFAULT_FILTER_BAR_ROWS).toEqual([
            'status',
            'vlt',
            'preload',
            'site-tag',
            'missav-saved'
        ]);
    });

    it('逆序挂载后五栏全部独立成行，不包裹紧凑行，且按默认优先级有序排列', () => {
        document.body.innerHTML = LIST_HTML;

        mountFilterBar(makeBar('jhs-missav-saved-filter-bar'), FILTER_BAR_PRIORITY.missavSaved);
        mountFilterBar(makeBar('jhs-site-tag-filter-bar'), FILTER_BAR_PRIORITY.siteTag);
        mountFilterBar(makeBar('preload-filter-bar'), FILTER_BAR_PRIORITY.preload);
        mountFilterBar(makeBar('jhs-vlt-filter-bar'), FILTER_BAR_PRIORITY.vlt);
        mountFilterBar(makeBar('status-tag-filter-bar'), FILTER_BAR_PRIORITY.status);

        const stackEl = document.querySelector<HTMLElement>('.jhs-filter-stack')!;
        expect(stackEl.querySelector('.jhs-filter-compact-row')).toBeNull();
        expect([...stackEl.children].map((el) => el.className)).toEqual([
            'status-tag-filter-bar',
            'jhs-vlt-filter-bar',
            'preload-filter-bar',
            'jhs-site-tag-filter-bar',
            'jhs-missav-saved-filter-bar'
        ]);
        expect([...stackEl.children].map((el) => el.getAttribute(FILTER_ROW_KEY_ATTR))).toEqual([
            'status',
            'vlt',
            'preload',
            'site-tag',
            'missav-saved'
        ]);
        expect([...stackEl.children].every((el) => (el as HTMLElement).draggable)).toBe(true);
    });

    it('未知扩展优先级栏（25 / 60）仍按数值插位，不破坏已知栏顺序', () => {
        document.body.innerHTML = LIST_HTML;

        mountFilterBar(makeBar('preload-filter-bar'), FILTER_BAR_PRIORITY.preload);
        mountFilterBar(makeBar('jhs-vlt-filter-bar'), FILTER_BAR_PRIORITY.vlt);
        mountFilterBar(makeBar('jhs-mid-bar'), 25);
        mountFilterBar(makeBar('jhs-tail-bar'), 60);

        const stackEl = document.querySelector<HTMLElement>('.jhs-filter-stack')!;
        expect([...stackEl.children].map((el) => el.className)).toEqual([
            'jhs-vlt-filter-bar',
            'jhs-mid-bar',
            'preload-filter-bar',
            'jhs-tail-bar'
        ]);
        expect((stackEl.querySelector('.jhs-mid-bar') as HTMLElement).draggable).toBe(false);
    });

    it('栈容器只创建一次，且挂在影片列表之前（与列表同层）', () => {
        document.body.innerHTML = LIST_HTML;

        mountFilterBar(makeBar('jhs-vlt-filter-bar'), FILTER_BAR_PRIORITY.vlt);
        mountFilterBar(makeBar('status-tag-filter-bar'), FILTER_BAR_PRIORITY.status);

        const stacks = document.querySelectorAll('.jhs-filter-stack');
        expect(stacks).toHaveLength(1);
        const list = document.querySelector('.movie-list')!;
        expect(stacks[0].nextElementSibling).toBe(list);
        expect(list.contains(stacks[0])).toBe(false);
    });

    it('无可用锚点 → 入栈失败且不建空容器', () => {
        document.body.innerHTML = '';

        expect(mountFilterBar(makeBar('jhs-vlt-filter-bar'), FILTER_BAR_PRIORITY.vlt)).toBe(false);
        expect(document.querySelector('.jhs-filter-stack')).toBeNull();
    });

    it('样式表使用带底板的五栏栈、subgrid 独立展开，无紧凑行残留规则', () => {
        const baseCss = readFileSync('src/styles/filter-chip-base.css', 'utf8');
        const missavCss = readFileSync('src/styles/car-status-sync/javdb-missav-saved.css', 'utf8');

        expect(baseCss).toContain('background: #f8fafc');
        expect(baseCss).toContain('background: #1a1c20');
        expect(baseCss).toContain('border-radius: 8px');
        expect(baseCss).toContain('grid-template-columns: subgrid');
        expect(baseCss).not.toContain('.jhs-filter-compact-row');
        expect(baseCss).toContain('border-radius: 4px');
        expect(baseCss).toContain('.jhs-filter-drop-before');
        expect(baseCss).toContain('.jhs-filter-drop-after');
        expect(baseCss).not.toContain('transition: all');
        expect(missavCss).toContain('border-radius: 4px');
        expect(missavCss).not.toContain('grid-template-columns: subgrid');
    });
});

describe('filter-bar-order — 归一化、旧版迁移与重排纯函数', () => {
    it('缺失键补全、重复去重、未知/非法值过滤', () => {
        expect(normalizeFilterBarOrder({ rows: ['missav-saved', 'vlt'] })).toEqual({
            rows: ['missav-saved', 'vlt', 'status', 'preload', 'site-tag']
        });

        expect(
            normalizeFilterBarOrder({
                rows: ['site-tag', 'site-tag', 123, 'bad', 'preload']
            })
        ).toEqual({
            rows: ['site-tag', 'preload', 'status', 'vlt', 'missav-saved']
        });
    });

    it('兼容并迁移旧版 { rows: [..., "compact"], compactSlots: [...] } 配置', () => {
        expect(
            normalizeFilterBarOrder({
                rows: ['vlt', 'compact', 'status'],
                compactSlots: ['missav-saved', 'preload', 'site-tag']
            })
        ).toEqual({
            rows: ['vlt', 'missav-saved', 'preload', 'site-tag', 'status']
        });

        // 旧版 compactSlots 缺项也能补齐
        expect(
            normalizeFilterBarOrder({
                rows: ['compact', 'status'],
                compactSlots: ['site-tag']
            })
        ).toEqual({
            rows: ['site-tag', 'preload', 'missav-saved', 'status', 'vlt']
        });
    });

    it('支持裸数组与损坏输入安全回落默认', () => {
        expect(normalizeFilterBarOrder(['preload', 'status'])).toEqual({
            rows: ['preload', 'status', 'vlt', 'site-tag', 'missav-saved']
        });
        expect(normalizeFilterBarOrder(null)).toEqual(DEFAULT_FILTER_BAR_ORDER);
        expect(normalizeFilterBarOrder('bad')).toEqual(DEFAULT_FILTER_BAR_ORDER);
        expect(normalizeFilterBarOrder(42)).toEqual(DEFAULT_FILTER_BAR_ORDER);
        expect(normalizeFilterBarOrder({})).toEqual(DEFAULT_FILTER_BAR_ORDER);
    });

    it('reorderKeys 前后插入、同键/缺键返回副本且不改入参', () => {
        const base = ['status', 'vlt', 'preload', 'site-tag', 'missav-saved'];

        expect(reorderKeys(base, 'missav-saved', 'status', 'before')).toEqual([
            'missav-saved',
            'status',
            'vlt',
            'preload',
            'site-tag'
        ]);
        expect(reorderKeys(base, 'status', 'preload', 'after')).toEqual([
            'vlt',
            'preload',
            'status',
            'site-tag',
            'missav-saved'
        ]);
        expect(reorderKeys(base, 'vlt', 'vlt', 'before')).toEqual(base);
        expect(reorderKeys(base, 'status', 'missing', 'after')).toEqual(base);
        expect(base).toEqual(['status', 'vlt', 'preload', 'site-tag', 'missav-saved']);
    });
});

describe('filter-bar-order — 持久化与刷新保持', () => {
    const LIST_HTML = `
        <section><div>
            <div class="movie-list"><div class="item">卡片</div></div>
        </div></section>`;

    const makeBar = (cls: string): HTMLElement => {
        const bar = document.createElement('div');
        bar.className = cls;
        return bar;
    };

    const mountAll = (): void => {
        mountFilterBar(makeBar('jhs-site-tag-filter-bar'), FILTER_BAR_PRIORITY.siteTag);
        mountFilterBar(makeBar('status-tag-filter-bar'), FILTER_BAR_PRIORITY.status);
        mountFilterBar(makeBar('jhs-missav-saved-filter-bar'), FILTER_BAR_PRIORITY.missavSaved);
        mountFilterBar(makeBar('jhs-vlt-filter-bar'), FILTER_BAR_PRIORITY.vlt);
        mountFilterBar(makeBar('preload-filter-bar'), FILTER_BAR_PRIORITY.preload);
    };

    it('保存五栏自定义顺序后模拟刷新重挂载：DOM 顺序即时还原', () => {
        saveFilterBarOrder({
            rows: ['missav-saved', 'site-tag', 'vlt', 'status', 'preload']
        });

        document.body.innerHTML = LIST_HTML;
        mountAll();

        const stackEl = document.querySelector<HTMLElement>('.jhs-filter-stack')!;
        expect([...stackEl.children].map((el) => el.className)).toEqual([
            'jhs-missav-saved-filter-bar',
            'jhs-site-tag-filter-bar',
            'jhs-vlt-filter-bar',
            'status-tag-filter-bar',
            'preload-filter-bar'
        ]);
    });

    it('GM 可用时优先于 localStorage；GM 缺失时回退 localStorage', () => {
        const gmStore = new Map<string, unknown>();
        const localStore = new Map<string, string>();
        vi.stubGlobal('GM_getValue', (key: string, fallback?: unknown) =>
            gmStore.has(key) ? gmStore.get(key) : fallback
        );
        vi.stubGlobal('GM_setValue', (key: string, value: unknown) => {
            gmStore.set(key, value);
        });
        vi.stubGlobal('localStorage', {
            getItem: (key: string) => localStore.get(key) ?? null,
            setItem: (key: string, value: string) => {
                localStore.set(key, value);
            },
            removeItem: (key: string) => {
                localStore.delete(key);
            }
        });

        localStorage.setItem(FILTER_BAR_ORDER_STORAGE_KEY, JSON.stringify(DEFAULT_FILTER_BAR_ORDER));
        gmStore.set(
            FILTER_BAR_ORDER_STORAGE_KEY,
            JSON.stringify({
                rows: ['vlt', 'status', 'site-tag', 'preload', 'missav-saved']
            })
        );
        expect(loadFilterBarOrder()).toEqual({
            rows: ['vlt', 'status', 'site-tag', 'preload', 'missav-saved']
        });

        const next = {
            rows: ['missav-saved', 'status', 'vlt', 'preload', 'site-tag'] as const
        };
        saveFilterBarOrder({ rows: [...next.rows] });
        expect(gmStore.get(FILTER_BAR_ORDER_STORAGE_KEY)).toBe(JSON.stringify(next));
        expect(localStorage.getItem(FILTER_BAR_ORDER_STORAGE_KEY)).toBe(JSON.stringify(next));

        vi.stubGlobal('GM_getValue', undefined);
        vi.stubGlobal('GM_setValue', undefined);
        resetFilterBarOrderForTest();
        localStorage.setItem(
            FILTER_BAR_ORDER_STORAGE_KEY,
            JSON.stringify({ rows: ['preload', 'missav-saved', 'vlt', 'status', 'site-tag'] })
        );
        expect(loadFilterBarOrder().rows).toEqual([
            'preload',
            'missav-saved',
            'vlt',
            'status',
            'site-tag'
        ]);
    });
});

describe('五栏统一垂直拖放排序', () => {
    const LIST_HTML = `
        <section><div>
            <div class="movie-list"><div class="item">卡片</div></div>
        </div></section>`;

    const makeBar = (cls: string): HTMLElement => {
        const bar = document.createElement('div');
        bar.className = cls;
        return bar;
    };

    const mountFive = (): void => {
        mountFilterBar(makeBar('status-tag-filter-bar'), FILTER_BAR_PRIORITY.status);
        mountFilterBar(makeBar('jhs-vlt-filter-bar'), FILTER_BAR_PRIORITY.vlt);
        mountFilterBar(makeBar('preload-filter-bar'), FILTER_BAR_PRIORITY.preload);
        mountFilterBar(makeBar('jhs-site-tag-filter-bar'), FILTER_BAR_PRIORITY.siteTag);
        mountFilterBar(makeBar('jhs-missav-saved-filter-bar'), FILTER_BAR_PRIORITY.missavSaved);
    };

    it('任意栏可自由垂直拖放：把 MissAV 拖到状态上方并持久化，刷新后保持', () => {
        document.body.innerHTML = LIST_HTML;
        mountFive();

        const stackEl = document.querySelector<HTMLElement>('.jhs-filter-stack')!;
        const missavBar = stackEl.querySelector<HTMLElement>('.jhs-missav-saved-filter-bar')!;
        const statusBar = stackEl.querySelector<HTMLElement>('.status-tag-filter-bar')!;
        mockRect(statusBar, { left: 0, top: 100, width: 400, height: 28 });

        fireDrag(missavBar, 'dragstart');
        const over = fireDrag(statusBar, 'dragover', { clientY: 106 });
        expect(over.defaultPrevented).toBe(true);
        expect(statusBar.classList.contains('jhs-filter-drop-before')).toBe(true);
        fireDrag(statusBar, 'drop', { clientY: 106 });

        expect([...stackEl.children].map((el) => el.getAttribute(FILTER_ROW_KEY_ATTR))).toEqual([
            'missav-saved',
            'status',
            'vlt',
            'preload',
            'site-tag'
        ]);
        expect(loadFilterBarOrder().rows).toEqual([
            'missav-saved',
            'status',
            'vlt',
            'preload',
            'site-tag'
        ]);

        // 模拟刷新后重新挂载仍保持
        document.body.innerHTML = LIST_HTML;
        mountFive();
        const refreshed = document.querySelector<HTMLElement>('.jhs-filter-stack')!;
        expect([...refreshed.children].map((el) => el.getAttribute(FILTER_ROW_KEY_ATTR))).toEqual([
            'missav-saved',
            'status',
            'vlt',
            'preload',
            'site-tag'
        ]);
    });

    it('拖到目标行下半区时插入其后（drop-after）', () => {
        document.body.innerHTML = LIST_HTML;
        mountFive();

        const stackEl = document.querySelector<HTMLElement>('.jhs-filter-stack')!;
        const statusBar = stackEl.querySelector<HTMLElement>('.status-tag-filter-bar')!;
        const siteTagBar = stackEl.querySelector<HTMLElement>('.jhs-site-tag-filter-bar')!;
        mockRect(siteTagBar, { left: 0, top: 200, width: 400, height: 28 });

        fireDrag(statusBar, 'dragstart');
        fireDrag(siteTagBar, 'dragover', { clientY: 222 });
        expect(siteTagBar.classList.contains('jhs-filter-drop-after')).toBe(true);
        fireDrag(siteTagBar, 'drop', { clientY: 222 });

        expect(loadFilterBarOrder().rows).toEqual([
            'vlt',
            'preload',
            'site-tag',
            'status',
            'missav-saved'
        ]);
    });

    it('芯片防误触：芯片按下后 dragstart 被阻止，不启动拖拽也不改排序', () => {
        document.body.innerHTML = LIST_HTML;

        const statusBar = makeBar('status-tag-filter-bar');
        const chip = document.createElement('button');
        chip.setAttribute('data-jhs-filter-chip', '');
        statusBar.appendChild(chip);

        mountFilterBar(statusBar, FILTER_BAR_PRIORITY.status);
        mountFilterBar(makeBar('jhs-vlt-filter-bar'), FILTER_BAR_PRIORITY.vlt);

        const stackEl = document.querySelector<HTMLElement>('.jhs-filter-stack')!;
        chip.dispatchEvent(new Event('pointerdown', { bubbles: true }));

        const start = fireDrag(statusBar, 'dragstart');
        expect(start.defaultPrevented).toBe(true);
        expect(statusBar.classList.contains('jhs-filter-dragging')).toBe(false);
        expect(loadFilterBarOrder().rows).toEqual(DEFAULT_FILTER_BAR_ORDER.rows);

        chip.dispatchEvent(new Event('pointerup', { bubbles: true }));
        const vltBar = stackEl.querySelector<HTMLElement>('.jhs-vlt-filter-bar')!;
        const okStart = fireDrag(vltBar, 'dragstart');
        expect(okStart.defaultPrevented).toBe(false);
        expect(vltBar.classList.contains('jhs-filter-dragging')).toBe(true);
    });

    it('拖拽中途指针短暂划出栈外触发 dragleave，拖回栈内放手仍可正常完成换序', () => {
        document.body.innerHTML = LIST_HTML;
        mountFive();

        const stackEl = document.querySelector<HTMLElement>('.jhs-filter-stack')!;
        const preloadBar = stackEl.querySelector<HTMLElement>('.preload-filter-bar')!;
        const statusBar = stackEl.querySelector<HTMLElement>('.status-tag-filter-bar')!;
        mockRect(statusBar, { left: 0, top: 100, width: 400, height: 28 });

        fireDrag(preloadBar, 'dragstart');
        fireDrag(statusBar, 'dragover', { clientY: 105 });
        expect(statusBar.classList.contains('jhs-filter-drop-before')).toBe(true);

        const leave = new Event('dragleave', { bubbles: true, cancelable: true });
        Object.defineProperty(leave, 'relatedTarget', { configurable: true, value: document.body });
        stackEl.dispatchEvent(leave);
        expect(statusBar.classList.contains('jhs-filter-drop-before')).toBe(false);

        fireDrag(statusBar, 'drop', { clientY: 105 });
        expect(loadFilterBarOrder().rows).toEqual([
            'preload',
            'status',
            'vlt',
            'site-tag',
            'missav-saved'
        ]);
    });
});
