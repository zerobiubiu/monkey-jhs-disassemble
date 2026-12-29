// @vitest-environment jsdom
/**
 * MissAV 同番号卡片分组（分组纯逻辑 + 插件 DOM 交互 + 预览白名单）回归测试。
 *
 * 覆盖：
 * 1. 双校验分组：同番号 + 同标题（含前缀截断、字幕词差异）合并；同番号 + 不同标题不合并；
 * 2. 版本优先级：可见红标 / 蓝标 > slug 兜底，Alpine 内联 `display: none` 角标不得误判；
 * 3. Alpine `x-show` 骨架占位被跳过，且其 `display: none` 不被改写；
 * 4. 单组展开：成员紧随主卡可见，再点收起精确还位并重新折叠；
 * 5. 筛选联动：主卡被筛选隐藏后由次卡顶替并重新折叠；
 * 6. 收藏页不折叠；全局切换条一键全页展开/恢复；
 * 7. 预览插件白名单放行折叠按钮与切换条，卡片本体仍拦截。
 *
 * environment: jsdom（文件级 pragma）——被测逻辑依赖 DOM 查询与 style/属性写入。
 */
import { readFileSync } from 'node:fs';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MSF_GROUP_FOLDED_ATTR, MSF_STATUS_HIDDEN_ATTR } from '@platform/site/missav-grid-cell';

import { MissavCardGroupPlugin } from '@plugins/missav-card-group/missav-card-group-plugin';
import {
    areTitlesCompatible,
    detectMissavCardVariantPriority,
    isMissavCardSaved,
    normalizeMissavCardTitle,
    planMissavCardGroups,
    summarizeGroupSaved
} from '@plugins/missav-card-group/missav-card-group-plan';
import { MissavVideoPreviewPlugin } from '@plugins/missav-video-preview/missav-video-preview-plugin';

import { createStorage } from './helpers/storage-stub';

/** 卡片标题 / 正文（中性示例词，不含任何站点或作品专名）。 */
const TITLE_A = '测试视频示例标题完整版';
const TITLE_B = '另一部完全不同的记录片';

/** 角标锚点片段：`div.relative a > span`。 */
function badge(label: string, spanClass = '', spanAttrs = '', anchorAttrs = ''): string {
    return (
        `<a href="javascript:;" ${anchorAttrs}>` +
        `<span class="absolute ${spanClass}" ${spanAttrs}>${label}</span></a>`
    );
}

/** 单张卡片 HTML（封面链接 + 标题块 + 可选角标 + 可选底部信息区）。 */
function cardHtml(slug: string, title: string, badges = '', meta = ''): string {
    return (
        '<div class="thumbnail group">' +
        `<div class="relative"><a href="/cn/${slug}" alt="${slug}"><img alt="${title}"></a>${badges}</div>` +
        `<div class="my-2 text-sm"><a href="/cn/${slug}">${title}</a></div>` +
        meta +
        '</div>'
    );
}

/** 构造模拟的卡片底部信息区 `.jhs-missav-card-meta`（与 `missav-card-meta.ts` 结构一致）。 */
function metaHtml(slug: string, saved: boolean, hasList = false): string {
    const badgePart = saved
        ? '<span class="jhs-missav-saved-badge"><svg class="jhs-missav-saved-icon"></svg>MissAV</span>'
        : '';
    const vltPart = hasList
        ? '<div class="jhs-missav-vlt-tags"><a class="jhs-missav-vlt-tag">清单A</a></div>'
        : saved
          ? ''
          : '<div class="jhs-missav-vlt-tags"><span class="jhs-missav-vlt-empty">—</span></div>';
    return (
        `<div class="jhs-missav-card-meta" data-meta-sig="${slug}#${saved ? '1' : '0'}#" ` +
        `data-missav-saved="${saved ? 'yes' : 'no'}" data-missav-slug="${slug}">` +
        `${badgePart}${vltPart}</div>`
    );
}

/**
 * 网格 HTML：`div.grid > 包装 DIV > .thumbnail.group`（初始页布局）。
 *
 * 包装 DIV **不能**带 `grid-cols` 类：`getMissavGridCell` 用它区分「包装节点」
 * 与「直接子卡片」，真实站点包装层同样没有该类。
 */
function gridHtml(cards: readonly string[]): string {
    return `<div class="grid">${cards.map((card) => `<div class="pgrid-cell">${card}</div>`).join('')}</div>`;
}

/** 只解析单张卡片（优先级判定用）。 */
function parseCard(html: string): HTMLElement {
    return new DOMParser()
        .parseFromString(`<div class="grid">${html}</div>`, 'text/html')
        .querySelector<HTMLElement>('.thumbnail.group')!;
}

