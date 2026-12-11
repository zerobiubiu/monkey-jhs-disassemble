/**
 * 编号清单整理数据层（doc/202，期1 只读）：/users/lists 组发现 + /lists/{id} 影片枚举。
 *
 * 全部用页面内原生 fetch（same-origin，继承浏览器登录态与 Cloudflare 通行态），
 * 仅 GET 读取，不写任何数据。分页跟随全站通用 a.pagination-next。
 */
import { isMergeExcluded, parseListName } from '@kernel/list-merge';
import type { ListMergeConfig } from '@kernel/list-merge';
import { fetchJavdbPageHtml } from '@platform/net/util-fetch-html';
import { siteSelector } from '@platform/site/selectors';

import type { DiscoveredList, ListEnumeration, ListVideoEntry, ReflowGroup, ReflowList } from '@plugins/list-reflow/domain/lr-types';

/** 日志前缀（便于控制台过滤「编号整理」）。 */
const LOG_PREFIX = '[编号整理]';

/** 调试日志：同时写浏览器控制台与脚本日志面板。 */
export function logReflow(message: string, ...extra: unknown[]): void {
    console.log(message, ...extra);
    clog.log(message, ...extra);
}

/** 调试警告：同时写浏览器控制台与脚本日志面板。 */
export function logReflowWarn(message: string, ...extra: unknown[]): void {
    console.warn(message, ...extra);
    clog.warn(message, ...extra);
}

/** 调试错误：同时写浏览器控制台与脚本日志面板。 */
export function logReflowError(message: string, ...extra: unknown[]): void {
    console.error(message, ...extra);
    clog.error(message, ...extra);
}

/** 最大翻页保护，防异常无限加载。 */
const MAX_PAGES = 200;

/**
 * 抓取 JavDB 同源页面 HTML。
 *
 * 统一走 `fetchJavdbPageHtml`（含 Cloudflare 验证页/登录页检测与 429/5xx 退避），
 * 避免裸 fetch 在清单页被挑战页替代后静默返回 0 条影片。每次请求输出长度日志。
 *
 * @param url 目标 URL
 * @returns 响应文本
 * @throws 非 2xx、重试耗尽或验证页/登录页替代时抛出
 */
export async function fetchText(url: string): Promise<string> {
    try {
        const html = await fetchJavdbPageHtml(url);
        logReflow(`${LOG_PREFIX}[抓取] ${url} → ${html.length} 字节`);
        return html;
    } catch (error) {
        logReflowError(`${LOG_PREFIX}[抓取失败] ${url}`, error);
        throw error;
    }
}

/** 取下一页绝对 URL（全站分页选择器），无则 null。 */
function absoluteNextUrl(doc: Document, baseUrl: string): string | null {
    const next = doc.querySelector(siteSelector('paginationNext')) as HTMLAnchorElement | null;
    const href = next?.getAttribute('href');
    if (!href) return null;
    return new URL(href, baseUrl).href;
}

/**
 * 从清单链接 href 提取清单 ID。
 *
 * 原始 JavDB `/users/lists` 页的清单标题链接 href 为 `?id=xxx` 查询参形式
 * （如 `/users/list_detail?id=xxx`），`/lists/xxx` 是客户端改写后的短地址
 * （见 modMyListOpenWay）。故优先取 `?id=` 参，同时兼容 `/lists/xxx` 路径形式。
 *
 * @param href 链接 href（相对或绝对）
 * @returns 清单 ID；无法解析时返回 null
 */
