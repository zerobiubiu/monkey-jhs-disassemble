// @vitest-environment jsdom
/**
 * JavDB 侧 MissAV 收藏展示与筛选回归测试（jsdom）。
 *
 * 覆盖：
 * 1. 列表卡片心形角标注入/更新/清除：不改 `.status-tag`、不侵入 `.jhs-vlt-tags-display`；
 * 2. 纯图标角标（无文字/计数）的 `title`/`aria-label` 变体溯源与跳转提示；
 * 3. 详情页在 `.movie-panel-info`（评价按钮上方）展示 MissAV 收藏状态行（未收藏/单变体/多变体/无快照/实时更新/不侵入 `#otherSiteBox`）；
 * 4. 筛选栏无数据不挂载、有数据时计数/包含/排除/双击单选/交集显隐；
 * 5. 索引更新（GM 变更同路径）实时刷新卡片与计数并广播事件。
 */
import { readFileSync } from 'node:fs';

import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';

import {
    DEFAULT_MISSAV_ORIGIN,
    buildMissavVideoUrl,
    pickPrimaryMissavSlug
} from '@components/car-status-sync/javdb-missav-saved';
import { initPageContext } from '@platform/runtime/page-context';
import { FILTER_BAR_PRIORITY } from '@platform/site/list-mount';

import {
    MISSAV_SAVED_HIDDEN_ATTR,
    MISSAV_SAVED_INDEX_EVENT,
    collectMissavSavedCounts,
    destroyMissavSavedFilterScope,
    refreshMissavSavedFilterBar,
    setMissavSavedFilterData
} from '@plugins/car-status-sync/javdb-saved/javdb-missav-saved-filter';
import { JavdbMissavSavedPlugin } from '@plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin';
import {
    CARD_BADGE_ATTR,
    CARD_BADGE_SELECTOR,
    CARD_INLINE_TAG_SELECTOR,
    DETAIL_SAVED_ROW_SELECTOR,
    LEGACY_CARD_ROW_SELECTOR,
    applyMissavSavedIndex,
    getDetailCarNum,
    renderAllMissavSavedCards,
    renderDetailMissavSaved
} from '@plugins/car-status-sync/javdb-saved/javdb-missav-saved-render';
import {
    readMissavSavedIndexFromGM,
    subscribeMissavSavedGMChanges,
    type MissavSavedIndex
} from '@plugins/car-status-sync/missav-saved-protocol';

vi.mock('@plugins/car-status-sync/missav-saved-protocol', async (importOriginal) => {
    const actual = await importOriginal<Record<string, unknown>>();
    return {
        ...actual,
        readMissavSavedIndexFromGM: vi.fn(),
        subscribeMissavSavedGMChanges: vi.fn()
    };
});

/** 构造收藏索引。 */
function makeIndex(byCarNum: Record<string, string[]>, revision = 1): MissavSavedIndex {
    const map = new Map(Object.entries(byCarNum));
    let count = 0;
    for (const slugs of map.values()) count += slugs.length;
    return { byCarNum: map, revision, count, carCount: map.size, ts: revision, ready: true };
}

/** 构造单张列表卡片。 */
function card(id: string, carNum: string, statusTag = ''): string {
    return `<div class="item" id="${id}">
        <a class="box" href="/v/${id}">
            <div class="cover"><img src="/covers/${id}.jpg" alt=""></div>
            <div class="video-title"><strong>${carNum}</strong></div>
            <div class="meta">2024-01-01</div>
            ${statusTag}
            <div class="jhs-vlt-tags-display"><span class="jhs-vlt-tag-link">清单A</span></div>
        </a>
    </div>`;
}

/** 构造列表页骨架（含可用的筛选栈挂载锚点）。 */
function buildListPage(cards: string): void {
    document.body.innerHTML = `<section><div>
        <div class="movie-list">${cards}</div>
    </div></section>`;
}

/**
 * 进入真实列表页上下文（jsdom 默认 URL 非 JavDB，需补 `$` 让 `.movie-list` 被检测到）。
 *
 * @param cards 列表页卡片 HTML（缺省为空列表）
 */
function initListPageContext(cards = ''): void {
    buildListPage(cards);
    vi.stubGlobal('$', (selector: string) => document.querySelectorAll(selector));
    window.history.replaceState({}, '', '/');
    initPageContext();
}

/** 取筛选芯片。 */
function chip(value: string): HTMLElement {
    const el = document.querySelector<HTMLElement>(
        `.jhs-missav-saved-filter-chip[data-value="${value}"]`
    );
    if (!el) throw new Error(`未找到芯片: ${value}`);
    return el;
}

