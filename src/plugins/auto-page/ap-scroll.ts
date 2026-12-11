/**
 * 瀑布流滚动与加载全部 —— 从 auto-page-plugin.ts 拆出的滚动/按钮方法组。
 *
 * checkScrollPosition：滚动时同步内部 currentPage。
 * checkLoad：探测 loader 是否进入预加载区间（auto/click 两种模式）。
 * setLoadMode：运行时切换触底加载方式。
 * showLoadAllBtn / hideLoadAllBtn / createLoadAllBtn / loadAllPages / updateLoadAllBtn：
 *   「加载全部」浮动按钮的创建、显隐、循环加载与文案更新。
 * setState：设置 loader 的状态类与文案。
 */
import type { AutoPagePlugin } from '@plugins/auto-page-plugin';
import { fillMissingFromDefaultSort } from '@plugins/auto-page/ap-cross-sort';
import { markLoadAll } from '@plugins/auto-page/ap-marks';
import { BATCH_SIDE_CLASS } from '@constants/list-page';

/** 「加载全部」停靠重试次数（等左侧竖排栏容器出现）。 */
const LOAD_ALL_DOCK_RETRIES = 10;

/** 停靠重试间隔 ms。 */
const LOAD_ALL_DOCK_INTERVAL_MS = 300;

/** 用户点开视频预览后「加载全部」暂停时长；覆盖预览弹层打开与首屏渲染窗口。 */
export const PREVIEW_INTERACTION_HOLD_MS = 2500;
/** 暂停期间轮询间隔 ms。 */
const PREVIEW_HOLD_POLL_MS = 200;
/** 预览 iframe 长时间挂载时的暂停上限 ms，避免异常 DOM 永久阻断加载。 */
const PREVIEW_HOLD_MAX_MS = 15000;

/** 最近一次卡片点击后的暂停截止时间（Date.now 时钟）。 */
let previewHoldUntil = 0;
/** 卡片点击监听是否已安装（每页一次，交给插件 supervisor 回收）。 */
let previewInteractionListenerInstalled = false;

/**
 * 记一次「用户正在点开视频」：其后 {@link PREVIEW_INTERACTION_HOLD_MS} 内不再起新页。
 * 导出供单测注入时钟，避免依赖真实点击的 isTrusted。
 * @param at 事件时间（默认当前时间）
 */
export function markPreviewInteraction(at = Date.now()): void {
    previewHoldUntil = at + PREVIEW_INTERACTION_HOLD_MS;
}

/**
 * 暂停窗口是否仍生效。
 * @param at 当前时间（默认 Date.now，便于单测）
 */
function isPreviewHoldActive(at = Date.now()): boolean {
    return previewHoldUntil > at;
}

/** 页面内是否有可见的视频预览 iframe（站点点击卡片后的内嵌详情）。 */
function hasVisiblePreviewFrame(): boolean {
    if (typeof document === 'undefined') return false;
    for (const frame of document.querySelectorAll<HTMLIFrameElement>('iframe[src*="/v/"]')) {
        if (frame.getClientRects().length > 0) return true;
    }
    return false;
}

/**
 * 等待预览打开/停留结束再续页。
 *
 * 加载全部期间点开视频时，站点会创建内嵌详情 iframe；若此时继续抓取/追加下一页，
 * 主线程与网络都被列表占用，预览首屏要等 1–2 秒。暂停到预览稳定后再继续。
 */
async function waitWhilePreviewOpening(): Promise<void> {
    const start = Date.now();
    while (isPreviewHoldActive() || hasVisiblePreviewFrame()) {
        if (Date.now() - start >= PREVIEW_HOLD_MAX_MS) return;
        await new Promise((resolve) => setTimeout(resolve, PREVIEW_HOLD_POLL_MS));
    }
}

/** 等待预览结束中的插件：并发调用只放行一个等待者。 */
const previewWaitPending = new WeakSet<AutoPagePlugin>();

/**
 * 在续页前等待预览打开/停留结束；自动瀑布流与「加载全部」共用。
 *
 * 同一插件的并发调用只放行一个等待者：第二个调用立即返回 false，由调用方直接放弃本次续页，
 * 避免等待结束后两个调用同时 startLoading 造成重复抓取。
 *
 * @param plugin AutoPagePlugin 实例
 * @returns true=可以继续续页；false=已有等待者，调用方应直接返回
 */
