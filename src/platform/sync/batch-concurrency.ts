/**
 * 跨标签页批量操作并发槽位池（基于 Web Locks N 槽信号量）。
 *
 * 目标：不同标签页同时执行批量收藏/已读/取消已读/拉黑或批量清单操作时，
 * 共享同一组 `batchOperationConcurrency` 槽位，避免多页并行突破站点频率上限。
 * - `navigator.locks` 可用时，跨标签页按槽位互斥，标签页崩溃/关闭浏览器自动释放；
 * - 不可用时（jsdom / 旧环境）退化为进程内有界并发队列。
 */

import { normalizeBatchOperationConcurrency } from '@constants/batch-operations';

interface LockHandle {
    readonly name: string;
}

interface NavigatorLocksApi {
    request<T>(
        name: string,
        options: { mode: 'exclusive'; ifAvailable?: boolean; signal?: AbortSignal },
        callback: (lock: LockHandle | null) => Promise<T>
    ): Promise<T>;
}

function getLockManager(): NavigatorLocksApi | null {
    if (typeof navigator === 'undefined') return null;
    const locks = (navigator as { locks?: unknown }).locks;
    if (!locks || typeof (locks as NavigatorLocksApi).request !== 'function') return null;
    return locks as NavigatorLocksApi;
}

function slotLockName(origin: string, slotIndex: number): string {
    return `jhs:batch-slot:${origin}:${slotIndex}`;
}

function currentOrigin(): string {
    if (typeof window !== 'undefined' && window.location?.origin) {
        return window.location.origin;
    }
    return 'default';
}

// 进程内兜底信号量（无 navigator.locks 环境使用）
let fallbackActive = 0;
let nextWaitSlot = 0;
const fallbackWaiters: Array<() => void> = [];

async function runWithFallbackSemaphore<T>(
    limit: number,
    task: () => Promise<T>,
    signal?: AbortSignal
): Promise<T> {
    if (signal?.aborted) throw signal.reason ?? new Error('Aborted');
    if (fallbackActive >= limit) {
        await new Promise<void>((resolve, reject) => {
            const onAbort = (): void => {
                const idx = fallbackWaiters.indexOf(onRelease);
                if (idx >= 0) fallbackWaiters.splice(idx, 1);
                reject(signal?.reason ?? new Error('Aborted'));
            };
            const onRelease = (): void => {
                signal?.removeEventListener('abort', onAbort);
                resolve();
            };
            fallbackWaiters.push(onRelease);
            signal?.addEventListener('abort', onAbort, { once: true });
        });
    }
    fallbackActive++;
    try {
        return await task();
    } finally {
        fallbackActive = Math.max(0, fallbackActive - 1);
        const next = fallbackWaiters.shift();
        if (next) next();
    }
}

/**
 * 占用一个全站共享并发槽位执行异步任务（支持 `AbortSignal` 取消排队）。
 *
 * 先非阻塞试探 `0..limit-1` 任意空闲槽位；若全部繁忙则轮询排队等待其中一个槽位释放。
 * 注意：调用方禁止在已持有槽位的回调内再次调用本函数，以免自锁。
 */
export async function withBatchConcurrencySlot<T>(
    maxConcurrency: unknown,
    task: () => Promise<T>,
    signal?: AbortSignal
): Promise<T> {
    const limit = normalizeBatchOperationConcurrency(maxConcurrency);
    const locks = getLockManager();
    if (!locks) {
        return runWithFallbackSemaphore(limit, task, signal);
    }

    const origin = currentOrigin();
    for (let i = 0; i < limit; i++) {
        if (signal?.aborted) throw signal.reason ?? new Error('Aborted');
        let acquired = false;
        let result!: T;
        await locks.request(slotLockName(origin, i), { mode: 'exclusive', ifAvailable: true }, async (lock) => {
            if (!lock) return;
            acquired = true;
            result = await task();
        });
        if (acquired) return result;
    }

    // 所有槽位均有任务在跑：轮询选择一个槽位阻塞等待（浏览器按 FIFO 唤醒，崩溃自动释放）
    const waitIndex = nextWaitSlot % limit;
    nextWaitSlot = (nextWaitSlot + 1) % limit;
    return locks.request(
        slotLockName(origin, waitIndex),
        { mode: 'exclusive', ...(signal ? { signal } : {}) },
        async () => task()
    );
}

/** 仅测试用：重置兜底信号量计数与排队指针。 */
export function resetBatchConcurrencyForTest(): void {
    fallbackActive = 0;
    nextWaitSlot = 0;
    fallbackWaiters.length = 0;
}
