/**
 * MissAV 多栏筛选芯片渲染 —— 从 `missav-status-filter-plugin.ts` 拆出的纯 DOM 构建函数。
 *
 * 只负责「按当前页面数据重建某一栏芯片并保活已包含/已排除状态」，
 * 不绑定交互、不应用筛选：交互由 `@platform/site/filter-chips` 的统一委托接管，
 * 显隐由 `mstf-apply.ts` 应用。拆分依据：AGENTS.md §10.1（单文件行数上限）与
 * §10.2（渲染与事件绑定/状态管理分离）。
 */
import {
    applyChipTone,
    collectChipStates,
    initFilterChip,
    syncFilterChipCount
} from '@platform/site/filter-chips';
import { STATUS_TAG_CONFIG } from '@platform/ui/util-status-tag';

import {
    MISSAV_SAVED_VALUE,
    MISSAV_UNSAVED_VALUE,
    NO_TAG_VALUE,
    NO_VLT_TAG_VALUE,
    SCORE_UNKNOWN_LABEL,
    SCORE_UNKNOWN_VALUE,
    SCORE_VALUE_PREFIX,
    STATUS_ORDER,
    collectMissavSavedCounts,
    collectScoreCounts,
    collectStatusCounts,
    collectVltTagCounts,
    formatScoreLabel,
    statusToLabel,
    visibleScoreChips
} from '@plugins/missav-status-filter/mstf-collect';

/** 芯片「包含」态类名（三栏共用）。 */
export const INCLUDE_CLASS = 'active';
export const STATUS_CHIP_SEL = '.missav-status-filter-chip';
export const SAVED_CHIP_SEL = '.missav-saved-filter-chip';
export const VLT_CHIP_SEL = '.missav-vlt-filter-chip';

/** 原地更新已存在芯片的计数（保留原 DOM 节点引用，避免跨栏交叉刷新时销毁节点导致闪烁或引用失效）。 */
function reuseOrCreateChip(
    existingMap: Map<string, HTMLElement>,
    value: string,
    count: number,
    create: () => HTMLElement
): HTMLElement {
    const existing = existingMap.get(value);
    if (existing) {
        syncFilterChipCount(existing, count);
        return existing;
    }
    return create();
}

/** 根据状态 key 映射 JavDB 同源状态配色。 */
function applyMissavStatusTone(chip: HTMLElement, status: string): void {
    const map: Record<string, string | undefined> = {
        favorite: STATUS_TAG_CONFIG.IS_FAVORITE.color,
        hasWatch: STATUS_TAG_CONFIG.IS_HAS_WATCH.color,
        filter: STATUS_TAG_CONFIG.IS_FILTERED.color
    };
    const color = map[status];
    if (color) applyChipTone(chip, color, '#fff');
}

