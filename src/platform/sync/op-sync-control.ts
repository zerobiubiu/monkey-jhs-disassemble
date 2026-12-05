/**
 * 操作同步控制端口 —— 反转 `setting → list-page` 的依赖（规范 4.3 第 3/4 步）。
 *
 * ## 为什么需要
 *
 * 设置面板的「视频操作同步状态」需要重试/取消后台推送队列，而队列实现在
 * `plugins/list-page/lp-batch-sync`。设置域直接 import 列表域属于「UI 对后台
 * 队列的编排调用」，不是数据依赖 —— 规范建议上提到组合根或经端口。
 *
 * 本端口把方向反转为：列表域在模块初始化时**注册**实现，设置域只依赖端口。
 * 这样设置域不再认识列表域，列表域的实现变更不影响设置面板。
 *
 * 未装配时抛错（组合根漏装配属编程错误，不静默降级）。
 */
import type { OpSyncKind, OpSyncRecord } from '@platform/sync/op-sync-records';

/** 后台推送队列的控制面（由 `list-page/lp-batch-sync` 提供实现）。 */
export interface OpSyncControl {
    /** 该（番号 × 操作）是否仍在内存队列中排队。 */
    isQueued(carNum: string, kind: OpSyncKind): boolean;
    /** 重试单条记录；返回是否成功入队。 */
    retry(record: Pick<OpSyncRecord, 'carNum' | 'url' | 'kind' | 'score' | 'origin'>): Promise<boolean>;
    /** 重试所有失败记录；返回成功入队数。 */
    retryFailed(): Promise<number>;
    /** 取消某条记录的排队；返回是否确实取消。 */
    cancel(carNum: string, kind: OpSyncKind): Promise<boolean>;
}

let impl: OpSyncControl | null = null;

/**
 * 注册控制面实现（只应由 `list-page/lp-batch-sync` 调用一次）。
 * @param control 实现
 */
export function registerOpSyncControl(control: OpSyncControl): void {
    impl = control;
}

/**
 * 取控制面实现。
 * @throws 未装配时抛出（编程错误）
 */
export function getOpSyncControl(): OpSyncControl {
    if (!impl) {
        throw new Error('操作同步控制端口尚未装配：list-page/lp-batch-sync 未注册实现');
    }
    return impl;
}