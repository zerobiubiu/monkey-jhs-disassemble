/**
 * 详情页清单面板 —— 载入超时与回滚提示（从 dpb-list-panel.tsx 拆分，P1-5）。
 *
 * 职责：原生容器就绪判定、初次载入超时的错误态、以及 aria-live 汇总区的
 * 短暂提示（3s 后自动清除）。
 *
 * 依赖方向：本模块 ← dpb-list-panel（单向）；不反向引用面板渲染，避免成环。
 * 插件通过 `_isListContainerLoaded` / `_showListPanelNotice` 等方法间接使用。
 */
import type { DetailPageButtonPlugin } from '@plugins/detail-page-button-plugin';
import type { DetailListPanelElement } from '@plugins/detail-page-button/dpb-list-panel';

/** 初次载入清单容器的等待上限（超时后展示错误态与重试入口）。 */
const LIST_PANEL_INIT_TIMEOUT_MS = 10000;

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
