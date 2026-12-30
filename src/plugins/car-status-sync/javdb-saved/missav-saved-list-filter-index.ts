/**
 * 本地「MissAV 收藏清单」全量离屏筛选元信息池。
 *
 * 目的：虚拟瀑布流只挂载视口内卡片 DOM（未入屏不渲染），但顶部四根宿主筛选栏
 * （清单 / 状态 / 预加载 / 标签）需要读取**全量**条目计数并在全量集合上做交叉过滤。
 *
 * 设计：
 * - 在内存中维护一份**永不挂进 document** 的轻量 detached stub 元素（无图片、无布局、无回流、
 *   不被 `ListPagePlugin` 等 DOM 扫描误伤），通过 `setPrimaryFilterDatasetProvider()` 暴露给 `filter-scope.ts`；
 * - 聚合四类本地元数据：`car_list`（状态）、`VltDb`（所属清单）、`missavSavedJavdb` 缓存（原生标签 + MissAV）、
 *   `otherSite` 缓存（MissAV 预加载状态）；
 * - 刷新时保留既有 `data-*-hidden` 筛选标记，不打断用户当前选中芯片；
 * - 任一筛选栏修改 stub 隐藏标记后回调控制器，按过滤后的集合重排虚拟瀑布流（无空格洞）。
 */

import {
    BLOCKED_TEXT,
    FAVORITED_TEXT,
    FAVORITE_ACTION,
    FILTER_ACTION,
    HAS_WATCH_ACTION,
    WATCHED_TEXT
} from '@constants/status';
import { STATUS_FILTER_DATA_EVENT } from '@constants/weekly-recommend';

import { normalizeCarNum } from '@kernel/car-num';
import { FILTER_CHANGE_EVENT } from '@platform/site/filter-chips';
import {
    hasFilterHiddenMarker,
    setPrimaryFilterDatasetProvider
} from '@platform/site/filter-scope';
import { siteSelector } from '@platform/site/selectors';
import { readPersistentEntries } from '@platform/storage/persistent-data-store';
import { escapeAttr, escapeText } from '@platform/ui/jsx-to-string';

import { MISSAV_SAVED_INDEX_EVENT } from '@plugins/car-status-sync/javdb-saved/javdb-missav-saved-render';
import { VltDb } from '@plugins/video-lists-tag/video-lists-tag.contract';

import type { MissavSavedJavdbCacheEntry } from './missav-saved-list-cache';

const HIDDEN_MARKERS = [
    'data-hide',
    'data-lrs-hidden',
    'data-status-tag-hidden',
    'data-video-lists-tag-hidden',
    'data-preload-hidden',
    'data-site-tag-hidden'
] as const;

const CLS_VIDEO_TITLE = siteSelector('listTitle').replace(/^\./, '');
const OTHER_SITE_KEY = 'jhs_other_site';

interface RefreshableFilterBar extends Element {
    _refreshChips?: () => void;
    _applyFilter?: () => void;
}

interface CarStatusInfo {
    label: string;
}

interface ListTagInfo {
    name: string;
    bg?: string;
    text?: string;
}

/** 仅根据状态值映射与 `ListPagePlugin` 一致的状态标签文案。 */
function statusLabelForAction(status: string | undefined): string {
    if (status === FAVORITE_ACTION) return FAVORITED_TEXT;
    if (status === HAS_WATCH_ACTION) return WATCHED_TEXT;
    if (status === FILTER_ACTION) return BLOCKED_TEXT;
    return '';
}