const cells = (): HTMLElement[] =>
    Array.from(document.querySelectorAll<HTMLElement>('.grid > div'));

const isFolded = (cell: HTMLElement): boolean =>
    cell.hasAttribute(MSF_GROUP_FOLDED_ATTR) && cell.style.display === 'none';

const cardOf = (cell: HTMLElement): HTMLElement => cell.querySelector<HTMLElement>('.thumbnail.group')!;

const click = (el: Element): MouseEvent => {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    el.dispatchEvent(event);
    return event;
};

let activePlugins: Array<{ destroy(): void }> = [];

async function startGroupPlugin(): Promise<MissavCardGroupPlugin> {
    const plugin = new MissavCardGroupPlugin();
    activePlugins.push(plugin);
    await plugin.handle();
    return plugin;
}

beforeEach(() => {
    vi.stubGlobal('localStorage', createStorage());
});

afterEach(() => {
    for (const plugin of activePlugins) plugin.destroy();
    activePlugins = [];
    document.body.innerHTML = '';
    history.replaceState({}, '', '/cn/new');
    vi.unstubAllGlobals();
});

describe('标题归一化与双校验', () => {
    it('去番号前缀、字幕词与空括号，仅保留字母/数字/CJK', () => {
        expect(normalizeMissavCardTitle('DEMO-100 测试视频示例标题完整版 中文字幕', 'DEMO-100')).toBe(TITLE_A);
        expect(normalizeMissavCardTitle('【DEMO-100】测试视频示例标题…', 'DEMO-100')).toBe('测试视频示例标题');
        expect(normalizeMissavCardTitle('demo_100 测试视频示例标题 (4k)', 'DEMO-100')).toBe('测试视频示例标题');
    });

    it('前缀截断与字幕词差异视为同一作品，不同标题不兼容', () => {
        expect(areTitlesCompatible('测试视频示例标题', TITLE_A)).toBe(true);
        expect(areTitlesCompatible('', TITLE_A)).toBe(false);
        expect(areTitlesCompatible(TITLE_A, TITLE_B)).toBe(false);
    });

    it('同番号 + 同标题合并为两组（不同标题各自一组），占位卡片被跳过', () => {
        const placeholder =
            '<div class="thumbnail group" x-show="! items.length" style="display: none;">' +
            '<a href="javascript:;">占位</a></div>';
        document.body.innerHTML = gridHtml([
            cardHtml('demo-100', TITLE_A),
            cardHtml('demo-100-chinese-subtitle', `${TITLE_A} 中文字幕`),
            cardHtml('demo-100-leak', TITLE_B),
            cardHtml('demo-100-hd', `${TITLE_B} HD`)
        ]);
        document.querySelector('.grid')!.insertAdjacentHTML('beforeend', placeholder);

        const plans = planMissavCardGroups(document);
        expect(plans).toHaveLength(2);
        const [groupA, groupB] = plans;
        expect(groupA.lead.carNum).toBe('DEMO-100');
        // 中文字幕版（优先级 2）作主卡，普通版被折叠
        expect(groupA.lead.slug).toBe('demo-100-chinese-subtitle');
        expect(groupA.members.map((m) => m.slug)).toEqual(['demo-100']);
        expect(groupB.members.map((m) => m.slug)).toEqual(['demo-100-hd']);
    });
});

describe('版本优先级识别', () => {
    it('可见红标（bg-red-800）优先于蓝标（bg-blue-800）与普通版', () => {
        const red = parseCard(cardHtml('demo-200', TITLE_A, badge('中文字幕', 'bg-red-800')));
        const blue = parseCard(cardHtml('demo-200', TITLE_A, badge('蓝标变体', 'bg-blue-800')));
        const plain = parseCard(cardHtml('demo-200', TITLE_A));

        expect(detectMissavCardVariantPriority(red, 'demo-200')).toEqual({ priority: 2, label: '中文字幕' });
        expect(detectMissavCardVariantPriority(blue, 'demo-200')).toEqual({ priority: 1, label: '蓝标变体' });
        expect(detectMissavCardVariantPriority(plain, 'demo-200')).toEqual({ priority: 0, label: '其他版本' });
    });

    it('Alpine 内联 display:none 的角标（自身或祖先 a）绝不被误判', () => {
        const hiddenAnchor = parseCard(
            cardHtml('demo-201', TITLE_A, badge('中文字幕', 'bg-red-800', '', 'style="display: none;"'))
        );
        const hiddenSpan = parseCard(
            cardHtml('demo-201', TITLE_A, badge('中文字幕', 'bg-red-800', 'style="display: none;"'))
        );
        expect(detectMissavCardVariantPriority(hiddenAnchor, 'demo-201').priority).toBe(0);
        expect(detectMissavCardVariantPriority(hiddenSpan, 'demo-201').priority).toBe(0);
    });

    it('无可见角标时按 slug 后缀兜底', () => {
        const chinese = parseCard(cardHtml('demo-202-chinese-subtitle', TITLE_A));
        const uncensored = parseCard(cardHtml('demo-203-uncensored', TITLE_A));
        expect(detectMissavCardVariantPriority(chinese, 'demo-202-chinese-subtitle')).toEqual({
            priority: 2,
            label: '中文字幕'
        });
        expect(detectMissavCardVariantPriority(uncensored, 'demo-203-uncensored')).toEqual({
            priority: 1,
            label: '蓝标版'
        });
    });
});

