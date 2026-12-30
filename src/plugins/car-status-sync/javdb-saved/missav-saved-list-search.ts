/**
 * JavDB 按番号搜索客户端与 HTML 解析纯函数。
 *
 * 数据通道：同源单次 `fetch('/search?q=<番号>&f=all', { credentials: 'include' })`。
 * 不复用 `fetchJavdbPageHtml` 的内置 400ms/800ms 3 次快重试——遇 429 时立即把控制权交回
 * 队列限流器按 `Retry-After` / 指数退避处理，避免瞬间连发放大风控。
 *
 * 2026-12-30 实测：
 * - App API `jdforrepam.com` 的 `/api/v2/search` 与 `/api/v2/movies/search` 存在，但未带 JWT 时返回
 *   `JWTVerificationError: 请登录帐号`；未取得有效登录态响应体前不盲猜字段名。
 * - 网页端 `/search?q=SSIS-001&f=all` 免 App 登录直返 HTTP 200 与标准影片卡片 HTML；
 *   未命中返回 HTTP 200 与空状态占位区。
 */

import { normalizeCarNum } from '@kernel/car-num';
import { siteSelector } from '@platform/site/selectors';
import { sanitizeUrl } from '@platform/ui/jsx-to-string';

/** 评分星级槽位状态（避免存储/注入原始 HTML）。 */
export type JavdbStarState = 'full' | 'half' | 'gray';

/** 卡片底部安全标签元数据。 */
export interface JavdbCardTag {
    text: string;
    className: string;
}

/** 供本地「MissAV 收藏清单」卡片渲染与缓存的 JavDB 影片结构。 */
export interface JavdbListMovie {
    id: string;
    href: string;
    carNum: string;
    title: string;
    coverUrl: string;
    scoreText: string;
    stars: JavdbStarState[];
    releaseDate: string;
    playableText: string;
    playableClass: string;
    tags: JavdbCardTag[];
}

/** 按番号查询 JavDB 的判别结果。 */
export type JavdbSearchOutcome =
    | { status: 'hit'; movie: JavdbListMovie }
    | { status: 'miss' }
    | { status: 'rate-limited'; retryAfterMs?: number; reason: string }
    | { status: 'blocked'; reason: string }
    | { status: 'error'; reason: string };

const ALLOWED_TAG_CLASSES: Readonly<Record<string, true>> = {
    tag: true,
    'is-warning': true,
    'is-success': true,
    'is-info': true,
    'is-danger': true,
    'is-primary': true,
    'is-link': true,
    'is-light': true,
    'is-dark': true
};

const ALLOWED_PLAYABLE_CLASSES: Readonly<Record<string, true>> = {
    cnsub: true,
    playable: true
};