export async function holdForPreview(plugin: AutoPagePlugin): Promise<boolean> {
    if (previewWaitPending.has(plugin)) return false;
    previewWaitPending.add(plugin);
    installPreviewInteractionListener(plugin);
    try {
        await waitWhilePreviewOpening();
        return true;
    } finally {
        previewWaitPending.delete(plugin);
    }
}

/** 安装卡片点击监听（capture，先于站点打开预览）。 */
function installPreviewInteractionListener(plugin: AutoPagePlugin): void {
    if (previewInteractionListenerInstalled) return;
    const supervisor = plugin.supervisor;
    if (!supervisor || typeof supervisor.addEventListener !== 'function') return;
    previewInteractionListenerInstalled = true;
    supervisor.addEventListener(
        document,
        'pointerdown',
        (event) => {
            if (!event.isTrusted) return;
            const target = event.target;
            if (!(target instanceof Element)) return;
            if (!target.closest('a[href*="/v/"]')) return;
            // 批量勾选/评分等控件不打开视频，不暂停。
            if (target.closest('input, button, select, textarea, label, [role="button"]')) return;
            markPreviewInteraction();
        },
        { capture: true }
    );
}

/** 「加载全部」按钮生命周期状态。 */
export type LoadAllButtonState =
    | 'idle'
    | 'loading'
    | 'working'
    | 'success'
    | 'partial'
    | 'error';

/** 统计当前列表 DOM 卡片数；无选择器时返回 null。 */
function countDomListItems(plugin: AutoPagePlugin): number | null {
    if (typeof plugin.getSelector !== 'function') return null;
    return document.querySelectorAll(plugin.getSelector().itemSelector).length;
}

/** 读取清单页标题「N 部影片」总数（仅用于判断是否提前停止，不显示为进度）。 */
function readHeaderMovieCount(): number | null {
    for (const heading of document.querySelectorAll('h2')) {
        const match = (heading.textContent || '').match(/(\d+)\s*部影片/);
        if (match) return Number(match[1]);
    }
    return null;
}

/**
 * 滚动时同步内部 currentPage（供「加载全部」文案等使用）。
 * 不再改地址栏，避免瀑布流滚动污染 URL。对应原 L9237-9249（已去 URL 同步）。
 */
export function checkScrollPosition(plugin: AutoPagePlugin): void {
    const scrollY = window.scrollY;
    for (let i = plugin.pageItems.length - 1; i >= 0; i--) {
        const item = plugin.pageItems[i];
        if (scrollY >= item.top) {
            if (plugin.currentPage !== item.page) {
                plugin.currentPage = item.page;
            }
            break;
        }
    }
}

/**
 * 探测 loader 是否进入预加载区间。
 * - loadMode=auto：自动抓取下一页
 * - loadMode=click：展示「点击加载下一页」，由用户点击 loader 再抓取
 */
export function checkLoad(plugin: AutoPagePlugin): void {
    // 批量加载/结束统一刷新期间由 loadAllPages 自己驱动分页；
    // 此时滚动或 refreshList 末尾的 checkLoad 不能再起一页，否则新页会落在最终过滤之后。
    if (plugin.isLoadingAll) return;
    // loader 被页面重建/移除时直接返回：避免对游离节点做布局读取，
    // 也避免已销毁实例继续触发翻页。
    if (!plugin.loader || !plugin.loader.isConnected) {
        return;
    }
    if (plugin.loader.getBoundingClientRect().top < window.innerHeight + plugin.preloadDistance) {
        if (plugin.loadMode === 'click') {
            if (
                plugin.pagination.isLoading ||
                !plugin.pagination.hasMore ||
                !plugin.nextUrl ||
                plugin.loader.classList.contains('waterfall-error') ||
                plugin.loader.classList.contains('waterfall-loading') ||
                plugin.loader.classList.contains('waterfall-no-more')
            ) {
                return;
            }
            plugin.setState('waterfall-click', '点击加载下一页');
        } else {
            plugin.loadNextPage().then();
        }
    }
}

