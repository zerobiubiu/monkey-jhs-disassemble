/**
 * MissAV 多栏筛选数据采集纯函数模块（状态 + 已观看星级 + MissAV 原生收藏 + JavDB 归属清单）。
 *
 * 所有 `.thumbnail.group` 采集入口先经 `isMissavPlaceholderCard` 排除 Alpine `x-show`
 * 骨架占位节点 —— 它们没有真实视频路径，既不该被计入「无标签 / 未收藏 / 无清单」，
 * 也不该被筛选显隐改写（首页首位空位错乱的根因，doc/223）。
 */
import {
    MSF_SAVED_HIDDEN_ATTR,
    MSF_STATUS_HIDDEN_ATTR,
    MSF_VLT_HIDDEN_ATTR,
    getMissavGridCell,
    isMissavPlaceholderCard
} from '@platform/site/missav-grid-cell';

const MISSAV_FILTER_ATTRS = [
    MSF_STATUS_HIDDEN_ATTR,
    MSF_SAVED_HIDDEN_ATTR,
    MSF_VLT_HIDDEN_ATTR
] as const;

/** 判断 MissAV 卡片是否被除 `ownAttr` 之外的其他筛选栏隐藏（用于三栏交叉计数）。 */
function isHiddenByOtherMissavFilters(item: Element, ownAttr: string): boolean {
    const cell = getMissavGridCell(item as HTMLElement);
    return MISSAV_FILTER_ATTRS.some((attr) => attr !== ownAttr && cell.hasAttribute(attr));
}

import { STATUS_CONFIG } from '@plugins/car-status-sync/car-status-sync.contract';

export const NO_TAG_VALUE = 'no-tag';
export const STATUS_ORDER = ['favorite', 'hasWatch', 'filter', 'hasDown'];

/** MissAV 原生收藏筛选值常量。 */
export const MISSAV_SAVED_VALUE = 'saved';
export const MISSAV_UNSAVED_VALUE = 'unsaved';

/** JavDB 归属清单筛选「无标签」值常量。 */
export const NO_VLT_TAG_VALUE = 'no-vlt-tag';

/** 星级芯片值前缀（与状态标签芯片的 `dataset.value` 区分，口径同 JavDB 侧 `score:N`）。 */
export const SCORE_VALUE_PREFIX = 'score:';

/** 已读未知评分芯片值（与 JavDB 侧一致）。 */
export const SCORE_UNKNOWN_VALUE = 'score:unknown';

/** 已读未知评分芯片文案。 */
export const SCORE_UNKNOWN_LABEL = '未知评分';

/** 可选星级（0–5；0 表示明确 0 星）。 */
export const SCORE_RANGE: readonly number[] = [0, 1, 2, 3, 4, 5];

/** 星级芯片文案（与封面右下角评分徽标一致，如 `★ 4`）。 */
export function formatScoreLabel(score: number): string {
    return `★ ${score}`;
}

/** 解析星级芯片值；非星级芯片返回 null。 */
export function parseScoreChipValue(value: string): number | null {
    if (!value.startsWith(SCORE_VALUE_PREFIX)) return null;
    const raw = Number(value.slice(SCORE_VALUE_PREFIX.length));
    return Number.isInteger(raw) && raw >= 0 && raw <= 5 ? raw : null;
}

export function statusToLabel(status: string): string {
    return STATUS_CONFIG[status]?.label || status;
}

export function getItemStatus(item: Element): string | null {
    const tag = item.querySelector<HTMLElement>('.missav-status-tag');
    return tag?.dataset.status || null;
}

/**
 * 读取单张卡片展示的已观看星级。
 *
 * 优先从融合态右上角 `.missav-status-tag[data-score]` 读取，兼容回退旧版 `.jhs-missav-user-rating[data-score]`：
 * - `data-score` 为 `0`–`5` → 返回该整数；
 * - 无 `data-score`（评分未知）或非已观看 → 返回 `null`。
 */
export function getItemScore(item: Element): number | null {
    if (getItemStatus(item) !== 'hasWatch') return null;
    const tag = item.querySelector<HTMLElement>('.missav-status-tag[data-score]');
    const legacy = tag ? null : item.querySelector<HTMLElement>('.jhs-missav-user-rating[data-score]');
    const raw = (tag ?? legacy)?.dataset.score;
    if (!raw) return null;
    const score = Number(raw);
    return Number.isInteger(score) && score >= 0 && score <= 5 ? score : null;
}

/** 判断 MissAV 卡片是否属于「已观看 · 未知评分」子状态。 */
export function isItemWatchedUnknownScore(item: Element): boolean {
    return getItemStatus(item) === 'hasWatch' && getItemScore(item) === null;
}

