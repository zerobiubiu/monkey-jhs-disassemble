import type { FilterScope } from '@types-app/filter-scope';

import { bindFilterStackDragReorder } from '@platform/site/filter-bar-order';
import { bindFilterContainerClear } from '@platform/site/filter-chips';
import { attachFilterShell } from '@platform/site/filter-shell';
import { mountFilterBar, placeFilterBar, setMainListCountProvider } from '@platform/site/list-mount';
import { siteSelector } from '@platform/site/selectors';

/** 默认只查主页面控件，避免浮层的 active 芯片或筛选栏串入主流。 */
export function queryFilterControls<T extends Element = HTMLElement>(selector: string, scope?: FilterScope): NodeListOf<T> {
    return (scope?.root ?? document).querySelectorAll<T>(
        scope ? selector : `${selector}:not([data-jhs-filter-scope], [data-jhs-filter-scope] *)`
    );
}

/** 主列表全量虚拟筛选数据集提供器（如虚拟瀑布流清单页的离屏轻量元信息池）。 */
export interface FilterDatasetProvider {
    /** 返回全量逻辑筛选节点（离屏 detached 元素，不进 document，不含图片）。 */
    getItems: (suffix?: string) => readonly Element[];
    /** 任一筛选栏修改离屏节点隐藏标记后回调（微任务合并）。 */
    onVisibilityChange: () => void;
}

let primaryFilterDatasetProvider: FilterDatasetProvider | null = null;
let visibilityNotifyPending = false;

/** 当前页面是否由离屏全量虚拟数据集提供器驱动（如虚拟瀑布流清单页）。 */
export function hasPrimaryFilterDatasetProvider(): boolean {
    return primaryFilterDatasetProvider !== null;
}

/** 注册或清除主列表全量虚拟筛选数据集提供器（仅虚拟瀑布流页面使用）。 */
export function setPrimaryFilterDatasetProvider(provider: FilterDatasetProvider | null): void {
    primaryFilterDatasetProvider = provider;
    visibilityNotifyPending = false;
    setMainListCountProvider(
        provider
            ? () => {
                  const items = provider.getItems();
                  let visible = 0;
                  for (const item of items) {
                      if ((item as HTMLElement).style.display !== 'none') visible++;
                  }
                  return { visible, total: items.length };
              }
            : null
    );
}

const HIDDEN_ATTRIBUTES = [
    'data-hide',
    'data-lrs-hidden',
    'data-status-tag-hidden',
    'data-video-lists-tag-hidden',
    'data-preload-hidden',
    'data-site-tag-hidden'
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
    if (!item.isConnected && primaryFilterDatasetProvider && !visibilityNotifyPending) {
        const provider = primaryFilterDatasetProvider;
        visibilityNotifyPending = true;
        queueMicrotask(() => {
            visibilityNotifyPending = false;
            if (primaryFilterDatasetProvider === provider) provider.onVisibilityChange();
        });
    }
}

/** 卡片查询共用一处范围规则；主列表若挂载了全量虚拟筛选池则优先返回全量离屏元信息节点。 */
export function queryFilterItems<T extends Element = HTMLElement>(
    scope?: FilterScope,
    suffix = ''
): readonly T[] {
    if (!scope && primaryFilterDatasetProvider) {
        return primaryFilterDatasetProvider.getItems(suffix) as readonly T[];
    }
    return Array.from(
        (scope?.root ?? document).querySelectorAll<T>(
            `${scope?.itemSelector ?? siteSelector('filterItem')}${suffix}`
        )
    );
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
