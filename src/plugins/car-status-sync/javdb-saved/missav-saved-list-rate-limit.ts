/**
 * 本地「MissAV 收藏清单」平滑随机限流与固定分钟窗口配额。
 *
 * 设计原则（防封号优先）：
 * - 取消「连续请求 N 条再休息」的波浪模式，每一条请求之间独立随机间隔（默认 1–3s 均匀随机）；
 * - 持久化 `nextLaunchAt`、固定分钟窗口（`jhs_msl_minute_window`）与近 1 小时请求时间戳日志，跨刷新 / 跨翻页依然遵守间隔与配额；
 * - 硬上限：每分钟固定窗口 ≤ 20 次（从本轮首次查询开始计时 60s，达上限暂停至窗口到期后重置继续）、每小时不设上限（`MSL_MAX_REQUESTS_PER_HOUR = 0`）；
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
/** 固定分钟窗口与小时滚动配额（每分钟 20 次；每小时 0 表示不设上限）。 */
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
export const MSL_MINUTE_WINDOW_KEY = 'jhs_msl_minute_window';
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
    /** 当前固定 60s 分钟窗口内最大请求数（0 表示不限）。 */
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

/** 固定分钟窗口状态：从本轮首次查询开始计时 60s。 */
export interface MinuteWindowState {
    start: number;
    count: number;
}

/** 读取当前有效固定分钟窗口；过期返回 `{ start: 0, count: 0 }`，旧版仅存日志时兼容初始化。 */
export function readMinuteWindow(now: number = Date.now(), preloadedLog?: number[]): MinuteWindowState {
    try {
        if (typeof localStorage === 'undefined') return { start: 0, count: 0 };
        const raw = localStorage.getItem(MSL_MINUTE_WINDOW_KEY);
        if (raw !== null) {
            const parsed: unknown = JSON.parse(raw);
            if (
                parsed &&
                typeof parsed === 'object' &&
                !Array.isArray(parsed)
            ) {
                const start = (parsed as { start?: unknown }).start;
                const count = (parsed as { count?: unknown }).count;
                if (
                    typeof start === 'number' &&
                    Number.isFinite(start) &&
                    start > 0 &&
                    typeof count === 'number' &&
                    Number.isInteger(count) &&
                    count > 0
                ) {
                    return now >= start + ONE_MINUTE_MS ? { start: 0, count: 0 } : { start, count };
                }
            }
            return { start: 0, count: 0 };
        }
    } catch {
        return { start: 0, count: 0 };
    }

    // 兼容旧版：尚未写入 jhs_msl_minute_window 时，用近 1 分钟内最早请求作为窗口起点
    const log = preloadedLog ?? readRequestLog(now);
    const minuteCutoff = now - ONE_MINUTE_MS;
    const minuteEntries = log.filter((ts) => ts > minuteCutoff);
    if (minuteEntries.length === 0) return { start: 0, count: 0 };
    return { start: minuteEntries[0], count: minuteEntries.length };
}

function writeMinuteWindow(windowState: MinuteWindowState): void {
    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(MSL_MINUTE_WINDOW_KEY, JSON.stringify(windowState));
        }
    } catch {
        /* 忽略存储异常 */
    }
}

