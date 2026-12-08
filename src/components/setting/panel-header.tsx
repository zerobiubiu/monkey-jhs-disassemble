/**
 * PanelHeader —— 设置面板统一页头（标题 + 一句话副说明）。
 *
 * 现代桌面设置页（Linear / macOS 系统设置）的信息层级：标题承担「这一段是什么」，
 * 副说明承担「能在这里做什么」。所有 12 个面板共用同一结构。
 */

/** PanelHeader 的属性。 */
export interface PanelHeaderProps {
    /** 面板标题（18px / 600）。 */
    title: string;
    /** 一句话说明（12.5px 次级灰）。 */
    description: string;
}

/**
 * 渲染面板页头。
 * @param props.title 标题
 * @param props.description 副说明
 * @returns `.jhs-set-panel-header` JSX
 */
export function PanelHeader({ title, description }: PanelHeaderProps) {
    return (
        <div className="jhs-set-panel-header">
            <h2 className="jhs-set-panel-title">{title}</h2>
            <p className="jhs-set-panel-desc">{description}</p>
        </div>
    );
}