/**
 * FilterPanel —— 屏蔽配置面板（React 函数组件，JSX）。
 *
 * 视频标题屏蔽词输入与标签容器（tag-box 由 JS 动态填充），基于 setting/
 * 原子组件构建。
 */

import { PanelHeader } from '@components/setting/panel-header';
import { SettingSection } from '@components/setting/setting-section';

/** FilterPanel 的属性。 */
export interface FilterPanelProps {
    /** 当前激活面板名，控制面板 display。 */
    panelName: string;
}

/**
 * 渲染屏蔽配置面板的 JSX。
 * @returns filter-panel JSX，经 jsxToString 转 HTML 字符串后供 SettingDialog 消费。
 */
export function FilterPanel({ panelName }: FilterPanelProps) {
    return (
        <div
            id="filter-panel"
            className="content-panel" role="tabpanel" aria-labelledby="tab-filter-panel" 
            style={{
                display: panelName === 'filter-panel' ? 'block' : 'none'
            }}
        >
            <PanelHeader
                title="屏蔽配置"
                description="按标题关键词屏蔽不想看到的视频，支持随时增删关键词。"
            />
            <SettingSection title="屏蔽关键词">
                <div id="filterKeywordContainer" className="filter-keyword-container">
                    <div className="tag-box"></div>
                    <div className="filter-keyword-input-row">
                        <input
                            type="text"
                            className="keyword-input"
                            placeholder="输入关键词后按回车添加"
                        />
                        <button type="button" className="jhs-set-btn jhs-set-btn--primary add-tag-btn">
                            添加
                        </button>
                    </div>
                </div>
            </SettingSection>
        </div>
    );
}