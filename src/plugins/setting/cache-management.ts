/**
 * 缓存管理操作（提取自 SettingPlugin）。
 *
 * 包含缓存统计计算、字节格式化、统计刷新，以及缓存清理/查看/导出
 * 的点击处理函数。需要插件状态的函数以 SettingPlugin 实例为首参。
 */
import { createElement } from 'react';

import { escapeText, jsxToString } from '@platform/ui/jsx-to-string';
import {
    clearPersistentNamespace,
    getPersistentNamespaceForLegacyKey,
    isPersistentNamespaceLoaded,
    persistentDataStore,
    readPersistentMap
} from '@platform/storage/persistent-data-store';

import { RatingCache } from '@platform/storage/rating-cache/rating-cache';
import type { CacheItem, SettingPlugin } from '@plugins/setting-plugin';
import { downloadJson } from '@plugins/setting/data-import-export';

import { q } from '@platform/ui/util-popup';

import { PreloadCacheStatsText } from '@components/misc/preload-cache-stats-text';

const DMM_VIDEO = 'jhs_dmm_video';
const DMM_LINKS = 'jhs_other_site_dmm';
const RATING_KEY = 'jdb:rating_cache_v2';
const numberFormat = new Intl.NumberFormat('zh-CN');

const CACHE_PREVIEW_MAX_ENTRIES = 40;
const CACHE_PREVIEW_MAX_NODES = 200;
const CACHE_PREVIEW_MAX_STRING = 160;
const CACHE_PREVIEW_MAX_DEPTH = 3;
const CACHE_PREVIEW_NESTED_KEYS = 16;
const CACHE_PREVIEW_NESTED_ITEMS = 12;

export interface CachePreviewResult {
    text: string;
    total: number;
    shown: number;
    truncated: boolean;
}

/** 生成有界的缓存预览；绝不对整份大缓存做带缩进的 JSON.stringify 或写入巨型文本节点。 */
export function buildCachePreview(value: unknown): CachePreviewResult {
    let truncated = false;
    let nodeBudget = CACHE_PREVIEW_MAX_NODES;
    const clip = (item: unknown, depth: number): unknown => {
        if (nodeBudget <= 0) {
            truncated = true;
            return '[其余内容已省略]';
        }
        nodeBudget--;
        if (typeof item === 'string') {
            if (item.length > CACHE_PREVIEW_MAX_STRING) {
                truncated = true;
                return `${item.slice(0, CACHE_PREVIEW_MAX_STRING)}… [已截断，原长 ${item.length} 字符]`;
            }
            return item;
        }
        if (item === null || typeof item !== 'object') return item;
        if (depth >= CACHE_PREVIEW_MAX_DEPTH) {
            truncated = true;
            return '[嵌套内容已省略]';
        }
        if (Array.isArray(item)) {
            const shownItems = Math.min(item.length, CACHE_PREVIEW_NESTED_ITEMS);
            if (item.length > shownItems) truncated = true;
            const out = item.slice(0, shownItems).map((entry) => clip(entry, depth + 1));
            if (item.length > shownItems) out.push(`… 其余 ${item.length - shownItems} 项已省略`);
            return out;
        }
        const record = item as Record<string, unknown>;
        const keys = Object.keys(record);
        const shownKeys = Math.min(keys.length, CACHE_PREVIEW_NESTED_KEYS);
        if (keys.length > shownKeys) truncated = true;
        const out: Record<string, unknown> = {};
        for (let i = 0; i < shownKeys; i++) {
            const key = keys[i];
            out[key] = clip(record[key], depth + 1);
        }
        if (keys.length > shownKeys) out['…'] = `其余 ${keys.length - shownKeys} 项已省略`;
        return out;
    };

    let total = 1;
    let shown = 1;
    let preview: unknown;
    if (Array.isArray(value)) {
        total = value.length;
        shown = Math.min(total, CACHE_PREVIEW_MAX_ENTRIES);
        if (total > shown) truncated = true;
        const out = value.slice(0, shown).map((entry) => clip(entry, 0));
        if (total > shown) out.push(`… 其余 ${total - shown} 项已省略`);
        preview = out;
    } else if (value && typeof value === 'object') {
        const record = value as Record<string, unknown>;
        const keys = Object.keys(record);
        total = keys.length;
        shown = Math.min(total, CACHE_PREVIEW_MAX_ENTRIES);
        if (total > shown) truncated = true;
        const out: Record<string, unknown> = {};
        for (let i = 0; i < shown; i++) {
            const key = keys[i];
            out[key] = clip(record[key], 0);
        }
        preview = out;
    } else {
        preview = clip(value, 0);
    }
    return { text: JSON.stringify(preview, null, 2) ?? '暂无数据', total, shown, truncated };
}