/** 当前可见卡片 id。 */
function visibleItemIds(): string[] {
    return Array.from(document.querySelectorAll<HTMLElement>('.movie-list .item'))
        .filter((item) => item.style.display !== 'none')
        .map((item) => item.id);
}

afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    destroyMissavSavedFilterScope();
    setMissavSavedFilterData(null);
    document.body.innerHTML = '';
});

describe('MissAV 主变体与视频页 URL', () => {
    it('按中文字幕 > 蓝标 > 其他变体 > 原版优先级选主跳转 slug', () => {
        expect(pickPrimaryMissavSlug([])).toBe('');
        expect(pickPrimaryMissavSlug(['royd-380'])).toBe('royd-380');
        expect(pickPrimaryMissavSlug(['royd-380', 'royd-380-chinese-subtitle'])).toBe(
            'royd-380-chinese-subtitle'
        );
        expect(
            pickPrimaryMissavSlug(['royd-380', 'royd-380-uncensored-leak', 'royd-380-4k'])
        ).toBe('royd-380-uncensored-leak');
        expect(pickPrimaryMissavSlug(['royd-380', 'royd-380-4k'])).toBe('royd-380-4k');
        // 中文字幕不在首位也优先
        expect(pickPrimaryMissavSlug(['royd-380', 'royd-380-4k', 'royd-380-chinese-subtitle'])).toBe(
            'royd-380-chinese-subtitle'
        );
    });

    it('自定义域名去尾斜杠；非法/空地址回退默认站点；空 slug 返回空串', () => {
        expect(DEFAULT_MISSAV_ORIGIN).toBe('https://missav.ws');
        expect(buildMissavVideoUrl(DEFAULT_MISSAV_ORIGIN, 'royd-380')).toBe(
            'https://missav.ws/cn/royd-380'
        );
        expect(buildMissavVideoUrl('https://mirror.example.net/', 'royd-380')).toBe(
            'https://mirror.example.net/cn/royd-380'
        );
        expect(buildMissavVideoUrl('not a url', 'royd-380')).toBe('https://missav.ws/cn/royd-380');
        expect(buildMissavVideoUrl('ftp://mirror.example.net', 'royd-380')).toBe(
            'https://missav.ws/cn/royd-380'
        );
        expect(buildMissavVideoUrl(DEFAULT_MISSAV_ORIGIN, '')).toBe('');
    });
});

