/**
 * 设置控件读写适配层（Shoelace ↔ 原生控件）。
 *
 * 12 个设置面板混用 `<sl-switch>` / `<sl-input>` / `<sl-select>` / `<sl-textarea>`
 * 与原生 `<input type="checkbox">`（如预加载站点）。本模块提供唯一读写入口，
 * 保证：
 * - `<sl-select>` 的值强制为字符串（否则数字 `20` 匹配不到 `<sl-option value="20">`）；
 * - 开关同时兼容 `.checked` 属性与原生 `:checked` 状态；
 * - 所有控件统一监听 `sl-change` / `sl-input` / `change` / `input`。
 */

/** 统一监听的事件名（Shoelace 自定义事件 + 原生事件）。 */
export const CONTROL_EVENT_NAMES = ['sl-change', 'sl-input', 'change', 'input'] as const;

/** 具备字符串 `value` 属性的元素（Shoelace 表单控件与原生输入）。 */
interface ValueControl extends HTMLElement {
    value: string;
}

/** 具备布尔 `checked` 属性的元素（Shoelace switch 与原生 checkbox）。 */
interface CheckControl extends HTMLElement {
    checked: boolean;
}

/** 判断元素是否带字符串 value 属性。 */
function isValueControl(el: HTMLElement): el is ValueControl {
    return typeof (el as Partial<ValueControl>).value === 'string';
}

/** 判断元素是否带布尔 checked 属性。 */
function isCheckControl(el: HTMLElement): el is CheckControl {
    return typeof (el as Partial<CheckControl>).checked === 'boolean';
}

/** 按 id 取元素（不存在时返回 null）。 */
function query(id: string): HTMLElement | null {
    return document.getElementById(id);
}

/**
 * 写入表单控件的字符串值。
 * @param id 控件 id
 * @param value 任意值（内部 `String()`，防 `<sl-select>` 数字匹配失败）
 */
export function setControlValue(id: string, value: unknown): void {
    const el = query(id);
    if (!el) return;
    const text = String(value ?? '');
    (el as ValueControl).value = text;
    // `<sl-select>` 的 value setter 只记录值，不会同步 `<sl-option>.selected`；
    // 这里调用其公开方法把可视选中态与值对齐（缺失时静默跳过）。
    if (el.tagName === 'SL-SELECT') {
        const select = el as ValueControl & {
            setSelectedOptions?: (option: HTMLElement[]) => void;
        };
        const matched = [...el.querySelectorAll<HTMLElement>('sl-option')].filter(
            (option) => (option as ValueControl).value === text
        );
        select.setSelectedOptions?.(matched);
    }
}

/**
 * 读取表单控件的字符串值。
 * @param id 控件 id
 * @returns 控件值；元素缺失或无 value 属性时返回空串
 */
export function getControlValue(id: string): string {
    const el = query(id);
    return el && isValueControl(el) ? String(el.value ?? '') : '';
}

/**
 * 写入开关状态（`<sl-switch>` 与原生 checkbox 通用）。
 * @param id 控件 id
 * @param checked 是否选中
 */
export function setSwitchChecked(id: string, checked: boolean): void {
    const el = query(id);
    if (!el) return;
    if (el.tagName === 'SL-SWITCH' || 'checked' in el) {
        (el as HTMLElement & { checked: boolean }).checked = checked;
    }
}

/**
 * 读取开关状态（`<sl-switch>` 与原生 checkbox 通用）。
 * @param id 控件 id
 * @returns 是否选中；元素缺失或无 checked 属性时返回 false
 */
export function getSwitchChecked(id: string): boolean {
    const el = query(id);
    return el != null && isCheckControl(el) && el.checked === true;
}