describe('插件折叠与展开', () => {
    /** 主卡 A（红标）+ 他组 X + 同组 B/C，用于验证还位顺序。 */
    function mountMixedGrid(): void {
        document.body.innerHTML = gridHtml([
            cardHtml('demo-300', TITLE_A, badge('中文字幕', 'bg-red-800')),
            cardHtml('demo-400', TITLE_B),
            cardHtml('demo-300', TITLE_A),
            cardHtml('demo-300-leak', TITLE_A)
        ]);
    }

    it('折叠仅保留主卡，展开后成员紧随主卡，收起后精确还位', async () => {
        mountMixedGrid();
        await startGroupPlugin();

        const [cellA, cellX, cellB, cellC] = cells();
        expect(isFolded(cellB)).toBe(true);
        expect(isFolded(cellC)).toBe(true);
        expect(isFolded(cellA)).toBe(false);

        const cover = cardOf(cellA).querySelector<HTMLElement>('.relative')!;
        const toggle = cover.querySelector<HTMLElement>('.jhs-missav-group-toggle')!;
        // 展开按钮嵌在封面左上角（不占卡片高度）
        expect(toggle.parentElement).toBe(cover);
        expect(toggle.textContent).toBe('+2');
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        expect(toggle.getAttribute('aria-label')).toBe('展开同番号的 2 个其他版本');
        expect(toggle.getAttribute('title')).toContain('demo-300');

        click(toggle);
        const grid = document.querySelector('.grid')!;
        expect(Array.from(grid.children)).toEqual([cellA, cellB, cellC, cellX]);
        expect(isFolded(cellB)).toBe(false);
        expect(isFolded(cellC)).toBe(false);
        // 展开态标识落在卡片本体（描边样式按 .thumbnail.group[data-jhs-group-expanded] > .relative 匹配）
        expect(cardOf(cellA).getAttribute('data-jhs-group-expanded')).toBe('lead');
        expect(cardOf(cellB).getAttribute('data-jhs-group-expanded')).toBe('member');

        // 成员封面左上角静默角标：2/3、3/3，title 为版本标签
        const pillB = cardOf(cellB).querySelector<HTMLElement>('.relative .jhs-missav-group-member-pill')!;
        const pillC = cardOf(cellC).querySelector<HTMLElement>('.relative .jhs-missav-group-member-pill')!;
        expect(pillB.textContent).toBe('2/3');
        expect(pillB.getAttribute('title')).toBe('其他版本');
        expect(pillC.textContent).toBe('3/3');
        expect(cardOf(cellA).querySelector<HTMLElement>('.jhs-missav-group-toggle')!.textContent).toBe('收起');
        expect(cardOf(cellA).querySelector<HTMLElement>('.jhs-missav-group-toggle')!.getAttribute('aria-expanded')).toBe(
            'true'
        );

        click(cardOf(cellA).querySelector('.jhs-missav-group-toggle')!);
        expect(Array.from(grid.children)).toEqual([cellA, cellX, cellB, cellC]);
        expect(isFolded(cellB)).toBe(true);
        expect(isFolded(cellC)).toBe(true);
        expect(cardOf(cellA).hasAttribute('data-jhs-group-expanded')).toBe(false);
        expect(document.querySelector('.jhs-missav-group-member-pill')).toBeNull();
    });

    it('绝不在卡片底部渲染按钮、也不在卡底加成员药丸（不撑高卡片）', async () => {
        mountMixedGrid();
        await startGroupPlugin();

        const card = cardOf(cells()[0]);
        expect(card.querySelector('.jhs-missav-group-toggle')!.parentElement).toBe(
            card.querySelector('.relative')
        );
        expect(card.querySelector('.jhs-missav-group-member-tag')).toBeNull();
        // 卡片自身只保留原生结构与封面内控件
        expect(card.querySelector(':scope > .jhs-missav-group-toggle')).toBeNull();
    });

    it('跳过 Alpine 骨架占位且不改写其 display:none', async () => {
        document.body.innerHTML = gridHtml([
            cardHtml('demo-310', TITLE_A),
            cardHtml('demo-310-leak', TITLE_A)
        ]);
        const grid = document.querySelector('.grid')!;
        grid.insertAdjacentHTML(
            'beforeend',
            '<div class="thumbnail group" x-show="! items.length" style="display: none;">' +
                '<a href="javascript:;">占位</a></div>'
        );

        await startGroupPlugin();
        const placeholder = document.querySelector<HTMLElement>('[x-show]')!;
        expect(placeholder.style.display).toBe('none');
        expect(placeholder.hasAttribute(MSF_GROUP_FOLDED_ATTR)).toBe(false);
        expect(placeholder.querySelector('.jhs-missav-group-toggle')).toBeNull();
    });

    it('筛选隐藏原主卡后由次卡顶替并重新折叠', async () => {
        document.body.innerHTML = gridHtml([
            cardHtml('demo-500', TITLE_A, badge('中文字幕', 'bg-red-800')),
            cardHtml('demo-500-leak', TITLE_A, badge('蓝标变体', 'bg-blue-800')),
            cardHtml('demo-500-hd', TITLE_A)
        ]);
        await startGroupPlugin();

        const [cellA, cellB, cellC] = cells();
        expect(cardOf(cellA).querySelector('.jhs-missav-group-toggle')).not.toBeNull();

        cellA.setAttribute('data-msf-saved-hidden', '1');
        document.dispatchEvent(new CustomEvent('jhs-missav-filter-changed'));

        expect(cellA.hasAttribute(MSF_GROUP_FOLDED_ATTR)).toBe(false);
        expect(cardOf(cellA).querySelector('.jhs-missav-group-toggle')).toBeNull();
        expect(cardOf(cellB).querySelector('.jhs-missav-group-toggle')?.textContent).toBe('+1');
        expect(isFolded(cellC)).toBe(true);
    });
});

