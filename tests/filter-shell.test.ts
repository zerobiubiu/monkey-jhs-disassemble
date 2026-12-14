/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    applyChipTone,
    bindFilterBarInteraction,
    getChipState,
    initFilterChip
} from '@platform/site/filter-chips';
import { attachFilterShell, detachFilterShell } from '@platform/site/filter-shell';
import { FILTER_SHELL_EXPANDED_KEY } from '@platform/site/filter-shell-state';
import { findListMountPoint } from '@platform/site/list-mount';
import { fixMissingMoreTranslation } from '@plugins/list-page/lp-dom';

import { createStorage } from './helpers/storage-stub';

function createBar(
    barClass: string,
    labelText: string,
    chipClass: string,
    items: Array<{ value: string; label: string; count: number }>
): HTMLDivElement {
    const bar = document.createElement('div');
    bar.className = barClass;

    const label = document.createElement('span');
    label.className = `${barClass}-label`;
    label.textContent = labelText;

    const chips = document.createElement('div');
    chips.className = `${barClass}-chips`;
    for (const item of items) {
        const chip = document.createElement('span');
        chip.className = chipClass;
        chip.dataset.value = item.value;
        chip.dataset.count = String(item.count);
        chip.textContent = `${item.label} ${item.count}`;
        initFilterChip(chip, { includeClass: 'active' });
        chips.appendChild(chip);
    }

    bar.append(label, chips);
    bindFilterBarInteraction(bar, {
        chipSelector: `.${chipClass}`,
        includeClass: 'active',
        onChange: () => {}
    });
    return bar;
}

