/** BatchTasksPanel —— 设置弹窗的「批量任务」面板（React 函数组件，JSX）。 */
import { PanelHeader } from '@components/setting/panel-header';
import { SettingSection } from '@components/setting/setting-section';

export interface BatchTasksPanelProps {
    /** 当前激活面板名，控制面板 display。 */
    panelName: string;
}

/** 渲染「批量任务」面板；内容由 SettingPlugin.refreshBatchTasks() 填充。 */
export function BatchTasksPanel({ panelName }: BatchTasksPanelProps) {
    return (
        <div
            id="batch-tasks-panel"
            className="content-panel" role="tabpanel" aria-labelledby="tab-batch-tasks-panel"
            style={{
                display: panelName === 'batch-tasks-panel' ? 'block' : 'none',
                overflowY: 'auto'
            }}
        >
            <PanelHeader
                title="批量任务"
                description="查看批量评价与清单任务状态；可一键跳过卡住的评价同步并继续剩余清单。"
            />
            <SettingSection title="任务状态">
                <div id="batch-tasks-summary" className="batch-tasks-summary" />
                <div className="batch-tasks-toolbar">
                    <button type="button" id="batch-tasks-repair-btn" className="jhs-set-btn">
                        修复评价未确认
                    </button>
                    <button type="button" id="batch-tasks-refresh-btn" className="jhs-set-btn jhs-set-btn--primary">
                        刷新
                    </button>
                </div>
                <div id="batch-tasks-content" className="batch-tasks-content" />
                <div id="batch-tasks-status" className="batch-tasks-status" />
            </SettingSection>
        </div>
    );
}
