/**
 * 批量任务控制端口 —— 反转 setting → list-page 的依赖（同 op-sync-control）。
 *
 * 设置页「批量任务」只依赖本端口查看任务状态、暂停自动恢复或放弃失败任务；
 * 列表域在模块加载时注册实现，避免设置域直接认识批量执行内部。
 */
import type { BatchTaskRepairResult, BatchTaskView } from '@types-app/batch-lists';

export interface BatchTaskControl {
    /** 全部保留的批量任务（含待处理、暂停、完成与已放弃），按关注顺序排列。 */
    list(): BatchTaskView[];
    /** 放弃指定失败任务；返回实际标记数量。 */
    discard(ids: ReadonlySet<string>): Promise<number>;
    /** 暂停或恢复指定待处理任务的自动恢复；返回实际匹配数量。 */
    pause(ids: ReadonlySet<string>, paused: boolean): Promise<number>;
    /** 跳过卡在评价确认的任务评价同步并继续剩余清单；本地评价状态保留。 */
    repair(): Promise<BatchTaskRepairResult>;
}

let impl: BatchTaskControl | null = null;

/** 注册控制面实现（只应由 list-page/batch-lists/task-control 调用一次）。 */
export function registerBatchTaskControl(control: BatchTaskControl): void {
    impl = control;
}

/** 取控制面实现；组合根漏装配属编程错误，不静默降级。 */
export function getBatchTaskControl(): BatchTaskControl {
    if (!impl) throw new Error('批量任务控制端口尚未装配：list-page/batch-lists/task-control 未注册实现');
    return impl;
}
