// @vitest-environment jsdom
/**
 * MissAV 状态标签筛选纯函数模块（mstf-collect.ts / mstf-apply.ts）回归测试。
 *
 * 覆盖：
 * 1. shouldShow：空 active 全 true / 命中 / 未命中 / 无标签 / 三态包含排除；
 * 2. 已观看星级：getItemScore、collectScoreCounts、visibleScoreChips、score:N 匹配；
 * 3. collectStatusCounts / collectMissavSavedCounts / collectVltTagCounts 排除 Alpine 占位骨架；
 * 4. applyFilter：grid cell 级显隐 + `data-msf-hidden` 属性、占位骨架 display 不被擦除、
 *    与同番号折叠标记 `data-jhs-card-group-folded` 正交共存；
 * 5. statusToLabel / getItemStatus / isVideoDetailPath 既有契约。
 *
 * environment: jsdom（文件级 pragma）——被测函数依赖 querySelectorAll / DOMParser。
 */
import { afterEach, describe, expect, it } from 'vitest';

import { MSF_GROUP_FOLDED_ATTR, MSF_STATUS_HIDDEN_ATTR } from '@platform/site/missav-grid-cell';
import { isVideoDetailPath } from '@platform/site/missav-paths';

import {
    NO_TAG_VALUE,
    SCORE_VALUE_PREFIX,
    STATUS_ORDER,
    collectMissavSavedCounts,
    collectScoreCounts,
    collectStatusCounts,
    collectVltTagCounts,
    getItemScore,
    getItemStatus,
    parseScoreChipValue,
    statusToLabel,
    visibleScoreChips
} from '@plugins/missav-status-filter/mstf-collect';
import { applyFilter, shouldShow } from '@plugins/missav-status-filter/mstf-apply';
import { MissavStatusFilterPlugin } from '@plugins/missav-status-filter/missav-status-filter-plugin';

const parse = (html: string): Document => new DOMParser().parseFromString(html, 'text/html');

/** 真实视频链接（占位判定依据：有有效 slug 的卡片才算真实卡片）。 */
const ANCHOR = '<a href="/cn/mkmp-745"><img alt="cover"></a>';

/** Alpine 首页首位占位骨架（`x-show` + `javascript:;` + 站点自身 display:none）。 */
const PLACEHOLDER =
    '<div class="thumbnail group" x-show="! recommendItems[0].length" style="display: none;">' +
    '<a href="javascript:;">占位</a></div>';

/** 单张卡片 HTML（真实视频链接 + 可选注入内容）。 */
const card = (inner = '', attrs = ''): string =>
    `<div class="thumbnail group"${attrs}>${ANCHOR}${inner}</div>`;

/** 封面右下角评分徽标（明确分值带 data-score；未知评分是绿色占位、无属性）。 */
const rating = (score?: number): string =>
    score === undefined
        ? '<div class="jhs-missav-user-rating is-placeholder">已看</div>'
        : `<div class="jhs-missav-user-rating is-rated" data-score="${score}"></div>`;

/** 已观看卡片（右上角纯状态标签 + 可选评分徽标）。 */
const watchCard = (score?: number): string =>
    card(`<span class="missav-status-tag" data-status="hasWatch"></span>${rating(score)}`);

// jsdom 环境测试用例间共享 document，清理 body 防止 DOM 残留串扰（doc/223 补）
afterEach(() => {
    document.body.innerHTML = '';
});

describe('导出常量', () => {
    it('NO_TAG_VALUE / STATUS_ORDER / SCORE_VALUE_PREFIX 与插件依赖签名一致', () => {
        expect(NO_TAG_VALUE).toBe('no-tag');
        expect(STATUS_ORDER).toEqual(['favorite', 'hasWatch', 'filter', 'hasDown']);
        expect(SCORE_VALUE_PREFIX).toBe('score:');
    });
});

