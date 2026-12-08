/**
 * SettingRow —— 设置项原子行组件（标签列 + 控件列）。
 *
 * 输出 `.setting-item > .setting-label + .form-content` 结构，与
 * setting-plugin.css 统一表单网格（180px 标签列 + 1fr 控件列）配套。
 * 标签可携带行内问号提示图标（data-tip 由全局 tooltip.ts 代理显示）。
 */

import type { ReactNode } from 'react';
import { TipIcon } from '@components/setting/tip-icon';

/** SettingRow 的属性。 */
export interface SettingRowProps {
    /** 标签文案。 */
    label: string;
    /** 行内副说明（释放原问号提示里的常用说明）。 */
    description?: string;
    /** 悬停提示文案（渲染为 data-tip 问号图标）。 */
    tooltip?: string;
    /** 控件列内容。 */
    children: ReactNode;
    /** 附加在 .setting-item 上的类（如 do-hide）。 */
    className?: string;
    /**
     * 控件 id。给出时标签文案渲染为 `<label for>`，使「点标签切换控件」成立
     * （开关这类自身命中区小于 44px 的控件尤其需要）。问号提示图标留在 label 外，
     * 避免点提示误触控件。
     */
    controlId?: string;
    /** 块级控件（多行文本域 / 关键词容器）：上下堆叠而非左右分栏。 */
    stacked?: boolean;
}

/**
 * 渲染一行设置项：左侧信息列（标题 + 副说明）+ 右侧控件列。
 * @returns `.setting-item` JSX。
 */
export function SettingRow({
    label,
    description,
    tooltip,
    children,
    className,
    controlId,
    stacked
}: SettingRowProps) {
    const text = label.replace(/[:：]\s*$/, '');
    return (
        <div
            className={`setting-item${stacked ? ' setting-item--stacked' : ''}${
                className ? ' ' + className : ''
            }`}
        >
            <div className="setting-meta">
                <span className="setting-label">
                    {controlId ? <label htmlFor={controlId}>{text}</label> : text}
                    {tooltip ? <TipIcon tip={tooltip} /> : null}
                </span>
                {description ? <span className="setting-desc">{description}</span> : null}
            </div>
            <div className="form-content">{children}</div>
        </div>
    );
}
