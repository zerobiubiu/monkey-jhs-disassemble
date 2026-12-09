/**
 * MissAV 番号归一化与状态标签渲染。
 *
 * 来源：archetype/missavStatusTag.user.js L475-588 + L618-823。
 * 在 missav.ws 页面缩略图上挂载两块互相独立的 UI：
 * 1. 封面右上角 `.missav-status-tag` —— 纯状态标签（已收藏 / 已观看 / 已屏蔽 / 已下载）；
 * 2. 封面右下角 `.jhs-missav-user-rating` —— 已观看评分徽标，展示口径与 JavDB
 *    侧 `.jhs-user-rating` 完全一致（明确分值含 0 显 `★ N`，未知评分显绿色 `已看`）。
 *
 * 两者分离的原因：右上角混排星级会拉长标签、与站点原生徽标抢位；评分放右下角
 * 可与 JavDB 卡片形成同一套视觉语言。
 */

import {
    extractMissavCardIdentity,
    isMissavPlaceholderCard
} from '@platform/site/missav-grid-cell';
import { STATUS_CONFIG } from '@plugins/car-status-sync/domain/car-status-config';
import { sanitizeUrl } from '@platform/ui/jsx-to-string';
import { applyWatchedScoreToBadge, normalizeWatchedScore } from '@platform/ui/util-status-tag';

/** 状态徽标记录视图（`score` 仅 `hasWatch` 且 0..5 时有效，`undefined` = 评分未知）。 */
export interface MissavBadgeRecord {
    status: string;
    url: string;
    score?: number;
}

const RATING_SEL = '.jhs-missav-user-rating';
const RATING_PLACEHOLDER_TITLE = 'JavDB 已观看（评分未知，点击跳转 JavDB）';

/**
 * 创建一个状态标签（<a> 元素，确保在 Alpine.js 事件层中可点击跳转）。
 *
 * 已观看（`hasWatch`）融合 7 种子状态展示口径：
 * - 未知评分（`score === undefined`）：仅展示纯 `已观看`，不显示分值；
 * - 明确分值（`0..5`）：融合展示 `已观看` + 内嵌 `★ N` 徽记，并在元素上写 `data-score`。
 *
 * @param status 状态值（favorite/hasWatch/filter/hasDown）
 * @param url 点击跳转的 javdb URL
 * @param score 可选明确评分（0..5；undefined 表示未知评分）
 * @returns HTMLAnchorElement 或 null（status 未知时）
 */
export function createBadge(status: string, url: string, score?: number): HTMLAnchorElement | null {
    const cfg = STATUS_CONFIG[status];
    if (!cfg) return null;

    const a = document.createElement('a');
    a.className = 'missav-status-tag';
    a.dataset.status = status;
    const safeUrl = sanitizeUrl(url || '');
    if (safeUrl && safeUrl !== '#') {
        a.href = safeUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
    } else {
        a.removeAttribute('href');
    }
    a.style.cssText = [
        'border-radius:9999px',
        'position:absolute',
        'z-index:10',
        'right:5px',
        'top:5px',
        'left:auto',
        '-webkit-font-smoothing:antialiased',
        'text-rendering:optimizelegibility',
        'font-family:"Helvetica Neue","Luxi Sans","DejaVu Sans",Tahoma,"Hiragino Sans GB","Microsoft Yahei",sans-serif',
        'cursor:pointer',
        'align-items:center',
        'display:inline-flex',
        'gap:0',
        'font-size:0.75rem',
        'height:22px',
        'justify-content:center',
        'line-height:1',
        'white-space:nowrap',
        'color:rgb(255,255,255)',
        'pointer-events:auto',
        `background-color:${cfg.color} !important`,
        'width:auto',
        'padding:0 9px',
        'overflow:hidden',
        'box-sizing:border-box',
        'text-decoration:none'
    ].join(';');

    applyBadgeContent(a, status, cfg.label, score);
    return a;
}

