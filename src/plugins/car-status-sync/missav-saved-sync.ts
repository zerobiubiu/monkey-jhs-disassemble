/**
 * MissAV 原生收藏状态同步与实时监听模块。
 *
 * 严格基于真实登录态页面 DOM 实测结构实现（无猜测字段）：
 * 1. 收藏页（`/{lang}/saved`）：与普通列表页同款 `.thumbnail.group` + `a[alt]` + 分页，
 *    采用同源页面 `fetch(url, { credentials: 'include' })` 复用浏览器指纹头与登录 Cookie，
 *    完整抓完后权威替换本地 `missav_saved` 仓库；遇未登录/跳转/拦截安全中止不误清库。
 * 2. 详情页（含列表页通过 `MissavVideoPreviewPlugin` 打开的同源 iframe 预览弹窗）：
 *    精准定位 `@click.prevent="toggleSave"` 按钮，通过实时 `class`（`text-primary` vs `text-nord4`）
 *    与内部 `svg[x-show]` 显隐判定收藏态；支持初始已收藏自动补录与点击收藏/取消实时写库。
 * 3. 跨帧实时联动：通过同源 `BroadcastChannel('jhs-missav-saved-sync')` 在 iframe 预览弹窗、
 *    父窗口列表页以及其他 MissAV 标签页间毫秒级同步，点击收藏后父窗口卡片立刻刷新。
 */

import { normalizeCarNum } from '@kernel/car-num';
import type { TaskSupervisor } from '@platform/runtime/task-supervisor';
import {
    buildMissavSavedUrl,
    extractMissavSlug,
    isMissavSavedPage
} from '@platform/site/missav-paths';

import {
    deleteMissavSaved,
    replaceMissavSaved,
    upsertMissavSaved,
    type MissavSavedItemInput
} from '@plugins/car-status-sync/missav-saved-db';
import { createLogger } from '@plugins/car-status-sync/car-status-logger';
import {
    publishMissavSavedSnapshot,
    scheduleMissavSavedPublish
} from '@plugins/car-status-sync/missav-saved-protocol';

/** 同源跨帧 / 跨标签页广播频道名（连接列表父页与 iframe 详情弹窗）。 */
export const MISSAV_SAVED_CHANNEL_NAME = 'jhs-missav-saved-sync';

/** 收藏页并发抓取默认并发度（无总页数线索时退回串行链）。 */
const SAVED_FETCH_CONCURRENCY = 6;

/** 命中限流（429/503）后自动降速到的剩余并发上限。 */
const RATE_LIMIT_CONCURRENCY = 2;

/** 单页遇限流时的最大重试次数。 */
const RETRY_LIMIT = 2;

/** 单页限流重试的默认退避基数（毫秒）。 */
const DEFAULT_RETRY_DELAY_MS = 600;

/** 串行兜底抓取时的页间节流间隔（毫秒，原 400ms 降至 60ms）。 */
const SERIAL_FETCH_DELAY_MS = 60;

/** 异常分页循环保护上限（每页 12 条，500 页约 6000 条）。 */
const MAX_SAVED_PAGES = 500;

/** BroadcastChannel 广播载荷。 */
export type MissavSavedBroadcastEvent =
    | { type: 'saved-upsert'; slug: string; carNum: string }
    | { type: 'saved-delete'; slug: string }
    | { type: 'saved-full-sync'; count: number };

/** 全量同步进度回调。 */
export interface MissavSavedSyncProgress {
    /** 已完成的页数（并发路径下按完成顺序递增）。 */
    page: number;
    /** 已收集的收藏条目总数（按 slug 去重）。 */
    collected: number;
    /** 第 1 页解析出的总页数；无分页线索时缺省。 */
    totalPages?: number;
}

/** 全量同步结果。 */
export type MissavSavedSyncResult =
    | { ok: true; total: number; pages: number; deleted: number }
    | { ok: false; reason: 'busy' | 'not-logged-in' | 'http-error' | 'invalid-page' | 'network'; message: string };

/** 全量同步失败分支。 */
type MissavSavedSyncFailure = Extract<MissavSavedSyncResult, { ok: false }>;