describe('筛选栈内联开关与全局开关', () => {
    function mount(): void {
        document.body.innerHTML =
            '<div class="jhs-missav-filter-stack"></div>' +
            gridHtml([
                cardHtml('demo-600', TITLE_A, badge('中文字幕', 'bg-red-800')),
                cardHtml('demo-600-leak', TITLE_A),
                cardHtml('demo-600-hd', TITLE_A)
            ]);
    }

    it('收藏页默认不折叠、不渲染任何开关', async () => {
        history.replaceState({}, '', '/cn/saved');
        mount();
        await startGroupPlugin();

        expect(document.querySelector('.jhs-missav-group-bar')).toBeNull();
        expect(document.querySelector('.jhs-missav-group-inline-toggle')).toBeNull();
        expect(document.querySelector('.jhs-missav-group-toggle')).toBeNull();
        for (const cell of cells()) expect(isFolded(cell)).toBe(false);
    });

    it('筛选栈末尾内联开关一键全页展开/恢复并持久化开关（无独立灰条）', async () => {
        mount();
        await startGroupPlugin();

        const stack = document.querySelector<HTMLElement>('.jhs-missav-filter-stack')!;
        expect(document.querySelector('.jhs-missav-group-bar')).toBeNull();
        const inline = stack.querySelector<HTMLElement>('.jhs-missav-group-inline-toggle')!;
        expect(stack.lastElementChild).toBe(inline);
        expect(inline.textContent).toBe('已折叠 1 组');
        expect(inline.getAttribute('aria-pressed')).toBe('true');

        click(inline);
        expect(localStorage.getItem('jhs_missav_card_group_enabled')).toBe('0');
        for (const cell of cells()) expect(isFolded(cell)).toBe(false);
        expect(document.querySelector('.jhs-missav-group-toggle')).toBeNull();
        const reopened = stack.querySelector<HTMLElement>('.jhs-missav-group-inline-toggle')!;
        expect(reopened.textContent).toBe('已全部展开');
        expect(reopened.getAttribute('aria-pressed')).toBe('false');

        click(reopened);
        expect(localStorage.getItem('jhs_missav_card_group_enabled')).toBe('1');
        expect(isFolded(cells()[1])).toBe(true);
        expect(stack.querySelector<HTMLElement>('.jhs-missav-group-inline-toggle')!.textContent).toBe(
            '已折叠 1 组'
        );
    });

    it('无筛选栈（首页等）不插入独立灰条，仅保留封面开关', async () => {
        document.body.innerHTML = gridHtml([
            cardHtml('demo-650', TITLE_A, badge('中文字幕', 'bg-red-800')),
            cardHtml('demo-650-leak', TITLE_A)
        ]);
        await startGroupPlugin();

        expect(document.querySelector('.jhs-missav-group-bar')).toBeNull();
        expect(document.querySelector('.jhs-missav-group-inline-toggle')).toBeNull();
        expect(document.querySelector('.jhs-missav-group-toggle')?.textContent).toBe('+1');
    });

    it('油猴菜单「合并同番号」切换全局折叠并持久化', async () => {
        const registered: Array<{ name: string; callback: () => void }> = [];
        vi.stubGlobal('GM_registerMenuCommand', (name: string, callback: () => void) => {
            registered.push({ name, callback });
            return registered.length;
        });

        mount();
        await startGroupPlugin();

        expect(registered).toHaveLength(1);
        expect(registered[0].name).toContain('合并同番号');

        registered[0].callback();
        expect(localStorage.getItem('jhs_missav_card_group_enabled')).toBe('0');
        for (const cell of cells()) expect(isFolded(cell)).toBe(false);

        registered[0].callback();
        expect(localStorage.getItem('jhs_missav_card_group_enabled')).toBe('1');
        expect(isFolded(cells()[1])).toBe(true);
    });
});

