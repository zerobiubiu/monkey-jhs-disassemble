/**
 * SettingToggle —— 开关设置行（Shoelace `<sl-switch>`）。
 *
 * 标签与开关的联动由 `setting-shell.ts` 的点击委托负责（自定义元素内部的
 * 表单控件位于 shadow DOM，原生 `label[for]` 不跨影子边界生效）。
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
 * @returns SettingRow 包裹的 `<sl-switch>` JSX。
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
            <sl-switch id={id} className="jhs-set-switch" size="small" aria-label={label} />
        </SettingRow>
    );
}