/**
 * 快捷键管理页状态计算（平台层纯函数，无 DOM、无 IO）。
 *
 * 供设置面板与录制交互共用：
 * - 汇总总项数、偏离默认项数、冲突组；
 * - 判断某范围在筛选中是否可见；
 * - 生成摘要与冲突文案（便于单元测试与 DOM 层直接渲染）。
 *
 * 键位表语义与分发器一致：缺少某 id → 使用目录默认键；空串 → 该动作被显式禁用。
 */

import type { ShortcutDefinition, ShortcutScope } from '@constants/shortcuts';
import { normalizeShortcutString } from '@platform/ui/shortcut-keys';

/** 管理页范围筛选。 */
export type ShortcutFilter = 'all' | 'global' | 'list' | 'detail';

/** 筛选到范围集合的映射（detail-batch 同时属于列表与详情语境）。 */
const FILTER_SCOPES: Record<ShortcutFilter, readonly ShortcutScope[]> = {
    all: ['all', 'list', 'detail-batch', 'detail'],
    global: ['all'],
    list: ['list', 'detail-batch'],
    detail: ['detail', 'detail-batch']
};

/** 单行动态状态。 */
export interface ShortcutRowState {
    /** 动作 id。 */
    id: string;
    /** 规范化后的当前键位（空串 = 未设置）。 */
    keys: string;
    /** 是否等于目录默认键。 */
    isDefault: boolean;
    /** 是否被显式禁用（空串）。 */
    isEmpty: boolean;
    /** 与该动作冲突的其他动作 id（无冲突为空数组）。 */
    conflictIds: string[];
}

/** 冲突组。 */
export interface ShortcutConflict {
    /** 冲突键位。 */
    keys: string;
    /** 使用该键位的动作 id（按目录顺序）。 */
    ids: string[];
}

/** 面板聚合状态。 */
export interface ShortcutPanelState {
    /** 动作总数。 */
    total: number;
    /** 偏离默认的动作数。 */
    modified: number;
    /** 冲突组。 */
    conflicts: ShortcutConflict[];
    /** 动作 id → 行状态。 */
    rows: Record<string, ShortcutRowState>;
}

/**
 * 计算面板状态。
 * @param definitions 动作目录
 * @param bindings 当前键位表（可来自输入框或设置）
 * @returns 汇总、冲突与逐行状态
 */
export function computeShortcutPanelState(
    definitions: readonly ShortcutDefinition[],
    bindings: Record<string, string>
): ShortcutPanelState {
    const rows: Record<string, ShortcutRowState> = {};
    const idsByKeys = new Map<string, string[]>();
    for (const definition of definitions) {
        const stored = bindings[definition.id];
        const keys = normalizeShortcutString(
            stored === undefined ? definition.defaultKeys : stored
        );
        const defaultKeys = normalizeShortcutString(definition.defaultKeys);
        rows[definition.id] = {
            id: definition.id,
            keys,
            isDefault: keys === defaultKeys,
            isEmpty: keys === '',
            conflictIds: []
        };
        if (!keys) continue;
        const ids = idsByKeys.get(keys) ?? [];
        ids.push(definition.id);
        idsByKeys.set(keys, ids);
    }
    const conflicts: ShortcutConflict[] = [];
    idsByKeys.forEach((ids, keys) => {
        if (ids.length < 2) return;
        conflicts.push({ keys, ids: [...ids] });
        for (const id of ids) {
            rows[id].conflictIds = ids.filter((other) => other !== id);
        }
    });
    return {
        total: definitions.length,
        modified: Object.values(rows).filter((row) => !row.isDefault).length,
        conflicts,
        rows
    };
}

/**
 * 某范围是否在当前筛选中可见。
 * @param scope 动作范围
 * @param filter 当前筛选
 */
export function shortcutScopeMatchesFilter(
    scope: ShortcutScope,
    filter: ShortcutFilter
): boolean {
    return FILTER_SCOPES[filter].includes(scope);
}

/**
 * 只收集偏离默认的键位（用于保存）。
 *
 * 与目录默认相同的项不写入绑定表，让**未来默认调整能自动跟随**；
 * 显式清空（空串）与非法值（归一为空串）仍会落库，保持「禁用」语义。
 * @param definitions 动作目录
 * @param values 动作 id → 输入框原始值
 * @returns 仅包含自定义项的键位表
 */
export function collectCustomBindings(
    definitions: readonly ShortcutDefinition[],
    values: Record<string, string>
): Record<string, string> {
    const bindings: Record<string, string> = {};
    for (const definition of definitions) {
        const defaultKeys = normalizeShortcutString(definition.defaultKeys);
        const keys = normalizeShortcutString(values[definition.id] ?? defaultKeys);
        if (keys !== defaultKeys) bindings[definition.id] = keys;
    }
    return bindings;
}

/**
 * 生成顶部状态摘要。
 * @param state 面板状态
 * @returns 如 `20 项 · 1 项已改 · 无冲突`
 */
export function formatShortcutSummary(state: ShortcutPanelState): string {
    const conflictText = state.conflicts.length > 0 ? `${state.conflicts.length} 组冲突` : '无冲突';
    return `${state.total} 项 · ${state.modified} 项已改 · ${conflictText}`;
}