describe('预览插件白名单', () => {
    async function startPreviewPlugin(): Promise<{ destroy(): void }> {
        const plugin = new MissavVideoPreviewPlugin();
        activePlugins.push(plugin);
        await plugin.handle();
        return plugin;
    }

    it('封面左上角折叠胶囊点击被放行，卡片本体仍拦截', async () => {
        document.body.innerHTML = gridHtml([
            cardHtml('demo-700', TITLE_A, '<button type="button" class="jhs-missav-group-toggle">+1</button>')
        ]);
        const openSpy = vi.fn();
        (window as unknown as Record<string, unknown>).layer = { open: openSpy };

        await startPreviewPlugin();

        const toggle = document.querySelector<HTMLElement>('.jhs-missav-group-toggle')!;
        expect(click(toggle).defaultPrevented).toBe(false);
        expect(openSpy).not.toHaveBeenCalled();

        const cover = document.querySelector<HTMLElement>('.thumbnail.group a')!;
        expect(click(cover).defaultPrevented).toBe(true);
        expect(openSpy).toHaveBeenCalledTimes(1);
    });
});

describe('missav-card-group.css（抵消 .aspect-w-16 > * 全幅拉伸）', () => {
    const css = readFileSync('src/styles/missav-card-group/missav-card-group.css', 'utf8');

    /** 取 `selector` 起始处声明的第一个规则块内容。 */
    const ruleBlock = (selector: string): string => {
        const at = css.indexOf(selector);
        expect(at).toBeGreaterThanOrEqual(0);
        const open = css.indexOf('{', at);
        const close = css.indexOf('}', open);
        expect(open).toBeGreaterThan(at);
        expect(close).toBeGreaterThan(open);
        return css.slice(open + 1, close);
    };

    it('折叠胶囊显式重置 right/bottom/width 与宽高上限', () => {
        const rule = ruleBlock('.aspect-w-16 > .jhs-missav-group-toggle,');
        expect(rule).toContain('right: auto;');
        expect(rule).toContain('bottom: auto;');
        expect(rule).toContain('width: auto;');
        expect(rule).toContain('max-width: max-content;');
    });

    it('成员角标显式重置 right/bottom/width 与宽高上限', () => {
        const rule = ruleBlock('.aspect-w-16 > .jhs-missav-group-member-pill,');
        expect(rule).toContain('right: auto;');
        expect(rule).toContain('bottom: auto;');
        expect(rule).toContain('width: auto;');
        expect(rule).toContain('max-width: max-content;');
    });

    it('存在组级收藏聚合徽标时隐去主卡原有收藏徽标与纯空态占位，并定义虚线模式', () => {
        expect(css).toContain('.jhs-missav-card-meta:has(> .jhs-missav-group-saved-badge)');
        expect(css).toContain('> .jhs-missav-saved-badge:not(.jhs-missav-group-saved-badge)');
        expect(css).toContain('> .jhs-missav-vlt-tags:not(:has(> .jhs-missav-vlt-tag))');
        const dashedRule = ruleBlock('.jhs-missav-saved-badge.jhs-missav-group-saved-badge.is-dashed {');
        expect(dashedRule).toContain('dashed');
    });
});