/** 打开缓存统计前确保全部持久数据 namespace 已加载（懒加载缓存）。 */
export async function prepareCacheStats(): Promise<void> {
    if (persistentDataStore.isActive && persistentDataStore.isInitialized) {
        await persistentDataStore.ensureAllNamespacesLoaded();
    }
}

function readCacheValue(key: string): Record<string, unknown> | null {
    if (key === RATING_KEY && Object.keys(RatingCache._data).length > 0) {
        return RatingCache._data as Record<string, unknown>;
    }
    const namespace = getPersistentNamespaceForLegacyKey(key);
    if (namespace) {
        if (!isPersistentNamespaceLoaded(namespace)) return null;
        return readPersistentMap<unknown>(namespace, key);
    }
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const value: unknown = JSON.parse(raw);
        return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
    } catch {
        return null;
    }
}

/** 计算指定缓存 key 的统计信息，数据源可能是 IndexedDB 或旧 localStorage。 */
export function getCacheStats(key: string): { size: number; count: number } {
    const value = readCacheValue(key);
    if (!value) return { size: 0, count: 0 };
    const count = Array.isArray(value) ? value.length : Object.keys(value).length;
    return { size: count ? new Blob([JSON.stringify(value)]).size : 0, count };
}

/**
 * 格式化字节数为人类可读字符串。
 * @param bytes 字节数
 * @returns 如 "0 B" / "1.2 KB" / "3.4 MB"
 */
export function formatSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** 列表、合计和确认框都按同一份缓存清单计数，DMM 伴生项已独立列出。 */
function summarize(items: readonly CacheItem[]) {
    let size = 0;
    let count = 0;
    const rows = items.map(({ key }) => {
        const namespace = getPersistentNamespaceForLegacyKey(key);
        const loaded = !namespace || isPersistentNamespaceLoaded(namespace);
        const stats = getCacheStats(key);
        size += stats.size;
        count += stats.count;
        return { key, loaded, ...stats };
    });
    return { rows, size, count, complete: rows.every((row) => row.loaded) };
}

export function refreshAllCacheStats(plugin: SettingPlugin): void {
    const panel = document.getElementById('cache-panel');
    if (!panel) return;
    const total = summarize(plugin.cacheItems);
    const companion = total.rows.find((row) => row.key === DMM_LINKS);
    for (const { key, loaded, count, size } of total.rows) {
        const row = panel.querySelector<HTMLElement>(`.cache-item[data-cache-key="${key}"]`)!;
        row.querySelector('.cache-size')!.textContent = loaded ? formatSize(size) : '—';
        row.querySelector('.cache-count')!.textContent = loaded ? (count ? numberFormat.format(count) : '空') : '未加载';
        const ratio = total.size ? size / total.size : 0;
        row.querySelector<HTMLElement>('.jhs-cache-fill')!.style.width = `${ratio * 100}%`;
        row.classList.toggle('is-empty', !count);
        for (const button of row.querySelectorAll('button')) {
            button.disabled = !count || (key === DMM_VIDEO && !companion?.loaded && button.classList.contains('clean-btn'));
        }
    }
    panel.querySelector('#cache-total-size')!.textContent = total.complete
        ? `总占用 ${formatSize(total.size)} · ${numberFormat.format(total.count)} 条记录`
        : '部分缓存未加载，请重新打开设置。';
    panel.querySelector<HTMLButtonElement>('#clean-all')!.disabled = !total.complete || !total.count;
}

