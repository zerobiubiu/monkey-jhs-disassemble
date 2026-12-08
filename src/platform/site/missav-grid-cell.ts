/**
 * MissAV 网格卡片单元（cell）共享裁决模块 —— 站点级**无插件依赖**实现。
 *
 * 三种筛选能力（状态筛选 / 收藏筛选 / 清单筛选）与卡片分组折叠都在同一批
 * `.thumbnail.group` 卡片上做显隐裁决；若各自直接写 `style.display`，
 * 后写者会覆盖先写者（Alpine.js 的 `x-show` 骨架节点同样会被擦掉）。
 *
 * 本模块只做两件事：
 * 1. 把「一张卡片的显示归属」收敛成一组隐藏属性 + 一个所有权标记，
 *    任何一栏要求隐藏即隐藏，全部释放才由**写入方**恢复显示；
 * 2. 提供卡片身份提取（含 `javascript:;` / Alpine 骨架占位过滤）与网格
 *    cell 定位，供 `missav-status-filter` 与 `missav-card-group` 共享。
 *
 * 依赖约束：仅允许依赖 `@kernel/*` 与 `@platform/*`，严禁 import 任何 `@plugins/*`（架构门禁）。
 */

import { normalizeCarNum } from '@kernel/car-num';

import { extractMissavSlug } from '@platform/site/missav-paths';

/** 状态筛选（JavDB 已收藏/已观看/已屏蔽等）要求隐藏。 */
export const MSF_STATUS_HIDDEN_ATTR = 'data-msf-hidden';
/** MissAV 原生收藏筛选要求隐藏。 */
export const MSF_SAVED_HIDDEN_ATTR = 'data-msf-saved-hidden';
/** JavDB 归属清单筛选要求隐藏。 */
export const MSF_VLT_HIDDEN_ATTR = 'data-msf-vlt-hidden';
/** 卡片分组折叠（分组功能独占，不参与筛选隐藏计数）。 */
export const MSF_GROUP_FOLDED_ATTR = 'data-jhs-card-group-folded';
/** `style.display` 由本脚本写入的所有权标记（绝不擦除外来 display）。 */
export const MSF_DISPLAY_OWNED_ATTR = 'data-mstf-display-owned';

/** 三栏筛选隐藏属性。 */
export const MISSAV_FILTER_HIDDEN_ATTRS = [
    MSF_STATUS_HIDDEN_ATTR,
    MSF_SAVED_HIDDEN_ATTR,
    MSF_VLT_HIDDEN_ATTR
] as const;

/** 全部隐藏属性（三栏筛选 + 分组折叠）。 */
export const MISSAV_ALL_HIDDEN_ATTRS = [...MISSAV_FILTER_HIDDEN_ATTRS, MSF_GROUP_FOLDED_ATTR] as const;

/** 扩展自身注入的可点击元素类名（其 `href` 不能当作视频 slug 来源）。 */
const EXTENSION_INJECTED_CLASSES = [
    'missav-status-tag',
    'jhs-missav-vlt-tag',
    'jhs-missav-saved-badge'
] as const;

/** 判定元素是否为扩展注入元素（自身或其祖先带扩展类名）。 */
function isExtensionInjected(el: Element): boolean {
    return EXTENSION_INJECTED_CLASSES.some((cls) => el.closest(`.${cls}`) !== null);
}

/** 判定节点是否为「无有效视频路径」的占位骨架。 */
export function isMissavPlaceholderCard(item: Element): boolean {
    const hasXShow = item.hasAttribute('x-show');
    const slug = extractMissavCardSlug(item);
    if (hasXShow) return slug === null;
    if (slug !== null) return false;
    // 兜底：无有效 slug，且仅含 `a[href="#"]` / 完全无图片与真实详情链接。
    const anchors = Array.from(item.querySelectorAll('a[href]'));
    const hasRealDetailLink = anchors.some((a) => {
        const href = (a.getAttribute('href') || '').trim();
        return href !== '' && href !== '#';
    });
    if (hasRealDetailLink) return false;
    const hasImage = item.querySelector('img') !== null;
    return !hasImage;
}

