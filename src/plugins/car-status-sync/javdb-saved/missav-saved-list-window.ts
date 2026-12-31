/**
 * 虚拟瀑布流窗口计算与增量 DOM 协调（从 `missav-saved-list-page.ts` 拆出）。
 *
 * - 使用 `offsetTop` 链读取列表容器文档偏移（避免滚动帧内 `getBoundingClientRect()` 触发布局回流）；
 * - 以 `paddingTop` / `paddingBottom` 撑开真实滚动高度，兼容 Grid 与 Flex 布局且不污染列表容器子节点；
 * - 增量协调仅新增入屏节点、移除屏外节点，保留仍在视口内的卡片 DOM（不重载图片与徽标）。
 */

import {
    sortWithPageSort,
    type PageSortKey
} from '@kernel/util-sort';

import { siteSelector } from '@platform/site/selectors';
import type { MissavSavedListSort } from '@components/car-status-sync/missav-saved-list';
import type { MissavSavedJavdbCacheEntry } from './missav-saved-list-cache';

export const MSL_HEADER_ID = 'jhs-msl-header';
export const MSL_LIST_ID = 'jhs-msl-list';
export const MSL_STATUS_ID = 'jhs-msl-pagination';

/** 虚拟窗口默认行高（px）与上下预渲染行数（上下各保留 8 行缓冲，减少快滑销毁重建并提前预取封面）。 */
export const MSL_DEFAULT_ROW_HEIGHT_PX = 360;
export const MSL_OVERSCAN_ROWS = 8;

export interface MissavSavedListShell {
    header: HTMLElement;
    list: HTMLElement;
    status: HTMLElement;
}

/** 从 URL 解析排序方式（瀑布流无分页参数）。 */
export function parseListRouteParams(search: string = window.location.search): {
    sort: MissavSavedListSort;
} {
    const params = new URLSearchParams(search);
    return { sort: params.get('sort') === 'code' ? 'code' : 'order' };
}

/**
 * 幂等挂载本地清单宿主骨架（标题/工具栏 + 空影片列表容器 + 瀑布流状态栏）。
 *
 * 在 `boot.ts`（`processPlugins()` 前）同步调用，确保并发启动的列表插件立刻可见列表容器。
 * 若容器缺失（如未登录返回 401 空页）则返回 null。
 */
export function ensureMissavSavedListShell(): MissavSavedListShell | null {
    const existingHeader = document.getElementById(MSL_HEADER_ID);
    const existingList = document.getElementById(MSL_LIST_ID);
    const existingStatus = document.getElementById(MSL_STATUS_ID);
    if (existingHeader && existingList && existingStatus) {
        return { header: existingHeader, list: existingList, status: existingStatus };
    }

    const container = document.querySelector<HTMLElement>(siteSelector('section'));
    if (!container) return null;

    const listBaseSelector = siteSelector('list').split(':')[0];
    const listBaseClass = listBaseSelector.replace(/^\./, '');
    const clearSelectors = [
        ':scope > .box',
        `:scope > ${siteSelector('emptyMessage')}`,
        `:scope > ${siteSelector('sectionTitle')}`,
        ':scope > form',
        ':scope > #sort-toggle-btn',
        `:scope > ${listBaseSelector}:not(#${MSL_LIST_ID})`,
        `:scope > ${siteSelector('paginationNav')}`
    ].join(', ');
    container.querySelectorAll(clearSelectors).forEach((node) => node.remove());

    const header = document.createElement('div');
    header.id = MSL_HEADER_ID;
    const list = document.createElement('div');
    list.id = MSL_LIST_ID;
    list.className = `${listBaseClass} h cols-4 vcols-8`;
    const status = document.createElement('div');
    status.id = MSL_STATUS_ID;

    container.append(header, list, status);
    return { header, list, status };
}

export interface VirtualWindowRange {
    start: number;
    end: number;
    padTop: number;
    padBottom: number;
}

/** 根据视口宽度估算初始列数（挂载后由真实元素位置校准）。 */
export function estimateColumns(viewportWidth: number): number {
    if (viewportWidth > 0 && viewportWidth < 640) return 2;
    if (viewportWidth > 0 && viewportWidth < 960) return 3;
    return 4;
}

