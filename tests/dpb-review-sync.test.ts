// @vitest-environment jsdom
/**
 * 详情页评分同步冲突判定 + JavDB 列表页评分显示语义回归。
 *
 * 覆盖两条需求：
 * 1. 列表页：明确 0 星显示 `★ 0`；只有「未知具体评分」才显示绿色「已看」占位；
 * 2. 详情页：脚本记录已读但无具体评分（score === undefined）时，网站确认的分值
 *    （含 0 星）静默采纳并落库，不弹冲突确认；脚本已有明确分值且与网站不同、
 *    或两侧状态类别不同时才弹差异确认。
 *
 * environment: jsdom（需要真实 DOM 解析 .review-buttons 与列表卡片）。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FAVORITE_ACTION, HAS_WATCH_ACTION } from '@constants/status';
import type { DetailPageButtonPlugin } from '@plugins/detail-page-button-plugin';
import { autoSyncReviewState } from '@plugins/detail-page-button/dpb-review-sync';
import { RatingDisplayPlugin } from '@plugins/rating-display/rating-display-plugin';
import { RatingCache } from '@platform/storage/rating-cache/rating-cache';

/** car_list 本地记录替身。 */
interface LocalCar {
    status?: string;
    score?: number;
}

let local: LocalCar | undefined;
const saveCar = vi.fn(async (input: { actionType: string; score?: number }) => {
    local = {
        status: input.actionType,
        ...(input.score === undefined ? {} : { score: input.score })
    };
});
const openDialog = vi.fn((options: { cancel?: () => void }) => {
    // 弹窗替身：立即按「取消」结算，避免测试卡在等待用户点击。
    options.cancel?.();
    return 1;
});

/** 构造详情页插件替身（只提供对账路径用到的能力）。 */
function createPlugin(): DetailPageButtonPlugin {
    return {
        getPageInfo: () => ({ carNum: 'ABC-1', url: 'https://javdb.com/v/abc1' }),
        broadcastWantWatchedSync: vi.fn(),
        showStatus: vi.fn(async () => {})
    } as unknown as DetailPageButtonPlugin;
}

/** 渲染网站原生评价按钮区（与 readServerReviewState 选择器一致）。 */
function renderReview(state: { want?: boolean; watched?: boolean; score?: number }): void {
    document.body.innerHTML = `<div class="review-buttons">
        ${state.want ? '<a href="/users/want_watch_videos"><span class="tag is-info is-light"></span></a>' : ''}
        ${state.watched ? '<a href="/users/watched_videos"><span class="tag is-success is-light"></span></a>' : ''}
        ${typeof state.score === 'number' ? `<input name="video_review[score]" checked value="${state.score}">` : ''}
    </div>`;
}

beforeEach(() => {
    local = undefined;
    saveCar.mockClear();
    openDialog.mockClear();
    vi.stubGlobal('storageManager', {
        getCar: vi.fn(async () => local),
        saveCar,
        clearCarListCache: vi.fn()
    });
    vi.stubGlobal('clog', { log: vi.fn(), warn: vi.fn(), error: vi.fn() });
    vi.stubGlobal('show', { ok: vi.fn(), error: vi.fn() });
    vi.stubGlobal('layer', { open: openDialog, close: vi.fn() });
    vi.stubGlobal('$', vi.fn());
    RatingCache._data = {};
});

afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
});

describe('autoSyncReviewState：脚本无评分时静默采纳网站分值', () => {
    it('脚本已读无 score + 网站 4 星 → 落库 score 4，不弹冲突', async () => {
        local = { status: HAS_WATCH_ACTION };
        renderReview({ watched: true, score: 4 });
        const plugin = createPlugin();

        await autoSyncReviewState(plugin);

        expect(openDialog).not.toHaveBeenCalled();
        expect(saveCar).toHaveBeenCalledTimes(1);
        expect(saveCar.mock.calls[0][0]).toMatchObject({ actionType: HAS_WATCH_ACTION, score: 4 });
        expect(plugin.broadcastWantWatchedSync).toHaveBeenCalledWith(
            expect.objectContaining({ carNum: 'ABC-1', status: HAS_WATCH_ACTION, score: 4 })
        );
    });

    it('脚本已读无 score + 网站确认 0 星 → 落库 score 0，不弹冲突', async () => {
        local = { status: HAS_WATCH_ACTION };
        renderReview({ watched: true });

        await autoSyncReviewState(createPlugin());

        expect(openDialog).not.toHaveBeenCalled();
        expect(saveCar.mock.calls[0][0]).toMatchObject({ actionType: HAS_WATCH_ACTION, score: 0 });
    });

    it('网站同时带「想看 + 已看」标签 → 仍静默采纳已看分值（不因想看维度弹窗）', async () => {
        local = { status: HAS_WATCH_ACTION };
        renderReview({ want: true, watched: true, score: 4 });

        await autoSyncReviewState(createPlugin());

        expect(openDialog).not.toHaveBeenCalled();
        expect(saveCar.mock.calls[0][0]).toMatchObject({ actionType: HAS_WATCH_ACTION, score: 4 });
    });
});

