/**
 * JavDB 第五栏筛选 —— MissAV 原生收藏状态（已收藏 / 未收藏）。
 *
 * - 数据门槛：仅当 GM 收藏镜像存在且 `ready && count > 0` 时挂载筛选栏；
 *   快照为空或缺失时卸载筛选栏并清理全部 `data-missav-saved-hidden`，
 *   避免完全不用 MissAV 的用户被塞一个恒零的空栏。
 * - 卡片标记：`data-jhs-missav-saved="yes" | "no"` 由渲染模块写入，本模块只读。
 * - 三态交互：复用 `@platform/site/filter-chips`（左键包含 / 右键排除 / 双击单选 /
 *   空白区双击清空 / 零计数芯片保活）。
 * - 交集裁决：复用 `reconcileFilterVisibility`，与清单/状态/预加载/标签四栏精确协同。
 * - 范围复用：`refreshMissavSavedFilterBar(scope)` / `destroyMissavSavedFilterScope(scope)`
 *   供每周推荐浮层等独立 `FilterScope` 调用。
 */

import type { FilterScope } from '@types-app/filter-scope';

import { isVideoListContext } from '@platform/runtime/page-context';
import {
    bindFilterBarInteraction,
    collectChipStates,
    FILTER_CHANGE_EVENT,
    initFilterChip,
    matchesIncludeExclude,
    readFilterSelections,
    type ChipFilterState
} from '@platform/site/filter-chips';
import {
    isHiddenByUnknownScript,
    mountScopedFilterBar,
    queryFilterControls,
    queryFilterItems,
    reconcileFilterVisibility
} from '@platform/site/filter-scope';
import { FILTER_BAR_PRIORITY, FILTER_STACK_CLASS, ensureFilterStack } from '@platform/site/list-mount';
import { siteSelector } from '@platform/site/selectors';

import {
    FILTER_CHIP_CLASS,
    javdbMissavSavedFilterBarHtml
} from '@components/car-status-sync/javdb-missav-saved';

import type { MissavSavedIndex } from '@plugins/car-status-sync/missav-saved-protocol';

/** 本栏隐藏卡片使用的属性（与其他筛选插件协同安全，各占一属性）。 */
export const MISSAV_SAVED_HIDDEN_ATTR = 'data-missav-saved-hidden';

/** 收藏镜像更新后派发（供每周推荐等独立筛选范围刷新计数/显隐）。 */
export const MISSAV_SAVED_INDEX_EVENT = 'jhs:missav-saved-index';

/** 卡片渲染模块写入的收藏标记属性。 */
export const CARD_SAVED_ATTR = 'data-jhs-missav-saved';

/** 芯片值：已收藏。 */
export const SAVED_VALUE = 'saved';
/** 芯片值：未收藏。 */
export const UNSAVED_VALUE = 'unsaved';

const BAR_SELECTOR = '.jhs-missav-saved-filter-bar';
const CHIP_SELECTOR = `.${FILTER_CHIP_CLASS}`;
const INCLUDE_CLASS = 'active';

/** 其他筛选/隐藏插件占用的属性：计数跳过这些卡片，只反映实际可见卡片。 */
const OTHER_HIDDEN_ATTRS = [
    'data-hide',
    'data-lrs-hidden',
    'data-status-tag-hidden',
    'data-video-lists-tag-hidden',
    'data-preload-hidden',
    'data-site-tag-hidden'
];

/** 当前 MissAV 收藏镜像（`null` = 无数据）。 */
let currentIndex: MissavSavedIndex | null = null;

/** 每个筛选栏的外层变更监听清理函数。 */
const barCleanups = new WeakMap<HTMLElement, () => void>();

/** 写入当前收藏索引（插件在首次读取与 GM 变更时调用）。 */
export function setMissavSavedFilterData(index: MissavSavedIndex | null): void {
    currentIndex = index;
}

/** 当前索引是否具备可筛选数据。 */
export function hasMissavSavedFilterData(): boolean {
    return currentIndex !== null && currentIndex.ready && currentIndex.count > 0;
}

