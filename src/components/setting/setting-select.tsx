/**
 * SettingSelect —— 设置项下拉框（原生 `<select>`）。
 *
 * 原生弹出菜单由浏览器顶层渲染，天然不会被滚动容器裁切（无需 `hoist`）。
 * 传入 `placeholder` 时会前置 `<option value="">{placeholder}</option>`。
 */

import type { ReactNode } from 'react';

/** SettingSelect 的属性。 */
export interface SettingSelectProps {
    /** 元素 id（jQuery 事件/取值绑定依赖）。 */
    id: string;
    /** 空值占位提示（前置为空字符串 `<option>` 文案）。 */
    placeholder?: string;
    /** option 子节点列表（`<option>`）。 */
    children?: ReactNode;
    /** 预拼接 option HTML 串（与 children 二选一）。 */
    dangerouslySetInnerHTML?: { __html: string };
}

/**
 * 渲染设置项下拉框。
 * @returns 原生 `<select>` JSX。
 */
export function SettingSelect({ id, placeholder, children, dangerouslySetInnerHTML }: SettingSelectProps) {
    if (dangerouslySetInnerHTML) {
        const prefix = placeholder ? `<option value="">${placeholder}</option>` : '';
        return (
            <select
                id={id}
                className="jhs-set-control jhs-set-control--select"
                dangerouslySetInnerHTML={{ __html: `${prefix}${dangerouslySetInnerHTML.__html}` }}
            />
        );
    }
    return (
        <select id={id} className="jhs-set-control jhs-set-control--select">
            {placeholder ? <option value="">{placeholder}</option> : null}
            {children}
        </select>
    );
}