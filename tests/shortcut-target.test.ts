// @vitest-environment jsdom
/**
 * 快捷键让路目标判断测试（doc/86）。
 *
 * 关键回归：列表勾选控件是 `<input type="checkbox">`，鼠标点选后它就是
 * activeElement。若把 INPUT 一律视为文本输入，勾选后 Ctrl+A、双击 ESC
 * 等快捷键都会失效。这里锁住「只让路给文本型输入」的契约。
 */
import { describe, expect, it } from 'vitest';

import { isShortcutTypingTarget, isTextEntryTarget } from '@platform/ui/shortcut-keys';

/** 创建指定 type 的 input。 */
function inputOf(type: string): HTMLInputElement {
    const element = document.createElement('input');
    element.type = type;
    return element;
}

describe('isTextEntryTarget', () => {
    it('文本型 input 让路', () => {
        for (const type of ['text', 'search', 'email', 'password', 'number', 'date', 'range']) {
            expect(isTextEntryTarget(inputOf(type))).toBe(true);
        }
    });

    it('勾选/单选/按钮等非文本控件不让路', () => {
        for (const type of ['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'color']) {
            expect(isTextEntryTarget(inputOf(type))).toBe(false);
        }
    });

    it('textarea/select/contentEditable 让路，普通元素不让路', () => {
        expect(isTextEntryTarget(document.createElement('textarea'))).toBe(true);
        expect(isTextEntryTarget(document.createElement('select'))).toBe(true);
        const editable = document.createElement('div');
        editable.setAttribute('contenteditable', 'true');
        expect(isTextEntryTarget(editable)).toBe(true);
        expect(isTextEntryTarget(document.createElement('div'))).toBe(false);
        expect(isTextEntryTarget(null)).toBe(false);
    });
});

describe('isShortcutTypingTarget', () => {
    it('录制框内（含非文本控件）让路', () => {
        const wrapper = document.createElement('div');
        wrapper.setAttribute('data-shortcut-recording', '1');
        const checkbox = inputOf('checkbox');
        wrapper.appendChild(checkbox);
        expect(isShortcutTypingTarget(checkbox)).toBe(true);
    });

    it('未录制时勾选框不让路，文本输入让路', () => {
        expect(isShortcutTypingTarget(inputOf('checkbox'))).toBe(false);
        expect(isShortcutTypingTarget(inputOf('text'))).toBe(true);
    });
});