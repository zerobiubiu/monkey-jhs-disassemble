/**
 * 详情页清单平铺面板功能模块。
 * 从 detail-page-button-plugin.tsx 提取，逻辑与原实现一致。
 */
import { jsxToString } from '../../core/jsx-to-string';

import type { DetailPageButtonPlugin } from '../detail-page-button-plugin';
import { isListPanelPending, readListPanelResult } from '../video-lists-tag/vlt-helpers';
import {
    buildListPanelRows,
    forwardListGroupChange,
    reflowGroup,
    syncMergedRowsForListId,
    toggleGroupDetail
} from './dpb-list-merge-ui';

import { ListPanel } from '../../components/dpb/list-panel';

export interface DetailListPanelElement extends HTMLElement {
    __jhsListControlsBound?: boolean;
    __jhsRefresh?: () => void;
    __jhsNotice?: string;
    __jhsNoticeTimer?: number;
}

export interface DetailListEntry {
    element: HTMLElement;
}

const DETAIL_LIST_COLLATOR = new Intl.Collator('zh-CN', {
    numeric: true,
    sensitivity: 'base'
});

/** 读取清单项数量（.jhs-list-item__count 文本）；未知返回 -1（排序时靠前）。 */
function readItemCount(item: HTMLElement): number {
    const text = item.querySelector('.jhs-list-item__count')?.textContent || '';
    const matched = text.match(/\d+/);
    return matched ? Number(matched[0]) : -1;
}

/** 读取清单名末尾序号（doc/207 按序号排序）；无序号返回 -1。 */
function readItemNum(item: HTMLElement): number {
    const matched = (item.dataset.listName || '').match(/(\d+)\s*$/);
    return matched ? Number(matched[1]) : -1;
}
const LIST_PANEL_INIT_TIMEOUT_MS = 10000;
/** 等待 #otherSiteBox 的最大时间（ms）。超时后回退挂载到 nav 末尾。 */
const DETAIL_DOM_WAIT_TIMEOUT_MS = 15_000;

/**
 * 轮询等待 #otherSiteBox 出现后创建清单面板、初始化并绑定交互。
 * 对应原 L5637-5681，展示顺序只作用于克隆面板，服务端映射始终按 listId。
 * @param nav nav 容器
 * @param startTime 首次调用时间戳，用于超时判断
 */
export function ensureListPanel(plugin: DetailPageButtonPlugin, nav: HTMLElement, startTime: number = Date.now()): void {
    if (plugin._listPanelEnsured) return;
    const otherSite = nav.querySelector('#otherSiteBox') as HTMLElement | null;
    if (!otherSite) {
        if (Date.now() - startTime > DETAIL_DOM_WAIT_TIMEOUT_MS) {
            clog.warn('[JHS] 清单面板：等待 #otherSiteBox 超时，回退挂载到 nav');
        } else {
            setTimeout(() => ensureListPanel(plugin, nav, startTime), 400);
            return;
        }
    }
    plugin._listPanelEnsured = true;
    if (!nav.querySelector('.jhs-list-panel')) {
        if (otherSite) {
            otherSite.insertAdjacentHTML('afterend', jsxToString(<ListPanel />));
        } else {
            nav.insertAdjacentHTML('beforeend', jsxToString(<ListPanel />));
        }
    }
    const listPanel = nav.querySelector('.jhs-list-panel') as DetailListPanelElement | null;
    if (!listPanel) return;
    // doc/207/208：按设置初始化排序下拉默认值（「字段-方向」组合，一次性）
    const sortSelectInit = listPanel.querySelector(
        '.jhs-list-panel__sort-select'
    ) as HTMLSelectElement | null;
    if (sortSelectInit) sortSelectInit.value = plugin._listDisplayConfig.defaultSort;
    plugin._bindListPanelControls(listPanel);
    listPanel.__jhsRefresh = () => plugin._scheduleListPanelSync(0);
    plugin._initListPanel();
}