/**
 * 运行时切换触底加载方式（设置面板即时生效，无需整页刷新）。
 * @param plugin AutoPagePlugin 实例
 * @param mode auto | click
 */
export function setLoadMode(plugin: AutoPagePlugin, mode: 'auto' | 'click'): void {
    plugin.loadMode = mode === 'click' ? 'click' : 'auto';
    if (plugin.loadMode === 'auto') {
        // 切回自动：若已在底部则立即尝试加载
        plugin.checkLoad();
    } else if (
        plugin.loader &&
        plugin.pagination.hasMore &&
        plugin.nextUrl &&
        !plugin.pagination.isLoading &&
        !plugin.loader.classList.contains('waterfall-no-more')
    ) {
        // 切到点按钮：若已在底部则显示提示
        if (
            plugin.loader.getBoundingClientRect().top <
            window.innerHeight + plugin.preloadDistance
        ) {
            plugin.setState('waterfall-click', '点击加载下一页');
        }
    }
}

/**
 * 显示「加载全部」按钮（瀑布流模式开启时由设置面板 change 调用）。
 * 已存在 / 无下一页 / 容器未初始化时不创建，避免重复。
 */
export function showLoadAllBtn(plugin: AutoPagePlugin): void {
    if (plugin.loadAllBtn) return;
    if (!plugin.container || !plugin.pagination.hasMore) return;
    plugin.createLoadAllBtn();
}

/**
 * 隐藏并移除「加载全部」按钮（瀑布流模式关闭时由设置面板 change 调用）。
 * 正在 loadAllPages 时安全移除（后续 updateLoadAllBtn 对 null 跳过）。
 */
export function hideLoadAllBtn(plugin: AutoPagePlugin): void {
    if (!plugin.loadAllBtn) return;
    plugin.loadAllBtn.remove();
    plugin.loadAllBtn = null;
}

/**
 * 创建「加载全部」按钮：**优先停靠**到列表页左侧常驻竖排栏，与批量选择组同列同风格；
 * 容器尚未就绪时先挂 body（保留原有浮层样式），并在短时间内重试停靠。
 * 瀑布流模式且有下一页时调用，点击后循环加载所有后续页。
 */
export function createLoadAllBtn(plugin: AutoPagePlugin): void {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'jhs-load-all-btn jhs-lp-batch-side-btn';
    btn.textContent = '加载全部';
    btn.dataset.state = 'idle';

    btn.setAttribute('aria-live', 'polite');
    btn.setAttribute('aria-busy', 'false');
    btn.setAttribute('aria-label', '加载全部');
    btn.title = '加载全部';
    plugin.supervisor.addEventListener(btn, 'click', () => {
        if (!plugin.isLoadingAll) {
            plugin.loadAllPages().then();
        }
    });
    document.body.appendChild(btn);
    plugin.loadAllBtn = btn;
    updateLoadAllBtn(plugin, '加载全部', false, 'idle');
    dockLoadAllBtn(plugin);
}

/**
 * 把「加载全部」按钮停靠进左侧竖排栏（容器出现前先留浮层形态）。
 *
 * 停靠后加 `is-docked`：沿用侧栏按钮几何与原配色，首页排在「每周推荐」之后。
 * 容器由 ListPagePlugin 异步创建，两插件启动存在竞态，故用 supervisor 定时器重试。
 *
 * @param plugin AutoPagePlugin 实例
 * @param attempt 当前重试次数（内部递归用）
 */
export function dockLoadAllBtn(plugin: AutoPagePlugin, attempt = 0): void {
    const dock = (): boolean => {
        const btn = plugin.loadAllBtn;
        if (!btn) return true; // 已被移除，停止重试
        const side = document.querySelector('.' + BATCH_SIDE_CLASS);
        if (!side) return false;
        if (btn.parentElement !== side) {
            const recommend = side.querySelector('.jhs-weekly-recommend-toggle');
            side.insertBefore(btn, recommend ? recommend.nextSibling : side.firstChild);
        }
        btn.classList.add('is-docked');
        return true;
    };
    if (dock()) return;
    if (attempt >= LOAD_ALL_DOCK_RETRIES) return; // 放弃停靠，保留浮层形态
    plugin.supervisor.setTimeout(() => dockLoadAllBtn(plugin, attempt + 1), LOAD_ALL_DOCK_INTERVAL_MS);
}