describe('列表卡片徽标', () => {
    it('徽标挂在封面左下角（心形圆标），不产生撑高卡片的额外行；取消收藏后清除', () => {
        buildListPage(
            card('c1', 'ROYD-380', '<div class="status-tag">已看</div>') +
                card('c2', 'SSIS-001', '<div class="status-tag">想看</div>')
        );
        const index = makeIndex({ 'ROYD-380': ['royd-380', 'royd-380-chinese-subtitle'] });

        renderAllMissavSavedCards(index);

        const item = document.getElementById('c1')!;
        const cover = item.querySelector('.cover')!;
        const badge = cover.querySelector<HTMLElement>(CARD_BADGE_SELECTOR)!;
        expect(badge).not.toBeNull();
        // 直接 append 进封面（最后一个子元素），卡片主信息区完全不变
        expect(cover.lastElementChild).toBe(badge);
        expect(badge.getAttribute(CARD_BADGE_ATTR)).toBe('1');
        // 封面左下角胶囊徽标：心形图标 + MissAV 文案
        expect(badge.textContent?.trim()).toBe('MissAV');
        expect(badge.querySelector('.jhs-javdb-missav-cover-badge-text')).not.toBeNull();
        expect(badge.querySelector('.jhs-javdb-missav-cover-badge-count')).toBeNull();
        expect(badge.querySelector('svg')).not.toBeNull();
        const title = badge.getAttribute('title') ?? '';
        const ariaLabel = badge.getAttribute('aria-label') ?? '';
        for (const text of [title, ariaLabel]) {
            expect(text).toContain('中文字幕');
            expect(text).toContain('royd-380-chinese-subtitle');
            expect(text).toContain('点击直达 MissAV 视频页');
        }

        // 彻底消除旧的独立行：标题后仍是元数据行，卡片外无多余节点
        expect(item.querySelector(LEGACY_CARD_ROW_SELECTOR)).toBeNull();
        expect(item.querySelector('.video-title')!.nextElementSibling?.className).toBe('meta');
        expect(item.querySelectorAll(CARD_BADGE_SELECTOR)).toHaveLength(1);

        // 不破坏状态标签与清单容器
        const statusTag = item.querySelector('.status-tag')!;
        expect(statusTag.textContent).toBe('已看');
        expect(statusTag.querySelector(CARD_BADGE_SELECTOR)).toBeNull();
        const vltDisplay = item.querySelector('.jhs-vlt-tags-display')!;
        expect(vltDisplay.children).toHaveLength(1);
        expect(vltDisplay.querySelector(CARD_BADGE_SELECTOR)).toBeNull();
        expect(item.getAttribute('data-jhs-missav-saved')).toBe('yes');

        // 未收藏卡片只记状态、无徽标
        const other = document.getElementById('c2')!;
        expect(other.querySelector(CARD_BADGE_SELECTOR)).toBeNull();
        expect(other.getAttribute('data-jhs-missav-saved')).toBe('no');

        // 取消收藏：旧徽标与内联标签完整移除
        renderAllMissavSavedCards(makeIndex({}, 2));
        expect(item.querySelector(CARD_BADGE_SELECTOR)).toBeNull();
        expect(item.querySelector(CARD_INLINE_TAG_SELECTOR)).toBeNull();
        expect(item.querySelector('.jhs-status-tags')).toBeNull();
        expect(item.getAttribute('data-jhs-missav-saved')).toBe('no');
    });

    it('历史页面残留的旧独立行被清理，徽标改挂封面左下角', () => {
        buildListPage(
            `<div class="item" id="legacy"><a class="box" href="/v/legacy">
                <div class="cover"><img src="/covers/legacy.jpg" alt=""></div>
                <div class="video-title"><strong>ROYD-380</strong></div>
                <div class="meta">2024-01-01</div>
                <div class="jhs-javdb-missav-saved-row">
                    <span class="jhs-javdb-missav-saved-badge">MissAV 已收藏</span>
                </div>
            </a></div>`
        );

        renderAllMissavSavedCards(makeIndex({ 'ROYD-380': ['royd-380'] }));

        const item = document.getElementById('legacy')!;
        expect(item.querySelector(LEGACY_CARD_ROW_SELECTOR)).toBeNull();
        expect(item.querySelector('.jhs-javdb-missav-saved-badge')).toBeNull();
        expect(item.querySelector('.cover')!.querySelector(CARD_BADGE_SELECTOR)).not.toBeNull();
    });

    it('卡片缺少封面时静默跳过，不写坏状态', () => {
        buildListPage(
            `<div class="item" id="nocover"><a class="box" href="/v/nocover">
                <div class="video-title"><strong>ROYD-380</strong></div>
            </a></div>`
        );

        renderAllMissavSavedCards(makeIndex({ 'ROYD-380': ['royd-380'] }));

        const item = document.getElementById('nocover')!;
        expect(item.querySelector(CARD_BADGE_SELECTOR)).toBeNull();
        expect(item.hasAttribute('data-jhs-missav-saved')).toBe(false);
    });
});