/** 一条冲突的展示文本。 */
export interface ShortcutConflictText {
    /** 冲突键位。 */
    keys: string;
    /** 文本，如 `Alt+W → 「已看」与「收藏（想看）」`。 */
    text: string;
    /** 冲突动作 id（点击跳转用）。 */
    ids: string[];
}

/**
 * 生成冲突条目的展示文本（动作名取自目录）。
 * @param state 面板状态
 * @param definitions 动作目录
 * @returns 按冲突组顺序的文本列表
 */
export function formatShortcutConflicts(
    state: ShortcutPanelState,
    definitions: readonly ShortcutDefinition[]
): ShortcutConflictText[] {
    const labelById = new Map(definitions.map((definition) => [definition.id, definition.label]));
    return state.conflicts.map((conflict) => ({
        keys: conflict.keys,
        text: `${conflict.keys} → ${conflict.ids
            .map((id) => `「${labelById.get(id) ?? id}」`)
            .join('与')}`,
        ids: conflict.ids
    }));
}
/** 常见浏览器/系统保留组合键（仅用于推荐避让，不对用户逐项报警）。 */
export const BROWSER_RESERVED_KEYS: Record<string, true> = {
    Tab: true,
    'Ctrl+A': true,
    'Ctrl+W': true,
    'Ctrl+T': true,
    'Ctrl+N': true,
    'Ctrl+L': true,
    'Ctrl+R': true,
    'Ctrl+F': true,
    'Ctrl+P': true,
    'Ctrl+S': true,
    'Ctrl+D': true,
    'Ctrl+H': true,
    'Ctrl+J': true,
    'Ctrl+1': true,
    'Ctrl+2': true,
    'Ctrl+3': true,
    'Ctrl+4': true,
    'Ctrl+5': true,
    'Ctrl+6': true,
    'Ctrl+7': true,
    'Ctrl+8': true,
    'Ctrl+Shift+I': true,
    'Ctrl+Shift+J': true,
    'Ctrl+Shift+C': true,
    'Ctrl+Shift+M': true,
    'Ctrl+Shift+N': true,
    'Ctrl+Shift+T': true,
    'Ctrl+Shift+W': true,
    'Alt+Left': true,
    'Alt+Right': true,
    'Alt+Home': true,
    'Alt+F': true,
    'Alt+E': true,
    'Alt+D': true,
    'Alt+1': true,
    'Alt+2': true,
    'Alt+3': true,
    'Alt+4': true,
    'Alt+5': true,
    'Alt+6': true,
    'Alt+7': true,
    'Alt+8': true
};

/** 推荐键位前缀（优先 Alt+Shift，避开 Firefox Alt+数字与浏览器 Ctrl+数字）。 */
const RECOMMEND_PREFIXES = ['Alt+Shift', 'Ctrl+Shift', 'Alt+Ctrl'] as const;

/** 推荐主键字符。 */
const RECOMMEND_KEY_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/** 一条冲突修复建议。 */
export interface ShortcutFixSuggestion {
    /** 需要改键的动作 id。 */
    id: string;
    /** 推荐键位。 */
    keys: string;
    /** 原冲突键位。 */
    conflictKeys: string;
}

/**
 * 找一个未被占用且不在保留清单内的推荐键位。
 * @param used 已占用键位
 * @param reserved 浏览器保留键
 */
function nextAvailableKey(
    used: Set<string>,
    reserved: Record<string, true>
): string | null {
    for (const prefix of RECOMMEND_PREFIXES) {
        for (const key of RECOMMEND_KEY_CHARS) {
            const candidate = `${prefix}+${key}`;
            if (!used.has(candidate) && reserved[candidate] !== true) return candidate;
        }
    }
    return null;
}

/**
 * 生成冲突修复建议。
 *
 * 规则与运行时一致：同一键位的多个动作中，目录顺序第一个保留，其余改到
 * 推荐键；推荐键避开所有已用键与浏览器保留键，优先 `Alt+Shift+字母/数字`。
 * @param definitions 动作目录
 * @param bindings 当前键位表（未出现的 id 视为默认）
 * @param reserved 浏览器保留键
 * @returns 修复建议（只包含需要改的动作）
 */
export function suggestConflictFixes(
    definitions: readonly ShortcutDefinition[],
    bindings: Record<string, string>,
    reserved: Record<string, true> = BROWSER_RESERVED_KEYS
): ShortcutFixSuggestion[] {
    const state = computeShortcutPanelState(definitions, bindings);
    const used = new Set(
        Object.values(state.rows)
            .map((row) => row.keys)
            .filter((keys) => keys !== '')
    );
    const suggestions: ShortcutFixSuggestion[] = [];
    for (const conflict of state.conflicts) {
        for (const id of conflict.ids.slice(1)) {
            const keys = nextAvailableKey(used, reserved);
            if (!keys) break;
            used.add(keys);
            suggestions.push({ id, keys, conflictKeys: conflict.keys });
        }
    }
    return suggestions;
}
