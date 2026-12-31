/**
 * 本地「MissAV 收藏清单」严格串行补查队列执行器（从 `missav-saved-list-page.ts` 拆出）。
 *
 * 负责单线程循环、跨标签限流闸门复查、429/503 单次长退避与连续 2 次停机冷却、
 * 硬拦截零重试熔断以及瞬时网络错误重试。
 */

import {
    formatSeconds,
    MSL_COOLDOWN_UNTIL_KEY,
    randomJitter,
    readStoredNumber,
    writeStoredNumber,
    type MissavSavedListTimingOptions
} from './missav-saved-list-rate-limit';
import {
    searchJavdbByCarNum,
    type JavdbListMovie
} from './missav-saved-list-search';
import type { ProgressSlotState } from './missav-saved-list-progress';

export interface SerialQueueHost {
    readonly queue: string[];
    readonly signal: AbortSignal;
    readonly timing: MissavSavedListTimingOptions;
    isAborted(): boolean;
    awaitGate(carNum: string, signal: AbortSignal): Promise<'ready' | 'recheck' | 'stop'>;
    markLaunched(): void;
    waitWithCountdown(
        totalMs: number,
        signal: AbortSignal,
        formatMessage: (remainingMs: number) => string
    ): Promise<boolean>;
    commitOutcome(
        carNum: string,
        outcome: { status: 'hit'; movie: JavdbListMovie } | { status: 'miss' }
    ): void;
    setSlotState(carNum: string, state: ProgressSlotState): void;
    setBlockedReason(reason: string): void;
    escalateGap(): void;
    decayGap(): void;
    renderHeader(): void;
}

export async function runMissavSavedSerialQueue(host: SerialQueueHost): Promise<void> {
    const rateLimitAttempts = new Map<string, number>();
    const errorAttempts = new Map<string, number>();
    let consecutiveRateLimits = 0;
    let consecutiveSuccesses = 0;

    while (!host.signal.aborted && !host.isAborted()) {
        const carNum = host.queue.shift();
        if (!carNum) break;

        const gate = await host.awaitGate(carNum, host.signal);
        if (gate === 'recheck') {
            host.queue.unshift(carNum);
            continue;
        }
        if (gate === 'stop') {
            host.queue.unshift(carNum);
            break;
        }

        host.markLaunched();
        host.setSlotState(carNum, { kind: 'loading' });
        host.renderHeader();

        const outcome = await searchJavdbByCarNum(carNum, host.signal);
        if (host.signal.aborted || host.isAborted()) break;

        if (outcome.status === 'hit' || outcome.status === 'miss') {
            host.commitOutcome(carNum, outcome);
            consecutiveRateLimits = 0;
            consecutiveSuccesses++;
            if (consecutiveSuccesses >= host.timing.recoveryStreak) {
                consecutiveSuccesses = 0;
                host.decayGap();
            }
            host.renderHeader();
            continue;
        }

        if (outcome.status === 'rate-limited') {
            consecutiveSuccesses = 0;
            consecutiveRateLimits++;
            host.escalateGap();
            if (
                outcome.retryAfterMs !== undefined &&
                outcome.retryAfterMs > host.timing.maxRetryAfterMs
            ) {
                const reason = `${outcome.reason}（服务端要求等待 ${formatSeconds(outcome.retryAfterMs)}，已停止自动重试）`;
                host.setBlockedReason(reason);
                writeStoredNumber(MSL_COOLDOWN_UNTIL_KEY, Date.now() + outcome.retryAfterMs);
                host.setSlotState(carNum, { kind: 'blocked', reason });
                break;
            }
            const attempt = (rateLimitAttempts.get(carNum) ?? 0) + 1;
            rateLimitAttempts.set(carNum, attempt);
            if (
                attempt > host.timing.rateLimitBackoffMs.length ||
                consecutiveRateLimits >= host.timing.maxConsecutiveRateLimits
            ) {
                const cooldown = host.timing.stopCooldownMs;
                writeStoredNumber(MSL_COOLDOWN_UNTIL_KEY, Date.now() + cooldown);
                const reason = `连续触发限流（${outcome.reason}），已自动停机并进入 ${formatSeconds(cooldown)} 冷却保护`;
                host.setBlockedReason(reason);
                host.setSlotState(carNum, { kind: 'blocked', reason });
                break;
            }
            const baseBackoff =
                outcome.retryAfterMs !== undefined
                    ? Math.max(host.timing.minRetryAfterMs, outcome.retryAfterMs)
                    : (host.timing.rateLimitBackoffMs[attempt - 1] ?? 60_000);
            const waitBackoffMs =
                Math.min(host.timing.maxRetryAfterMs, baseBackoff) +
                randomJitter(host.timing.rateLimitJitterMs);
            writeStoredNumber(MSL_COOLDOWN_UNTIL_KEY, Date.now() + waitBackoffMs);
            host.setSlotState(carNum, {
                kind: 'error',
                reason: `${outcome.reason}，等待 ${formatSeconds(waitBackoffMs)} 后重试（${attempt}/${host.timing.rateLimitBackoffMs.length}）`
            });
            const ok = await host.waitWithCountdown(
                waitBackoffMs,
                host.signal,
                (rem) =>
                    `命中 ${outcome.reason}，将在 ${formatSeconds(rem)} 后自动重试 ${carNum}（第 ${attempt}/${host.timing.rateLimitBackoffMs.length} 次）· 间隔已拉大`
            );
            if (!ok) {
                host.queue.unshift(carNum);
                break;
            }
            if (readStoredNumber(MSL_COOLDOWN_UNTIL_KEY) <= Date.now()) {
                writeStoredNumber(MSL_COOLDOWN_UNTIL_KEY, 0);
            }
            host.queue.unshift(carNum);
            continue;
        }

        if (outcome.status === 'blocked') {
            host.setBlockedReason(outcome.reason);
            host.setSlotState(carNum, { kind: 'blocked', reason: outcome.reason });
            break;
        }

        const errAttempt = (errorAttempts.get(carNum) ?? 0) + 1;
        errorAttempts.set(carNum, errAttempt);
        if (errAttempt <= host.timing.errorBackoffMs.length) {
            const retryWaitMs =
                (host.timing.errorBackoffMs[errAttempt - 1] ?? 15_000) +
                randomJitter(Math.min(5000, host.timing.rateLimitJitterMs));
            host.setSlotState(carNum, {
                kind: 'error',
                reason: `${outcome.reason}，${formatSeconds(retryWaitMs)} 后重试（${errAttempt}/${host.timing.errorBackoffMs.length}）`
            });
            const ok = await host.waitWithCountdown(
                retryWaitMs,
                host.signal,
                (rem) =>
                    `${carNum} 请求异常，将在 ${formatSeconds(rem)} 后自动重试（第 ${errAttempt}/${host.timing.errorBackoffMs.length} 次）`
            );
            if (!ok) {
                host.queue.unshift(carNum);
                break;
            }
            host.queue.unshift(carNum);
            continue;
        }
        host.setSlotState(carNum, { kind: 'error', reason: outcome.reason });
        host.renderHeader();
    }
}
