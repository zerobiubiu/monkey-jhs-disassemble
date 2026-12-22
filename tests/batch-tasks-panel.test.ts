import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { BatchTasksPanel } from '@components/setting-panels/batch-tasks-panel';
import { renderBatchTasksHtml, renderBatchTasksSummaryHtml } from '@components/setting/batch-task-table';
import { jsxToString } from '@platform/ui/jsx-to-string';
import type { BatchTaskView } from '@types-app/batch-lists';

const base: BatchTaskView = {
    id: 'task-1', status: 'failed', createdAt: 1, updatedAt: 2, retryAt: 3, attempts: 2,
    desiredChecked: true, listNames: ['清单一'], total: 2, succeeded: 1, pending: 1, failed: 1,
    failures: [{ jobId: 'task-1', videoId: 'v1', carNum: 'ABC-001', error: '网站拒绝该清单操作' }],
    canPause: true, canResume: false, canDiscard: true
};

const tasks: BatchTaskView[] = [
    base,
    { ...base, id: 'paused', status: 'paused', failures: [], failed: 0, canPause: false, canResume: true, canDiscard: false },
    { ...base, id: 'discarded', status: 'discarded', failures: [], failed: 0, pending: 0,
        canPause: false, canResume: false, canDiscard: false }
];

describe('设置页批量任务面板', () => {
    it('渲染面板入口、摘要、刷新按钮和内容容器', () => {
        const html = jsxToString(createElement(BatchTasksPanel, { panelName: 'batch-tasks-panel' }));
        expect(html).toContain('id="batch-tasks-panel"');
        expect(html).toContain('id="batch-tasks-summary"');
        expect(html).toContain('id="batch-tasks-repair-btn"');
        expect(html).toContain('修复评价未确认');
        expect(html).toContain('id="batch-tasks-refresh-btn"');
        expect(html).toContain('id="batch-tasks-content"');
        expect(html).toContain('批量任务');
    });

    it('失败任务显示原因与放弃/暂停按钮，暂停任务提供恢复入口', () => {
        const html = renderBatchTasksHtml(tasks);
        expect(html).toContain('data-task-id="task-1"');
        expect(html).toContain('ABC-001');
        expect(html).toContain('网站拒绝该清单操作');
        expect(html).toContain('data-act="discard"');
        expect(html).toContain('data-act="pause"');
        expect(html).toContain('data-act="resume"');
        expect(html).toContain('已放弃恢复');
        expect(renderBatchTasksSummaryHtml(tasks)).toContain('失败 1');
        expect(renderBatchTasksSummaryHtml(tasks)).toContain('已暂停 1');
    });

    it('没有任务时显示空状态', () => {
        const html = renderBatchTasksHtml([]);
        expect(html).toContain('暂无批量任务记录');
        expect(html).not.toContain('batch-tasks-action');
    });
});