/** 绑定搜索、排序、重试与 checkbox 委托；面板重绘不会销毁这些控件。 */
export function bindListPanelControls(plugin: DetailPageButtonPlugin, panel: DetailListPanelElement): void {
    if (panel.__jhsListControlsBound) return;
    panel.__jhsListControlsBound = true;

    const search = panel.querySelector('.jhs-list-panel__search') as HTMLInputElement | null;
    const sort = panel.querySelector('.jhs-list-panel__sort-select') as HTMLSelectElement | null;
    const clear = panel.querySelector(
        '.jhs-list-panel__search-clear'
    ) as HTMLButtonElement | null;

    search?.addEventListener('input', () => plugin._applyListPanelView(panel));
    sort?.addEventListener('change', () => plugin._applyListPanelView(panel));
    clear?.addEventListener('click', () => {
        if (!search) return;
        search.value = '';
        search.focus();
        plugin._applyListPanelView(panel);
    });

    panel.addEventListener('click', (event: MouseEvent) => {
        const target = event.target;
        if (!(target instanceof Element) || !target.closest('[data-list-panel-retry]')) return;
        plugin._listPanelIniting = false;
        plugin._showListPanelLoading(panel);
        plugin._initListPanel(true);
    });

    panel.addEventListener('click', (event: MouseEvent) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const toggleButton = target.closest('.jhs-list-group__toggle') as HTMLElement | null;
        if (toggleButton) {
            toggleGroupDetail(toggleButton);
            return;
        }
        const reflowButton = target.closest('.jhs-list-group__reflow') as HTMLElement | null;
        if (reflowButton) {
            const groupElement = reflowButton.closest('.jhs-list-group') as HTMLElement | null;
            if (groupElement) void reflowGroup(plugin, panel, groupElement);
        }
    });

    panel.addEventListener('change', (event: Event) => {
        const displayInput = event.target;
        if (!(displayInput instanceof HTMLInputElement) || displayInput.type !== 'checkbox') {
            return;
        }
        plugin._forwardListPanelChange(panel, displayInput);
    });
}

/** 将展示 checkbox 按 data-list-id 映射到隐藏 modal 的权威 checkbox。 */
export function forwardListPanelChange(plugin: DetailPageButtonPlugin, panel: DetailListPanelElement, displayInput: HTMLInputElement): void {
    if (displayInput.dataset.listGroup) {
        forwardListGroupChange(plugin, panel, displayInput);
        return;
    }
    const checkedBeforeMutation = !displayInput.checked;
    const listId = displayInput.dataset.listId;
    const listContainer = document.querySelector(
        '#modal-save-list [data-list-target="listContainer"]'
    );
    const sourceInput = listId
        ? ((Array.from(
              listContainer?.querySelectorAll<HTMLInputElement>(
                  'input[type="checkbox"][data-list-id]'
              ) || []
          ).find((input) => input.dataset.listId === listId) as HTMLInputElement | undefined) ??
          null)
        : null;

    if (!sourceInput || sourceInput.disabled) {
        displayInput.checked = checkedBeforeMutation;
        plugin._applyListPanelView(panel);
        const message = '清单状态已变化，已恢复原选择，请稍后重试';
        plugin._showListPanelNotice(panel, message);
        show.error(message, { duration: 3000 });
        plugin._scheduleListPanelSync(80);
        return;
    }

    sourceInput.checked = displayInput.checked;
    sourceInput.dispatchEvent(new Event('change', { bubbles: true }));
    plugin._applyListPanelView(panel);
}

/**
 * 初始化清单面板：触发原生 ajax，并观察稳定的 modal 外壳。即使 JavDB 替换
 * listContainer，重绘时也会重新读取最新节点。
 */