/** 解析组件 HTML 为单个元素。 */
function parseElement(html: string): HTMLElement | null {
    const template = document.createElement('template');
    template.innerHTML = html.trim();
    return template.content.firstElementChild as HTMLElement | null;
}

/**
 * 收集本范围内各芯片计数（排除被其他筛选/隐藏插件屏蔽的卡片）。
 *
 * @param scope 可选独立筛选范围
 * @returns `{ saved, unsaved }` 卡片数
 */
export function collectMissavSavedCounts(scope?: FilterScope): { saved: number; unsaved: number } {
    let saved = 0;
    let unsaved = 0;
    queryFilterItems(scope).forEach((item: Element) => {
        if (OTHER_HIDDEN_ATTRS.some((attribute) => item.hasAttribute(attribute))) return;
        if (item.getAttribute(CARD_SAVED_ATTR) === 'yes') saved++;
        else unsaved++;
    });
    return { saved, unsaved };
}

/**
 * 按包含/排除芯片维护 `data-missav-saved-hidden` 并走多栏交集显隐。
 *
 * @param scope 可选独立筛选范围
 */
function applyMissavSavedFilter(scope?: FilterScope): void {
    const selections = readFilterSelections(queryFilterControls(CHIP_SELECTOR, scope), INCLUDE_CLASS);
    queryFilterItems(scope).forEach((item: Element) => {
        // 主列表：被基础屏蔽或未知脚本隐藏的卡片不归本栏裁决，先摘掉自己的标记，
        // 避免清空筛选时 `reconcileFilterVisibility` 把它们重新显示出来。
        if (!scope && (item.hasAttribute('data-hide') || isHiddenByUnknownScript(item as HTMLElement))) {
            if (item.hasAttribute(MISSAV_SAVED_HIDDEN_ATTR)) {
                item.removeAttribute(MISSAV_SAVED_HIDDEN_ATTR);
                reconcileFilterVisibility(item);
            }
            return;
        }
        const saved = item.getAttribute(CARD_SAVED_ATTR) === 'yes';
        const shouldShow = matchesIncludeExclude(selections, (values) =>
            values.has(saved ? SAVED_VALUE : UNSAVED_VALUE)
        );
        if (shouldShow) {
            if (item.hasAttribute(MISSAV_SAVED_HIDDEN_ATTR)) {
                item.removeAttribute(MISSAV_SAVED_HIDDEN_ATTR);
                reconcileFilterVisibility(item);
            }
            return;
        }
        item.setAttribute(MISSAV_SAVED_HIDDEN_ATTR, '');
        reconcileFilterVisibility(item);
    });
}

/** 读取筛选栏内当前芯片三态（保活刷新用）。 */
function readChipStates(bar: HTMLElement): { saved: ChipFilterState; unsaved: ChipFilterState } {
    const states = collectChipStates(bar, CHIP_SELECTOR, INCLUDE_CLASS);
    return {
        saved: states.get(SAVED_VALUE) ?? 'none',
        unsaved: states.get(UNSAVED_VALUE) ?? 'none'
    };
}

/** 用最新计数重新渲染芯片（保留包含/排除状态），并重新绑定无障碍初始化。 */
function renderChips(bar: HTMLElement, scope?: FilterScope): void {
    const states = readChipStates(bar);
    const counts = collectMissavSavedCounts(scope);
    const html = javdbMissavSavedFilterBarHtml({
        savedCount: counts.saved,
        unsavedCount: counts.unsaved,
        savedState: states.saved,
        unsavedState: states.unsaved
    });
    const fresh = parseElement(html);
    if (!fresh) return;
    bar.replaceChildren(...Array.from(fresh.childNodes));
    bar.querySelectorAll<HTMLElement>(CHIP_SELECTOR).forEach((chip) => {
        const initial = chip.dataset.value === UNSAVED_VALUE ? states.unsaved : states.saved;
        initFilterChip(chip, { includeClass: INCLUDE_CLASS, initialState: initial });
    });
}

