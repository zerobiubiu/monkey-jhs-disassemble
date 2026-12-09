/**
 * 筛选壳层状态与纯查询辅助 —— 持久化展开偏好与维度快照提取。
 *
 * 属于平台层，严禁依赖 `@plugins/*` 或 `@components/*`。
 */
import {
    getChipState,
    getFilterBarMeta,
    type ChipFilterState
} from '@platform/site/filter-chips';

/** 主列表筛选壳层展开/收起偏好持久化键（默认展开）。 */
export const FILTER_SHELL_EXPANDED_KEY = 'jhs_filter_shell_expanded_v1';

/** 单个筛选维度的实时快照。 */
export interface FilterDimensionSnapshot {
    bar: HTMLElement;
    label: string;
    chipCount: number;
    includedCount: number;
    excludedCount: number;
    activeChips: ActiveFilterItem[];
}

/** 单条已生效的筛选条件（供已选摘要条渲染）。 */
export interface ActiveFilterItem {
    bar: HTMLElement;
    chip: HTMLElement;
    dimLabel: string;
    chipLabel: string;
    state: Exclude<ChipFilterState, 'none'>;
}

/** 命中计数结果。 */
export interface FilterItemCount {
    visible: number;
    total: number;
}

/** 读取持久化的展开/收起偏好（默认 `true` = 展开状态）。 */
export function loadFilterShellExpanded(): boolean {
    try {
        if (typeof GM_getValue === 'function') {
            const raw = GM_getValue<unknown>(FILTER_SHELL_EXPANDED_KEY, null);
            if (typeof raw === 'boolean') return raw;
        }
    } catch {
        // 忽略 GM 读取异常，回退 localStorage
    }
    try {
        const stored = localStorage.getItem(FILTER_SHELL_EXPANDED_KEY);
        if (stored === '0') return false;
        if (stored === '1') return true;
        return true;
    } catch {
        return true;
    }
}

/** 写入展开/收起偏好（GM + localStorage 双通道）。 */
export function saveFilterShellExpanded(expanded: boolean): void {
    try {
        if (typeof GM_setValue === 'function') {
            GM_setValue(FILTER_SHELL_EXPANDED_KEY, expanded);
        }
    } catch {
        // 忽略 GM 写入异常
    }
    try {
        localStorage.setItem(FILTER_SHELL_EXPANDED_KEY, expanded ? '1' : '0');
    } catch {
        // 忽略无痕/禁用存储异常
    }
}

/** 提取筛选栏前缀标签纯文本（去掉末尾冒号与空白）。 */
export function readBarLabel(bar: HTMLElement): string {
    const labelEl = bar.firstElementChild;
    const raw = (labelEl?.textContent ?? '').trim();
    return raw.replace(/[:：]\s*$/, '') || '筛选';
}

/** 提取芯片不含计数的主标签文案（供摘要条清晰展示）。 */
export function readChipDisplayLabel(chip: HTMLElement): string {
    const labelEl = chip.querySelector('.jhs-chip-label');
    if (labelEl) return (labelEl.textContent ?? '').trim();
    const raw = (chip.textContent ?? '').trim();
    const count = chip.dataset.count;
    if (count !== undefined && raw.endsWith(` ${count}`)) {
        return raw.slice(0, raw.length - count.length - 1).trim();
    }
    return raw;
}

/** 扫描栈内所有已注册交互的筛选栏，产出按 DOM 顺序排列的维度快照。 */
export function collectDimensionSnapshots(stack: HTMLElement): FilterDimensionSnapshot[] {
    const snapshots: FilterDimensionSnapshot[] = [];
    for (const child of Array.from(stack.children)) {
        if (!(child instanceof HTMLElement)) continue;
        const meta = getFilterBarMeta(child);
        if (!meta) continue;

        const chips = Array.from(child.querySelectorAll<HTMLElement>(meta.chipSelector));
        if (chips.length === 0) continue;

        const dimLabel = readBarLabel(child);
        let includedCount = 0;
        let excludedCount = 0;
        const activeChips: ActiveFilterItem[] = [];

        for (const chip of chips) {
            const state = getChipState(chip, meta.includeClass);
            if (state === 'include') {
                includedCount++;
                activeChips.push({
                    bar: child,
                    chip,
                    dimLabel,
                    chipLabel: readChipDisplayLabel(chip),
                    state: 'include'
                });
            } else if (state === 'exclude') {
                excludedCount++;
                activeChips.push({
                    bar: child,
                    chip,
                    dimLabel,
                    chipLabel: readChipDisplayLabel(chip),
                    state: 'exclude'
                });
            }
        }

        snapshots.push({
            bar: child,
            label: dimLabel,
            chipCount: chips.length,
            includedCount,
            excludedCount,
            activeChips
        });
    }
    return snapshots;
}
