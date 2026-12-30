// @vitest-environment jsdom
/**
 * MissAV JavDB 归属清单同步展示 + MissAV 原生收藏识别同步回归测试。
 *
 * 覆盖：
 * 1. missav-paths：slug 提取（保留变体后缀）、收藏页路径识别、按语言前缀构造收藏页 URL；
 * 2. vlt-sync-protocol：紧凑快照构造、URL 补全与安全过滤、损坏快照拒绝校验；
 * 3. missav-saved-sync：基于实测 DOM 的详情页收藏按钮查找与状态读取、收藏页提取与防误清库校验；
 * 4. missav-card-meta：底部独立区渲染（不侵入封面）、双态徽标/清单胶囊/空态占位、签名差量更新；
 * 5. MissavVideoPreviewPlugin：点击底部独立区与清单链接放行，不误触发视频预览 iframe 弹窗。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    buildMissavSavedUrl,
    extractMissavSlug,
    isMissavSavedPage
} from '@platform/site/missav-paths';
import {
    buildVltSnapshot,
    normalizeJavdbListUrl,
    validateVltSnapshot
} from '@plugins/car-status-sync/vlt-sync-protocol';
import {
    extractSavedItemsFromDoc,
    extractSavedMaxPage,
    findDetailSaveButton,
    findSavedNextPageUrl,
    isValidSavedPageDoc,
    observeDetailSaveButton,
    readDetailSaveButtonState,
    reconcileCurrentSavedPage,
    syncAllMissavSavedPages,
    type MissavSavedSyncProgress
} from '@plugins/car-status-sync/missav-saved-sync';
import * as savedDb from '@plugins/car-status-sync/missav-saved-db';
import * as savedProtocol from '@plugins/car-status-sync/missav-saved-protocol';
import { TaskSupervisor } from '@platform/runtime/task-supervisor';
import { renderCardMeta } from '@plugins/car-status-sync/missav-card-meta';
import {
    MISSAV_SAVED_REQUEST_SYNC_EVENT,
    MISSAV_SAVED_SYNC_STATE_EVENT,
    registerMissavSyncMenus
} from '@plugins/car-status-sync/missav-sync-menus';
import type { MissavStatusTagPlugin } from '@plugins/car-status-sync/missav-status-tag-plugin';
import { MissavVideoPreviewPlugin } from '@plugins/missav-video-preview/missav-video-preview-plugin';

const parseHtml = (html: string): Document => new DOMParser().parseFromString(html, 'text/html');

afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('missav-paths（slug 与收藏页路径）', () => {
    it('extractMissavSlug 保留变体后缀并规范为小写', () => {
        expect(extractMissavSlug('royd-380-uncensored-leak')).toBe('royd-380-uncensored-leak');
        expect(extractMissavSlug('https://missav.ws/cn/ROYD-380-uncensored-leak?ref=1')).toBe(
            'royd-380-uncensored-leak'
        );
        expect(extractMissavSlug('/dm539/cn/fns-260/')).toBe('fns-260');
        expect(extractMissavSlug('')).toBe('');
    });

    it('extractMissavSlug 拒收 javascript:;/锚点/静态路径段', () => {
        expect(extractMissavSlug('javascript:;')).toBe('');
        expect(extractMissavSlug('javascript:void(0)')).toBe('');
        expect(extractMissavSlug('data:text/html,hi')).toBe('');
        expect(extractMissavSlug('#')).toBe('');
        expect(extractMissavSlug('/cn/saved')).toBe('');
        expect(extractMissavSlug('/cn/new')).toBe('');
        expect(extractMissavSlug('/cn/search/fns-260')).toBe('');
        expect(extractMissavSlug('https://missav.ws/cn/saved?page=2')).toBe('');
    });

    it('isMissavSavedPage 精准识别多语言与带随机前缀的收藏页路径', () => {
        expect(isMissavSavedPage('/cn/saved')).toBe(true);
        expect(isMissavSavedPage('/en/saved/')).toBe(true);
        expect(isMissavSavedPage('/dm539/cn/saved?page=2')).toBe(true);
        expect(isMissavSavedPage('/saved')).toBe(true);
        expect(isMissavSavedPage('/cn/new')).toBe(false);
        expect(isMissavSavedPage('/cn/fns-260')).toBe(false);
    });

    it('buildMissavSavedUrl 沿用当前语言前缀，缺省回退 cn', () => {
        expect(buildMissavSavedUrl('https://missav.ws', '/dm539/ja/new')).toBe(
            'https://missav.ws/ja/saved'
        );
        expect(buildMissavSavedUrl('https://missav.ai/', '/cn/fns-260')).toBe(
            'https://missav.ai/cn/saved'
        );
        expect(buildMissavSavedUrl('https://missav.ws', '/')).toBe('https://missav.ws/cn/saved');
    });
});

describe('vlt-sync-protocol（JavDB 归属清单跨站协议）', () => {
    it('normalizeJavdbListUrl 补全相对路径并拦截危险协议', () => {
        expect(normalizeJavdbListUrl('/lists/abc')).toBe('https://javdb.com/lists/abc');
        expect(normalizeJavdbListUrl('https://javdb.com/lists/xyz')).toBe('https://javdb.com/lists/xyz');
        expect(normalizeJavdbListUrl('javascript:alert(1)')).toBeNull();
        expect(normalizeJavdbListUrl('data:text/html,hi')).toBeNull();
    });

    it('buildVltSnapshot 归一化番号、合并变体并过滤悬空关联，validateVltSnapshot 通过', () => {
        const snapshot = buildVltSnapshot(
            {
                l1: {
                    listId: 'l1',
                    name: '值得复盘',
                    url: '/lists/l1',
                    count: 2,
                    style: { name: 'primary', bg: '#0d6efd', text: '#fff' }
                },
                l2: {
                    listId: 'l2',
                    name: '高分精选',
                    url: 'javascript:evil()',
                    count: 1,
                    style: { name: 'warning', bg: '#ffc107', text: '#212529' }
                }
            },
            {
                'royd-380::l1': true,
                'ROYD-380::l2': true,
                'fns-260::l1': true,
                'fns-260::deleted-list': true,
                'abp-100::l1': false
            }
        );

        expect(snapshot.lists).toHaveLength(2);
        expect(snapshot.lists[0].url).toBe('https://javdb.com/lists/l1');
        expect(snapshot.lists[1].url).toBeNull();
        expect(snapshot.byCarNum['ROYD-380']).toEqual([0, 1]);
        expect(snapshot.byCarNum['FNS-260']).toEqual([0]);
        expect(snapshot.byCarNum['ABP-100']).toBeUndefined();

        const valid = validateVltSnapshot(snapshot, 2, 2);
        expect(valid.ok).toBe(true);
    });

    it('validateVltSnapshot 拒绝越界下标、数量不符与损坏结构', () => {
        const badIndex = validateVltSnapshot(
            {
                lists: [{ id: 'l1', name: '清单1', url: null, style: null }],
                byCarNum: { 'FNS-260': [5] }
            },
            1,
            1
        );
        expect(badIndex.ok).toBe(false);

        const countMismatch = validateVltSnapshot(
            {
                lists: [{ id: 'l1', name: '清单1', url: null, style: null }],
                byCarNum: { 'FNS-260': [0] }
            },
            1,
            2
        );
        expect(countMismatch.ok).toBe(false);
    });
});

describe('missav-saved-sync（基于实测 DOM 的收藏识别与分页解析）', () => {
    it('按实测详情页按钮准确识别已收藏（text-primary）与未收藏（text-nord4）', () => {
        const savedDoc = parseHtml(`
            <div>
                <button @click.prevent="toggleSave" type="button" class="inline-flex text-primary">
                    <svg x-show="saved"></svg>
                    <svg x-show="! saved" style="display: none;"></svg>
                    收藏
                </button>
            </div>
        `);
        const savedBtn = findDetailSaveButton(savedDoc);
        expect(savedBtn).not.toBeNull();
        expect(readDetailSaveButtonState(savedBtn!)).toBe(true);

        const unsavedDoc = parseHtml(`
            <div>
                <button @click.prevent="toggleSave" type="button" class="inline-flex text-nord4">
                    <svg x-show="saved" style="display: none;"></svg>
                    <svg x-show="! saved"></svg>
                    收藏
                </button>
            </div>
        `);
        const unsavedBtn = findDetailSaveButton(unsavedDoc);
        expect(unsavedBtn).not.toBeNull();
        expect(readDetailSaveButtonState(unsavedBtn!)).toBe(false);

        const unhydratedDoc = parseHtml(`
            <button @click.prevent="toggleSave" type="button" class="inline-flex"></button>
        `);
        expect(readDetailSaveButtonState(findDetailSaveButton(unhydratedDoc)!)).toBeNull();
    });

    it('解析实测 /cn/saved 页面卡片、下一页链接与防误清库校验', () => {
        const doc = parseHtml(`
            <h1>我的影片收藏</h1>
            <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5">
                <div>
                    <div class="thumbnail group">
                        <div class="relative aspect-w-16 aspect-h-9">
                            <a href="https://missav.ws/cn/royd-380-uncensored-leak" alt="royd-380-uncensored-leak"></a>
                        </div>
                    </div>
                </div>
                <div>
                    <div class="thumbnail group">
                        <div class="relative aspect-w-16 aspect-h-9">
                            <a href="https://missav.ws/cn/fns-260" alt="fns-260"></a>
                        </div>
                    </div>
                </div>
            </div>
            <nav>
                <a href="https://missav.ws/cn/saved?page=2" rel="next">下一页</a>
            </nav>
        `);

        expect(isValidSavedPageDoc(doc, 'https://missav.ws/cn/saved')).toBe(true);
        expect(isValidSavedPageDoc(doc, 'https://missav.ws/cn/login')).toBe(false);

        const items = extractSavedItemsFromDoc(doc);
        expect(items).toEqual([
            { slug: 'royd-380-uncensored-leak', carNum: 'ROYD-380' },
            { slug: 'fns-260', carNum: 'FNS-260' }
        ]);
        expect(findSavedNextPageUrl(doc, 'https://missav.ws/cn/saved')).toBe(
            'https://missav.ws/cn/saved?page=2'
        );

        // 风控拦截页无卡片且非收藏标题 → 拒绝，防止误清本地收藏
        const cfDoc = parseHtml('<h1>Just a moment...</h1>');
        expect(isValidSavedPageDoc(cfDoc, 'https://missav.ws/cn/saved')).toBe(false);

        // 真正空收藏页含明确「我的影片收藏」标题 → 合法
        const emptySavedDoc = parseHtml('<h1>我的影片收藏</h1><div></div>');
        expect(isValidSavedPageDoc(emptySavedDoc, 'https://missav.ws/cn/saved')).toBe(true);
    });

    it('observeDetailSaveButton 在详情页/iframe 中初始补录已收藏、点击取消收藏删库、未点击不误删', async () => {
        vi.useFakeTimers();
        const upsertSpy = vi.spyOn(savedDb, 'upsertMissavSaved').mockResolvedValue(1);
        const deleteSpy = vi.spyOn(savedDb, 'deleteMissavSaved').mockResolvedValue(1);
        const onLocalChange = vi.fn();

        window.history.replaceState({}, '', '/cn/royd-380-uncensored-leak');
        document.body.innerHTML = `
            <button id="save-btn" @click.prevent="toggleSave" type="button" class="inline-flex text-primary">
                <svg x-show="saved"></svg>
                <svg x-show="! saved" style="display: none;"></svg>
                收藏
            </button>
        `;

        const supervisor = new TaskSupervisor();
        try {
            observeDetailSaveButton(supervisor, onLocalChange);
            await Promise.resolve();
            expect(upsertSpy).toHaveBeenCalledWith([
                { slug: 'royd-380-uncensored-leak', carNum: 'ROYD-380' }
            ]);
            expect(onLocalChange).toHaveBeenCalledWith('royd-380-uncensored-leak', true);

            // 模拟用户在 iframe 详情页点击「取消收藏」后 Alpine 切换 class
            const btn = document.getElementById('save-btn')!;
            btn.click();
            btn.classList.remove('text-primary');
            btn.classList.add('text-nord4');
            await vi.advanceTimersByTimeAsync(50);

            expect(deleteSpy).toHaveBeenCalledWith(['royd-380-uncensored-leak']);
            expect(onLocalChange).toHaveBeenCalledWith('royd-380-uncensored-leak', false);
        } finally {
            supervisor.abort();
            vi.useRealTimers();
        }
    });
});

describe('missav-card-meta（卡片底部独立信息区渲染与预览点击隔离）', () => {
    it('渲染在 .thumbnail.group 底部而非视频封面内，支持双信息展示、空态占位与差量刷新', () => {
        document.body.innerHTML = `
            <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5">
                <div id="cell-1">
                    <div class="thumbnail group">
                        <div class="relative aspect-w-16 aspect-h-9">
                            <a href="https://missav.ws/cn/royd-380-uncensored-leak" alt="royd-380-uncensored-leak"></a>
                        </div>
                        <div class="my-2 text-sm">标题1</div>
                    </div>
                </div>
                <div id="cell-2">
                    <div class="thumbnail group">
                        <div class="relative aspect-w-16 aspect-h-9">
                            <a href="https://missav.ws/cn/fns-260" alt="fns-260"></a>
                        </div>
                        <div class="my-2 text-sm">标题2</div>
                    </div>
                </div>
                <div id="cell-3">
                    <div class="thumbnail group">
                        <div class="relative aspect-w-16 aspect-h-9">
                            <a href="https://missav.ws/cn/abp-100" alt="abp-100"></a>
                        </div>
                        <div class="my-2 text-sm">标题3</div>
                    </div>
                </div>
            </div>
        `;

        const vltMap = new Map([
            [
                'ROYD-380',
                [
                    {
                        id: 'l1',
                        name: '值得复盘',
                        url: 'https://javdb.com/lists/l1',
                        style: { name: 'warning', bg: '#ffc107', text: '#212529' }
                    }
                ]
            ]
        ]);
        const savedSet = new Set(['royd-380-uncensored-leak', 'fns-260']);

        const first = renderCardMeta(document.body, vltMap, savedSet);
        expect(first).toEqual({ updated: 3, savedMatched: 2, vltMatched: 1 });

        // 1) 视频封面 div.relative 内绝无注入底部信息区
        expect(document.querySelectorAll('.relative .jhs-missav-card-meta')).toHaveLength(0);

        // 2) cell-1 同时有 MissAV 收藏徽标与 JavDB 清单链接（浅底带 light-bg 类）
        const meta1 = document.querySelector<HTMLElement>('#cell-1 .thumbnail.group > .jhs-missav-card-meta')!;
        expect(meta1.dataset.missavSaved).toBe('yes');
        expect(meta1.querySelector('.jhs-missav-saved-badge')?.textContent).toBe('MissAV');
        const tagLink = meta1.querySelector<HTMLAnchorElement>('.jhs-missav-vlt-tag')!;
        expect(tagLink.tagName).toBe('A');
        expect(tagLink.href).toBe('https://javdb.com/lists/l1');
        expect(tagLink.classList.contains('jhs-vlt-light-bg')).toBe(true);

        // 3) cell-2 仅有 MissAV 收藏、无 JavDB 清单 → 不画多余的空占位 —
        const meta2 = document.querySelector<HTMLElement>('#cell-2 .jhs-missav-card-meta')!;
        expect(meta2.querySelector('.jhs-missav-saved-badge')).not.toBeNull();
        expect(meta2.querySelector('.jhs-missav-vlt-empty')).toBeNull();

        // 4) cell-3 既无收藏又无清单 → 保留 — 占位维持同行对齐
        const meta3 = document.querySelector<HTMLElement>('#cell-3 .jhs-missav-card-meta')!;
        expect(meta3.dataset.missavSaved).toBe('no');
        expect(meta3.querySelector('.jhs-missav-vlt-empty')?.textContent).toBe('\u2014');

        // 5) 数据未变时二次渲染完全跳过（updated = 0）
        const second = renderCardMeta(document.body, vltMap, savedSet);
        expect(second.updated).toBe(0);

        // 6) 取消 fns-260 收藏后，精准更新 cell-2 移除徽标并恢复占位
        savedSet.delete('fns-260');
        const third = renderCardMeta(document.body, vltMap, savedSet);
        expect(third.updated).toBe(1);
        expect(meta2.dataset.missavSaved).toBe('no');
        expect(meta2.querySelector('.jhs-missav-saved-badge')).toBeNull();
        expect(meta2.querySelector('.jhs-missav-vlt-empty')).not.toBeNull();
    });

    it('水合前 javascript:; 不插底部信息区，真实 slug 到达后按签名刷新', () => {
        document.body.innerHTML = `
            <div class="grid grid-cols-2">
                <div class="thumbnail group">
                    <div class="relative aspect-w-16 aspect-h-9">
                        <a id="hydrate-link" href="javascript:;"></a>
                    </div>
                </div>
            </div>`;

        // 水合前：无有效视频路径 → 不插入 meta（也不留下垃圾 slug）
        const first = renderCardMeta(document.body, new Map(), new Set());
        expect(first.updated).toBe(0);
        expect(document.querySelector('.jhs-missav-card-meta')).toBeNull();

        // Alpine 写入真实 href 后：立即补建，签名含 slug
        const link = document.getElementById('hydrate-link') as HTMLAnchorElement;
        link.setAttribute('href', 'https://missav.ws/cn/fns-260');
        const second = renderCardMeta(document.body, new Map(), new Set());
        expect(second.updated).toBe(1);
        const meta = document.querySelector<HTMLElement>('.jhs-missav-card-meta')!;
        expect(meta.dataset.missavSlug).toBe('fns-260');
        expect(meta.dataset.metaSig?.startsWith('fns-260#')).toBe(true);

        // 变体 slug 变化：签名不同 → 重绘并更新主键
        link.setAttribute('href', 'https://missav.ws/cn/fns-260-chinese-subtitle');
        const third = renderCardMeta(document.body, new Map(), new Set());
        expect(third.updated).toBe(1);
        expect(meta.dataset.missavSlug).toBe('fns-260-chinese-subtitle');
        expect(meta.dataset.metaSig?.startsWith('fns-260-chinese-subtitle#')).toBe(true);
        expect(document.querySelectorAll('.jhs-missav-card-meta')).toHaveLength(1);
    });

    it('MissavVideoPreviewPlugin 放行底部独立信息区与清单链接点击，不触发弹窗', async () => {
        const layerOpen = vi.fn();
        (globalThis as Record<string, unknown>).layer = { open: layerOpen };

        document.body.innerHTML = `
            <div class="thumbnail group">
                <div class="relative aspect-w-16 aspect-h-9">
                    <a id="cover-link" href="https://missav.ws/cn/royd-380" alt="royd-380">cover</a>
                </div>
                <div class="jhs-missav-card-meta">
                    <span class="jhs-missav-saved-badge">MissAV</span>
                    <div class="jhs-missav-vlt-tags">
                        <a id="vlt-link" class="jhs-missav-vlt-tag" href="https://javdb.com/lists/1" target="_blank">清单A</a>
                    </div>
                </div>
            </div>
        `;

        const plugin = new MissavVideoPreviewPlugin();
        try {
            await plugin.handle();

            // 点击底部清单链接：放行，不拦截也不弹预览窗
            const vltClick = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
            document.getElementById('vlt-link')!.dispatchEvent(vltClick);
            expect(vltClick.defaultPrevented).toBe(false);
            expect(layerOpen).not.toHaveBeenCalled();

            // 点击 MissAV 收藏徽标：同样放行
            const savedClick = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
            document.querySelector('.jhs-missav-saved-badge')!.dispatchEvent(savedClick);
            expect(layerOpen).not.toHaveBeenCalled();

            // 点击封面链接：正常触发预览弹窗
            const coverClick = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
            document.getElementById('cover-link')!.dispatchEvent(coverClick);
            expect(coverClick.defaultPrevented).toBe(true);
            expect(layerOpen).toHaveBeenCalledTimes(1);
        } finally {
            plugin.destroy();
            delete (globalThis as Record<string, unknown>).layer;
        }
    });
});

describe('extractSavedMaxPage（收藏页总页数线索）', () => {
    const savedUrl = 'https://missav.ws/cn/saved';

    it('桌面分页链接含省略段时取最大值', () => {
        const doc = parseHtml(`
            <nav>
                <a href="/cn/saved?page=2">2</a>
                <a href="/cn/saved?page=10">10</a>
                <a href="/cn/saved?page=45">45</a>
                <a href="/cn/saved?page=46">46</a>
            </nav>
        `);
        expect(extractSavedMaxPage(doc, savedUrl)).toBe(46);
    });

    it('移动端「/ 46」总数指示', () => {
        const doc = parseHtml(`
            <form>
                <input type="hidden" name="page" value="1">
                <span>/ 46</span>
            </form>
        `);
        expect(extractSavedMaxPage(doc, savedUrl)).toBe(46);
    });

    it('单页无分页线索返回 null（含仅第 1 页链接）', () => {
        expect(extractSavedMaxPage(parseHtml('<div class="thumbnail group"></div>'), savedUrl)).toBeNull();
        expect(
            extractSavedMaxPage(parseHtml('<nav><a href="/cn/saved?page=1">1</a></nav>'), savedUrl)
        ).toBeNull();
    });

    it('忽略跨域链接与不同 pathname 的 page 参数', () => {
        const doc = parseHtml(`
            <a href="https://evil.example/cn/saved?page=99">x</a>
            <a href="/cn/new?page=88">y</a>
        `);
        expect(extractSavedMaxPage(doc, savedUrl)).toBeNull();
    });

    it('超过保护上限时截顶至 500', () => {
        const doc = parseHtml('<nav><a href="/cn/saved?page=999">999</a></nav>');
        expect(extractSavedMaxPage(doc, savedUrl)).toBe(500);
    });
});

describe('syncAllMissavSavedPages（并发抓取 / 限流重试 / 中止 / 串行兜底）', () => {
    /** 构造一页收藏页 HTML：卡片 + 可选桌面分页或 rel=next 链。 */
    const savedPageHtml = (slugs: string[], maxPage?: number, nextPage?: number): string => {
        const cards = slugs
            .map(
                (slug) =>
                    `<div class="thumbnail group"><a href="https://missav.ws/cn/${slug}" alt="${slug}"></a></div>`
            )
            .join('');
        const nav = maxPage
            ? `<nav>${Array.from(
                  { length: maxPage },
                  (_, i) => `<a href="https://missav.ws/cn/saved?page=${i + 1}">${i + 1}</a>`
              ).join('')}</nav>`
            : nextPage
              ? `<nav><a rel="next" href="/cn/saved?page=${nextPage}">下一页</a></nav>`
              : '';
        return `<h1>我的影片收藏</h1><div>${cards}</div>${nav}`;
    };

    /** 构造 fetch 响应的最小替身（jsdom 无全局 Response）。 */
    const fakeResponse = (url: string, html: string, status = 200): Response =>
        ({
            ok: status >= 200 && status < 300,
            status,
            url,
            text: async () => html
        }) as unknown as Response;

    /** 安装 fetch 替身：按 URL 的 page 参数分页应答，并记录请求页与峰值并发。 */
    const stubSavedFetch = (
        resolve: (page: number) => Response
    ): { calls: number[]; peak: () => number } => {
        const calls: number[] = [];
        let inFlight = 0;
        let peak = 0;
        vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
            const url = new URL(String(input));
            const page = Number(url.searchParams.get('page') ?? '1');
            calls.push(page);
            inFlight++;
            peak = Math.max(peak, inFlight);
            try {
                // 同步进入 await：worker 池的连续启动使并发在首个微任务前即可观测
                return await Promise.resolve(resolve(page));
            } finally {
                inFlight--;
            }
        });
        return { calls, peak: () => peak };
    };

    beforeEach(() => {
        window.history.replaceState({}, '', '/cn/saved');
    });

    it('抓取 12 页：默认严格串行（峰值并发 1），去重完整，直发快照不回查 IDB', async () => {
        const maxPage = 12;
        const stub = stubSavedFetch((page) => {
            const suffix = 100 + page;
            const url = page === 1 ? 'https://missav.ws/cn/saved' : `https://missav.ws/cn/saved?page=${page}`;
            return fakeResponse(url, savedPageHtml([`abc-${suffix}`, `def-${suffix}`], maxPage));
        });
        const replaceSpy = vi
            .spyOn(savedDb, 'replaceMissavSaved')
            .mockResolvedValue({ written: 24, deleted: 0 });
        const getAllSpy = vi.spyOn(savedDb, 'getAllMissavSavedRecords').mockResolvedValue([]);
        const publishSpy = vi
            .spyOn(savedProtocol, 'publishMissavSavedSnapshot')
            .mockResolvedValue({ ok: true, revision: 1, count: 24, carCount: 24 });

        const progress: MissavSavedSyncProgress[] = [];
        const res = await syncAllMissavSavedPages((p) => progress.push(p), { requestGapMs: 0 });

        expect(res).toEqual({ ok: true, total: 24, pages: 12, deleted: 0 });
        expect(stub.peak()).toBe(1);
        expect(progress[0]).toEqual({ page: 1, totalPages: 12, collected: 2 });
        expect(progress.some((p) => p.page === 12 && p.totalPages === 12)).toBe(true);

        const items = replaceSpy.mock.calls[0][0];
        expect(items).toHaveLength(24);
        const slugs = items.map((item) => item.slug);
        expect(new Set(slugs).size).toBe(24);
        expect(slugs[0]).toBe('abc-101');
        expect(slugs[1]).toBe('def-101');
        expect(slugs[22]).toBe('abc-112');
        expect(slugs[23]).toBe('def-112');
        expect(items.map((item) => item.order)).toEqual(Array.from({ length: 24 }, (_, idx) => idx));

        expect(getAllSpy).not.toHaveBeenCalled();
        expect(publishSpy).toHaveBeenCalledTimes(1);
        expect(publishSpy.mock.calls[0][0]).toHaveLength(24);
    });

    it('并发请求发包遵循 requestGapMs 最小间隔（限流防突发拦截）', async () => {
        const maxPage = 4;
        const launchTimes: number[] = [];
        vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
            launchTimes.push(Date.now());
            const url = new URL(String(input));
            const page = Number(url.searchParams.get('page') ?? '1');
            const finalUrl =
                page === 1 ? 'https://missav.ws/cn/saved' : `https://missav.ws/cn/saved?page=${page}`;
            return fakeResponse(finalUrl, savedPageHtml([`gap-${100 + page}`], maxPage));
        });
        vi.spyOn(savedDb, 'replaceMissavSaved').mockResolvedValue({ written: 4, deleted: 0 });
        vi.spyOn(savedProtocol, 'publishMissavSavedSnapshot').mockResolvedValue({
            ok: true,
            revision: 1,
            count: 4,
            carCount: 4
        });

        const res = await syncAllMissavSavedPages(undefined, { requestGapMs: 45 });

        expect(res).toEqual({ ok: true, total: 4, pages: 4, deleted: 0 });
        expect(launchTimes).toHaveLength(4);
        for (let i = 1; i < launchTimes.length; i++) {
            // 留出 Windows 定时器抖动余量，仍可区分于无间隔的 0ms 突发启动
            expect(launchTimes[i] - launchTimes[i - 1]).toBeGreaterThanOrEqual(30);
        }
    });

    it('429 自适应重试与降速：同页首返 429、重试返 200 后完整成功', async () => {
        const maxPage = 6;
        let page3Attempts = 0;
        stubSavedFetch((page) => {
            const url = page === 3 ? 'https://missav.ws/cn/saved?page=3' : `https://missav.ws/cn/saved?page=${page}`;
            if (page === 3) {
                page3Attempts++;
                if (page3Attempts === 1) return fakeResponse(url, '', 429);
            }
            return fakeResponse(url, savedPageHtml([`abc-${200 + page}`], maxPage));
        });
        const replaceSpy = vi
            .spyOn(savedDb, 'replaceMissavSaved')
            .mockResolvedValue({ written: 6, deleted: 0 });
        vi.spyOn(savedProtocol, 'publishMissavSavedSnapshot').mockResolvedValue({
            ok: true,
            revision: 1,
            count: 6,
            carCount: 6
        });

        const res = await syncAllMissavSavedPages(undefined, { retryDelayMs: 0, requestGapMs: 0 });

        expect(res).toEqual({ ok: true, total: 6, pages: 6, deleted: 0 });
        expect(page3Attempts).toBe(2);
        expect(replaceSpy.mock.calls[0][0]).toHaveLength(6);
    });

    it('命中 429 后剩余并发上限立即降为 1 串行收敛', async () => {
        const maxPage = 5;
        const calls: number[] = [];
        let page2Attempts = 0;
        let inFlight = 0;
        let sawPage4WhilePage2Retrying = false;
        let peakAfter429 = 0;

        vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
            const url = new URL(String(input));
            const page = Number(url.searchParams.get('page') ?? '1');
            const finalUrl =
                page === 1 ? 'https://missav.ws/cn/saved' : `https://missav.ws/cn/saved?page=${page}`;
            calls.push(page);
            inFlight++;
            if (page >= 4) peakAfter429 = Math.max(peakAfter429, inFlight);
            try {
                if (page === 2) {
                    page2Attempts++;
                    if (page2Attempts === 1) return fakeResponse(finalUrl, '', 429);
                    // 挂起第 2 页重试，期间若未降至串行则第 4 页会立刻补位发起
                    await new Promise<void>((resolve) => {
                        setTimeout(() => {
                            sawPage4WhilePage2Retrying = calls.includes(4);
                            resolve();
                        }, 20);
                    });
                }
                return await Promise.resolve(fakeResponse(finalUrl, savedPageHtml([`rla-${100 + page}`], maxPage)));
            } finally {
                inFlight--;
            }
        });
        vi.spyOn(savedDb, 'replaceMissavSaved').mockResolvedValue({ written: 5, deleted: 0 });
        vi.spyOn(savedProtocol, 'publishMissavSavedSnapshot').mockResolvedValue({
            ok: true,
            revision: 1,
            count: 5,
            carCount: 5
        });

        const res = await syncAllMissavSavedPages(undefined, {
            concurrency: 2,
            retryDelayMs: 0,
            requestGapMs: 0
        });

        expect(res).toEqual({ ok: true, total: 5, pages: 5, deleted: 0 });
        expect(page2Attempts).toBe(2);
        expect(sawPage4WhilePage2Retrying).toBe(false);
        expect(peakAfter429).toBe(1);
    });

    it('403 且带 cf-mitigated 时立即带页码中止：提示安全校验、不重试且不清空本地库', async () => {
        const maxPage = 4;
        const calls: number[] = [];
        vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
            const url = new URL(String(input));
            const page = Number(url.searchParams.get('page') ?? '1');
            const finalUrl =
                page === 1 ? 'https://missav.ws/cn/saved' : `https://missav.ws/cn/saved?page=${page}`;
            calls.push(page);
            if (page === 2) {
                return {
                    ok: false,
                    status: 403,
                    url: finalUrl,
                    headers: new Headers({ 'cf-mitigated': 'challenge' }),
                    text: async () => '<html>Just a moment...</html>'
                } as unknown as Response;
            }
            return fakeResponse(finalUrl, savedPageHtml([`cfx-${100 + page}`], maxPage));
        });
        const replaceSpy = vi.spyOn(savedDb, 'replaceMissavSaved');

        const res = await syncAllMissavSavedPages(undefined, { requestGapMs: 0, retryDelayMs: 0 });

        expect(res.ok).toBe(false);
        if (!res.ok) {
            expect(res.reason).toBe('http-error');
            expect(res.message).toContain('第 2 页');
            expect(res.message).toContain('安全校验');
            expect(res.message).toContain('challenge');
        }
        expect(calls).toEqual([1, 2]);
        expect(replaceSpy).not.toHaveBeenCalled();
    });

    it('中途遇未登录跳转立即中止：绝不调用 replaceMissavSaved', async () => {
        const maxPage = 12;
        const stub = stubSavedFetch((page) => {
            if (page === 3) return fakeResponse('https://missav.ws/cn/login', '<h1>登录</h1>');
            const url = page === 1 ? 'https://missav.ws/cn/saved' : `https://missav.ws/cn/saved?page=${page}`;
            return fakeResponse(url, savedPageHtml([`abc-${300 + page}`], maxPage));
        });
        const replaceSpy = vi
            .spyOn(savedDb, 'replaceMissavSaved')
            .mockResolvedValue({ written: 1, deleted: 0 });
        const publishSpy = vi
            .spyOn(savedProtocol, 'publishMissavSavedSnapshot')
            .mockResolvedValue({ ok: true, revision: 1, count: 0, carCount: 0 });

        const res = await syncAllMissavSavedPages(undefined, { concurrency: 1, requestGapMs: 0 });

        expect(res.ok).toBe(false);
        if (!res.ok) expect(res.reason).toBe('not-logged-in');
        expect(replaceSpy).not.toHaveBeenCalled();
        expect(publishSpy).not.toHaveBeenCalled();
        // 串行并发度为 1：第 3 页失败后不得再发起第 4 页
        expect(stub.calls).toEqual([1, 2, 3]);
    });

    it('落库异常不向外 reject：以 network 失败结果返回', async () => {
        stubSavedFetch((page) =>
            fakeResponse('https://missav.ws/cn/saved', savedPageHtml([`abc-${500 + page}`]))
        );
        vi.spyOn(savedDb, 'replaceMissavSaved').mockRejectedValue(new Error('IDB 已关闭'));

        const res = await syncAllMissavSavedPages();

        expect(res.ok).toBe(false);
        if (!res.ok) {
            expect(res.reason).toBe('network');
            expect(res.message).toContain('IDB 已关闭');
        }
    });

    it('串行兜底：仅 rel=next 链（无 page 参数、无总页数）时逐页抓完全部', async () => {
        // 无最大页码线索：rel=next 使用非 page 参数，确保走串行兜底而非并发路径
        const calls: number[] = [];
        vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
            const url = new URL(String(input));
            const page = Number(url.searchParams.get('page') ?? url.searchParams.get('from') ?? '1');
            calls.push(page);
            const next = page < 3 ? page + 1 : undefined;
            const cards = [`abc-${400 + page}`, `def-${400 + page}`]
                .map(
                    (slug) =>
                        `<div class="thumbnail group"><a href="https://missav.ws/cn/${slug}" alt="${slug}"></a></div>`
                )
                .join('');
            const nav = next
                ? `<nav><a rel="next" href="/cn/saved?from=${next}">下一页</a></nav>`
                : '';
            const html = `<h1>我的影片收藏</h1><div>${cards}</div>${nav}`;
            const responseUrl =
                page === 1 ? 'https://missav.ws/cn/saved' : `https://missav.ws/cn/saved?from=${page}`;
            return fakeResponse(responseUrl, html);
        });
        const replaceSpy = vi
            .spyOn(savedDb, 'replaceMissavSaved')
            .mockResolvedValue({ written: 6, deleted: 0 });
        vi.spyOn(savedProtocol, 'publishMissavSavedSnapshot').mockResolvedValue({
            ok: true,
            revision: 1,
            count: 6,
            carCount: 6
        });

        const progress: MissavSavedSyncProgress[] = [];
        const res = await syncAllMissavSavedPages((p) => progress.push(p), { serialDelayMs: 0 });

        expect(res).toEqual({ ok: true, total: 6, pages: 3, deleted: 0 });
        expect(calls).toEqual([1, 2, 3]);
        expect(progress[0].totalPages).toBeUndefined();
        expect(replaceSpy.mock.calls[0][0]).toHaveLength(6);
    });

    it('第 1 页为空且本地已有收藏时中止同步，绝不清空本地库', async () => {
        stubSavedFetch(() => fakeResponse('https://missav.ws/cn/saved', '<h1>我的影片收藏</h1><div></div>'));
        vi.spyOn(savedDb, 'getAllMissavSavedRecords').mockResolvedValue([
            { slug: 'existing-001', carNum: 'EXISTING-001', savedAt: 1 }
        ]);
        const replaceSpy = vi.spyOn(savedDb, 'replaceMissavSaved');
        const publishSpy = vi.spyOn(savedProtocol, 'publishMissavSavedSnapshot');

        const res = await syncAllMissavSavedPages();

        expect(res.ok).toBe(false);
        if (!res.ok) expect(res.reason).toBe('invalid-page');
        expect(replaceSpy).not.toHaveBeenCalled();
        expect(publishSpy).not.toHaveBeenCalled();
    });

    it('并发抓取时非末页返回 0 张卡片立即中止，绝不截断本地库', async () => {
        const maxPage = 4;
        stubSavedFetch((page) => {
            const url = page === 1 ? 'https://missav.ws/cn/saved' : `https://missav.ws/cn/saved?page=${page}`;
            if (page === 2) {
                return fakeResponse(url, '<h1>我的影片收藏</h1><div></div>');
            }
            return fakeResponse(url, savedPageHtml([`abc-${600 + page}`], maxPage));
        });
        const replaceSpy = vi.spyOn(savedDb, 'replaceMissavSaved');

        const res = await syncAllMissavSavedPages(undefined, { concurrency: 2, requestGapMs: 0 });

        expect(res.ok).toBe(false);
        if (!res.ok) expect(res.reason).toBe('invalid-page');
        expect(replaceSpy).not.toHaveBeenCalled();
    });

    it('串行 rel=next 链中间页为空（仍带下一页链接）时中止且不替换本地库', async () => {
        vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
            const url = new URL(String(input));
            const page = Number(url.searchParams.get('from') ?? '1');
            const responseUrl =
                page === 1 ? 'https://missav.ws/cn/saved' : `https://missav.ws/cn/saved?from=${page}`;
            if (page === 2) {
                return fakeResponse(
                    responseUrl,
                    '<h1>我的影片收藏</h1><nav><a rel="next" href="/cn/saved?from=3">下一页</a></nav>'
                );
            }
            const next = page < 3 ? `<nav><a rel="next" href="/cn/saved?from=${page + 1}">下一页</a></nav>` : '';
            return fakeResponse(
                responseUrl,
                `<h1>我的影片收藏</h1><div class="thumbnail group"><a href="/cn/abc-${700 + page}" alt="abc-${700 + page}"></a></div>${next}`
            );
        });
        const replaceSpy = vi.spyOn(savedDb, 'replaceMissavSaved');

        const res = await syncAllMissavSavedPages(undefined, { serialDelayMs: 0 });

        expect(res.ok).toBe(false);
        if (!res.ok) expect(res.reason).toBe('invalid-page');
        expect(replaceSpy).not.toHaveBeenCalled();
    });
});