function buildStubInnerHtml(
    carNum: string,
    statusLabel: string,
    listTags: readonly ListTagInfo[],
    cacheEntry: MissavSavedJavdbCacheEntry | undefined,
    preloadStatus: string
): string {
    const parts: string[] = [`<div class="${escapeAttr(CLS_VIDEO_TITLE)}"><strong>${escapeText(carNum)}</strong></div>`];
    if (statusLabel) {
        parts.push(
            `<span class="tag is-success status-tag" data-jhs-status-label="${escapeAttr(statusLabel)}">${escapeText(statusLabel)}</span>`
        );
    }
    for (const tag of listTags) {
        const bgAttr = tag.bg ? ` data-jhs-chip-bg="${escapeAttr(tag.bg)}"` : '';
        const textAttr = tag.text ? ` data-jhs-chip-text="${escapeAttr(tag.text)}"` : '';
        parts.push(`<span class="jhs-vlt-tag-link"${bgAttr}${textAttr}>${escapeText(tag.name)}</span>`);
    }
    const nativeTags = cacheEntry?.status === 'hit' ? cacheEntry.movie.tags : [];
    const tagSpans = nativeTags
        .map((tag) => `<span class="${escapeAttr(tag.className)}">${escapeText(tag.text)}</span>`)
        .join('');
    parts.push(
        `<div class="tags has-addons">${tagSpans}<span class="tag is-danger is-light jhs-javdb-missav-inline-tag">MissAV</span></div>`
    );
    if (preloadStatus === 'success' || preloadStatus === 'failed') {
        parts.push(
            `<div class="jhs-preload-status"><span class="jhs-ps-badge jhs-ps-${preloadStatus}"></span></div>`
        );
    }
    return parts.join('');
}

/** 通知主筛选栈内所有已挂载的筛选栏重算（可选先重应用当前筛选标记以覆盖新增/更新节点）。 */
function notifyFilterBarsRefresh(reapply: boolean): void {
    const bars = document.querySelectorAll<RefreshableFilterBar>(
        '.jhs-vlt-filter-bar, .jhs-site-tag-filter-bar, .status-tag-filter-bar, .preload-filter-bar'
    );
    if (reapply) {
        bars.forEach((bar) => {
            bar._applyFilter?.();
        });
    }
    bars.forEach((bar) => {
        bar._refreshChips?.();
    });
    const stack = document.querySelector('.jhs-filter-stack');
    if (stack) {
        stack.dispatchEvent(
            new CustomEvent(FILTER_CHANGE_EVENT, { bubbles: true, detail: { bar: null } })
        );
    }
    document.dispatchEvent(new CustomEvent(STATUS_FILTER_DATA_EVENT));
    document.dispatchEvent(new CustomEvent(MISSAV_SAVED_INDEX_EVENT, { detail: { index: null } }));
}

export class MissavSavedListFilterIndex {
    private stubsByCar = new Map<string, HTMLElement>();
    private orderedStubs: HTMLElement[] = [];
    private statusByCar = new Map<string, CarStatusInfo>();
    private listTagsByCar = new Map<string, ListTagInfo[]>();
    private preloadByCar = new Map<string, string>();
    private metadataLoaded = false;

    constructor(private readonly onVisibilityChange: () => void) {}

    /** 注册全局主列表虚拟筛选数据集提供器。 */
    install(): void {
        setPrimaryFilterDatasetProvider({
            getItems: (suffix = '') => {
                if (!suffix) return this.orderedStubs;
                return this.orderedStubs.filter((el) => {
                    try {
                        return el.matches(suffix);
                    } catch {
                        return false;
                    }
                });
            },
            onVisibilityChange: () => this.onVisibilityChange()
        });
    }

    /** 释放全局提供器并清空内存节点。 */
    dispose(): void {
        setPrimaryFilterDatasetProvider(null);
        this.stubsByCar.clear();
        this.orderedStubs = [];
    }