describe('filter-shell（统一筛选壳层）', () => {
    const gmStore = new Map<string, unknown>();

    beforeEach(() => {
        document.body.replaceChildren();
        gmStore.clear();
        vi.stubGlobal('localStorage', createStorage());
        (globalThis as unknown as { GM_getValue?: unknown }).GM_getValue = (k: string, d: unknown) =>
            gmStore.has(k) ? gmStore.get(k) : d;
        (globalThis as unknown as { GM_setValue?: unknown }).GM_setValue = (k: string, v: unknown) => {
            gmStore.set(k, v);
        };
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('默认展开且不污染 stack.children，收起后点击维度胶囊弹出原 bar 并可 Escape 关闭', () => {
        const host = document.createElement('div');
        const stack = document.createElement('div');
        stack.className = 'jhs-filter-stack';
        const statusBar = createBar('status-tag-filter-bar', '状态:', 'status-tag-filter-chip', [
            { value: 'fav', label: '已收藏', count: 5 },
            { value: 'watched', label: '已观看', count: 3 }
        ]);
        const vltBar = createBar('jhs-vlt-filter-bar', '清单:', 'jhs-vlt-filter-chip', [
            { value: 'top', label: '年度十佳', count: 2 }
        ]);
        stack.append(statusBar, vltBar);
        host.appendChild(stack);
        document.body.appendChild(host);

        attachFilterShell(stack, {
            theme: 'javdb',
            persistExpanded: true,
            countItems: () => ({ visible: 8, total: 10 })
        });

        expect([...stack.children]).toEqual([statusBar, vltBar]);
        expect(stack.getAttribute('data-jhs-fs-expanded')).toBe('true');

        const toolbar = host.querySelector('.jhs-fs-toolbar') as HTMLElement;
        expect(toolbar).not.toBeNull();
        expect(toolbar.hidden).toBe(false);
        expect(toolbar.querySelector('.jhs-fs-meter')?.hasAttribute('hidden')).toBe(true);
        expect(toolbar.querySelector('.jhs-fs-expand-btn')?.getAttribute('aria-expanded')).toBe('true');

        // 切到收起态并验证维度胶囊、命中数与 Popover
        host.querySelector<HTMLButtonElement>('.jhs-fs-expand-btn')!.click();
        expect(stack.getAttribute('data-jhs-fs-expanded')).toBe('false');
        expect(toolbar.querySelector('.jhs-fs-meter')?.textContent).toBe('显示 8 / 10');
        expect(gmStore.get(FILTER_SHELL_EXPANDED_KEY)).toBe(false);

        const facetBtns = Array.from(toolbar.querySelectorAll<HTMLButtonElement>('.jhs-fs-facet-btn'));
        expect(facetBtns.map((b) => b.firstElementChild?.textContent)).toEqual(['状态', '清单']);

        facetBtns[0].click();
        expect(statusBar.getAttribute('data-jhs-fs-popover')).toBe('open');
        expect(statusBar.querySelector('.jhs-fs-pop-head')).not.toBeNull();

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(statusBar.hasAttribute('data-jhs-fs-popover')).toBe(false);
        expect(statusBar.querySelector('.jhs-fs-pop-head')).toBeNull();
    });

    it('右键排除与左键包含进入摘要条，支持单项移除与一键重置且不污染 textContent', async () => {
        const host = document.createElement('div');
        const stack = document.createElement('div');
        stack.className = 'jhs-filter-stack';
        const statusBar = createBar('status-tag-filter-bar', '状态:', 'status-tag-filter-chip', [
            { value: 'fav', label: '已收藏', count: 5 },
            { value: 'watched', label: '已观看', count: 3 }
        ]);
        stack.appendChild(statusBar);
        host.appendChild(stack);
        document.body.appendChild(host);

        attachFilterShell(stack, { theme: 'javdb', persistExpanded: false });

        const favChip = statusBar.querySelector<HTMLElement>('[data-value="fav"]')!;
        const watchedChip = statusBar.querySelector<HTMLElement>('[data-value="watched"]')!;
        expect(favChip.textContent).toBe('已收藏 5');

        favChip.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
        watchedChip.click();
        expect(getChipState(favChip, 'active')).toBe('exclude');
        expect(getChipState(watchedChip, 'active')).toBe('include');

        await Promise.resolve();

        // 已生效摘要条已移除；收起后可通过顶部重置按钮一键清空
        expect(host.querySelector('.jhs-fs-active-strip')).toBeNull();
        host.querySelector<HTMLButtonElement>('.jhs-fs-expand-btn')!.click();
        host.querySelector<HTMLButtonElement>('.jhs-fs-reset-btn')!.click();
        expect(getChipState(favChip, 'active')).toBe('none');
        expect(getChipState(watchedChip, 'active')).toBe('none');
    });

    it('卸载壳层清理全部附加节点与属性', () => {
        const host = document.createElement('div');
        const stack = document.createElement('div');
        stack.className = 'jhs-missav-filter-stack';
        const vltBar = createBar('missav-vlt-filter-bar', '清单:', 'missav-vlt-filter-chip', [
            { value: '4k', label: '4K 画质', count: 4 }
        ]);
        stack.appendChild(vltBar);
        host.appendChild(stack);
        document.body.appendChild(host);

        attachFilterShell(stack, { theme: 'missav', persistExpanded: true });
        expect(stack.getAttribute('data-jhs-fs-expanded')).toBe('true');

        detachFilterShell(stack);
        expect(host.querySelector('.jhs-fs-toolbar')).toBeNull();
        expect(host.querySelector('.jhs-fs-active-strip')).toBeNull();
        expect(stack.hasAttribute('data-jhs-fs-expanded')).toBe(false);
    });

    it('findListMountPoint 保证导演/片商/番号页筛选框位于 toolbar 下方且在影片列表上方', () => {
        document.body.innerHTML = `
            <section>
                <div class="container">
                    <div class="tabs is-boxed"></div>
                    <div class="toolbar"></div>
                    <div class="tags-bar"></div>
                    <div class="movie-list"></div>
                </div>
            </section>
        `;
        const mount = findListMountPoint('/makers/abc');
        expect(mount?.target).toBe(document.querySelector('.movie-list'));
        expect(mount?.position).toBe('beforebegin');

        // 若 tabsBoxed 本就在 toolbar 下方（如清单/搜索页），保持挂在 tabsBoxed 之后
        document.body.innerHTML = `
            <section>
                <div class="container">
                    <div class="toolbar"></div>
                    <div class="tabs is-boxed"></div>
                    <div class="movie-list"></div>
                </div>
            </section>
        `;
        const mountBelow = findListMountPoint('/lists/1');
        expect(mountBelow?.target).toBe(document.querySelector('.tabs.is-boxed'));
        expect(mountBelow?.position).toBe('afterend');
    });

    it('applyChipTone 忠实保留亮底黑字标签（黄底/青底）的原色，不再误取黑色', () => {
        const yellowChip = document.createElement('span');
        applyChipTone(yellowChip, '#ffc107', '#000000');
        expect(yellowChip.style.getPropertyValue('--jhs-chip-solid')).toBe('#ffc107');
        expect(yellowChip.style.getPropertyValue('--jhs-chip-solid-fg')).toBe('#000000');
        expect(yellowChip.style.getPropertyValue('--jhs-chip-border')).not.toBe('#000000');

        const cyanChip = document.createElement('span');
        applyChipTone(cyanChip, '#0dcaf0', '#000000');
        expect(cyanChip.style.getPropertyValue('--jhs-chip-solid')).toBe('#0dcaf0');
        expect(cyanChip.style.getPropertyValue('--jhs-chip-solid-fg')).toBe('#000000');
        expect(cyanChip.style.getPropertyValue('--jhs-chip-border')).toBe('#0dcaf0');
    });

    it('fixMissingMoreTranslation 修复站点原生缺失的 en.more 翻译并保留箭头', () => {
        const host = document.createElement('div');
        host.innerHTML = '<a class="tag">[missing "en.more" translation] <span>︾</span></a>';
        fixMissingMoreTranslation(host);
        expect(host.querySelector('a')?.textContent?.trim()).toBe('更多 ︾');
    });
});
