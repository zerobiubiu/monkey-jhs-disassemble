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
    getAllMissavSavedRecords,
    replaceMissavSaved,
    upsertMissavSaved,
    type MissavSavedItemInput
} from '@plugins/car-status-sync/missav-saved-db';
import {
    MAX_SAVED_PAGES,
    extractSavedItemsFromDoc,
    extractSavedMaxPage,
    findSavedNextPageUrl,
    isValidSavedPageDoc
} from '@plugins/car-status-sync/missav-saved-parse';
import { createLogger } from '@plugins/car-status-sync/car-status-logger';
import {
    flushScheduledMissavSavedPublish,
    publishMissavSavedSnapshot,
    scheduleMissavSavedPublish
} from '@plugins/car-status-sync/missav-saved-protocol';

export {
    MAX_SAVED_PAGES,
    extractSavedItemsFromDoc,
    extractSavedMaxPage,
    findSavedNextPageUrl,
    isValidSavedPageDoc
};

/** 同源跨帧 / 跨标签页广播频道名（连接列表父页与 iframe 详情弹窗）。 */
export const MISSAV_SAVED_CHANNEL_NAME = 'jhs-missav-saved-sync';

/** 收藏页默认并发度：严格串行（并发 1），最大程度降低 Cloudflare 限流/403 拦截风险。 */
const SAVED_FETCH_CONCURRENCY = 1;

/** 命中限流（429/503）后保持的并发上限（严格串行）。 */
const RATE_LIMIT_CONCURRENCY = 1;

/** 单页遇限流时的最大重试次数。 */
const RETRY_LIMIT = 2;

/** 单页限流重试的默认退避基数（毫秒，线性退避 2.0s / 4.0s）。 */
const DEFAULT_RETRY_DELAY_MS = 2000;

/** 相邻两次分页请求的最小启动间隔（毫秒，严格串行下稳定 ≤ 1 req/s）。 */
const DEFAULT_REQUEST_GAP_MS = 1000;

/** 命中限流（429/503）后最小发包间隔 / 串行兜底间隔的下限（毫秒）。 */
const RATE_LIMIT_REQUEST_GAP_MS = 1500;