describe('isVideoDetailPath', () => {
    it('视频详情页：/cn/mkmp-745 → true', () => {
        expect(isVideoDetailPath('/cn/mkmp-745')).toBe(true);
    });

    it('列表页：/cn/new → false', () => {
        expect(isVideoDetailPath('/cn/new')).toBe(false);
    });

    it('搜索页含番号：/cn/search/mkmp-745 → false（搜索页需要筛选器）', () => {
        expect(isVideoDetailPath('/cn/search/mkmp-745')).toBe(false);
    });

    it('分类/列表路径无番号尾段 → false', () => {
        expect(isVideoDetailPath('/cn/tag/female')).toBe(false);
        expect(isVideoDetailPath('/')).toBe(false);
    });

    it('回归：分类页导航段（只有字母）不误判为详情页，筛选栏与自动翻页因此正常挂载', () => {
        for (const path of [
            '/dm278/cn/chinese-subtitle',
            '/dm301/cn/today-hot',
            '/dm170/cn/weekly-hot',
            '/dm273/cn/monthly-hot'
        ]) {
            expect(isVideoDetailPath(path)).toBe(false);
        }
    });

    it('回归：集合路径段（playlists / genres / saved 等）即使末段形似番号也不是详情页', () => {
        for (const path of [
            '/cn/playlists/abc-123',
            '/cn/genres/mkmp-745',
            '/cn/actresses/mkmp-745',
            '/dm26/cn/saved'
        ]) {
            expect(isVideoDetailPath(path)).toBe(false);
        }
    });

    it('FC2 番号（含额外段）仍判定为视频页', () => {
        expect(isVideoDetailPath('/cn/fc2-ppv-4955762')).toBe(true);
        expect(isVideoDetailPath('/cn/ipzz-931')).toBe(true);
        expect(isVideoDetailPath('/dm26/cn/fcp-097')).toBe(true);
    });
});

describe('MissAV 分类页挂载筛选栏（详情页误判修复）', () => {
    /** 分类页最小 DOM：原生「过滤: 所有」行 + 真实卡片网格。 */
    const mountCategoryPage = (path: string): void => {
        window.history.replaceState({}, '', path);
        document.body.innerHTML =
            '<div class="flex justify-between mb-6"></div>' +
            '<div class="grid grid-cols-2">' +
            card('<span class="missav-status-tag" data-status="favorite"></span>') +
            watchCard(4) +
            '</div>';
    };

    it.each(['/dm278/cn/chinese-subtitle', '/dm301/cn/today-hot', '/dm170/cn/weekly-hot', '/dm273/cn/monthly-hot'])(
        '分类页 %s 照常构建三栏筛选栈',
        async (path) => {
            mountCategoryPage(path);
            const plugin = new MissavStatusFilterPlugin();
            try {
                await plugin.handle();
                const stack = document.querySelector('.jhs-missav-filter-stack');
                expect(stack).not.toBeNull();
                expect(stack!.querySelector('.missav-status-filter-bar')).not.toBeNull();
                expect(document.querySelector('.missav-status-filter-chip[data-value="favorite"]')).not.toBeNull();
            } finally {
                plugin.destroy();
                document.body.innerHTML = '';
                window.history.replaceState({}, '', '/');
            }
        }
    );

    it('视频详情页仍不构建筛选栏', async () => {
        mountCategoryPage('/cn/ipzz-931');
        const plugin = new MissavStatusFilterPlugin();
        try {
            await plugin.handle();
            expect(document.querySelector('.jhs-missav-filter-stack')).toBeNull();
        } finally {
            plugin.destroy();
            document.body.innerHTML = '';
            window.history.replaceState({}, '', '/');
        }
    });
});

