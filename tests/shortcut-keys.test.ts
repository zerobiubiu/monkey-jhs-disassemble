/**
 * 快捷键键位解析/匹配单元测试（doc/86）。
 *
 * 守住三条容易被改坏的契约：
 * 1. 所有入口共用同一份规范化文本，`ctrl+f` 与 `Control+F` 不能变成两个绑定；
 * 2. 修饰键按完全相等匹配，`Alt+F` 不得被 `Ctrl+Alt+F` 触发；
 * 3. 配置里的非法值不会让分发器误触发（未知片段/只有修饰键一律丢弃）。
 */
import { describe, expect, it } from 'vitest';

import {
    formatShortcutFromEvent,
    normalizeShortcutString,
    sanitizeShortcutBindings,
    shortcutMatchesEvent
} from '@platform/ui/shortcut-keys';

/** 构造匹配用的键盘事件字段。 */
function chordEvent(
    key: string,
    modifiers: { ctrl?: boolean; alt?: boolean; shift?: boolean; meta?: boolean } = {},
    code?: string
) {
    return {
        key,
        code,
        ctrlKey: modifiers.ctrl ?? false,
        altKey: modifiers.alt ?? false,
        shiftKey: modifiers.shift ?? false,
        metaKey: modifiers.meta ?? false
    };
}

describe('normalizeShortcutString', () => {
    it('统一修饰键大小写与固定顺序', () => {
        expect(normalizeShortcutString('shift+ctrl+f')).toBe('Ctrl+Shift+F');
        expect(normalizeShortcutString('Control+F')).toBe('Ctrl+F');
        expect(normalizeShortcutString('option+f')).toBe('Alt+F');
    });

    it('单字母统一大写，保留方向键等命名键', () => {
        expect(normalizeShortcutString('alt+f')).toBe('Alt+F');
        expect(normalizeShortcutString('ArrowLeft')).toBe('ArrowLeft');
        expect(normalizeShortcutString('alt+ArrowUp')).toBe('Alt+ArrowUp');
    });

    it('非法输入返回空串：只有修饰键、未知片段、空值', () => {
        expect(normalizeShortcutString('Alt')).toBe('');
        expect(normalizeShortcutString('Ctrl+Alt')).toBe('');
        expect(normalizeShortcutString('Foo+F')).toBe('');
        expect(normalizeShortcutString('')).toBe('');
        expect(normalizeShortcutString(null)).toBe('');
    });
});

describe('formatShortcutFromEvent', () => {
    it('按 Ctrl/Alt/Shift/Meta 顺序拼接并规范化键名', () => {
        expect(
            formatShortcutFromEvent(
                chordEvent('f', { ctrl: true, alt: true, shift: true, meta: true })
            )
        ).toBe('Ctrl+Alt+Shift+Meta+F');
        expect(formatShortcutFromEvent(chordEvent(' '))).toBe('Space');
    });

    it('只按修饰键时返回空串（录制中间态）', () => {
        expect(formatShortcutFromEvent(chordEvent('Control', { ctrl: true }))).toBe('');
        expect(formatShortcutFromEvent(chordEvent('Shift', { shift: true }))).toBe('');
    });

    it('macOS Option 产生符号时用 code 还原字母/数字', () => {
        expect(formatShortcutFromEvent(chordEvent('¬', { alt: true }, 'KeyL'))).toBe('Alt+L');
        expect(formatShortcutFromEvent(chordEvent('¡', { alt: true }, 'Digit1'))).toBe('Alt+1');
    });
});

describe('shortcutMatchesEvent', () => {
    it('修饰键完全相等才命中', () => {
        expect(shortcutMatchesEvent('Alt+F', chordEvent('f', { alt: true }))).toBe(true);
        expect(shortcutMatchesEvent('Alt+F', chordEvent('f', { alt: true, ctrl: true }))).toBe(
            false
        );
        expect(shortcutMatchesEvent('Alt+F', chordEvent('F'))).toBe(false);
        expect(shortcutMatchesEvent('ArrowRight', chordEvent('ArrowRight'))).toBe(true);
        expect(shortcutMatchesEvent('ArrowRight', chordEvent('ArrowRight', { shift: true }))).toBe(
            false
        );
    });

    it('非法键位永不命中', () => {
        expect(shortcutMatchesEvent('', chordEvent('f'))).toBe(false);
        expect(shortcutMatchesEvent('Alt', chordEvent('Alt', { alt: true }))).toBe(false);
    });

    it('macOS Option 符号键位仍按字母匹配', () => {
        expect(shortcutMatchesEvent('Alt+L', chordEvent('¬', { alt: true }, 'KeyL'))).toBe(true);
    });
});

describe('sanitizeShortcutBindings', () => {
    it('只保留字符串值，并规范化键位', () => {
        expect(
            sanitizeShortcutBindings({
                'detail-fav': 'alt+f',
                'page-next': 'ArrowRight',
                'detail-block': '',
                'bad-value': 42
            })
        ).toEqual({
            'detail-fav': 'Alt+F',
            'page-next': 'ArrowRight',
            'detail-block': ''
        });
    });

    it('非对象输入返回空表', () => {
        expect(sanitizeShortcutBindings(null)).toEqual({});
        expect(sanitizeShortcutBindings([])).toEqual({});
        expect(sanitizeShortcutBindings('Alt+F')).toEqual({});
    });
});