/**
 * 构建并按优先级挂载筛选栏（幂等）。
 *
 * @param scope 可选独立筛选范围
 * @returns 已挂载的筛选栏；无数据或无挂载点时返回 null
 */
export function buildMissavSavedFilterBar(scope?: FilterScope): HTMLElement | null {
    if (!hasMissavSavedFilterData()) return null;
    const existing = queryFilterControls<HTMLElement>(BAR_SELECTOR, scope)[0];
    if (existing) return existing;
    if (!scope && !ensureFilterStack()) return null;

    const counts = collectMissavSavedCounts(scope);
    const bar = parseElement(
        javdbMissavSavedFilterBarHtml({ savedCount: counts.saved, unsavedCount: counts.unsaved })
    );
    if (!bar) return null;

    const refreshChips = (): void => {
        renderChips(bar, scope);
        applyMissavSavedFilter(scope);
    };

    bindFilterBarInteraction(bar, {
        chipSelector: CHIP_SELECTOR,
        includeClass: INCLUDE_CLASS,
        onChange: () => applyMissavSavedFilter(scope),
        onRefresh: () => renderChips(bar, scope)
    });

    renderChips(bar, scope);
    if (!mountScopedFilterBar(bar, FILTER_BAR_PRIORITY.missavSaved, scope)) return null;

    // 主列表：其他栏的包含/排除会改变「被其他栏隐藏」的卡片集合，本栏计数随之变化。
    // 监听栈容器而非直接父级（三栏同行收折后父级是紧凑行，收不到状态/清单栏的事件）。
    // 推荐浮层由外层协调器统一调度，不在此挂监听。
    if (!scope) {
        const container = bar.closest<HTMLElement>(`.${FILTER_STACK_CLASS}`) ?? bar.parentElement;
        if (container) {
            const onOtherBarChange = (event: Event): void => {
                const detail = (event as CustomEvent<{ bar?: Element }>).detail;
                if (detail?.bar === bar) return;
                refreshChips();
            };
            container.addEventListener(FILTER_CHANGE_EVENT, onOtherBarChange);
            barCleanups.set(bar, () => container.removeEventListener(FILTER_CHANGE_EVENT, onOtherBarChange));
        }
    }

    applyMissavSavedFilter(scope);
    return bar;
}

/** 卸载指定范围内的筛选栏与隐藏标记（数据为空时也走这里）。 */
function clearScope(scope?: FilterScope): void {
    queryFilterControls<HTMLElement>(BAR_SELECTOR, scope).forEach((bar) => {
        barCleanups.get(bar)?.();
        barCleanups.delete(bar);
        bar.remove();
    });
    queryFilterItems(scope).forEach((item: Element) => {
        if (!item.hasAttribute(MISSAV_SAVED_HIDDEN_ATTR)) return;
        item.removeAttribute(MISSAV_SAVED_HIDDEN_ATTR);
        reconcileFilterVisibility(item);
    });
}

/**
 * 刷新筛选栏：无有效收藏镜像时卸载并清理；有数据时更新计数并重新应用筛选。
 *
 * @param scope 可选独立筛选范围（每周推荐浮层等）
 */
export function refreshMissavSavedFilterBar(scope?: FilterScope): void {
    if (!hasMissavSavedFilterData()) {
        clearScope(scope);
        return;
    }
    const bar = queryFilterControls<HTMLElement>(BAR_SELECTOR, scope)[0];
    if (bar) {
        renderChips(bar, scope);
        applyMissavSavedFilter(scope);
        return;
    }
    // 主列表以外（如详情页）不凭空创建筛选栈。
    if (!scope && !isVideoListContext() && !document.querySelector(siteSelector('listItem'))) return;
    buildMissavSavedFilterBar(scope);
}

/**
 * 销毁指定范围的筛选栏与全部本栏隐藏标记。
 *
 * @param scope 可选独立筛选范围
 */
export function destroyMissavSavedFilterScope(scope?: FilterScope): void {
    clearScope(scope);
}