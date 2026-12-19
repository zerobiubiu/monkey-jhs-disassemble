/**
 * 详情页清单面板服务端分页抓取与数据聚合。
 * 从 dpb-list-panel.tsx 提取，逻辑与原实现一致。
 */
import { fetchSimpleListsPage } from '@platform/util/util-simple-lists';

import type { DetailPageButtonPlugin } from '@plugins/detail-page-button-plugin';

import type { DetailListPanelElement } from '@plugins/detail-page-button/dpb-list-panel';

const LIST_PANEL_MAX_PAGES = 50;

/**
 * 每取得一页清单条目时回调（页码从 1 开始）。返回 `false` 可提前停止后续分页抓取。
 */
export type ListPanelPageCallback = (entries: Element[], page: number) => boolean | void;

/**
 * 流式聚合清单接口的全部分页：每取得一页立即把缺失条目补进隐藏 modal 并触发
 * 面板重绘，已加载的一页先显示一页；展示层仍只按 data-list-id 映射到 modal
 * checkbox，分页不引入第二套写入链路。
 */
export function loadAllListPages(plugin: DetailPageButtonPlugin, panel: DetailListPanelElement, container: HTMLElement): void {
    if (plugin._listPanelPaginationPromise) return;
    const videoId = window.location.pathname.match(/\/v\/([^/?#]+)/)?.[1];
    if (!videoId) {
        container.dataset.jhsPagesStatus = 'complete';
        plugin._scheduleListPanelSync(0);
        return;
    }

    const generation = plugin._listPanelPaginationGeneration;
    // 站点替换 modal 容器或源条目被重写时旧分页结果不得再写入。
    const isStale = (): boolean =>
        generation !== plugin._listPanelPaginationGeneration ||
        document.querySelector('#modal-save-list [data-list-target="listContainer"]') !== container;

    // 原生 ajax 已载入首页条目：先展示现有条目，后续页到达再逐页追加。
    container.dataset.jhsPagesStatus = 'streaming';
    plugin._scheduleListPanelSync(0);

    const appendPage = (entries: Element[]): boolean => {
        if (isStale()) return false;
        const existingIds = new Set(
            Array.from(
                container.querySelectorAll<HTMLInputElement>(
                    'input[type="checkbox"][data-list-id]'
                )
            ).map((input) => input.dataset.listId)
        );
        const fragment = document.createDocumentFragment();
        for (const entry of entries) {
            const input = entry.querySelector<HTMLInputElement>(
                'input[type="checkbox"][data-list-id]'
            );
            const listId = input?.dataset.listId;
            if (!listId || existingIds.has(listId)) continue;
            existingIds.add(listId);
            fragment.appendChild(document.importNode(entry, true));
        }
        if (fragment.childNodes.length === 0) return true;
        container.appendChild(fragment);
        plugin._scheduleListPanelSync(0);
        return true;
    };

    plugin._listPanelPaginationPromise = plugin._fetchAllListPageEntries(videoId, appendPage)
        .then(() => {
            if (isStale()) return;
            container.dataset.jhsPagesStatus = 'complete';
            plugin._scheduleListPanelSync(0);
        })
        .catch((error) => {
            if (isStale()) return;
            container.dataset.jhsPagesStatus = 'partial';
            clog.warn('[JHS] 清单分页聚合失败，已保留已载入的清单', error);
            plugin._showListPanelNotice(panel, '部分清单未载入，排序与搜索仅覆盖已显示项');
        })
        .finally(() => {
            plugin._listPanelPaginationPromise = null;
            plugin._scheduleListPanelSync(0);
        });
}

/** 顺着接口返回的 rel=next 串行读取，限制页数、域名、路径与单页超时。 */
export async function fetchAllListPageEntries(
    videoId: string,
    onPage?: ListPanelPageCallback
): Promise<Element[]> {
    const entries: Element[] = [];
    const visited = new Set<string>();
    let url: URL | null = new URL('/users/simple_lists', window.location.origin);
    url.searchParams.set('vid', videoId);
    let pageNumber = 1;

    while (url) {
        if (visited.size >= LIST_PANEL_MAX_PAGES) {
            throw new Error(`清单分页超过 ${LIST_PANEL_MAX_PAGES} 页`);
        }
        if (visited.has(url.href)) throw new Error('清单分页出现循环');
        visited.add(url.href);

        const page = await fetchSimpleListsPage(url.href, videoId);
        const listDocument = new DOMParser().parseFromString(page.entries, 'text/html');
        const pageEntries: Element[] = [];
        for (const child of Array.from(listDocument.body.children)) {
            if (child.querySelector('input[type="checkbox"][data-list-id]')) {
                pageEntries.push(child);
            }
        }
        entries.push(...pageEntries);
        if (onPage?.(pageEntries, pageNumber) === false) break;
        pageNumber++;

        if (!page.nextUrl) {
            url = null;
            continue;
        }
        url = new URL(page.nextUrl);
    }
    return entries;
}
