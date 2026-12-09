import type { FilterScope } from '@types-app/filter-scope';

import { bindFilterStackDragReorder } from '@platform/site/filter-bar-order';
import { bindFilterContainerClear } from '@platform/site/filter-chips';
import { attachFilterShell } from '@platform/site/filter-shell';
import { mountFilterBar, placeFilterBar } from '@platform/site/list-mount';
import { siteSelector } from '@platform/site/selectors';

/** 默认只查主页面控件，避免浮层的 active 芯片或筛选栏串入主流。 */
export function queryFilterControls<T extends Element = HTMLElement>(selector: string, scope?: FilterScope): NodeListOf<T> {
    return (scope?.root ?? document).querySelectorAll<T>(
        scope ? selector : `${selector}:not([data-jhs-filter-scope], [data-jhs-filter-scope] *)`
    );
}

const HIDDEN_ATTRIBUTES = [
    'data-hide',
    'data-lrs-hidden',
    'data-status-tag-hidden',
    'data-video-lists-tag-hidden',
    'data-preload-hidden',
    'data-site-tag-hidden',
    'data-missav-saved-hidden'
];

/** 已知隐藏标记的合并结果，供同一区域的多栏筛选组成交集。 */
export function hasFilterHiddenMarker(item: Element): boolean {
    return HIDDEN_ATTRIBUTES.some((attribute) => item.hasAttribute(attribute));
}

/** 被未知外部脚本隐藏（display:none 且不带任何已知筛选/屏蔽标记）时跳过，避免误恢复。 */
export function isHiddenByUnknownScript(item: HTMLElement): boolean {
    return item.style.display === 'none' && !hasFilterHiddenMarker(item);
}

/**
 * 判断卡片是否被除 `ownHiddenAttr` 之外的其他已知筛选/屏蔽标记（或未知外部脚本）隐藏。
 *
 * 供多维交叉筛选计数（Faceted Counts）使用：本栏计数忽略本栏自身隐藏标记以保留多选切换能力，
 * 同时实时反映其他所有筛选栏的过滤结果。
 */
export function isHiddenByOtherFilters(item: Element, ownHiddenAttr: string): boolean {
    if (HIDDEN_ATTRIBUTES.some((attr) => attr !== ownHiddenAttr && item.hasAttribute(attr))) {
        return true;
    }
    return isHiddenByUnknownScript(item as HTMLElement);
}

/** 每栏只维护自己的标记，最终显隐不能清除另一栏或基础屏蔽的决定。 */
export function reconcileFilterVisibility(item: Element): void {
    (item as HTMLElement).style.display = hasFilterHiddenMarker(item) ? 'none' : '';
}

/** 卡片查询共用一处范围规则，默认继续使用主列表筛选范围。 */
export function queryFilterItems<T extends Element = HTMLElement>(scope?: FilterScope, suffix = ''): NodeListOf<T> {
    return (scope?.root ?? document).querySelectorAll<T>(`${scope?.itemSelector ?? siteSelector('filterItem')}${suffix}`);
}

/**
 * 保留主页面顺序权威，浮层中的各栏也按相同顺序独立成行并支持拖放排序与空白区双击清空。
 *
 * 与主列表共用 `placeFilterBar`：命名空间挂载点同样获得五栏独立展开与自定义顺序同步。
 */
export function mountScopedFilterBar(bar: HTMLElement, priority: number, scope?: FilterScope): boolean {
    if (!scope) return mountFilterBar(bar, priority);
    bindFilterContainerClear(scope.mount);
    bindFilterStackDragReorder(scope.mount);
    attachFilterShell(scope.mount, {
        theme: 'javdb',
        persistExpanded: false,
        scoped: true,
        countItems: () => {
            const items = queryFilterItems<HTMLElement>(scope);
            let visible = 0;
            for (const item of Array.from(items)) {
                if (item.style.display !== 'none') visible++;
            }
            return { visible, total: items.length };
        }
    });
    bar.dataset.jhsFilterScope ||= 'local';
    placeFilterBar(scope.mount, bar, priority);
    return true;
}
