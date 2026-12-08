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

/** 状态徽标记录视图（`score` 仅 `hasWatch` 且 0..5 时有效，`undefined` = 评分未知）。 */
export interface MissavBadgeRecord {
    status: string;
    url: string;
    score?: number;
}

const RATING_SEL = '.jhs-missav-user-rating';
/** 站点原生时长徽标（封面右下角），评分徽标需叠在其正上方。 */
const DURATION_BADGE_SEL = '.bottom-1.right-1';
const RATING_PLACEHOLDER_TEXT = '已看';
const RATING_PLACEHOLDER_TITLE = 'JavDB 已观看（评分未知）';

/**
 * 归一化展示用评分：仅 `hasWatch` 且为 0..5 的有限数值时有效。
 *
 * 0 是**明确分值**（已观看未评星），不是未知；未知由 `undefined` 表达。
 */
function normalizeRatingScore(status: string, score: unknown): number | undefined {
    if (status !== 'hasWatch') return undefined;
    if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 5) return undefined;
    return Math.round(score);
}

/**
 * 创建一个状态标签（<a> 元素，确保在 Alpine.js 事件层中可点击跳转）。
 * 来源：missavStatusTag.user.js L475-512 createBadge。
 *
 * 只承载状态文案，不承载星级（评分在 {@link syncUserRating} 的独立徽标里）。
 *
 * @param status 状态值（favorite/hasWatch/filter/hasDown）
 * @param url 点击跳转的 javdb URL
 * @returns HTMLAnchorElement 或 null（status 未知时）
 */
export function createBadge(status: string, url: string): HTMLAnchorElement | null {
    const cfg = STATUS_CONFIG[status];
    if (!cfg) return null;

    const a = document.createElement('a');
    a.className = 'missav-status-tag';
    a.dataset.status = status;
    a.textContent = cfg.label;
    const safeUrl = sanitizeUrl(url || '');
    if (safeUrl && safeUrl !== '#') {
        a.href = safeUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
    } else {
        a.removeAttribute('href');
    }
    a.title = '点击跳转到 javdb 详情页';
    a.style.cssText = [
        'border-radius:10px',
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
        'font-size:0.75rem',
        'height:2em',
        'justify-content:center',
        'line-height:1.5',
        'white-space:nowrap',
        'color:rgb(255,255,255)',
        'pointer-events:auto',
        `background-color:${cfg.color} !important`,
        'min-width:80px',
        'width:auto',
        'padding:0 8px',
        'box-sizing:border-box',
        'text-decoration:none'
    ].join(';');

    return a;
}

/** 以 `document.createElement` 构建 `★ N` 内容（零硬编码 HTML，§9.7）。 */
function fillRatedContent(el: HTMLElement, score: number): void {
    el.textContent = '';
    const icon = document.createElement('span');
    icon.className = 'jhs-rd-icon';
    icon.textContent = '\u2605';
    const num = document.createElement('span');
    num.className = 'jhs-rd-num';
    num.textContent = String(score);
    el.append(icon, num);
}

/**
 * 在封面 `div.relative` 右下角同步评分徽标（原地更新，绝不重建可见节点）。
 *
 * - 仅 `hasWatch` 卡片有评分语义；非已观看或无记录时移除残留徽标；
 * - 明确分值（含 0）→ 金色 `is-rated` + `data-score`；
 * - 未知分值 → 绿色 `is-placeholder`，**不写** `data-score`（星级筛选据此不误归 `0星`）；
 * - 封面右下角存在站点原生时长徽标时加 `.has-duration-below`，叠在时长正上方。
 *
 * @param thumb 封面容器（`div.relative`）
 * @param status 状态值
 * @param score 评分原值（`undefined` = 未知）
 * @returns 是否发生可见变更（供调用方统计）
 */
function syncUserRating(thumb: HTMLElement, status: string, score: unknown): boolean {
    const existing = thumb.querySelector<HTMLElement>(RATING_SEL);
    if (status !== 'hasWatch') {
        existing?.remove();
        return existing !== null;
    }

    const rating = normalizeRatingScore(status, score);
    const withDuration = thumb.querySelector(DURATION_BADGE_SEL) !== null;
    const nextClass =
        `jhs-missav-user-rating ${rating === undefined ? 'is-placeholder' : 'is-rated'}` +
        (withDuration ? ' has-duration-below' : '');
    const nextTitle =
        rating === undefined ? RATING_PLACEHOLDER_TITLE : `JavDB 个人评分：${rating}/5 星`;

    const el = existing ?? document.createElement('div');
    let changed = false;

    if (el.className !== nextClass) {
        el.className = nextClass;
        changed = true;
    }
    if (rating === undefined) {
        if (el.dataset.score !== undefined) {
            delete el.dataset.score;
            changed = true;
        }
        if (el.textContent !== RATING_PLACEHOLDER_TEXT) {
            el.textContent = RATING_PLACEHOLDER_TEXT;
            changed = true;
        }
    } else if (el.dataset.score !== String(rating) || el.childElementCount !== 2) {
        el.dataset.score = String(rating);
        fillRatedContent(el, rating);
        changed = true;
    }
    if (el.title !== nextTitle) {
        el.title = nextTitle;
        changed = true;
    }
    if (!existing) {
        thumb.appendChild(el);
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

        // 已有状态标签且 status / 跳转地址均未变：保留；任一变化：移除后重建。
        const existing = item.querySelector<HTMLElement>('.missav-status-tag');
        let badgeChanged = false;
        if (existing) {
            const sameStatus = existing.dataset.status === record.status;
            const sameHref = (existing.getAttribute('href') ?? '') === (expectedHref ?? '');
            if (!sameStatus || !sameHref) {
                existing.remove();
                badgeChanged = true;
            }
        }
        if (!existing || badgeChanged) {
            const badge = createBadge(record.status, record.url);
            if (badge) {
                thumbDiv.appendChild(badge);
                matched++;
                badgeChanged = true;
            }
        }

        const ratingChanged = syncUserRating(thumbDiv, record.status, record.score);
        if (badgeChanged || ratingChanged) total++;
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