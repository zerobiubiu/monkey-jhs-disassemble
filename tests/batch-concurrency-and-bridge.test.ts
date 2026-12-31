// @vitest-environment jsdom
/**
 * 跨标签并发槽位池、占位卡选择、批量顺手补查/暂停恢复与清单查询进度表回归测试。
 */
import $ from 'jquery';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@constants/site', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@constants/site')>();
    return {
        ...actual,
        isJavdbSite: true,
        isMissavSite: false,
        isSearchOrUserPage: false,
        ACTOR: ''
    };
});

import {
    resetBatchConcurrencyForTest,
    withBatchConcurrencySlot
} from '@platform/sync/batch-concurrency';
import {
    getMissavSavedBatchBridge,
    registerMissavSavedBatchBridge
} from '@platform/sync/missav-saved-batch-bridge';
import { TaskSupervisor } from '@platform/runtime/task-supervisor';
import { AutoPagePlugin } from '@plugins/auto-page-plugin';
import { JavdbMissavSavedPlugin } from '@plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin';
import { ListPagePlugin } from '@plugins/list-page-plugin';
import { resetSideBarRegistryForTest } from '@platform/site/side-bar-registry';
import {
    destroyBatchToolbar,
    initBatchToolbar,
    syncBatchCheckboxes
} from '@plugins/list-page/lp-batch';
import { OtherSitePlugin } from '@plugins/other-site-plugin';
import { PreloadQueuePanel } from '@components/other-site/preload-queue-panel';
import { jsxToString } from '@platform/ui/jsx-to-string';
import * as cacheMod from '@plugins/car-status-sync/javdb-saved/missav-saved-list-cache';
import {
    MissavSavedListPageController,
    type MissavSavedListTimingOptions
} from '@plugins/car-status-sync/javdb-saved/missav-saved-list-page';
import {
    MissavSavedProgressController
} from '@plugins/car-status-sync/javdb-saved/missav-saved-list-progress';
import { missavSavedPlaceholderCardHtml } from '@components/car-status-sync/missav-saved-list';
import type { MissavSavedIndex } from '@plugins/car-status-sync/missav-saved-protocol';

const FAST_TIMING: Partial<MissavSavedListTimingOptions> = {
    baseGapMs: 0,
    baseGapMaxMs: 0,
    maxGapMs: 100,
    maxGapCeilingMs: 200,
    maxRequestsPerMinute: 0,
    maxRequestsPerHour: 0,
    rateLimitBackoffMs: [10],
    rateLimitJitterMs: 0,
    minRetryAfterMs: 10,
    maxRetryAfterMs: 500,
    maxConsecutiveRateLimits: 2,
    stopCooldownMs: 600_000,
    errorBackoffMs: [10],
    countdownTickMs: 10
};

function makeIndex(byCarNum: Record<string, string[]>, order?: string[]): MissavSavedIndex {
    const map = new Map(Object.entries(byCarNum));
    let count = 0;
    for (const slugs of map.values()) count += slugs.length;
    return { byCarNum: map, order, revision: 1, count, carCount: map.size, ts: 1, ready: true };
}

beforeEach(() => {
    document.body.innerHTML = '';
    resetBatchConcurrencyForTest();
    registerMissavSavedBatchBridge(null);
    vi.stubGlobal('$', $);
    vi.stubGlobal('show', { info: vi.fn(), ok: vi.fn(), error: vi.fn(), success: vi.fn() });
    vi.stubGlobal('clog', { log: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() });
});

afterEach(() => {
    destroyBatchToolbar();
    registerMissavSavedBatchBridge(null);
    resetBatchConcurrencyForTest();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
});

describe('withBatchConcurrencySlot 全站跨标签并发槽位池', () => {
    it('无 navigator.locks 时兜底信号量严格把峰值并发限制在配置上限', async () => {
        Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true });
        let inFlight = 0;
        let peak = 0;
        const tasks = Array.from({ length: 6 }, () =>
            withBatchConcurrencySlot(2, async () => {
                inFlight++;
                peak = Math.max(peak, inFlight);
                await new Promise((r) => setTimeout(r, 15));
                inFlight--;
            })
        );
        await Promise.all(tasks);
        expect(peak).toBe(2);
    });

    it('存在 navigator.locks 时通过跨槽位互斥限制并发（模拟多标签共享锁管理器）', async () => {
        const held = new Set<string>();
        const waiters = new Map<string, Array<() => void>>();
        const mockLocks = {
            async request<T>(
                name: string,
                opts: { mode: 'exclusive'; ifAvailable?: boolean },
                cb: (lock: { name: string } | null) => Promise<T>
            ): Promise<T> {
                if (opts.ifAvailable && held.has(name)) {
                    return cb(null);
                }
                while (held.has(name)) {
                    await new Promise<void>((resolve) => {
                        const list = waiters.get(name) ?? [];
                        list.push(resolve);
                        waiters.set(name, list);
                    });
                }
                held.add(name);
                try {
                    return await cb({ name });
                } finally {
                    held.delete(name);
                    const next = waiters.get(name)?.shift();
                    if (next) next();
                }
            }
        };
        Object.defineProperty(navigator, 'locks', { value: mockLocks, configurable: true });

        let inFlight = 0;
        let peak = 0;
        await Promise.all(
            Array.from({ length: 5 }, () =>
                withBatchConcurrencySlot(2, async () => {
                    inFlight++;
                    peak = Math.max(peak, inFlight);
                    await new Promise((r) => setTimeout(r, 12));
                    inFlight--;
                })
            )
        );
        expect(peak).toBe(2);
    });
});

