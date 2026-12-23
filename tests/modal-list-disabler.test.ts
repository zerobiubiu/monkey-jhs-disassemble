// @vitest-environment jsdom
/** ModalListDisablerPlugin：复用 LIST_FULL_THRESHOLD(501) 并锚定尾部计数正则。 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LIST_FULL_THRESHOLD } from '@kernel/list-merge';

import { ModalListDisablerPlugin } from '@plugins/modal-list-disabler-plugin';

function mountModal(items: Array<{ label: string; checked?: boolean; disabled?: boolean }>): HTMLInputElement[] {
    document.body.innerHTML = `<div id="modal-save-list">
        <div class="modal-card fixed-height-600">
            <section><div><div>
                ${items
                    .map(
                        (item) =>
                            `<div><label><input type="checkbox"${item.checked ? ' checked' : ''}${item.disabled ? ' disabled' : ''}><span>${item.label}</span></label></div>`
                    )
                    .join('')}
            </div></div></section>
        </div>
    </div>`;
    return Array.from(document.querySelectorAll<HTMLInputElement>('#modal-save-list input'));
}

afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
});

describe('ModalListDisablerPlugin', () => {
    it('清单名含括号数字 (2024) 且尾部达到 501 时正确禁用未选中项，不误伤未满与已选中项', async () => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        const inputs = mountModal([
            { label: `收藏 (2024) (${LIST_FULL_THRESHOLD})` },
            { label: `收藏 (2024) (${LIST_FULL_THRESHOLD})`, checked: true },
            { label: `合集 (${LIST_FULL_THRESHOLD}) 未满 (${LIST_FULL_THRESHOLD - 1})` },
            { label: `超出 (${LIST_FULL_THRESHOLD + 1})` }
        ]);
        const plugin = new ModalListDisablerPlugin();
        await plugin.handle();
        plugin.destroy();

        expect(inputs[0].disabled).toBe(true);
        expect(inputs[1].disabled).toBe(false);
        expect(inputs[2].disabled).toBe(false);
        expect(inputs[3].disabled).toBe(true);
    });
});
