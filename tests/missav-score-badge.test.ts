// @vitest-environment jsdom
/**
 * MissAV 已读评分展示 + 网格 cell 显隐基座回归测试。
 *
 * 覆盖：
 * 1. missav-grid-cell：Alpine `x-show` 骨架识别、`javascript:;` 拒收、FC2 变体完整番号；
 * 2. missav-grid-cell：三栏隐藏属性合成 display，所有权标记绝不擦除外来 `display:none`；
 * 3. missav-renderer：右上角纯状态标签（不含星级）+ 封面右下角评分徽标（★N / 绿色「已看」）；
 * 4. missav-status-tag-plugin：详情页不再注入 JavDB 状态徽标（推荐网格照常渲染）。
 */
import { readFileSync } from 'node:fs';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { handleMissavFileChange } from '@plugins/setting/data-import-export';
import { importLocalDB } from '@plugins/car-status-sync/car-status-db-io';

import {
    MISSAV_ALL_HIDDEN_ATTRS,
    MSF_DISPLAY_OWNED_ATTR,
    MSF_GROUP_FOLDED_ATTR,
    MSF_SAVED_HIDDEN_ATTR,
    MSF_STATUS_HIDDEN_ATTR,
    MSF_VLT_HIDDEN_ATTR,
    extractMissavCardIdentity,
    extractMissavCardSlug,
    getMissavGridCell,
    hasAnyMissavHidden,
    hasMissavFilterHidden,
    isMissavPlaceholderCard,
    setMissavCellHidden,
    syncMissavCellDisplay
} from '@platform/site/missav-grid-cell';
import { createBadge, renderBadges } from '@plugins/car-status-sync/missav-renderer';
import { MissavStatusTagPlugin } from '@plugins/car-status-sync/missav-status-tag-plugin';

vi.mock('@plugins/car-status-sync/car-status-db-io', async (importOriginal) => {
    const actual = await importOriginal<Record<string, unknown>>();
    return { ...actual, importLocalDB: vi.fn(async () => 2) };
});
vi.mock('@plugins/video-lists-tag/ui/vlt-toast', () => ({ showToast: vi.fn() }));

const card = (html: string): HTMLElement => {
    document.body.innerHTML = `<div class="grid grid-cols-2">${html}</div>`;
    return document.querySelector<HTMLElement>('.thumbnail.group')!;
};

afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    document.body.innerHTML = '';
    window.history.replaceState({}, '', '/');
});

describe('missav-grid-cell（占位与身份提取）', () => {
    it('Alpine x-show 骨架（仅 javascript:;）判定为占位卡片', () => {
        const el = card(
            '<div class="thumbnail group" x-show="! recommendItems[0].length">' +
                '<div class="relative aspect-w-16 aspect-h-9"><a href="javascript:;">封面</a></div>' +
                '</div>'
        );
        expect(extractMissavCardSlug(el)).toBeNull();
        expect(extractMissavCardIdentity(el)).toBeNull();
        expect(isMissavPlaceholderCard(el)).toBe(true);
    });

    it('x-show 但含真实视频链接 → 非占位；无图片仅有 # 锚点 → 占位', () => {
        const hydrated = card(
            '<div class="thumbnail group" x-show="recommendItems.length">' +
                '<a href="https://missav.ws/cn/hmn-095" alt="hmn-095"></a>' +
                '</div>'
        );
        expect(isMissavPlaceholderCard(hydrated)).toBe(false);

        const empty = card(
            '<div class="thumbnail group"><a href="#">空</a></div>'
        );
        expect(isMissavPlaceholderCard(empty)).toBe(true);
    });

    it('身份提取跳过扩展注入链接，FC2 变体 slug 保留完整编号', () => {
        const injected = card(
            '<div class="thumbnail group">' +
                '<a class="jhs-missav-vlt-tag" href="https://javdb.com/lists/l1">清单</a>' +
                '</div>'
        );
        expect(extractMissavCardIdentity(injected)).toBeNull();

        const fc2 = card(
            '<div class="thumbnail group">' +
                '<a href="javascript:;">未水合</a>' +
                '<a alt="fc2-ppv-4955762-chinese-subtitle"></a>' +
                '</div>'
        );
        expect(extractMissavCardIdentity(fc2)).toEqual({
            slug: 'fc2-ppv-4955762-chinese-subtitle',
            carNum: 'FC2-PPV-4955762'
        });
    });

    it('getMissavGridCell：包装 DIV 为 grid 子项时返回包装，瀑布流直属卡片返回自身', () => {
        document.body.innerHTML = `
            <div class="grid grid-cols-2">
                <div id="wrap"><div class="thumbnail group" id="inner"></div></div>
                <div class="thumbnail group" id="direct"></div>
            </div>`;
        const inner = document.getElementById('inner') as HTMLElement;
        const direct = document.getElementById('direct') as HTMLElement;
        expect(getMissavGridCell(inner)).toBe(document.getElementById('wrap'));
        expect(getMissavGridCell(direct)).toBe(direct);
    });
});

