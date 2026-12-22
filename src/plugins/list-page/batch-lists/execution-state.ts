export function batchListExecutionLockName(): string { return 'jhs:batch-lists:' + window.location.origin; }

export function requireBatchListLocks(): LockManager {
    if (typeof navigator === 'undefined' || !navigator.locks) {
        throw new Error('当前浏览器不支持 Web Locks，无法安全执行可恢复的批量清单操作');
    }
    return navigator.locks;
}

/** 运行权威来自浏览器持锁状态，不用时间戳判断后台或慢网络页面已经失活。 */
export async function isBatchListExecutionRunning(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.locks) return false;
    const snapshot = await navigator.locks.query();
    const name = batchListExecutionLockName();
    return !!(snapshot.held?.some((lock) => lock.name === name) || snapshot.pending?.some((lock) => lock.name === name));
}

export async function withBatchListExecutionLock<T>(work: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    return requireBatchListLocks().request(batchListExecutionLockName(), { mode: 'exclusive', ...(signal ? { signal } : {}) }, work);
}