/** 沿 `offsetParent` 链读取元素相对于文档顶部的偏移量。 */
function getDocumentOffsetTop(el: HTMLElement): number {
    let top = 0;
    let current: HTMLElement | null = el;
    while (current) {
        top += current.offsetTop;
        current = current.offsetParent instanceof HTMLElement ? current.offsetParent : null;
    }
    return top;
}

/** 计算当前滚动位置对应的 `[start, end)` 渲染切片与上下留白高度。 */
export function computeVisibleRange(
    listEl: HTMLElement,
    total: number,
    cols: number,
    rowHeight: number
): VirtualWindowRange {
    if (total === 0) return { start: 0, end: 0, padTop: 0, padBottom: 0 };

    const safeCols = Math.max(1, cols);
    const totalRows = Math.ceil(total / safeCols);
    const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
    const viewportH = window.innerHeight || 900;
    const listTop = getDocumentOffsetTop(listEl);
    const relTop = Math.max(0, scrollY - listTop);
    const relBottom = Math.max(0, scrollY + viewportH - listTop);

    const firstRow = Math.max(0, Math.floor(relTop / rowHeight) - MSL_OVERSCAN_ROWS);
    const lastRow = Math.min(totalRows, Math.ceil(relBottom / rowHeight) + MSL_OVERSCAN_ROWS);
    const start = Math.min(total, firstRow * safeCols);
    const end = Math.min(total, Math.max(start, lastRow * safeCols));
    return {
        start,
        end,
        padTop: firstRow * rowHeight,
        padBottom: Math.max(0, totalRows - lastRow) * rowHeight
    };
}

/** 浅比较两个有序番号列表是否完全一致（避免筛选结果未变时强制重建整个视口窗口 DOM）。 */
export function areCarListsEqual(a: readonly string[], b: readonly string[]): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false;
    }
    return true;
}

/** 滚屏时就地刷新状态条与顶部渲染计数（不重建 HTML），避免触发上方重排。 */
export function updateWaterfallStatusAndCount(
    headerEl: HTMLElement,
    statusEl: HTMLElement,
    total: number,
    start: number,
    end: number,
    fallbackHtml: () => string,
    updateHeaderCount: boolean
): void {
    const renderedCount = Math.max(0, end - start);
    const statusBar = statusEl.querySelector('.jhs-msl-waterfall-status');
    if (statusBar && total > 0) {
        const rangeText =
            renderedCount > 0 ? `当前 DOM 渲染第 ${start + 1}–${end} 条` : '当前视口无挂载条目';
        statusBar.textContent = `懒加载瀑布流 · 共 ${total} 部 · ${rangeText}（滚动按需渲染，未入屏卡片不占 DOM）`;
    } else {
        statusEl.innerHTML = fallbackHtml();
    }
    if (updateHeaderCount) {
        const renderedEl = headerEl.querySelector('.jhs-msl-stat-rendered');
        if (renderedEl) renderedEl.textContent = `视口渲染 ${renderedCount}/${total}`;
    }
}

/** 依据基础排序与可选内容排序（名称/评分/时间）计算全量有序番号列表。 */
export function orderMissavSavedCars(
    baseCars: readonly string[],
    sort: MissavSavedListSort,
    pageSort: PageSortKey | null,
    cache: ReadonlyMap<string, MissavSavedJavdbCacheEntry>
): string[] {
    const ordered = sort === 'code' ? [...baseCars].sort() : [...baseCars];
    if (!pageSort) return ordered;
    return sortWithPageSort(ordered, pageSort, (carNum) => {
        const entry = cache.get(carNum);
        return entry?.status === 'hit'
            ? { name: carNum, scoreText: entry.movie.scoreText, dateText: entry.movie.releaseDate }
            : { name: carNum, scoreText: '', dateText: '' };
    });
}