/**
 * 刷新预加载配置面板的缓存状态显示（jhs_other_site 总数 + MissAv/SupJav 分站计数 + 占用）。
 * 与「缓存管理」面板的「第三方站点缓存」为同一缓存，此处仅展示统计，清理见缓存管理面板。
 */
export function refreshPreloadCacheStats(_plugin: SettingPlugin): void {
    const stats = getCacheStats('jhs_other_site');
    const cache = readCacheValue('jhs_other_site') ?? {};
    const keys = Object.keys(cache);
    const missAv = keys.filter((key: string) => key.endsWith('_missAv')).length;
    const supJav = keys.filter((key: string) => key.endsWith('_supJav')).length;
    $('#preload-cache-stats').html(
        jsxToString(
            createElement(PreloadCacheStatsText, {
                count: stats.count,
                missAv,
                supJav,
                size: formatSize(stats.size)
            })
        )
    );
}

// ===== 缓存管理面板点击处理 =====

const CACHE_CLEAR_CONSEQUENCE_BY_KEY: Record<string, string> = {
    jhs_missav_saved_javdb_cache:
        '本地清单将失去已缓存的影片信息。再次打开时需要逐条查询 JavDB，可能耗时较长或触发限流。MissAV 收藏不会被删除。',
    jhs_other_site: '下次浏览时需要重新查询影片对应的第三方站点。',
    [DMM_VIDEO]: '同时清理「DMM 预览伴生缓存」。下次播放预览时需要重新获取视频和链接。',
    [DMM_LINKS]: '下次打开 DMM 预览时需要重新获取第三方链接。',
    [RATING_KEY]: '下次查看列表时需要重新获取个人评分，不会删除已提交的评价。',
    jhs_translate: '下次浏览时需要重新翻译影片标题。',
    jhs_actress_info: '下次查看时需要重新获取演员资料。',
    jhs_score_info: '下次打开 Top250 或热播榜时需要重新获取评分。',
    jhs_screenShot: '下次浏览时需要重新加载影片截图。',
    jhs_visit_history: '本地访问时间和历史记录将丢失，无法通过重新查询恢复。'
};

function collapsePreview(panel: HTMLElement): void {
    const active = panel.querySelector<HTMLButtonElement>('.view-btn[aria-expanded="true"]');
    if (!active) return;
    active.setAttribute('aria-expanded', 'false');
    active.textContent = '预览';
    const detail = panel.querySelector<HTMLElement>('.jhs-cache-detail:not([hidden])')!;
    detail.hidden = true;
    detail.querySelector('pre')!.textContent = '';
    detail.querySelector('.jhs-cache-preview-note')!.textContent = '';
}

/** 只清理确认框列出的范围；持久化完成后再更新占用，避免仍显示清理前的旧值。 */
async function clearCaches(plugin: SettingPlugin, items: readonly CacheItem[], panel: HTMLElement): Promise<void> {
    collapsePreview(panel);
    panel.setAttribute('aria-busy', 'true');
    panel.querySelectorAll('button').forEach((button) => { button.disabled = true; });
    const status = panel.querySelector<HTMLElement>('#cache-total-size')!;
    status.textContent = '正在清理…';
    try {
        for (const { key } of items) {
            const namespace = getPersistentNamespaceForLegacyKey(key);
            if (key === RATING_KEY) RatingCache.clear();
            else if (namespace) await clearPersistentNamespace(namespace, key);
            else localStorage.removeItem(key);
        }
        show.ok(items.length === plugin.cacheItems.length ? '全部缓存已清理' : `${items[0].text}已清理`);
    } catch (error) {
        clog.error('清理缓存失败', error);
        show.error('未能完成清理，请重新打开设置核对缓存。');
    } finally {
        panel.removeAttribute('aria-busy');
        if (panel.isConnected) refreshAllCacheStats(plugin);
    }
}