/** 渲染「状态:」栏芯片（无状态置首常驻 + 状态标签 + 已观看星级）。 */
export function renderStatusChips(chips: HTMLDivElement): void {
    const savedStates = collectChipStates(chips, STATUS_CHIP_SEL, INCLUDE_CLASS);
    const existingMap = new Map<string, HTMLElement>();
    chips.querySelectorAll<HTMLElement>(STATUS_CHIP_SEL).forEach((el) => {
        if (el.dataset.value) existingMap.set(el.dataset.value, el);
    });

    const counts = collectStatusCounts();
    const { counts: scoreCounts, watched, unknown } = collectScoreCounts();
    const hasAnyStatus =
        STATUS_ORDER.some((status) => (counts[statusToLabel(status)] ?? 0) > 0 || savedStates.has(status)) ||
        (counts[NO_TAG_VALUE] ?? 0) > 0 ||
        savedStates.has(NO_TAG_VALUE) ||
        watched > 0 ||
        unknown > 0;
    if (!hasAnyStatus) {
        chips.textContent = '';
        return;
    }

    const nextNodes: HTMLElement[] = [];

    // 1) 「无状态」芯片置首常驻（含 0）
    const noCount = counts[NO_TAG_VALUE] ?? 0;
    nextNodes.push(
        reuseOrCreateChip(existingMap, NO_TAG_VALUE, noCount, () => {
            const chip = document.createElement('span');
            chip.className = 'missav-status-filter-chip no-status';
            chip.textContent = `无状态 ${noCount}`;
            chip.dataset.value = NO_TAG_VALUE;
            chip.dataset.count = String(noCount);
            initFilterChip(chip, {
                includeClass: INCLUDE_CLASS,
                initialState: savedStates.get(NO_TAG_VALUE) ?? 'none'
            });
            return chip;
        })
    );

    // 2) 各状态标签芯片
    for (const status of STATUS_ORDER) {
        const label = statusToLabel(status);
        const count = counts[label] ?? 0;
        const state = savedStates.get(status) ?? 'none';
        if (count === 0 && state === 'none' && !(label in counts)) continue;

        nextNodes.push(
            reuseOrCreateChip(existingMap, status, count, () => {
                const chip = document.createElement('span');
                chip.className = 'missav-status-filter-chip';
                chip.textContent = `${label} ${count}`;
                chip.dataset.value = status;
                chip.dataset.count = String(count);
                initFilterChip(chip, { includeClass: INCLUDE_CLASS, initialState: state });
                applyMissavStatusTone(chip, status);
                return chip;
            })
        );
    }

    // 3) 已观看 7 种子状态芯片：未知评分 + score:0–score:5（零计数选中保活）
    if (unknown > 0 || savedStates.has(SCORE_UNKNOWN_VALUE)) {
        nextNodes.push(
            reuseOrCreateChip(existingMap, SCORE_UNKNOWN_VALUE, unknown, () => {
                const chip = document.createElement('span');
                chip.className = 'missav-status-filter-chip score-chip score-unknown-chip';
                chip.textContent = `${SCORE_UNKNOWN_LABEL} ${unknown}`;
                chip.dataset.value = SCORE_UNKNOWN_VALUE;
                chip.dataset.count = String(unknown);
                initFilterChip(chip, {
                    includeClass: INCLUDE_CLASS,
                    initialState: savedStates.get(SCORE_UNKNOWN_VALUE) ?? 'none'
                });
                applyChipTone(chip, '#eab308', '#fff');
                return chip;
            })
        );
    }
    const scoreValues = visibleScoreChips(scoreCounts, new Set(savedStates.keys()), watched);
    for (const score of scoreValues) {
        const value = `${SCORE_VALUE_PREFIX}${score}`;
        const count = scoreCounts[score] ?? 0;
        nextNodes.push(
            reuseOrCreateChip(existingMap, value, count, () => {
                const chip = document.createElement('span');
                chip.className = 'missav-status-filter-chip score-chip';
                chip.textContent = `${formatScoreLabel(score)} ${count}`;
                chip.dataset.value = value;
                chip.dataset.count = String(count);
                initFilterChip(chip, {
                    includeClass: INCLUDE_CLASS,
                    initialState: savedStates.get(value) ?? 'none'
                });
                return chip;
            })
        );
    }

    chips.replaceChildren(...nextNodes);
}

/**
 * 渲染「MissAV:」原生收藏筛选栏芯片（未收藏在前，已收藏去心形，与 JavDB 侧完全一致）。
 *
 * 芯片区保持纯净；补齐收藏快捷按钮仅在收藏页（`/{lang}/saved`）筛选栈底部挂载（`.jhs-missav-sync-saved-btn`）。
 */