/** 从 `href` 提取安全的站内 `/v/<id>` 相对路径与影片 id。 */
function extractMovieLink(rawHref: string | null): { id: string; href: string } | null {
    if (!rawHref) return null;
    const trimmed = rawHref.trim();
    const match = /^\/v\/([A-Za-z0-9_-]+)(?:[?#].*)?$/.exec(trimmed);
    if (!match) return null;
    return { id: match[1], href: `/v/${match[1]}` };
}

/** 仅允许安全的 http(s) 封面图 URL。 */
function sanitizeCoverUrl(rawSrc: string | null): string {
    if (!rawSrc) return '';
    const trimmed = rawSrc.trim();
    if (!trimmed) return '';
    try {
        const parsed = new URL(trimmed, 'https://javdb.com');
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
        return sanitizeUrl(parsed.href);
    } catch {
        return '';
    }
}

/** 清洗标签 className，只保留 Bulma 已知安全令牌。 */
function sanitizeTagClasses(el: Element): string {
    const tokens = Array.from(el.classList).filter((cls) => ALLOWED_TAG_CLASSES[cls] === true);
    if (!tokens.includes('tag')) tokens.unshift('tag');
    return tokens.join(' ');
}

/** 提取卡片评分星级与文案。 */
function extractScore(item: Element): { stars: JavdbStarState[]; scoreText: string } {
    const scoreBox = item.querySelector(siteSelector('listScore'));
    if (!scoreBox) return { stars: [], scoreText: '' };

    const scoreStarsSel = siteSelector('listScoreStars');
    const stars: JavdbStarState[] = [];
    scoreBox.querySelectorAll(`${scoreStarsSel} i`).forEach((icon) => {
        if (icon.classList.contains('gray')) {
            stars.push('gray');
        } else if (
            icon.classList.contains('half') ||
            icon.classList.contains('icon-star-half') ||
            icon.classList.contains('icon-star-half-empty')
        ) {
            stars.push('half');
        } else {
            stars.push('full');
        }
    });

    const valueEl = scoreBox.querySelector('.value');
    let scoreText = '';
    if (valueEl) {
        const clone = valueEl.cloneNode(true) as Element;
        clone.querySelectorAll(scoreStarsSel).forEach((el) => el.remove());
        scoreText = (clone.textContent ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    }
    return { stars, scoreText };
}

/** 提取卡片标题（剥离前置番号 `<strong>` 及扩展注入的复制按钮等节点）。 */
function extractTitle(item: Element): string {
    const titleEl = item.querySelector(siteSelector('listTitle'));
    if (!titleEl) return '';
    const clone = titleEl.cloneNode(true) as Element;
    clone.querySelectorAll('strong, button, [class*="jhs-"]').forEach((el) => el.remove());
    return (clone.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** 解析单个列表卡片；缺少 `/v/<id>` 或番号时返回 null（自动排除扩展注入标签）。 */
export function parseMovieItem(item: Element): JavdbListMovie | null {
    const anchor = item.querySelector<HTMLAnchorElement>('a.box[href]');
    const link = extractMovieLink(anchor?.getAttribute('href') ?? null);
    if (!link) return null;

    const rawCode = item.querySelector(siteSelector('listTitleStrong'))?.textContent?.trim() ?? '';
    const carNum = normalizeCarNum(rawCode, 'upper');
    if (!carNum) return null;

    const img = item.querySelector<HTMLImageElement>(siteSelector('listCoverImg'));
    const coverSrc = img?.getAttribute('data-src') || img?.getAttribute('src') || '';
    const coverUrl = sanitizeCoverUrl(coverSrc);

    const playableEl = item.querySelector(`${siteSelector('listCover')} .tag-can-play`);
    const playableText = (playableEl?.textContent ?? '').trim();
    const playableClass = playableEl
        ? Array.from(playableEl.classList)
              .filter((cls) => ALLOWED_PLAYABLE_CLASSES[cls] === true)
              .join(' ')
        : '';

    const { stars, scoreText } = extractScore(item);
    const releaseDate = (item.querySelector(siteSelector('listMeta'))?.textContent ?? '')
        .replace(/\s+/g, ' ')
        .trim();

    const tags: JavdbCardTag[] = [];
    item.querySelectorAll(`${siteSelector('listTags')}:not(.jhs-status-tags) > span.tag`).forEach((tagEl) => {
        if (
            tagEl.classList.contains('status-tag') ||
            tagEl.classList.contains('jhs-javdb-missav-inline-tag')
        ) {
            return;
        }
        const text = (tagEl.textContent ?? '').trim();
        if (!text) return;
        tags.push({ text, className: sanitizeTagClasses(tagEl) });
    });

    return {
        id: link.id,
        href: link.href,
        carNum,
        title: extractTitle(item),
        coverUrl,
        scoreText,
        stars,
        releaseDate,
        playableText,
        playableClass,
        tags
    };
}

/** 为多个精确匹配候选打分：优先带中字磁链/中字可播放/磁链的版本。 */
function candidatePriority(movie: JavdbListMovie): number {
    let score = 0;
    if (movie.tags.some((t) => t.text.includes('中字'))) score += 4;
    if (movie.playableText.includes('中字')) score += 2;
    if (movie.tags.some((t) => t.text.includes('含磁') || t.text.includes('磁鏈'))) score += 1;
    if (movie.scoreText) score += 0.5;
    return score;
}

/**
 * 解析 JavDB `/search?q=<番号>&f=all` HTML 并校验页面有效性：
 * - 有效搜索页必须至少包含列表容器或空状态节点，避免把 HTTP 200 维护/跳转/软风控页误缓存为 `miss`；
 * - 绝不盲取首条：必须满足 `normalizeCarNum(item.carNum, 'upper') === targetUpper`（多命中优先中字版本）。
 */
export function parseJavdbSearchPage(
    html: string,
    targetCarNum: string
): { valid: boolean; movie: JavdbListMovie | null } {
    const targetUpper = normalizeCarNum(targetCarNum, 'upper');
    if (!targetUpper || !html) return { valid: false, movie: null };

    const doc = new DOMParser().parseFromString(html, 'text/html');
    const hasList = doc.querySelector(siteSelector('list')) !== null;
    const hasEmpty = doc.querySelector(siteSelector('emptyMessage')) !== null;
    if (!hasList && !hasEmpty) return { valid: false, movie: null };

    const items = doc.querySelectorAll(siteSelector('listItem'));
    let best: JavdbListMovie | null = null;
    let bestScore = -1;

    for (const item of Array.from(items)) {
        const movie = parseMovieItem(item);
        if (!movie || movie.carNum !== targetUpper) continue;
        const score = candidatePriority(movie);
        if (score > bestScore) {
            best = movie;
            bestScore = score;
        }
    }
    return { valid: true, movie: best };
}

export function parseJavdbSearchResults(html: string, targetCarNum: string): JavdbListMovie | null {
    return parseJavdbSearchPage(html, targetCarNum).movie;
}

/** 构造 JavDB 站内精确搜索页地址。 */
export function buildJavdbSearchUrl(carNum: string): string {
    return `/search?q=${encodeURIComponent(carNum)}&f=all`;
}

/** 解析 HTTP `Retry-After` 响应头（支持秒数或 HTTP 日期），无效或缺失返回 undefined。 */
export function parseRetryAfterMs(raw: string | null | undefined, now: number = Date.now()): number | undefined {
    if (!raw) return undefined;
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
        const seconds = Number(trimmed);
        return Number.isFinite(seconds) && seconds >= 0 ? Math.round(seconds * 1000) : undefined;
    }
    const targetMs = Date.parse(trimmed);
    if (!Number.isFinite(targetMs)) return undefined;
    return Math.max(0, targetMs - now);
}

function isLoginOrChallengeHtml(html: string): boolean {
    const title = (html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
    return (
        !html.includes('<body') ||
        title.includes('cloudflare') ||
        title.includes('just a moment') ||
        /<form[^>]*action=["'][^"']*sign_in/i.test(html)
    );
}

/**
 * 按番号单次同源搜索 JavDB（不在内部快重试，限流退避统一交给调用方队列）。
 *
 * - 命中精确番号 → `{ status: 'hit', movie }`
 * - 正常搜索页但无精确匹配 → `{ status: 'miss' }`
 * - HTTP 429 / 503 → `{ status: 'rate-limited', retryAfterMs, reason }`（可按退避自动重试）
 * - HTTP 403 / `cf-mitigated` / CF 挑战 / 登录页 / 未识别 HTML → `{ status: 'blocked', reason }`（硬拦截，不自动重试）
 * - 其余异常或 HTTP 5xx → `{ status: 'error', reason }`
 */
export async function searchJavdbByCarNum(
    carNum: string,
    signal?: AbortSignal
): Promise<JavdbSearchOutcome> {
    const normalized = normalizeCarNum(carNum, 'upper');
    if (!normalized) return { status: 'miss' };

    let response: Response;
    try {
        response = await fetch(buildJavdbSearchUrl(normalized), {
            method: 'GET',
            credentials: 'include',
            cache: 'no-store',
            signal,
            headers: { Accept: 'text/html,application/xhtml+xml' }
        });
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return { status: 'error', reason: message };
    }

    const cfMitigated = response.headers?.get?.('cf-mitigated');
    if (cfMitigated) {
        return {
            status: 'blocked',
            reason: `触发站点安全校验（HTTP ${response.status} / cf-mitigated）`
        };
    }

    if (response.status === 429 || response.status === 503) {
        const retryAfterMs = parseRetryAfterMs(response.headers?.get?.('retry-after'));
        return {
            status: 'rate-limited',
            ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
            reason: `HTTP ${response.status}`
        };
    }

    if (response.status === 403 || response.status === 401) {
        return {
            status: 'blocked',
            reason: `访问受限（HTTP ${response.status}），已停止自动重试`
        };
    }

    if (!response.ok) {
        return { status: 'error', reason: `页面请求失败：HTTP ${response.status}` };
    }

    let html: string;
    try {
        html = await response.text();
    } catch (err: unknown) {
        return { status: 'error', reason: err instanceof Error ? err.message : String(err) };
    }

    if (isLoginOrChallengeHtml(html)) {
        return { status: 'blocked', reason: '页面被登录页或人机验证页替代' };
    }

    const parsed = parseJavdbSearchPage(html, normalized);
    if (!parsed.valid) {
        return {
            status: 'blocked',
            reason: '未识别到有效的 JavDB 搜索结果页结构（可能为维护页、跳转或软风控）'
        };
    }
    return parsed.movie ? { status: 'hit', movie: parsed.movie } : { status: 'miss' };
}