describe('折叠态 MissAV 收藏聚合显示', () => {
    it('纯函数：无收藏/仅主卡收藏不替换；仅折叠成员收藏走虚线态；多个收藏显示 ×N', () => {
        // 0 收藏
        document.body.innerHTML = gridHtml([
            cardHtml('demo-800', TITLE_A, badge('中文字幕', 'bg-red-800'), metaHtml('demo-800', false)),
            cardHtml('demo-800-leak', TITLE_A, '', metaHtml('demo-800-leak', false))
        ]);
        expect(summarizeGroupSaved(planMissavCardGroups(document)[0]).shouldRenderBadge).toBe(false);

        // 仅主卡收藏（1 个）
        document.body.innerHTML = gridHtml([
            cardHtml('demo-801', TITLE_A, badge('中文字幕', 'bg-red-800'), metaHtml('demo-801', true)),
            cardHtml('demo-801-leak', TITLE_A, '', metaHtml('demo-801-leak', false))
        ]);
        const leadOnly = summarizeGroupSaved(planMissavCardGroups(document)[0]);
        expect(leadOnly.totalSaved).toBe(1);
        expect(leadOnly.leadSaved).toBe(true);
        expect(leadOnly.shouldRenderBadge).toBe(false);
        expect(leadOnly.dashed).toBe(false);

        // 仅折叠成员收藏（1 个，主卡未收藏）→ 虚线模式、无 ×1
        document.body.innerHTML = gridHtml([
            cardHtml('demo-802', TITLE_A, badge('中文字幕', 'bg-red-800'), metaHtml('demo-802', false)),
            cardHtml('demo-802-leak', TITLE_A, '', metaHtml('demo-802-leak', true)),
            cardHtml('demo-802-hd', TITLE_A, '', metaHtml('demo-802-hd', false))
        ]);
        const hiddenSingle = summarizeGroupSaved(planMissavCardGroups(document)[0]);
        expect(hiddenSingle.totalSaved).toBe(1);
        expect(hiddenSingle.leadSaved).toBe(false);
        expect(hiddenSingle.shouldRenderBadge).toBe(true);
        expect(hiddenSingle.dashed).toBe(true);
        expect(hiddenSingle.countLabel).toBe('');

        // 2 个收藏且主卡未收藏 → 虚线模式 + ×2
        document.body.innerHTML = gridHtml([
            cardHtml('demo-803', TITLE_A, badge('中文字幕', 'bg-red-800'), metaHtml('demo-803', false)),
            cardHtml('demo-803-leak', TITLE_A, '', metaHtml('demo-803-leak', true)),
            cardHtml('demo-803-hd', TITLE_A, '', metaHtml('demo-803-hd', true))
        ]);
        const hiddenMulti = summarizeGroupSaved(planMissavCardGroups(document)[0]);
        expect(hiddenMulti.totalSaved).toBe(2);
        expect(hiddenMulti.leadSaved).toBe(false);
        expect(hiddenMulti.dashed).toBe(true);
        expect(hiddenMulti.countLabel).toBe('×2');

        // 3 个收藏且含主卡 → 实心模式 + ×3
        document.body.innerHTML = gridHtml([
            cardHtml('demo-804', TITLE_A, badge('中文字幕', 'bg-red-800'), metaHtml('demo-804', true)),
            cardHtml('demo-804-leak', TITLE_A, '', metaHtml('demo-804-leak', true)),
            cardHtml('demo-804-hd', TITLE_A, '', metaHtml('demo-804-hd', true))
        ]);
        const allThree = summarizeGroupSaved(planMissavCardGroups(document)[0]);
        expect(allThree.totalSaved).toBe(3);
        expect(allThree.leadSaved).toBe(true);
        expect(allThree.dashed).toBe(false);
        expect(allThree.countLabel).toBe('×3');
    });

    it('折叠成员已收藏但主卡未收藏时渲染虚线徽标，展开后各自还原，不污染 data-missav-saved', async () => {
        document.body.innerHTML = gridHtml([
            cardHtml('demo-810', TITLE_A, badge('中文字幕', 'bg-red-800'), metaHtml('demo-810', false)),
            cardHtml('demo-810-leak', TITLE_A, '', metaHtml('demo-810-leak', true)),
            cardHtml('demo-810-hd', TITLE_A, '', metaHtml('demo-810-hd', false))
        ]);
        await startGroupPlugin();

        const [cellA, cellB, cellC] = cells();
        const leadMeta = cardOf(cellA).querySelector<HTMLElement>('.jhs-missav-card-meta')!;
        const aggBadge = leadMeta.querySelector<HTMLElement>('.jhs-missav-group-saved-badge')!;
        expect(aggBadge.classList.contains('is-dashed')).toBe(true);
        expect(aggBadge.dataset.jhsGroupSavedState).toBe('dashed');
        expect(aggBadge.querySelector('.jhs-missav-group-saved-count')).toBeNull();
        expect(aggBadge.querySelector('svg')?.getAttribute('fill')).toBe('none');
        expect(leadMeta.dataset.missavSaved).toBe('no');
        expect(isMissavCardSaved(cardOf(cellA))).toBe(false);
        expect(isMissavCardSaved(cardOf(cellB))).toBe(true);

        // 展开：移除聚合徽标，各卡片显示自身原生状态
        click(cardOf(cellA).querySelector('.jhs-missav-group-toggle')!);
        expect(document.querySelector('.jhs-missav-group-saved-badge')).toBeNull();
        expect(cardOf(cellA).querySelector('.jhs-missav-saved-badge')).toBeNull();
        expect(cardOf(cellB).querySelector('.jhs-missav-saved-badge')).not.toBeNull();
        expect(cardOf(cellC).querySelector('.jhs-missav-saved-badge')).toBeNull();

        // 再收起：虚线聚合徽标恢复
        click(cardOf(cellA).querySelector('.jhs-missav-group-toggle')!);
        expect(
            cardOf(cellA).querySelector('.jhs-missav-group-saved-badge.is-dashed')
        ).not.toBeNull();
    });

    it('主卡与多个折叠成员均已收藏时显示实心 ×2 / ×3，仅主卡收藏时不额外注入聚合徽标', async () => {
        document.body.innerHTML = gridHtml([
            cardHtml('demo-820', TITLE_A, badge('中文字幕', 'bg-red-800'), metaHtml('demo-820', true, true)),
            cardHtml('demo-820-leak', TITLE_A, '', metaHtml('demo-820-leak', true)),
            cardHtml('demo-820-hd', TITLE_A, '', metaHtml('demo-820-hd', true)),
            cardHtml('demo-821', TITLE_B, badge('中文字幕', 'bg-red-800'), metaHtml('demo-821', true)),
            cardHtml('demo-821-leak', TITLE_B, '', metaHtml('demo-821-leak', false))
        ]);
        await startGroupPlugin();

        const [cellA, , , cellB] = cells();
        const aggA = cardOf(cellA).querySelector<HTMLElement>('.jhs-missav-group-saved-badge')!;
        expect(aggA.classList.contains('is-dashed')).toBe(false);
        expect(aggA.dataset.jhsGroupSavedState).toBe('solid');
        expect(aggA.querySelector('.jhs-missav-group-saved-count')?.textContent).toBe('×3');
        expect(aggA.querySelector('svg')?.getAttribute('fill')).toBe('currentColor');
        // 原生清单标签保持存在
        expect(cardOf(cellA).querySelector('.jhs-missav-vlt-tag')?.textContent).toBe('清单A');

        // 仅主卡收藏的一组不额外插入聚合徽标
        expect(cardOf(cellB).querySelector('.jhs-missav-group-saved-badge')).toBeNull();
        expect(cardOf(cellB).querySelector('.jhs-missav-saved-badge')).not.toBeNull();

        // 筛选隐藏一个已收藏成员 → 自动重算为 ×2
        cells()[2].setAttribute(MSF_STATUS_HIDDEN_ATTR, '1');
        document.dispatchEvent(new CustomEvent('jhs-missav-filter-changed'));
        expect(
            cardOf(cells()[0]).querySelector('.jhs-missav-group-saved-count')?.textContent
        ).toBe('×2');

        // 恢复该成员并隐藏原主卡 → 剩余两张已收藏成员中第一张顶替为新主卡，仍显示实心 ×2
        cells()[2].removeAttribute(MSF_STATUS_HIDDEN_ATTR);
        cellA.setAttribute(MSF_STATUS_HIDDEN_ATTR, '1');
        document.dispatchEvent(new CustomEvent('jhs-missav-filter-changed'));
        expect(
            cardOf(cells()[1]).querySelector('.jhs-missav-group-saved-count')?.textContent
        ).toBe('×2');
    });

    it('两个折叠成员收藏且主卡未收藏时同时显示虚线态与 ×2', async () => {
        document.body.innerHTML = gridHtml([
            cardHtml('demo-830', TITLE_A, badge('中文字幕', 'bg-red-800'), metaHtml('demo-830', false)),
            cardHtml('demo-830-leak', TITLE_A, '', metaHtml('demo-830-leak', true)),
            cardHtml('demo-830-hd', TITLE_A, '', metaHtml('demo-830-hd', true))
        ]);
        await startGroupPlugin();

        const agg = cardOf(cells()[0]).querySelector<HTMLElement>('.jhs-missav-group-saved-badge')!;
        expect(agg.classList.contains('is-dashed')).toBe(true);
        expect(agg.querySelector('.jhs-missav-group-saved-count')?.textContent).toBe('×2');

        // 筛选隐藏一个折叠成员 → 仅剩 1 个折叠成员收藏，仍保持虚线态且移除 ×2
        cells()[2].setAttribute(MSF_STATUS_HIDDEN_ATTR, '1');
        document.dispatchEvent(new CustomEvent('jhs-missav-filter-changed'));
        const updated = cardOf(cells()[0]).querySelector<HTMLElement>('.jhs-missav-group-saved-badge')!;
        expect(updated.classList.contains('is-dashed')).toBe(true);
        expect(updated.querySelector('.jhs-missav-group-saved-count')).toBeNull();
    });

    it('折叠成员异步更新 data-missav-saved 后自动刷新主卡聚合徽标', async () => {
        document.body.innerHTML = gridHtml([
            cardHtml('demo-840', TITLE_A, badge('中文字幕', 'bg-red-800'), metaHtml('demo-840', false)),
            cardHtml('demo-840-leak', TITLE_A, '', metaHtml('demo-840-leak', false))
        ]);
        await startGroupPlugin();
        expect(cardOf(cells()[0]).querySelector('.jhs-missav-group-saved-badge')).toBeNull();

        const memberMeta = cardOf(cells()[1]).querySelector<HTMLElement>('.jhs-missav-card-meta')!;
        memberMeta.dataset.missavSaved = 'yes';
        memberMeta.dataset.metaSig = 'demo-840-leak#1#';
        await new Promise((resolve) => setTimeout(resolve, 180));

        expect(
            cardOf(cells()[0]).querySelector('.jhs-missav-group-saved-badge.is-dashed')
        ).not.toBeNull();
    });

    it('全局展开（内联开关）移除全部组级收藏聚合徽标', async () => {
        document.body.innerHTML =
            '<div class="jhs-missav-filter-stack"></div>' +
            gridHtml([
                cardHtml('demo-850', TITLE_A, badge('中文字幕', 'bg-red-800'), metaHtml('demo-850', false)),
                cardHtml('demo-850-leak', TITLE_A, '', metaHtml('demo-850-leak', true))
            ]);
        await startGroupPlugin();
        expect(document.querySelector('.jhs-missav-group-saved-badge.is-dashed')).not.toBeNull();

        click(document.querySelector('.jhs-missav-group-inline-toggle')!);
        expect(document.querySelector('.jhs-missav-group-saved-badge')).toBeNull();
    });
});

