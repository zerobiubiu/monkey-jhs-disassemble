/**
 * SettingToggle —— 开关设置行（原生 `<input type="checkbox" role="switch">` + 纯 CSS 滑动条）。
 *
 * 原生 `htmlFor` 直接联动标签，无需跨 Shadow DOM 事件委托。
 */

import { SettingRow } from '@components/setting/setting-row';

/** SettingToggle 的属性。 */
export interface SettingToggleProps {
    /** 元素 id（jQuery 事件/取值绑定依赖）。 */
    id: string;
    /** 标签文案。 */
    label: string;
    /** 行内副说明。 */
    description?: string;
    /** 悬停提示文案（渲染为 data-tip 问号图标）。 */
    tooltip?: string;
    /** 附加在 .setting-item 上的类（如 do-hide）。 */
    className?: string;
}

/**
 * 渲染开关设置行。
 * @returns SettingRow 包裹的原生开关 JSX。
 */
export function SettingToggle({ id, label, description, tooltip, className }: SettingToggleProps) {
    return (
        <SettingRow
            label={label}
            description={description}
            tooltip={tooltip}
            className={className}
            controlId={id}
        >
            <input
                id={id}
                type="checkbox"
                role="switch"
                className="jhs-set-switch"
                aria-label={label}
            />
        </SettingRow>
    );
}