describe('shouldShow', () => {
    it('空 active 集合 → 任意状态（含无标签）全部显示', () => {
        expect(shouldShow('favorite', new Set())).toBe(true);
        expect(shouldShow(null, new Set())).toBe(true);
    });

    it('命中：active 包含该状态 → true', () => {
        expect(shouldShow('favorite', new Set(['favorite']))).toBe(true);
    });

    it('未命中：active 不包含该状态 → false', () => {
        expect(shouldShow('hasWatch', new Set(['favorite']))).toBe(false);
    });

    it('无标签：null 状态按 NO_TAG_VALUE 参与判定', () => {
        expect(shouldShow(null, new Set([NO_TAG_VALUE]))).toBe(true);
        expect(shouldShow(null, new Set(['favorite']))).toBe(false);
    });

    it('三态 FilterSelections：仅排除、包含+排除混选与排除无标签均精确判定', () => {
        // 仅排除「已屏蔽」→ 屏蔽隐藏，其余（含无标签）保留
        expect(shouldShow('filter', { included: new Set(), excluded: new Set(['filter']) })).toBe(false);
        expect(shouldShow('favorite', { included: new Set(), excluded: new Set(['filter']) })).toBe(true);
        expect(shouldShow(null, { included: new Set(), excluded: new Set(['filter']) })).toBe(true);

        // 仅排除「无标签」→ 无标签隐藏，有标签保留
        expect(shouldShow(null, { included: new Set(), excluded: new Set([NO_TAG_VALUE]) })).toBe(false);
        expect(shouldShow('hasWatch', { included: new Set(), excluded: new Set([NO_TAG_VALUE]) })).toBe(true);

        // 同栏包含 + 排除混选（包含 favorite/hasWatch，排除 hasWatch → 仅显示 favorite）
        const mixed = { included: new Set(['favorite', 'hasWatch']), excluded: new Set(['hasWatch']) };
        expect(shouldShow('favorite', mixed)).toBe(true);
        expect(shouldShow('hasWatch', mixed)).toBe(false);
        expect(shouldShow('filter', mixed)).toBe(false);
    });

    it('已观看星级：score:N 仅命中对应星级的已观看卡片', () => {
        expect(shouldShow('hasWatch', new Set(['score:4']), 4)).toBe(true);
        expect(shouldShow('hasWatch', new Set(['score:4']), 3)).toBe(false);
        // 已观看未评分 → score:0 档
        expect(shouldShow('hasWatch', new Set(['score:0']), 0)).toBe(true);
        // 非已观看卡片的 score 为 null，任何星级芯片都不命中
        expect(shouldShow('favorite', new Set(['score:4']), null)).toBe(false);

        // 同栏混选：包含 hasWatch + score:4 为 OR；排除 score:4 优先隐藏 4 星卡片
        const include = { included: new Set(['hasWatch', 'score:4']), excluded: new Set<string>() };
        expect(shouldShow('hasWatch', include, 3)).toBe(true);
        expect(shouldShow('hasWatch', include, 4)).toBe(true);
        expect(shouldShow('favorite', include, null)).toBe(false);

        const exclude = { included: new Set<string>(), excluded: new Set(['score:4']) };
        expect(shouldShow('hasWatch', exclude, 4)).toBe(false);
        expect(shouldShow('hasWatch', exclude, 3)).toBe(true);
    });
});

describe('statusToLabel', () => {
    it('已知状态 → STATUS_CONFIG.label（favorite → ⭐ 已收藏）', () => {
        expect(statusToLabel('favorite')).toBe('⭐ 已收藏');
    });

    it('未知状态原样返回', () => {
        expect(statusToLabel('unknown-status')).toBe('unknown-status');
    });
});

describe('getItemStatus', () => {
    it('元素含 .missav-status-tag 且带 dataset.status → 返回 status', () => {
        const doc = parse(card('<span class="missav-status-tag" data-status="hasDown">💾</span>'));
        const item = doc.querySelector('.thumbnail.group')!;
        expect(getItemStatus(item)).toBe('hasDown');
    });

    it('无标签 → null', () => {
        const doc = parse(card('<a>no tag</a>'));
        const item = doc.querySelector('.thumbnail.group')!;
        expect(getItemStatus(item)).toBeNull();
    });
});

