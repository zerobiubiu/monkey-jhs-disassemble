/**
 * SettingSelect —— 设置项下拉框（Shoelace `<sl-select>`）。
 *
 * `hoist` 使用 fixed 定位，避免下拉面板被面板滚动容器裁剪。
 * 值读写统一经 `setting-control-io` 字符串化（`<sl-option value="20">` 只认字符串）。
 */

import type { ReactNode } from 'react';

/** SettingSelect 的属性。 */
export interface SettingSelectProps {
    /** 元素 id（jQuery 事件/取值绑定依赖）。 */
    id: string;
    /** 空值占位提示（Shoelace `placeholder`，选项未选中时展示）。 */
    placeholder?: string;
    /** option 子节点列表（`<sl-option>`）。 */
    children?: ReactNode;
    /** 预拼接 option HTML 串（与 children 二选一）。 */
    dangerouslySetInnerHTML?: { __html: string };
}

/**
 * 渲染设置项下拉框。
 * @returns `<sl-select>` JSX。
 */
export function SettingSelect({ id, placeholder, children, dangerouslySetInnerHTML }: SettingSelectProps) {
    return (
        <sl-select
            id={id}
            placeholder={placeholder}
            className="jhs-set-control jhs-set-control--select"
            size="small"
            hoist
            dangerouslySetInnerHTML={dangerouslySetInnerHTML}
        >
            {children}
        </sl-select>
    );
}