/** 全量同步可调参数（缺省值均为生产默认，测试可显式覆盖）。 */
export interface MissavSavedSyncOptions {
    /** 并发抓取页数上限（默认 6；遇 429/503 自动降至 2）。 */
    concurrency?: number;
    /** 限流重试退避基数（毫秒，默认 600）。 */
    retryDelayMs?: number;
    /** 串行兜底每页之间的节流间隔（毫秒，默认 60）。 */
    serialDelayMs?: number;
}

/** 单飞防重入标记。 */
let fullSyncInFlight: Promise<MissavSavedSyncResult> | null = null;

const { warn: logWarn } = createLogger('[MissAV 收藏]');

/**
 * 在视频详情页（含 iframe）中查找 MissAV 原生收藏按钮。
 *
 * 不依赖语言文本（「收藏」/「Save」），直接匹配 Alpine 绑定属性 `@click.prevent="toggleSave"`。
 */
export function findDetailSaveButton(root: ParentNode): HTMLButtonElement | null {
    const buttons = root.querySelectorAll<HTMLButtonElement>('button');
    for (const btn of Array.from(buttons)) {
        const clickExpr =
            btn.getAttribute('@click.prevent') ??
            btn.getAttribute('x-on:click.prevent') ??
            btn.getAttribute('@click') ??
            '';
        if (clickExpr.trim() === 'toggleSave') {
            return btn;
        }
    }
    return null;
}

/**
 * 读取详情页收藏按钮当前真实的运行时状态。
 *
 * 实测模板：`:class="{ 'text-primary': saved, 'text-nord4': ! saved, ... }"`
 * 以及内部 `<svg x-show="saved">` 与 `<svg x-show="! saved">`。
 * 未完成 Alpine 渲染或状态模糊时返回 `null`（宁可不写，绝不误判）。
 */
export function readDetailSaveButtonState(btn: Element): boolean | null {
    const hasPrimary = btn.classList.contains('text-primary');
    const hasNord4 = btn.classList.contains('text-nord4');
    if (hasPrimary && !hasNord4) return true;
    if (hasNord4 && !hasPrimary) return false;

    const svgs = Array.from(btn.querySelectorAll<SVGElement>('svg'));
    const savedSvg = svgs.find((svg) => (svg.getAttribute('x-show') || '').trim() === 'saved');
    const unsavedSvg = svgs.find(
        (svg) => (svg.getAttribute('x-show') || '').replace(/\s+/g, '') === '!saved'
    );
    if (savedSvg && unsavedSvg) {
        const savedHidden = savedSvg.style.display === 'none';
        const unsavedHidden = unsavedSvg.style.display === 'none';
        if (!savedHidden && unsavedHidden) return true;
        if (savedHidden && !unsavedHidden) return false;
    }
    return null;
}

/** 从收藏页或列表页 DOM 提取所有视频条目的规范 slug 与标准番号（按 slug 去重）。 */
export function extractSavedItemsFromDoc(doc: ParentNode): MissavSavedItemInput[] {
    const seen = new Set<string>();
    const items: MissavSavedItemInput[] = [];
    doc.querySelectorAll<HTMLElement>('.thumbnail.group').forEach((thumb) => {
        const altLink = thumb.querySelector<HTMLAnchorElement>('a[alt]');
        const hrefLink = altLink ?? thumb.querySelector<HTMLAnchorElement>('a[href]');
        const raw = altLink?.getAttribute('alt') || hrefLink?.getAttribute('href') || '';
        const slug = extractMissavSlug(raw);
        if (!slug || seen.has(slug)) return;
        seen.add(slug);
        items.push({ slug, carNum: normalizeCarNum(slug, 'path') });
    });
    return items;
}

/** 从收藏页 DOM 提取下一页同源绝对 URL。 */
export function findSavedNextPageUrl(doc: Document, currentUrl: string): string | null {
    const current = new URL(currentUrl);
    const resolveSameOrigin = (rawHref: string | null): string | null => {
        if (!rawHref) return null;
        try {
            const target = new URL(rawHref, current);
            if (target.origin !== current.origin) return null;
            if (target.href === current.href) return null;
            return target.href;
        } catch {
            return null;
        }
    };

    const relNext = doc.querySelector<HTMLAnchorElement>('a[rel="next"][href]');
    const relResolved = resolveSameOrigin(relNext?.getAttribute('href') ?? null);
    if (relResolved) return relResolved;

    const pageLinks = Array.from(doc.querySelectorAll<HTMLAnchorElement>("a[href*='page=']"));
    const nextTextLink = pageLinks.find((a) => {
        const text = (a.textContent || '').trim();
        return text === '下一页' || text === 'Next' || text === '下一頁' || text === '›' || text === '»';
    });
    return resolveSameOrigin(nextTextLink?.getAttribute('href') ?? null);
}

