/**
 * 设置弹层 · 快捷键管理页交互。
 *
 * 职责：
 * - 打开弹层时把保存的键位回填到输入框；
 * - 点击键位槽进入录制，按键规范化后写回，Esc 取消、Backspace/Delete 清空；
 * - 绑定范围筛选、总开关降权、冲突条跳转、清除/恢复默认；
 * - 保存时按目录汇总键位。
 *
 * 视觉与状态刷新统一委托 `shortcut-panel-dom.ts`：录制、清除、恢复默认、
 * 开关变化、筛选点击都只改数据，再由它重算摘要/圆点/键帽/冲突条。
 *
 * 录制期间输入框带 `data-shortcut-recording`，全局分发器与 ESC 门闩据此让路，
 * 避免「录制 Alt+S 的同时把设置弹窗再打开一次」或「Esc 关掉整个弹层」。
 */

import { SHORTCUT_DEFINITIONS } from '@constants/shortcuts';

import { formatShortcutFromEvent } from '@platform/ui/shortcut-keys';
import {
    collectCustomBindings,
    suggestConflictFixes,
    type ShortcutFilter
} from '@platform/ui/shortcut-panel-state';

import {
    focusShortcutRow,
    readPanelBindings,
    refreshShortcutPanelState,
    setSlotRecording,
    setShortcutFilter
} from '@plugins/setting/shortcut-panel-dom';
import { markSettingsDirty } from '@components/setting/setting-shell';

/** 结束录制并写回最终值。 */
function endShortcutRecording(input: HTMLInputElement, value: string): void {
    const previous = input.dataset.shortcutPrev ?? input.value;
    delete input.dataset.shortcutRecording;
    input.classList.remove('is-recording');
    setSlotRecording(input, false);
    input.value = value;
    input.placeholder = '未设置（不响应）';
    if (value !== previous) markSettingsDirty();
    refreshShortcutPanelState();
}

/**
 * 把保存的键位回填到管理页，并刷新全部状态。
 *
 * 未保存过（bindings 中缺少该 id）时显示默认键位；显式空串表示用户禁用。
 * @param bindings 规范化后的键位表
 */
export function fillShortcutInputs(bindings: Record<string, string>): void {
    $('#shortcut-panel .shortcut-input').each(function (this: HTMLInputElement) {
        const id = String($(this).data('shortcut-id') ?? '');
        const definition = SHORTCUT_DEFINITIONS.find((item) => item.id === id);
        if (!definition) return;
        const stored = bindings[id];
        this.value = stored === undefined ? definition.defaultKeys : stored;
    });
    refreshShortcutPanelState();
}

/**
 * 汇总管理页当前键位，用于保存。
 * @returns 动作 id → 规范化键位（空串表示禁用）
 */
export function readShortcutInputs(): Record<string, string> {
    const values: Record<string, string> = {};
    $('#shortcut-panel .shortcut-input').each(function (this: HTMLInputElement) {
        const id = String($(this).data('shortcut-id') ?? '');
        if (!id) return;
        values[id] = this.value;
    });
    // 与默认相同的项不落库，未来默认调整可自动跟随
    return collectCustomBindings(SHORTCUT_DEFINITIONS, values);
}

/**
 * 绑定管理页的录制与面板操作事件。
 *
 * 作用域限定在 `#shortcut-panel` 内：每次打开设置弹层都是新 DOM，
 * 不会累积监听器。
 */
