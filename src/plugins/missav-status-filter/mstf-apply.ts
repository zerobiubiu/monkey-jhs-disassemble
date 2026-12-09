/**
 * MissAV 多栏筛选过滤逻辑 —— 状态（含已观看星级） / MissAV 原生收藏 / JavDB 归属清单三栏交集显隐。
 *
 * 显隐裁决统一委托站点级共享模块 `@platform/site/missav-grid-cell`：
 * 三栏各自维护独立隐藏属性（`data-msf-hidden` / `data-msf-saved-hidden` /
 * `data-msf-vlt-hidden`），由 `syncMissavCellDisplay` 合成 grid cell 的最终 display，
 * 与同番号折叠标记 `data-jhs-card-group-folded` 正交共存、互不覆盖；
 * `isMissavPlaceholderCard` 排除 Alpine `x-show` 骨架占位节点，绝不擦除站点自身的
 * `display: none`（首页首位空位错乱的根因，doc/223）。
 */
import {
    MSF_SAVED_HIDDEN_ATTR,
    MSF_STATUS_HIDDEN_ATTR,
    MSF_VLT_HIDDEN_ATTR,
    getMissavGridCell,
    isMissavPlaceholderCard,
    setMissavCellHidden,
    syncMissavCellDisplay
} from '@platform/site/missav-grid-cell';
import {
    hasActiveSelections,
    matchesIncludeExclude,
    type FilterSelections
} from '@platform/site/filter-chips';

import {
    MISSAV_SAVED_VALUE,
    MISSAV_UNSAVED_VALUE,
    NO_TAG_VALUE,
    NO_VLT_TAG_VALUE,
    SCORE_UNKNOWN_VALUE,
    getItemMissavSaved,
    getItemScore,
    getItemStatus,
    getItemVltTags,
    parseScoreChipValue
} from '@plugins/missav-status-filter/mstf-collect';

/** 兼容旧调用方（直接传包含集合）与新版三态（包含 + 排除集合）。 */
export type MissavFilterInput = ReadonlySet<string> | FilterSelections;

function normalizeSelections(input: MissavFilterInput): FilterSelections {
    if (input instanceof Set) {
        return { included: new Set(input), excluded: new Set() };
    }
    return input as FilterSelections;
}

/**
 * 判定单张卡片是否通过「状态」栏筛选条件（状态标签值 + 已观看星级同一状态机）。
 *
 * - 普通状态值命中 `itemStatus`（无标签卡片以 {@link NO_TAG_VALUE} 参与）；
 * - `score:N` 命中已观看卡片的星级（`score:0` 表示已观看未评分）；
 * - 同一栏内包含/排除语义完全共用 {@link matchesIncludeExclude}（排除优先、包含 OR）。
 *
 * @param itemStatus 卡片状态 key（null 表示无状态标签）
 * @param filter 包含/排除集合
 * @param itemScore 已观看星级（null 表示非已观看，不参与星级命中）
 */
export function shouldShow(
    itemStatus: string | null,
    filter: MissavFilterInput,
    itemScore: number | null = null
): boolean {
    const selections = normalizeSelections(filter);
    if (!hasActiveSelections(selections)) return true;
    const key = itemStatus ?? NO_TAG_VALUE;
    return matchesIncludeExclude(selections, (values) => {
        if (values.has(key)) return true;
        if (itemStatus === 'hasWatch' && itemScore === null && values.has(SCORE_UNKNOWN_VALUE)) {
            return true;
        }
        if (itemScore === null) return false;
        for (const value of values) {
            if (parseScoreChipValue(value) === itemScore) return true;
        }
        return false;
    });
}

/** 判定单张卡片是否通过「MissAV 原生收藏」筛选条件。 */
export function shouldShowByMissavSaved(isSaved: boolean, filter: MissavFilterInput): boolean {
    const selections = normalizeSelections(filter);
    if (!hasActiveSelections(selections)) return true;
    const key = isSaved ? MISSAV_SAVED_VALUE : MISSAV_UNSAVED_VALUE;
    return matchesIncludeExclude(selections, (values) => values.has(key));
}

/** 判定单张卡片是否通过「JavDB 归属清单」筛选条件。 */
export function shouldShowByVltTags(
    itemTags: readonly string[],
    filter: MissavFilterInput
): boolean {
    const selections = normalizeSelections(filter);
    if (!hasActiveSelections(selections)) return true;
    if (itemTags.length === 0) {
        return matchesIncludeExclude(selections, (values) => values.has(NO_VLT_TAG_VALUE));
    }
    return matchesIncludeExclude(selections, (values) => itemTags.some((tag) => values.has(tag)));
}

/** 置位/清除单栏隐藏标记，并立即按全部隐藏属性（含分组折叠）重算 cell 显隐。 */
function setBarHidden(cell: HTMLElement, attr: string, hidden: boolean): void {
    setMissavCellHidden(cell, attr, hidden);
    syncMissavCellDisplay(cell);
}

/** 应用「状态」栏筛选（含已观看星级；保留 `applyFilter` 导出与 `data-msf-hidden` 契约）。 */
export function applyFilter(filter: MissavFilterInput): void {
    const selections = normalizeSelections(filter);
    document.querySelectorAll<HTMLElement>('.thumbnail.group').forEach((item) => {
        if (isMissavPlaceholderCard(item)) return;
        const cell = getMissavGridCell(item);
        const status = getItemStatus(item);
        const score = getItemScore(item);
        setBarHidden(cell, MSF_STATUS_HIDDEN_ATTR, !shouldShow(status, selections, score));
    });
}

/** 应用「MissAV 原生收藏」栏筛选。 */
export function applyMissavSavedFilter(filter: MissavFilterInput): void {
    const selections = normalizeSelections(filter);
    document.querySelectorAll<HTMLElement>('.thumbnail.group').forEach((item) => {
        if (isMissavPlaceholderCard(item)) return;
        const cell = getMissavGridCell(item);
        const isSaved = getItemMissavSaved(item);
        setBarHidden(cell, MSF_SAVED_HIDDEN_ATTR, !shouldShowByMissavSaved(isSaved, selections));
    });
}

/** 应用「JavDB 归属清单」栏筛选。 */
export function applyMissavVltFilter(filter: MissavFilterInput): void {
    const selections = normalizeSelections(filter);
    document.querySelectorAll<HTMLElement>('.thumbnail.group').forEach((item) => {
        if (isMissavPlaceholderCard(item)) return;
        const cell = getMissavGridCell(item);
        const tags = getItemVltTags(item);
        setBarHidden(cell, MSF_VLT_HIDDEN_ATTR, !shouldShowByVltTags(tags, selections));
    });
}