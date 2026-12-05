/**
 * SettingSection —— 面板分区原子组件。
 *
 * 视觉标准与快捷键管理页一致：白底卡片（1px 边框 + 6px 圆角），标题行
 * 独立分隔，内容行由 `SettingRow` 提供左文右控布局。
 *
 * 分组标题与层级由文字承担，符合 PRODUCT.md「图标优先内联 SVG 或纯文字」的约束。
 */

import type { ReactNode } from 'react';

/** SettingSection 的属性。 */
export interface SettingSectionProps {
    /** 分区标题（省略则仅作为分组容器）。 */
    title?: string;
    /** 分区内容（SettingRow 等）。 */
    children: ReactNode;
}

/**
 * 渲染面板分区卡片。
 * @returns `.jhs-setting-section` JSX。
 */
export function SettingSection({ title, children }: SettingSectionProps) {
    return (
        <section className="jhs-setting-section">
            {title ? <div className="jhs-setting-section-title">{title}</div> : null}
            <div className="jhs-setting-section-body">{children}</div>
        </section>
    );
}