/** 原地同步状态标签的融合文案、`data-score` 与 title（复用平台层共用状态组件）。 */
function applyBadgeContent(
    badge: HTMLElement,
    status: string,
    label: string,
    score: unknown
): boolean {
    const rating = status === 'hasWatch' ? normalizeWatchedScore(score) : undefined;
    const nextTitle =
        status === 'hasWatch'
            ? rating === undefined
                ? RATING_PLACEHOLDER_TITLE
                : `JavDB 已观看 · ${rating}/5 星（点击跳转 JavDB）`
            : '点击跳转到 javdb 详情页';

    let changed = false;
    if (!badge.textContent) {
        badge.textContent = label;
        changed = true;
    }
    if (applyWatchedScoreToBadge(badge, rating, true)) {
        changed = true;
    }
    if (badge.title !== nextTitle) {
        badge.title = nextTitle;
        changed = true;
    }
    return changed;
}

/**
 * 向容器中的每个缩略图挂载状态标签与评分徽标。
 * 来源：missavStatusTag.user.js L520-562 renderBadges。
 *
 * @param container 包含缩略图的父容器
 * @param carMap carNum → {status, url, score?} 映射
 * @returns total 处理数（状态/跳转地址/评分任一变更的卡片数）；matched 新建状态标签数
 */
export function renderBadges(
    container: HTMLElement,
    carMap: Map<string, MissavBadgeRecord>
): { total: number; matched: number } {
    if (!container) return { total: 0, matched: 0 };

    const items = container.querySelectorAll<HTMLElement>('.thumbnail.group');
    let total = 0;
    let matched = 0;

    for (const item of items) {
        // Alpine 骨架占位卡片（`x-show` 且无有效视频路径）不挂徽标。
        if (isMissavPlaceholderCard(item)) continue;

        // 卡片身份：优先 `a[alt]`，回退真实 `a[href]`（拒收 `javascript:;` 等水合前值）。
        const identity = extractMissavCardIdentity(item);
        const record = identity ? carMap.get(identity.carNum) : undefined;
        if (!record) {
            // 记录已被删除/取消：移除残留徽标，避免跨站删除后标签永久残留
            // 并污染状态筛选计数（doc/81 P1-15）。
            item.querySelector<HTMLElement>('.missav-status-tag')?.remove();
            item.querySelector<HTMLElement>(RATING_SEL)?.remove();
            continue;
        }

        // 找到缩略图容器（.relative 元素，用来定位状态标签与评分徽标）
        const thumbDiv = item.querySelector<HTMLElement>('div.relative');
        if (!thumbDiv) continue;

        // 确保容器可定位（无条件设置，幂等；避免 getComputedStyle 强制同步布局）
        thumbDiv.style.position = 'relative';

        const safeUrl = sanitizeUrl(record.url || '');
        const expectedHref = safeUrl && safeUrl !== '#' ? safeUrl : null;

        // 已有状态标签且 status / 跳转地址均未变：原地融合更新分值；任一变化：移除后重建。
        const existing = item.querySelector<HTMLElement>('.missav-status-tag');
        let badgeChanged = false;
        let currentBadge = existing;
        if (existing) {
            const sameStatus = existing.dataset.status === record.status;
            const sameHref = (existing.getAttribute('href') ?? '') === (expectedHref ?? '');
            if (!sameStatus || !sameHref) {
                existing.remove();
                currentBadge = null;
                badgeChanged = true;
            }
        }
        if (!currentBadge) {
            const badge = createBadge(record.status, record.url, record.score);
            if (badge) {
                thumbDiv.appendChild(badge);
                matched++;
                badgeChanged = true;
            }
        } else {
            const cfg = STATUS_CONFIG[record.status];
            if (cfg && applyBadgeContent(currentBadge, record.status, cfg.label, record.score)) {
                badgeChanged = true;
            }
        }

        // 评分已融合进右上角 `.missav-status-tag`，清理旧版独立右下角 `.jhs-missav-user-rating` 避免双显示。
        const legacyRating = thumbDiv.querySelector<HTMLElement>(RATING_SEL);
        if (legacyRating) {
            legacyRating.remove();
            badgeChanged = true;
        }
        if (badgeChanged) total++;
    }

    return { total, matched };
}

/**
 * 检测当前页面是否为视频播放页。
 * 来源：missavStatusTag.user.js L598-600 isVideoPage。
 * @returns 是否视频播放页
 */
export function isVideoPage(): boolean {
    return document.querySelector('#sprite-plyr') !== null;
}