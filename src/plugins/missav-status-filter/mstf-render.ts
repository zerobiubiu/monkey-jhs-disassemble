/**
 * MissAV 多栏筛选芯片渲染 —— 从 `missav-status-filter-plugin.ts` 拆出的纯 DOM 构建函数。
 *
 * 只负责「按当前页面数据重建某一栏芯片并保活已包含/已排除状态」，
 * 不绑定交互、不应用筛选：交互由 `@platform/site/filter-chips` 的统一委托接管，
 * 显隐由 `mstf-apply.ts` 应用。拆分依据：AGENTS.md §10.1（单文件行数上限）与
 * §10.2（渲染与事件绑定/状态管理分离）。
 */
import { collectChipStates, initFilterChip } from '@platform/site/filter-chips';

import {
    MISSAV_SAVED_VALUE,
    MISSAV_UNSAVED_VALUE,
    NO_TAG_VALUE,
    NO_VLT_TAG_VALUE,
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

/** 渲染「状态:」栏芯片（状态标签 + 已观看星级）。 */
export function renderStatusChips(chips: HTMLDivElement): void {
    const savedStates = collectChipStates(chips, STATUS_CHIP_SEL, INCLUDE_CLASS);
    chips.textContent = '';
    const counts = collectStatusCounts();

    const ordered = [
        ...STATUS_ORDER,
        ...(counts[NO_TAG_VALUE] || savedStates.has(NO_TAG_VALUE) ? [NO_TAG_VALUE] : [])
    ];
    for (const status of ordered) {
        const label = statusToLabel(status);
        const count = counts[label] ?? 0;
        const state = savedStates.get(status) ?? 'none';
        if (count === 0 && state === 'none') continue;

        const chip = document.createElement('span');
        chip.className = 'missav-status-filter-chip';
        if (status === NO_TAG_VALUE) chip.classList.add('no-status');
        chip.textContent = status === NO_TAG_VALUE ? `无状态标签 ${count}` : `${label} ${count}`;
        chip.dataset.value = status;
        chip.dataset.count = String(count);
        initFilterChip(chip, { includeClass: INCLUDE_CLASS, initialState: state });
        chips.appendChild(chip);
    }

    // 已观看星级芯片（口径同 JavDB 状态栏：score:0–score:5，零计数选中保活）
    const { counts: scoreCounts, watched } = collectScoreCounts();
    const scoreValues = visibleScoreChips(scoreCounts, new Set(savedStates.keys()), watched);
    for (const score of scoreValues) {
        const value = `${SCORE_VALUE_PREFIX}${score}`;
        const count = scoreCounts[score] ?? 0;
        const chip = document.createElement('span');
        chip.className = 'missav-status-filter-chip score-chip';
        chip.textContent = `${formatScoreLabel(score)} ${count}`;
        chip.dataset.value = value;
        chip.dataset.count = String(count);
        initFilterChip(chip, {
            includeClass: INCLUDE_CLASS,
            initialState: savedStates.get(value) ?? 'none'
        });
        chips.appendChild(chip);
    }
}

/**
 * 渲染「MissAV:」原生收藏筛选栏芯片。
 *
 * 收藏同步入口只在油猴脚本菜单（`❤️ 同步 MissAV 自身收藏`），筛选栏保持纯芯片。
 */
export function renderSavedChips(chips: HTMLDivElement): void {
    const savedStates = collectChipStates(chips, SAVED_CHIP_SEL, INCLUDE_CLASS);
    const { saved, unsaved } = collectMissavSavedCounts();
    const hasCardMeta = document.querySelector('.jhs-missav-card-meta') !== null;

    chips.textContent = '';

    // 尚未渲染任何卡片底部元数据时（如纯状态测试页），保持为空由 CSS 自动折叠不干扰原界面
    if (!hasCardMeta && saved === 0 && savedStates.size === 0) {
        return;
    }

    const hasSavedAny = saved > 0 || savedStates.size > 0;
    if (!hasSavedAny) return;

    const entries: Array<{ value: string; label: string; count: number; isSaved: boolean }> = [
        { value: MISSAV_SAVED_VALUE, label: `♥ 已收藏 ${saved}`, count: saved, isSaved: true },
        { value: MISSAV_UNSAVED_VALUE, label: `未收藏 ${unsaved}`, count: unsaved, isSaved: false }
    ];
    for (const entry of entries) {
        const state = savedStates.get(entry.value) ?? 'none';
        if (entry.count === 0 && state === 'none') continue;
        const chip = document.createElement('span');
        chip.className = `missav-saved-filter-chip ${entry.isSaved ? 'is-saved' : 'is-unsaved'}`;
        chip.textContent = entry.label;
        chip.dataset.value = entry.value;
        chip.dataset.count = String(entry.count);
        initFilterChip(chip, { includeClass: INCLUDE_CLASS, initialState: state });
        chips.appendChild(chip);
    }
}

/** 渲染「清单:」JavDB 归属清单筛选栏芯片。 */
export function renderVltChips(chips: HTMLDivElement): void {
    const savedStates = collectChipStates(chips, VLT_CHIP_SEL, INCLUDE_CLASS);
    const { counts, orderedNames, noTagCount } = collectVltTagCounts();

    chips.textContent = '';

    // 页面无任何归属清单标签且无活跃选中/排除项时折叠整行
    if (orderedNames.length === 0 && savedStates.size === 0) {
        return;
    }

    const names = [...orderedNames];
    for (const kept of savedStates.keys()) {
        if (kept !== NO_VLT_TAG_VALUE && !names.includes(kept)) {
            names.push(kept);
        }
    }

    for (const name of names) {
        const count = counts[name] ?? 0;
        const state = savedStates.get(name) ?? 'none';
        if (count === 0 && state === 'none') continue;
        const chip = document.createElement('span');
        chip.className = 'missav-vlt-filter-chip';
        chip.textContent = `${name} ${count}`;
        chip.dataset.value = name;
        chip.dataset.count = String(count);
        initFilterChip(chip, { includeClass: INCLUDE_CLASS, initialState: state });
        chips.appendChild(chip);
    }

    const noTagState = savedStates.get(NO_VLT_TAG_VALUE) ?? 'none';
    if (noTagCount > 0 || noTagState !== 'none') {
        const chip = document.createElement('span');
        chip.className = 'missav-vlt-filter-chip no-vlt-tag';
        chip.textContent = `无清单 ${noTagCount}`;
        chip.dataset.value = NO_VLT_TAG_VALUE;
        chip.dataset.count = String(noTagCount);
        initFilterChip(chip, { includeClass: INCLUDE_CLASS, initialState: noTagState });
        chips.appendChild(chip);
    }
}