function confirmCleanup(plugin: SettingPlugin, item?: CacheItem): void {
    const panel = document.getElementById('cache-panel')!;
    if (panel.getAttribute('aria-busy') === 'true') return;
    const items = item
        ? plugin.cacheItems.filter(({ key }) => key === item.key || (item.key === DMM_VIDEO && key === DMM_LINKS))
        : plugin.cacheItems;
    const total = summarize(items);
    if (!total.complete || !total.count) {
        refreshAllCacheStats(plugin);
        return;
    }
    const scope = item ? `「${escapeText(item.text)}」` : '全部缓存';
    const consequence = item
        ? CACHE_CLEAR_CONSEQUENCE_BY_KEY[item.key] ?? '再次使用时需要重新获取数据。'
        : '本地访问历史将丢失。收藏卡片需逐条查询 JavDB，可能触发限流。评分、翻译、预览等需重新加载。不会删除收藏和清单。';
    const dark = panel.closest('.jhs-settings-shell--dark');
    q(null, {
        title: `清理${scope}？`,
        html: `将删除 <b>${numberFormat.format(total.count)}</b> 条记录，约 <b>${formatSize(total.size)}</b>。` +
            `<p>${consequence}</p><strong>清理后无法撤销。</strong>`,
        confirmText: item ? '确认清理' : '确认清理全部',
        skin: dark ? 'jhs-cache-confirm jhs-cache-confirm--dark' : 'jhs-cache-confirm'
    }, () => { void clearCaches(plugin, items, panel); });
}

export function handleCleanCache(plugin: SettingPlugin, event: Event): void {
    const key = (event.currentTarget as HTMLElement).dataset.key;
    const item = plugin.cacheItems.find((entry) => entry.key === key);
    if (item) confirmCleanup(plugin, item);
}

export function handleCleanAllCache(plugin: SettingPlugin): void {
    confirmCleanup(plugin);
}

/** 就地展开一份有界预览；大缓存不生成全量缩进 JSON，完整内容通过「导出」获取。 */
export function handleViewCache(event: Event): void {
    const button = event.currentTarget as HTMLButtonElement;
    const expanded = button.getAttribute('aria-expanded') === 'true';
    collapsePreview(button.closest<HTMLElement>('#cache-panel')!);
    if (expanded) return;
    const value = readCacheValue(button.dataset.key!);
    const detail = document.getElementById(button.getAttribute('aria-controls')!)!;
    const note = detail.querySelector<HTMLElement>('.jhs-cache-preview-note')!;
    if (!value) {
        detail.querySelector('pre')!.textContent = '暂无数据';
        note.textContent = '';
    } else {
        const preview = buildCachePreview(value);
        detail.querySelector('pre')!.textContent = preview.text;
        note.textContent = preview.truncated
            ? preview.total > preview.shown
                ? `预览已截断：显示前 ${numberFormat.format(preview.shown)} 项，共 ${numberFormat.format(preview.total)} 项；完整内容请使用「导出」。`
                : '内容过大，预览已截断部分字段；完整内容请使用「导出」。'
            : '';
    }
    detail.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    button.textContent = '收起';
    detail.scrollIntoView({ block: 'nearest' });
}

/** .export-btn 点击：导出缓存为 JSON 文件。 */
export function handleExportCache(plugin: SettingPlugin, event: Event): void {
    const cacheKey = String($(event.currentTarget).data('key'));
    const cachedData = readCacheValue(cacheKey);
    if (!cachedData) {
        show.error('缓存为空，无可导出数据');
        return;
    }
    const cacheItem = plugin.cacheItems.find((item) => item.key === cacheKey)!;
    downloadJson(JSON.stringify(cachedData), `${cacheKey}-${new Date().toISOString().split('T')[0]}.json`);
    show.ok(`${cacheItem.text} 已导出`);
}