export function collectStatusCounts(): Record<string, number> {
    const counts: Record<string, number> = {};
    let noTag = 0;
    let hasAnyNoTag = false;
    document.querySelectorAll('.thumbnail.group').forEach((item) => {
        if (isMissavPlaceholderCard(item)) return;
        const visible = !isHiddenByOtherMissavFilters(item, MSF_STATUS_HIDDEN_ATTR);
        const status = getItemStatus(item);
        if (status) {
            const name = statusToLabel(status);
            if (!(name in counts)) counts[name] = 0;
            if (visible) counts[name]++;
        } else {
            hasAnyNoTag = true;
            if (visible) noTag++;
        }
    });
    if (hasAnyNoTag) counts[NO_TAG_VALUE] = noTag;
    return counts;
}

/**
 * 已观看卡片的 7 种子状态分布（0–5 星 + 未知评分）。
 */
export function collectScoreCounts(): { counts: Record<number, number>; watched: number; unknown: number } {
    const counts: Record<number, number> = {};
    let watched = 0;
    let unknown = 0;
    document.querySelectorAll('.thumbnail.group').forEach((item) => {
        if (isMissavPlaceholderCard(item)) return;
        if (isHiddenByOtherMissavFilters(item, MSF_STATUS_HIDDEN_ATTR)) return;
        if (getItemStatus(item) !== 'hasWatch') return;
        const score = getItemScore(item);
        if (score === null) {
            unknown++;
            return;
        }
        watched++;
        counts[score] = (counts[score] ?? 0) + 1;
    });
    return { counts, watched, unknown };
}

/**
 * 计算应展示的星级档位（口径同 JavDB `visibleScoreChips`）。
 *
 * - 页面无任何已观看卡片、且无激活星级芯片 → 不展示（保持界面清爽）；
 * - 计数 > 0 的档位展示；
 * - 已激活（包含/排除）的档位即使计数为 0 也保留，否则筛选态会在结果出现前无声消失。
 */
export function visibleScoreChips(
    counts: Record<number, number>,
    activeValues: ReadonlySet<string>,
    watched: number
): number[] {
    const activeScores = SCORE_RANGE.filter((score) =>
        activeValues.has(`${SCORE_VALUE_PREFIX}${score}`)
    );
    if (watched === 0 && activeScores.length === 0) return [];
    return SCORE_RANGE.filter(
        (score) => (counts[score] ?? 0) > 0 || activeValues.has(`${SCORE_VALUE_PREFIX}${score}`)
    );
}

/** 读取单张 MissAV 卡片的 MissAV 原生收藏态。 */
export function getItemMissavSaved(item: Element): boolean {
    const meta = item.querySelector<HTMLElement>('.jhs-missav-card-meta');
    if (meta?.dataset.missavSaved === 'yes') return true;
    if (meta?.dataset.missavSaved === 'no') return false;
    return item.querySelector('.jhs-missav-saved-badge') !== null;
}

/** 统计当前页面所有卡片的 MissAV 原生收藏与未收藏数量。 */
export function collectMissavSavedCounts(): { saved: number; unsaved: number } {
    let saved = 0;
    let unsaved = 0;
    document.querySelectorAll('.thumbnail.group').forEach((item) => {
        if (isMissavPlaceholderCard(item)) return;
        if (isHiddenByOtherMissavFilters(item, MSF_SAVED_HIDDEN_ATTR)) return;
        if (getItemMissavSaved(item)) saved++;
        else unsaved++;
    });
    return { saved, unsaved };
}

/** 读取单张 MissAV 卡片的 JavDB 归属清单名称列表（去重）。 */
export function getItemVltTags(item: Element): string[] {
    const tags: string[] = [];
    const seen = new Set<string>();
    item.querySelectorAll<HTMLElement>('.jhs-missav-vlt-tag').forEach((el) => {
        const name = (el.dataset.vltName || el.textContent || '').trim();
        if (!name || seen.has(name)) return;
        seen.add(name);
        tags.push(name);
    });
    return tags;
}

/** 统计当前页面所有卡片的 JavDB 归属清单出现次数与无清单卡片数。 */
export function collectVltTagCounts(): {
    counts: Record<string, number>;
    orderedNames: string[];
    noTagCount: number;
} {
    const counts: Record<string, number> = {};
    let noTagCount = 0;
    document.querySelectorAll('.thumbnail.group').forEach((item) => {
        if (isMissavPlaceholderCard(item)) return;
        const visible = !isHiddenByOtherMissavFilters(item, MSF_VLT_HIDDEN_ATTR);
        const tags = getItemVltTags(item);
        if (tags.length === 0) {
            if (visible) noTagCount++;
            return;
        }
        for (const name of tags) {
            if (!(name in counts)) counts[name] = 0;
            if (visible) counts[name]++;
        }
    });
    const orderedNames = Object.keys(counts).sort((a, b) => {
        const diff = counts[b] - counts[a];
        return diff !== 0 ? diff : a.localeCompare(b, 'zh-CN');
    });
    return { counts, orderedNames, noTagCount };
}