describe('详情页展示 MissAV 收藏状态', () => {
    /** 构造不含繁体 title 的通用详情页骨架（验证三语言兼容）。 */
    function buildDetailPage(carNum = 'ROYD-380', withReviewButtons = true): void {
        document.body.innerHTML = `
            <div class="video-detail">
                <h2 class="title is-4"><strong>${carNum}</strong></h2>
                <nav class="panel movie-panel-info">
                    <div class="panel-block first-block">
                        <strong>番號:</strong>
                        <span class="value">${carNum}</span>
                        <a data-clipboard-text="${carNum}">Copy</a>
                    </div>
                    ${withReviewButtons ? '<div class="panel-block review-buttons"><button type="button">想看</button></div>' : ''}
                    <div id="otherSiteBox" class="panel-block">
                        <div class="site-visit-total">外部访问 共 <b>3</b> 次</div>
                        <div style="display:flex">
                            <a class="site-btn" data-site-id="missAvBtn">
                                <span>missAv</span><span class="site-open-count">5</span>
                            </a>
                        </div>
                    </div>
                </nav>
            </div>`;
        window.history.replaceState({}, '', `/v/${carNum}`);
        initPageContext();
    }

    it('快照缺失时不渲染行；快照就绪但未收藏时展示静默未收藏，不侵入 #otherSiteBox', () => {
        buildDetailPage('ROYD-380');
        expect(getDetailCarNum(document)).toBe('ROYD-380');

        renderDetailMissavSaved(null);
        expect(document.querySelector(DETAIL_SAVED_ROW_SELECTOR)).toBeNull();

        renderDetailMissavSaved(makeIndex({}, 1));
        const row = document.querySelector<HTMLElement>(DETAIL_SAVED_ROW_SELECTOR)!;
        expect(row).not.toBeNull();
        expect(row.getAttribute('data-jhs-missav-saved')).toBe('no');
        expect(row.querySelector('.jhs-detail-missav-saved-empty')?.textContent).toBe('未收藏');
        expect(row.nextElementSibling?.classList.contains('review-buttons')).toBe(true);
        expect(document.querySelector('#otherSiteBox .jhs-site-missav-saved')).toBeNull();
        expect(document.querySelector('.site-open-count')?.textContent).toBe('5');

        // 快照清空/回退为 null 时移除旧行
        renderDetailMissavSaved(null);
        expect(document.querySelector(DETAIL_SAVED_ROW_SELECTOR)).toBeNull();
    });

    it('单变体已收藏渲染单枚直达链接（区分原版与带后缀变体）', () => {
        buildDetailPage('ROYD-380');

        // 原版：单枚链接显示 已收藏 ↗，无变体分隔
        renderDetailMissavSaved(makeIndex({ 'ROYD-380': ['royd-380'] }, 2));
        let link = document.querySelector<HTMLAnchorElement>('.jhs-detail-missav-saved-link.is-single')!;
        expect(link.getAttribute('href')).toBe('https://missav.ws/cn/royd-380');
        expect(link.textContent).toContain('已收藏');
        expect(link.querySelector('.jhs-detail-missav-saved-variant')).toBeNull();

        // 中文字幕：显示 已收藏 + 中文字幕
        renderDetailMissavSaved(
            makeIndex({ 'ROYD-380': ['royd-380-chinese-subtitle'] }, 3),
            'https://mirror.example.net/'
        );
        link = document.querySelector<HTMLAnchorElement>('.jhs-detail-missav-saved-link.is-single')!;
        expect(link.getAttribute('href')).toBe('https://mirror.example.net/cn/royd-380-chinese-subtitle');
        expect(link.querySelector('.jhs-detail-missav-saved-variant')?.textContent).toBe('中文字幕');
    });

    it('多变体已收藏渲染汇总徽标 ×N 与按优先级排序的各变体直达链接', () => {
        buildDetailPage('ROYD-380', false);
        renderDetailMissavSaved(
            makeIndex(
                {
                    'ROYD-380': ['royd-380', 'royd-380-uncensored-leak', 'royd-380-chinese-subtitle']
                },
                4
            )
        );

        const row = document.querySelector<HTMLElement>(DETAIL_SAVED_ROW_SELECTOR)!;
        expect(row.getAttribute('data-jhs-missav-saved')).toBe('yes');
        expect(row.querySelector('.jhs-detail-missav-saved-summary')?.textContent).toContain('×3');
        // 无 .review-buttons 时回退追加到 .movie-panel-info 末尾
        expect(row.parentElement?.classList.contains('movie-panel-info')).toBe(true);

        const links = Array.from(row.querySelectorAll<HTMLAnchorElement>('.jhs-detail-missav-saved-link'));
        expect(links.map((a) => a.getAttribute('data-missav-slug'))).toEqual([
            'royd-380-chinese-subtitle',
            'royd-380-uncensored-leak',
            'royd-380'
        ]);
        expect(links.map((a) => a.getAttribute('href'))).toEqual([
            'https://missav.ws/cn/royd-380-chinese-subtitle',
            'https://missav.ws/cn/royd-380-uncensored-leak',
            'https://missav.ws/cn/royd-380'
        ]);
    });

    it('插件 handle() 在详情页订阅 GM 变更、应用设置项 missAvUrl 并拒绝旧 revision 覆盖', async () => {
        buildDetailPage('ROYD-380');
        vi.stubGlobal('storageManager', {
            getSetting: vi.fn(async () => 'https://custom.example.net/')
        });

        let resolveRead: (index: MissavSavedIndex | null) => void = () => undefined;
        vi.mocked(readMissavSavedIndexFromGM).mockReturnValue(
            new Promise<MissavSavedIndex | null>((resolve) => {
                resolveRead = resolve;
            })
        );
        let pushUpdate: ((index: MissavSavedIndex | null) => void) | null = null;
        vi.mocked(subscribeMissavSavedGMChanges).mockImplementation((onUpdate) => {
            pushUpdate = onUpdate;
            return () => undefined;
        });

        const plugin = new JavdbMissavSavedPlugin();
        const handling = plugin.handle();
        expect(pushUpdate).not.toBeNull();

        // 挂起期间先收到 revision 2（含已收藏变体）
        pushUpdate!(makeIndex({ 'ROYD-380': ['royd-380-chinese-subtitle'] }, 2));
        expect(document.querySelector(DETAIL_SAVED_ROW_SELECTOR)?.getAttribute('data-jhs-missav-saved')).toBe('yes');

        // 较旧的初始读取 revision 1 到达 → 忽略数据，但基址已加载完毕后刷新链接地址
        resolveRead(makeIndex({}, 1));
        await handling;

        const link = document.querySelector<HTMLAnchorElement>('.jhs-detail-missav-saved-link.is-single')!;
        expect(link.getAttribute('href')).toBe('https://custom.example.net/cn/royd-380-chinese-subtitle');

        // 跨标签页更新为未收藏 → 实时刷新为 未收藏
        pushUpdate!(makeIndex({}, 3));
        expect(document.querySelector(DETAIL_SAVED_ROW_SELECTOR)?.getAttribute('data-jhs-missav-saved')).toBe('no');
        expect(document.querySelector('.jhs-detail-missav-saved-empty')?.textContent).toBe('未收藏');
        plugin.destroy();
    });
});