describe('getItemScore / parseScoreChipValue', () => {
    it('已观看且评分徽标带 data-score=0..5 → 返回该分值（0 是明确分值）', () => {
        for (const score of [0, 1, 2, 3, 4, 5]) {
            const doc = parse(watchCard(score));
            expect(getItemScore(doc.querySelector('.thumbnail.group')!)).toBe(score);
        }
    });

    it('已观看但评分未知（绿色占位、无 data-score）→ null，不误归 0 星', () => {
        const doc = parse(watchCard());
        expect(getItemScore(doc.querySelector('.thumbnail.group')!)).toBeNull();
    });

    it('非法 data-score（越界/非数字）→ null', () => {
        const doc = parse(
            card(
                '<span class="missav-status-tag" data-status="hasWatch"></span>' +
                    '<div class="jhs-missav-user-rating is-rated" data-score="9"></div>'
            )
        );
        expect(getItemScore(doc.querySelector('.thumbnail.group')!)).toBeNull();
    });

    it('融合态右上角状态标签上的 data-score 优先参与读取（兼容回退旧评分徽标）', () => {
        const doc = parse(card('<span class="missav-status-tag" data-status="hasWatch" data-score="4"></span>'));
        expect(getItemScore(doc.querySelector('.thumbnail.group')!)).toBe(4);
    });

    it('非已观看卡片 → null（不参与星级筛选）', () => {
        const doc = parse(
            card('<span class="missav-status-tag" data-status="favorite"></span>' + rating(4))
        );
        expect(getItemScore(doc.querySelector('.thumbnail.group')!)).toBeNull();
    });

    it('parseScoreChipValue：仅接受 score:0..score:5', () => {
        expect(parseScoreChipValue('score:0')).toBe(0);
        expect(parseScoreChipValue('score:5')).toBe(5);
        expect(parseScoreChipValue('score:6')).toBeNull();
        expect(parseScoreChipValue('score:x')).toBeNull();
        expect(parseScoreChipValue('favorite')).toBeNull();
    });
});

describe('collectStatusCounts', () => {
    it('混合计数：按显示名聚合，重复状态叠加', () => {
        document.body.innerHTML =
            card('<span class="missav-status-tag" data-status="favorite"></span>') +
            card('<span class="missav-status-tag" data-status="favorite"></span>') +
            card('<span class="missav-status-tag" data-status="hasWatch"></span>');
        expect(collectStatusCounts()).toEqual({ '⭐ 已收藏': 2, '🔍 已观看': 1 });
    });

    it('无标签计入 NO_TAG_VALUE', () => {
        document.body.innerHTML =
            card() + card('<span class="missav-status-tag" data-status="filter"></span>');
        expect(collectStatusCounts()).toEqual({ [NO_TAG_VALUE]: 1, '🚫 已屏蔽': 1 });
    });

    it('空页面 → {}', () => {
        document.body.innerHTML = '';
        expect(collectStatusCounts()).toEqual({});
    });

    it('Alpine 占位骨架不计入「无标签」', () => {
        document.body.innerHTML = PLACEHOLDER + card('<span class="missav-status-tag" data-status="favorite"></span>');
        expect(collectStatusCounts()).toEqual({ '⭐ 已收藏': 1 });
    });
});