/** 汇总当前可见列表中各槽位状态计数（供头部进度条与统计展示）。 */
export function summarizeSlotStates(
    cars: readonly string[],
    slotStates: ReadonlyMap<string, { kind: string }>
): { hitCount: number; missCount: number; pendingCount: number; errorCount: number } {
    let hitCount = 0;
    let missCount = 0;
    let pendingCount = 0;
    let errorCount = 0;
    for (const carNum of cars) {
        const kind = slotStates.get(carNum)?.kind;
        if (kind === 'hit') hitCount++;
        else if (kind === 'miss') missCount++;
        else if (kind === 'error' || kind === 'blocked') errorCount++;
        else pendingCount++;
    }
    return { hitCount, missCount, pendingCount, errorCount };
}

/** 依据真实已挂载节点校准列数与行高（不可测量时返回 null）。 */
export function measureListLayout(
    listEl: HTMLElement,
    currentCols: number,
    currentRowHeight: number
): { cols: number; rowHeight: number } | null {
    const children = Array.from(listEl.children).filter(
        (node): node is HTMLElement => node instanceof HTMLElement
    );
    if (children.length < 2) return null;
    const firstTop = children[0].offsetTop;
    const firstHeight = children[0].getBoundingClientRect?.().height ?? 0;
    if (firstHeight < 40) return null;

    let nextCols = 1;
    let prevRowTop = firstTop;
    const rowDeltas: number[] = [];
    for (let i = 1; i < children.length; i++) {
        const top = children[i].offsetTop;
        if (rowDeltas.length === 0 && Math.abs(top - firstTop) <= 4) {
            nextCols++;
        } else if (top - prevRowTop > 40) {
            rowDeltas.push(Math.round(top - prevRowTop));
            prevRowTop = top;
        }
    }
    // 取多行行高的中位数（无多行时退回首卡高 + 16），避免单行标题折行导致行高来回抖动
    const nextRowHeight =
        rowDeltas.length > 0
            ? [...rowDeltas].sort((a, b) => a - b)[Math.floor(rowDeltas.length / 2)]
            : Math.round(firstHeight + 16);
    if (nextRowHeight < 80) return null;

    const changed = nextCols !== currentCols || Math.abs(nextRowHeight - currentRowHeight) > 8;
    return changed ? { cols: Math.max(1, nextCols), rowHeight: nextRowHeight } : null;
}

/** 解析单节点 HTML 字符串。 */
export function parseSingleElement(html: string): HTMLElement | null {
    const tpl = document.createElement('template');
    tpl.innerHTML = html.trim();
    return tpl.content.firstElementChild as HTMLElement | null;
}

/** 可被 AbortSignal 中止的延时。 */
export function sleepAbortable(ms: number, signal: AbortSignal): Promise<void> {
    if (ms <= 0 || signal.aborted) return Promise.resolve();
    return new Promise((resolve) => {
        const timer = setTimeout(() => {
            signal.removeEventListener('abort', onAbort);
            resolve();
        }, ms);
        const onAbort = (): void => {
            clearTimeout(timer);
            resolve();
        };
        signal.addEventListener('abort', onAbort, { once: true });
    });
}

/** 增量协调视口窗口 DOM：保留窗口内既有节点，移除屏外节点，按序插入新入屏节点。 */
export function reconcileWindowDom(
    listEl: HTMLElement,
    targetCars: readonly string[],
    force: boolean,
    createCardElement: (carNum: string) => HTMLElement | null
): void {
    const targetSet = new Set(targetCars);
    const mounted = new Map<string, HTMLElement>();

    for (const child of Array.from(listEl.children)) {
        if (!(child instanceof HTMLElement)) continue;
        const carNum = child.dataset.jhsMslCar ?? '';
        if (!carNum || !targetSet.has(carNum) || force) {
            child.remove();
        } else {
            mounted.set(carNum, child);
        }
    }

    let cursor: Element | null = listEl.firstElementChild;
    for (const carNum of targetCars) {
        const existing = mounted.get(carNum);
        if (existing) {
            if (existing === cursor) {
                cursor = cursor.nextElementSibling;
            } else {
                listEl.insertBefore(existing, cursor);
            }
            continue;
        }
        const next = createCardElement(carNum);
        if (next) listEl.insertBefore(next, cursor);
    }
}
