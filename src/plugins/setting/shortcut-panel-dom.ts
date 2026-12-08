/**
 * 设置弹层 · 快捷键管理页 DOM 同步。
 *
 * 只负责「读面板输入框 → 计算状态 → 更新视觉」，不绑定事件：
 * - 顶部摘要（总项数 / 已改 / 冲突组）；
 * - 每行状态（已修改圆点、清除可用性、恢复默认显隐、冲突点名）；
 * - 键位槽（键帽渲染、未设置、冲突描边）；
 * - 顶部冲突条（点击可跳转定位）；
 * - 范围筛选与总开关降权。
 *
 * 事件绑定见 `shortcut-recorder.ts`；纯计算见
 * `@platform/ui/shortcut-panel-state`。
 */

import { SHORTCUT_DEFINITIONS } from '@constants/shortcuts';
import type { ShortcutScope } from '@constants/shortcuts';

import {
    computeShortcutPanelState,
    formatShortcutConflicts,
    formatShortcutSummary,
    shortcutScopeMatchesFilter,
    type ShortcutConflictText,
    type ShortcutFilter
} from '@platform/ui/shortcut-panel-state';
import { getSwitchChecked } from '@plugins/setting/setting-control-io';

/** 当前筛选（打开弹层时回到「全部」）。 */
let activeFilter: ShortcutFilter = 'all';

/** 目录 id → 展示名（行内冲突点名用）。 */
const LABEL_BY_ID = new Map(
    SHORTCUT_DEFINITIONS.map((definition) => [definition.id, definition.label])
);

/**
 * 读取面板当前键位。
 *
 * 录制中的输入框 value 已被清空，此时用录制前的值参与状态计算，
 * 避免摘要/圆点在录制过程中闪烁；视觉由槽的 `is-recording` 接管。
 * @returns 动作 id → 规范化键位
 */
export function readPanelBindings(): Record<string, string> {
    const bindings: Record<string, string> = {};
    $('#shortcut-panel .shortcut-input').each(function (this: HTMLInputElement) {
        const id = this.dataset.shortcutId ?? '';
        if (!id) return;
        bindings[id] = this.dataset.shortcutRecording
            ? (this.dataset.shortcutPrev ?? '')
            : this.value;
    });
    return bindings;
}

/**
 * 渲染键位槽内的键帽（按 `+` 拆分）。
 * @param slot 键位槽
 * @param keys 规范化键位（空串表示未设置）
 */
function renderShortcutKeys(slot: Element, keys: string): void {
    const holder = slot.querySelector('[data-shortcut-keys]');
    if (!holder) return;
    holder.textContent = '';
    if (!keys) return;
    keys.split('+').forEach((part, index) => {
        if (index > 0) {
            const plus = document.createElement('span');
            plus.className = 'shortcut-plus';
            plus.setAttribute('aria-hidden', 'true');
            plus.textContent = '+';
            holder.appendChild(plus);
        }
        const kbd = document.createElement('kbd');
        kbd.textContent = part;
        holder.appendChild(kbd);
    });
}

/**
 * 重建顶部冲突条。
 * @param conflicts 冲突展示文本
 */
function renderConflictBar(conflicts: ShortcutConflictText[]): void {
    const bar = document.getElementById('shortcut-conflict-hint');
    if (!bar) return;
    bar.textContent = '';
    bar.hidden = conflicts.length === 0;
    if (conflicts.length === 0) return;
    const icon = document.createElement('span');
    icon.className = 'shortcut-conflict-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '!';
    bar.appendChild(icon);
    const label = document.createElement('span');
    label.className = 'shortcut-conflict-label';
    label.textContent = '键位冲突：';
    bar.appendChild(label);
    conflicts.forEach((conflict) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'shortcut-conflict-item';
        item.dataset.shortcutJump = conflict.ids[0] ?? '';
        item.textContent = conflict.text;
        bar.appendChild(item);
    });
}

/** 应用当前筛选：分组显隐 + 药丸选中态。 */
function applyShortcutFilter(): void {
    $('#shortcut-panel .shortcut-group').each(function (this: HTMLElement) {
        const scope = (this.dataset.shortcutScope ?? 'all') as ShortcutScope;
        this.hidden = !shortcutScopeMatchesFilter(scope, activeFilter);
    });
    $('#shortcut-panel [data-shortcut-filter]').each(function (this: HTMLElement) {
        const active = this.dataset.shortcutFilter === activeFilter;
        this.classList.toggle('is-active', active);
        this.setAttribute('aria-pressed', String(active));
    });
}

