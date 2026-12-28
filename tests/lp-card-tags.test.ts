// @vitest-environment jsdom
/**
 * 列表卡片番号右侧标签区：动态宽度分配、`+N` 折叠计算、采集零污染与浮层交互回归。
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { TaskSupervisor } from '@platform/runtime/task-supervisor';
import { getItemNativeTags } from '@plugins/site-tag-filter/stgf-collect';
import {
    collapseCardTags,
    computeTagCollapsePlan,
    getTagDisplayPriority,
    initCardTagCollapse,
    sortTagsByPriority,
    TAG_COLLAPSED_ATTR,
    TAGS_MORE_CLASS,
    TAGS_POPOVER_ID,
    TAGS_READY_ATTR
} from '@plugins/list-page/lp-card-tags';

let supervisor: TaskSupervisor | null = null;

afterEach(() => {
    supervisor?.abort();
    supervisor = null;
    document.body.innerHTML = '';
    vi.restoreAllMocks();
});

function createCard(options: {
    carNum: string;
    tags: Array<{ text: string; isMissav?: boolean; className?: string }>;
    innerW?: number;
    strongW?: number;
    copyW?: number;
    tagWidths?: number[];
}): HTMLElement {
    const item = document.createElement('div');
    item.className = 'item';
    const box = document.createElement('a');
    box.className = 'box';
    box.href = `/v/${options.carNum}`;

    const title = document.createElement('div');
    title.className = 'video-title';
    const strong = document.createElement('strong');
    strong.textContent = options.carNum;
    title.appendChild(strong);

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'jhs-copy-carnum-btn';
    title.appendChild(copyBtn);

    const tagsBox = document.createElement('div');
    tagsBox.className = 'tags has-addons';
    const tagEls: HTMLElement[] = [];
    for (const tag of options.tags) {
        const span = document.createElement('span');
        span.className = tag.className ?? (tag.isMissav ? 'tag jhs-javdb-missav-inline-tag' : 'tag is-warning');
        span.textContent = tag.text;
        tagsBox.appendChild(span);
        tagEls.push(span);
    }

    box.append(title, tagsBox);
    item.appendChild(box);

    // jsdom 无布局引擎，按传入尺寸桩化几何读取。
    const innerW = options.innerW ?? 214;
    Object.defineProperty(title, 'clientWidth', { configurable: true, get: () => innerW + 22 });
    title.style.paddingLeft = '11px';
    title.style.paddingRight = '11px';

    const rect = (w: number): DOMRect =>
        ({
            x: 0,
            y: 0,
            top: 0,
            left: 0,
            right: w,
            bottom: 20,
            width: w,
            height: 20,
            toJSON: () => ({})
        }) as DOMRect;

    vi.spyOn(strong, 'getBoundingClientRect').mockImplementation(() => rect(options.strongW ?? 62));
    vi.spyOn(copyBtn, 'getBoundingClientRect').mockImplementation(() => rect(options.copyW ?? 20));
    copyBtn.style.marginLeft = '4px';
    copyBtn.style.marginRight = '0px';

    tagEls.forEach((el, idx) => {
        vi.spyOn(el, 'getBoundingClientRect').mockImplementation(() => rect(options.tagWidths?.[idx] ?? 50));
    });

    return item;
}

describe('computeTagCollapsePlan', () => {
    it('两侧均充裕时不截断番号也不折叠标签，并释放全部剩余宽给标签区', () => {
        const plan = computeTagCollapsePlan({
            innerW: 260,
            strongNaturalW: 62,
            copyW: 24,
            tagWidths: [62, 32, 52],
            moreBtnW: 24
        });
        expect(plan.visibleCount).toBe(3);
        expect(plan.hiddenCount).toBe(0);
        // 260 - 24 - 5 - 62 = 169（远高于旧 58%-26px 死区）
        expect(plan.tagsMaxW).toBe(169);
        expect(plan.strongMaxW).toBeGreaterThanOrEqual(62);
    });

    it('236px 窄卡（innerW=214）遇到三标签时收起末尾为 +N，并把余量回补给番号', () => {
        const plan = computeTagCollapsePlan({
            innerW: 214,
            strongNaturalW: 62,
            copyW: 24,
            tagWidths: [63, 31, 52],
            moreBtnW: 24
        });
        // 63 + 3 + 31 + 3 + 24 = 124 > 123 → 收起为 1 个可见 + +2，实际占 90px
        expect(plan.visibleCount).toBe(1);
        expect(plan.hiddenCount).toBe(2);
        // 214 - 24 - 5 - 90 = 95px 回补给番号，避免右侧留白同时误截长番号
        expect(plan.strongMaxW).toBe(95);
        expect(plan.tagsMaxW).toBe(123);
    });

    it('超长番号会按竞争策略分配上限，并将折叠后余量回补给番号', () => {
        const plan = computeTagCollapsePlan({
            innerW: 214,
            strongNaturalW: 120,
            copyW: 24,
            tagWidths: [63, 31, 52],
            moreBtnW: 24
        });
        expect(plan.visibleCount).toBe(1);
        expect(plan.hiddenCount).toBe(2);
        // 实际标签占 63 + 3 + 24 = 90px → strongMaxW 回补至 214 - 24 - 5 - 90 = 95px
        expect(plan.strongMaxW).toBe(95);
        expect(plan.tagsMaxW).toBe(214 - 24 - 5 - 95);
    });

    it('窄卡仅剩 +N 时将未用宽度全部回补给番号，避免 ATID... + 大片留白', () => {
        const plan = computeTagCollapsePlan({
            innerW: 146,
            strongNaturalW: 65,
            copyW: 24,
            tagWidths: [63, 31, 52],
            moreBtnW: 24
        });
        expect(plan.visibleCount).toBe(0);
        expect(plan.hiddenCount).toBe(3);
        // 146 - 24 - 5 - 24 = 93px，ATID-547 (65px) 不再被误截断
        expect(plan.strongMaxW).toBe(93);
    });

    it('无标签卡片为番号留足宽度，仅预留「无标签」占位空间', () => {
        const plan = computeTagCollapsePlan({
            innerW: 214,
            strongNaturalW: 110,
            copyW: 24,
            tagWidths: []
        });
        expect(plan.visibleCount).toBe(0);
        expect(plan.hiddenCount).toBe(0);
        expect(plan.strongMaxW).toBe(214 - 24 - 5 - 50);
    });
});

describe('collapseCardTags DOM 与浮层契约', () => {
    it('按 MissAV > 中文 > 含磁链 > 其它 稳定排序并排除否定标签', () => {
        const make = (text: string, className = 'tag'): HTMLElement => {
            const el = document.createElement('span');
            el.className = className;
            el.textContent = text;
            return el;
        };
        const tags = [
            make('今日新種'),
            make('無字幕'),
            make('含LTX磁鏈'),
            make('無磁鏈'),
            make('高清'),
            make('含中字磁鏈'),
            make('字幕'),
            make('含磁链'),
            make('MissAV', 'tag jhs-javdb-missav-inline-tag')
        ];
        expect(tags.map(getTagDisplayPriority)).toEqual([3, 3, 2, 3, 3, 1, 1, 2, 0]);
        expect(sortTagsByPriority(tags).map((el) => el.textContent)).toEqual([
            'MissAV',
            '含中字磁鏈',
            '字幕',
            '含LTX磁鏈',
            '含磁链',
            '今日新種',
            '無字幕',
            '無磁鏈',
            '高清'
        ]);
    });

    it('折叠后优先保留 MissAV 与中文字幕，不污染站点标签筛选采集', () => {
        const list = document.createElement('div');
        list.className = 'movie-list';
        // DOM 顺序：含LTX磁鏈(63) / 字幕(31) / 今日新種(52) / MissAV(52)
        // 视觉优先级：MissAV(52) / 字幕(31) / 含LTX磁鏈(63) / 今日新種(52)
        const card = createCard({
            carNum: 'ATID-547',
            tags: [
                { text: '含LTX磁鏈' },
                { text: '字幕', className: 'tag is-warning is-light' },
                { text: '今日新種', className: 'tag is-info' },
                { text: 'MissAV', isMissav: true }
            ],
            innerW: 214,
            strongW: 62,
            copyW: 20,
            tagWidths: [63, 31, 52, 52]
        });
        list.appendChild(card);
        document.body.appendChild(list);

        collapseCardTags([card]);

        const tagsBox = card.querySelector<HTMLElement>('.tags.has-addons')!;
        expect(tagsBox.getAttribute(TAGS_READY_ATTR)).toBe('true');

        const moreBtn = tagsBox.querySelector<HTMLButtonElement>(`button.${TAGS_MORE_CLASS}`);
        expect(moreBtn).not.toBeNull();
        expect(moreBtn?.textContent).toBe('+2');
        // MissAV 已排在可见区第一位，+N 不再重复标玫瑰提示色。
        expect(moreBtn?.getAttribute('data-has-missav')).toBeNull();

        const visible = Array.from(tagsBox.querySelectorAll<HTMLElement>(':scope > .tag'))
            .filter((el) => !el.hasAttribute(TAG_COLLAPSED_ATTR))
            .sort((a, b) => Number(a.style.order) - Number(b.style.order))
            .map((el) => el.textContent);
        expect(visible).toEqual(['MissAV', '字幕']);

        const collapsed = Array.from(tagsBox.querySelectorAll<HTMLElement>(`[${TAG_COLLAPSED_ATTR}="true"]`))
            .sort((a, b) => Number(a.style.order) - Number(b.style.order))
            .map((el) => el.textContent);
        expect(collapsed).toEqual(['含LTX磁鏈', '今日新種']);

        // 采集语义完全不变：仍能采到全部 4 个标签，且不会把 +2 按钮混入筛选栏。
        const collected = getItemNativeTags(card);
        expect(Array.from(collected)).toEqual(['含LTX磁鏈', '字幕', '今日新種', 'MissAV']);
    });

    it('点击 +N 展开全部标签浮层，点击浮层内 MissAV 可转发到原标签，Escape 关闭', () => {
        const list = document.createElement('div');
        list.className = 'movie-list';
        const card = createCard({
            carNum: 'LUXU-1277',
            tags: [
                { text: '含LTX磁鏈' },
                { text: '字幕' },
                { text: '今日新種' },
                { text: 'MissAV', isMissav: true }
            ],
            innerW: 214,
            strongW: 68,
            copyW: 20,
            tagWidths: [63, 31, 52, 52]
        });
        list.appendChild(card);
        document.body.appendChild(list);

        supervisor = new TaskSupervisor();
        initCardTagCollapse(supervisor);

        const origMissav = card.querySelector<HTMLElement>('.jhs-javdb-missav-inline-tag')!;
        const missavClick = vi.fn();
        origMissav.addEventListener('click', missavClick);

        const moreBtn = card.querySelector<HTMLButtonElement>(`button.${TAGS_MORE_CLASS}`)!;
        moreBtn.click();

        const popover = document.getElementById(TAGS_POPOVER_ID)!;
        expect(popover.hidden).toBe(false);
        expect(moreBtn.getAttribute('aria-expanded')).toBe('true');
        expect(Array.from(popover.querySelectorAll('.tag')).map((el) => el.textContent)).toEqual([
            'MissAV',
            '字幕',
            '含LTX磁鏈',
            '今日新種'
        ]);

        const popMissav = popover.querySelector<HTMLButtonElement>('.jhs-tags-popover-missav')!;
        popMissav.click();
        expect(missavClick).toHaveBeenCalledTimes(1);
        expect(popover.hidden).toBe(true);

        // 重新打开后 Escape 可关闭并归还焦点。
        moreBtn.click();
        expect(popover.hidden).toBe(false);
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(popover.hidden).toBe(true);
        expect(moreBtn.getAttribute('aria-expanded')).toBe('false');

        // 内部滚动容器（如每周推荐浮层）触发的非冒泡 scroll 也能通过 capture 阶段关闭浮层。
        moreBtn.click();
        expect(popover.hidden).toBe(false);
        list.dispatchEvent(new Event('scroll', { bubbles: false }));
        expect(popover.hidden).toBe(true);
    });

    it('宽度足够时自动移除 +N 按钮并恢复全部标签可见', () => {
        const list = document.createElement('div');
        list.className = 'movie-list';
        const card = createCard({
            carNum: 'ATID-547',
            tags: [{ text: '含LTX磁鏈' }, { text: '字幕' }, { text: '今日新種' }],
            innerW: 214,
            strongW: 62,
            copyW: 20,
            tagWidths: [63, 31, 52]
        });
        list.appendChild(card);
        document.body.appendChild(list);

        collapseCardTags([card]);
        expect(card.querySelector(`button.${TAGS_MORE_CLASS}`)).not.toBeNull();

        const title = card.querySelector<HTMLElement>('.video-title')!;
        Object.defineProperty(title, 'clientWidth', { configurable: true, get: () => 300 });
        collapseCardTags([card]);

        expect(card.querySelector(`button.${TAGS_MORE_CLASS}`)).toBeNull();
        expect(card.querySelectorAll(`[${TAG_COLLAPSED_ATTR}="true"]`).length).toBe(0);
    });
});