describe('第五栏筛选', () => {
    it('无有效镜像数据时不挂载筛选栏', () => {
        buildListPage(card('c1', 'ROYD-380'));
        renderAllMissavSavedCards(makeIndex({ 'ROYD-380': ['royd-380'] }));

        setMissavSavedFilterData(null);
        refreshMissavSavedFilterBar();
        expect(document.querySelector('.jhs-missav-saved-filter-bar')).toBeNull();

        // 就绪但计数为 0 同样不挂载
        setMissavSavedFilterData(makeIndex({}, 2));
        refreshMissavSavedFilterBar();
        expect(document.querySelector('.jhs-missav-saved-filter-bar')).toBeNull();
    });

    it('有数据时挂载两枚芯片并支持包含/排除/双击单选与交集显隐', () => {
        buildListPage(card('s1', 'ROYD-380') + card('u1', 'SSIS-001') + card('s2', 'ROYD-380'));
        const index = makeIndex({ 'ROYD-380': ['royd-380'] });
        setMissavSavedFilterData(index);
        renderAllMissavSavedCards(index);
        refreshMissavSavedFilterBar();

        const bar = document.querySelector<HTMLElement>('.jhs-missav-saved-filter-bar')!;
        expect(bar).not.toBeNull();
        expect(bar.getAttribute('data-jhs-filter-priority')).toBe('50');
        expect(FILTER_BAR_PRIORITY.missavSaved).toBe(50);
        // 第五栏作为独立行直接挂在 .jhs-filter-stack 下（不再折入紧凑行）
        const stack = document.querySelector<HTMLElement>('.jhs-filter-stack')!;
        expect(bar.parentElement).toBe(stack);
        expect(document.querySelector('.jhs-filter-compact-row')).toBeNull();
        expect(collectMissavSavedCounts()).toEqual({ saved: 2, unsaved: 1 });
        expect(chip('saved').textContent).toContain('已收藏 2');
        expect(chip('unsaved').textContent).toContain('未收藏 1');

        // 包含「已收藏」
        chip('saved').click();
        expect(chip('saved').getAttribute('aria-pressed')).toBe('true');
        expect(visibleItemIds()).toEqual(['s1', 's2']);
        expect(document.getElementById('u1')!.getAttribute(MISSAV_SAVED_HIDDEN_ATTR)).not.toBeNull();
        expect(document.getElementById('u1')!.style.display).toBe('none');

        // 取消包含 → 恢复
        chip('saved').click();
        expect(visibleItemIds()).toEqual(['s1', 'u1', 's2']);

        // 右键排除「已收藏」
        chip('saved').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
        expect(chip('saved').getAttribute('data-filter-state')).toBe('exclude');
        expect(visibleItemIds()).toEqual(['u1']);

        // 双击「未收藏」单选包含
        chip('unsaved').dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
        expect(visibleItemIds()).toEqual(['u1']);
        expect(chip('unsaved').classList.contains('active')).toBe(true);
        expect(chip('saved').getAttribute('data-filter-state')).toBeNull();
    });

    it('零计数芯片保活（未收藏 0 仍可取消）', () => {
        buildListPage(card('s1', 'ROYD-380') + card('s2', 'ROYD-380'));
        const index = makeIndex({ 'ROYD-380': ['royd-380'] });
        setMissavSavedFilterData(index);
        renderAllMissavSavedCards(index);
        refreshMissavSavedFilterBar();

        expect(chip('unsaved').textContent).toContain('未收藏 0');
        chip('saved').click();
        expect(visibleItemIds()).toEqual(['s1', 's2']);
    });

    it('基础屏蔽卡片不归本栏裁决，清空筛选后仍保持隐藏', () => {
        buildListPage(
            card('s1', 'ROYD-380') +
                '<div class="item" id="h1" data-hide><a class="box">' +
                '<div class="video-title"><strong>SSIS-002</strong></div></a></div>'
        );
        const index = makeIndex({ 'ROYD-380': ['royd-380'] });
        setMissavSavedFilterData(index);
        renderAllMissavSavedCards(index);
        refreshMissavSavedFilterBar();

        chip('saved').click();
        const hidden = document.getElementById('h1')!;
        expect(hidden.getAttribute(MISSAV_SAVED_HIDDEN_ATTR)).toBeNull();

        chip('saved').click();
        expect(hidden.getAttribute('data-hide')).not.toBeNull();
        expect(hidden.getAttribute(MISSAV_SAVED_HIDDEN_ATTR)).toBeNull();
    });

    it('索引清空后卸载筛选栏并清理全部隐藏标记', () => {
        buildListPage(card('s1', 'ROYD-380') + card('u1', 'SSIS-001'));
        const index = makeIndex({ 'ROYD-380': ['royd-380'] });
        setMissavSavedFilterData(index);
        renderAllMissavSavedCards(index);
        refreshMissavSavedFilterBar();
        chip('saved').click();
        expect(document.getElementById('u1')!.style.display).toBe('none');

        setMissavSavedFilterData(makeIndex({}, 2));
        refreshMissavSavedFilterBar();

        expect(document.querySelector('.jhs-missav-saved-filter-bar')).toBeNull();
        expect(document.querySelector('.jhs-filter-compact-row')).toBeNull();
        expect(document.querySelector(`[${MISSAV_SAVED_HIDDEN_ATTR}]`)).toBeNull();
        expect(visibleItemIds()).toEqual(['s1', 'u1']);
    });
});

