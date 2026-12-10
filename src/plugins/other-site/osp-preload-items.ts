import { siteQuery, siteSelector } from '@platform/site/selectors';

import type { OtherSitePlugin } from '@plugins/other-site-plugin';

/** 番号缓存签名：卡片内容不变时复用上次解析结果，避免每次状态更新重跑整页提取。 */
interface CarNumSignature {
    href: string;
    strong: string;
    carNum: string;
}

/**
 * 元素 → 番号缓存。
 *
 * 用 WeakMap 按元素隔离，卡片被移除后自动回收；href / strong 文本任一变化
 * （站点重排复用节点）都会重新解析，不会把旧番号带到新内容上。
 */
const carNumCache = new WeakMap<Element, CarNumSignature>();

/** 推荐浮层是否真的展示着可预加载卡片（默认收起的浮层不算）。 */
export function hasActiveWeeklyRecommendItems(): boolean {
    const panel = document.getElementById('jhs-weekly-recommend-panel');
    if (!panel || panel.hidden) return false;
    return Array.from(panel.querySelectorAll(siteSelector('parsedItem'))).some((item) =>
        item.matches(siteSelector('preloadItem'))
    );
}

/**
 * 收起状态的推荐浮层里是否已有预加载徽标。
 *
 * 有徽标说明该卡片参与过共享任务（或任务正以它为宿主），关闭浮层后仍需
 * 与主列表同步状态；没有徽标则说明它从未参与，更新主列表时无需扫描。
 */
function recommendPanelHasBadges(): boolean {
    const panel = document.getElementById('jhs-weekly-recommend-panel');
    return !!panel?.querySelector('.jhs-preload-status');
}

/** 读取卡片当前内容签名；只做两次原生查询，比 jQuery 逐层 find 便宜一个量级。 */
function readSignature(element: Element): { href: string; strong: string } {
    const link = element.querySelector('a');
    const strong = element.querySelector(siteSelector('listTitleStrong'));
    return {
        href: link?.getAttribute('href') ?? '',
        strong: strong?.textContent?.trim() ?? ''
    };
}

/** 取元素番号：命中签名缓存直接复用，否则走 ListPagePlugin 的唯一解析口径。 */
function readCarNum(plugin: OtherSitePlugin, element: Element): string {
    const signature = readSignature(element);
    const cached = carNumCache.get(element);
    if (cached && cached.href === signature.href && cached.strong === signature.strong) {
        return cached.carNum;
    }
    const listPagePlugin = plugin.getBean('ListPagePlugin');
    if (!listPagePlugin) return '';
    const carNum = (listPagePlugin.findCarNumAndHref($(element)).carNum || '').trim();
    // 只缓存 href + 标题都稳定的卡片：空番号可能尚未补齐标题；FC2 等靠 date
    // 取番号的卡片签名不覆盖 date，缓存会掩盖内容变化。两类都回退到实时解析。
    if (carNum && signature.href && signature.strong) {
        carNumCache.set(element, { ...signature, carNum });
    }
    return carNum;
}

/** 找出同番号的全部展示卡片，供任务去重后同步主列表与推荐徽标。 */
export function findPreloadItemsByCarNum(plugin: OtherSitePlugin, carNum: string): HTMLElement[] {
    if (!plugin.getBean('ListPagePlugin')) return [];
    const target = carNum.trim().toLowerCase();
    return Array.from(siteQuery('displayItem')).filter((element) => {
        try {
            return readCarNum(plugin, element).toLowerCase() === target;
        } catch {
            return false;
        }
    }) as HTMLElement[];
}

/**
 * 从任意一张卡片定位同番号展示集合，无法取番号时保留原宿主。
 *
 * 热路径优化：推荐浮层默认收起时页面里不存在第二张展示卡，
 * 直接返回宿主，避免每次徽标状态更新都全量扫描列表（40 卡 × 每任务 3 次更新）。
 * 浮层打开时仍走同番号扫描，主列表与推荐共享徽标的行为不变。
 */
export function findRelatedPreloadItems(plugin: OtherSitePlugin, item: JQuery<HTMLElement>): JQuery<HTMLElement> {
    if (!item?.length) return item || $();
    // 推荐卡作为宿主时必须扫描：浮层可能已关闭，但同番号主列表卡仍要同步徽标。
    const host = item[0] as HTMLElement;
    const fromRecommend = host.matches(siteSelector('weeklyRecommendItem'));
    if (!fromRecommend && !hasActiveWeeklyRecommendItems() && !recommendPanelHasBadges()) return item;
    const listPagePlugin = plugin.getBean('ListPagePlugin');
    if (listPagePlugin) {
        try {
            const carNum = listPagePlugin.findCarNumAndHref(item.first()).carNum;
            const matching = findPreloadItemsByCarNum(plugin, carNum);
            if (matching.length) return $(matching);
        } catch { /* 无法取番号时仍处理原任务卡片。 */ }
    }
    return item;
}