/** 串行兜底抓取时的页间节流间隔（毫秒，与主循环最小间隔对齐）。 */
const SERIAL_FETCH_DELAY_MS = 1000;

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
    /** 抓取并发上限（默认 1 严格串行；显式传入 >1 时遇 429/503 仍会自动降至 1）。 */
    concurrency?: number;
    /** 限流重试退避基数（毫秒，默认 2000）。 */
    retryDelayMs?: number;
    /** 相邻两次分页请求的最小启动间隔（毫秒，默认 1000）。 */
    requestGapMs?: number;
    /** 串行兜底每页之间的节流间隔（毫秒，默认 1000）。 */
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
    onRateLimited: () => void,
    pageLabel?: string
): Promise<MissavSavedPageOutcome> {
    const prefix = pageLabel ?? '';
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
                    message: `${prefix}请求收藏页失败（HTTP ${resp.status}）`
                };
            }
            await abortableDelay(retryDelayMs * (attempt + 1), signal);
            if (signal.aborted) return { kind: 'aborted' };
            continue;
        }

        if (!resp.ok) {
            const cfMitigated = resp.headers?.get?.('cf-mitigated')?.trim() || '';
            if (resp.status === 403 && cfMitigated) {
                return {
                    kind: 'failed',
                    reason: 'http-error',
                    message: `${prefix}触发站点安全校验（HTTP 403，${cfMitigated}），已中止同步以保护本地记录；请刷新页面通过校验后重试，或手动翻页自动补录`
                };
            }
            return {
                kind: 'failed',
                reason: 'http-error',
                message: `${prefix}请求收藏页失败（HTTP ${resp.status}）`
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
 * 1. 第 1 页解析总页数线索（桌面分页链接 / 移动端「/ N」）后，其余页默认严格串行抓取（并发 1，相邻请求启动间隔 1000ms）；
 * 2. 无总页数线索时沿用 `rel=next` 串行链兜底（默认页间 1000ms）；
 * 3. 遇 429/503 保持串行、拉大请求间隔（至少 1500ms，受 `retryDelayMs` 封顶）并退避重试；遇 403 `cf-mitigated` 安全校验或任一页不可恢复失败立即带页码中止，绝不绕过校验或清空本地数据；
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
        const pagesByNum = new Map<number, MissavSavedItemInput[]>();
        const tailPages: MissavSavedItemInput[][] = [];
        let collectedCount = 0;
        const collectedSlugs = new Set<string>();
        const abortController = new AbortController();
        const { signal } = abortController;
        const retryDelayMs = Math.max(0, options?.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS);
        const serialDelayMs = Math.max(0, options?.serialDelayMs ?? SERIAL_FETCH_DELAY_MS);
        let activeGapMs = Math.max(0, options?.requestGapMs ?? DEFAULT_REQUEST_GAP_MS);
        let activeSerialDelayMs = serialDelayMs;
        let activeLimit = Math.max(1, options?.concurrency ?? SAVED_FETCH_CONCURRENCY);
        const visited = new Set<string>([startUrl]);

        const onRateLimited = (): void => {
            // 命中限流：剩余并发上限立即降为 1 串行，并拉大后续请求间隔
            activeLimit = Math.min(activeLimit, RATE_LIMIT_CONCURRENCY);
            const backoffGapMs = Math.min(retryDelayMs, RATE_LIMIT_REQUEST_GAP_MS);
            activeGapMs = Math.max(activeGapMs, backoffGapMs);
            activeSerialDelayMs = Math.max(activeSerialDelayMs, backoffGapMs);
        };

        let fatal: MissavSavedSyncFailure | null = null;
        const failFatal = (reason: MissavSavedSyncFailure['reason'], message: string): void => {
            if (!fatal) fatal = { ok: false, reason, message };
            abortController.abort();
        };
        const recordPageSnapshot = (snapshot: MissavSavedPageSnapshot, pageNum?: number): void => {
            if (pageNum !== undefined) {
                pagesByNum.set(pageNum, snapshot.items);
            } else {
                tailPages.push(snapshot.items);
            }
            for (const item of snapshot.items) {
                if (!collectedSlugs.has(item.slug)) {
                    collectedSlugs.add(item.slug);
                    collectedCount++;
                }
            }
        };

        // 第 1 页：串行抓取以确定总页数线索
        const firstOutcome = await fetchSavedPageSnapshot(
            startUrl,
            signal,
            retryDelayMs,
            onRateLimited,
            '第 1 页'
        );
        if (firstOutcome.kind === 'failed') {
            return { ok: false, reason: firstOutcome.reason, message: firstOutcome.message };
        }
        if (firstOutcome.kind === 'aborted') {
            return { ok: false, reason: 'network', message: '同步失败：请求已中止' };
        }

        const first = firstOutcome.snapshot;
        // 空第 1 页保护：本地已有记录时拒绝把 0 条当作权威全量结果（防站方改版或软风控误清库）
        if (first.items.length === 0) {
            const existing = await getAllMissavSavedRecords();
            if (existing.length > 0) {
                return {
                    ok: false,
                    reason: 'invalid-page',
                    message:
                        '第 1 页未识别到任何收藏卡片，已中止同步以保护本地记录（若确已全部取消收藏，请在详情页逐条取消）'
                };
            }
        }
        recordPageSnapshot(first, 1);
        let pages = 1;
        let nextUrl: string | null = null;
        const maxPage = extractSavedMaxPage(first.doc, first.finalUrl);
        const firstNextUrl = findSavedNextPageUrl(first.doc, first.finalUrl);
        onProgress?.({ page: 1, totalPages: maxPage ?? undefined, collected: collectedCount });

        if (maxPage !== null && maxPage >= 2 && first.items.length > 0) {
            // 有界 worker 池：默认严格串行（并发 1）且严格控制相邻请求启动最小间隔
            activeLimit = Math.max(1, Math.min(activeLimit, maxPage - 1));
            let nextLaunchAt = activeGapMs > 0 ? Date.now() + activeGapMs : 0;
            const pendingPages: number[] = [];
            for (let pageNum = 2; pageNum <= maxPage; pageNum++) pendingPages.push(pageNum);
            let completedPages = 1;
            // 用可变容器承接 worker 内赋值，避免闭包赋值导致外部控制流被窄化为 never
            const tailState: { last: MissavSavedPageSnapshot | null } = { last: null };
            const active = new Set<Promise<void>>();

            const fetchPage = async (pageNum: number): Promise<void> => {
                const target = new URL(first.finalUrl);
                target.searchParams.set('page', String(pageNum));
                const outcome = await fetchSavedPageSnapshot(
                    target.href,
                    signal,
                    retryDelayMs,
                    onRateLimited,
                    `第 ${pageNum} 页`
                );
                if (outcome.kind === 'aborted') return;
                if (outcome.kind === 'failed') {
                    failFatal(outcome.reason, outcome.message);
                    return;
                }
                if (pageNum < maxPage && outcome.snapshot.items.length === 0) {
                    failFatal(
                        'invalid-page',
                        `第 ${pageNum} 页未识别到收藏卡片，已中止同步以保护本地记录`
                    );
                    return;
                }
                recordPageSnapshot(outcome.snapshot, pageNum);
                completedPages++;
                if (pageNum === maxPage) tailState.last = outcome.snapshot;
                onProgress?.({ page: completedPages, totalPages: maxPage, collected: collectedCount });
            };

            while (!fatal && (pendingPages.length > 0 || active.size > 0)) {
                while (!fatal && pendingPages.length > 0 && active.size < activeLimit) {
                    const waitMs = nextLaunchAt - Date.now();
                    if (waitMs > 0) {
                        await abortableDelay(waitMs, signal);
                        if (fatal || signal.aborted) break;
                    }
                    // 等待期间可能因限流降速或他路补位而达到并发上限，重新核对
                    if (active.size >= activeLimit) break;
                    const pageNum = pendingPages.shift();
                    if (pageNum === undefined) break;
                    nextLaunchAt = activeGapMs > 0 ? Date.now() + activeGapMs : 0;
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
            // 串行兜底路径：沿用 rel=next 链（默认页间 1000ms 节流）
            nextUrl = firstNextUrl;
        }

        while (nextUrl && pages < MAX_SAVED_PAGES) {
            if (visited.has(nextUrl)) break;
            visited.add(nextUrl);

            await abortableDelay(activeSerialDelayMs, signal);
            const outcome = await fetchSavedPageSnapshot(
                nextUrl,
                signal,
                retryDelayMs,
                onRateLimited,
                `第 ${pages + 1} 页`
            );
            if (outcome.kind === 'aborted') break;
            if (outcome.kind === 'failed') {
                failFatal(outcome.reason, outcome.message);
                return fatal ?? { ok: false, reason: outcome.reason, message: outcome.message };
            }
            const tailNextUrl = findSavedNextPageUrl(outcome.snapshot.doc, outcome.snapshot.finalUrl);
            if (outcome.snapshot.items.length === 0 && tailNextUrl !== null) {
                failFatal(
                    'invalid-page',
                    `第 ${pages + 1} 页未识别到收藏卡片，已中止同步以保护本地记录`
                );
                return (
                    fatal ?? {
                        ok: false,
                        reason: 'invalid-page',
                        message: `第 ${pages + 1} 页未识别到收藏卡片，已中止同步以保护本地记录`
                    }
                );
            }
            recordPageSnapshot(outcome.snapshot);
            pages++;
            onProgress?.({ page: pages, totalPages: maxPage ?? undefined, collected: collectedCount });
            nextUrl = outcome.snapshot.items.length > 0 ? tailNextUrl : null;
        }

        // 按页码升序 + 页内 DOM 顺序展平并赋予连续序号，避免并发完成顺序打乱收藏页排列。
        const orderedBySlug = new Map<string, MissavSavedItemInput>();
        const sortedPageNums = Array.from(pagesByNum.keys()).sort((a, b) => a - b);
        const appendInOrder = (items: MissavSavedItemInput[]): void => {
            for (const item of items) {
                if (orderedBySlug.has(item.slug)) continue;
                orderedBySlug.set(item.slug, { ...item, order: orderedBySlug.size });
            }
        };
        for (const pageNum of sortedPageNums) {
            appendInOrder(pagesByNum.get(pageNum) ?? []);
        }
        for (const items of tailPages) {
            appendInOrder(items);
        }
        const allItems = Array.from(orderedBySlug.values());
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
 * 在用户正在浏览 MissAV 收藏页（`/{lang}/saved`）时将当前页条目增量校对到本地库。
 *
 * 被动浏览永不执行 `replaceMissavSaved` 权威清空/截断：分页缺失、SVG 箭头改版或
 * 尚未水合完成时，替换语义会把多页收藏误裁成第 1 页甚至清空整库。
 * 取消收藏由详情页点击监听实时删除，或由手动「同步 MissAV 自身收藏」全量对账。
 */
export async function reconcileCurrentSavedPage(): Promise<void> {
    if (!isMissavSavedPage(window.location.pathname)) return;
    if (!isValidSavedPageDoc(document, window.location.href)) return;

    try {
        const items = extractSavedItemsFromDoc(document);
        if (items.length === 0) return;
        await upsertMissavSaved(items);
        broadcastMissavSavedEvent({ type: 'saved-full-sync', count: items.length });
        scheduleMissavSavedPublish();
    } catch (err: unknown) {
        logWarn(
            '浏览收藏页自动校对失败（本地收藏不受影响）',
            err instanceof Error ? err.message : String(err)
        );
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
        try {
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
        } catch (err: unknown) {
            logWarn(
                '更新本地收藏状态失败',
                err instanceof Error ? err.message : String(err)
            );
        }
    };

    const syncFromButton = (btn: HTMLButtonElement): void => {
        if (!btn.isConnected) {
            const replacement = findDetailSaveButton(document);
            if (replacement && replacement !== btn) {
                attachButton(replacement);
            }
            return;
        }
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

    supervisor.signal.addEventListener(
        'abort',
        () => {
            flushScheduledMissavSavedPublish();
        },
        { once: true }
    );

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