export function initListPanel(plugin: DetailPageButtonPlugin, forceReload = false): void {
    if (plugin._listPanelIniting) return;
    plugin._listPanelIniting = true;
    const startedAt = Date.now();
    const ensure = () => {
        const btn = document.querySelector('#save-list-button') as HTMLElement | null;
        const modal = document.querySelector('#modal-save-list') as HTMLElement | null;
        const panel = document.querySelector('.jhs-list-panel') as DetailListPanelElement | null;
        if (!panel) return;
        if (!btn || !modal) {
            if (Date.now() - startedAt >= LIST_PANEL_INIT_TIMEOUT_MS) {
                plugin._listPanelIniting = false;
                plugin._showListPanelError(panel, '清单加载失败，请重试');
                return;
            }
            setTimeout(ensure, 400);
            return;
        }

        if (!plugin._listPanelObserver) {
            plugin._listPanelObserver = new MutationObserver((mutations) => {
                const removedListEntries = mutations.some(
                    (mutation) =>
                        mutation.type === 'childList' &&
                        Array.from(mutation.removedNodes).some(
                            (node) =>
                                node instanceof Element &&
                                (node.matches('input[data-list-id]') ||
                                    Boolean(node.querySelector('input[data-list-id]')))
                        )
                );
                if (removedListEntries) {
                    plugin._listPanelPaginationGeneration++;
                    const currentContainer = document.querySelector(
                        '#modal-save-list [data-list-target="listContainer"]'
                    ) as HTMLElement | null;
                    if (currentContainer) delete currentContainer.dataset.jhsPagesStatus;
                }
                const onlyInputStateChanged = mutations.every(
                    (mutation) =>
                        mutation.type === 'attributes' &&
                        mutation.target instanceof HTMLInputElement
                );
                if (onlyInputStateChanged) {
                    for (const mutation of mutations) {
                        plugin._syncListPanelInputState(mutation.target as HTMLInputElement);
                    }
                    const currentPanel = document.querySelector(
                        '.jhs-list-panel'
                    ) as DetailListPanelElement | null;
                    if (currentPanel) plugin._applyListPanelView(currentPanel);
                    return;
                }
                plugin._scheduleListPanelSync();
            });
            plugin._listPanelObserver.observe(modal, {
                childList: true,
                subtree: true,
                characterData: true,
                attributes: true,
                attributeFilter: ['checked', 'disabled']
            });
        }

        plugin._startListPanelLoadTimeout(panel);

        if (forceReload && plugin._listAjaxTriggered) {
            btn.click();
            setTimeout(() => btn.click(), 200);
        } else if (!plugin._listAjaxTriggered) {
            plugin._listAjaxTriggered = true;
            btn.click();
        }
        setTimeout(() => plugin._scheduleListPanelSync(0), 500);
    };
    ensure();
}

/** 属性变更只原位同步对应选项，避免请求 busy 状态切换时重建列表并丢失焦点。 */
export function syncListPanelInputState(plugin: DetailPageButtonPlugin, sourceInput: HTMLInputElement): void {
    const listId = sourceInput.dataset.listId;
    if (!listId) return;
    syncMergedRowsForListId(listId);
    const displayInput = (Array.from(
        document.querySelectorAll<HTMLInputElement>(
            '.jhs-list-panel input[type="checkbox"][data-list-id]'
        )
    ).find((input) => input.dataset.listId === listId) || null) as HTMLInputElement | null;
    if (!displayInput) return;
    displayInput.checked = sourceInput.checked;
    displayInput.disabled = sourceInput.disabled;
    if (sourceInput.dataset.vltWasDisabled !== undefined) {
        displayInput.dataset.vltWasDisabled = sourceInput.dataset.vltWasDisabled;
        displayInput.setAttribute('aria-busy', 'true');
    } else {
        delete displayInput.dataset.vltWasDisabled;
        displayInput.removeAttribute('aria-busy');
    }
    plugin._updateListPanelEntryState(displayInput);
}

/** 同步展示条目的禁用原因，使用真实状态文字而不是仅依赖 hover title。 */
export function updateListPanelEntryState(input: HTMLInputElement): void {
    const label = input.closest('.jhs-list-item__label') as HTMLLabelElement | null;
    const status = label?.querySelector('.jhs-list-item__status') as HTMLElement | null;
    if (!label || !status) return;

    const countText = label.querySelector('.jhs-list-item__count')?.textContent || '';
    const countMatch = countText.match(/\d+/);
    const count = countMatch ? Number(countMatch[0]) : null;
    const listId = input.dataset.listId || '';
    const busy = input.dataset.vltWasDisabled !== undefined || isListPanelPending(listId);
    let state: 'busy' | 'full' | 'unavailable' | 'done' | 'failed' | null = busy
        ? 'busy'
        : input.disabled && count !== null && count >= 501 && !input.checked
          ? 'full'
          : input.disabled
            ? 'unavailable'
            : null;
    // 请求结束后的短时回执：明确告知「已生效 / 未生效」，避免只看到勾选框翻转
    const result = state === null && listId ? readListPanelResult(listId) : null;
    if (result) state = result.outcome;

    label.removeAttribute('title');
    status.hidden = state === null;
    if (state === null) {
        status.textContent = '';
        delete status.dataset.state;
    } else {
        status.dataset.state = state;
        status.textContent =
            state === 'busy'
                ? '处理中…'
                : state === 'full'
                  ? '已满'
                  : state === 'unavailable'
                    ? '不可用'
                    : state === 'done'
                      ? result?.checked
                          ? '已加入'
                          : '已移除'
                      : '未生效';
    }
}