describe('占位卡结构、批量勾选与虚拟列表桥接', () => {
    it('占位卡含 67% 封面结构、批量勾选框与操作按钮，且不含 .item / .cover / a.box', () => {
        const html = missavSavedPlaceholderCardHtml({
            carNum: 'WAAA-681',
            state: 'pending',
            variantCount: 2,
            missavUrl: 'https://missav.ws/waaa-681',
            searchUrl: '/search?q=WAAA-681&f=all'
        });
        document.body.innerHTML = html;
        const card = document.querySelector<HTMLElement>('[data-jhs-msl-placeholder="1"]')!;
        expect(card.classList.contains('item')).toBe(false);
        expect(card.querySelector('.cover')).toBeNull();
        expect(card.querySelector('a.box')).toBeNull();
        expect(card.querySelector('.jhs-msl-placeholder-cover')).not.toBeNull();
        expect(card.querySelector('.jhs-msl-placeholder-variant')?.textContent).toBe('2 版');
        expect(card.querySelector('.jhs-lp-batch-item')?.getAttribute('data-car-num')).toBe('WAAA-681');
        expect(card.querySelector('[data-jhs-msl-retry="WAAA-681"]')).not.toBeNull();
    });

    it('lp-batch 支持勾选已加载卡片与未加载占位卡，并在执行批量收藏前暂停补查、顺手查询占位番号、完成后恢复', async () => {
        document.body.innerHTML = `
            <div class="movie-list" id="jhs-msl-list">
                <div class="item" data-jhs-msl-car="HIT-001">
                    <a href="/v/HIT1" class="box">
                        <div class="cover"><img src="https://example.com/1.jpg" /></div>
                        <div class="video-title"><strong>HIT-001</strong> 已命中影片</div>
                        <div class="meta">2026-01-01</div>
                    </a>
                </div>
                ${missavSavedPlaceholderCardHtml({
                    carNum: 'PH-002',
                    state: 'pending',
                    variantCount: 1,
                    missavUrl: 'https://missav.ws/ph-002',
                    searchUrl: '/search?q=PH-002&f=all'
                })}
            </div>`;

        const savedInputs: Array<{ carNum: string; url: string }> = [];
        vi.stubGlobal('storageManager', {
            getCarList: async () => [],
            saveCarList: async (inputs: Array<{ carNum: string; url: string }>) => {
                savedInputs.push(...inputs);
            },
            getSetting: async () => '0'
        });

        const pause = vi.fn();
        const resume = vi.fn();
        const resolveCarNum = vi.fn(async (carNum: string) => ({
            carNum,
            url: '/v/PH2',
            publishTime: '2026-02-02'
        }));
        registerMissavSavedBatchBridge({
            pauseBackgroundLookup: pause,
            resumeBackgroundLookup: resume,
            resolveCarNum
        });

        const plugin = new ListPagePlugin();
        vi.spyOn(plugin, 'doFilter').mockResolvedValue();
        initBatchToolbar(plugin);
        syncBatchCheckboxes(plugin);

        // 勾选已加载卡片 + 占位卡
        const hitBox = document.querySelector<HTMLElement>('.item .jhs-lp-batch-item')!;
        const phBox = document.querySelector<HTMLElement>('[data-jhs-msl-placeholder="1"] .jhs-lp-batch-item')!;
        hitBox.click();
        phBox.click();
        expect(hitBox.classList.contains('is-checked')).toBe(true);
        expect(phBox.classList.contains('is-checked')).toBe(true);

        // 点击批量「收藏」
        document.querySelector<HTMLButtonElement>('.jhs-lp-batch-bar [data-act="favorite"]')?.click();
        await vi.waitFor(() => {
            expect(resume).toHaveBeenCalledTimes(1);
        });
        expect(pause).toHaveBeenCalledTimes(1);
        expect(resolveCarNum).toHaveBeenCalledWith('PH-002');
        expect(savedInputs.map((i) => i.url).sort()).toEqual(['/v/HIT1', '/v/PH2']);
        plugin.destroy();
    });

    it('MissavSavedListPageController 批量桥接支持暂停后台补查、单条补查后恢复，并挂载左侧查询进度表', async () => {
        document.body.innerHTML = '<section class="section"><div class="container"></div></section>';
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        vi.spyOn(cacheMod, 'loadAllMissavSavedCache').mockResolvedValue(new Map());
        vi.spyOn(cacheMod, 'putMissavSavedCacheEntry').mockResolvedValue();
        vi.stubGlobal(
            'fetch',
            vi.fn(async (input: RequestInfo | URL) => {
                const q = new URL(String(input), 'https://javdb.com').searchParams.get('q') ?? '';
                return new Response(
                    `<html><body><div class="movie-list"><div class="item"><a href="/v/${q.replace('-', '')}" class="box"><div class="video-title"><strong>${q}</strong> 影片 ${q}</div><div class="meta">2026-03-01</div></a></div></div></body></html>`,
                    { status: 200 }
                );
            })
        );

        const supervisor = new TaskSupervisor();
        const ctrl = new MissavSavedListPageController(supervisor, () => 'https://missav.ws', FAST_TIMING);
        await ctrl.start(makeIndex({ 'BR-001': ['br-001'], 'BR-002': ['br-002'] }, ['BR-001', 'BR-002']));

        const bridge = getMissavSavedBatchBridge();
        expect(bridge).not.toBeNull();
        bridge?.pauseBackgroundLookup();
        const resolved = await bridge?.resolveCarNum('BR-002');
        expect(resolved).toMatchObject({ carNum: 'BR-002', url: '/v/BR002' });
        bridge?.resumeBackgroundLookup();

        // 左侧「查询进度」入口按钮打开进度表，并支持筛选与搜索
        const sideBtn = document.querySelector<HTMLButtonElement>('.jhs-msl-progress-btn');
        expect(sideBtn).not.toBeNull();
        sideBtn?.click();
        expect(document.querySelector('.jhs-msl-pg-panel')).not.toBeNull();
        expect(document.querySelectorAll('.jhs-msl-pg-table tbody tr')).toHaveLength(2);

        // 搜索过滤
        const search = document.querySelector<HTMLInputElement>('[data-jhs-msl-pg="search"]')!;
        search.value = 'BR-002';
        search.dispatchEvent(new Event('input', { bubbles: true }));
        expect(document.querySelectorAll('.jhs-msl-pg-table tbody tr')).toHaveLength(1);

        // Escape 关闭
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(document.querySelector('.jhs-msl-pg-panel')).toBeNull();

        ctrl.destroy();
        expect(getMissavSavedBatchBridge()).toBeNull();
        expect(document.querySelector('.jhs-msl-progress-btn')).toBeNull();
        supervisor.abort();
    });

    it('MissavSavedProgressController 支持状态 tab 过滤与重试回调', () => {
        const onRetry = vi.fn();
        const pg = new MissavSavedProgressController({
            getRows: () => ({
                running: false,
                counts: { total: 2, hit: 1, pending: 0, loading: 0, miss: 0, error: 1, blocked: 0 },
                rows: [
                    { index: 1, carNum: 'A-1', state: 'hit', title: 'Alpha', scoreText: '4.5', releaseDate: '2026-01-01', reason: '', javdbUrl: '/v/A1', missavUrl: '' },
                    { index: 2, carNum: 'B-2', state: 'error', title: '', scoreText: '', releaseDate: '', reason: '超时', javdbUrl: '/search?q=B-2', missavUrl: '' }
                ]
            }),
            onRetry
        });
        pg.mountButton();
        pg.open();
        document.querySelector<HTMLButtonElement>('[data-jhs-msl-pg="filter"][data-filter="error"]')?.click();
        const rows = document.querySelectorAll('.jhs-msl-pg-table tbody tr');
        expect(rows).toHaveLength(1);
        expect(rows[0].textContent).toContain('B-2');
        document.querySelector<HTMLButtonElement>('[data-jhs-msl-pg="retry"][data-car="B-2"]')?.click();
        expect(onRetry).toHaveBeenCalledWith('B-2');
        pg.dispose();
    });

    it('虚拟清单页跳过 OtherSitePlugin 预加载且不申报「请求列表」按钮，而 PreloadQueuePanel 新 UI 结构完整', async () => {
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        document.body.innerHTML = '<div class="movie-list" id="jhs-msl-list"></div>';
        const getSetting = vi.fn(async () => '1');
        vi.stubGlobal('storageManager', { getSetting });

        const osp = new OtherSitePlugin();
        await osp.handle();
        expect(osp.preloadFilterReady).toBe(false);
        expect(getSetting).not.toHaveBeenCalled();
        expect(osp.preloadQueueSideBtn).toBeNull();
        expect(document.querySelector('[data-act="request-list"]')).toBeNull();

        const listPlugin = new ListPagePlugin();
        listPlugin.mountBatchSideBar();
        listPlugin.mountBatchSideBar();
        const side = document.querySelector<HTMLElement>('.jhs-lp-batch-side')!;
        expect(side.querySelector('[data-act="request-list"]')).toBeNull();
        expect(side.querySelectorAll('[data-act="select-all"]')).toHaveLength(1);
        expect(side.querySelector('[data-act="invert"]')).not.toBeNull();
        expect(side.querySelector('[data-act="clear"]')).not.toBeNull();
        listPlugin.destroy();
        resetSideBarRegistryForTest();

        const panelHtml = jsxToString(
            PreloadQueuePanel({
                rows: [],
                counts: { queued: 0, requesting: 0, failed: 0, cancelled: 0 },
                concurrency: 2
            })
        );
        expect(panelHtml).toContain('jhs-pqp-head-top');
        expect(panelHtml).toContain('jhs-pqp-stats');
        expect(panelHtml).toContain('当前页暂无预加载请求');
        expect(panelHtml).toContain('aria-label="关闭请求列表"');
        window.history.replaceState({}, '', '/');
    });

    it('ListPagePlugin、AutoPagePlugin 与 JavdbMissavSavedPlugin 在首个 await 前同步挂载左侧操作栏', async () => {
        window.history.replaceState({}, '', '/');
        (window as unknown as { isListPage?: boolean }).isListPage = true;
        vi.stubGlobal(
            'IntersectionObserver',
            class {
                observe() {}
                disconnect() {}
            }
        );
        document.body.innerHTML =
            '<div class="movie-list"><div class="item"></div></div><nav class="pagination"><a class="pagination-next" href="/?page=2">下一页</a></nav>';

        let releaseFilter!: () => void;
        const filterGate = new Promise<void>((resolve) => {
            releaseFilter = resolve;
        });
        let releaseSetting!: (v: string) => void;
        const settingGate = new Promise<string>((resolve) => {
            releaseSetting = resolve;
        });
        vi.stubGlobal('storageManager', {
            getSetting: vi.fn(() => settingGate),
            clearCarListCache: vi.fn()
        });

        const listPlugin = new ListPagePlugin();
        vi.spyOn(listPlugin, 'replaceHdImg').mockImplementation(() => {});
        vi.spyOn(listPlugin, 'addJumpPageControl').mockImplementation(() => {});
        vi.spyOn(listPlugin, 'doFilter').mockImplementation(() => filterGate);
        vi.spyOn(listPlugin, 'bindClick').mockResolvedValue();
        vi.spyOn(listPlugin, 'getBean').mockReturnValue({
            setupWantWatchedSyncListener: vi.fn()
        } as never);

        const autoPlugin = new AutoPagePlugin();

        // 同步启动两个 handle()：在任何微任务或异步 Promise resolve 之前检查 DOM
        const listPromise = listPlugin.handle();
        const autoPromise = autoPlugin.handle();

        const side = document.querySelector<HTMLElement>('.jhs-lp-batch-side');
        expect(side).not.toBeNull();
        expect(
            Array.from(side?.querySelectorAll('button') ?? []).map((b) =>
                b.dataset.act ?? (b.classList.contains('jhs-load-all-btn') ? 'load-all' : b.textContent)
            )
        ).toEqual(['load-all', 'select-all', 'invert', 'clear']);

        releaseFilter();
        releaseSetting('auto');
        await Promise.all([listPromise, autoPromise]);
        autoPlugin.destroy();
        listPlugin.destroy();
        resetSideBarRegistryForTest();

        // 虚拟清单页同样在异步读取前同步挂载「查询进度」
        window.history.replaceState({}, '', '/about?handleMissavSaved=1');
        let releaseUrl!: (v: string) => void;
        vi.stubGlobal('storageManager', {
            getSetting: vi.fn(
                () =>
                    new Promise<string>((resolve) => {
                        releaseUrl = resolve;
                    })
            )
        });
        const savedPlugin = new JavdbMissavSavedPlugin();
        const savedPromise = savedPlugin.handle();
        expect(document.querySelector('.jhs-lp-batch-side .jhs-msl-progress-btn')).not.toBeNull();
        savedPlugin.destroy();
        releaseUrl?.('https://missav.ws');
        await savedPromise;
        resetSideBarRegistryForTest();
        window.history.replaceState({}, '', '/');
    });
});
