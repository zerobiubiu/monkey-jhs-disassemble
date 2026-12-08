/**
 * SettingButton —— 面板操作按钮（Shoelace `<sl-button>`）。
 *
 * 语义色 → Shoelace 变体映射；pink/mint 保留 `.jhs-set-action--*` 修饰类，
 * 由设置样式补足副色。id 供 jQuery 事件绑定。
 */

import type { ReactNode } from 'react';

/** 按钮语义色。 */
type SettingButtonColor = 'primary' | 'success' | 'danger' | 'pink' | 'mint';

/** 语义色 → Shoelace 变体。 */
const VARIANT_MAP: Record<SettingButtonColor, 'primary' | 'success' | 'danger' | 'neutral'> = {
    primary: 'primary',
    success: 'success',
    danger: 'danger',
    pink: 'neutral',
    mint: 'neutral'
};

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
 * @returns `<sl-button>` JSX。
 */
export function SettingButton({ id, color, children }: SettingButtonProps) {
    return (
        <sl-button
            id={id}
            className={`jhs-set-action jhs-set-action--${color}`}
            variant={VARIANT_MAP[color]}
            size="small"
        >
            {children}
        </sl-button>
    );
}