    /** 一次性读取 `car_list`、清单归属与外站预加载缓存（后续仅在缓存命中时增量刷新 stub）。 */
    async loadExternalMetadata(orderedCars: readonly string[]): Promise<void> {
        const nextStatus = new Map<string, CarStatusInfo>();
        const nextLists = new Map<string, ListTagInfo[]>();
        const nextPreload = new Map<string, string>();

        if (typeof storageManager !== 'undefined' && typeof storageManager?.getCarList === 'function') {
            try {
                const carList = await storageManager.getCarList();
                for (const rec of carList) {
                    const key = normalizeCarNum(rec.carNum, 'upper');
                    const label = statusLabelForAction(rec.status);
                    if (key && label) nextStatus.set(key, { label });
                }
            } catch {
                /* 无主库时降级为空 */
            }
        }

        if (orderedCars.length > 0 && typeof indexedDB !== 'undefined') {
            try {
                const listsMap = await VltDb.queryMoviesLists([...orderedCars]);
                for (const [rawCode, lists] of Object.entries(listsMap)) {
                    const key = normalizeCarNum(rawCode, 'upper');
                    const tags: ListTagInfo[] = lists
                        .filter((entry) => Boolean(entry.name))
                        .map((entry) => ({
                            name: entry.name,
                            ...(entry.style?.bg ? { bg: entry.style.bg } : {}),
                            ...(entry.style?.text ? { text: entry.style.text } : {})
                        }));
                    if (key && tags.length > 0) nextLists.set(key, tags);
                }
            } catch {
                /* VLT 未初始化时降级为空 */
            }
        }

        if (orderedCars.length > 0) {
            try {
                const keys = orderedCars.map((carNum) => `${carNum}_missAv`);
                const entries = await readPersistentEntries<unknown>('otherSite', keys, OTHER_SITE_KEY);
                for (const carNum of orderedCars) {
                    const val = entries[`${carNum}_missAv`];
                    if (val === undefined) continue;
                    nextPreload.set(carNum, val ? 'success' : 'failed');
                }
            } catch {
                /* 预加载缓存不可用时降级为空 */
            }
        }

        this.statusByCar = nextStatus;
        this.listTagsByCar = nextLists;
        this.preloadByCar = nextPreload;
        this.metadataLoaded = true;
    }

    /** 根据全量番号与当前缓存重建或增量更新离屏元信息节点（保留既有筛选隐藏标记）。 */
    sync(
        orderedCars: readonly string[],
        cache: ReadonlyMap<string, MissavSavedJavdbCacheEntry>
    ): void {
        const nextStubs: HTMLElement[] = [];
        const nextMap = new Map<string, HTMLElement>();

        for (const carNum of orderedCars) {
            const prev = this.stubsByCar.get(carNum);
            const stub = prev ?? document.createElement('div');
            if (!prev) {
                stub.className = 'item';
                stub.dataset.jhsMslCar = carNum;
            }
            const preservedMarks: string[] = [];
            if (prev) {
                for (const attr of HIDDEN_MARKERS) {
                    if (prev.hasAttribute(attr)) preservedMarks.push(attr);
                }
            }
            stub.innerHTML = buildStubInnerHtml(
                carNum,
                this.statusByCar.get(carNum)?.label ?? '',
                this.listTagsByCar.get(carNum) ?? [],
                cache.get(carNum),
                this.preloadByCar.get(carNum) ?? ''
            );
            for (const attr of preservedMarks) stub.setAttribute(attr, '');
            stub.style.display = hasFilterHiddenMarker(stub) ? 'none' : '';
            nextMap.set(carNum, stub);
            nextStubs.push(stub);
        }

        this.stubsByCar = nextMap;
        this.orderedStubs = nextStubs;
        if (this.metadataLoaded || orderedCars.length > 0) {
            notifyFilterBarsRefresh(true);
        }
    }

    /** 更新单个已命中缓存条目的离屏元信息并重应用筛选、刷新计数。 */
    updateEntry(carNum: string, entry: MissavSavedJavdbCacheEntry): void {
        const stub = this.stubsByCar.get(carNum);
        if (!stub) return;
        stub.innerHTML = buildStubInnerHtml(
            carNum,
            this.statusByCar.get(carNum)?.label ?? '',
            this.listTagsByCar.get(carNum) ?? [],
            entry,
            this.preloadByCar.get(carNum) ?? ''
        );
        stub.style.display = hasFilterHiddenMarker(stub) ? 'none' : '';
        notifyFilterBarsRefresh(true);
    }

    /** 返回未被任何筛选栏隐藏的全量番号子集（保序）。 */
    getVisibleCars(orderedCars: readonly string[]): string[] {
        return orderedCars.filter((carNum) => {
            const stub = this.stubsByCar.get(carNum);
            return !stub || !hasFilterHiddenMarker(stub);
        });
    }
}