describe('collectScoreCounts / visibleScoreChips', () => {
    it('分别统计带明确分值的已观看卡片与未知评分卡片；占位骨架不计入', () => {
        document.body.innerHTML =
            PLACEHOLDER +
            card() +
            watchCard(4) +
            watchCard(4) +
            watchCard(0) +
            watchCard();
        expect(collectScoreCounts()).toEqual({ counts: { 4: 2, 0: 1 }, watched: 3, unknown: 1 });
    });

    it('无已观看卡片且无激活星级芯片 → 不展示任何档位', () => {
        expect(visibleScoreChips({}, new Set(), 0)).toEqual([]);
        expect(visibleScoreChips({ 4: 2 }, new Set(), 2)).toEqual([4]);
    });

    it('激活档位计数归零仍保活（筛选态不无声消失）', () => {
        expect(visibleScoreChips({ 3: 1 }, new Set(['score:4']), 1)).toEqual([3, 4]);
        expect(visibleScoreChips({}, new Set(['score:4']), 0)).toEqual([4]);
    });
});

describe('collectMissavSavedCounts / collectVltTagCounts 占位过滤', () => {
    it('Alpine 占位骨架不计入未收藏 / 无清单', () => {
        document.body.innerHTML =
            PLACEHOLDER +
            card('<div class="jhs-missav-card-meta" data-missav-saved="yes"></div>');
        expect(collectMissavSavedCounts()).toEqual({ saved: 1, unsaved: 0 });
        expect(collectVltTagCounts()).toEqual({ counts: {}, orderedNames: [], noTagCount: 1 });
    });
});

