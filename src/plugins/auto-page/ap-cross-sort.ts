/**
 * 跨排序补全 —— 当前排序分页结束仍不足标题总数时，用列表默认排序（加入时间）抓取剩余卡片。
 *
 * 背景：JavDB「发布时间排序」的分页可能只到部分条目（如 489/500），剩余卡片没有下一页入口。
 * 本模块按 `/lists/{id}?locale=zh`（编号整理已证明能枚举全量）逐页抓取，只把当前 DOM
 * 中缺失的 videoId 插入列表容器，并按卡片 `.meta` 日期插到发布时间排序的正确位置。
 *
 * 只做 DOM 补全，不改 URL、不重载页面、不写服务器。
 */
import { fetchJavdbPageHtml } from '@platform/net/util-fetch-html';
import { siteSelector } from '@platform/site/selectors';

import type { AutoPagePlugin } from '@plugins/auto-page-plugin';

/** 跨排序补全的最大页数保护。 */
const MAX_PAGES = 100;

/** 日志前缀。 */
const LOG_PREFIX = '[瀑布流][跨排序]';

/** 当前清单页的清单 ID（非 /lists/{id} 返回 null）。 */
function currentListId(): string | null {
    const match = window.location.pathname.match(/\/lists\/([^/?#]+)/);
    if (!match) return null;
    try {
        return decodeURIComponent(match[1]);
    } catch {
        return match[1];
    }
}

/** 页面「加入時間排序」链接的 href（若有）。 */
function defaultSortLinkHref(): string | null {
    const link = Array.from(document.querySelectorAll('a')).find((anchor) =>
        /加入.*排序/.test((anchor.textContent || '').trim())
    );
    const href = link?.getAttribute('href');
    return href && href !== '#' && !href.toLowerCase().startsWith('javascript:')
        ? href
        : null;
}

/** 默认排序（加入时间）的清单页 URL；优先页面「加入時間排序」链接，否则用清单默认入口。 */
function defaultSortUrl(): string | null {
    const linkHref = defaultSortLinkHref();
    if (linkHref) {
        const url = new URL(linkHref, window.location.href);
        url.searchParams.delete('page');
        return url.href;
    }
    const listId = currentListId();
    if (!listId) return null;
    const url = new URL(`/lists/${encodeURIComponent(listId)}`, window.location.origin);
    url.searchParams.set('locale', 'zh');
    return url.href;
}

/** 归一化排序 URL：忽略分页与语言参数，用于判断当前是否已是默认排序。 */
function normalizeSortUrl(value: string): string {
    const url = new URL(value, window.location.href);
    url.searchParams.delete('page');
    url.searchParams.delete('locale');
    url.searchParams.sort();
    return `${url.pathname}${url.search}`;
}

/** 当前页面是否已是默认排序（避免在默认排序短页时也按发布日期重排）。 */
function isDefaultSortPage(): boolean {
    const defaultUrl = defaultSortUrl();
    if (!defaultUrl) return false;
    return normalizeSortUrl(defaultUrl) === normalizeSortUrl(window.location.href);
}

/** 从卡片元素提取 JavDB videoId。 */
function itemVideoId(element: Element): string | null {
    const anchor = element.querySelector('a[href*="/v/"]') as HTMLAnchorElement | null;
    const href = anchor?.getAttribute('href') || '';
    return href.match(/\/v\/([^/?#]+)/)?.[1] ?? null;
}

/** 从卡片 `.meta` 提取发布日期（YYYY-MM-DD）。 */
function itemDate(element: Element): string | null {
    const text = element.querySelector(siteSelector('listMeta'))?.textContent || '';
    return text.match(/(\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
}

/** 判断当前列表的日期顺序（首尾日期比较；无日期时按发布时间排序默认降序）。 */
function isDescending(cards: Element[]): boolean {
    const dates = cards.map(itemDate).filter((date): date is string => !!date);
    if (dates.length < 2) return true;
    return dates[0] >= dates[dates.length - 1];
}

/** 按发布日期把补全卡片插入正确位置；无日期的卡片追加到末尾。 */
interface DatedCardEntry {
    element: Element;
    date: string | null;
}

/** 按预采集的日期列表有序插入补全卡片，并同步维护数组（避免每张卡重新 querySelectorAll）。 */
function insertCardByDate(
    container: Element,
    sortedCards: DatedCardEntry[],
    card: Element,
    descending: boolean
): void {
    const date = itemDate(card);
    if (!date) {
        container.appendChild(card);
        sortedCards.push({ element: card, date: null });
        return;
    }
    for (let i = 0; i < sortedCards.length; i++) {
        const other = sortedCards[i].date;
        if (!other) continue;
        if (descending ? date > other : date < other) {
            sortedCards[i].element.parentNode?.insertBefore(card, sortedCards[i].element);
            sortedCards.splice(i, 0, { element: card, date });
            return;
        }
    }
    container.appendChild(card);
    sortedCards.push({ element: card, date });
}

/**
 * 用默认排序抓取缺失卡片并插入当前列表。
 *
 * @param plugin AutoPagePlugin 实例
 * @param expectedCount 页面标题「N 部影片」
 * @returns 实际补入的卡片数
 */
export async function fillMissingFromDefaultSort(
    plugin: AutoPagePlugin,
    expectedCount: number
): Promise<number> {
    const container = plugin.container;
    if (!container) return 0;
    if (isDefaultSortPage()) {
        console.log(`${LOG_PREFIX} 当前已是默认排序，跳过（避免重排）`);
        return 0;
    }
    const sourceUrl = defaultSortUrl();
    if (!sourceUrl) return 0;

    const itemSelector = plugin.getSelector().itemSelector;
    const existingIds = new Set<string>();
    const initialCards = Array.from(container.querySelectorAll(itemSelector));
    const sortedCards: DatedCardEntry[] = initialCards.map((element) => {
        const id = itemVideoId(element);
        if (id) existingIds.add(id);
        return { element, date: itemDate(element) };
    });
    const descending = isDescending(initialCards);
    console.log(
        `${LOG_PREFIX} 开始：DOM ${existingIds.size}/${expectedCount}，` +
            `顺序=${descending ? '发布时间降序' : '发布时间升序'}`
    );

    let url: string | null = sourceUrl;
    let added = 0;
    let pages = 0;
    const visited = new Set<string>();

    while (url && pages < MAX_PAGES) {
        if (visited.has(url)) break;
        visited.add(url);
        console.log(`${LOG_PREFIX} 抓取 ${url}`);
        const html = await fetchJavdbPageHtml(url);
        const $dom = utils.htmlTo$dom(html);
        const items = $dom.find(plugin.getSelector().requestDomItemSelector);
        const listPagePlugin = plugin.getBean('ListPagePlugin');
        const coverImgs = $dom.find(plugin.getSelector().coverImgSelector);
        listPagePlugin.replaceHdImg(coverImgs);
        items.each((_index: number, element: Element) => {
            const id = itemVideoId(element);
            if (id && existingIds.has(id)) return;
            if (id) existingIds.add(id);
            insertCardByDate(container, sortedCards, element, descending);
            added++;
        });
        pages++;
        // 达到标题总数后停止，避免把默认排序后续页全部抓完。
        if (expectedCount > 0 && sortedCards.length >= expectedCount) {
            console.log(`${LOG_PREFIX} 已达标题总数 ${expectedCount}，停止抓取`);
            break;
        }
        const nextHref = $dom.find(plugin.getSelector().nextPageSelector).attr('href');
        url = nextHref ? new URL(nextHref, url).href : null;
    }

    console.log(
        `${LOG_PREFIX} 完成：新增 ${added} 张，${pages} 页，DOM ${existingIds.size}/${expectedCount}`
    );
    return added;
}