describe('autoSyncReviewState：明确冲突仍弹差异确认', () => {
    it('脚本明确 0 星 + 网站 4 星 → 弹冲突，不落库', async () => {
        local = { status: HAS_WATCH_ACTION, score: 0 };
        renderReview({ watched: true, score: 4 });

        await autoSyncReviewState(createPlugin());

        expect(openDialog).toHaveBeenCalledTimes(1);
        expect(saveCar).not.toHaveBeenCalled();
    });

    it('脚本 3 星 + 网站 5 星 → 弹冲突', async () => {
        local = { status: HAS_WATCH_ACTION, score: 3 };
        renderReview({ watched: true, score: 5 });

        await autoSyncReviewState(createPlugin());

        expect(openDialog).toHaveBeenCalledTimes(1);
        expect(saveCar).not.toHaveBeenCalled();
    });

    it('脚本已读 + 网站收藏（类别不同）→ 弹冲突', async () => {
        local = { status: HAS_WATCH_ACTION, score: 3 };
        renderReview({ want: true });

        await autoSyncReviewState(createPlugin());

        expect(openDialog).toHaveBeenCalledTimes(1);
        expect(saveCar).not.toHaveBeenCalled();
    });

    it('脚本收藏 + 网站已读（类别不同）→ 弹冲突', async () => {
        local = { status: FAVORITE_ACTION };
        renderReview({ watched: true, score: 5 });

        await autoSyncReviewState(createPlugin());

        expect(openDialog).toHaveBeenCalledTimes(1);
        expect(saveCar).not.toHaveBeenCalled();
    });

    it('脚本与网站状态、分值完全一致 → 静默返回（不弹窗不写入）', async () => {
        local = { status: HAS_WATCH_ACTION, score: 5 };
        renderReview({ watched: true, score: 5 });

        await autoSyncReviewState(createPlugin());

        expect(openDialog).not.toHaveBeenCalled();
        expect(saveCar).not.toHaveBeenCalled();
    });
});

describe('JavDB 列表页评分显示：0 星 vs 未知', () => {
    /** 构造一张带番号标题的列表卡片。 */
    function makeItem(carNum: string): HTMLElement {
        document.body.innerHTML = `<div class="item">
            <div class="cover"></div>
            <div class="video-title"><strong>${carNum}</strong></div>
        </div>`;
        return document.querySelector('.item') as HTMLElement;
    }

    it('car_list 记录带明确 0 星 → 显示 ★ 0', () => {
        const plugin = new RatingDisplayPlugin();
        plugin.watchedMap.set('ABC-1', { carNum: 'ABC-1', status: 'hasWatch', score: 0 });
        const item = makeItem('ABC-1');

        plugin.processItem(item);

        const tag = item.querySelector('.jhs-user-rating') as HTMLElement;
        expect(tag.classList.contains('is-rated')).toBe(true);
        expect(tag.textContent).toBe('★0');
        expect(tag.title).toBe('已看 · 0 星');
    });

    it('缓存有明确 0 星 → 显示 ★ 0', () => {
        const plugin = new RatingDisplayPlugin();
        plugin.watchedMap.set('ABC-1', { carNum: 'ABC-1', status: 'hasWatch' });
        RatingCache._data['ABC-1'] = { rating: 0, updatedAt: 1 };
        const item = makeItem('ABC-1');

        plugin.processItem(item);

        const tag = item.querySelector('.jhs-user-rating') as HTMLElement;
        expect(tag.textContent).toBe('★0');
    });

    it('记录无具体评分 → 显示绿色「已看」占位', () => {
        const plugin = new RatingDisplayPlugin();
        plugin.watchedMap.set('ABC-1', { carNum: 'ABC-1', status: 'hasWatch' });
        const item = makeItem('ABC-1');

        plugin.processItem(item);

        const tag = item.querySelector('.jhs-user-rating') as HTMLElement;
        expect(tag.classList.contains('is-placeholder')).toBe(true);
        expect(tag.textContent).toBe('已看');
        expect(tag.title).toBe('已看（评分未知，悬停加载）');
    });
});