/**
 * 首页/列表页 otherSite 预加载缓存的共享读取层。
 *
 * 徽标同步与预加载队列只关心当前可见卡片 × 启用站点的 cache key：
 * 批量主键读取保持 namespace 懒加载，页面内按插件实例复用结果与未命中，
 * 并串行化并发读取，避免启动或 mutation 触发重复 IDB 事务。
 */
import { YES } from '@constants/status';

import { readPersistentEntries } from '@platform/storage/persistent-data-store';
import { siteSelector } from '@platform/site/selectors';

import type { OtherSitePlugin } from '@plugins/other-site-plugin';

/** 旧版兼容键，同时作为 IndexedDB 单键批量读取的 legacy fallback 键。 */
export const OTHER_SITE_PRELOAD_CACHE_KEY = 'jhs_other_site';

export interface PreloadItemLookup {
    findCarNumAndHref(item: JQuery<HTMLElement>): { carNum: string };
}

export interface PreloadCacheItem {
    itemEl: HTMLElement;
    item: JQuery<HTMLElement>;
    carNum: string;
}

interface PreloadCacheState {
    /** undefined 表示已确认未命中（负缓存）。 */
    entries: Map<string, unknown>;
    /** 串行化同一页面的批量读取，避免并发请求重复命中同一批 key。 */
    queue: Promise<void>;
}

const cacheStates = new WeakMap<OtherSitePlugin, PreloadCacheState>();

function cacheStateFor(plugin: OtherSitePlugin): PreloadCacheState {
    let state = cacheStates.get(plugin);
    if (!state) {
        state = { entries: new Map(), queue: Promise.resolve() };
        cacheStates.set(plugin, state);
    }
    return state;
}

/** 生成 otherSite 缓存键（番号_站点名去掉 Btn 后缀）。 */
export function buildOtherSiteCacheKey(carNum: string, siteId: string): string {
    return carNum + '_' + siteId.replace('Btn', '');
}

/** 收集当前可见卡片并生成需要检查的 cache key；徽标与预加载共用。 */
export function collectVisiblePreloadItems(
    orderedItems: readonly HTMLElement[],
    listPagePlugin: PreloadItemLookup,
    cacheSiteIds: readonly string[]
): { items: PreloadCacheItem[]; cacheKeys: string[]; skippedHiddenCount: number } {
    const items: PreloadCacheItem[] = [];
    const cacheKeys = new Set<string>();
    let skippedHiddenCount = 0;
    for (const itemEl of orderedItems) {
        if (!itemEl.isConnected || !itemEl.matches(siteSelector('preloadItem'))) continue;
        const item = $(itemEl);
        if (item.attr('data-hide') === YES) {
            skippedHiddenCount++;
            continue;
        }
        let carNum: string;
        try {
            carNum = listPagePlugin.findCarNumAndHref(item).carNum;
        } catch {
            continue; // 提取番号失败，跳过
        }
        if (!carNum) continue;
        items.push({ itemEl, item, carNum });
        for (const siteId of cacheSiteIds) cacheKeys.add(buildOtherSiteCacheKey(carNum, siteId));
    }
    return { items, cacheKeys: [...cacheKeys], skippedHiddenCount };
}

/**
 * 批量读取当前页需要的 otherSite 缓存条目。
 * 同一插件实例内正/负缓存复用；并发调用排入同一队列，后到调用直接复用前一批结果。
 */
export async function readOtherSitePreloadCache(
    plugin: OtherSitePlugin,
    cacheKeys: readonly string[]
): Promise<Record<string, unknown>> {
    const state = cacheStateFor(plugin);
    const uniqueKeys = [...new Set(cacheKeys)];
    const task = state.queue.then(async () => {
        const result = Object.create(null) as Record<string, unknown>;
        const missingKeys: string[] = [];
        for (const key of uniqueKeys) {
            if (state.entries.has(key)) {
                const cached = state.entries.get(key);
                if (cached !== undefined) result[key] = cached;
            } else {
                missingKeys.push(key);
            }
        }
        if (missingKeys.length > 0) {
            const fetched = await readPersistentEntries<unknown>(
                'otherSite',
                missingKeys,
                OTHER_SITE_PRELOAD_CACHE_KEY
            );
            for (const key of missingKeys) {
                // 读取期间本页可能刚好写入同一 key，保留 remember 写入的新值。
                if (!state.entries.has(key)) {
                    const value = Object.prototype.hasOwnProperty.call(fetched, key)
                        ? fetched[key]
                        : undefined;
                    state.entries.set(key, value);
                }
                const current = state.entries.get(key);
                if (current !== undefined) result[key] = current;
            }
        }
        return result;
    });
    state.queue = task.then(
        () => undefined,
        () => undefined
    );
    return await task;
}

/** 本页写入成功后同步更新页面缓存，后续徽标同步无需回读存储。 */
export function rememberOtherSiteCacheEntry(
    plugin: OtherSitePlugin,
    cacheKey: string,
    value: unknown
): void {
    cacheStateFor(plugin).entries.set(cacheKey, value);
}
