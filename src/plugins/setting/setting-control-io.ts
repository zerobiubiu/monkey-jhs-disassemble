/**
 * 设置控件读写适配层（原生 `<input>` / `<select>` / `<textarea>`）。
 *
 * 13 个设置面板全部使用原生表单控件，本模块提供唯一读写入口，保证：
 * - `<select>` 写入前统一 `String()`，避免数字 `20` 与字符串 `"20"` 不一致；
 * - 开关读写统一读取/设置 `.checked`；
 * - 控件缺失时安全返回空值/false，不抛异常。
 */

/** 统一监听的表单变更事件名。 */
export const CONTROL_EVENT_NAMES = ['change', 'input'] as const;

interface ValueControl extends HTMLElement {
    value: string;
}

interface CheckControl extends HTMLElement {
    checked: boolean;
}

function isValueControl(el: HTMLElement): el is ValueControl {
    return typeof (el as Partial<ValueControl>).value === 'string';
}

function isCheckControl(el: HTMLElement): el is CheckControl {
    return typeof (el as Partial<CheckControl>).checked === 'boolean';
}

function query(id: string): HTMLElement | null {
    return document.getElementById(id);
}

/** 写入表单控件的字符串值（内部 `String()`，兼容数字等入参）。 */
export function setControlValue(id: string, value: unknown): void {
    const el = query(id);
    if (!el) return;
    (el as ValueControl).value = String(value ?? '');
}

/** 读取表单控件的字符串值；缺失或无 value 属性时返回空串。 */
export function getControlValue(id: string): string {
    const el = query(id);
    return el && isValueControl(el) ? String(el.value ?? '') : '';
}

/** 写入开关/复选框状态。 */
export function setSwitchChecked(id: string, checked: boolean): void {
    const el = query(id);
    if (!el) return;
    if (el instanceof HTMLInputElement || 'checked' in el) {
        (el as HTMLElement & { checked: boolean }).checked = checked;
    }
}

/** 读取开关/复选框状态；缺失或非复选框时返回 false。 */
export function getSwitchChecked(id: string): boolean {
    const el = query(id);
    return el != null && isCheckControl(el) && el.checked === true;
}
