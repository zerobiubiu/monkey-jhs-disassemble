/**
 * 本地「MissAV 收藏清单」平滑随机限流与滚动窗口配额。
 *
 * 设计原则（防封号优先）：
 * - 取消「连续请求 N 条再休息」的波浪模式，每一条请求之间独立随机间隔（默认 1–3s 均匀随机）；
 * - 持久化 `nextLaunchAt` 与近 1 小时请求时间戳日志，跨刷新 / 跨翻页依然遵守间隔与滚动配额；
 * - 硬上限：近 1 分钟 ≤ 20 次、每小时不设上限（`MSL_MAX_REQUESTS_PER_HOUR = 0`）；
 * - 命中 429/503 仅做 1 次长退避（60–90s 随机）并显著拉大随机间隔（×1.8，上限 30–60s），连续 2 次立即停机冷却 10 分钟。
 */

/** 每页展示的番号数（与 JavDB 列表页每页 40 条保持一致）。 */
export const MSL_PAGE_SIZE = 40;
/** 严格串行（并发 1）。 */
export const MSL_SEARCH_CONCURRENCY = 1;
/** 默认单次请求随机间隔下限 / 上限（毫秒）：均匀随机 1–3s。 */
export const MSL_BASE_GAP_MS = 1_000;
export const MSL_BASE_GAP_MAX_MS = 3_000;
/** 降速后的间隔下限封顶 / 上限封顶（毫秒）：最高 30–60s。 */
export const MSL_MAX_GAP_MS = 30_000;
export const MSL_MAX_GAP_CEILING_MS = 60_000;
/** 滚动时间窗配额（每分钟 20 次；每小时 0 表示不设上限）。 */
export const MSL_MAX_REQUESTS_PER_MINUTE = 20;
export const MSL_MAX_REQUESTS_PER_HOUR = 0;
/** 连续成功多少次后小幅恢复间隔。 */
const MSL_RECOVERY_STREAK = 15;
/** 429/503 无 Retry-After 时仅 1 次长退避（60s + 0~30s 随机抖动）。 */
const MSL_RATE_LIMIT_BACKOFF_MS: readonly number[] = [60_000];
const MSL_RATE_LIMIT_JITTER_MS = 30_000;
/** Retry-After 钳位下限与自动等待上限。 */
const MSL_MIN_RETRY_AFTER_MS = 30_000;
const MSL_MAX_RETRY_AFTER_MS = 180_000;
/** 连续 2 次限流即停机并进入 10 分钟冷却保护。 */
export const MSL_MAX_CONSECUTIVE_RATE_LIMITS = 2;
export const MSL_STOP_COOLDOWN_MS = 10 * 60 * 1000;
/** 瞬时网络/5xx 错误最多自动重试 1 次（15s + 随机抖动）。 */
const MSL_ERROR_BACKOFF_MS: readonly number[] = [15_000];

const ONE_MINUTE_MS = 60_000;
const ONE_HOUR_MS = 3_600_000;

/** 跨刷新/跨翻页持久化键。 */
export const MSL_COOLDOWN_UNTIL_KEY = 'jhs_msl_cooldown_until';
export const MSL_GAP_MS_KEY = 'jhs_msl_gap_ms';
export const MSL_NEXT_LAUNCH_AT_KEY = 'jhs_msl_next_launch_at';
export const MSL_REQUEST_LOG_KEY = 'jhs_msl_request_log';

export interface MissavSavedListTimingOptions {
    /** 随机间隔下限（毫秒）。 */
    baseGapMs: number;
    /** 随机间隔上限（毫秒）；未超出 baseGapMs 时按固定 baseGapMs 处理。 */
    baseGapMaxMs: number;
    /** 降速后随机间隔下限封顶（毫秒）。 */
    maxGapMs: number;
    /** 降速后随机间隔上限封顶（毫秒）。 */
    maxGapCeilingMs: number;
    /** 近 1 分钟最大请求数（0 表示不限）。 */
    maxRequestsPerMinute: number;
    /** 近 1 小时最大请求数（0 表示不限）。 */
    maxRequestsPerHour: number;
    recoveryStreak: number;
    rateLimitBackoffMs: readonly number[];
    rateLimitJitterMs: number;
    minRetryAfterMs: number;
    maxRetryAfterMs: number;
    maxConsecutiveRateLimits: number;
    stopCooldownMs: number;
    errorBackoffMs: readonly number[];
    countdownTickMs: number;
}

