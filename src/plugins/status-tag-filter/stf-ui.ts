/**
 * 筛选栏 UI —— 从 status-tag-filter-plugin.ts 拆出的 UI 构建方法。
 *
 * 接入 `core/util/site/filter-chips.ts` 共享三态交互（左键包含 / 右键排除 /
 * 双击单选本栏 / 空白区双击清空）。
 */
import {
    bindFilterBarInteraction,
    collectChipStates,
    getChipState,
    initFilterChip,
    applyChipTone,
    syncFilterChipCount,
    type ChipFilterState
} from '@platform/site/filter-chips';
import {
    FILTER_BAR_PRIORITY,
    applyListMountPoint,
    type ListMountPoint
} from '@platform/site/list-mount';
import { mountScopedFilterBar, queryFilterControls } from '@platform/site/filter-scope';

import type { FilterScope } from '@types-app/filter-scope';

import { STATUS_TAG_CONFIG } from '@platform/ui/util-status-tag';
import { collectStatusFilterStats, NO_TAG_VALUE } from '@plugins/status-tag-filter/stf-collect';
import { applyFilter } from '@plugins/status-tag-filter/stf-apply';
import {
    SCORE_UNKNOWN_LABEL,
    SCORE_UNKNOWN_VALUE,
    SCORE_VALUE_PREFIX,
    formatScoreLabel,
    getItemCarNum,
    getScore,
    isWatchedUnknownScore,
    visibleScoreChips
} from '@plugins/status-tag-filter/stf-score';

/** 日志前缀。 */
export const LOG = '[状态标签筛选]';

const CHIP_SELECTOR = '.status-tag-filter-chip';
const INCLUDE_CLASS = 'active';

/** 协调器持有各自筛选栏引用，只刷新对应范围的芯片。 */
export interface StatusFilterBar extends HTMLDivElement {
    _refreshChips: () => void;
}

/**
 * 创建单个状态筛选芯片。
 *
 * @param labelText 芯片文本
 * @param value 芯片值（标签文本、星级键或 'no-tag'）
 * @param opts 选项（isNoTag/count/state）
 * @returns 芯片 span 元素
 */
export function createFilterChip(
    labelText: string,
    value: string,
    opts: { isNoTag?: boolean; count?: number; state?: ChipFilterState } = {}
): HTMLSpanElement {
    const { isNoTag = false, count, state = 'none' } = opts;
    const chip = document.createElement('span');
    chip.className = 'status-tag-filter-chip';
    if (isNoTag) chip.classList.add('no-status');
    chip.textContent = count !== undefined ? `${labelText} ${count}` : labelText;
    chip.dataset.value = value;
    if (count !== undefined) chip.dataset.count = String(count);
    initFilterChip(chip, { includeClass: INCLUDE_CLASS, initialState: state });
    if (!isNoTag && value === SCORE_UNKNOWN_VALUE) {
        applyChipTone(chip, '#eab308', '#fff');
    } else if (!isNoTag && value.startsWith(SCORE_VALUE_PREFIX)) {
        applyChipTone(chip, '#f57c00', '#fff');
    } else if (!isNoTag) {
        const matched = Object.values(STATUS_TAG_CONFIG).find((cfg) => cfg.text === labelText);
        if (matched) applyChipTone(chip, matched.color, '#fff');
    }
    return chip;
}

/**
 * 构建状态筛选栏并按优先级挂载。
 * 内部定义 refreshChips（收集 status-tag 与星级并重建芯片，保留包含/排除状态）。
 *
 * @param mount 可选：直挂点（超时兜底用）；缺省则按优先级入栈（doc/50）
 * @param scope 可选：推荐等独立卡片区域；省略时只操作主页面筛选栏
 */