/** 合并连续 DOM 变化，避免 Stimulus 批量更新时反复清空清单和丢失焦点。 */
export function scheduleListPanelSync(plugin: DetailPageButtonPlugin, delay = 48): void {
    if (plugin._listPanelSyncTimer !== null) {
        window.clearTimeout(plugin._listPanelSyncTimer);
    }
    plugin._listPanelSyncTimer = window.setTimeout(() => {
        plugin._listPanelSyncTimer = null;
        plugin._renderListPanel();
    }, delay);
}

/** 从当前 modal 构建展示副本，统一完成过滤预设、名称自然排序和汇总刷新。 */
export function renderListPanel(plugin: DetailPageButtonPlugin): void {
    const panel = document.querySelector('.jhs-list-panel') as DetailListPanelElement | null;
    const listContainer = document.querySelector(
        '#modal-save-list [data-list-target="listContainer"]'
    );
    const itemsContainer = panel?.querySelector('.jhs-list-panel__items') as HTMLElement | null;
    if (!panel || !itemsContainer) return;
    if (!plugin._isListContainerLoaded(listContainer)) {
        plugin._showListPanelLoading(panel);
        plugin._startListPanelLoadTimeout(panel);
        return;
    }
    const nativeContainer = listContainer as HTMLElement;
    const pagesStatus = nativeContainer.dataset.jhsPagesStatus;
    if (!pagesStatus || pagesStatus === 'loading') {
        plugin._showListPanelLoading(panel);
        plugin._loadAllListPages(panel, nativeContainer);
        return;
    }
    panel.dataset.listCoverage = pagesStatus;

    const activeElement = document.activeElement;
    const activeListId =
        activeElement instanceof HTMLInputElement && itemsContainer.contains(activeElement)
            ? activeElement.dataset.listId
            : undefined;

    const entries = Array.from(listContainer.children)
        .filter((child) => !/[预預][设設]清[单單]/.test(child.textContent || ''))
        .map((child) => plugin._createListPanelEntry(child))
        .filter((entry): entry is DetailListEntry => entry !== null);

    itemsContainer.replaceChildren(...buildListPanelRows(plugin, entries));
    itemsContainer.setAttribute('aria-busy', 'false');
    plugin._clearListPanelLoadTimeout();
    plugin._listPanelIniting = false;
    const search = panel.querySelector('.jhs-list-panel__search') as HTMLInputElement | null;
    const sort = panel.querySelector('.jhs-list-panel__sort-select') as HTMLSelectElement | null;
    if (search) search.disabled = false;
    if (sort) sort.disabled = false;
    plugin._applyListPanelView(panel);

    if (activeListId) {
        const restoredInput = Array.from(
            itemsContainer.querySelectorAll<HTMLInputElement>(
                'input[type="checkbox"][data-list-id]'
            )
        ).find((input) => input.dataset.listId === activeListId);
        restoredInput?.focus({ preventScroll: true });
    }
}

