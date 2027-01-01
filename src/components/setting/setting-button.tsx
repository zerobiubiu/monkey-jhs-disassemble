/**
 * SettingButton —— 面板操作按钮（原生 `<button>`）。
 *
 * 语义色通过 `.jhs-set-action--*` 修饰类由 `setting-plugin.css` 着色。
 * id 供 jQuery 事件绑定。
 */

import type { ReactNode } from 'react';

/** 按钮语义色。 */
type SettingButtonColor = 'primary' | 'success' | 'danger' | 'pink' | 'mint';

/** SettingButton 的属性。 */
export interface SettingButtonProps {
    /** 元素 id（jQuery 事件绑定依赖）。 */
    id: string;
    /** 语义色修饰符。 */
    color: SettingButtonColor;
    /** 按钮内容（文案/图标）。 */
    children: ReactNode;
}

/**
 * 渲染面板操作按钮。
 * @returns 原生 `<button>` JSX。
 */
export function SettingButton({ id, color, children }: SettingButtonProps) {
    return (
        <button
            type="button"
            id={id}
            className={`jhs-set-btn jhs-set-action jhs-set-action--${color}`}
        >
            {children}
        </button>
    );
}