describe('站方全量错标「中文字幕」时按 slug 后缀纠偏主卡', () => {
    it('JUQ-963 三张卡均带红底中文字幕角标时，优先选 -chinese-subtitle 为主卡', () => {
        document.body.innerHTML = gridHtml([
            cardHtml('juq-963', TITLE_A, badge('中文字幕', 'bg-red-800')),
            cardHtml('juq-963-uncensored-leak', TITLE_A, badge('中文字幕', 'bg-red-800')),
            cardHtml('juq-963-chinese-subtitle', TITLE_A, badge('中文字幕', 'bg-red-800'))
        ]);

        const [plan] = planMissavCardGroups(document);
        expect(plan.lead.slug).toBe('juq-963-chinese-subtitle');
        expect(plan.lead.label).toBe('中文字幕');
        expect(plan.members.map((m) => ({ slug: m.slug, label: m.label }))).toEqual([
            { slug: 'juq-963-uncensored-leak', label: '蓝标版' },
            { slug: 'juq-963', label: '其他版本' }
        ]);
    });

    it('无 -chinese-subtitle 后缀但全组均错标中文字幕时，优先选 -uncensored', () => {
        document.body.innerHTML = gridHtml([
            cardHtml('juq-964', TITLE_A, badge('中文字幕', 'bg-red-800')),
            cardHtml('juq-964-uncensored-leak', TITLE_A, badge('中文字幕', 'bg-red-800'))
        ]);

        const [plan] = planMissavCardGroups(document);
        expect(plan.lead.slug).toBe('juq-964-uncensored-leak');
        expect(plan.lead.label).toBe('蓝标版');
        expect(plan.members.map((m) => m.slug)).toEqual(['juq-964']);
    });

    it('仅单张卡带红底中文字幕角标（角标有区分度）时仍按 DOM 角标选主卡', () => {
        document.body.innerHTML = gridHtml([
            cardHtml('demo-965', TITLE_A),
            cardHtml('demo-965-b', TITLE_A, badge('中文字幕', 'bg-red-800'))
        ]);

        const [plan] = planMissavCardGroups(document);
        expect(plan.lead.slug).toBe('demo-965-b');
    });
});
