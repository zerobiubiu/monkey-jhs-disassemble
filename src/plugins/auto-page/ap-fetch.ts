/**
 * 瀑布流翻页抓取 —— 从 auto-page-plugin.ts 拆出的 loadNextPage 方法。
 *
 * 抓取并追加下一页：JavDb 站超过 60 页（c11 类目 30 页）或月度页时走
 * Beyond60Plugin；否则 gmHttp 抓取并按 videoId 去重后追加。
 */
import { currentHref, isJavdbSite } from '@constants/site';

import { fetchJavdbPageHtml } from '@platform/net/util-fetch-html';
import { holdForPreview } from '@plugins/auto-page/ap-scroll';
import { markLoadAll } from '@plugins/auto-page/ap-marks';

import type { BasePlugin } from '@plugins/base-plugin';
import type { AutoPagePlugin } from '@plugins/auto-page-plugin';

/** 连续「整页无新增卡片」时容忍的页数；超过才判定 JavDB 页码受限。 */
const MAX_DUPLICATE_PAGES = 3;

/** 从卡片元素提取 JavDB videoId（/v/{id}）。列表允许同番号不同 videoId，判重必须用 videoId。 */
function itemVideoId(element: Element): string | null {
    const href = $(element).find('a[href*="/v/"]').first().attr('href') || '';
    return href.match(/\/v\/([^/?#]+)/)?.[1] ?? null;
}

/**
 * 抓取并追加下一页。JavDb 站超过 60 页（c11 类目 30 页）或月度页时走
 * Beyond60Plugin；否则 gmHttp 抓取并按 videoId 去重后追加。对应原 L9145-9236。
 *
 * @param plugin AutoPagePlugin 实例
 * @returns Promise<void>；抓取失败时切换错误态，不抛出
 */
export async function loadNextPage(plugin: AutoPagePlugin): Promise<void> {
    if (!plugin.pagination.canLoad || !plugin.nextUrl) {
        return;
    }
    // 预览打开/停留期间不续页：覆盖「加载全部」按钮与自动瀑布流两条路径。
    // 等待结束后重查状态，期间页面可能已翻页、被替换或已无下一页。
    if (!(await holdForPreview(plugin))) return;
    if (!plugin.pagination.canLoad || !plugin.nextUrl) {
        return;
    }
    plugin.pagination.startLoading();
    plugin.setState('waterfall-loading', '加载中...');
    const selectorConfig = plugin.getSelector();
    const pageIndex = plugin.pageItems.length + 1;
    markLoadAll('page-' + pageIndex + ':start');
    try {
        const pageNum = utils.getUrlParam(plugin.nextUrl, 'page');
        let maxPage = 60;
        if (currentHref.includes('c11')) {
            maxPage = 30;
        }
        if ((isJavdbSite && Number(pageNum) > maxPage) || currentHref.includes('month')) {
            // Beyond60Plugin 从未注册（忠实死路径），类型仅为编译通过
            const beyond60Plugin = plugin.getBean('Beyond60Plugin') as (BasePlugin & {
                handleBeyond60(url: string): Promise<{ html: string; nextUrl: string; hasMore: boolean }>;
                createPagination(pageNum: number, hasMore: boolean): string;
            }) | undefined;
            if (beyond60Plugin) {
                const {
                    html,
                    nextUrl: beyondNextUrl,
                    hasMore: beyondHasMore
                } = await beyond60Plugin.handleBeyond60(plugin.nextUrl);
                if (html) {
                    const scrollHeight = plugin.container!.scrollHeight;
                    plugin.pageItems.push({
                        page: plugin.currentPage + 1,
                        top: scrollHeight,
                        url: plugin.nextUrl
                    });
                    $(selectorConfig.boxSelector).append(html);
                }
                plugin.pagination.loadSuccess(beyondHasMore);
                plugin.nextUrl = beyondNextUrl;
                const paginationHtml = beyond60Plugin.createPagination(Number(pageNum), beyondHasMore);
                $('.pagination').html(paginationHtml);
                // 成功且仍可翻页时退出 loading，允许 click 模式下次触底重新显示按钮。
                plugin.setState('', '');
                if (!plugin.pagination.hasMore) {
                    plugin.setState('waterfall-no-more', '已经到底了');
                }
                return;
            }
        }
        markLoadAll('page-' + pageIndex + ':fetch-start');
        const responseHtml = await fetchJavdbPageHtml(plugin.nextUrl);
        markLoadAll('page-' + pageIndex + ':fetch-end');
        clog.log('请求下一页内容:', plugin.nextUrl);
        markLoadAll('page-' + pageIndex + ':parse-start');
        const $dom = utils.htmlTo$dom(responseHtml);
        markLoadAll('page-' + pageIndex + ':parse-end');
        const items = $dom.find(plugin.getSelector().requestDomItemSelector);
        markLoadAll('page-' + pageIndex + ':dedupe-start');
        const existingList = plugin.getBoxCarInfoList();
        const newList = plugin.getBoxCarInfoList(items);
        const existingNumbers = new Set(
            existingList.map((item) => item.carNum).filter(Boolean)
        );
        const duplicateCount = newList.filter(
            (item) => item.carNum && existingNumbers.has(item.carNum)
        ).length;
        const duplicateRatio = newList.length > 0 ? duplicateCount / newList.length : 0;
        // 列表允许同一番号对应不同 videoId；判重必须用 videoId，不能用 carNum。
        const existingVideoIds = new Set(
            existingList
                .map((item) => item.url?.match(/\/v\/([^/?#]+)/)?.[1])
                .filter((id): id is string => !!id)
        );
        const newItems = items.filter((_index: number, element: Element) => {
            const videoId = itemVideoId(element);
            return !videoId || !existingVideoIds.has(videoId);
        });
        const filteredCount = items.length - newItems.length;
        markLoadAll('page-' + pageIndex + ':dedupe-end');
        console.log(
            `[瀑布流] 抓取 ${plugin.nextUrl}：HTML ${responseHtml.length}B，` +
                `卡片 ${items.length}，番号 ${newList.length}，` +
                `重复番号 ${duplicateCount}（${Math.round(duplicateRatio * 100)}%），` +
                `新增卡片 ${newItems.length}，重复videoId ${filteredCount}`
        );

        // 整页都是已加载番号：可能是分页重叠，也可能是 JavDB 页码受限。
        // 容忍 MAX_DUPLICATE_PAGES 页；期间仍推进 nextUrl，让后续页有机会出现新增。
        if (items.length > 0 && newItems.length === 0) {
            const pageUrl = plugin.nextUrl ?? window.location.href;
            const nextLinkEl = $dom.find(selectorConfig.nextPageSelector);
            plugin.nextUrl = nextLinkEl == null ? undefined : nextLinkEl.attr('href');
            plugin.pageItems.push({
                page: plugin.currentPage + 1,
                top: plugin.container!.scrollHeight,
                url: pageUrl
            });
            plugin.pagination.loadSuccess(!!plugin.nextUrl);
            const paginationEl = $dom.find('.pagination');
            $('.pagination').replaceWith(paginationEl);
            plugin.duplicatePageStreak = (plugin.duplicatePageStreak ?? 0) + 1;
            console.warn(
                `[瀑布流] 整页重复：新增 0，连续 ${plugin.duplicatePageStreak} 页；` +
                    `next=${plugin.nextUrl ?? '无'}`
            );
            if (plugin.duplicatePageStreak >= MAX_DUPLICATE_PAGES) {
                plugin.nextUrl = null;
                plugin.pagination.loadError();
                plugin.setState(
                    'waterfall-error',
                    `连续 ${MAX_DUPLICATE_PAGES} 页无新增卡片（重复 videoId），` +
                        '页码受JavDB限制，已停止瀑布流'
                );
                return;
            }
            plugin.setState('', '');
            if (!plugin.pagination.hasMore) {
                plugin.setState('waterfall-no-more', '已经到底了');
            }
            return;
        }

        plugin.duplicatePageStreak = 0;
        markLoadAll('page-' + pageIndex + ':layout-start');
        const scrollHeight = plugin.container!.scrollHeight;
        markLoadAll('page-' + pageIndex + ':layout-end');
        plugin.pageItems.push({
            page: plugin.currentPage + 1,
            top: scrollHeight,
            url: plugin.nextUrl
        });
        const listPagePlugin = plugin.getBean('ListPagePlugin');
        const coverImgs = $dom.find(plugin.getSelector().coverImgSelector);
        markLoadAll('page-' + pageIndex + ':images-start');
        listPagePlugin.replaceHdImg(coverImgs);
        markLoadAll('page-' + pageIndex + ':images-end');
        markLoadAll('page-' + pageIndex + ':append-start');
        $(plugin.getSelector().boxSelector).append(newItems);
        markLoadAll('page-' + pageIndex + ':append-end');
        const nextLinkEl = $dom.find(selectorConfig.nextPageSelector);
        plugin.nextUrl = nextLinkEl == null ? undefined : nextLinkEl.attr('href');
        console.log(`[瀑布流] 下一页 → ${plugin.nextUrl ?? '无（已到底）'}`);
        plugin.pagination.loadSuccess(!!plugin.nextUrl);
        const paginationEl = $dom.find('.pagination');
        $('.pagination').replaceWith(paginationEl);
        // 成功后回到空闲态；否则 waterfall-loading 会永久阻断后续 checkLoad。
        plugin.setState('', '');
        if (!plugin.pagination.hasMore) {
            plugin.setState('waterfall-no-more', '已经到底了');
        }
    } catch (err) {
        clog.error('加载失败:', err);
        plugin.pagination.loadError();
        plugin.setState('waterfall-error', '加载失败，点击重试');
    } finally {
        markLoadAll('page-' + pageIndex + ':end');
        // 点按钮模式：本页加载完若仍在底部，再次显示「点击加载下一页」
        if (plugin.loadMode === 'click' && plugin.pagination.hasMore && plugin.nextUrl) {
            plugin.checkLoad();
        }
    }
}