describe('missav-grid-cell（多 owner 显隐合成与所有权）', () => {
    it('三栏任一置位即隐藏，全部释放才恢复；折叠属性同样参与合成', () => {
        document.body.innerHTML = '<div id="cell"></div>';
        const cell = document.getElementById('cell') as HTMLElement;

        setMissavCellHidden(cell, MSF_STATUS_HIDDEN_ATTR, true);
        syncMissavCellDisplay(cell);
        expect(cell.style.display).toBe('none');
        expect(hasMissavFilterHidden(cell)).toBe(true);

        setMissavCellHidden(cell, MSF_SAVED_HIDDEN_ATTR, true);
        syncMissavCellDisplay(cell);
        setMissavCellHidden(cell, MSF_STATUS_HIDDEN_ATTR, false);
        syncMissavCellDisplay(cell);
        expect(cell.style.display).toBe('none');

        setMissavCellHidden(cell, MSF_VLT_HIDDEN_ATTR, true);
        syncMissavCellDisplay(cell);
        setMissavCellHidden(cell, MSF_SAVED_HIDDEN_ATTR, false);
        setMissavCellHidden(cell, MSF_VLT_HIDDEN_ATTR, false);
        syncMissavCellDisplay(cell);
        expect(cell.style.display).toBe('');
        expect(cell.getAttribute(MSF_DISPLAY_OWNED_ATTR)).toBeNull();
        expect(hasAnyMissavHidden(cell)).toBe(false);

        setMissavCellHidden(cell, MSF_GROUP_FOLDED_ATTR, true);
        syncMissavCellDisplay(cell);
        expect(cell.style.display).toBe('none');
        expect(hasMissavFilterHidden(cell)).toBe(false);
        expect(hasAnyMissavHidden(cell)).toBe(true);
        expect(MISSAV_ALL_HIDDEN_ATTRS).toContain(MSF_GROUP_FOLDED_ATTR);
    });

    it('绝不擦除 Alpine / 外来的 display:none（无所有权标记时不动 style）', () => {
        document.body.innerHTML = '<div id="cell" style="display:none"></div>';
        const cell = document.getElementById('cell') as HTMLElement;

        syncMissavCellDisplay(cell);
        expect(cell.style.display).toBe('none');
        expect(cell.getAttribute(MSF_DISPLAY_OWNED_ATTR)).toBeNull();

        // 外来 display:block 同样不应被空隐藏集合改写
        cell.style.display = 'block';
        syncMissavCellDisplay(cell);
        expect(cell.style.display).toBe('block');
    });

    it('隐藏属性置位时不接管外来 display:none，解除后仍保持外来隐藏', () => {
        document.body.innerHTML = '<div id="cell" style="display:none"></div>';
        const cell = document.getElementById('cell') as HTMLElement;

        setMissavCellHidden(cell, MSF_STATUS_HIDDEN_ATTR, true);
        syncMissavCellDisplay(cell);
        expect(cell.style.display).toBe('none');
        expect(cell.getAttribute(MSF_DISPLAY_OWNED_ATTR)).toBeNull();

        setMissavCellHidden(cell, MSF_STATUS_HIDDEN_ATTR, false);
        syncMissavCellDisplay(cell);
        expect(cell.style.display).toBe('none');
        expect(cell.getAttribute(MSF_DISPLAY_OWNED_ATTR)).toBeNull();
    });
});