export function renderSavedChips(chips: HTMLDivElement): void {
    const savedStates = collectChipStates(chips, SAVED_CHIP_SEL, INCLUDE_CLASS);
    const existingMap = new Map<string, HTMLElement>();
    chips.querySelectorAll<HTMLElement>(SAVED_CHIP_SEL).forEach((el) => {
        if (el.dataset.value) existingMap.set(el.dataset.value, el);
    });
    const { saved, unsaved } = collectMissavSavedCounts();
    const hasCardMeta = document.querySelector('.jhs-missav-card-meta') !== null;

    if (!hasCardMeta && saved === 0 && savedStates.size === 0) {
        chips.textContent = '';
        return;
    }

    const hasSavedAny = saved > 0 || savedStates.size > 0 || existingMap.size > 0;
    if (!hasSavedAny) {
        chips.textContent = '';
        return;
    }

    const entries: Array<{ value: string; label: string; count: number; isSaved: boolean }> = [
        { value: MISSAV_UNSAVED_VALUE, label: `未收藏 ${unsaved}`, count: unsaved, isSaved: false },
        { value: MISSAV_SAVED_VALUE, label: `已收藏 ${saved}`, count: saved, isSaved: true }
    ];
    const nextNodes: HTMLElement[] = [];
    for (const entry of entries) {
        const state = savedStates.get(entry.value) ?? 'none';
        nextNodes.push(
            reuseOrCreateChip(existingMap, entry.value, entry.count, () => {
                const chip = document.createElement('span');
                chip.className = `missav-saved-filter-chip ${entry.isSaved ? 'is-saved' : 'is-unsaved'}`;
                chip.textContent = entry.label;
                chip.dataset.value = entry.value;
                chip.dataset.count = String(entry.count);
                initFilterChip(chip, { includeClass: INCLUDE_CLASS, initialState: state });
                return chip;
            })
        );
    }
    chips.replaceChildren(...nextNodes);
}

/** 渲染「清单:」JavDB 归属清单筛选栏芯片（无清单置首常驻 + 抄取清单标签原色）。 */
export function renderVltChips(chips: HTMLDivElement): void {
    const savedStates = collectChipStates(chips, VLT_CHIP_SEL, INCLUDE_CLASS);
    const existingMap = new Map<string, HTMLElement>();
    chips.querySelectorAll<HTMLElement>(VLT_CHIP_SEL).forEach((el) => {
        if (el.dataset.value) existingMap.set(el.dataset.value, el);
    });
    const { counts, orderedNames, noTagCount } = collectVltTagCounts();

    // 页面无任何归属清单标签且无活跃选中/排除项时折叠整行
    if (orderedNames.length === 0 && savedStates.size === 0) {
        chips.textContent = '';
        return;
    }

    const names = [...orderedNames];
    for (const kept of savedStates.keys()) {
        if (kept !== NO_VLT_TAG_VALUE && !names.includes(kept)) {
            names.push(kept);
        }
    }

    const nextNodes: HTMLElement[] = [];

    // 1) 「无清单」芯片置首常驻（含 0）
    const noTagState = savedStates.get(NO_VLT_TAG_VALUE) ?? 'none';
    nextNodes.push(
        reuseOrCreateChip(existingMap, NO_VLT_TAG_VALUE, noTagCount, () => {
            const chip = document.createElement('span');
            chip.className = 'missav-vlt-filter-chip no-vlt-tag';
            chip.textContent = `无清单 ${noTagCount}`;
            chip.dataset.value = NO_VLT_TAG_VALUE;
            chip.dataset.count = String(noTagCount);
            initFilterChip(chip, { includeClass: INCLUDE_CLASS, initialState: noTagState });
            return chip;
        })
    );

    // 2) 各清单标签芯片（抄取卡片上 `.jhs-missav-vlt-tag` 的来源色）
    for (const name of names) {
        const count = counts[name] ?? 0;
        const state = savedStates.get(name) ?? 'none';
        nextNodes.push(
            reuseOrCreateChip(existingMap, name, count, () => {
                const chip = document.createElement('span');
                chip.className = 'missav-vlt-filter-chip';
                chip.textContent = `${name} ${count}`;
                chip.dataset.value = name;
                chip.dataset.count = String(count);
                initFilterChip(chip, { includeClass: INCLUDE_CLASS, initialState: state });
                const match = Array.from(document.querySelectorAll<HTMLElement>('.jhs-missav-vlt-tag')).find(
                    (el) => (el.dataset.vltName || el.textContent || '').trim() === name
                );
                if (match) {
                    const bg = match.style.backgroundColor || getComputedStyle(match).backgroundColor;
                    const fg = match.style.color || getComputedStyle(match).color;
                    if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
                        applyChipTone(chip, bg, fg || '#fff');
                    }
                }
                return chip;
            })
        );
    }

    chips.replaceChildren(...nextNodes);
}