/**
 * MissAV 路径判定 —— 站点级路径事实的**共享实现**（doc/47）。
 *
 * 背景：`isVideoDetailPath` 原住在 `plugins/missav-status-filter/mstf-collect.ts`，
 * 而 `plugins/missav-auto-page` 也要用它 → 形成一条跨插件内部 import。
 * 该函数只依赖 pathname（无 DOM、无状态、无插件概念），属站点级共享事实，
 * 归入 `core/util/site/`，供两个 missav 插件共同引用。
 *
 * 与 DOM 判定 `isVideoPage()`（`#sprite-plyr`，在 car-status-sync/missav-renderer）
 * **不可互相替代**：DOM 版在 handle 执行时（document-idle）可能因播放器延迟渲染
 * 误判 false，URL 版无时序问题但泛化更宽（只看末段形态）。
 */

/**
 * 集合/列表页路径段：出现这些段说明当前页是索引页而非单个视频条目
 * （`/cn/playlists/abc-123` 的末段同样形似番号，必须整段排除）。
 */
const MISSAV_LIST_SEGMENTS = [
    'search',
    'playlists',
    'genres',
    'makers',
    'directors',
    'labels',
    'series',
    'actresses',
    'saved'
] as const;

/** 番号末段形态：至少两段连字符分隔（mkmp-745 / fc2-ppv-4955762 / abc-123-456）。 */
const VIDEO_SLUG_SHAPE = /^[a-z0-9]+(?:-[a-z0-9]+)+$/i;

/**
 * 判断 URL 是否为 MissAV 视频详情页（pathname 末段为番号，如 `/cn/mkmp-745`）。
 *
 * 两条硬约束（分类页曾被误判为详情页，导致筛选栏与自动翻页整体跳过）：
 * 1. 含集合/列表路径段（`/search/`、`/playlists/`、`/saved/` 等）→ 直接排除；
 * 2. 末段必须**同时含数字与字母** —— `/dm278/cn/chinese-subtitle`、
 *    `/dm301/cn/today-hot` 这类导航段只有字母，不是番号。
 *
 * @param path pathname（如 `/cn/mkmp-745`、`/cn/new`、`/cn/search/mkmp-745`）
 * @returns 是否为视频详情页
 */
export function isVideoDetailPath(path: string): boolean {
    const clean = (path || '').split(/[?#]/, 1)[0] || '';
    const lower = clean.toLowerCase();
    for (const segment of MISSAV_LIST_SEGMENTS) {
        if (lower.includes(`/${segment}/`)) return false;
    }
    const last = clean.split('/').filter(Boolean).pop() || '';
    if (!VIDEO_SLUG_SHAPE.test(last)) return false;
    return /\d/.test(last) && /[a-z]/i.test(last);
}

/** 不可当作视频 slug 的协议（`javascript:;` 曾让卡片身份被固化成垃圾键）。 */
const NON_PATH_PROTOCOL = /^(?:javascript|data|blob|mailto|about|tel):/i;

/** 合法 slug 形态：小写字母/数字开头，仅含 `[a-z0-9_-]`。 */
const SLUG_SHAPE = /^[a-z0-9][a-z0-9_-]*$/;

/** 站点静态路径段（非视频条目），防止把导航页/分类页误认为视频。 */
const NON_VIDEO_SEGMENTS: Record<string, true> = {
    saved: true,
    cn: true,
    en: true,
    ja: true,
    ko: true,
    ms: true,
    th: true,
    de: true,
    fr: true,
    vi: true,
    id: true,
    zh: true,
    tw: true,
    search: true,
    actress: true,
    actresses: true,
    maker: true,
    makers: true,
    genre: true,
    genres: true,
    tag: true,
    tags: true,
    new: true,
    popular: true,
    release: true,
    login: true,
    signup: true
};

/**
 * 提取 MissAV 视频条目的规范化 slug（保留变体后缀，如 `royd-380-uncensored-leak`）。
 *
 * 与 `normalizeCarNum(..., 'path')` 的区别：
 * - `normalizeCarNum(..., 'path')` 用于匹配 JavDB 番号（去变体后缀、大写）；
 * - `extractMissavSlug` 用于区分 MissAV 同一番号的不同视频条目（有码 / 无码流出 / 中文字幕），
 *   作为 MissAV 原生收藏状态的精确主键。
 *
 * 严格拒收：空串、`#` 锚点、`javascript:` / `data:` / `blob:` / `mailto:` / `about:` / `tel:`
 * 协议，以及含 `:`、`;`、空白或站点静态路径段的值（如 Alpine 未水合前的 `href="javascript:;"`）。
 *
 * @param raw 卡片 `a[alt]`、链接 `href` 或页面 `location.pathname`
 * @returns 小写 slug；无法提取时返回空串
 */
export function extractMissavSlug(raw: string | null | undefined): string {
    if (!raw) return '';
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) return '';
    if (NON_PATH_PROTOCOL.test(trimmed)) return '';
    let pathname: string;
    if (/^https?:\/\//i.test(trimmed)) {
        try {
            pathname = new URL(trimmed).pathname;
        } catch {
            pathname = trimmed.split(/[?#]/, 1)[0] || '';
        }
    } else {
        pathname = trimmed.split(/[?#]/, 1)[0] || '';
    }
    const last = (pathname.split('/').filter(Boolean).pop() || '').trim().toLowerCase();
    if (pathname.toLowerCase().includes('/search/')) return '';
    if (!last || !SLUG_SHAPE.test(last) || NON_VIDEO_SEGMENTS[last] === true) return '';
    // 视频条目 slug 必含数字（mkmp-745 / fc2-ppv-4955762）；纯字母段是导航/分类页。
    if (!/\d/.test(last) || !/[a-z]/.test(last)) return '';
    return last;
}

/** MissAV 语言前缀段（实测 `/cn/saved`、`/en/saved`、`/ja/saved` 等）。 */
const MISSAV_LANG_SEGMENT = /^(cn|en|ja|ko|ms|th|de|fr|vi|id|zh|tw)$/i;

/**
 * 判定路径是否为 MissAV「我的影片收藏」页面（兼容 `/cn/saved`、`/saved`、`/dm123/cn/saved`）。
 *
 * @param path pathname（如 `/cn/saved`）
 * @returns 是否收藏页
 */
export function isMissavSavedPage(path: string): boolean {
    const clean = (path || '').split(/[?#]/, 1)[0] || '';
    const segments = clean.split('/').filter(Boolean);
    if (segments.length === 0) return false;
    return segments[segments.length - 1].toLowerCase() === 'saved';
}

/**
 * 基于当前站点 origin 与 pathname 语言前缀构造 MissAV 收藏页绝对 URL。
 *
 * @param origin 当前站点 origin（如 `https://missav.ws`）
 * @param pathname 当前页面 pathname（如 `/dm539/cn/new` → 识别 `/cn`）
 * @returns 收藏页绝对 URL（如 `https://missav.ws/cn/saved`）
 */
export function buildMissavSavedUrl(origin: string, pathname: string): string {
    const base = origin.replace(/\/+$/, '');
    const segments = (pathname || '').split(/[?#]/, 1)[0].split('/').filter(Boolean);
    const lang = segments.find((seg) => MISSAV_LANG_SEGMENT.test(seg))?.toLowerCase() ?? 'cn';
    return `${base}/${lang}/saved`;
}