describe('missav-saved-parse 与被动校对防误清回归', () => {
    it('extractSavedItemsFromDoc 跳过非 slug 首 alt 并保留 FC2 完整番号', () => {
        const doc = parseHtml(`
            <div class="thumbnail group">
                <a alt="普通中文标题" href="/cn/fc2-ppv-4955762-chinese-subtitle">封面</a>
            </div>
            <div class="thumbnail group">
                <a href="javascript:;">占位</a>
                <a href="/dm37/cn/juq-963-uncensored-leak">详情</a>
            </div>
        `);

        expect(extractSavedItemsFromDoc(doc)).toEqual([
            { slug: 'fc2-ppv-4955762-chinese-subtitle', carNum: 'FC2-PPV-4955762' },
            { slug: 'juq-963-uncensored-leak', carNum: 'JUQ-963' }
        ]);
    });

    it('兼容 /dmNNN 前缀差异与 SVG 无文案下一页链接（aria-label / page+1）', () => {
        const docWithPrefixAndSvg = parseHtml(`
            <nav>
                <a href="/dm539/cn/saved?page=2"><svg></svg></a>
                <a href="/dm539/cn/saved?page=12">12</a>
                <a href="/dm539/ja/saved?page=99">99</a>
            </nav>
        `);
        expect(extractSavedMaxPage(docWithPrefixAndSvg, 'https://missav.ws/cn/saved')).toBe(12);
        expect(findSavedNextPageUrl(docWithPrefixAndSvg, 'https://missav.ws/cn/saved')).toBe(
            'https://missav.ws/dm539/cn/saved?page=2'
        );

        const docWithAria = parseHtml(`
            <nav><a href="/cn/saved?page=3" aria-label="Next page"><svg></svg></a></nav>
        `);
        expect(findSavedNextPageUrl(docWithAria, 'https://missav.ws/cn/saved?page=2')).toBe(
            'https://missav.ws/cn/saved?page=3'
        );
    });

    it('reconcileCurrentSavedPage 被动浏览永不调用 replaceMissavSaved（只增量 upsert）', async () => {
        window.history.replaceState({}, '', '/cn/saved');
        document.body.innerHTML = `
            <h1>我的影片收藏</h1>
            <div class="thumbnail group">
                <a href="/cn/juq-963-uncensored-leak" alt="juq-963-uncensored-leak"></a>
            </div>
        `;
        const replaceSpy = vi.spyOn(savedDb, 'replaceMissavSaved');
        const upsertSpy = vi.spyOn(savedDb, 'upsertMissavSaved').mockResolvedValue(1);
        const scheduleSpy = vi.spyOn(savedProtocol, 'scheduleMissavSavedPublish').mockImplementation(() => undefined);

        await reconcileCurrentSavedPage();
        expect(replaceSpy).not.toHaveBeenCalled();
        expect(upsertSpy).toHaveBeenCalledWith([
            { slug: 'juq-963-uncensored-leak', carNum: 'JUQ-963' }
        ]);
        expect(scheduleSpy).toHaveBeenCalledTimes(1);

        // 空卡片收藏页同样不清空
        document.body.innerHTML = '<h1>我的影片收藏</h1>';
        await reconcileCurrentSavedPage();
        expect(replaceSpy).not.toHaveBeenCalled();
        expect(upsertSpy).toHaveBeenCalledTimes(1);
    });

    it('observeDetailSaveButton 写库失败不产生未捕获异常，卸载前冲刷待发防抖', async () => {
        vi.useFakeTimers();
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        vi.spyOn(savedDb, 'upsertMissavSaved').mockRejectedValue(new Error('IDB 写入受阻'));
        const flushSpy = vi.spyOn(savedProtocol, 'flushScheduledMissavSavedPublish').mockImplementation(() => undefined);

        window.history.replaceState({}, '', '/cn/juq-963-uncensored-leak');
        document.body.innerHTML = `
            <button @click.prevent="toggleSave" type="button" class="inline-flex text-primary"></button>
        `;
        const supervisor = new TaskSupervisor();
        try {
            observeDetailSaveButton(supervisor);
            await vi.waitFor(() =>
                expect(warnSpy).toHaveBeenCalledWith(
                    expect.stringContaining('更新本地收藏状态失败'),
                    expect.any(String),
                    '',
                    'IDB 写入受阻'
                )
            );
        } finally {
            supervisor.abort();
            vi.useRealTimers();
        }
        expect(flushSpy).toHaveBeenCalledTimes(1);
    });
});