/**
 * 批量加载结束后统一刷新一次列表相关插件。
 *
 * 加载期间各容器观察器会跳过高成本全量工作（ListPage 过滤/排序、PageSort 重排、
 * OtherSite 徽标扫描、状态筛选 applyFilter），否则逐页 append 会把
 * O(卡片数) 的工作重复成 O(页数×卡片数)。这里保持 isLoadingAll=true 直到
 * 全部刷新完成，避免刷新自身触发的 mutation 又被观察器二次全量处理。
 *
 * @param plugin AutoPagePlugin 实例
 */
function scheduleBulkLoadRefresh(plugin: AutoPagePlugin): Promise<void> {
    if (typeof plugin.getBean !== 'function') {
        return Promise.resolve();
    }
    try {
        const listPagePlugin = plugin.getBean('ListPagePlugin');
        const pageSortPlugin = plugin.getBean('PageSortPlugin');
        const otherSitePlugin = plugin.getBean('OtherSitePlugin');
        const statusFilterPlugin = plugin.getBean('StatusTagFilterPlugin');
        return (async () => {
            markLoadAll('refresh:total:start');
            try {
                // PageSort 先重排：其 append 会触发 ListPage 观察器，但 isLoadingAll 仍为 true，会被跳过。
                markLoadAll('refresh:page-sort:start');
                pageSortPlugin?.refreshAfterBulkLoad?.();
                markLoadAll('refresh:page-sort:end');
                markLoadAll('refresh:list-page:start');
                await listPagePlugin?.refreshAfterBulkLoad?.();
                markLoadAll('refresh:list-page:end');
                markLoadAll('refresh:status-filter:start');
                statusFilterPlugin?.refreshAfterBulkLoad?.();
                markLoadAll('refresh:status-filter:end');
                markLoadAll('refresh:other-site:start');
                otherSitePlugin?.refreshAfterBulkLoad?.();
                markLoadAll('refresh:other-site:end');
            } finally {
                markLoadAll('refresh:total:end');
            }
        })().catch((error: unknown) => {
            console.warn('[瀑布流] 批量加载后刷新失败', error);
        });
    } catch (error) {
        console.warn('[瀑布流] 批量加载后刷新调度失败', error);
        return Promise.resolve();
    }
}

/**
 * 成功态收尾：按钮显示绿色完成态，保留 5s 让用户看到结果，再淡出移除。
 * @param plugin AutoPagePlugin 实例
 */
function finishLoadAllSuccess(plugin: AutoPagePlugin): void {
    plugin.updateLoadAllBtn('已全部加载', true, 'success');
    const pages = Math.max(1, plugin.pageItems.length);
    const label = `已全部加载，共 ${pages} 页`;
    plugin.loadAllBtn?.setAttribute('aria-label', label);
    if (plugin.loadAllBtn) plugin.loadAllBtn.title = label;
    plugin.supervisor.setTimeout(() => {
        plugin.loadAllBtn?.classList.add('jhs-load-all-fadeout');
        plugin.supervisor.setTimeout(() => {
            plugin.loadAllBtn?.remove();
            plugin.loadAllBtn = null;
        }, 500);
    }, 5000);
}

/**
 * 自动加载后续所有页：循环 loadNextPage 直到无更多页、出错或无进展。
 * 通过 pageItems.length 变化检测无进展（autoPage 被关闭 / isLoading 重入）。
 * 循环退出后感知 loadNextPage 设置的 loader 状态（waterfall-error/no-more），
 * 区分"页码受限停止"/"加载失败"/"全部加载完"三种结果，同步按钮文案。
 */