/**
 * 从收藏页 DOM 提取总页数（用于并发抓取）。
 *
 * 真实页面有两种线索（均已实测）：
 * 1. 桌面分页 `<nav>` 内的同源 `a[href*="page="]` 链接（含省略段，如 `2..10, 45, 46`）；
 * 2. 移动端翻页 `<form>` 内 `<input name="page">` 同容器的「/ 46」文本指示。
 *
 * 结果按 `MAX_SAVED_PAGES` 截顶；不足 2 页（无分页）返回 `null`，由串行兜底链处理。
 */
export function extractSavedMaxPage(doc: Document, currentUrl: string): number | null {
    let current: URL;
    try {
        current = new URL(currentUrl);
    } catch {
        return null;
    }

    let maxPage = 0;
    const consider = (raw: string | null | undefined): void => {
        if (!raw) return;
        const value = Number.parseInt(raw, 10);
        if (!Number.isFinite(value) || value < 1) return;
        if (value > maxPage) maxPage = value;
    };

    // 桌面分页链接：仅接受同源且同 pathname 的 page 参数
    doc.querySelectorAll<HTMLAnchorElement>('a[href*="page="]').forEach((anchor) => {
        const href = anchor.getAttribute('href');
        if (!href) return;
        try {
            const target = new URL(href, current);
            if (target.origin !== current.origin || target.pathname !== current.pathname) return;
            consider(target.searchParams.get('page'));
        } catch {
            /* 非法 href 直接跳过 */
        }
    });

    // 移动端 `/ 46` 总数指示：只认含 page 输入框的表单或导航，避免误读其他文本
    doc.querySelectorAll('form, nav').forEach((container) => {
        if (!container.querySelector('input[name="page"]')) return;
        const text = container.textContent || '';
        for (const match of text.matchAll(/\s*\/\s*(\d+)/g)) {
            consider(match[1]);
        }
    });

    if (maxPage > MAX_SAVED_PAGES) maxPage = MAX_SAVED_PAGES;
    return maxPage >= 2 ? maxPage : null;
}

/**
 * 校验抓取到的响应文档是否为有效的登录态收藏页（防止跳转登录页或风控页导致误清空本地库）。
 */
export function isValidSavedPageDoc(doc: Document, responseUrl: string): boolean {
    let pathname: string;
    try {
        pathname = new URL(responseUrl).pathname;
    } catch {
        return false;
    }
    if (!isMissavSavedPage(pathname)) return false;

    // 含卡片即确定是有效的已登录收藏页
    if (doc.querySelector('.thumbnail.group')) return true;

    // 空收藏页必须存在明确的收藏页标题（且非登录/验证页）
    const h1Text = (doc.querySelector('h1')?.textContent || '').trim();
    if (!h1Text) return false;
    if (/login|sign\s*in|登录|登入|just a moment|verify/i.test(h1Text)) return false;
    return /收藏|saved|favorite|favourite|ブックマーク|お気に入り|저장/i.test(h1Text);
}

/** 发送 MissAV 收藏状态同源广播（实时通知父窗口列表页与同源标签页）。 */
export function broadcastMissavSavedEvent(event: MissavSavedBroadcastEvent): void {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
        const channel = new BroadcastChannel(MISSAV_SAVED_CHANNEL_NAME);
        channel.postMessage(event);
        channel.close();
    } catch {
        /* 某些受限环境不支持 BroadcastChannel */
    }
}