describe('MissAV 收藏补齐页内快捷方式事件桥接', () => {
    it('派发请求事件触发手动同步、广播同步状态并防重入，abort 后失效', async () => {
        const registeredMenus: string[] = [];
        vi.stubGlobal('GM_registerMenuCommand', (label: string) => {
            registeredMenus.push(label);
        });
        let finishSync!: () => void;
        const triggerManualSavedSync = vi.fn(
            () =>
                new Promise<void>((resolve) => {
                    finishSync = resolve;
                })
        );
        const plugin = { triggerManualSavedSync } as unknown as MissavStatusTagPlugin;
        const supervisor = new TaskSupervisor();
        const states: boolean[] = [];
        const onState = (e: Event): void => {
            states.push(Boolean((e as CustomEvent<{ syncing: boolean }>).detail?.syncing));
        };
        document.addEventListener(MISSAV_SAVED_SYNC_STATE_EVENT, onState);

        try {
            registerMissavSyncMenus(plugin, supervisor.signal);
            expect(registeredMenus.some((label) => label.includes('同步 MissAV 自身收藏'))).toBe(true);

            // 连续派发两次：单飞防重入只触发一次
            document.dispatchEvent(new CustomEvent(MISSAV_SAVED_REQUEST_SYNC_EVENT));
            document.dispatchEvent(new CustomEvent(MISSAV_SAVED_REQUEST_SYNC_EVENT));
            expect(triggerManualSavedSync).toHaveBeenCalledTimes(1);
            expect(states).toEqual([true]);

            finishSync();
            await vi.waitFor(() => expect(states).toEqual([true, false]));
        } finally {
            supervisor.abort();
            document.removeEventListener(MISSAV_SAVED_SYNC_STATE_EVENT, onState);
        }

        // abort 解绑后不再响应
        document.dispatchEvent(new CustomEvent(MISSAV_SAVED_REQUEST_SYNC_EVENT));
        expect(triggerManualSavedSync).toHaveBeenCalledTimes(1);
    });
});