/** 应用当前名称升降序与搜索条件，仅重排展示副本，不触碰 modal 源顺序。 */
export function applyListPanelView(panel: DetailListPanelElement): void {
    const itemsContainer = panel.querySelector('.jhs-list-panel__items') as HTMLElement | null;
    const sortSelect = panel.querySelector(
        '.jhs-list-panel__sort-select'
    ) as HTMLSelectElement | null;
    const searchInput = panel.querySelector(
        '.jhs-list-panel__search'
    ) as HTMLInputElement | null;
    const clearButton = panel.querySelector(
        '.jhs-list-panel__search-clear'
    ) as HTMLButtonElement | null;
    const summary = panel.querySelector('.jhs-list-panel__summary');
    const empty = panel.querySelector('.jhs-list-panel__empty') as HTMLElement | null;
    if (!itemsContainer || !sortSelect || !searchInput || !summary || !empty) return;

    // doc/208：排序下拉值为「字段-方向」组合（name/count/num × desc/asc）
    const sortValue = sortSelect.value || 'name-desc';
    const dashIndex = sortValue.lastIndexOf('-');
    const field = dashIndex > 0 ? sortValue.slice(0, dashIndex) : 'name';
    const direction = sortValue.slice(dashIndex + 1) === 'asc' ? 1 : -1;
    const items = Array.from(
        itemsContainer.querySelectorAll<HTMLElement>('.jhs-list-item')
    );
    items.sort((left, right) => {
        let primary: number;
        if (field === 'count') {
            primary = readItemCount(left) - readItemCount(right);
        } else if (field === 'num') {
            primary = readItemNum(left) - readItemNum(right);
        } else {
            primary = DETAIL_LIST_COLLATOR.compare(
                left.dataset.listName || '',
                right.dataset.listName || ''
            );
        }
        if (primary !== 0) return primary * direction;
        const byName = DETAIL_LIST_COLLATOR.compare(
            left.dataset.listName || '',
            right.dataset.listName || ''
        );
        if (byName !== 0) return byName;
        return DETAIL_LIST_COLLATOR.compare(
            left.dataset.listId || '',
            right.dataset.listId || ''
        );
    });
    itemsContainer.append(...items);

    const query = searchInput.value.trim().toLocaleLowerCase();
    let visibleCount = 0;
    let selectedCount = 0;
    for (const item of items) {
        const input = item.querySelector('input[type="checkbox"]') as HTMLInputElement | null;
        if (input?.checked) selectedCount++;
        const visible = !query || (item.dataset.listName || '').toLocaleLowerCase().includes(query);
        item.hidden = !visible;
        if (visible) visibleCount++;
    }

    if (clearButton) clearButton.hidden = query.length === 0;
    const coverageSuffix = panel.dataset.listCoverage === 'partial' ? ' · 部分清单' : '';
    const summaryText = query
        ? `已加入 ${selectedCount} · 显示 ${visibleCount}/${items.length}${coverageSuffix}`
        : `已加入 ${selectedCount} / ${items.length}${coverageSuffix}`;
    summary.textContent = panel.__jhsNotice || summaryText;
    summary.classList.toggle('is-error', Boolean(panel.__jhsNotice));
    empty.hidden = visibleCount > 0;
    empty.textContent =
        items.length === 0
            ? '还没有自建清单，可在下方创建。'
            : `没有找到"${searchInput.value.trim()}"`;
}

/** 原生容器至少出现一个带 listId 的 checkbox 后，才视为 Ajax 已完成。 */
export function isListContainerLoaded(container: Element | null): container is Element {
    return Boolean(container?.querySelector('input[type="checkbox"][data-list-id]'));
}

/** 为初次载入及后续容器替换统一提供错误态与重试入口。 */
export function startListPanelLoadTimeout(plugin: DetailPageButtonPlugin, panel: DetailListPanelElement): void {
    if (plugin._listPanelLoadTimer !== null) return;
    plugin._listPanelLoadTimer = window.setTimeout(() => {
        plugin._listPanelLoadTimer = null;
        const container = document.querySelector(
            '#modal-save-list [data-list-target="listContainer"]'
        );
        if (plugin._isListContainerLoaded(container)) return;
        plugin._listPanelIniting = false;
        plugin._showListPanelError(panel, '清单内容未能载入，请重试');
    }, LIST_PANEL_INIT_TIMEOUT_MS);
}

export function clearListPanelLoadTimeout(plugin: DetailPageButtonPlugin): void {
    if (plugin._listPanelLoadTimer === null) return;
    window.clearTimeout(plugin._listPanelLoadTimer);
    plugin._listPanelLoadTimer = null;
}

/** 在 aria-live 汇总区保留关键回滚提示，避免只依赖短暂 toast。 */
export function showListPanelNotice(plugin: DetailPageButtonPlugin, panel: DetailListPanelElement, message: string): void {
    if (panel.__jhsNoticeTimer !== undefined) {
        window.clearTimeout(panel.__jhsNoticeTimer);
    }
    panel.__jhsNotice = message;
    plugin._applyListPanelView(panel);
    panel.__jhsNoticeTimer = window.setTimeout(() => {
        delete panel.__jhsNotice;
        delete panel.__jhsNoticeTimer;
        plugin._applyListPanelView(panel);
    }, 3000);
}

export function clearListPanelNotice(panel: DetailListPanelElement): void {
    if (panel.__jhsNoticeTimer !== undefined) {
        window.clearTimeout(panel.__jhsNoticeTimer);
    }
    delete panel.__jhsNotice;
    delete panel.__jhsNoticeTimer;
    panel.querySelector('.jhs-list-panel__summary')?.classList.remove('is-error');
}

export { createListPanelEntry, showListPanelLoading, showListPanelError } from './dpb-list-panel-render';
export { loadAllListPages, fetchAllListPageEntries } from './dpb-list-panel-fetch';