/** 订阅 MissAV 收藏状态同源广播（随 AbortSignal 自动释放）。 */
export function subscribeMissavSavedEvent(
    handler: (event: MissavSavedBroadcastEvent) => void,
    signal?: AbortSignal
): void {
    if (typeof BroadcastChannel === 'undefined') return;
    if (signal?.aborted) return;
    try {
        const channel = new BroadcastChannel(MISSAV_SAVED_CHANNEL_NAME);
        const onMessage = (e: MessageEvent<unknown>): void => {
            const data = e.data as Partial<MissavSavedBroadcastEvent> | null;
            if (!data || typeof data.type !== 'string') return;
            if (data.type === 'saved-upsert' && typeof data.slug === 'string') {
                handler({
                    type: 'saved-upsert',
                    slug: data.slug,
                    carNum: typeof data.carNum === 'string' ? data.carNum : normalizeCarNum(data.slug, 'path')
                });
            } else if (data.type === 'saved-delete' && typeof data.slug === 'string') {
                handler({ type: 'saved-delete', slug: data.slug });
            } else if (data.type === 'saved-full-sync') {
                handler({ type: 'saved-full-sync', count: typeof data.count === 'number' ? data.count : 0 });
            }
        };
        channel.addEventListener('message', onMessage);
        signal?.addEventListener(
            'abort',
            () => {
                channel.removeEventListener('message', onMessage);
                channel.close();
            },
            { once: true }
        );
    } catch {
        /* ignore */
    }
}

/** 单页抓取结果（成功时携带校验通过的文档、最终 URL 与条目）。 */
interface MissavSavedPageSnapshot {
    doc: Document;
    finalUrl: string;
    items: MissavSavedItemInput[];
}

type MissavSavedPageOutcome =
    | { kind: 'ok'; snapshot: MissavSavedPageSnapshot }
    | { kind: 'aborted' }
    | { kind: 'failed'; reason: MissavSavedSyncFailure['reason']; message: string };

/** 可被 AbortSignal 提前唤醒的延迟（中止后立即返回，避免空等）。 */
function abortableDelay(ms: number, signal: AbortSignal): Promise<void> {
    if (signal.aborted || ms <= 0) return Promise.resolve();
    return new Promise<void>((resolve) => {
        const finish = (): void => {
            clearTimeout(timer);
            signal.removeEventListener('abort', finish);
            resolve();
        };
        const timer = setTimeout(finish, ms);
        signal.addEventListener('abort', finish, { once: true });
    });
}

/**
 * 抓取并解析单页收藏页。
 *
 * 429/503 视为限流：通知调用方降低剩余并发，退避 `retryDelayMs * (尝试次数)` 后
 * 最多重试 `RETRY_LIMIT` 次；其余失败（未登录跳转、风控页、非限流 HTTP 错误、网络异常）
 * 直接返回不可恢复结果，由调用方中止整个同步。
 */
async function fetchSavedPageSnapshot(
    url: string,
    signal: AbortSignal,
    retryDelayMs: number,
    onRateLimited: () => void
): Promise<MissavSavedPageOutcome> {
    for (let attempt = 0; ; attempt++) {
        let resp: Response;
        try {
            resp = await fetch(url, {
                method: 'GET',
                credentials: 'include',
                redirect: 'follow',
                signal
            });
        } catch (err: unknown) {
            if (signal.aborted) return { kind: 'aborted' };
            return {
                kind: 'failed',
                reason: 'network',
                message: `同步失败：${err instanceof Error ? err.message : String(err)}`
            };
        }

        if (resp.status === 429 || resp.status === 503) {
            onRateLimited();
            if (attempt >= RETRY_LIMIT) {
                return {
                    kind: 'failed',
                    reason: 'http-error',
                    message: `请求收藏页失败（HTTP ${resp.status}）`
                };
            }
            await abortableDelay(retryDelayMs * (attempt + 1), signal);
            if (signal.aborted) return { kind: 'aborted' };
            continue;
        }

        if (!resp.ok) {
            return {
                kind: 'failed',
                reason: 'http-error',
                message: `请求收藏页失败（HTTP ${resp.status}）`
            };
        }

        const finalUrl = resp.url || url;
        let html: string;
        try {
            html = await resp.text();
        } catch (err: unknown) {
            if (signal.aborted) return { kind: 'aborted' };
            return {
                kind: 'failed',
                reason: 'network',
                message: `同步失败：${err instanceof Error ? err.message : String(err)}`
            };
        }
        const doc = new DOMParser().parseFromString(html, 'text/html');

        if (!isValidSavedPageDoc(doc, finalUrl)) {
            const redirectedToLogin = /\/login\b/i.test(finalUrl);
            return {
                kind: 'failed',
                reason: redirectedToLogin ? 'not-logged-in' : 'invalid-page',
                message: redirectedToLogin
                    ? '当前未登录 MissAV，请登录后再同步收藏'
                    : '未识别到有效的 MissAV 收藏页内容（可能未登录或触发校验）'
            };
        }
        return { kind: 'ok', snapshot: { doc, finalUrl, items: extractSavedItemsFromDoc(doc) } };
    }
}

