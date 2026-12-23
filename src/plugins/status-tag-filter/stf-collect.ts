/**
 * 状态标签收集 —— 从 status-tag-filter-plugin.ts 拆出的收集函数。
 *
 * collectStatusTagCounts：收集每个 status-tag 文本的出现次数（排除 jhs 屏蔽卡片）。
 * countNoStatusItems：计算无状态标签的卡片数（排除 jhs 屏蔽卡片）。
 */

import { isHiddenByOtherFilters, queryFilterItems } from '@platform/site/filter-scope';

import type { FilterScope } from '@types-app/filter-scope';

/** 卡片内部 status-tag 选择器（兼容挂在 .cover 或 .tags.has-addons 下的状态标签）。 */
export const STATUS_TAG_SELECTOR = '.tag.is-success.status-tag';

/**
 * jhs 主项目的隐藏标记属性名。
 * jhs ListPagePlugin.filterMovieList 用 `$item.hide().attr('data-hide', YES)`
 * （值为 "yes"），showCarNumBox 用 `data-hide="<carNum>-hide"`（临时隐藏）。
 * 两种值都表示卡片被 jhs 隐藏，本脚本统一检查属性是否存在（不关心值）。
 */
export const JHS_HIDE_ATTR = 'data-hide';

/** 无状态芯片的值。 */
export const NO_TAG_VALUE = 'no-tag';

/** 本栏隐藏卡片属性（交叉计数时忽略自身、尊重其他筛选栏与基础屏蔽）。 */
const STATUS_TAG_HIDDEN_ATTR = 'data-status-tag-hidden';

/** 读取状态标签的纯净状态文案（兼容融合评分节点 `.jhs-status-score`）。 */
export function getStatusTagLabel(el: Element): string {
    const htmlEl = el as HTMLElement;
    const preset = htmlEl.dataset?.jhsStatusLabel?.trim();
    if (preset) return preset;
    // 无预设属性时排除子评分节点文本
    if (el.querySelector('.jhs-status-score')) {
        let text = '';
        for (const node of Array.from(el.childNodes)) {
            if (node.nodeType === Node.TEXT_NODE) text += node.textContent ?? '';
        }
        return text.trim();
    }
    return el.textContent?.trim() || '';
}

export interface StatusFilterStats {
    noStatusCount: number;
    tagCounts: Record<string, number>;
    unknownScoreCount: number;
    scoreCounts: Record<number, number>;
}

/**
 * 单次遍历统计筛选栏所需全部计数（替代原本 4 次独立全量 DOM 遍历）。
 */
export function collectStatusFilterStats(
    scope: FilterScope | undefined,
    getCarNum: (item: Element) => string,
    isUnknownScore: (carNum: string) => boolean,
    getScoreByCarNum: (carNum: string) => number | null
): StatusFilterStats {
    let noStatusCount = 0;
    const tagCounts: Record<string, number> = {};
    let unknownScoreCount = 0;
    const scoreCounts: Record<number, number> = {};
    for (const item of Array.from(queryFilterItems(scope))) {
        const hiddenByOther = isHiddenByOtherFilters(item, STATUS_TAG_HIDDEN_ATTR);
        const tags = item.querySelectorAll(STATUS_TAG_SELECTOR);
        if (!hiddenByOther && tags.length === 0) noStatusCount++;
        if (!item.hasAttribute(JHS_HIDE_ATTR)) {
            for (const el of Array.from(tags)) {
                const text = getStatusTagLabel(el);
                if (!text) continue;
                if (!(text in tagCounts)) tagCounts[text] = 0;
                if (!hiddenByOther) tagCounts[text]++;
            }
        }
        if (hiddenByOther) continue;
        const carNum = getCarNum(item);
        if (isUnknownScore(carNum)) unknownScoreCount++;
        const score = getScoreByCarNum(carNum);
        if (score !== null) scoreCounts[score] = (scoreCounts[score] ?? 0) + 1;
    }
    return { noStatusCount, tagCounts, unknownScoreCount, scoreCounts };
}

/**
 * 收集每个 status-tag 文本的出现次数。
 * 对应原 L40-52。
 *
 * doc/48 增强：排除被 jhs 屏蔽的卡片（带 data-hide 属性），
 * 芯片计数只反映实际可见的卡片，避免计数失真。
 *
 * @returns 标签文本→计数映射
 */
export function collectStatusTagCounts(scope?: FilterScope): Record<string, number> {
    const counts: Record<string, number> = {};
    queryFilterItems(scope).forEach((item: Element) => {
        if (item.hasAttribute(JHS_HIDE_ATTR)) return;
        const visible = !isHiddenByOtherFilters(item, STATUS_TAG_HIDDEN_ATTR);
        item.querySelectorAll(STATUS_TAG_SELECTOR).forEach((el: Element) => {
            const text = getStatusTagLabel(el);
            if (!text) return;
            if (!(text in counts)) counts[text] = 0;
            if (visible) counts[text]++;
        });
    });
    return counts;
}

/**
 * 计算无状态的卡片数。
 * 对应原 L57-66。
 *
 * @returns 无状态的卡片数
 */
export function countNoStatusItems(scope?: FilterScope): number {
    let count = 0;
    queryFilterItems(scope).forEach((item: Element) => {
        if (isHiddenByOtherFilters(item, STATUS_TAG_HIDDEN_ATTR)) return;
        if (!item.querySelector(STATUS_TAG_SELECTOR)) {
            count++;
        }
    });
    return count;
}
