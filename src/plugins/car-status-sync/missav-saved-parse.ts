/**
 * MissAV 收藏页与详情页收藏按钮 DOM 解析纯函数（从 `missav-saved-sync.ts` 拆出）。
 *
 * 仅承担无副作用的 DOM 抽取与页面合法性判定：
 * - 复用 `@platform/site/missav-grid-cell` 的 `extractMissavCardSlug` 与 `missavSlugToCarNum`，
 *   避免首节点 `a[alt]` 为非 slug 文案时漏采，并保留完整 FC2 番号；
 * - 规范化 `/dmNNN` 随机前缀路径，使 `/cn/saved` 与 `/dm539/cn/saved?page=2` 可正确匹配分页；
 * - `findSavedNextPageUrl` 覆盖 `rel="next"`、多语言文案、`aria-label` 与 `page = current + 1`（SVG 箭头兜底）。
 */

import {
    extractMissavCardSlug,
    missavSlugToCarNum
} from '@platform/site/missav-grid-cell';
import { isMissavSavedPage } from '@platform/site/missav-paths';

import type { MissavSavedItemInput } from '@plugins/car-status-sync/missav-saved-db';

/** 异常分页循环保护上限（每页 12 条，500 页约 6000 条）。 */
export const MAX_SAVED_PAGES = 500;

/**
 * 归一化收藏页路径（剥离随机 `/dmNNN` 前缀与末尾斜杠、转小写），
 * 用于判定分页链接与当前收藏页是否属于同一语言列表，不放宽跨路径/跨语言链接。
 */
function normalizeSavedPathname(pathname: string): string {
    const clean = (pathname || '').split(/[?#]/, 1)[0].replace(/\/+$/, '').toLowerCase();
    const stripped = clean.replace(/^\/dm\d+(?=\/|$)/, '');
    return stripped || '/';
}

/** 从收藏页或列表页 DOM 提取所有视频条目的规范 slug 与标准番号（按 slug 去重）。 */
export function extractSavedItemsFromDoc(doc: ParentNode): MissavSavedItemInput[] {
    const seen = new Set<string>();
    const items: MissavSavedItemInput[] = [];
    doc.querySelectorAll<HTMLElement>('.thumbnail.group').forEach((thumb) => {
        const slug = extractMissavCardSlug(thumb);
        if (!slug || seen.has(slug)) return;
        const carNum = missavSlugToCarNum(slug);
        if (!carNum) return;
        seen.add(slug);
        items.push({ slug, carNum });
    });
    return items;
}

/** 从收藏页 DOM 提取下一页同源绝对 URL。 */
export function findSavedNextPageUrl(doc: Document, currentUrl: string): string | null {
    const current = new URL(currentUrl);
    const currentNormPath = normalizeSavedPathname(current.pathname);
    const currentPageRaw = Number.parseInt(current.searchParams.get('page') || '1', 10);
    const currentPage = Number.isFinite(currentPageRaw) && currentPageRaw >= 1 ? currentPageRaw : 1;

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
        if (text === '下一页' || text === 'Next' || text === '下一頁' || text === '›' || text === '»') {
            return true;
        }
        const ariaLabel = (a.getAttribute('aria-label') || '').trim();
        return ariaLabel.length > 0 && /next|下一页|下一頁/i.test(ariaLabel);
    });
    const textResolved = resolveSameOrigin(nextTextLink?.getAttribute('href') ?? null);
    if (textResolved) return textResolved;

    // SVG 图标箭头无文本且无 rel="next" 时，匹配同源同收藏页路径的 page = currentPage + 1
    for (const anchor of pageLinks) {
        const href = anchor.getAttribute('href');
        if (!href) continue;
        try {
            const target = new URL(href, current);
            if (target.origin !== current.origin) continue;
            if (!isMissavSavedPage(target.pathname)) continue;
            if (normalizeSavedPathname(target.pathname) !== currentNormPath) continue;
            const pageNum = Number.parseInt(target.searchParams.get('page') || '', 10);
            if (pageNum === currentPage + 1 && target.href !== current.href) {
                return target.href;
            }
        } catch {
            /* 非法 href 直接跳过 */
        }
    }

    return null;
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
    const currentNormPath = normalizeSavedPathname(current.pathname);

    let maxPage = 0;
    const consider = (raw: string | null | undefined): void => {
        if (!raw) return;
        const value = Number.parseInt(raw, 10);
        if (!Number.isFinite(value) || value < 1) return;
        if (value > maxPage) maxPage = value;
    };

    // 桌面分页链接：接受同源且同归一化收藏路径（兼容 `/dmNNN` 前缀差异）的 page 参数
    doc.querySelectorAll<HTMLAnchorElement>('a[href*="page="]').forEach((anchor) => {
        const href = anchor.getAttribute('href');
        if (!href) return;
        try {
            const target = new URL(href, current);
            if (target.origin !== current.origin) return;
            if (!isMissavSavedPage(target.pathname)) return;
            if (normalizeSavedPathname(target.pathname) !== currentNormPath) return;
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