/**
 * 全量同步 MissAV 收藏页（`/{lang}/saved`）到本地 `missav_saved` 仓库。
 *
 * 抓取管线：
 * 1. 第 1 页解析总页数线索（桌面分页链接 / 移动端「/ N」）后，其余页并发抓取；
 * 2. 无总页数线索时退回 `rel=next` 串行链兜底（页间 60ms）；
 * 3. 遇 429/503 自动降速重试；任一页不可恢复失败立即中止，绝不清空本地数据；
 * 4. 完整抓取后权威替换，并直接发布刚收集的快照（不再回查 IDB）。
 */
export function syncAllMissavSavedPages(
    onProgress?: (progress: MissavSavedSyncProgress) => void,
    options?: MissavSavedSyncOptions
): Promise<MissavSavedSyncResult> {
    if (fullSyncInFlight) {
        return Promise.resolve({ ok: false, reason: 'busy', message: '正在同步 MissAV 收藏，请稍候' });
    }
    const runSync = async (): Promise<MissavSavedSyncResult> => {
        const startUrl = buildMissavSavedUrl(window.location.origin, window.location.pathname);
        const collectedBySlug = new Map<string, MissavSavedItemInput>();
        const abortController = new AbortController();
        const { signal } = abortController;
        const retryDelayMs = Math.max(0, options?.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS);
        const serialDelayMs = Math.max(0, options?.serialDelayMs ?? SERIAL_FETCH_DELAY_MS);
        const visited = new Set<string>([startUrl]);

        let fatal: MissavSavedSyncFailure | null = null;
        const failFatal = (reason: MissavSavedSyncFailure['reason'], message: string): void => {
            if (!fatal) fatal = { ok: false, reason, message };
            abortController.abort();
        };
        const mergeSnapshot = (snapshot: MissavSavedPageSnapshot): void => {
            for (const item of snapshot.items) collectedBySlug.set(item.slug, item);
        };

        // 第 1 页：串行抓取以确定总页数线索
        const firstOutcome = await fetchSavedPageSnapshot(startUrl, signal, retryDelayMs, () => undefined);
        if (firstOutcome.kind === 'failed') {
            return { ok: false, reason: firstOutcome.reason, message: firstOutcome.message };
        }
        if (firstOutcome.kind === 'aborted') {
            return { ok: false, reason: 'network', message: '同步失败：请求已中止' };
        }

        const first = firstOutcome.snapshot;
        mergeSnapshot(first);
        let pages = 1;
        let nextUrl: string | null = null;
        const maxPage = extractSavedMaxPage(first.doc, first.finalUrl);
        const firstNextUrl = findSavedNextPageUrl(first.doc, first.finalUrl);
        onProgress?.({ page: 1, totalPages: maxPage ?? undefined, collected: collectedBySlug.size });

        if (maxPage !== null && maxPage >= 2 && first.items.length > 0) {
            // 快速并发路径：2..maxPage 由 worker 池消费
            let activeLimit = Math.max(
                1,
                Math.min(options?.concurrency ?? SAVED_FETCH_CONCURRENCY, maxPage - 1)
            );
            const pendingPages: number[] = [];
            for (let pageNum = 2; pageNum <= maxPage; pageNum++) pendingPages.push(pageNum);
            let completedPages = 1;
            // 用可变容器承接 worker 内赋值，避免闭包赋值导致外部控制流被窄化为 never
            const tailState: { last: MissavSavedPageSnapshot | null } = { last: null };
            const active = new Set<Promise<void>>();

            const fetchPage = async (pageNum: number): Promise<void> => {
                const target = new URL(first.finalUrl);
                target.searchParams.set('page', String(pageNum));
                const outcome = await fetchSavedPageSnapshot(target.href, signal, retryDelayMs, () => {
                    // 命中限流：剩余并发上限动态降到 2，已在途请求自然收敛
                    activeLimit = Math.min(activeLimit, RATE_LIMIT_CONCURRENCY);
                });
                if (outcome.kind === 'aborted') return;
                if (outcome.kind === 'failed') {
                    failFatal(outcome.reason, outcome.message);
                    return;
                }
                mergeSnapshot(outcome.snapshot);
                completedPages++;
                if (pageNum === maxPage) tailState.last = outcome.snapshot;
                onProgress?.({ page: completedPages, totalPages: maxPage, collected: collectedBySlug.size });
            };

            while (!fatal && (pendingPages.length > 0 || active.size > 0)) {
                while (!fatal && pendingPages.length > 0 && active.size < activeLimit) {
                    const pageNum = pendingPages.shift();
                    if (pageNum === undefined) break;
                    const tracked: Promise<void> = fetchPage(pageNum)
                        .catch((err: unknown) => {
                            failFatal(
                                'network',
                                `同步失败：${err instanceof Error ? err.message : String(err)}`
                            );
                        })
                        .finally(() => {
                            active.delete(tracked);
                        });
                    active.add(tracked);
                }
                if (active.size === 0) break;
                await Promise.race(active);
            }
            await Promise.all(Array.from(active));
            if (fatal) return fatal;

            pages = completedPages;
            const lastSnapshot = tailState.last;
            // 末页仍给出下一页（同步期间新增收藏 / 分页器未展示末页）时串行补齐
            if (lastSnapshot && maxPage < MAX_SAVED_PAGES && lastSnapshot.items.length > 0) {
                nextUrl = findSavedNextPageUrl(lastSnapshot.doc, lastSnapshot.finalUrl);
            }
        } else if (maxPage === null && first.items.length > 0) {
            // 串行兜底路径：沿用 rel=next 链（页间 60ms 节流）
            nextUrl = firstNextUrl;
        }

        while (nextUrl && pages < MAX_SAVED_PAGES) {
            if (visited.has(nextUrl)) break;
            visited.add(nextUrl);

            await abortableDelay(serialDelayMs, signal);
            const outcome = await fetchSavedPageSnapshot(nextUrl, signal, retryDelayMs, () => undefined);
            if (outcome.kind === 'aborted') break;
            if (outcome.kind === 'failed') {
                failFatal(outcome.reason, outcome.message);
                return fatal ?? { ok: false, reason: outcome.reason, message: outcome.message };
            }
            mergeSnapshot(outcome.snapshot);
            pages++;
            onProgress?.({ page: pages, totalPages: maxPage ?? undefined, collected: collectedBySlug.size });
            nextUrl =
                outcome.snapshot.items.length > 0
                    ? findSavedNextPageUrl(outcome.snapshot.doc, outcome.snapshot.finalUrl)
                    : null;
        }

        const allItems = Array.from(collectedBySlug.values());
        const { written, deleted } = await replaceMissavSaved(allItems);
        broadcastMissavSavedEvent({ type: 'saved-full-sync', count: written });
        try {
            // 直接发布刚替换的快照，省去一次 IDB 全表回读
            await publishMissavSavedSnapshot(allItems);
        } catch (err: unknown) {
            logWarn(
                '发布 MissAV 收藏镜像失败（本地同步结果不受影响）',
                err instanceof Error ? err.message : String(err)
            );
        }
        return { ok: true, total: written, pages, deleted };
    };

    // 兜底：任何未预料的异常（IDB 写入失败、异常 URL、进度回调抛错等）都以失败结果返回，
    // 保证 syncAllMissavSavedPages 永不 reject（菜单侧以 void 调用，避免未处理 rejection）。
    const run = async (): Promise<MissavSavedSyncResult> => {
        try {
            return await runSync();
        } catch (err: unknown) {
            return {
                ok: false,
                reason: 'network',
                message: `同步失败：${err instanceof Error ? err.message : String(err)}`
            };
        }
    };

    fullSyncInFlight = run().finally(() => {
        fullSyncInFlight = null;
    });
    return fullSyncInFlight;
}