describe('missav-renderer（右上角状态标签 + 右下角评分徽标）', () => {
    const cardHtml = (extra = ''): string =>
        '<div class="grid grid-cols-2">' +
        '<div class="thumbnail group">' +
        '<div class="relative aspect-w-16 aspect-h-9">' +
        '<a alt="hmn-095" href="/cn/hmn-095"></a>' +
        extra +
        '</div>' +
        '</div>' +
        '</div>';

    const renderCard = (
        status: string,
        url: string,
        score?: number,
        extra = ''
    ): { total: number; tag: HTMLElement | null; rating: HTMLElement | null } => {
        document.body.innerHTML = cardHtml(extra);
        const container = document.body.querySelector<HTMLElement>('.grid')!;
        const record = score === undefined ? { status, url } : { status, url, score };
        const res = renderBadges(container, new Map([['HMN-095', record]]));
        return {
            total: res.total,
            tag: container.querySelector<HTMLElement>('.missav-status-tag'),
            rating: container.querySelector<HTMLElement>('.jhs-missav-user-rating')
        };
    };

    it('明确分值（含 0 星）→ 融合内嵌进右上角 .missav-status-tag（data-score + .jhs-status-score），无独立右下角徽标', () => {
        for (const score of [0, 1, 2, 3, 4, 5]) {
            const { tag, rating } = renderCard('hasWatch', 'https://javdb.com/v/abc', score);
            expect(tag!.classList.contains('is-watched-rated')).toBe(true);
            expect(tag!.dataset.score).toBe(String(score));
            expect(tag!.querySelector('.jhs-status-score .jhs-rd-icon')!.textContent).toBe('\u2605');
            expect(tag!.querySelector('.jhs-status-score .jhs-rd-num')!.textContent).toBe(String(score));
            expect(tag!.getAttribute('title')).toBe(`JavDB 已观看 · ${score}/5 星（点击跳转 JavDB）`);
            expect(rating).toBeNull();
        }
    });

    it('评分未知 → 仅保留纯「已观看」，不写 data-score、不渲染分值节点', () => {
        const { tag, rating } = renderCard('hasWatch', 'https://javdb.com/v/abc');
        expect(tag!.textContent).toBe('\u{1F50D} 已观看');
        expect(tag!.dataset.score).toBeUndefined();
        expect(tag!.querySelector('.jhs-status-score')).toBeNull();
        expect(tag!.classList.contains('is-watched-rated')).toBe(false);
        expect(tag!.title).toBe('JavDB 已观看（评分未知，点击跳转 JavDB）');
        expect(rating).toBeNull();
    });

    it('越界/非有限分值降级为未知；非 hasWatch 不渲染评分节点', () => {
        for (const score of [6, -1, Number.NaN]) {
            const { tag, rating } = renderCard('hasWatch', 'https://javdb.com/v/abc', score);
            expect(tag!.dataset.score).toBeUndefined();
            expect(tag!.querySelector('.jhs-status-score')).toBeNull();
            expect(rating).toBeNull();
        }

        const favorite = renderCard('favorite', 'https://javdb.com/v/abc', 4);
        expect(favorite.tag!.textContent).toBe('\u2B50 已收藏');
        expect(favorite.tag!.dataset.score).toBeUndefined();
        expect(favorite.rating).toBeNull();
    });

    it('清理历史残留的右下角 .jhs-missav-user-rating 节点，避免双显示', () => {
        const { tag, rating } = renderCard(
            'hasWatch',
            'https://javdb.com/v/abc',
            4,
            '<div class="jhs-missav-user-rating is-rated" data-score="4">★4</div>'
        );
        expect(tag!.dataset.score).toBe('4');
        expect(rating).toBeNull();
    });

    it('分值变更原地更新，未变化时跳过；状态切离 hasWatch 移除评分节点', () => {
        document.body.innerHTML = cardHtml();
        const container = document.body.querySelector<HTMLElement>('.grid')!;
        const map = new Map([['HMN-095', { status: 'hasWatch', url: 'https://javdb.com/v/abc', score: 4 }]]);

        expect(renderBadges(container, map).total).toBe(1);
        expect(renderBadges(container, map).total).toBe(0);

        map.set('HMN-095', { status: 'hasWatch', url: 'https://javdb.com/v/abc', score: 0 });
        expect(renderBadges(container, map).total).toBe(1);
        const tag = container.querySelector<HTMLElement>('.missav-status-tag')!;
        expect(tag.dataset.score).toBe('0');
        expect(tag.querySelector('.jhs-rd-num')!.textContent).toBe('0');

        map.set('HMN-095', { status: 'favorite', url: 'https://javdb.com/v/abc' });
        expect(renderBadges(container, map).total).toBe(1);
        expect(container.querySelector('.jhs-missav-user-rating')).toBeNull();
        expect(container.querySelector('.missav-status-tag')!.textContent).toBe('\u2B50 已收藏');
        expect(container.querySelector('.missav-status-tag')!.querySelector('.jhs-status-score')).toBeNull();
    });

    it('记录消失时完整移除状态标签与融合评分', () => {
        document.body.innerHTML = cardHtml();
        const container = document.body.querySelector<HTMLElement>('.grid')!;
        renderBadges(
            container,
            new Map([['HMN-095', { status: 'hasWatch', url: 'https://javdb.com/v/abc', score: 5 }]])
        );
        expect(container.querySelector<HTMLElement>('.missav-status-tag')!.dataset.score).toBe('5');

        renderBadges(container, new Map());
        expect(container.querySelector('.missav-status-tag')).toBeNull();
        expect(container.querySelector('.jhs-missav-user-rating')).toBeNull();
    });

    it('Alpine 骨架占位卡片不挂徽标', () => {
        document.body.innerHTML =
            '<div class="grid grid-cols-2">' +
            '<div class="thumbnail group" x-show="! recommendItems[0].length">' +
            '<a href="javascript:;">骨架</a>' +
            '</div></div>';
        const container = document.body.querySelector<HTMLElement>('.grid')!;
        const res = renderBadges(container, new Map([['', { status: 'hasWatch', url: '' }]]));
        expect(res.total).toBe(0);
        expect(container.querySelector('.missav-status-tag')).toBeNull();
        expect(container.querySelector('.jhs-missav-user-rating')).toBeNull();
    });

    it('createBadge 直接构造纯状态可点击标签（无星级）', () => {
        const badge = createBadge('hasWatch', 'https://javdb.com/v/x')!;
        expect(badge.textContent).toBe('\u{1F50D} 已观看');
        expect(badge.dataset.score).toBeUndefined();
        expect(badge.href).toBe('https://javdb.com/v/x');
        expect(badge.target).toBe('_blank');
    });
});

