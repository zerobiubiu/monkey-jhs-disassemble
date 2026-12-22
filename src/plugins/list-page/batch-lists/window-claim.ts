import { requireBatchListLocks } from '@plugins/list-page/batch-lists/execution-state';

/** 每个窗口独立占位；后台节流、最小化不会失去所有权，页面销毁由浏览器释放。 */
function ownerLockName(): string { return 'jhs:batch-list-owner:' + window.location.origin; }

export function withBatchListOwner<T>(work: () => Promise<T>): Promise<T> {
    return requireBatchListLocks().request(ownerLockName(), { mode: 'shared' }, work);
}

/** 只在没有发起页或结果窗时读取待办。不得排队等窗口关闭后弹窗。 */
export function readIfUnowned<T>(read: () => T[]): Promise<T[]> {
    return requireBatchListLocks().request(ownerLockName(), { mode: 'exclusive', ifAvailable: true },
        (lock) => lock ? read() : []);
}