/** 从卡片提取规范化 MissAV slug；无法提取时返回 null。 */
export function extractMissavCardSlug(card: Element): string | null {
    // 1) 优先 alt（MissAV 原生把 slug 写在封面 `a[alt]` 上）
    const altLinks = card.querySelectorAll<HTMLAnchorElement>('a[alt]');
    for (const link of Array.from(altLinks)) {
        const alt = (link.getAttribute('alt') || '').trim();
        if (!alt) continue;
        const slug = extractMissavSlug(alt);
        if (slug) return slug;
    }

    // 2) 回退 href（排除扩展注入链接）
    const hrefLinks = card.querySelectorAll<HTMLAnchorElement>('a[href]');
    for (const link of Array.from(hrefLinks)) {
        if (isExtensionInjected(link)) continue;
        const slug = extractMissavSlug(link.getAttribute('href'));
        if (slug) return slug;
    }

    return null;
}

/**
 * slug → JavDB 标准番号（FC2 变体保留完整编号）。
 *
 * `normalizeCarNum(..., 'path')` 对 `fc2-ppv-4955762-chinese-subtitle` 只取前两段得到
 * `FC2-PPV`，会让所有 FC2 影片塌缩成同一键；故先从 slug 恢复完整 FC2 编号，
 * 其余番号仍走领域层唯一权威归一化。
 */
export function missavSlugToCarNum(slug: string): string {
    if (!slug) return '';
    const fc2 = /^fc2-ppv-(\d+)/i.exec(slug);
    if (fc2) return `FC2-PPV-${fc2[1]}`;
    return normalizeCarNum(slug, 'path');
}

/**
 * 从卡片提取 MissAV slug 与 JavDB 标准番号。
 *
 * FC2 带后缀 slug（如 `fc2-ppv-4955762-chinese-subtitle`）由 `missavSlugToCarNum`
 * 保留完整编号，其余番号走领域层唯一权威归一化。
 */
export function extractMissavCardIdentity(card: Element): { slug: string; carNum: string } | null {
    const slug = extractMissavCardSlug(card);
    if (!slug) return null;
    const carNum = missavSlugToCarNum(slug);
    if (!carNum) return null;
    return { slug, carNum };
}

/**
 * 定位卡片的网格 cell（显隐裁决的最小单元）。
 *
 * MissAV 初始页 `grid > 包装DIV > .thumbnail.group`，瀑布流为 `grid > .thumbnail.group`；
 * 包装节点的 `className` 含 `grid-cols` 或父节点是 `div.grid` 时直接返回自身。
 */
export function getMissavGridCell(item: HTMLElement): HTMLElement {
    const parent = item.parentElement;
    if (!parent || parent === document.body || parent === document.documentElement) return item;
    const cls = typeof parent.className === 'string' ? parent.className : '';
    if (cls.includes('grid-cols') || parent.matches('div.grid')) {
        return item;
    }
    return parent;
}

/** 三栏筛选隐藏属性中是否有任一置位。 */
export function hasMissavFilterHidden(cell: HTMLElement): boolean {
    return MISSAV_FILTER_HIDDEN_ATTRS.some((attr) => cell.hasAttribute(attr));
}

/** 全部隐藏属性（含分组折叠）中是否有任一置位。 */
export function hasAnyMissavHidden(cell: HTMLElement): boolean {
    return MISSAV_ALL_HIDDEN_ATTRS.some((attr) => cell.hasAttribute(attr));
}

/** 置位/清除单个隐藏属性（`hidden=false` 时移除）。 */
export function setMissavCellHidden(cell: HTMLElement, attr: string, hidden: boolean): void {
    if (hidden) {
        if (!cell.hasAttribute(attr)) cell.setAttribute(attr, '1');
    } else if (cell.hasAttribute(attr)) {
        cell.removeAttribute(attr);
    }
}

/**
 * 按隐藏属性合成 `style.display`，并**只撤销自己写过的隐藏**。
 *
 * - 任一隐藏属性置位且当前未隐藏 → 标记所有权并 `display: none`；
 * - 任一隐藏属性置位但已是 `display: none` 且无所有权标记（Alpine `x-show` 或
 *   站点骨架的隐藏）→ **不接管所有权**，解除筛选时也不会误清外来隐藏；
 * - 全部释放且所有权标记存在 → 清除标记并恢复 `display: ''`；
 * - 全部释放但所有权标记不存在 → 不动 `style.display`，避免把站点骨架/弹层误显示。
 */
export function syncMissavCellDisplay(cell: HTMLElement): void {
    if (hasAnyMissavHidden(cell)) {
        if (cell.style.display !== 'none') {
            cell.setAttribute(MSF_DISPLAY_OWNED_ATTR, '1');
            cell.style.display = 'none';
        }
        return;
    }
    if (cell.getAttribute(MSF_DISPLAY_OWNED_ATTR) === '1') {
        cell.removeAttribute(MSF_DISPLAY_OWNED_ATTR);
        cell.style.display = '';
    }
}