export async function loadAllPages(plugin: AutoPagePlugin): Promise<void> {
    if (plugin.isLoadingAll || !plugin.pagination.hasMore) return;
    installPreviewInteractionListener(plugin);
    plugin.isLoadingAll = true;
    plugin.duplicatePageStreak = 0;
    plugin.crossSortFillAttempted = false;
    let expectedCount = readHeaderMovieCount();
    let loadedCount: number | null;
    plugin.updateLoadAllBtn(
        `加载第 ${Math.max(1, plugin.pageItems.length + 1)} 页`,
        true,
        'loading'
    );
    let terminal: (() => void) | null = null;
    try {
        // ① 在途自动加载尚未结束时先等它落地：否则 loadNextPage 因 canLoad=false
        //    立即返回，循环检测到无进展会误报「已全部加载」并移除按钮（doc/81 P1-19）。
        const waitStart = Date.now();
        while (plugin.pagination.isLoading && Date.now() - waitStart < 15000) {
            await new Promise((resolve) => setTimeout(resolve, 100));
        }
        // ② 失败态重试：相位停在 error 时先复位，否则整个循环空转（doc/81 P1-17 同类）。
        if (plugin.pagination.phase === 'error') plugin.pagination.retry();
        while (plugin.pagination.hasMore && plugin.nextUrl) {
            const before = plugin.pageItems.length;
            plugin.updateLoadAllBtn(
                `加载第 ${Math.max(1, before + 1)} 页`,
                true,
                'loading'
            );
            markLoadAll('load-all:iteration-' + before + ':start');
            await plugin.loadNextPage();
            markLoadAll('load-all:iteration-' + before + ':end');
            if (plugin.pageItems.length === before) break;
            plugin.updateLoadAllBtn(
                `加载第 ${Math.max(1, plugin.pageItems.length)} 页`,
                true,
                'loading'
            );
            expectedCount = readHeaderMovieCount() ?? expectedCount;
            loadedCount = countDomListItems(plugin);
        }
        // 与页面标题的服务端总数对比：提前停止时明确提示，而不是误报「已全部加载」。
        // 用 DOM 卡片数而不是唯一 carNum：同一番号可能对应不同 videoId，唯一番号会少算。
        expectedCount = readHeaderMovieCount() ?? expectedCount;
        loadedCount = countDomListItems(plugin);
        const loaderText = (plugin.loader?.textContent || '').replace(/\s+/g, ' ').trim();
        console.log(
            `[瀑布流] 加载全部结束：DOM 卡片 ${loadedCount ?? '未知'} / 页面总数 ` +
                `${expectedCount ?? '未知'}；loader=${plugin.loader?.className ?? '无'} ` +
                `text=「${loaderText || '空'}」next=${plugin.nextUrl ?? '无'}`
        );
        const loaderError = plugin.loader?.classList.contains('waterfall-error') ?? false;
        if (
            loadedCount !== null &&
            expectedCount !== null &&
            loadedCount < expectedCount &&
            !loaderError
        ) {
            // 当前排序分页结束仍不足：用默认排序（加入时间）补全缺失卡片，再按发布日期插入。
            if (
                !plugin.crossSortFillAttempted &&
                typeof plugin.getSelector === 'function'
            ) {
                plugin.crossSortFillAttempted = true;
                plugin.updateLoadAllBtn('补全中', true, 'loading');
                try {
                    const added = await fillMissingFromDefaultSort(plugin, expectedCount);
                    loadedCount = countDomListItems(plugin);
                    console.log(
                        `[瀑布流][跨排序] 补全 ${added} 张：DOM ${loadedCount}/${expectedCount}`
                    );
                    if (
                        loadedCount !== null &&
                        expectedCount !== null &&
                        loadedCount >= expectedCount
                    ) {
                        terminal = () => {
                            plugin.setState(
                                'waterfall-no-more',
                                `跨排序补全 ${added} 张，已全部加载`
                            );
                            finishLoadAllSuccess(plugin);
                        };
                        return;
                    }
                } catch (error) {
                    console.warn('[瀑布流][跨排序] 补全失败', error);
                }
            }
            const loadedPages = Math.max(1, plugin.pageItems.length);
            terminal = () => {
                plugin.updateLoadAllBtn(`已加载 ${loadedPages} 页`, true, 'partial');
                plugin.setState(
                    'waterfall-partial',
                    `已加载 ${loadedPages} 页，JavDB 分页可能受限`
                );
            };
            return;
        }
        // 深度融合：感知 loadNextPage 设置的 loader 状态
        if (plugin.loader?.classList.contains('waterfall-error')) {
            const text = plugin.loader?.textContent || '';
            if (text.includes('重复')) {
                terminal = () => {
                    plugin.updateLoadAllBtn('页码受限', true, 'partial');
                    plugin.setState('waterfall-partial', text || '连续多页无新增卡片，已停止');
                };
            } else {
                const canRetry = plugin.pagination.hasMore;
                terminal = () => {
                    plugin.updateLoadAllBtn(canRetry ? '重试' : '加载失败', !canRetry, 'error');
                };
            }
        } else {
            terminal = () => {
                plugin.setState('waterfall-no-more', '已经到底了');
                finishLoadAllSuccess(plugin);
            };
        }
    } catch {
        const canRetry = plugin.pagination.hasMore;
        terminal = () => {
            plugin.updateLoadAllBtn(canRetry ? '重试' : '加载失败', !canRetry, 'error');
            plugin.setState('waterfall-error', '加载失败，点击重试');
        };
    } finally {
        if (terminal) {
            plugin.updateLoadAllBtn('整理中', true, 'working');
            plugin.setState('waterfall-loading', '整理中…');
        }
        const finish = terminal ?? (() => plugin.updateLoadAllBtn('加载失败', true, 'error'));
        void scheduleBulkLoadRefresh(plugin).finally(() => {
            try {
                finish();
            } catch (error) {
                console.warn('[瀑布流] 加载全部终态渲染失败', error);
            }
            plugin.isLoadingAll = false;
        });
    }
}