export const DEFAULT_MSL_TIMING: MissavSavedListTimingOptions = {
    baseGapMs: MSL_BASE_GAP_MS,
    baseGapMaxMs: MSL_BASE_GAP_MAX_MS,
    maxGapMs: MSL_MAX_GAP_MS,
    maxGapCeilingMs: MSL_MAX_GAP_CEILING_MS,
    maxRequestsPerMinute: MSL_MAX_REQUESTS_PER_MINUTE,
    maxRequestsPerHour: MSL_MAX_REQUESTS_PER_HOUR,
    recoveryStreak: MSL_RECOVERY_STREAK,
    rateLimitBackoffMs: MSL_RATE_LIMIT_BACKOFF_MS,
    rateLimitJitterMs: MSL_RATE_LIMIT_JITTER_MS,
    minRetryAfterMs: MSL_MIN_RETRY_AFTER_MS,
    maxRetryAfterMs: MSL_MAX_RETRY_AFTER_MS,
    maxConsecutiveRateLimits: MSL_MAX_CONSECUTIVE_RATE_LIMITS,
    stopCooldownMs: MSL_STOP_COOLDOWN_MS,
    errorBackoffMs: MSL_ERROR_BACKOFF_MS,
    countdownTickMs: 1000
};

export function readStoredNumber(key: string): number {
    try {
        if (typeof localStorage === 'undefined') return 0;
        const raw = localStorage.getItem(key);
        if (!raw) return 0;
        const parsed = Number(raw);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
        return 0;
    }
}

export function writeStoredNumber(key: string, value: number): void {
    try {
        if (typeof localStorage === 'undefined') return;
        if (value > 0) localStorage.setItem(key, String(Math.round(value)));
        else localStorage.removeItem(key);
    } catch {
        /* 忽略存储异常 */
    }
}

/** 读取并裁剪近 1 小时内的请求时间戳日志。 */
export function readRequestLog(now: number = Date.now()): number[] {
    try {
        if (typeof localStorage === 'undefined') return [];
        const raw = localStorage.getItem(MSL_REQUEST_LOG_KEY);
        if (!raw) return [];
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        const cutoff = now - ONE_HOUR_MS;
        return parsed
            .filter((item): item is number => typeof item === 'number' && Number.isFinite(item) && item > cutoff)
            .sort((a, b) => a - b);
    } catch {
        return [];
    }
}

/** 记录一次真实发出的搜索请求并裁剪过期时间戳。 */
export function recordRequestTimestamp(now: number = Date.now()): number[] {
    const log = readRequestLog(now);
    log.push(now);
    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(MSL_REQUEST_LOG_KEY, JSON.stringify(log));
        }
    } catch {
        /* 忽略存储异常 */
    }
    return log;
}

/** 统计近 1 分钟与近 1 小时的请求数，以及若触及分钟配额需要等待的毫秒数。 */
export function computeQuotaState(
    timing: MissavSavedListTimingOptions,
    now: number = Date.now()
): {
    inLastMinute: number;
    inLastHour: number;
    minuteWaitMs: number;
    hourExceeded: boolean;
} {
    const log = readRequestLog(now);
    const minuteCutoff = now - ONE_MINUTE_MS;
    const minuteEntries = log.filter((ts) => ts > minuteCutoff);
    const inLastMinute = minuteEntries.length;
    const inLastHour = log.length;
    const minuteWaitMs =
        timing.maxRequestsPerMinute > 0 && inLastMinute >= timing.maxRequestsPerMinute
            ? Math.max(0, minuteEntries[0] + ONE_MINUTE_MS - now)
            : 0;
    const hourExceeded = timing.maxRequestsPerHour > 0 && inLastHour >= timing.maxRequestsPerHour;
    return { inLastMinute, inLastHour, minuteWaitMs, hourExceeded };
}

/** 在 `[minMs, maxMs]` 范围内均匀随机采样整数毫秒。 */
export function randomBetween(minMs: number, maxMs: number): number {
    const low = Math.max(0, Math.round(minMs));
    const high = Math.max(low, Math.round(maxMs));
    if (high === low) return low;
    return low + Math.floor(Math.random() * (high - low + 1));
}

export function randomJitter(maxMs: number): number {
    return maxMs > 0 ? Math.floor(Math.random() * (maxMs + 1)) : 0;
}

/** 由当前间隔下限推导出自适应的随机上限（保持与基础比例一致）。 */
export function computeGapMax(currentMinMs: number, timing: MissavSavedListTimingOptions): number {
    if (timing.baseGapMaxMs <= timing.baseGapMs) return currentMinMs;
    const ratio = timing.baseGapMs > 0 ? timing.baseGapMaxMs / timing.baseGapMs : 1.5;
    return Math.min(timing.maxGapCeilingMs, Math.max(currentMinMs, Math.round(currentMinMs * ratio)));
}

export function formatSeconds(ms: number): string {
    const sec = Math.max(1, Math.ceil(ms / 1000));
    if (sec >= 120) return `${Math.ceil(sec / 60)}m`;
    return `${sec}s`;
}
