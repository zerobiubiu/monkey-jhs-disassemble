/**
 * 预加载状态徽标的 DOM 渲染层。
 *
 * 预加载编排（网络请求/队列）通过 updatePreloadStatus 更新卡片徽标，
 * 本模块独立维护徽标节点引用与状态文本/样式切换。
 */
import { siteSelector } from '@platform/site/selectors';
import { jsxToString } from '@platform/ui/jsx-to-string';

import type { OtherSitePlugin } from '@plugins/other-site-plugin';
import { refreshFilterBar } from '@plugins/other-site/osp-filter-bar';
import { findRelatedPreloadItems } from '@plugins/other-site/osp-preload-items';

import {
    PRELOAD_STATUS_MAP,
    PreloadStatusBar,
    PreloadStatusBadge
} from '@components/misc/preload-status-badge';
import type { PreloadStatus } from '@components/misc/preload-status-badge';

/** 卡片元素 → 站点 id → 徽标节点。 */
const badgeRefs = new WeakMap<Element, Map<string, HTMLElement>>();

/** 写入徽标状态：只改 class 与既有文本节点，避免制造 childList mutation。 */
function applyBadgeStatus(badgeEl: HTMLElement, status: PreloadStatus): void {
    const { cls, text } = PRELOAD_STATUS_MAP[status];
    const nextClass = `jhs-ps-badge ${cls}`;
    if (badgeEl.className !== nextClass) badgeEl.className = nextClass;
    const textNode = badgeEl.firstChild;
    if (textNode && textNode.nodeType === Node.TEXT_NODE) {
        if (textNode.nodeValue !== text) textNode.nodeValue = text;
    } else {
        badgeEl.textContent = text;
    }
}

/** 同一个任务可供主列表与推荐共享，每张展示卡片独立保留徽标节点。 */
function renderPreloadStatus(
    plugin: OtherSitePlugin,
    $item: JQuery<HTMLElement>,
    siteId: string,
    status: PreloadStatus
): void {
    if (!plugin.preloadStatusEnabled) return;
    const itemEl = $item[0] as HTMLElement | undefined;
    const cached = itemEl ? badgeRefs.get(itemEl)?.get(siteId) : undefined;
    if (cached?.isConnected) {
        applyBadgeStatus(cached, status);
        refreshFilterBar(plugin);
        return;
    }
    const $videoTitle = $item.find(siteSelector('listTitle')).first();
    if ($videoTitle.length === 0) return;
    if ($item.find('.jhs-preload-status-bar').length === 0) {
        $videoTitle.after(jsxToString(<PreloadStatusBar />));
    }
    const $bar = $item.find('.jhs-preload-status-bar');
    const $badge = $bar.find(`[data-site-id="${siteId}"]`);
    if ($badge.length === 0) {
        $bar.append(
            jsxToString(
                <PreloadStatusBadge
                    siteId={siteId}
                    siteName={siteId.replace('Btn', '')}
                    status={status}
                />
            )
        );
        const created = $bar.find(`[data-site-id="${siteId}"] .jhs-ps-badge`).get(0) as HTMLElement | undefined;
        if (created && itemEl) {
            let refs = badgeRefs.get(itemEl);
            if (!refs) {
                refs = new Map();
                badgeRefs.set(itemEl, refs);
            }
            refs.set(siteId, created);
        }
        return;
    }
    // 只改 class 与既有文本节点的 nodeValue：整体替换文本会生成 childList
    // mutation，被页面级 observer 当成「新增内容」反复扫描；characterData
    // 不在它们的观察范围内，视觉结果完全一致。
    const badgeEl = $badge.find('.jhs-ps-badge').get(0) as HTMLElement | undefined;
    if (badgeEl) {
        applyBadgeStatus(badgeEl, status);
        if (itemEl) {
            let refs = badgeRefs.get(itemEl);
            if (!refs) {
                refs = new Map();
                badgeRefs.set(itemEl, refs);
            }
            refs.set(siteId, badgeEl);
        }
    }
    // 实时刷新筛选栏计数（防抖合并频繁的状态变更）
    refreshFilterBar(plugin);
}

/**
 * 更新（或创建）某 .item 内某站点的预加载状态徽标，实时反映预加载进度。
 *
 * 状态条 `.jhs-preload-status-bar` 注入到标题（`listTitle` 选择器）之后（.item > a.box 内），
 * 与 VideoListsTag 的 `.jhs-vlt-tags-display`（.meta afterend）位置不冲突。
 * 每站点一个 `.jhs-preload-status` 徽标，按 `data-site-id` 定位。
 *
 * 幂等：重复调用同一状态不产生多余 DOM；observer 回调重入也安全
 * （类名前缀 jhs-preload-status-* 不匹配任何现有 observer 谓词）。
 *
 * @param $item .item 的 jQuery 对象。
 * @param siteId 站点 id（如 "missAvBtn"）。
 * @param status 预加载状态（queued / requesting / success / failed）。
 */
export function updatePreloadStatus(
    plugin: OtherSitePlugin,
    $item: JQuery<HTMLElement> | null,
    siteId: string,
    status: PreloadStatus
): void {
    if (!$item) return;
    const items = findRelatedPreloadItems(plugin, $item);
    items?.each((_index: number, element: HTMLElement) => {
        renderPreloadStatus(plugin, $(element), siteId, status);
    });
}