export function doBuild(mount?: ListMountPoint, scope?: FilterScope): StatusFilterBar | undefined {
    const existing = queryFilterControls<StatusFilterBar>('.status-tag-filter-bar', scope)[0];
    if (existing) return existing;

    const filterBar = document.createElement('div') as StatusFilterBar;
    filterBar.className = 'status-tag-filter-bar';
    if (scope) filterBar.dataset.jhsFilterScope = 'status';

    const label = document.createElement('span');
    label.className = 'status-tag-filter-label';
    label.textContent = '\u72B6\u6001:'; // 状态:
    filterBar.appendChild(label);

    const chipsContainer = document.createElement('div');
    chipsContainer.className = 'status-tag-filter-chips';
    filterBar.appendChild(chipsContainer);

    const refreshChips = (): void => {
        const savedStates = collectChipStates(chipsContainer, CHIP_SELECTOR, INCLUDE_CLASS);
        const existingMap = new Map<string, HTMLElement>();
        chipsContainer.querySelectorAll<HTMLElement>(CHIP_SELECTOR).forEach((el) => {
            if (el.dataset.value) existingMap.set(el.dataset.value, el);
        });
        const selectedKeys = new Set(savedStates.keys());
        const nextNodes: HTMLElement[] = [];

        const stats = collectStatusFilterStats(
            scope,
            getItemCarNum,
            isWatchedUnknownScore,
            getScore
        );

        // "无状态" 芯片（始终在第一位，带计数）
        const noCount = stats.noStatusCount;
        const existingNoTag = existingMap.get(NO_TAG_VALUE);
        if (existingNoTag) {
            syncFilterChipCount(existingNoTag, noCount);
            nextNodes.push(existingNoTag);
        } else {
            nextNodes.push(
                createFilterChip('无状态', NO_TAG_VALUE, {
                    isNoTag: true,
                    count: noCount,
                    state: savedStates.get(NO_TAG_VALUE) ?? 'none'
                })
            );
        }

        // 各状态标签芯片（根据页面实际内容动态生成，带计数）
        const allCounts = stats.tagCounts;
        const tagNames = new Set(Object.keys(allCounts));
        selectedKeys.forEach((value) => {
            if (value !== NO_TAG_VALUE && !value.startsWith(SCORE_VALUE_PREFIX)) tagNames.add(value);
        });
        const sortedTags = Array.from(tagNames).sort();
        sortedTags.forEach((tagName: string) => {
            const count = allCounts[tagName] ?? 0;
            const existing = existingMap.get(tagName);
            if (existing) {
                syncFilterChipCount(existing, count);
                nextNodes.push(existing);
                return;
            }
            nextNodes.push(
                createFilterChip(tagName, tagName, {
                    count,
                    state: savedStates.get(tagName) ?? 'none'
                })
            );
        });

        // 已读 7 种子状态：未知评分 + 0–5 星（保留有计数或处于包含/排除态的档位）
        const unknownCount = stats.unknownScoreCount;
        if (unknownCount > 0 || selectedKeys.has(SCORE_UNKNOWN_VALUE)) {
            const existingUnknown = existingMap.get(SCORE_UNKNOWN_VALUE);
            if (existingUnknown) {
                syncFilterChipCount(existingUnknown, unknownCount);
                nextNodes.push(existingUnknown);
            } else {
                const chip = createFilterChip(SCORE_UNKNOWN_LABEL, SCORE_UNKNOWN_VALUE, {
                    count: unknownCount,
                    state: savedStates.get(SCORE_UNKNOWN_VALUE) ?? 'none'
                });
                chip.classList.add('score-chip', 'score-unknown-chip');
                nextNodes.push(chip);
            }
        }
        const scoreCounts = stats.scoreCounts;
        visibleScoreChips(scoreCounts, selectedKeys).forEach((score: number) => {
            const value = `${SCORE_VALUE_PREFIX}${score}`;
            const count = scoreCounts[score] ?? 0;
            const existing = existingMap.get(value);
            if (existing) {
                syncFilterChipCount(existing, count);
                nextNodes.push(existing);
                return;
            }
            const chip = createFilterChip(formatScoreLabel(score), value, {
                count,
                state: savedStates.get(value) ?? 'none'
            });
            chip.classList.add('score-chip');
            nextNodes.push(chip);
        });

        chipsContainer.replaceChildren(...nextNodes);
    };

    bindFilterBarInteraction(filterBar, {
        chipSelector: CHIP_SELECTOR,
        includeClass: INCLUDE_CLASS,
        onChange: () => {
            applyFilter(scope);
            const hasInactiveZeroChip = Array.from(
                chipsContainer.querySelectorAll<HTMLElement>(`${CHIP_SELECTOR}[data-count="0"]`)
            ).some(
                (el) =>
                    el.dataset.value !== NO_TAG_VALUE &&
                    getChipState(el, INCLUDE_CLASS) === 'none'
            );
            if (hasInactiveZeroChip) refreshChips();
        },
        onRefresh: refreshChips
    });

    refreshChips();

    // 入栈（顺序权威=优先级）；无锚点时的超时兜底才走直挂
    if (scope) mountScopedFilterBar(filterBar, FILTER_BAR_PRIORITY.status, scope);
    else if (mount) applyListMountPoint(mount, filterBar);
    else if (!mountScopedFilterBar(filterBar, FILTER_BAR_PRIORITY.status)) return undefined;

    filterBar._refreshChips = refreshChips;
    (filterBar as StatusFilterBar & { _applyFilter?: () => void })._applyFilter = () => applyFilter(scope);

    console.log(`${LOG} 筛选栏已挂载`);
    return filterBar;
}