describe('实时刷新（GM 变更同路径）', () => {
    it('应用新索引后卡片内联 MissAV 标签即时更新并广播事件（不再挂载独立第五栏）', () => {
        buildListPage(card('c1', 'ROYD-380') + card('c2', 'SSIS-001'));
        applyMissavSavedIndex(makeIndex({ 'ROYD-380': ['royd-380'] }));
        expect(document.getElementById('c1')!.querySelector(CARD_INLINE_TAG_SELECTOR)).not.toBeNull();
        expect(document.querySelector('.jhs-missav-saved-filter-bar')).toBeNull();

        let eventCount = 0;
        document.addEventListener(MISSAV_SAVED_INDEX_EVENT, () => {
            eventCount++;
        });

        applyMissavSavedIndex(makeIndex({ 'SSIS-001': ['ssis-001'] }, 2));

        expect(document.getElementById('c1')!.querySelector(CARD_INLINE_TAG_SELECTOR)).toBeNull();
        expect(document.getElementById('c2')!.querySelector(CARD_INLINE_TAG_SELECTOR)).not.toBeNull();
        expect(document.querySelector('.jhs-missav-saved-filter-bar')).toBeNull();
        expect(eventCount).toBe(1);
    });
});

describe('插件声明面', () => {
    it('名称/站点/页面类型与样式注入面正确', async () => {
        const plugin = new JavdbMissavSavedPlugin();
        expect(plugin.getName()).toBe('JavdbMissavSavedPlugin');
        expect(plugin.sites).toEqual(['javdb']);
        expect(plugin.pageTypes).toEqual(['list', 'home', 'detail']);
        expect(typeof (await plugin.initCss())).toBe('string');
        // vitest 对 `?raw` CSS 返回空串，样式内容直接读源文件校验。
        const cssFile = readFileSync('src/styles/car-status-sync/javdb-missav-saved.css', 'utf8');
        expect(cssFile).toContain('.jhs-missav-saved-filter-bar');
        expect(cssFile).toContain('.jhs-javdb-missav-cover-badge');
        expect(cssFile).toContain('rgb(204 15 53 / 88%)');
        expect(cssFile).toContain('.jhs-javdb-missav-inline-tag');
        expect(cssFile).toContain('.jhs-detail-missav-saved-row');
        expect(cssFile).not.toContain('.jhs-detail-missav-saved-pill');
        expect(cssFile).not.toContain('.jhs-site-missav-saved');
        expect(cssFile).not.toContain('transition: all');
        expect(cssFile).toContain(":root[data-theme='dark']");
        plugin.destroy();
    });
});