function extractListId(href: string): string | null {
    const pathMatch = href.match(/\/lists\/([^/?#]+)/);
    if (pathMatch && pathMatch[1]) return pathMatch[1];
    try {
        const id = new URL(href, window.location.origin).searchParams.get('id');
        return id || null;
    } catch {
        return null;
    }
}

/** 当前清单详情页的清单 ID（非 /lists/{id} 返回 null）。 */
export function getCurrentListId(): string | null {
    return window.location.pathname.match(/\/lists\/([^/?#]+)/)?.[1] ?? null;
}

/**
 * 抓取 /users/lists 全部清单（分页）。
 * @returns 清单列表（listId / 名称 / 数量）
 */
export async function fetchAllUserLists(): Promise<DiscoveredList[]> {
    const lists: DiscoveredList[] = [];
    const seenIds = new Set<string>();
    let url: string | null = new URL('/users/lists', window.location.origin).href;
    const visited = new Set<string>();

    for (let page = 0; url && page < MAX_PAGES; page++) {
        if (visited.has(url)) break;
        visited.add(url);
        const html = await fetchText(url);
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const items = doc.querySelectorAll('#lists > ul > li');
        logReflow(`${LOG_PREFIX}[组发现] ${url} → 条目 ${items.length}`);
        items.forEach((li) => {
            // 标题链接：div.column.is-10 > a（modMyListOpenWay / list-waterfall 验证），
            // 其原始 href 为 ?id=xxx 形式，非 /lists/xxx
            const anchor = (li.querySelector('div.column.is-10 > a') ||
                li.querySelector('a')) as HTMLAnchorElement | null;
            if (!anchor) return;
            const listId = extractListId(anchor.getAttribute('href') || '');
            if (!listId || listId === 'users' || listId === 'new' || seenIds.has(listId)) return;
            seenIds.add(listId);
            const anchorText = (anchor.textContent || '').trim();
            // 2026-12 实测 /users/lists 结构：
            //   标题 a 内的清单名 strong，同级 span.meta「501 部影片, 被點擊了 2003 次」
            // 数量不在 <a> 文本里；旧代码只匹配 anchor 的 "(N)" 会全部解析为 null。
            const metaText = (li.querySelector(siteSelector('listMeta'))?.textContent || '')
                .replace(/\s+/g, ' ')
                .trim();
            const metaCountMatch = metaText.match(/(\d+)\s*部影片/);
            const anchorCountMatch = anchorText.match(/\((\d+)\)\s*$/);
            const count = metaCountMatch
                ? Number(metaCountMatch[1])
                : anchorCountMatch
                  ? Number(anchorCountMatch[1])
                  : null;
            const strongName = (
                anchor.querySelector(siteSelector('userListName'))?.textContent || ''
            ).trim();
            const name = strongName || anchorText.replace(/\s*\(\d+\)\s*$/, '').trim();
            if (name) {
                lists.push({ listId, name, count });
                logReflow(
                    `${LOG_PREFIX}[组发现] 清单 id=${listId} name=「${name}」` +
                        `count=${count ?? '未知'} meta=「${metaText || '无'}」` +
                        ` anchor=「${anchorText || '空'}」`
                );
            }
        });
        url = absoluteNextUrl(doc, url);
    }
    logReflow(`${LOG_PREFIX}[组发现] 共识别 ${lists.length} 个清单`);
    return lists;
}

/**
 * 从全部清单中发现当前清单所属编号组。
 *
 * 规则与 doc/200 合并一致：当前清单名可解析出 base+num 且未被排除时成组；
 * 同 base 的序号清单 + 裸名（完整名 == base，num=0）一并纳入，按序号升序。
 *
 * @param currentListId 当前清单 ID
 * @param allLists /users/lists 全部清单
 * @param config 合并配置（复用 listMergePattern / listMergeExcludeNames）
 * @returns 编号组；当前清单非编号组成员时返回 null
 */
export function discoverGroup(
    currentListId: string,
    allLists: DiscoveredList[],
    config: ListMergeConfig
): ReflowGroup | null {
    const current = allLists.find((l) => l.listId === currentListId);
    if (!current) return null;
    const parsed = parseListName(current.name, config.pattern);
    if (!parsed || isMergeExcluded(current.name, parsed.base, config)) return null;
    const base = parsed.base;

    const members: ReflowList[] = [];
    for (const list of allLists) {
        if (list.listId === currentListId) {
            members.push({ listId: list.listId, name: list.name, num: parsed.num, count: list.count });
            continue;
        }
        const p = parseListName(list.name, config.pattern);
        if (p && p.base === base && !isMergeExcluded(list.name, p.base, config)) {
            members.push({ listId: list.listId, name: list.name, num: p.num, count: list.count });
        } else if (list.name.trim() === base && !isMergeExcluded(list.name, null, config)) {
            members.push({ listId: list.listId, name: list.name, num: 0, count: list.count });
        }
    }
    members.sort((a, b) => (a.num !== b.num ? a.num - b.num : a.listId < b.listId ? -1 : 1));
    logReflow(
        `${LOG_PREFIX}[组发现] 组「${base}」成员：` +
            members.map((m) => `${m.num}:${m.name}(${m.count ?? '?'})`).join(' | ')
    );
    return { base, members };
}

/** 解析清单页标题中的「N 部影片」总数与清单名（与 VLT 快照解析一致）。 */
function parseListHeading(doc: Document): { name: string; count: number } | null {
    for (const heading of doc.querySelectorAll('h1, h2, h3, .title')) {
        const text = (heading.textContent || '').replace(/\s+/g, ' ').trim();
        const match = text.match(/^(.*?)\s+(\d+)\s*部影片/);
        if (!match) continue;
        const count = Number(match[2]);
        if (Number.isSafeInteger(count)) return { name: match[1].trim(), count };
    }
    return null;
}

/**
 * 枚举某清单内全部影片（分页去重），并读取清单页标题的服务端总数。
 *
 * 同时解析卡片番号（站点选择器注册表的 listTitleStrong，与 VLT 标签渲染同一元素），
 * 供执行后回填本地清单镜像；番号缺失的条目仍参与服务端搬运，只跳过本地同步。
 *
 * @param listId 清单 ID
 * @returns 影片条目、服务端总数与清单页名称
 */
export async function enumerateListVideos(listId: string): Promise<ListEnumeration> {
    const entries: ListVideoEntry[] = [];
    const seen = new Set<string>();
    const visited = new Set<string>();
    const firstUrl = new URL(`/lists/${encodeURIComponent(listId)}`, window.location.origin);
    firstUrl.searchParams.set('locale', 'zh');
    let url: string | null = firstUrl.href;
    let expectedCount: number | null = null;
    let name: string | null = null;
    let pageCount = 0;

    for (let page = 0; url && page < MAX_PAGES; page++) {
        if (visited.has(url)) {
            logReflowWarn(`${LOG_PREFIX}[枚举] list=${listId} 分页出现循环，已中止：${url}`);
            break;
        }
        visited.add(url);
        const html = await fetchText(url);
        const doc = new DOMParser().parseFromString(html, 'text/html');

        if (page === 0) {
            const heading = parseListHeading(doc);
            expectedCount = heading?.count ?? null;
            name = heading?.name ?? null;
            logReflow(
                `${LOG_PREFIX}[枚举] list=${listId} 首页标题=「${name ?? '未识别'}」` +
                    `服务端总数=${expectedCount ?? '未识别'}`
            );
        }

        const items = doc.querySelectorAll('.movie-list .item');
        const before = entries.length;
        let validLinks = 0;
        let emptyDesignations = 0;
        items.forEach((item) => {
            const anchor = item.querySelector('a[href*="/v/"]') as HTMLAnchorElement | null;
            const href = anchor?.getAttribute('href') || '';
            const matched = href.match(/\/v\/([^/?#]+)/);
            if (!matched) return;
            validLinks++;
            const videoId = matched[1];
            if (seen.has(videoId)) return;
            seen.add(videoId);
            const strong = item.querySelector(siteSelector('listTitleStrong'));
            const designation = strong && strong.innerHTML ? strong.innerHTML : null;
            if (!designation) emptyDesignations++;
            entries.push({ videoId, designation });
        });

        const nextUrl = absoluteNextUrl(doc, url);
        logReflow(
            `${LOG_PREFIX}[枚举] list=${listId} 第 ${page + 1} 页 卡片=${items.length}` +
                ` 有效链接=${validLinks} 新增=${entries.length - before} 累计=${entries.length}` +
                ` 本页番号空值=${emptyDesignations}` +
                ` HTML=${html.length}B 下一页=${nextUrl ?? '无'}`
        );
        if (items.length === 0) {
            logReflowWarn(
                `${LOG_PREFIX}[枚举] list=${listId} 第 ${page + 1} 页未找到 .movie-list .item；` +
                    `页面标题=${doc.title || '空'}`
            );
        }
        url = nextUrl;
        pageCount++;
    }

    if (expectedCount !== null && entries.length !== expectedCount) {
        logReflowWarn(
            `${LOG_PREFIX}[枚举] list=${listId} 数量不一致：服务端 ${expectedCount}，` +
                `实际枚举 ${entries.length}（${pageCount} 页）`
        );
    }
    logReflow(
        `${LOG_PREFIX}[枚举] list=${listId} 完成：${entries.length} 部 / ${pageCount} 页；` +
            `番号样本=${entries.slice(0, 3).map((e) => e.designation ?? 'null').join(',') || '无'}`
    );
    return { videos: entries, expectedCount, name };
}
