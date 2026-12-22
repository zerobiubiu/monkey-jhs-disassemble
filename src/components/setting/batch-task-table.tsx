/** 批量任务状态表格：设置页「批量任务」的只读快照与行内操作入口。 */
import { jsxToString } from '@platform/ui/jsx-to-string';

import type { BatchTaskStatus, BatchTaskView } from '@types-app/batch-lists';

const STATUS_LABELS: Record<BatchTaskStatus, string> = {
    pending: '等待自动恢复',
    paused: '已暂停自动恢复',
    failed: '执行失败',
    completed: '已完成',
    discarded: '已放弃恢复'
};

function timeText(value: number): string {
    return new Date(value).toLocaleString();
}

/** 渲染任务表格；actions 只发出 data-act，由设置面板事件绑定处理。 */
export function BatchTaskTable({ tasks }: { tasks: readonly BatchTaskView[] }) {
    if (tasks.length === 0) {
        return <p className="batch-tasks-empty">暂无批量任务记录。在列表页执行批量「评价与清单」后会在这里显示。</p>;
    }
    return (
        <table className="batch-tasks-table">
            <thead>
                <tr>
                    <th scope="col">时间</th>
                    <th scope="col">内容</th>
                    <th scope="col">进度</th>
                    <th scope="col">状态</th>
                    <th scope="col">操作</th>
                </tr>
            </thead>
            <tbody>
                {tasks.map((task) => {
                    const failures = task.failures.slice(0, 2);
                    return (
                        <tr key={task.id} className={`batch-tasks-row batch-tasks-row--${task.status}`} data-task-id={task.id}>
                            <td className="batch-tasks-time">{timeText(task.createdAt)}</td>
                            <td>
                                <div>{task.desiredChecked ? '加入' : '移出'}：{task.listNames.join('、')}</div>
                                <div className="batch-tasks-meta">{task.total} 部视频</div>
                            </td>
                            <td>
                                <div>{task.succeeded} / {task.total}</div>
                                <div className="batch-tasks-meta">待完成 {task.pending}</div>
                            </td>
                            <td>
                                <div className="batch-tasks-status-label">
                                    {STATUS_LABELS[task.status]}{task.status === 'failed' ? `（${task.failed} 项）` : ''}
                                </div>
                                <div className="batch-tasks-meta">更新 {timeText(task.updatedAt)}</div>
                                {failures.length > 0 && <div className="batch-tasks-errors">
                                    {failures.map((failure) => <div className="batch-tasks-error" key={failure.videoId} title={failure.error}>
                                        <strong>{failure.carNum}</strong>：{failure.error}
                                    </div>)}
                                    {task.failures.length > failures.length &&
                                        <div className="batch-tasks-error">另有 {task.failures.length - failures.length} 项失败</div>}
                                </div>}
                            </td>
                            <td className="batch-tasks-ops">
                                {task.canPause && <button type="button" className="jhs-btn jhs-btn--ghost batch-tasks-action"
                                    data-act="pause" title="暂停该任务的自动恢复">暂停自动恢复</button>}
                                {task.canResume && <button type="button" className="jhs-btn jhs-btn--ghost batch-tasks-action"
                                    data-act="resume" title="恢复该任务的自动恢复">恢复自动恢复</button>}
                                {task.canDiscard && <button type="button" className="jhs-btn jhs-btn--danger-ghost batch-tasks-action"
                                    data-act="discard" title="不再恢复该失败任务，不影响其他任务">放弃任务</button>}
                            </td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

/** 表格 HTML（.ts 调用方便捷辅助）。 */
export function renderBatchTasksHtml(tasks: readonly BatchTaskView[]): string {
    return jsxToString(<BatchTaskTable tasks={tasks} />);
}

/** 状态摘要文本。 */
export function renderBatchTasksSummaryHtml(tasks: readonly BatchTaskView[]): string {
    const count = (status: BatchTaskStatus): number => tasks.filter((task) => task.status === status).length;
    return `待恢复 ${count('pending')} · 失败 ${count('failed')} · 已暂停 ${count('paused')} · 已完成 ${count('completed')} · 已放弃 ${count('discarded')}`;
}
