// @vitest-environment jsdom
/**
 * 本地「MissAV 收藏清单」核心逻辑回归测试（jsdom）。
 *
 * 覆盖：
 * 1. `isMissavSavedListPath` / `detectPageContext` 精确放行 `/search_advanced?handleMissavSaved=1`；
 * 2. `parseJavdbSearchResults` / `parseRetryAfterMs` / `searchJavdbByCarNum` 单次请求与硬拦截识别；
 * 3. `isCacheEntryFresh` TTL；
 * 4. `MissavSavedListPageController`：无分页虚拟懒加载瀑布流（屏外不渲染 DOM、滚屏挂载/回收、paddingTop/Bottom 撑高）、
 *    自动开跑平滑随机限流与跨刷新持久 `nextLaunchAt`、跨标签冷却复查与不误清零、滚动小时硬配额停机、
 *    429 单次长退避与连续 2 次停机冷却、超长 Retry-After 停机、硬拦截零重试不落 miss 缓存、
 *    运行中单卡重试插队保并发 1、Retry-After: 0 下限钳位、销毁后不误启动、无全局 CSS 兜底、顶栏入口；
 * 5. 实时采集缓存、持久数据备份命名空间与设置页「缓存管理」。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@constants/site', () => ({
    isJavdbSite: true,
    isMissavSite: false
}));

import {
    detectPageContext,
    initPageContext,
    isMissavSavedListPath,
    isVideoListContext
} from '@platform/runtime/page-context';
import {
    getPersistentNamespaceForLegacyKey,
    LAZY_PERSISTENT_NAMESPACES,
    PERSISTENT_DATA_NAMESPACES
} from '@platform/storage/persistent-data-store-core';
import { TaskSupervisor } from '@platform/runtime/task-supervisor';
import { getCacheStats } from '@plugins/setting/cache-management';
import { countMainListItems } from '@platform/site/list-mount';
import {
    hasPrimaryFilterDatasetProvider,
    queryFilterItems,
    reconcileFilterVisibility
} from '@platform/site/filter-scope';
import { applySiteTagFilter } from '@plugins/site-tag-filter/stgf-apply';
import { collectSiteTagCounts } from '@plugins/site-tag-filter/stgf-collect';
import { createSiteTagChip } from '@plugins/site-tag-filter/stgf-ui';
import { collectStatusTagCounts } from '@plugins/status-tag-filter/stf-collect';
import { refreshChips as refreshVltChips } from '@plugins/video-lists-tag/ui/vlt-filter-bar';
import type { VltTags } from '@plugins/video-lists-tag/ui/vlt-tags';
import { VltDb } from '@plugins/video-lists-tag/video-lists-tag.contract';
import { SettingPlugin } from '@plugins/setting-plugin';
import {
    missavSavedListHeaderHtml,
    missavSavedMovieCardHtml
} from '@components/car-status-sync/missav-saved-list';

import * as cacheMod from '@plugins/car-status-sync/javdb-saved/missav-saved-list-cache';
import * as rateMod from '@plugins/car-status-sync/javdb-saved/missav-saved-list-rate-limit';
import {
    ensureMissavSavedListShell,
    MissavSavedListPageController,
    MSL_COOLDOWN_UNTIL_KEY,
    MSL_DEFAULT_ROW_HEIGHT_PX,
    MSL_GAP_MS_KEY,
    MSL_LIST_ID,
    MSL_NEXT_LAUNCH_AT_KEY,
    MSL_REQUEST_LOG_KEY,
    parseListRouteParams,
    type MissavSavedListTimingOptions
} from '@plugins/car-status-sync/javdb-saved/missav-saved-list-page';
import { randomBetween } from '@plugins/car-status-sync/javdb-saved/missav-saved-list-rate-limit';
import {
    parseJavdbSearchResults,
    parseRetryAfterMs,
    searchJavdbByCarNum
} from '@plugins/car-status-sync/javdb-saved/missav-saved-list-search';
import { JavdbMissavSavedPlugin } from '@plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin';
import * as savedProtocol from '@plugins/car-status-sync/missav-saved-protocol';

const FAST_TIMING: Partial<MissavSavedListTimingOptions> = {
    baseGapMs: 0,
    baseGapMaxMs: 0,
    maxGapMs: 200,
    maxGapCeilingMs: 400,
    maxRequestsPerMinute: 0,
    maxRequestsPerHour: 0,
    recoveryStreak: 15,
    rateLimitBackoffMs: [10],
    rateLimitJitterMs: 0,
    minRetryAfterMs: 10,
    maxRetryAfterMs: 500,
    maxConsecutiveRateLimits: 2,
    stopCooldownMs: 600_000,
    errorBackoffMs: [10],
    countdownTickMs: 10
};

function makeIndex(
    byCarNum: Record<string, string[]>,
    order?: string[],
    revision = 1
): savedProtocol.MissavSavedIndex {
    const map = new Map(Object.entries(byCarNum));
    let count = 0;
    for (const slugs of map.values()) count += slugs.length;
    return {
        byCarNum: map,
        ...(order ? { order } : {}),
        revision,
        count,
        carCount: map.size,
        ts: revision,
        ready: true
    };
}

function searchHtml(cards: string): string {
    return `<!doctype html><html><body><div class="movie-list h cols-4 vcols-8">${cards}</div></body></html>`;
}

function movieCardHtml(opts: {
    href: string;
    code: string;
    title: string;
    cover?: string;
    score?: string;
    meta?: string;
    playable?: string;
    tagText?: string;
    tagClass?: string;
}): string {
    return `<div class="item">
        <a href="${opts.href}" class="box" title="${opts.title}">
            <div class="cover ">
                ${opts.playable ? `<span class="tag-can-play cnsub">${opts.playable}</span>` : ''}
                <img loading="lazy" src="${opts.cover ?? 'https://c0.jdbstatic.com/covers/aa/test.jpg'}" />
            </div>
            <div class="video-title"><strong>${opts.code}</strong> ${opts.title}</div>
            <div class="score">
                ${
                    opts.score
                        ? `<span class="value"><span class="score-stars"><i class="icon-star"></i><i class="icon-star"></i><i class="icon-star"></i><i class="icon-star-half-empty"></i><i class="icon-star gray"></i></span>&nbsp;${opts.score}</span>`
                        : ''
                }
            </div>
            <div class="meta">${opts.meta ?? '2024-01-01'}</div>
            <div class="tags has-addons">
                ${opts.tagText ? `<span class="${opts.tagClass ?? 'tag is-warning'}">${opts.tagText}</span>` : ''}
            </div>
        </a>
    </div>`;
}

function makeResponse(
    html: string,
    status = 200,
    headers: Record<string, string> = {}
): Response {
    const lowerHeaders = new Map<string, string>();
    for (const [k, v] of Object.entries(headers)) lowerHeaders.set(k.toLowerCase(), v);
    return {
        ok: status >= 200 && status < 300,
        status,
        headers: { get: (name: string) => lowerHeaders.get(name.toLowerCase()) ?? null },
        text: async () => html
    } as unknown as Response;
}

const memoryStorage = new Map<string, string>();
const localStorageStub = {
    getItem: (key: string) => memoryStorage.get(key) ?? null,
    setItem: (key: string, value: string) => {
        memoryStorage.set(key, String(value));
    },
    removeItem: (key: string) => {
        memoryStorage.delete(key);
    },
    clear: () => {
        memoryStorage.clear();
    }
};

beforeEach(() => {
    document.body.innerHTML = '';
    memoryStorage.clear();
    cacheMod.resetMissavSavedCacheRuntimeState();
    vi.stubGlobal('localStorage', localStorageStub);
    vi.stubGlobal('$', (sel: string) => document.querySelectorAll(sel));
    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true });
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    window.history.replaceState({}, '', '/');
});

afterEach(() => {
    memoryStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
});

describe('isMissavSavedListPath & detectPageContext', () => {
    it('仅精确放行免登录 /about?handleMissavSaved=1（兼容尾斜杠），不影响普通 /about 或 /search_advanced', () => {
        expect(isMissavSavedListPath('/about', '?handleMissavSaved=1')).toBe(true);
        expect(isMissavSavedListPath('/about/', '?handleMissavSaved=1&sort=code')).toBe(true);
        expect(isMissavSavedListPath('/about', '')).toBe(false);
        expect(isMissavSavedListPath('/about', '?handleMissavSaved=0')).toBe(false);
        expect(isMissavSavedListPath('/search_advanced', '?handleMissavSaved=1')).toBe(false);
        expect(isMissavSavedListPath('/search', '?handleMissavSaved=1')).toBe(false);
    });

    it('无 .movie-list 时仍将 /about?handleMissavSaved=1 判为 list 语境，普通 /about 为 unknown', () => {
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        const ctx = initPageContext();
        expect(ctx.isListPage).toBe(true);
        expect(ctx.pageType).toBe('list');
        expect(isVideoListContext()).toBe(true);

        window.history.replaceState({}, '', '/about');
        const aboutCtx = detectPageContext();
        expect(aboutCtx.isListPage).toBe(false);
        expect(aboutCtx.pageType).toBe('unknown');
    });

    it('parseListRouteParams 解析排序方式（无分页参数）', () => {
        expect(parseListRouteParams('?handleMissavSaved=1')).toEqual({ sort: 'order' });
        expect(parseListRouteParams('?handleMissavSaved=1&sort=code')).toEqual({ sort: 'code' });
    });
});

describe('parseJavdbSearchResults / parseRetryAfterMs / searchJavdbByCarNum', () => {
    it('精确匹配目标番号，不盲取搜索结果首条，多条精确命中时优先中字版本', () => {
        const html = searchHtml(
            [
                movieCardHtml({
                    href: '/v/WRONG1',
                    code: 'SSIS-0010',
                    title: '前缀相似但不是目标',
                    tagText: '含中字磁鏈'
                }),
                movieCardHtml({
                    href: '/v/PLAIN',
                    code: 'SSIS-001',
                    title: '普通版',
                    tagText: '含磁鏈',
                    tagClass: 'tag is-success'
                }),
                movieCardHtml({
                    href: '/v/CNSUB',
                    code: 'ssis-001',
                    title: '中字版',
                    playable: '中字可播放',
                    score: '4.43分, 由2304人評價',
                    meta: '2021-02-19',
                    tagText: '含中字磁鏈',
                    tagClass: 'tag is-warning evil-js-class'
                })
            ].join('')
        );

        const movie = parseJavdbSearchResults(html, 'SSIS-001');
        expect(movie).not.toBeNull();
        expect(movie?.id).toBe('CNSUB');
        expect(movie?.href).toBe('/v/CNSUB');
        expect(movie?.carNum).toBe('SSIS-001');
        expect(movie?.title).toBe('中字版');
        expect(movie?.stars).toEqual(['full', 'full', 'full', 'half', 'gray']);
        expect(movie?.scoreText).toBe('4.43分, 由2304人評價');
        expect(movie?.releaseDate).toBe('2021-02-19');
        expect(movie?.playableText).toBe('中字可播放');
        expect(movie?.tags).toEqual([{ text: '含中字磁鏈', className: 'tag is-warning' }]);
    });

    it('拒绝非 /v/<id> 链接与危险封面协议；空页返回 null', () => {
        const unsafe = searchHtml(
            movieCardHtml({ href: 'javascript:alert(1)', code: 'ABC-123', title: 'XSS' })
        );
        expect(parseJavdbSearchResults(unsafe, 'ABC-123')).toBeNull();

        const badCover = searchHtml(
            movieCardHtml({
                href: '/v/SAFE1',
                code: 'ABC-123',
                title: 'Normal',
                cover: 'javascript:alert(1)'
            })
        );
        expect(parseJavdbSearchResults(badCover, 'ABC-123')?.coverUrl).toBe('');

        expect(
            parseJavdbSearchResults('<div class="empty-message">暫無內容</div>', 'ABC-123')
        ).toBeNull();
    });

    it('parseRetryAfterMs 与 randomBetween 工作正确', () => {
        const now = Date.UTC(2026, 11, 30, 12, 0, 0);
        expect(parseRetryAfterMs('30', now)).toBe(30_000);
        expect(parseRetryAfterMs('0', now)).toBe(0);
        expect(parseRetryAfterMs(new Date(now + 45_000).toUTCString(), now)).toBe(45_000);
        expect(parseRetryAfterMs('invalid', now)).toBeUndefined();
        expect(parseRetryAfterMs(null, now)).toBeUndefined();

        vi.spyOn(Math, 'random').mockReturnValue(0);
        expect(randomBetween(8000, 15000)).toBe(8000);
        vi.spyOn(Math, 'random').mockReturnValue(0.999999);
        expect(randomBetween(8000, 15000)).toBe(15000);
    });

    it('searchJavdbByCarNum 单次请求区分 hit / miss / rate-limited / blocked / error', async () => {
        const fetchMock = vi.fn<typeof fetch>();
        vi.stubGlobal('fetch', fetchMock);

        fetchMock.mockResolvedValueOnce(
            makeResponse(searchHtml(movieCardHtml({ href: '/v/ZY5eq', code: 'SSIS-001', title: 'Hit' })))
        );
        expect((await searchJavdbByCarNum('ssis-001')).status).toBe('hit');

        fetchMock.mockResolvedValueOnce(makeResponse('<html><body><div class="empty-message">无</div></body></html>'));
        expect(await searchJavdbByCarNum('SSIS-999999')).toEqual({ status: 'miss' });

        fetchMock.mockResolvedValueOnce(makeResponse('', 429, { 'Retry-After': '25' }));
        expect(await searchJavdbByCarNum('SSIS-002')).toEqual({
            status: 'rate-limited',
            retryAfterMs: 25_000,
            reason: 'HTTP 429'
        });

        fetchMock.mockResolvedValueOnce(makeResponse('<!doctype html><html><body><div>系统维护中</div></body></html>'));
        expect((await searchJavdbByCarNum('SSIS-888')).status).toBe('blocked');

        fetchMock.mockResolvedValueOnce(makeResponse('', 403, { 'cf-mitigated': 'challenge' }));
        expect((await searchJavdbByCarNum('SSIS-003')).status).toBe('blocked');

        fetchMock.mockResolvedValueOnce(
            makeResponse('<html><title>Just a moment...</title><body></body></html>', 200)
        );
        expect((await searchJavdbByCarNum('SSIS-005')).status).toBe('blocked');

        fetchMock.mockRejectedValueOnce(new Error('Failed to fetch'));
        expect((await searchJavdbByCarNum('SSIS-004')).status).toBe('error');
        expect(fetchMock).toHaveBeenCalledTimes(7);
    });
});

describe('isCacheEntryFresh', () => {
    it('缓存永久有效（不按时间过期），仅缺失或结构异常记录返回 false', () => {
        const now = 1_700_000_000_000;
        const dummyMovie = {
            id: 'A1',
            href: '/v/A1',
            carNum: 'AAA-001',
            title: 'T',
            coverUrl: '',
            scoreText: '',
            stars: [],
            releaseDate: '',
            playableText: '',
            playableClass: '',
            tags: []
        };
        expect(
            cacheMod.isCacheEntryFresh({
                carNum: 'AAA-001',
                status: 'hit',
                movie: dummyMovie,
                fetchedAt: now - 365 * 86_400_000
            })
        ).toBe(true);
        expect(
            cacheMod.isCacheEntryFresh({
                carNum: 'AAA-001',
                status: 'miss',
                fetchedAt: now - 365 * 86_400_000
            })
        ).toBe(true);
        expect(cacheMod.isCacheEntryFresh(null)).toBe(false);
        expect(
            cacheMod.isCacheEntryFresh({
                carNum: 'AAA-001',
                status: 'hit',
                movie: { ...dummyMovie, href: '/bad/url' },
                fetchedAt: now
            })
        ).toBe(false);
        expect(
            cacheMod.isCacheEntryFresh({
                carNum: 'AAA-001',
                status: 'miss',
                fetchedAt: Number.NaN
            })
        ).toBe(false);
    });
});

describe('MissavSavedListPageController 无分页虚拟瀑布流、自动补查与跨标签限流', () => {
    it('ensureMissavSavedListShell 清理原检索表单并幂等建立容器', () => {
        document.body.innerHTML =
            '<section class="section"><div class="container"><h2 class="section-title">进阶搜索</h2><div class="box">form</div></div></section>';
        const shell1 = ensureMissavSavedListShell();
        const shell2 = ensureMissavSavedListShell();
        expect(shell1).not.toBeNull();
        expect(shell1?.list.id).toBe(MSL_LIST_ID);
        expect(shell2?.list).toBe(shell1?.list);
        expect(document.querySelectorAll('.section .container > .box')).toHaveLength(0);
    });

    it('无分页虚拟瀑布流：120 条仅渲染视口窗口，滚屏后回收上方 DOM 并更新 paddingTop/Bottom', async () => {
        document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
            cb(0);
            return 1;
        });

        const byCarNum: Record<string, string[]> = {};
        const order: string[] = [];
        const cached = new Map<string, cacheMod.MissavSavedJavdbCacheEntry>();
        for (let i = 1; i <= 120; i++) {
            const code = `VW-${String(i).padStart(3, '0')}`;
            byCarNum[code] = [code.toLowerCase()];
            order.push(code);
            cached.set(code, { carNum: code, status: 'miss', fetchedAt: Date.now() });
        }
        vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(cached);
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        const supervisor = new TaskSupervisor();
        const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', FAST_TIMING);
        await ctrl.start(makeIndex(byCarNum, order));

        const listEl = document.getElementById(MSL_LIST_ID)!;
        const initialCount = listEl.children.length;
        // 视口 900px / 360px = 3 行 + overscan 8 行 = 11 行 * 4 列 = 44 条（远小于 120 条）
        expect(initialCount).toBe(44);
        expect(listEl.style.paddingTop).toBe('');
        expect(Number.parseInt(listEl.style.paddingBottom, 10)).toBeGreaterThan(0);
        expect(document.querySelector('.pagination-link')).toBeNull();
        expect(document.body.textContent).toContain('懒加载瀑布流');
        document.querySelector<HTMLButtonElement>('[data-jhs-msl-action="toggle-info"]')?.click();
        expect(document.body.textContent).toContain('视口渲染 44/120');
        expect(fetchMock).not.toHaveBeenCalled();

        // 记录滚动前 header 内按钮引用：滚屏只允许原地更新计数文本，不得重建 header DOM；且不再存在刷新可见/清空缓存按钮
        expect(document.querySelector('[data-jhs-msl-action="refresh-visible"]')).toBeNull();
        expect(document.querySelector('[data-jhs-msl-action="clear-cache"]')).toBeNull();
        const headerBtnBefore = document.querySelector('[data-jhs-msl-action="retry-miss"]');

        // 滚动到中部：应回收顶部 VW-001，并按需挂载后续条目（3 可见行 + 上下各 8 预渲染行 = 19 行 × 4 列 = 76 条）
        Object.defineProperty(window, 'scrollY', { value: MSL_DEFAULT_ROW_HEIGHT_PX * 10, configurable: true });
        window.dispatchEvent(new Event('scroll'));
        expect(listEl.querySelector('[data-jhs-msl-car="VW-001"]')).toBeNull();
        expect(listEl.querySelector('[data-jhs-msl-car="VW-041"]')).not.toBeNull();
        expect(Number.parseInt(listEl.style.paddingTop, 10)).toBeGreaterThan(0);
        expect(listEl.children.length).toBe(76);
        expect(document.querySelector('[data-jhs-msl-action="retry-miss"]')).toBe(headerBtnBefore);
        supervisor.abort();
    });

    it('校准行高时的 scrollBy 仅补偿校准差值，不计入正常滚屏换行位移', async () => {
        document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
            cb(0);
            return 1;
        });
        const scrollByMock = vi.fn();
        vi.stubGlobal('scrollBy', scrollByMock);

        const origOffsetTop = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetTop');
        const origBcr = HTMLElement.prototype.getBoundingClientRect;
        let cardHeightReady = false;
        Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
            configurable: true,
            get(this: HTMLElement) {
                if (this.dataset?.jhsMslCar && cardHeightReady) {
                    const idx = Number.parseInt(this.dataset.jhsMslCar.replace('SB-', ''), 10) - 1;
                    return Math.floor(idx / 4) * 380;
                }
                return 0;
            }
        });
        HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement): DOMRect {
            const h = this.dataset?.jhsMslCar && cardHeightReady ? 364 : 0;
            return { top: 0, left: 0, right: 0, bottom: h, width: 240, height: h, x: 0, y: 0, toJSON: () => ({}) };
        };

        try {
            const byCarNum: Record<string, string[]> = {};
            const order: string[] = [];
            const cached = new Map<string, cacheMod.MissavSavedJavdbCacheEntry>();
            for (let i = 1; i <= 120; i++) {
                const code = `SB-${String(i).padStart(3, '0')}`;
                byCarNum[code] = [code.toLowerCase()];
                order.push(code);
                cached.set(code, { carNum: code, status: 'miss', fetchedAt: Date.now() });
            }
            vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(cached);
            const supervisor = new TaskSupervisor();
            const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', FAST_TIMING);
            await ctrl.start(makeIndex(byCarNum, order));

            // 模拟滚到 scrollY=360*12 (firstRow = 12-8 = 4, range.padTop = 4*360 = 1440)，此时首次可测得行高 380
            // 校准后 firstRow = floor(4320/380)-8 = 3, adjusted.padTop = 3*380 = 1140 → 仅补偿 1140-1440 = -300
            cardHeightReady = true;
            Object.defineProperty(window, 'scrollY', { value: 360 * 12, configurable: true });
            window.dispatchEvent(new Event('scroll'));

            expect(scrollByMock).toHaveBeenCalledTimes(1);
            expect(scrollByMock).toHaveBeenCalledWith(0, -300);
            supervisor.abort();
        } finally {
            if (origOffsetTop) Object.defineProperty(HTMLElement.prototype, 'offsetTop', origOffsetTop);
            HTMLElement.prototype.getBoundingClientRect = origBcr;
        }
    });

    it('首次挂载即按真实列数与行高校准，并同步重协调 DOM 与 paddingBottom（不等待首次滚屏）', async () => {
        document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        // 模拟 5 列 × 220px 行高布局（偏离默认 4 列 × 360px）
        const origOffsetTop = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetTop');
        const origBcr = HTMLElement.prototype.getBoundingClientRect;
        Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
            configurable: true,
            get(this: HTMLElement) {
                if (this.dataset?.jhsMslCar) {
                    const idx = Number.parseInt(this.dataset.jhsMslCar.replace('CAL-', ''), 10) - 1;
                    return Math.floor(idx / 5) * 220;
                }
                return 0;
            }
        });
        HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement): DOMRect {
            const h = this.dataset?.jhsMslCar ? 200 : 0;
            return { top: 0, left: 0, right: 0, bottom: h, width: 200, height: h, x: 0, y: 0, toJSON: () => ({}) };
        };

        try {
            const byCarNum: Record<string, string[]> = {};
            const order: string[] = [];
            const cached = new Map<string, cacheMod.MissavSavedJavdbCacheEntry>();
            for (let i = 1; i <= 100; i++) {
                const code = `CAL-${String(i).padStart(3, '0')}`;
                byCarNum[code] = [code.toLowerCase()];
                order.push(code);
                cached.set(code, { carNum: code, status: 'miss', fetchedAt: Date.now() });
            }
            vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(cached);
            const supervisor = new TaskSupervisor();
            const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', FAST_TIMING);
            await ctrl.start(makeIndex(byCarNum, order));

            const listEl = document.getElementById(MSL_LIST_ID)!;
            // 900px / 220px = ceil 5 行 + overscan 8 行 = 13 行 × 5 列 = 65 条；剩余 7 行 × 220px = 1540px
            expect(listEl.children).toHaveLength(65);
            expect(listEl.style.paddingBottom).toBe('1540px');
            document.querySelector<HTMLButtonElement>('[data-jhs-msl-action="toggle-info"]')?.click();
            expect(document.body.textContent).toContain('视口渲染 65/100');
            expect(document.body.textContent).toContain('第 1–65 条');
            supervisor.abort();
        } finally {
            if (origOffsetTop) Object.defineProperty(HTMLElement.prototype, 'offsetTop', origOffsetTop);
            HTMLElement.prototype.getBoundingClientRect = origBcr;
        }
    });

    it('打开页面自动启动慢速随机补查，429 单次长退避重试成功并 ×1.8 拉大间隔', async () => {
        document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(new Map());
        const putSpy = vi.spyOn(cacheMod, 'putMissavSavedCacheEntry').mockResolvedValue();

        let bAttempts = 0;
        vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
            const q = new URL(String(input), 'https://javdb.com').searchParams.get('q') ?? '';
            if (q === 'BBB-002') {
                bAttempts++;
                if (bAttempts === 1) return makeResponse('', 429);
            }
            return makeResponse(searchHtml(movieCardHtml({ href: `/v/${q.replace('-', '')}`, code: q, title: q })));
        });

        const supervisor = new TaskSupervisor();
        const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', {
            ...FAST_TIMING,
            baseGapMs: 20,
            baseGapMaxMs: 40,
            maxGapMs: 200,
            maxGapCeilingMs: 400
        });
        await ctrl.start(makeIndex({ 'AAA-001': ['aaa-001'], 'BBB-002': ['bbb-002'] }, ['AAA-001', 'BBB-002']));

        await vi.waitFor(() => {
            expect(document.querySelectorAll('.movie-list .item')).toHaveLength(2);
        });
        expect(bAttempts).toBe(2);
        expect(putSpy).toHaveBeenCalledTimes(2);
        expect(Number(localStorage.getItem(MSL_GAP_MS_KEY))).toBe(36);
        expect(Number(localStorage.getItem(MSL_NEXT_LAUNCH_AT_KEY))).toBeGreaterThan(0);
        expect(localStorage.getItem(MSL_COOLDOWN_UNTIL_KEY)).toBeNull();
        supervisor.abort();
    });

    it('跨标签页写入新冷却窗口时，唤醒后复查且不会误清零新冷却、不偷发请求', async () => {
        document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        const initialUntil = Date.now() + 40;
        localStorage.setItem(MSL_COOLDOWN_UNTIL_KEY, String(initialUntil));
        vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(new Map());
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        const supervisor = new TaskSupervisor();
        const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', {
            ...FAST_TIMING,
            countdownTickMs: 20
        });
        await ctrl.start(makeIndex({ 'TAB-001': ['tab-001'] }, ['TAB-001']));

        // 模拟另一标签页在第一次冷却结束前写入了新的 10 分钟冷却
        const otherTabUntil = Date.now() + 600_000;
        localStorage.setItem(MSL_COOLDOWN_UNTIL_KEY, String(otherTabUntil));

        await vi.waitFor(() => {
            expect(document.querySelector('[data-jhs-msl-action="toggle-status"]')).not.toBeNull();
        });
        document.querySelector<HTMLButtonElement>('[data-jhs-msl-action="toggle-status"]')?.click();
        expect(document.body.textContent).toContain('限流冷却中');
        // 等待原本 40ms 窗口过去，验证新冷却未被抹掉且 fetch 未被调用
        await new Promise<void>((resolve) => {
            setTimeout(resolve, 60);
        });
        expect(Number(localStorage.getItem(MSL_COOLDOWN_UNTIL_KEY))).toBe(otherTabUntil);
        expect(fetchMock).not.toHaveBeenCalled();
        supervisor.abort();
    });

    it('连续 2 次 429 立即停机并写入 10 分钟冷却保护，不再继续重试', async () => {
        document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(new Map());
        const putSpy = vi.spyOn(cacheMod, 'putMissavSavedCacheEntry').mockResolvedValue();

        const fetchMock = vi.fn(async () => makeResponse('', 429));
        vi.stubGlobal('fetch', fetchMock);

        const supervisor = new TaskSupervisor();
        const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', {
            ...FAST_TIMING,
            rateLimitBackoffMs: [10],
            maxConsecutiveRateLimits: 2,
            stopCooldownMs: 600_000
        });
        const before = Date.now();
        await ctrl.start(makeIndex({ 'RL-001': ['rl-001'], 'RL-002': ['rl-002'] }, ['RL-001', 'RL-002']));

        await vi.waitFor(() => {
            expect(document.body.textContent).toContain('连续触发限流');
        });
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(putSpy).not.toHaveBeenCalled();
        expect(Number(localStorage.getItem(MSL_COOLDOWN_UNTIL_KEY))).toBeGreaterThan(before + 500_000);
        supervisor.abort();
    });

    it('达到滚动每小时硬配额后自动停止，零请求发出', async () => {
        document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        const now = Date.now();
        localStorage.setItem(MSL_REQUEST_LOG_KEY, JSON.stringify([now - 5000, now - 3000]));
        vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(new Map());
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        const supervisor = new TaskSupervisor();
        const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', {
            ...FAST_TIMING,
            maxRequestsPerHour: 2
        });
        await ctrl.start(makeIndex({ 'H-001': ['h-001'] }, ['H-001']));

        await vi.waitFor(() => {
            expect(document.querySelector('[data-jhs-msl-action="toggle-status"]')).not.toBeNull();
        });
        document.querySelector<HTMLButtonElement>('[data-jhs-msl-action="toggle-status"]')?.click();
        expect(document.body.textContent).toContain('已达每小时安全配额');
        expect(fetchMock).not.toHaveBeenCalled();
        supervisor.abort();
    });

    it('超长 Retry-After 立即暂停并提示等待时长，不静默挂起', async () => {
        document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(new Map());
        vi.stubGlobal('fetch', vi.fn(async () => makeResponse('', 429, { 'Retry-After': '600' })));

        const supervisor = new TaskSupervisor();
        const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', FAST_TIMING);
        await ctrl.start(makeIndex({ 'LONG-001': ['long-001'] }, ['LONG-001']));

        await vi.waitFor(() => {
            expect(document.querySelector('[data-jhs-msl-action="toggle-status"]')).not.toBeNull();
        });
        document.querySelector<HTMLButtonElement>('[data-jhs-msl-action="toggle-status"]')?.click();
        expect(document.body.textContent).toContain('10m');
        expect(document.body.textContent).toContain('已自动暂停查询');
        supervisor.abort();
    });

    it('硬拦截（403 / 未识别 HTTP 200）零重试直接熔断且不落 miss 缓存，占位卡不含 .item', async () => {
        document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(new Map());
        const putSpy = vi.spyOn(cacheMod, 'putMissavSavedCacheEntry').mockResolvedValue();

        const calls: string[] = [];
        vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
            const q = new URL(String(input), 'https://javdb.com').searchParams.get('q') ?? '';
            calls.push(q);
            if (q === 'AAA-001') {
                return makeResponse(searchHtml(movieCardHtml({ href: '/v/HIT1', code: 'AAA-001', title: 'Alpha' })));
            }
            if (q === 'BBB-002') {
                return makeResponse('<!doctype html><html><body><p>维护中</p></body></html>', 200);
            }
            return makeResponse(searchHtml(movieCardHtml({ href: '/v/HIT3', code: q, title: 'Later' })));
        });

        const supervisor = new TaskSupervisor();
        const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', FAST_TIMING);
        await ctrl.start(
            makeIndex(
                { 'AAA-001': ['aaa-001'], 'BBB-002': ['bbb-002'], 'CCC-003': ['ccc-003'] },
                ['AAA-001', 'BBB-002', 'CCC-003']
            )
        );

        await vi.waitFor(() => {
            expect(document.querySelector('[data-jhs-msl-action="toggle-status"]')).not.toBeNull();
        });
        document.querySelector<HTMLButtonElement>('[data-jhs-msl-action="toggle-status"]')?.click();
        expect(document.body.textContent).toContain('已自动暂停查询');
        expect(calls).toEqual(['AAA-001', 'BBB-002']);
        expect(putSpy).toHaveBeenCalledTimes(1);
        expect(putSpy.mock.calls[0][0].carNum).toBe('AAA-001');

        const placeholder = document.querySelector<HTMLElement>('[data-jhs-msl-placeholder="1"][data-jhs-msl-car="BBB-002"]');
        expect(placeholder).not.toBeNull();
        expect(placeholder?.classList.contains('item')).toBe(false);
        expect(document.querySelectorAll('.movie-list .item')).toHaveLength(1);
        expect(placeholder?.querySelector('.cover')).toBeNull();
        expect(placeholder?.querySelector('.video-title strong')).toBeNull();
        expect(placeholder?.querySelector('a.box')).toBeNull();
        supervisor.abort();
    });

    it('队列运行中点击单卡「重试」插队但不突破并发 1，空闲重试遇 Retry-After: 0 按下限钳位', async () => {
        document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(new Map());
        vi.spyOn(cacheMod, 'putMissavSavedCacheEntry').mockResolvedValue();

        let releaseFirst!: () => void;
        const firstGate = new Promise<void>((resolve) => {
            releaseFirst = resolve;
        });
        let inFlight = 0;
        let peak = 0;
        const order: string[] = [];
        vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
            const q = new URL(String(input), 'https://javdb.com').searchParams.get('q') ?? '';
            order.push(q);
            inFlight++;
            peak = Math.max(peak, inFlight);
            try {
                if (q === 'Q-001') await firstGate;
                return makeResponse(searchHtml(movieCardHtml({ href: `/v/${q.replace('-', '')}`, code: q, title: q })));
            } finally {
                inFlight--;
            }
        });

        const supervisor = new TaskSupervisor();
        const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', FAST_TIMING);
        await ctrl.start(
            makeIndex({ 'Q-001': ['q-001'], 'Q-002': ['q-002'], 'Q-003': ['q-003'] }, ['Q-001', 'Q-002', 'Q-003'])
        );
        await vi.waitFor(() => {
            expect(order).toEqual(['Q-001']);
        });

        document.querySelector<HTMLButtonElement>('[data-jhs-msl-retry="Q-003"]')?.click();
        expect(order).toEqual(['Q-001']);
        releaseFirst();
        await vi.waitFor(() => {
            expect(document.querySelectorAll('.movie-list .item')).toHaveLength(3);
        });
        expect(peak).toBe(1);
        expect(order).toEqual(['Q-001', 'Q-003', 'Q-002']);

        let retryCount = 0;
        vi.stubGlobal('fetch', async () => {
            retryCount++;
            if (retryCount === 1) return makeResponse('', 429, { 'Retry-After': '0' });
            return makeResponse(searchHtml(movieCardHtml({ href: '/v/Z1', code: 'Z-001', title: 'Z' })));
        });
        const ctrl2 = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', {
            ...FAST_TIMING,
            minRetryAfterMs: 60
        });
        await ctrl2.start(makeIndex({ 'Z-001': ['z-001'] }, ['Z-001']));
        await vi.waitFor(() => {
            expect(Number(localStorage.getItem(MSL_COOLDOWN_UNTIL_KEY))).toBeGreaterThan(Date.now());
        });
        await vi.waitFor(() => {
            expect(retryCount).toBe(2);
        });
        supervisor.abort();
    });

    it('retry-miss 取消确认时不删缓存；确认后删除并在已 abort 时不再启动查询', async () => {
        document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(
            new Map([['A-001', { carNum: 'A-001', status: 'miss', fetchedAt: Date.now() }]])
        );
        let releaseDelete!: () => void;
        const deleteGate = new Promise<void>((resolve) => {
            releaseDelete = resolve;
        });
        const deleteSpy = vi.spyOn(cacheMod, 'deleteMissavSavedCacheEntries').mockReturnValue(deleteGate);
        const confirmMock = vi.fn(() => false);
        vi.stubGlobal('confirm', confirmMock);
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);

        const supervisor = new TaskSupervisor();
        const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', FAST_TIMING);
        await ctrl.start(makeIndex({ 'A-001': ['a-001'] }, ['A-001']));
        document.querySelector<HTMLButtonElement>('[data-jhs-msl-action="retry-miss"]')?.click();
        expect(confirmMock).toHaveBeenCalledTimes(1);
        expect(confirmMock.mock.calls[0]?.[0]).toContain('不会删除已命中的影片缓存');
        expect(confirmMock.mock.calls[0]?.[0]).toContain('不可撤销');
        expect(deleteSpy).not.toHaveBeenCalled();

        confirmMock.mockReturnValue(true);
        document.querySelector<HTMLButtonElement>('[data-jhs-msl-action="retry-miss"]')?.click();
        expect(deleteSpy).toHaveBeenCalledWith(['A-001']);
        supervisor.abort();
        releaseDelete();
        await Promise.resolve();
        await Promise.resolve();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('全局无 CSS 对象时，replaceSlotDom 仍能按 dataset.jhsMslCar 精准替换且不抛错', async () => {
        const origCss: unknown = Reflect.get(globalThis, 'CSS');
        Object.defineProperty(globalThis, 'CSS', { value: undefined, configurable: true });
        try {
            document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
            window.history.replaceState({}, '', '/about?handleMissavSaved=1');
            vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(new Map());
            vi.spyOn(cacheMod, 'putMissavSavedCacheEntry').mockResolvedValue();
            vi.stubGlobal(
                'fetch',
                vi.fn(async () =>
                    makeResponse(searchHtml(movieCardHtml({ href: '/v/NOCSS1', code: 'NOCSS-001', title: 'NoCSS' })))
                )
            );
            const supervisor = new TaskSupervisor();
            const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', FAST_TIMING);
            await ctrl.start(makeIndex({ 'NOCSS-001': ['nocss-001'] }, ['NOCSS-001']));
            await vi.waitFor(() => {
                expect(document.querySelector('.movie-list .item#NOCSS1')).not.toBeNull();
            });
            expect(document.querySelector('[data-jhs-msl-placeholder="1"]')).toBeNull();
            supervisor.abort();
        } finally {
            Object.defineProperty(globalThis, 'CSS', { value: origCss, configurable: true });
        }
    });

    it('JavdbMissavSavedPlugin 在非列表页（/users/lists）幂等挂载顶栏入口', async () => {
        document.body.innerHTML =
            '<div id="navbar-menu-hero"><div class="navbar-start"><a class="navbar-item" href="/rankings/top">TOP250</a></div></div>';
        window.history.replaceState({}, '', '/users/lists');
        initPageContext();
        const plugin = new JavdbMissavSavedPlugin();
        await plugin.handle();
        await plugin.handle();
        const links = document.querySelectorAll('.jhs-msl-nav-link');
        expect(links).toHaveLength(1);
        expect(links[0].getAttribute('href')).toBe('/about?handleMissavSaved=1');
        plugin.destroy();
    });
});

describe('实时采集缓存、备份命名空间与设置页缓存管理', () => {
    it('missavSavedJavdb 已纳入持久数据备份/懒加载清单及设置页缓存管理', async () => {
        expect(PERSISTENT_DATA_NAMESPACES).toContain(cacheMod.MSL_CACHE_NAMESPACE);
        expect(LAZY_PERSISTENT_NAMESPACES).toContain(cacheMod.MSL_CACHE_NAMESPACE);
        expect(getPersistentNamespaceForLegacyKey(cacheMod.MSL_CACHE_LEGACY_KEY)).toBe(
            cacheMod.MSL_CACHE_NAMESPACE
        );

        const settingPlugin = new SettingPlugin();
        expect(
            settingPlugin.cacheItems.some((item) => item.key === cacheMod.MSL_CACHE_LEGACY_KEY)
        ).toBe(true);

        await cacheMod.putMissavSavedCacheEntry({
            carNum: 'ABF-308',
            status: 'hit',
            movie: {
                id: 'X1',
                href: '/v/X1',
                carNum: 'ABF-308',
                title: 'Test',
                coverUrl: 'https://c0.jdbstatic.com/covers/x/X1.jpg',
                scoreText: '4.5分',
                stars: ['full'],
                releaseDate: '2026-01-01',
                playableText: '',
                playableClass: '',
                tags: [{ text: '含中字磁鏈', className: 'tag is-warning' }]
            },
            fetchedAt: Date.now()
        });
        const stats = getCacheStats(cacheMod.MSL_CACHE_LEGACY_KEY);
        expect(stats.count).toBe(1);
        expect(stats.size).toBeGreaterThan(0);
    });

    it('harvestMissavSavedCardsFromDom 仅采集收藏番号、剥离注入标签/按钮、升级 miss→hit 且重复扫描幂等', async () => {
        await cacheMod.putMissavSavedCacheEntry({
            carNum: 'ABF-308',
            status: 'miss',
            fetchedAt: Date.now()
        });

        document.body.innerHTML = `<div class="movie-list">
            <div class="item">
                <a href="/v/ABF308" class="box">
                    <div class="cover"><img src="https://c0.jdbstatic.com/covers/a/ABF308.jpg" /></div>
                    <div class="video-title"><strong>ABF-308</strong><button class="jhs-copy-btn">复制</button> 标题正文</div>
                    <div class="score"><span class="value"><span class="score-stars"><i class="icon-star"></i></span> 4.55分</span></div>
                    <div class="meta">2026-01-08</div>
                    <div class="tags has-addons">
                        <span class="tag is-danger is-light jhs-javdb-missav-inline-tag">MissAV</span>
                        <span class="tag is-warning">含中字磁鏈</span>
                        <span class="tag status-tag">已收藏</span>
                    </div>
                </a>
            </div>
            <div class="item">
                <a href="/v/OTHER1" class="box">
                    <div class="video-title"><strong>NOT-999</strong> 未收藏影片</div>
                </a>
            </div>
        </div>`;

        const index = makeIndex({ 'ABF-308': ['abf-308'] }, ['ABF-308']);
        const firstCount = await cacheMod.harvestMissavSavedCardsFromDom(index);
        expect(firstCount).toBe(1);

        const loaded = await cacheMod.loadAllMissavSavedCache();
        expect(loaded.size).toBe(1);
        const abf = loaded.get('ABF-308');
        expect(abf?.status).toBe('hit');
        if (abf?.status === 'hit') {
            expect(abf.movie.id).toBe('ABF308');
            expect(abf.movie.title).toBe('标题正文');
            expect(abf.movie.tags).toEqual([{ text: '含中字磁鏈', className: 'tag is-warning' }]);
        }

        const secondCount = await cacheMod.harvestMissavSavedCardsFromDom(index);
        expect(secondCount).toBe(0);
    });

    it('harvestMissavSavedDetailFromDom 每次打开详情页核对刷新详情字段，同时保留列表独有评分/标签字段', async () => {
        await cacheMod.putMissavSavedCacheEntry({
            carNum: 'ABF-375',
            status: 'hit',
            movie: {
                id: 'LIST1',
                href: '/v/LIST1',
                carNum: 'ABF-375',
                title: '旧标题',
                coverUrl: 'https://c0.jdbstatic.com/covers/a/LIST1.jpg',
                scoreText: '4.19分',
                stars: ['full', 'full'],
                releaseDate: '2026-08-06',
                playableText: '',
                playableClass: '',
                tags: [{ text: '含中字磁鏈', className: 'tag is-warning' }]
            },
            fetchedAt: Date.now()
        });

        document.body.innerHTML = `<div class="video-detail">
            <h2 class="title"><strong class="current-title">ABF-375 详情标题</strong></h2>
            <div class="movie-panel-info"><div class="panel-block first-block"><a data-clipboard-text="ABF-375"></a></div></div>
            <div class="column-video-cover"><img src="https://c0.jdbstatic.com/covers/d/D1.jpg" /></div>
        </div>`;

        const index = makeIndex({ 'ABF-375': ['abf-375'] }, ['ABF-375']);
        const updated = await cacheMod.harvestMissavSavedDetailFromDom(index, document, '/v/DETAIL1');
        expect(updated).toBe(true);
        const loaded = await cacheMod.loadAllMissavSavedCache();
        const entry = loaded.get('ABF-375');
        expect(entry?.status === 'hit' ? entry.movie.id : '').toBe('DETAIL1');
        expect(entry?.status === 'hit' ? entry.movie.href : '').toBe('/v/DETAIL1');
        expect(entry?.status === 'hit' ? entry.movie.title : '').toBe('详情标题');
        expect(entry?.status === 'hit' ? entry.movie.coverUrl : '').toBe(
            'https://c0.jdbstatic.com/covers/d/D1.jpg'
        );
        expect(entry?.status === 'hit' ? entry.movie.releaseDate : '').toBe('2026-08-06');
        expect(entry?.status === 'hit' ? entry.movie.scoreText : '').toBe('4.19分');
        expect(entry?.status === 'hit' ? entry.movie.tags : []).toHaveLength(1);

        // 字段一致时不再重复写入
        const secondUpdate = await cacheMod.harvestMissavSavedDetailFromDom(index, document, '/v/DETAIL1');
        expect(secondUpdate).toBe(false);
    });

    it('默认限流参数为 1–3s 随机间隔、20/分上限、每小时不设上限', () => {
        expect(rateMod.MSL_BASE_GAP_MS).toBe(1_000);
        expect(rateMod.MSL_BASE_GAP_MAX_MS).toBe(3_000);
        expect(rateMod.MSL_MAX_REQUESTS_PER_MINUTE).toBe(20);
        expect(rateMod.MSL_MAX_REQUESTS_PER_HOUR).toBe(0);

        const now = 1_700_000_000_000;
        const pastHourLog = Array.from({ length: 100 }, (_, i) => now - 120_000 - i * 1000);
        localStorage.setItem(rateMod.MSL_REQUEST_LOG_KEY, JSON.stringify(pastHourLog));
        expect(rateMod.computeQuotaState(rateMod.DEFAULT_MSL_TIMING, now)).toMatchObject({
            inLastMinute: 0,
            inLastHour: 100,
            minuteWaitMs: 0,
            hourExceeded: false
        });

        const pastMinuteLog = Array.from({ length: 20 }, (_, i) => now - 30_000 + i * 500);
        localStorage.setItem(rateMod.MSL_REQUEST_LOG_KEY, JSON.stringify(pastMinuteLog));
        const minState = rateMod.computeQuotaState(rateMod.DEFAULT_MSL_TIMING, now);
        expect(minState.inLastMinute).toBe(20);
        expect(minState.minuteWaitMs).toBe(30_000);
        expect(minState.hourExceeded).toBe(false);
    });

    it('固定分钟窗口从首条查询开始计时，满 20 次暂停至窗口到期后整轮重置，不再每 2 秒闪烁暂停', async () => {
        const t0 = 1_700_000_000_000;
        for (let i = 0; i < 20; i++) {
            rateMod.recordRequestTimestamp(t0 + i * 1_900);
        }
        // 第 20 次在 t0 + 36.1s 发出：仍在同一 60s 窗口内，需一次等满剩余时长
        const hitAt = t0 + 38_000;
        expect(rateMod.computeQuotaState(rateMod.DEFAULT_MSL_TIMING, hitAt)).toMatchObject({
            inLastMinute: 20,
            minuteWaitMs: 22_000,
            hourExceeded: false
        });
        expect(rateMod.computeQuotaState(rateMod.DEFAULT_MSL_TIMING, t0 + 59_999)).toMatchObject({
            inLastMinute: 20,
            minuteWaitMs: 1
        });
        // 到 t0 + 60s 整轮窗口清零，不会再卡在 19/20 → 20/20 的滚动循环
        expect(rateMod.computeQuotaState(rateMod.DEFAULT_MSL_TIMING, t0 + 60_000)).toMatchObject({
            inLastMinute: 0,
            minuteWaitMs: 0
        });
        // 新一轮首条与次条查询连续放行，均不触发暂停
        rateMod.recordRequestTimestamp(t0 + 60_000);
        expect(rateMod.computeQuotaState(rateMod.DEFAULT_MSL_TIMING, t0 + 61_000)).toMatchObject({
            inLastMinute: 1,
            minuteWaitMs: 0
        });
        rateMod.recordRequestTimestamp(t0 + 62_000);
        expect(rateMod.computeQuotaState(rateMod.DEFAULT_MSL_TIMING, t0 + 63_000)).toMatchObject({
            inLastMinute: 2,
            minuteWaitMs: 0
        });
        expect(JSON.parse(localStorage.getItem(rateMod.MSL_MINUTE_WINDOW_KEY) ?? '{}')).toEqual({
            start: t0 + 60_000,
            count: 2
        });

        // 控制器集成验证：22 条任务在 20 条后暂停一次，到期后连续补完 #21 和 #22
        vi.useFakeTimers();
        try {
            vi.setSystemTime(new Date(t0));
            memoryStorage.clear();
            document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
            window.history.replaceState({}, '', '/about?handleMissavSaved=1');
            vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(new Map());
            vi.spyOn(cacheMod, 'putMissavSavedCacheEntry').mockResolvedValue();

            const byCarNum: Record<string, string[]> = {};
            const order: string[] = [];
            for (let i = 1; i <= 22; i++) {
                const code = `FW-${String(i).padStart(3, '0')}`;
                byCarNum[code] = [code.toLowerCase()];
                order.push(code);
            }
            const queried: string[] = [];
            vi.stubGlobal(
                'fetch',
                vi.fn(async (input: RequestInfo | URL) => {
                    const q = new URL(String(input), 'https://javdb.com').searchParams.get('q') ?? '';
                    queried.push(q);
                    return makeResponse('<html><body><div class="empty-message">empty</div></body></html>');
                })
            );

            const supervisor = new TaskSupervisor();
            const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', {
                ...FAST_TIMING,
                maxRequestsPerMinute: 20,
                countdownTickMs: 1_000
            });
            await ctrl.start(makeIndex(byCarNum, order));
            await vi.advanceTimersByTimeAsync(1_000);

            expect(queried).toHaveLength(20);
            document.querySelector<HTMLButtonElement>('[data-jhs-msl-action="toggle-status"]')?.click();
            expect(document.body.textContent).toContain('已达每分钟安全上限（20 次/分）');
            document.querySelector<HTMLButtonElement>('[data-jhs-msl-action="toggle-info"]')?.click();
            expect(document.body.textContent).toContain('本分 20/20');

            // 未到 60s 之前保持暂停，不提前发第 21 条
            await vi.advanceTimersByTimeAsync(58_000);
            expect(queried).toHaveLength(20);

            // 满 60s 后窗口重置，第 21、22 条连续完成且不再显示限流保护状态胶囊
            await vi.advanceTimersByTimeAsync(2_000);
            expect(queried).toHaveLength(22);
            expect(document.querySelector('[data-jhs-msl-action="toggle-status"]')).toBeNull();
            expect(document.body.textContent).toContain('本分 2/20');
            expect(document.body.textContent).not.toContain('已达每分钟安全上限');

            ctrl.destroy();
            supervisor.abort();
        } finally {
            vi.useRealTimers();
        }
    });

    it('常规短间隔（<10s）静默等待，不反复挂载「限流保护」提示条导致闪烁与列表抖动', async () => {
        document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        vi.stubGlobal('indexedDB', {});
        vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(new Map());
        localStorage.setItem(rateMod.MSL_NEXT_LAUNCH_AT_KEY, String(Date.now() + 80));

        let resolveFetch: (() => void) | null = null;
        vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => {
            resolveFetch = () => resolve(new Response('<div class="empty-message">empty</div>', { status: 200 }));
        })));

        const supervisor = new TaskSupervisor();
        const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', {
            baseGapMs: 80,
            baseGapMaxMs: 80,
            countdownTickMs: 20
        });
        await ctrl.start(makeIndex({ 'FL-001': ['fl-001'] }, ['FL-001']));
        expect(document.body.textContent).not.toContain('限流保护');
        expect(document.body.textContent).not.toContain('平滑限流间隔中');

        await vi.waitFor(() => expect(resolveFetch).not.toBeNull());
        resolveFetch?.();
        ctrl.destroy();
        supervisor.abort();
    });
});

describe('全量离屏筛选元信息池（筛选栏全量计数与联动虚拟瀑布流）', () => {
    it('120 条仅挂载首屏 20 条 DOM 时，筛选栏仍读取全量 120 条标签/状态计数且筛选即时重排瀑布流', async () => {
        document.body.innerHTML =
            '<section class="section"><div class="container"></div></section>' +
            '<div class="jhs-filter-stack"><div class="jhs-site-tag-filter-bar">' +
            '<button class="jhs-site-tag-filter-chip active" data-value="含中字磁鏈"></button>' +
            '</div></div>';
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');

        vi.stubGlobal('storageManager', {
            getCarList: async () => [
                { carNum: 'FD-001', status: 'favorite' },
                { carNum: 'FD-099', status: 'favorite' }
            ]
        });

        const byCarNum: Record<string, string[]> = {};
        const order: string[] = [];
        const cached = new Map<string, cacheMod.MissavSavedJavdbCacheEntry>();
        for (let i = 1; i <= 120; i++) {
            const code = `FD-${String(i).padStart(3, '0')}`;
            byCarNum[code] = [code.toLowerCase()];
            order.push(code);
            cached.set(code, {
                carNum: code,
                status: 'hit',
                movie: {
                    id: `M${i}`,
                    href: `/v/M${i}`,
                    carNum: code,
                    title: code,
                    coverUrl: '',
                    scoreText: '',
                    stars: [],
                    releaseDate: '',
                    playableText: '',
                    playableClass: '',
                    tags: i % 2 === 0 ? [{ text: '含中字磁鏈', className: 'tag is-warning' }] : []
                },
                fetchedAt: Date.now()
            });
        }
        vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(cached);

        const supervisor = new TaskSupervisor();
        const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', FAST_TIMING);
        await ctrl.start(makeIndex(byCarNum, order));

        const listEl = document.getElementById(MSL_LIST_ID)!;
        // 真实 DOM 仅渲染首屏窗口 44 条（3 可见行 + 8 预渲染行 = 11 × 4）
        expect(listEl.children).toHaveLength(44);
        // 但 queryFilterItems 返回全量 120 条离屏节点（均未挂进 document）
        const pool = queryFilterItems();
        expect(pool).toHaveLength(120);
        expect(pool.every((el) => !el.isConnected)).toBe(true);
        // 筛选壳层顶部摘要 countMainListItems 也读取全量 120 条而非视口 44 条
        expect(countMainListItems()).toEqual({ visible: 120, total: 120 });
        // 标签与状态计数均为全量集合（而非仅首屏 20 条）
        expect(collectSiteTagCounts()['含中字磁鏈']).toBe(60);
        expect(collectSiteTagCounts()['MissAV']).toBe(120);
        expect(collectStatusTagCounts()['⭐ 已收藏']).toBe(2);

        // 执行原生标签筛选（仅保留「含中字磁鏈」60 条）→ 虚拟瀑布流与壳层摘要均更新为 60 条
        applySiteTagFilter();
        await Promise.resolve();
        await Promise.resolve();
        expect(countMainListItems()).toEqual({ visible: 60, total: 120 });
        expect(document.body.textContent).toContain('共 60 部');
        expect(listEl.querySelector('[data-jhs-msl-car="FD-001"]')).toBeNull();
        expect(listEl.querySelector('[data-jhs-msl-car="FD-002"]')).not.toBeNull();

        // 离屏标签芯片可从 Bulma class 回退还原来源配色（即使文档内暂无该标签卡片）
        const warnChip = createSiteTagChip('含中字磁鏈', '含中字磁鏈', { count: 60 });
        expect(warnChip.style.getPropertyValue('--jhs-chip-bg')).toBe('#ffe08a');
        expect(warnChip.style.getPropertyValue('--jhs-chip-border')).toBeTruthy();

        // 模拟跨站 updateIndex 新增条目时，先调用 _applyFilter 再调用 _refreshChips，避免新 stub 漏筛
        const events: string[] = [];
        const vltBar = document.createElement('div') as HTMLDivElement & {
            _applyFilter?: () => void;
            _refreshChips?: () => void;
        };
        vltBar.className = 'jhs-vlt-filter-bar';
        vltBar._applyFilter = () => events.push('apply');
        vltBar._refreshChips = () => events.push('refresh');
        document.querySelector('.jhs-filter-stack')?.appendChild(vltBar);
        ctrl.updateIndex(makeIndex({ ...byCarNum, 'FD-121': ['fd-121'] }, [...order, 'FD-121'], 2));
        expect(events).toEqual(['apply', 'refresh']);

        ctrl.destroy();
        supervisor.abort();
        // 销毁后提供器已摘除，queryFilterItems 与 countMainListItems 回退到真实 DOM 中已挂载的 44 张视口卡片
        const afterDestroy = queryFilterItems();
        expect(afterDestroy).toHaveLength(44);
        expect(afterDestroy.every((el) => el.isConnected)).toBe(true);
        expect(countMainListItems()).toEqual({ visible: 44, total: 44 });
    });

    it('清单芯片可从离屏筛选池 data-jhs-chip-* 补齐来源配色（即使未挂在视口 DOM 且原芯片已创建）', async () => {
        document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        vi.spyOn(VltDb, 'queryMoviesLists').mockResolvedValue({
            'CL-001': [{ name: '迫切想看7', url: '/lists/7', style: { name: 'success', bg: '#198754', text: '#fff' } }]
        });
        vi.stubGlobal('indexedDB', {});
        vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(new Map());

        const supervisor = new TaskSupervisor();
        const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', FAST_TIMING);
        await ctrl.start(makeIndex({ 'CL-001': ['cl-001'] }, ['CL-001']));

        const container = document.createElement('div');
        const uncoloredChip = document.createElement('span');
        uncoloredChip.className = 'jhs-vlt-filter-chip';
        uncoloredChip.dataset.value = '迫切想看7';
        uncoloredChip.textContent = '迫切想看7 1';
        container.appendChild(uncoloredChip);

        const fakeVltTags = { filterScope: undefined, getTagsCache: () => null } as unknown as VltTags;
        refreshVltChips(fakeVltTags, container);
        expect(uncoloredChip.style.getPropertyValue('--jhs-chip-bg')).toBe('#198754');
        expect(uncoloredChip.style.getPropertyValue('--jhs-chip-border')).toBe('#198754');

        ctrl.destroy();
        supervisor.abort();
    });

    it('hasPrimaryFilterDatasetProvider 生命周期准确，且筛选结果未变化时不销毁重建视口 DOM', async () => {
        document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        vi.stubGlobal('indexedDB', {});
        vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(
            new Map([['NO-001', { carNum: 'NO-001', status: 'miss', fetchedAt: Date.now() }]])
        );

        expect(hasPrimaryFilterDatasetProvider()).toBe(false);
        const supervisor = new TaskSupervisor();
        const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', FAST_TIMING);
        await ctrl.start(makeIndex({ 'NO-001': ['no-001'] }, ['NO-001']));
        expect(hasPrimaryFilterDatasetProvider()).toBe(true);

        const listEl = document.getElementById(MSL_LIST_ID)!;
        const cardBefore = listEl.querySelector('[data-jhs-msl-car="NO-001"]');
        const stub = queryFilterItems()[0] as HTMLElement;
        // 触发一次不改变可见列表的通知，既有 DOM 节点引用必须保持不变
        reconcileFilterVisibility(stub);
        await Promise.resolve();
        expect(listEl.querySelector('[data-jhs-msl-car="NO-001"]')).toBe(cardBefore);

        ctrl.destroy();
        supervisor.abort();
        expect(hasPrimaryFilterDatasetProvider()).toBe(false);
    });

    it('虚拟清单命中卡采用 decoding="async" 且不预置空占位节点（避免阻断 VltTags 渲染与分割线判断）', () => {
        const html = missavSavedMovieCardHtml({
            id: 'movie_1',
            carNum: 'FIX-001',
            title: 'Test Movie',
            href: '/v/abc',
            coverUrl: 'https://example.com/cover.jpg',
            releaseDate: '2026-01-01',
            scoreText: '4.5分',
            stars: ['full'],
            tags: []
        });
        expect(html).toContain('loading="eager"');
        expect(html).toContain('decoding="async"');
        expect(html).not.toContain('jhs-vlt-tags-display');
        expect(html).not.toContain('jhs-preload-status-bar');
    });

    it('快照不含收藏页 order 时隐藏无意义的排序切换，含 order 时显示收藏页顺序/按番号', () => {
        const baseProps = {
            totalCars: 10,
            renderedCount: 10,
            hitCount: 10,
            missCount: 0,
            pendingCount: 0,
            errorCount: 0,
            running: false,
            blockedReason: '',
            sort: 'order' as const,
            hasSnapshot: true
        };
        const withoutOrder = missavSavedListHeaderHtml({ ...baseProps, hasOrderMetadata: false });
        expect(withoutOrder).not.toContain('jhs-msl-sort-group');
        expect(withoutOrder).not.toContain('默认顺序');
        expect(withoutOrder).not.toContain('跨站镜像为旧版格式');

        const withOrder = missavSavedListHeaderHtml({ ...baseProps, hasOrderMetadata: true });
        expect(withOrder).toContain('jhs-msl-sort-group');
        expect(withOrder).toContain('收藏页顺序');
        expect(withOrder).toContain('按番号');
    });

    it('方案 A：暂停状态收敛为工具栏行内胶囊，点击展开详情气泡且无左下角浮窗，点击外部关闭', async () => {
        document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(new Map());
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => makeResponse('<!doctype html><html><body><p>维护中</p></body></html>', 200))
        );

        const supervisor = new TaskSupervisor();
        const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', FAST_TIMING);
        await ctrl.start(makeIndex({ 'FLT-001': ['flt-001'] }, ['FLT-001']));

        await vi.waitFor(() => {
            expect(document.querySelector('[data-jhs-msl-action="toggle-status"]')).not.toBeNull();
        });
        expect(document.querySelector('.jhs-msl-toast-dock')).toBeNull();
        expect(document.querySelector('.jhs-msl-popover')).toBeNull();

        // 展开异常气泡
        document.querySelector<HTMLButtonElement>('[data-jhs-msl-action="toggle-status"]')?.click();
        expect(document.querySelector('.jhs-msl-popover')?.textContent).toContain('已自动暂停查询');
        expect(document.querySelector('[data-jhs-msl-action="resume"]')?.textContent).toBe('继续补查');

        // 点击气泡外部自动收起
        document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        expect(document.querySelector('.jhs-msl-popover')).toBeNull();

        // 点击「继续补查」再次触发暂停时状态胶囊仍在
        document.querySelector<HTMLButtonElement>('[data-jhs-msl-action="resume"]')?.click();
        await vi.waitFor(() => {
            expect(document.querySelector('[data-jhs-msl-action="toggle-status"]')).not.toBeNull();
        });

        ctrl.destroy();
        supervisor.abort();
    });

    it('6 项排序栏在全量数据集上排序并同步虚拟窗口，再次点击恢复基础顺序，且不依赖 .toolbar', async () => {
        document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        vi.stubGlobal('indexedDB', {});

        const makeHit = (carNum: string, scoreText: string, releaseDate: string): cacheMod.MissavSavedJavdbCacheEntry => ({
            carNum,
            status: 'hit',
            movie: {
                id: carNum,
                href: `/v/${carNum}`,
                carNum,
                title: carNum,
                coverUrl: '',
                scoreText,
                stars: [],
                releaseDate,
                playableText: '',
                playableClass: '',
                tags: []
            },
            fetchedAt: Date.now()
        });
        const cached = new Map<string, cacheMod.MissavSavedJavdbCacheEntry>([
            ['MID-001', makeHit('MID-001', '3.50分', '2024-05-10')],
            ['TOP-001', makeHit('TOP-001', '4.80分', '2025-01-20')],
            ['OLD-001', makeHit('OLD-001', '2.10分', '2021-03-04')],
            ['MISS-001', { carNum: 'MISS-001', status: 'miss', fetchedAt: Date.now() }]
        ]);
        // 额外塞入 56 条占位条目，使总数 60 > 视口渲染窗口 44，验证是对全量而非仅当前视口排序
        const byCarNum: Record<string, string[]> = {
            'MID-001': ['mid-001'],
            'TOP-001': ['top-001'],
            'OLD-001': ['old-001'],
            'MISS-001': ['miss-001']
        };
        const order = ['MISS-001', 'MID-001', 'OLD-001', 'TOP-001'];
        for (let i = 1; i <= 56; i++) {
            const code = `MZZ-${String(i).padStart(3, '0')}`;
            byCarNum[code] = [code.toLowerCase()];
            order.push(code);
            cached.set(code, makeHit(code, '3.00分', '2023-01-01'));
        }
        vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(cached);

        const supervisor = new TaskSupervisor();
        const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', FAST_TIMING);
        await ctrl.start(makeIndex(byCarNum, order));

        const listEl = document.getElementById(MSL_LIST_ID)!;
        const buttons = document.querySelectorAll<HTMLButtonElement>('.jhs-msl-sort-toolbar [data-jhs-msl-action="page-sort"]');
        expect(buttons).toHaveLength(6);
        expect(Array.from(buttons).map((b) => b.textContent)).toEqual([
            '按照名称升序',
            '按照名称降序',
            '按照评分升序',
            '按照评分降序',
            '按照时间升序',
            '按照时间降序'
        ]);
        // 不提供 .toolbar，避免 PageSortPlugin 重复挂载仅排视口的旧按钮组
        expect(document.querySelector('.toolbar')).toBeNull();

        const clickSort = (key: string): void => {
            document.querySelector<HTMLButtonElement>(`[data-jhs-msl-sort="${key}"]`)?.click();
        };
        const topCars = (n: number): string[] =>
            Array.from(listEl.children)
                .slice(0, n)
                .map((el) => (el as HTMLElement).dataset.jhsMslCar ?? '');

        clickSort('name-asc');
        expect(topCars(3)).toEqual(['MID-001', 'MISS-001', 'MZZ-001']);
        expect(document.querySelector('[data-jhs-msl-sort="name-asc"]')?.classList.contains('selected-method')).toBe(true);

        clickSort('name-desc');
        expect(topCars(3)).toEqual(['TOP-001', 'OLD-001', 'MZZ-056']);

        clickSort('score-desc');
        expect(topCars(2)).toEqual(['TOP-001', 'MID-001']);

        // 评分升序：无评分未命中项（score=0）排最前
        clickSort('score-asc');
        expect(topCars(2)).toEqual(['MISS-001', 'OLD-001']);

        // 时间升序：最老命中项排最前；无日期 MISS-001 置全量末尾（不在前 44 条视口内）
        clickSort('time-asc');
        expect(topCars(2)).toEqual(['OLD-001', 'MZZ-001']);
        expect(listEl.querySelector('[data-jhs-msl-car="MISS-001"]')).toBeNull();

        // 时间降序：最新命中项排最前
        clickSort('time-desc');
        expect(topCars(2)).toEqual(['TOP-001', 'MID-001']);

        // 再次点击当前选中项恢复基础收藏页顺序
        clickSort('time-desc');
        expect(topCars(4)).toEqual(['MISS-001', 'MID-001', 'OLD-001', 'TOP-001']);
        expect(document.querySelector('.jhs-msl-sort-toolbar .selected-method')).toBeNull();

        ctrl.destroy();
        supervisor.abort();
    });
});