/**
 * 在用户正在浏览 MissAV 收藏页（`/{lang}/saved`）时自动将当前页条目校对到本地库。
 * - 若当前为第 1 页且无后续分页，执行权威替换（顺带清理已取消的条目）；
 * - 否则做增量 upsert（零额外网络请求）。
 */
export async function reconcileCurrentSavedPage(): Promise<void> {
    if (!isMissavSavedPage(window.location.pathname)) return;
    if (!isValidSavedPageDoc(document, window.location.href)) return;

    const items = extractSavedItemsFromDoc(document);
    const searchParams = new URLSearchParams(window.location.search);
    const pageNum = Number(searchParams.get('page') || '1');
    const nextUrl = findSavedNextPageUrl(document, window.location.href);

    if (pageNum === 1 && !nextUrl) {
        const { written } = await replaceMissavSaved(items);
        broadcastMissavSavedEvent({ type: 'saved-full-sync', count: written });
        scheduleMissavSavedPublish();
        return;
    }

    if (items.length > 0) {
        await upsertMissavSaved(items);
        broadcastMissavSavedEvent({ type: 'saved-full-sync', count: items.length });
        scheduleMissavSavedPublish();
    }
}

/**
 * 监听详情页（含 iframe 预览弹窗）原生收藏按钮状态变化：
 * - 初次检测到按钮处于已收藏态（`text-primary`）立即补录到本地并广播；
 * - 用户点击按钮后检测到状态切换（`true ↔ false`）立即增量写入/删除并广播，
 *   让父窗口列表卡片与同源标签页实时同步；
 * - 未点击时即使读到 `false` 也不盲目删除本地数据，避免未登录会话误清空记录。
 */