describe('missav-status-tag-plugin（详情页不注入 JavDB 状态）', () => {
    it('详情页 h1 旁不渲染 JavDB 状态徽标，推荐网格卡片照常渲染状态与评分', () => {
        window.history.replaceState({}, '', '/cn/hmn-095');
        document.body.innerHTML =
            '<h1>影片标题</h1>' +
            '<div class="grid grid-cols-2">' +
            '<div class="thumbnail group">' +
            '<div class="relative"><a alt="hmn-095" href="/cn/hmn-095"></a></div>' +
            '</div></div>';
        expect(document.querySelector('#sprite-plyr')).toBeNull();

        const plugin = new MissavStatusTagPlugin();
        plugin.processPage(
            new Map([['HMN-095', { status: 'hasWatch', url: 'https://javdb.com/v/abc', score: 5 }]]),
            new Map(),
            new Set()
        );

        expect(document.querySelector('.jhs-missav-detail-javdb-badge')).toBeNull();
        expect(document.querySelector('h1')!.querySelector('.jhs-missav-detail-javdb-badge')).toBeNull();

        const card = document.querySelector('.thumbnail.group')!;
        const statusTag = card.querySelector<HTMLElement>('.missav-status-tag')!;
        expect(statusTag.textContent).toContain('已观看');
        expect(statusTag.dataset.score).toBe('5');
        expect(card.querySelector('.jhs-missav-user-rating')).toBeNull();
    });
});

describe('导入列存保留评分（v2 scores 列）', () => {
    it('列存 hasWatch 桶的 scores 回填为行式 score，未评分不生成字段', async () => {
        const chain = {
            text: () => chain,
            html: () => chain,
            css: () => chain
        };
        vi.stubGlobal('$', () => chain);
        const input = {
            files: [
                {
                    text: async () =>
                        JSON.stringify({
                            hasWatch: {
                                carNums: ['ROYD-380', 'SSIS-001'],
                                urls: ['/v/royd380', '/v/ssis001'],
                                update_date: ['', ''],
                                scores: [5, 0]
                            },
                            favorite: {
                                carNums: ['ABC-123'],
                                urls: ['/v/abc123'],
                                update_date: ['']
                            }
                        })
                }
            ],
            value: 'selected.json'
        };

        await handleMissavFileChange({ target: input } as unknown as Event);

        expect(importLocalDB).toHaveBeenCalledTimes(1);
        expect(vi.mocked(importLocalDB).mock.calls[0][0]).toEqual([
            {
                carNum: 'ROYD-380',
                status: 'hasWatch',
                url: 'https://javdb.com/v/royd380',
                score: 5
            },
            { carNum: 'SSIS-001', status: 'hasWatch', url: 'https://javdb.com/v/ssis001' },
            { carNum: 'ABC-123', status: 'favorite', url: 'https://javdb.com/v/abc123' }
        ]);
        expect(input.value).toBe('');
    });
});

describe('missav-card-meta.css（抵消 .aspect-w-16 > * 全幅拉伸）', () => {
    const css = readFileSync('src/styles/car-status-sync/missav-card-meta.css', 'utf8');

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

    it('评分徽标显式重置 top/left/width 与宽高上限', () => {
        const rule = ruleBlock('.aspect-w-16 > .jhs-missav-user-rating,');
        expect(rule).toContain('top: auto;');
        expect(rule).toContain('left: auto;');
        expect(rule).toContain('width: auto;');
        expect(rule).toContain('max-width: max-content;');
        expect(rule).toContain('bottom: 4px;');
    });

    it('原生时长胶囊存在时叠放到 bottom: 32px 且保持右侧 4px 间距', () => {
        const rule = ruleBlock('.aspect-w-16 > .jhs-missav-user-rating.has-duration-below');
        expect(rule).toContain('bottom: 32px;');
        expect(rule).toContain('right: 4px;');
    });
});