export function bindShortcutRecorder(): void {
    const $panel = $('#shortcut-panel');
    if (!$panel.length) return;
    $panel.off('.shortcut-recorder');

    // 点击键位槽进入录制；再次点击已录制则取消
    $panel.on('click.shortcut-recorder', '.shortcut-input', function (this: HTMLInputElement) {
        if (this.dataset.shortcutRecording) {
            endShortcutRecording(this, this.dataset.shortcutPrev ?? '');
            return;
        }
        this.dataset.shortcutPrev = this.value;
        this.dataset.shortcutRecording = '1';
        this.classList.add('is-recording');
        setSlotRecording(this, true);
        this.value = '';
        this.focus();
    });

    // 录制态按键：Esc 取消、Backspace/Delete 清空、其余规范化为键位
    $panel.on(
        'keydown.shortcut-recorder',
        '.shortcut-input',
        function (this: HTMLInputElement, event: KeyboardEvent) {
            if (!this.dataset.shortcutRecording) return;
            event.preventDefault();
            event.stopPropagation();
            if (event.isComposing) return;
            if (event.key === 'Escape') {
                endShortcutRecording(this, this.dataset.shortcutPrev ?? '');
                return;
            }
            if (event.key === 'Backspace' || event.key === 'Delete') {
                endShortcutRecording(this, '');
                return;
            }
            const keys = formatShortcutFromEvent(event);
            if (!keys) return;
            endShortcutRecording(this, keys);
        }
    );

    // 焦点离开（点保存/筛选/开关等）时取消录制并恢复原值
    $panel.on('focusout.shortcut-recorder', '.shortcut-input', function (this: HTMLInputElement) {
        if (!this.dataset.shortcutRecording) return;
        endShortcutRecording(this, this.dataset.shortcutPrev ?? '');
    });

    // 清除：写空串（该动作不响应）
    $panel.on('click.shortcut-recorder', '[data-shortcut-clear]', function (this: HTMLElement) {
        const id = String($(this).data('shortcut-clear') ?? '');
        const input = document.getElementById(`shortcut-${id}`) as HTMLInputElement | null;
        if (!input) return;
        const changed = input.value !== '';
        delete input.dataset.shortcutRecording;
        input.classList.remove('is-recording');
        setSlotRecording(input, false);
        input.value = '';
        if (changed) markSettingsDirty();
        refreshShortcutPanelState();
    });

    // 恢复单项默认
    $panel.on('click.shortcut-recorder', '[data-shortcut-reset]', function (this: HTMLElement) {
        const id = String($(this).data('shortcut-reset') ?? '');
        const definition = SHORTCUT_DEFINITIONS.find((item) => item.id === id);
        const input = document.getElementById(`shortcut-${id}`) as HTMLInputElement | null;
        if (!definition || !input) return;
        const changed = input.value !== definition.defaultKeys;
        delete input.dataset.shortcutRecording;
        input.classList.remove('is-recording');
        setSlotRecording(input, false);
        input.value = definition.defaultKeys;
        if (changed) markSettingsDirty();
        refreshShortcutPanelState();
    });

    // 全部恢复默认
    $panel.on('click.shortcut-recorder', '#shortcut-reset-all', () => {
        let changed = false;
        $('#shortcut-panel .shortcut-input').each(function (this: HTMLInputElement) {
            const id = String($(this).data('shortcut-id') ?? '');
            const definition = SHORTCUT_DEFINITIONS.find((item) => item.id === id);
            if (!definition) return;
            if (this.value !== definition.defaultKeys) changed = true;
            delete this.dataset.shortcutRecording;
            this.classList.remove('is-recording');
            setSlotRecording(this, false);
            this.value = definition.defaultKeys;
        });
        if (changed) markSettingsDirty();
        refreshShortcutPanelState();
    });

    // 自动修复冲突：每组保留目录顺序第一个动作，其余分配未占用推荐键
    $panel.on('click.shortcut-recorder', '#shortcut-auto-fix', () => {
        const suggestions = suggestConflictFixes(SHORTCUT_DEFINITIONS, readPanelBindings());
        let changed = false;
        for (const suggestion of suggestions) {
            const input = document.getElementById(
                `shortcut-${suggestion.id}`
            ) as HTMLInputElement | null;
            if (!input) continue;
            if (input.value !== suggestion.keys) changed = true;
            input.value = suggestion.keys;
        }
        if (changed) markSettingsDirty();
        refreshShortcutPanelState();
    });

    // 总开关：关闭时列表降权（保留可浏览性）；兼容 sl-switch 与原生 change
    $panel.on('change.shortcut-recorder sl-change.shortcut-recorder', '#shortcutEnabled', () => {
        refreshShortcutPanelState();
    });

    // 兼容旧 checkbox 的 `el.click()` 语义：真实点击落在 sl-switch 影子内部的
    // input 上（composedPath 首项不是宿主），由组件自身处理；只有直接点在宿主
    // 上的程序化点击才在这里补一次切换。
    $panel.on(
        'click.shortcut-recorder',
        '#shortcutEnabled',
        function (this: HTMLElement, event: Event) {
            const first = event.composedPath?.()[0];
            if (first !== this) return;
            const control = this as HTMLElement & { checked: boolean };
            control.checked = !control.checked;
            markSettingsDirty();
            refreshShortcutPanelState();
        }
    );

    // 范围筛选
    $panel.on(
        'click.shortcut-recorder',
        '[data-shortcut-filter]',
        function (this: HTMLElement) {
            const filter = String($(this).data('shortcut-filter') ?? 'all') as ShortcutFilter;
            setShortcutFilter(filter);
        }
    );

    // 冲突条：点击条目切回全部并定位到冲突行
    $panel.on(
        'click.shortcut-recorder',
        '[data-shortcut-jump]',
        function (this: HTMLElement) {
            const id = String($(this).data('shortcut-jump') ?? '');
            if (id) focusShortcutRow(id);
        }
    );
}