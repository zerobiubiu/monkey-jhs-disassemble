// @vitest-environment jsdom
/**
 * 筛选实时联动回归：
 * 1. 已包含/已排除的状态标签在当前页计数归零后仍保留芯片与选中态
 *    （瀑布流刷新、跨页/跨标签页取消收藏等「页面内容更新」不得静默丢筛选）；
 * 2. 其他筛选栏变化后预加载栏计数按「被其他栏隐藏」的卡片集合实时重算；
 * 3. 跨标签页/详情弹窗写入 car_list 后，卡片状态标签按索引补齐与清理。
 */
import $ from 'jquery';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FAVORITE_ACTION, HAS_WATCH_ACTION } from '@constants/status';
import type { CarRecord } from '@platform/storage/storage-manager';
import { TaskSupervisor } from '@platform/runtime/task-supervisor';
import { getChipState } from '@platform/site/filter-chips';
import type { OtherSitePlugin } from '@plugins/other-site-plugin';
import { buildFilterBar as buildPreloadBar } from '@plugins/other-site/osp-filter-bar';
import { applyFilter as applyStatusFilter } from '@plugins/status-tag-filter/stf-apply';
import { syncStatusTagsWithCarList } from '@plugins/status-tag-filter/stf-render';
import { setCarRecords } from '@plugins/status-tag-filter/stf-score';
import { doBuild as buildStatusBar, type StatusFilterBar } from '@plugins/status-tag-filter/stf-ui';

const supervisors: TaskSupervisor[] = [];

function cardHtml(
    id: string,
    opts: { statusTags?: string[]; preload?: string } = {}
): string {
    const { statusTags = [], preload } = opts;
    const statusHtml = statusTags
        .map((tag) => `<span class="tag is-success status-tag">${tag}</span>`)
        .join('');
    const tagsHtml = statusHtml ? `<div class="tags has-addons">${statusHtml}</div>` : '';
    const preloadHtml = preload
        ? `<div class="jhs-preload-status"><span class="jhs-ps-badge jhs-ps-${preload}"></span></div>`
        : '';
    return `<div class="item" id="${id}"><a class="box" href="/v/${id}">
        <div class="video-title"><strong>${id}</strong></div>
        ${preloadHtml}${tagsHtml}
    </a></div>`;
}

function item(id: string): HTMLElement {
    return document.getElementById(id)!;
}

function findChip(bar: Element, value: string): HTMLElement | null {
    return (
        Array.from(bar.querySelectorAll<HTMLElement>('.status-tag-filter-chip')).find(
            (chip) => chip.dataset.value === value
        ) ?? null
    );
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    (globalThis as unknown as Record<string, unknown>).$ = $;
    (globalThis as unknown as Record<string, unknown>).storageManager = {
        getSetting: vi.fn(async () => ({ tagPosition: 'rightTop' }))
    };
    (globalThis as unknown as Record<string, unknown>).clog = {
        log: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        debug: vi.fn()
    };
});