describe('初始化竞态（先订阅后读取）', () => {
    it('首次读取挂起期间收到更高 revision 快照时，旧读取结果不覆盖 UI', async () => {
        buildListPage(card('c1', 'ROYD-380') + card('c2', 'SSIS-001'));
        vi.stubGlobal('$', (selector: string) => document.querySelectorAll(selector));
        window.history.replaceState({}, '', '/');
        initPageContext();

        let resolveRead: (index: MissavSavedIndex | null) => void = () => undefined;
        const pendingRead = new Promise<MissavSavedIndex | null>((resolve) => {
            resolveRead = resolve;
        });
        vi.mocked(readMissavSavedIndexFromGM).mockReturnValue(pendingRead);

        let pushUpdate: ((index: MissavSavedIndex | null) => void) | null = null;
        vi.mocked(subscribeMissavSavedGMChanges).mockImplementation((onUpdate) => {
            pushUpdate = onUpdate;
            return () => undefined;
        });

        const plugin = new JavdbMissavSavedPlugin();
        const handling = plugin.handle();
        // 订阅已建立而首次读取仍挂起：GM 回调先推送 revision 2。
        expect(pushUpdate).not.toBeNull();
        pushUpdate!(makeIndex({ 'SSIS-001': ['ssis-001'] }, 2));
        expect(document.getElementById('c2')!.querySelector(CARD_BADGE_SELECTOR)).not.toBeNull();

        // 较旧的首次读取结果（revision 1）到达 → 必须被丢弃。
        resolveRead(makeIndex({ 'ROYD-380': ['royd-380'] }, 1));
        await handling;

        expect(document.getElementById('c1')!.querySelector(CARD_BADGE_SELECTOR)).toBeNull();
        expect(document.getElementById('c2')!.querySelector(CARD_BADGE_SELECTOR)).not.toBeNull();
        plugin.destroy();
    });
});