describe('applyFilter', () => {
    it('无 grid 容器（异常 DOM）：隐藏缩略图自身', () => {
        document.body.innerHTML =
            card('<span class="missav-status-tag" data-status="favorite"></span>') +
            card('<span class="missav-status-tag" data-status="hasWatch"></span>');
        applyFilter(new Set(['favorite']));
        const items = Array.from(document.querySelectorAll<HTMLElement>('.thumbnail.group'));
        expect(items[0].style.display).toBe('');
        expect(items[1].style.display).toBe('none');
        expect(items[1].getAttribute(MSF_STATUS_HIDDEN_ATTR)).toBe('1');
    });

    it('初始页结构（grid > 包装DIV > 缩略图）：隐藏 grid cell（外层包装），grid 自动重排不留空洞', () => {
        const grid = document.createElement('div');
        grid.className = 'grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5';
        const wrap1 = document.createElement('div');
        wrap1.innerHTML = card('<span class="missav-status-tag" data-status="favorite"></span>');
        const wrap2 = document.createElement('div');
        wrap2.innerHTML = card('<span class="missav-status-tag" data-status="hasWatch"></span>');
        grid.append(wrap1, wrap2);
        document.body.appendChild(grid);

        applyFilter(new Set(['favorite']));

        // favorite 命中 → 包装 DIV 显示
        expect(wrap1.style.display).toBe('');
        expect(wrap1.getAttribute(MSF_STATUS_HIDDEN_ATTR)).toBeNull();
        // hasWatch 未命中 → 包装 DIV 隐藏（而非缩略图），grid 项移除流中自动重排
        expect(wrap2.style.display).toBe('none');
        expect(wrap2.getAttribute(MSF_STATUS_HIDDEN_ATTR)).toBe('1');
        // 缩略图自身不受影响
        const thumbs = Array.from(document.querySelectorAll<HTMLElement>('.thumbnail.group'));
        expect(thumbs[1].style.display).toBe('');
        expect(thumbs[1].getAttribute(MSF_STATUS_HIDDEN_ATTR)).toBeNull();
    });

    it('瀑布流追加结构（grid > 缩略图）：隐藏缩略图自身（grid 直接子项）', () => {
        const grid = document.createElement('div');
        grid.className = 'grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5';
        grid.innerHTML =
            card('<span class="missav-status-tag" data-status="favorite"></span>') +
            card('<span class="missav-status-tag" data-status="hasWatch"></span>');
        document.body.appendChild(grid);

        applyFilter(new Set(['favorite']));
        const items = Array.from(document.querySelectorAll<HTMLElement>('.thumbnail.group'));
        expect(items[0].style.display).toBe('');
        expect(items[1].style.display).toBe('none');
        expect(items[1].getAttribute(MSF_STATUS_HIDDEN_ATTR)).toBe('1');
    });

    it('空 active → 全部恢复显示，清除隐藏标记（含 grid cell 包装，仅撤销自己写过的 display）', () => {
        const grid = document.createElement('div');
        grid.className = 'grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5';
        const wrap = document.createElement('div');
        wrap.setAttribute(MSF_STATUS_HIDDEN_ATTR, '1');
        wrap.setAttribute('data-mstf-display-owned', '1');
        wrap.style.display = 'none';
        wrap.innerHTML = card('<span class="missav-status-tag" data-status="hasDown"></span>');
        grid.appendChild(wrap);
        document.body.appendChild(grid);

        applyFilter(new Set());
        expect(wrap.style.display).toBe('');
        expect(wrap.getAttribute(MSF_STATUS_HIDDEN_ATTR)).toBeNull();
    });

    it('回归：首页首位 Alpine 骨架在 采集 → 筛选 → 清空 全过程中 display 恒为 none 且不进任何栏计数', () => {
        document.body.innerHTML =
            '<div class="grid grid-cols-2 md:grid-cols-3">' +
            PLACEHOLDER +
            '<div>' + card('<span class="missav-status-tag" data-status="favorite"></span>') + '</div>' +
            '<div>' + card('<span class="missav-status-tag" data-status="hasWatch" data-score="4"></span>') + '</div>' +
            '</div>';

        const placeholder = document.querySelector<HTMLElement>('[x-show]')!;
        expect(collectStatusCounts()).toEqual({ '⭐ 已收藏': 1, '🔍 已观看': 1 });

        applyFilter(new Set(['favorite']));
        expect(placeholder.style.display).toBe('none');
        expect(placeholder.getAttribute(MSF_STATUS_HIDDEN_ATTR)).toBeNull();
        expect(placeholder.getAttribute('data-mstf-display-owned')).toBeNull();

        applyFilter(new Set(['score:4']));
        expect(placeholder.style.display).toBe('none');

        applyFilter(new Set());
        expect(placeholder.style.display).toBe('none');
        expect(placeholder.hasAttribute('data-mstf-display-owned')).toBe(false);
    });

    it('正交：同番号折叠标记在清空三栏筛选后仍保持隐藏', () => {
        const grid = document.createElement('div');
        grid.className = 'grid grid-cols-2';
        grid.innerHTML =
            card('<span class="missav-status-tag" data-status="favorite"></span>') +
            card('<span class="missav-status-tag" data-status="hasWatch"></span>');
        document.body.appendChild(grid);

        const items = Array.from(document.querySelectorAll<HTMLElement>('.thumbnail.group'));
        items[1].setAttribute(MSF_GROUP_FOLDED_ATTR, '1');
        items[1].style.display = 'none';

        applyFilter(new Set(['favorite']));
        applyFilter(new Set());
        expect(items[1].style.display).toBe('none');
        expect(items[1].getAttribute(MSF_GROUP_FOLDED_ATTR)).toBe('1');
        expect(items[0].style.display).toBe('');
    });

    it('星级筛选：包含 score:4 仅显 4 星已观看卡片，排除 score:4 相反', () => {
        document.body.innerHTML =
            '<div class="grid grid-cols-2">' +
            watchCard(4) +
            watchCard(3) +
            watchCard() +
            '</div>';
        const items = Array.from(document.querySelectorAll<HTMLElement>('.thumbnail.group'));
        expect(items.map((item) => item.style.display)).toEqual(['', '', '']);

        applyFilter(new Set(['score:4']));
        expect(items.map((item) => item.style.display)).toEqual(['', 'none', 'none']);

        applyFilter({ included: new Set(), excluded: new Set(['score:4']) });
        expect(items.map((item) => item.style.display)).toEqual(['none', '', '']);

        applyFilter(new Set(['hasWatch']));
        expect(items.map((item) => item.style.display)).toEqual(['', '', '']);
    });
});