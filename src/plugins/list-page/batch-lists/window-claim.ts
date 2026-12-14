/**
 * 恢复结果窗的跨标签页占位。
 *
 * 执行锁在结果窗关闭前释放；如果只靠每标签页的 `isBatchListDialogOpen`，另一个标签页的
 * 自动恢复会在锁释放后再次打开同一任务。这里用带心跳的 GM 标记维持窗口单例，
 * 崩溃的标签页由 TTL 自动过期，不让标记永久阻塞恢复。
 */
const KEY_PREFIX = 'jhs:batch-list-recovery-window:';
const TTL_MS = 120_000;
const HEARTBEAT_MS = 20_000;

interface ClaimRecord { token: string; at: number }

function storageKey(): string { return KEY_PREFIX + window.location.origin; }

function readClaim(): ClaimRecord | null {
    if (typeof GM_getValue !== 'function') return null;
    const raw: unknown = GM_getValue(storageKey(), null);
    if (typeof raw !== 'string' || raw === 'null') return null;
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return null;
        const record = parsed as Partial<ClaimRecord>;
        return typeof record.token === 'string' && record.token &&
            Number.isFinite(record.at) && Date.now() - (record.at as number) < TTL_MS
            ? { token: record.token, at: record.at as number } : null;
    } catch {
        return null;
    }
}

export function hasActiveRecoveryWindow(): boolean {
    return readClaim() !== null;
}

/** 取得结果窗占位；另一个标签页已持有或存储不可用时返回 null。 */
export function claimRecoveryWindow(): { release: () => void } | null {
    if (hasActiveRecoveryWindow()) return null;
    if (typeof GM_setValue !== 'function') return { release: () => undefined };
    const token = crypto.randomUUID();
    const write = (): void => {
        try { GM_setValue(storageKey(), JSON.stringify({ token, at: Date.now() } satisfies ClaimRecord)); } catch { /* 标记失败仍允许窗口工作 */ }
    };
    write();
    const timer = setInterval(write, HEARTBEAT_MS);
    return {
        release: () => {
            clearInterval(timer);
            try {
                const raw: unknown = GM_getValue(storageKey(), null);
                if (typeof raw !== 'string') return;
                const parsed: unknown = JSON.parse(raw);
                if (parsed && typeof parsed === 'object' && (parsed as Partial<ClaimRecord>).token === token) {
                    GM_setValue(storageKey(), 'null');
                }
            } catch { /* 已损坏或已过期，不影响关闭 */ }
        }
    };
}