describe('徽标直达 MissAV 视频页', () => {
    let plugin: JavdbMissavSavedPlugin | null = null;

    afterEach(() => {
        plugin?.destroy();
        plugin = null;
    });

    /** 以真实列表页上下文启动插件（徽标点击监听随列表语境接线）。 */
    async function mountSavedPlugin(missAvUrl?: string): Promise<Mock<() => null>> {
        vi.mocked(readMissavSavedIndexFromGM).mockResolvedValue(null);
        vi.mocked(subscribeMissavSavedGMChanges).mockImplementation(() => () => undefined);
        if (missAvUrl !== undefined) {
            vi.stubGlobal('storageManager', {
                getSetting: vi.fn(async () => missAvUrl)
            });
        }
        const openMock = vi.fn(() => null);
        vi.stubGlobal('open', openMock);
        initListPageContext();
        plugin = new JavdbMissavSavedPlugin();
        await plugin.handle();
        return openMock;
    }

    it('捕获阶段同步打开主变体详情页，阻断父级封面与卡片链接点击', async () => {
        const openMock = await mountSavedPlugin();
        buildListPage(card('c1', 'ROYD-380'));
        renderAllMissavSavedCards(makeIndex({ 'ROYD-380': ['royd-380', 'royd-380-chinese-subtitle'] }));

        const item = document.getElementById('c1')!;
        const badge = item.querySelector<HTMLElement>(CARD_BADGE_SELECTOR)!;
        expect(badge.getAttribute('role')).toBe('link');
        expect(badge.getAttribute('tabindex')).toBe('0');
        expect(badge.getAttribute('data-missav-slug')).toBe('royd-380-chinese-subtitle');
        expect(badge.getAttribute('title')).toContain('点击直达 MissAV 视频页');

        const coverClick = vi.fn();
        const boxClick = vi.fn();
        item.querySelector('.cover')!.addEventListener('click', coverClick);
        item.querySelector('a.box')!.addEventListener('click', boxClick);

        const notCanceled = badge.dispatchEvent(
            new MouseEvent('click', { bubbles: true, cancelable: true })
        );
        expect(notCanceled).toBe(false);
        expect(openMock).toHaveBeenCalledWith(
            'https://missav.ws/cn/royd-380-chinese-subtitle',
            '_blank',
            'noopener,noreferrer'
        );
        expect(coverClick).not.toHaveBeenCalled();
        expect(boxClick).not.toHaveBeenCalled();

        // 中键（auxclick button=1）同样直达；其他键放行
        openMock.mockClear();
        badge.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 }));
        expect(openMock).toHaveBeenCalledTimes(1);
        badge.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 0 }));
        expect(openMock).toHaveBeenCalledTimes(1);
    });

    it('设置项 missAvUrl 生效（去尾斜杠），非法值回退默认站点', async () => {
        const openMock = await mountSavedPlugin('https://mirror.example.net/');
        buildListPage(card('c1', 'ROYD-380'));
        renderAllMissavSavedCards(makeIndex({ 'ROYD-380': ['royd-380'] }));
        document
            .getElementById('c1')!
            .querySelector(CARD_BADGE_SELECTOR)!
            .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        expect(openMock).toHaveBeenCalledWith(
            'https://mirror.example.net/cn/royd-380',
            '_blank',
            'noopener,noreferrer'
        );

        plugin!.destroy();
        plugin = null;

        const fallbackMock = await mountSavedPlugin('ftp://invalid.example.net');
        buildListPage(card('c1', 'ROYD-380'));
        renderAllMissavSavedCards(makeIndex({ 'ROYD-380': ['royd-380'] }));
        document
            .getElementById('c1')!
            .querySelector(CARD_BADGE_SELECTOR)!
            .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        expect(fallbackMock).toHaveBeenCalledWith(
            'https://missav.ws/cn/royd-380',
            '_blank',
            'noopener,noreferrer'
        );
    });

    it('键盘 Enter 触发跳转；destroy() 后 click / keydown 监听全部清理', async () => {
        const openMock = await mountSavedPlugin();
        buildListPage(card('c1', 'ROYD-380'));
        renderAllMissavSavedCards(makeIndex({ 'ROYD-380': ['royd-380'] }));

        const badge = document.getElementById('c1')!.querySelector<HTMLElement>(CARD_BADGE_SELECTOR)!;
        const notCanceled = badge.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
        );
        expect(notCanceled).toBe(false);
        expect(openMock).toHaveBeenCalledWith(
            'https://missav.ws/cn/royd-380',
            '_blank',
            'noopener,noreferrer'
        );

        plugin!.destroy();
        openMock.mockClear();
        // 插件已卸载：预置一次性捕获监听先取消默认动作，避免 jsdom 因外层 `<a>` 发起导航告警。
        window.addEventListener('click', (event) => event.preventDefault(), {
            capture: true,
            once: true
        });
        badge.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        badge.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        expect(openMock).not.toHaveBeenCalled();
    });

    it('底部原生标签栏内联 MissAV 标签同样支持点击直达对应 MissAV 视频页', async () => {
        const openMock = await mountSavedPlugin();
        buildListPage(
            `<div class="item" id="c-inline"><a class="box" href="/v/c-inline">
                <div class="cover"><img src="/covers/c-inline.jpg" alt=""></div>
                <div class="video-title"><strong>ROYD-380</strong></div>
                <div class="tags has-addons"><span class="tag is-success">含磁鏈</span></div>
            </a></div>`
        );
        renderAllMissavSavedCards(makeIndex({ 'ROYD-380': ['royd-380-chinese-subtitle'] }));

        const item = document.getElementById('c-inline')!;
        const inlineTag = item.querySelector<HTMLElement>(CARD_INLINE_TAG_SELECTOR)!;
        expect(inlineTag).not.toBeNull();
        expect(inlineTag.parentElement?.classList.contains('tags')).toBe(true);
        expect(inlineTag.getAttribute('data-missav-slug')).toBe('royd-380-chinese-subtitle');

        const boxClick = vi.fn();
        item.querySelector('a.box')!.addEventListener('click', boxClick);

        const notCanceled = inlineTag.dispatchEvent(
            new MouseEvent('click', { bubbles: true, cancelable: true })
        );
        expect(notCanceled).toBe(false);
        expect(openMock).toHaveBeenCalledWith(
            'https://missav.ws/cn/royd-380-chinese-subtitle',
            '_blank',
            'noopener,noreferrer'
        );
        expect(boxClick).not.toHaveBeenCalled();
    });
});