/** 按钮 aria-label：把计数型文案补成完整状态，避免读屏只听到「12/500」。 */
function loadAllAriaLabel(state: LoadAllButtonState, text: string): string {
    switch (state) {
        case 'loading':
            return text.startsWith('加载第') ? `正在${text}` : `正在加载，${text}`;
        case 'working':
            return '正在整理列表，请稍候';
        case 'success':
            return text === '已全部加载' ? text : `加载完成，${text}`;
        case 'partial':
            return `加载未完成，${text}。JavDB 分页可能受限`;
        case 'error':
            return text === '重试' ? '加载失败，点击重试' : `加载失败，${text}`;
        default:
            return text;
    }
}

/**
 * 更新「加载全部」按钮文案、禁用态与生命周期状态。
 *
 * 状态由 data-state 驱动 CSS 图标/配色；不显示总数/百分比。
 * 加载中只显示当前页（`第 N 页`）+ spinner，总数未知也不伪造进度。
 *
 * @param plugin AutoPagePlugin 实例
 * @param text 按钮文案
 * @param disabled 是否禁用点击
 * @param state 生命周期状态；缺省按 disabled 推断 loading/idle
 */
export function updateLoadAllBtn(
    plugin: AutoPagePlugin,
    text: string,
    disabled: boolean,
    state: LoadAllButtonState = disabled ? 'loading' : 'idle'
): void {
    const btn = plugin.loadAllBtn;
    if (!btn) return;
    btn.textContent = text;
    btn.disabled = disabled;
    btn.dataset.state = state;

    btn.classList.toggle('jhs-load-all-disabled', disabled);
    btn.setAttribute('aria-busy', state === 'loading' || state === 'working' ? 'true' : 'false');
    const label = loadAllAriaLabel(state, text);
    btn.setAttribute('aria-label', label);
    btn.title = label;
}

/**
 * 设置 loader 的状态类与文案。对应原 L9292-9295。
 *
 * @param plugin AutoPagePlugin 实例
 * @param stateClass 状态类名（空字符串表示空闲态，或 waterfall-loading/error/no-more/click）
 * @param text 展示文案
 */
export function setState(plugin: AutoPagePlugin, stateClass: string, text: string): void {
    plugin.loader!.className = `jhs-scroll ${stateClass}`;
    plugin.loader!.textContent = text;
    // 自动加载到末尾时「加载全部」已无意义；先淡出再移除。批量加载成功态由 finishLoadAllSuccess 自己处理。
    if (stateClass === 'waterfall-no-more' && !plugin.isLoadingAll) {
        const btn = plugin.loadAllBtn;
        if (btn && !btn.classList.contains('jhs-load-all-fadeout')) {
            btn.classList.add('jhs-load-all-fadeout');
            plugin.supervisor.setTimeout(() => hideLoadAllBtn(plugin), 300);
        }
    }
}
