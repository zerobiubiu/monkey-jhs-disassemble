/**
 * 快捷键管理页状态计算测试（doc/86）。
 *
 * 覆盖：
 * - 汇总（总数/偏离默认数）；
 * - 冲突分组与逐行冲突指认（含默认键参与冲突）；
 * - 空串/非法值语义；
 * - 范围筛选映射（detail-batch 同时属于列表与详情）；
 * - 摘要与冲突文案。
 */
import { describe, expect, it } from 'vitest';

import { SHORTCUT_DEFINITIONS } from '@constants/shortcuts';
import {
    BROWSER_RESERVED_KEYS,
    collectCustomBindings,
    computeShortcutPanelState,
    formatShortcutConflicts,
    formatShortcutSummary,
    shortcutScopeMatchesFilter,
    suggestConflictFixes
} from '@platform/ui/shortcut-panel-state';

describe('computeShortcutPanelState', () => {
    it('未保存时全部使用默认键，无修改与冲突', () => {
        const state = computeShortcutPanelState(SHORTCUT_DEFINITIONS, {});
        expect(state.total).toBe(SHORTCUT_DEFINITIONS.length);
        expect(state.modified).toBe(0);
        expect(state.conflicts).toEqual([]);
        expect(state.rows['detail-fav'].keys).toBe('Alt+Q');
        expect(state.rows['rate-3'].keys).toBe('Alt+3');
    });

    it('偏离默认计入已改，并与默认键动作形成冲突', () => {
        const state = computeShortcutPanelState(SHORTCUT_DEFINITIONS, {
            'detail-fav': 'Alt+W'
        });
        expect(state.modified).toBe(1);
        expect(state.conflicts).toHaveLength(1);
        const conflict = state.conflicts[0];
        expect(conflict.keys).toBe('Alt+W');
        expect(new Set(conflict.ids)).toEqual(new Set(['detail-fav', 'detail-watched']));
        expect(state.rows['detail-fav'].conflictIds).toContain('detail-watched');
        expect(state.rows['detail-watched'].conflictIds).toContain('detail-fav');
    });

    it('空串表示显式禁用：计入已改、不参与冲突；非法值按空处理', () => {
        const state = computeShortcutPanelState(SHORTCUT_DEFINITIONS, {
            'detail-fav': '',
            'detail-watched': 'Foo+Bar'
        });
        expect(state.rows['detail-fav'].isEmpty).toBe(true);
        expect(state.rows['detail-fav'].isDefault).toBe(false);
        expect(state.rows['detail-watched'].isEmpty).toBe(true);
        expect(state.modified).toBe(2);
        expect(state.conflicts).toEqual([]);
    });
});

describe('shortcutScopeMatchesFilter', () => {
    it('全局只含 all', () => {
        expect(shortcutScopeMatchesFilter('all', 'global')).toBe(true);
        expect(shortcutScopeMatchesFilter('list', 'global')).toBe(false);
    });

    it('列表含 list 与 detail-batch，不含 detail', () => {
        expect(shortcutScopeMatchesFilter('list', 'list')).toBe(true);
        expect(shortcutScopeMatchesFilter('detail-batch', 'list')).toBe(true);
        expect(shortcutScopeMatchesFilter('detail', 'list')).toBe(false);
    });

    it('详情含 detail 与 detail-batch，不含 list', () => {
        expect(shortcutScopeMatchesFilter('detail', 'detail')).toBe(true);
        expect(shortcutScopeMatchesFilter('detail-batch', 'detail')).toBe(true);
        expect(shortcutScopeMatchesFilter('list', 'detail')).toBe(false);
    });

    it('全部包含所有范围', () => {
        for (const scope of ['all', 'list', 'detail', 'detail-batch'] as const) {
            expect(shortcutScopeMatchesFilter(scope, 'all')).toBe(true);
        }
    });
});

describe('摘要与冲突文案', () => {
    it('无冲突时摘要显示「无冲突」', () => {
        const state = computeShortcutPanelState(SHORTCUT_DEFINITIONS, {});
        expect(formatShortcutSummary(state)).toBe(
            `${SHORTCUT_DEFINITIONS.length} 项 · 0 项已改 · 无冲突`
        );
    });

    it('冲突文案点名两个动作', () => {
        const state = computeShortcutPanelState(SHORTCUT_DEFINITIONS, {
            'detail-fav': 'Alt+W'
        });
        const conflicts = formatShortcutConflicts(state, SHORTCUT_DEFINITIONS);
        expect(conflicts).toHaveLength(1);
        expect(conflicts[0].text).toContain('Alt+W');
        expect(conflicts[0].text).toContain('收藏（想看）');
        expect(conflicts[0].text).toContain('已看');
        expect(formatShortcutSummary(state)).toContain('1 组冲突');
    });
});
describe('collectCustomBindings', () => {
    it('全部为默认时不写入任何项', () => {
        const values = Object.fromEntries(
            SHORTCUT_DEFINITIONS.map((definition) => [definition.id, definition.defaultKeys])
        );
        expect(collectCustomBindings(SHORTCUT_DEFINITIONS, values)).toEqual({});
    });

    it('只写入偏离默认项与显式清空', () => {
        expect(
            collectCustomBindings(SHORTCUT_DEFINITIONS, {
                'detail-fav': 'Alt+W',
                'rate-1': ''
            })
        ).toEqual({ 'detail-fav': 'Alt+W', 'rate-1': '' });
    });

    it('与默认相同不写入，非法值归一为空串后落库', () => {
        expect(
            collectCustomBindings(SHORTCUT_DEFINITIONS, {
                'detail-fav': 'Alt+Q',
                'rate-2': 'Foo+Bar'
            })
        ).toEqual({ 'rate-2': '' });
    });
});

describe('suggestConflictFixes', () => {
    it('冲突组保留目录顺序第一个动作，其余分配推荐键', () => {
        const suggestions = suggestConflictFixes(SHORTCUT_DEFINITIONS, {
            'detail-fav': 'Alt+W'
        });
        expect(suggestions).toEqual([
            { id: 'detail-watched', keys: 'Alt+Shift+A', conflictKeys: 'Alt+W' }
        ]);
    });

    it('推荐键避开已占用键位', () => {
        const suggestions = suggestConflictFixes(SHORTCUT_DEFINITIONS, {
            'detail-fav': 'Alt+W',
            'page-top': 'Alt+Shift+A'
        });
        expect(suggestions[0].keys).toBe('Alt+Shift+B');
    });

    it('三个动作同键时修复后两个，且分配的键位互不相同', () => {
        const suggestions = suggestConflictFixes(SHORTCUT_DEFINITIONS, {
            'detail-fav': 'Alt+W',
            'detail-block': 'Alt+W'
        });
        expect(suggestions.map((item) => item.id)).toEqual([
            'detail-watched',
            'detail-block'
        ]);
        expect(new Set(suggestions.map((item) => item.keys)).size).toBe(2);
    });

    it('无冲突时返回空，推荐池避开浏览器保留键', () => {
        expect(suggestConflictFixes(SHORTCUT_DEFINITIONS, {})).toEqual([]);
        expect(BROWSER_RESERVED_KEYS['Alt+1']).toBe(true);
        const suggestions = suggestConflictFixes(SHORTCUT_DEFINITIONS, {
            'detail-fav': 'Alt+W'
        });
        expect(suggestions.every((item) => item.keys.startsWith('Alt+Shift+'))).toBe(true);
    });
});
