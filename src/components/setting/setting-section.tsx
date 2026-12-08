/**
 * SettingSection —— 面板分组（卡片）。
 *
 * 视觉层级：眉标标题放在卡片外部上方（次级灰、字距略宽），卡片本体
 * 10px 圆角 + 1px 语义边框，内部设置行之间用柔和细线分隔。
 *
 * 保留 `.jhs-setting-section` / `.jhs-setting-section-body` 两个历史类名，
 * 既有单测与 e2e 选择器契约不变。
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
 * 渲染面板分组卡片。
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