/**
 * 更新总开关降权态：关闭时整块列表半透明且阻断交互，保留可浏览性。
 *
 * 只处理录制输入框与容器级阻断（`inert`）；行内按钮的可用性由行状态循环
 * 决定（如「清除」在空值时禁用），这里盲目置 false 会把它覆盖掉。
 * @param enabled 开关是否开启
 */
function applyEnabledState(enabled: boolean): void {
    const body = document.querySelector<HTMLElement>('#shortcut-panel .shortcut-body');
    if (!body) return;
    body.classList.toggle('is-disabled', !enabled);
    body.inert = !enabled;
    body.querySelectorAll<HTMLInputElement>('input').forEach((input) => {
        input.disabled = !enabled;
    });
}

/**
 * 按面板当前值刷新全部状态与视觉。
 *
 * 调用时机：回填、录制结束、清除/恢复默认、开关变化、筛选点击。
 */
export function refreshShortcutPanelState(): void {
    const bindings = readPanelBindings();
    const state = computeShortcutPanelState(SHORTCUT_DEFINITIONS, bindings);
    const summary = document.getElementById('shortcut-status-summary');
    if (summary) summary.textContent = formatShortcutSummary(state);
    const resetAll = document.getElementById('shortcut-reset-all');
    if (resetAll instanceof HTMLButtonElement) resetAll.disabled = state.modified === 0;
    const autoFix = document.getElementById('shortcut-auto-fix');
    if (autoFix instanceof HTMLButtonElement) autoFix.disabled = state.conflicts.length === 0;

    $('#shortcut-panel [data-shortcut-row]').each(function (this: HTMLElement) {
        const id = this.dataset.shortcutRow ?? '';
        const row = state.rows[id];
        if (!row) return;
        this.classList.toggle('is-modified', !row.isDefault);
        const dot = this.querySelector<HTMLElement>('[data-shortcut-dot]');
        if (dot) dot.hidden = row.isDefault;
        const resetButton = this.querySelector<HTMLElement>('[data-shortcut-reset]');
        if (resetButton) resetButton.hidden = row.isDefault;
        const clearButton = this.querySelector<HTMLButtonElement>('[data-shortcut-clear]');
        if (clearButton) clearButton.disabled = row.isEmpty;
        const conflict = this.querySelector<HTMLElement>('[data-shortcut-conflict]');
        if (conflict) {
            const labels = row.conflictIds.map((other) => LABEL_BY_ID.get(other) ?? other);
            conflict.textContent = labels.length > 0 ? `与「${labels.join('」「')}」冲突` : '';
            conflict.hidden = labels.length === 0;
        }
        const slot = this.querySelector<HTMLElement>('.shortcut-slot');
        if (!slot) return;
        slot.classList.toggle('is-empty', row.isEmpty);
        slot.classList.toggle('is-conflict', row.conflictIds.length > 0);
        renderShortcutKeys(slot, row.keys);
    });

    renderConflictBar(formatShortcutConflicts(state, SHORTCUT_DEFINITIONS));
    applyShortcutFilter();
    const toggle = document.getElementById('shortcutEnabled');
    applyEnabledState(toggle ? getSwitchChecked('shortcutEnabled') : true);
}

/**
 * 切换范围筛选。
 * @param filter 目标筛选
 */
export function setShortcutFilter(filter: ShortcutFilter): void {
    activeFilter = filter;
    applyShortcutFilter();
}

/**
 * 定位到某个动作所在行（冲突条点击）：切回全部筛选、滚动并聚焦。
 * @param id 动作 id
 */
export function focusShortcutRow(id: string): void {
    setShortcutFilter('all');
    const row = document.querySelector<HTMLElement>(`[data-shortcut-row="${id}"]`);
    if (!row) return;
    row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    row.querySelector<HTMLInputElement>('.shortcut-input')?.focus({ preventScroll: true });
}

/**
 * 录制结束时切换槽的录制态。
 * @param input 录制输入框
 * @param recording 是否进入录制
 */
export function setSlotRecording(input: HTMLInputElement, recording: boolean): void {
    const slot = input.closest<HTMLElement>('.shortcut-slot');
    if (!slot) return;
    slot.classList.toggle('is-recording', recording);
}