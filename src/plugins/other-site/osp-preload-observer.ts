import { hasPrimaryFilterDatasetProvider } from '@platform/site/filter-scope';
import { siteSelector } from '@platform/site/selectors';

import type { OtherSitePlugin } from '@plugins/other-site-plugin';
import { getEnabledSites } from '@plugins/other-site/osp-enabled-sites';
import { ensureFilterBar, refreshFilterBar } from '@plugins/other-site/osp-filter-bar';
import {
    buildOtherSiteCacheKey,
    collectVisiblePreloadItems,
    readOtherSitePreloadCache
} from '@plugins/other-site/osp-preload-cache';
import { hasActiveWeeklyRecommendItems } from '@plugins/other-site/osp-preload-items';
import { isCacheEntryValid } from '@plugins/other-site/domain/osp-helpers';

import type { PreloadStatus } from '@components/misc/preload-status-badge';

/** 预加载展示层只接收渲染回调，不反向依赖请求编排模块。 */
export async function syncPreloadBadges(
    plugin: OtherSitePlugin,
    render: (plugin: OtherSitePlugin, item: JQuery<HTMLElement>, siteId: string, status: PreloadStatus) => void
): Promise<void> {
    if (!plugin.preloadStatusEnabled) return;
    const listPagePlugin = plugin.getBean('ListPagePlugin');
    if (!listPagePlugin) return;
    const enabled = getEnabledSites(plugin);
    const sites = plugin.siteConfigs.filter((site) => enabled.includes(site.id) && !site.initUrl);
    if (sites.length === 0) return;
    const orderedItems = $(siteSelector('preloadItem')).toArray() as HTMLElement[];
    const { items: cacheItems, cacheKeys } = collectVisiblePreloadItems(
        orderedItems,
        listPagePlugin,
        sites.map((site) => site.id)
    );
    if (cacheItems.length === 0) return;
    const entries = cacheItems.map(({ item, carNum }) => {
        // 每卡只查一次徽标：8 站点 × 2 次 jQuery find 降为 1 次原生查询 + Map 命中。
        const badgeHosts = new Map<string, Element>();
        item.find('.jhs-preload-status[data-site-id]').each((_badgeIndex: number, element: Element) => {
            const siteId = element.getAttribute('data-site-id');
            if (siteId) badgeHosts.set(siteId, element);
        });
        return { item, carNum, badgeHosts };
    });
    let cache: Record<string, unknown>;
    try {
        // 只按可见卡片的主键批量读取缓存，不加载整个 otherSite namespace（首页/列表页约 1MB）。
        cache = await readOtherSitePreloadCache(plugin, cacheKeys);
    } catch (error: unknown) {
        clog.warn('加载外站预加载缓存失败:', error);
        return;
    }
    for (const { item, carNum, badgeHosts } of entries) {
        for (const site of sites) {
            const key = buildOtherSiteCacheKey(carNum, site.id);
            const badgeHost = badgeHosts.get(site.id);
            if (isCacheEntryValid(cache[key], plugin.preloadCacheTTLDays)) {
                const badge = badgeHost?.querySelector('.jhs-ps-badge');
                if (!badge || !badge.classList.contains('jhs-ps-success')) {
                    render(plugin, item, site.id, 'success');
                }
            } else if (!badgeHost) {
                // 已在执行的同番号任务优先显示执行态，不在重开面板时退回排队态。
                const active = plugin.preloadTasks.get(`${carNum}_${site.id}`);
                render(plugin, item, site.id, active?.status === 'requesting' ? 'requesting' : 'queued');
            }
        }
    }
}

/** 主列表仅观察直接子项；推荐只响应卡片增删，忽略其内部徽标变化。 */
export function observePreloadLists(
    plugin: OtherSitePlugin,
    syncBadges: () => void,
    preload: () => Promise<void>
): void {
    let virtualBadgeTimer: number | undefined;
    const schedule = (): void => {
        // 批量加载期间逐页 append 会触发；syncAllBadges 会扫描全部卡片，
        // 17 页退化成 O(页数×卡片数)。加载结束后由 refreshAfterBulkLoad 统一补一次。
        if (plugin.isBulkLoading()) return;
        if (hasPrimaryFilterDatasetProvider()) {
            // 虚拟瀑布流下筛选栏由离屏全量池驱动，滚动时不重刷筛选栏，徽标同步合批防抖 80ms 加速显现
            clearTimeout(virtualBadgeTimer);
            virtualBadgeTimer = plugin.supervisor.setTimeout(() => {
                syncBadges();
                clearTimeout(plugin.preloadDebounce);
                plugin.preloadDebounce = plugin.supervisor.setTimeout(() => {
                    preload().catch((error: unknown) => clog.error('预加载调度失败:', error));
                }, plugin.preloadDebounceMs);
            }, 80);
            return;
        }
        syncBadges();
        ensureFilterBar(plugin);
        refreshFilterBar(plugin);
        clearTimeout(plugin.preloadDebounce);
        plugin.preloadDebounce = plugin.supervisor.setTimeout(() => {
            preload().catch((error: unknown) => clog.error('预加载调度失败:', error));
        }, plugin.preloadDebounceMs);
    };
    const container = document.querySelector(siteSelector('list'));
    if (container) plugin.supervisor.observe(container, schedule, { childList: true });

    plugin.supervisor.observe(document.body, (mutations) => {
        // 未打开的推荐不进入调度，也不为隐藏推荐创建徽标。
        if (!hasActiveWeeklyRecommendItems()) return;
        const changed = mutations.some((mutation) => {
            const inRecommend = mutation.target instanceof Element &&
                !!mutation.target.closest(siteSelector('weeklyRecommend'));
            return [...mutation.addedNodes, ...mutation.removedNodes].some((node) => {
                if (!(node instanceof Element)) return false;
                const hasCards = node.matches(siteSelector('parsedItem')) ||
                    !!node.querySelector(siteSelector('parsedItem'));
                const hasRecommend = node.matches(siteSelector('weeklyRecommend')) ||
                    !!node.querySelector(siteSelector('weeklyRecommend'));
                return hasCards && (inRecommend || hasRecommend);
            });
        });
        if (changed) schedule();
    }, { childList: true, subtree: true });
}