afterEach(() => {
    supervisors.splice(0).forEach((s) => s.abort());
    setCarRecords([]);
    document.body.replaceChildren();
    vi.clearAllTimers();
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe('页面内容更新时筛选状态保活', () => {
    it('已选状态标签计数归零后芯片与选中态仍保留，并继续生效', () => {
        document.body.innerHTML = `<section><div><div class="movie-list">
            ${cardHtml('V-1', { statusTags: ['已收藏'] })}
            ${cardHtml('V-2', { statusTags: ['已观看'] })}
            ${cardHtml('V-3')}
        </div></div></section>`;

        const bar = buildStatusBar() as StatusFilterBar;
        expect(bar).toBeDefined();

        const favChip = findChip(bar, '已收藏');
        expect(favChip).not.toBeNull();
        favChip!.click();
        expect(getChipState(favChip!, 'active')).toBe('include');
        expect(item('V-1').style.display).toBe('');
        expect(item('V-2').style.display).toBe('none');

        // 页面内容更新：唯一带「已收藏」的卡片状态被取消（标签移除、计数归零）
        item('V-1').querySelectorAll('.status-tag').forEach((el) => el.remove());
        bar._refreshChips();
        applyStatusFilter();

        const stillFav = findChip(bar, '已收藏');
        expect(stillFav).not.toBeNull();
        expect(getChipState(stillFav!, 'active')).toBe('include');
        expect(stillFav!.dataset.count).toBe('0');
        // 筛选继续生效：没有任何卡片命中「已收藏」
        expect(item('V-1').hasAttribute('data-status-tag-hidden')).toBe(true);
        expect(item('V-2').hasAttribute('data-status-tag-hidden')).toBe(true);
        expect(item('V-3').hasAttribute('data-status-tag-hidden')).toBe(true);
    });

    it('未选中的零计数状态芯片仍按原有规则清理', () => {
        document.body.innerHTML = `<section><div><div class="movie-list">
            ${cardHtml('V-1', { statusTags: ['已收藏'] })}
        </div></div></section>`;

        const bar = buildStatusBar() as StatusFilterBar;
        expect(findChip(bar, '已收藏')).not.toBeNull();

        item('V-1').querySelectorAll('.status-tag').forEach((el) => el.remove());
        bar._refreshChips();
        expect(findChip(bar, '已收藏')).toBeNull();
    });
});

describe('预加载栏计数随其他栏实时重算', () => {
    it('状态栏隐藏卡片后，预加载栏计数排除被隐藏的卡片', () => {
        document.body.innerHTML = `<section><div><div class="movie-list">
            ${cardHtml('V-1', { statusTags: ['已收藏'], preload: 'success' })}
            ${cardHtml('V-2', { statusTags: ['已观看'], preload: 'failed' })}
        </div></div></section>`;

        const statusBar = buildStatusBar() as StatusFilterBar;
        const supervisor = new TaskSupervisor();
        supervisors.push(supervisor);
        const preloadPlugin = {
            preloadStatusEnabled: true,
            preloadFilterReady: true,
            filterRefreshDebounce: 0,
            supervisor
        } as unknown as OtherSitePlugin;
        const preloadBar = buildPreloadBar(preloadPlugin)!;
        expect(preloadBar).not.toBeNull();

        const readCount = (label: string): string =>
            Array.from(preloadBar.querySelectorAll('.preload-filter-chip'))
                .find((chip) => (chip.textContent ?? '').startsWith(label))
                ?.textContent?.trim() ?? '';

        expect(readCount('成功匹配')).toBe('成功匹配 1');
        expect(readCount('匹配失败')).toBe('匹配失败 1');

        // 状态栏选中「已收藏」→ V-2 被本栏隐藏，预加载计数应实时扣除
        findChip(statusBar, '已收藏')!.click();
        expect(readCount('成功匹配')).toBe('成功匹配 1');
        expect(readCount('匹配失败')).toBe('匹配失败 0');

        // 空白区双击全清（cleared 分支）→ 计数恢复
        document
            .querySelector('.jhs-filter-stack')!
            .dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        expect(readCount('成功匹配')).toBe('成功匹配 1');
        expect(readCount('匹配失败')).toBe('匹配失败 1');
    });
});
describe('跨页写入后状态标签按 car_list 校准', () => {
    it('清理过期标签并补渲染缺失标签，未管理的标签不动', async () => {
        setCarRecords([
            { carNum: 'V-1', status: FAVORITE_ACTION },
            { carNum: 'V-2', status: HAS_WATCH_ACTION },
            { carNum: 'V-4', status: FAVORITE_ACTION }
        ] as CarRecord[]);
        document.body.innerHTML = `<section><div><div class="movie-list">
            ${cardHtml('V-1', { statusTags: ['🔍 已观看'] })}
            ${cardHtml('V-2', { statusTags: ['🔍 已观看', '❌ 关键词屏蔽'] })}
            ${cardHtml('V-3', { statusTags: ['⭐ 已收藏'] })}
            ${cardHtml('V-4')}
        </div></div></section>`;

        const changed = await syncStatusTagsWithCarList();
        expect(changed).toBe(4);

        const tagTexts = (id: string): string[] =>
            Array.from(item(id).querySelectorAll('.status-tag'), (el) => el.textContent?.trim() ?? '');
        expect(tagTexts('V-1')).toEqual(['⭐ 已收藏']);
        // 单标签不变式：优先级状态标签独占，黑名单派生标签同时由 filterMovieList 重算
        expect(tagTexts('V-2')).toEqual(['🔍 已观看']);
        expect(tagTexts('V-3')).toEqual([]);
        expect(tagTexts('V-4')).toEqual(['⭐ 已收藏']);
    });

    it('状态标签位于 .cover 内时，状态筛选栏正常采集计数与筛选', () => {
        document.body.innerHTML = `<section><div><div class="movie-list">
            <div class="item" id="C-1"><a class="box" href="/v/C-1">
                <div class="cover"><span class="tag is-success status-tag">🔍 已观看</span></div>
                <div class="video-title"><strong>C-1</strong> 标题</div>
            </a></div>
            <div class="item" id="C-2"><a class="box" href="/v/C-2">
                <div class="cover"><span class="tag is-success status-tag">⭐ 已收藏</span></div>
                <div class="video-title"><strong>C-2</strong> 标题</div>
            </a></div>
        </div></div></section>`;

        const statusBar = buildStatusBar()!;
        expect(statusBar).not.toBeNull();
        const watchedChip = findChip(statusBar, '🔍 已观看');
        const favChip = findChip(statusBar, '⭐ 已收藏');
        expect(watchedChip?.textContent).toContain('1');
        expect(favChip?.textContent).toContain('1');

        watchedChip!.click();
        expect(item('C-1').hasAttribute('data-status-tag-hidden')).toBe(false);
        expect(item('C-2').hasAttribute('data-status-tag-hidden')).toBe(true);
    });
});