describe('MissAV 收藏并发乱序完成仍保持分页顺序', () => {
    it('第 3 页先于第 2 页完成时，最终 order 仍按页码升序 + 页内 DOM 顺序展平', async () => {
        window.history.replaceState({}, '', '/cn/saved');
        let releasePage2!: () => void;
        const page2Gate = new Promise<void>((resolve) => {
            releasePage2 = resolve;
        });
        const makeResp = (url: string, html: string): Response =>
            ({ ok: true, status: 200, url, text: async () => html }) as unknown as Response;
        const makeHtml = (slugs: string[], maxPage: number): string => {
            const cards = slugs
                .map(
                    (slug) =>
                        `<div class="thumbnail group"><a href="https://missav.ws/cn/${slug}" alt="${slug}"></a></div>`
                )
                .join('');
            const nav = Array.from(
                { length: maxPage },
                (_, i) => `<a href="https://missav.ws/cn/saved?page=${i + 1}">${i + 1}</a>`
            ).join('');
            return `<h1>我的影片收藏</h1><div>${cards}</div><nav>${nav}</nav>`;
        };
        vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
            const url = new URL(String(input));
            const page = Number(url.searchParams.get('page') ?? '1');
            const finalUrl =
                page === 1 ? 'https://missav.ws/cn/saved' : `https://missav.ws/cn/saved?page=${page}`;
            if (page === 2) {
                await page2Gate;
            }
            if (page === 3) {
                queueMicrotask(releasePage2);
            }
            return makeResp(finalUrl, makeHtml([`ord-${page}01`, `ord-${page}02`], 3));
        });
        const replaceSpy = vi
            .spyOn(savedDb, 'replaceMissavSaved')
            .mockResolvedValue({ written: 6, deleted: 0 });
        vi.spyOn(savedProtocol, 'publishMissavSavedSnapshot').mockResolvedValue({
            ok: true,
            revision: 1,
            count: 6,
            carCount: 6
        });

        const res = await syncAllMissavSavedPages(undefined, { concurrency: 2, requestGapMs: 0 });
        expect(res).toEqual({ ok: true, total: 6, pages: 3, deleted: 0 });
        const written = replaceSpy.mock.calls[0][0];
        expect(written.map((item) => [item.slug, item.order])).toEqual([
            ['ord-101', 0],
            ['ord-102', 1],
            ['ord-201', 2],
            ['ord-202', 3],
            ['ord-301', 4],
            ['ord-302', 5]
        ]);
    });
});