/** 记录一次真实发出的搜索请求：更新固定分钟窗口并裁剪近 1 小时请求日志。 */
export function recordRequestTimestamp(now: number = Date.now()): number[] {
    const log = readRequestLog(now);
    const currentWindow = readMinuteWindow(now, log);
    const nextWindow: MinuteWindowState =
        currentWindow.start > 0 && currentWindow.count > 0 && now < currentWindow.start + ONE_MINUTE_MS
            ? { start: currentWindow.start, count: currentWindow.count + 1 }
            : { start: now, count: 1 };
    writeMinuteWindow(nextWindow);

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

/** 统计当前固定分钟窗口与近 1 小时的请求数，以及触及分钟上限需等待至窗口结束的毫秒数。 */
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
    const minuteWindow = readMinuteWindow(now, log);
    const inLastMinute = minuteWindow.count;
    const inLastHour = log.length;
    const minuteWaitMs =
        timing.maxRequestsPerMinute > 0 &&
        minuteWindow.start > 0 &&
        inLastMinute >= timing.maxRequestsPerMinute
            ? Math.max(0, minuteWindow.start + ONE_MINUTE_MS - now)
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

/** 格式化顶部状态栏限流节奏与配额摘要文案。 */
export function formatPaceLabel(
    currentGapMs: number,
    timing: MissavSavedListTimingOptions
): string {
    const gapMaxMs = computeGapMax(currentGapMs, timing);
    const quota = computeQuotaState(timing);
    const rangeText =
        gapMaxMs > currentGapMs
            ? `${Math.round(currentGapMs / 1000)}–${Math.round(gapMaxMs / 1000)}s`
            : `${(currentGapMs / 1000).toFixed(1)}s`;
    const quotaParts: string[] = [];
    if (timing.maxRequestsPerMinute > 0) {
        quotaParts.push(`本分 ${quota.inLastMinute}/${timing.maxRequestsPerMinute}`);
    }
    if (timing.maxRequestsPerHour > 0) {
        quotaParts.push(`近1时 ${quota.inLastHour}/${timing.maxRequestsPerHour}`);
    }
    return [`串行 · 随机 ${rangeText}`, ...quotaParts].join(' · ');
}

/** 根据当前状态计算降速 / 恢复后的间隔（毫秒）并持久化。 */
export function adjustStoredGap(
    currentGapMs: number,
    timing: MissavSavedListTimingOptions,
    mode: 'escalate' | 'decay'
): number {
    const next =
        mode === 'escalate'
            ? Math.min(timing.maxGapMs, Math.max(timing.baseGapMs, Math.round(currentGapMs * 1.8)))
            : Math.max(timing.baseGapMs, Math.round(currentGapMs * 0.85));
    if (mode === 'escalate' || next < currentGapMs) {
        writeStoredNumber(MSL_GAP_MS_KEY, next);
    }
    return next;
}

/** 检查跨标签冷却 / 配额 / 最小发包间隔，返回下一步动作。 */
export function inspectCrossTabGate(
    nextLaunchAt: number,
    timing: MissavSavedListTimingOptions,
    now: number = Date.now()
):
    | { kind: 'ready' }
    | { kind: 'cooldown'; waitMs: number }
    | { kind: 'hour-exceeded'; reason: string }
    | { kind: 'minute-quota'; waitMs: number }
    | { kind: 'gap'; waitMs: number } {
    const storedCooldown = readStoredNumber(MSL_COOLDOWN_UNTIL_KEY);
    const cooldownRemaining = storedCooldown - now;
    if (cooldownRemaining > 0) return { kind: 'cooldown', waitMs: cooldownRemaining };
    if (storedCooldown > 0) writeStoredNumber(MSL_COOLDOWN_UNTIL_KEY, 0);

    const quota = computeQuotaState(timing, now);
    if (quota.hourExceeded) {
        return {
            kind: 'hour-exceeded',
            reason: `已达每小时安全配额（${quota.inLastHour}/${timing.maxRequestsPerHour} 次），已自动停止以保护账号`
        };
    }
    if (quota.minuteWaitMs > 0) return { kind: 'minute-quota', waitMs: quota.minuteWaitMs };

    const waitMs = Math.max(nextLaunchAt, readStoredNumber(MSL_NEXT_LAUNCH_AT_KEY)) - now;
    if (waitMs > 0) return { kind: 'gap', waitMs };
    return { kind: 'ready' };
}

/** 记录一次真实请求发出并持久化下一次随机发包时刻。 */
export function markRequestLaunched(
    currentGapMs: number,
    timing: MissavSavedListTimingOptions
): number {
    recordRequestTimestamp();
    const gapMaxMs = computeGapMax(currentGapMs, timing);
    const nextLaunchAt = Date.now() + randomBetween(currentGapMs, gapMaxMs);
    writeStoredNumber(MSL_NEXT_LAUNCH_AT_KEY, nextLaunchAt);
    return nextLaunchAt;
}