export function observeDetailSaveButton(
    supervisor: TaskSupervisor,
    onLocalChange?: (slug: string, saved: boolean) => void
): void {
    const slug = extractMissavSlug(window.location.pathname);
    if (!slug) return;
    const carNum = normalizeCarNum(slug, 'path');

    let observedBtn: HTMLButtonElement | null = null;
    let lastKnownState: boolean | null = null;
    let lastClickAt = 0;

    const commitState = async (nextState: boolean, fromClick: boolean): Promise<void> => {
        if (nextState) {
            await upsertMissavSaved([{ slug, carNum }]);
            broadcastMissavSavedEvent({ type: 'saved-upsert', slug, carNum });
            onLocalChange?.(slug, true);
            scheduleMissavSavedPublish();
        } else if (fromClick) {
            await deleteMissavSaved([slug]);
            broadcastMissavSavedEvent({ type: 'saved-delete', slug });
            onLocalChange?.(slug, false);
            scheduleMissavSavedPublish();
        }
    };

    const syncFromButton = (btn: HTMLButtonElement): void => {
        const current = readDetailSaveButtonState(btn);
        if (current === null) return;
        const fromClick = Date.now() - lastClickAt <= 5000;
        if (lastKnownState === null) {
            lastKnownState = current;
            if (current) {
                void commitState(true, fromClick);
            }
            return;
        }
        if (current === lastKnownState) return;
        lastKnownState = current;
        void commitState(current, fromClick);
    };

    const attachButton = (btn: HTMLButtonElement): void => {
        if (observedBtn === btn) return;
        observedBtn = btn;
        supervisor.addEventListener(
            btn,
            'click',
            () => {
                lastClickAt = Date.now();
                // Alpine 在点击微任务中切换 class/x-show，双时机读取兜底
                supervisor.setTimeout(() => syncFromButton(btn), 30);
                supervisor.setTimeout(() => syncFromButton(btn), 300);
            },
            { capture: true }
        );
        supervisor.observe(
            btn,
            () => {
                syncFromButton(btn);
            },
            {
                attributes: true,
                attributeFilter: ['class', 'style'],
                subtree: true
            }
        );
        syncFromButton(btn);
        // 等待 Alpine 异步 hydration 完成后再补读一次
        supervisor.setTimeout(() => syncFromButton(btn), 600);
    };

    const existing = findDetailSaveButton(document);
    if (existing) {
        attachButton(existing);
        return;
    }

    const bodyObserver = supervisor.observe(
        document.body,
        () => {
            const found = findDetailSaveButton(document);
            if (found) {
                bodyObserver.disconnect();
                attachButton(found);
            }
        },
        { childList: true, subtree: true }
    );
}
