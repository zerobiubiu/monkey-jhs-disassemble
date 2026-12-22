import { withExclusiveLock } from '@platform/sync/index';
import type { BatchListChoice, BatchListItem, BatchListJob, BatchListJournalItem, BatchListJournalOperation,
    BatchListRoute, BatchRatingChoice, BatchRatingIntent } from '@types-app/batch-lists';

const KEY_PREFIX = 'jhs:batch-list-journal:';
const RECENT_COMPLETIONS_KEY = 'jhs:batch-list-completed';
type LegacyItem = BatchListItem & Pick<BatchListJournalItem, 'state' | 'error' | 'rating'> & { route?: BatchListRoute };
type LegacyJob = Omit<BatchListJob, 'version' | 'lists' | 'items'> & { version: 1; list: BatchListChoice; items: LegacyItem[] };
type JobMeta = Omit<BatchListJob, 'items'>;
type JournalIndex = { version: 3; legacyDigest?: string; jobs: { id: string; itemIds: string[] }[] };
export type BatchListPauseState = Record<string, { paused: boolean; pauseRevision: number }>;

function storageKey(): string { return KEY_PREFIX + window.location.origin; }
function indexKey(): string { return storageKey() + ':v3:index'; }
function metaKey(id: string): string { return storageKey() + ':v3:job:' + encodeURIComponent(id); }
function itemKey(id: string, videoId: string): string { return metaKey(id) + ':item:' + encodeURIComponent(videoId); }
function pauseKey(): string { return storageKey() + ':v3:pause'; }
function pendingKey(): string { return storageKey() + ':v3:pending'; }

function fingerprint(text: string): string {
    let hash = 2166136261;
    for (let index = 0; index < text.length; index++) {
        hash ^= text.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
    }
    return `${text.length.toString(36)}:${(hash >>> 0).toString(36)}`;
}

function corrupt(): never {
    throw new Error('批量清单恢复日志损坏，已停止写入以保留原始记录');
}

/** 同步 GM 存储可能静默丢弃；每次推进分片前回读，避免索引指向缺失内容。 */
function writeVerified(key: string, value: string): void {
    GM_setValue(key, value);
    if (GM_getValue(key, null) !== value) throw new Error('批量清单预写日志回读不一致，已停止执行');
}

function parseStored(raw: unknown): unknown {
    if (typeof raw !== 'string') return raw;
    try { return JSON.parse(raw); } catch { return corrupt(); }
}

export async function withBatchListJournalLock<T>(work: () => Promise<T>): Promise<T> {
    if (typeof navigator === 'undefined' || !navigator.locks) {
        throw new Error('当前浏览器不支持 Web Locks，无法安全执行可恢复的批量清单操作');
    }
    return withExclusiveLock(storageKey(), work);
}

/** 旧版单键日志：只在迁移读取时使用，保留原格式校验。 */
function readLegacyJobs(): BatchListJob[] {
    if (typeof GM_getValue !== 'function') throw new Error('无法读取批量清单恢复日志');
    const raw: unknown = GM_getValue(storageKey(), null);
    if (raw === null) return [];
    const parsed = parseStored(raw);
    if (!Array.isArray(parsed) || !parsed.every((entry) => isJob(entry) || isLegacyJob(entry)) ||
        new Set(parsed.map((entry: BatchListJob | LegacyJob) => entry.id)).size !== parsed.length) corrupt();
    return parsed.map((entry: BatchListJob | LegacyJob): BatchListJob => {
        if (entry.version === 2) return entry;
        const { list, items, ...job } = entry;
        const converted = items.map(({ route, ...item }) => {
            const ratingDone = !item.rating || ['success', 'superseded'].includes(item.rating.phase);
            return { ...item, ratingsComplete: job.ratingsComplete && ratingDone,
                operations: [{ listId: list.id, state: item.state, error: item.error, ...(route ? { route } : {}) }] };
        });
        // 旧版顶层完成态可能早于逐项评价阶段；迁移时按逐项事实降级，避免升级后误判损坏。
        return { ...job, version: 2, lists: [list], ratingsComplete: converted.every((item) => item.ratingsComplete), items: converted };
    });
}

function readIndex(): JournalIndex | null {
    if (typeof GM_getValue !== 'function') throw new Error('无法读取批量清单恢复日志');
    const raw: unknown = GM_getValue(indexKey(), null);
    if (raw === null || raw === 'null') return null;
    const parsed = parseStored(raw);
    if (!isIndex(parsed)) corrupt();
    return parsed;
}

function readMeta(id: string): JobMeta {
    const raw: unknown = GM_getValue(metaKey(id), null);
    if (raw === null) corrupt();
    const parsed = parseStored(raw);
    if (!isJobMeta(parsed)) corrupt();
    return parsed;
}

function readPauseStateFromStorage(): BatchListPauseState {
    const raw: unknown = GM_getValue(pauseKey(), null);
    if (raw === null || raw === 'null') return {};
    const parsed = parseStored(raw);
    if (!isPauseState(parsed)) corrupt();
    return parsed;
}

export function readBatchListPauseState(): BatchListPauseState {
    const raw: unknown = GM_getValue(pauseKey(), null);
    if (raw !== null && raw !== 'null') return readPauseStateFromStorage();
    const index = readIndex();
    if (!index) {
        return Object.fromEntries(readLegacyJobs().map((job) => [job.id, {
            paused: job.paused ?? false, pauseRevision: job.pauseRevision ?? 0
        }]));
    }
    return Object.fromEntries(index.jobs.map((entry) => {
        const meta = readMeta(entry.id);
        return [entry.id, { paused: meta.paused ?? false, pauseRevision: meta.pauseRevision ?? 0 }];
    }));
}

function readShardedItem(meta: JobMeta, videoId: string): BatchListJournalItem {
    const raw: unknown = GM_getValue(itemKey(meta.id, videoId), null);
    if (raw === null) corrupt();
    const parsed = parseStored(raw);
    if (!isItem(parsed, new Set(meta.lists.map((list) => list.id)), meta.rating)) corrupt();
    return parsed;
}

function readJobFromShards(entry: JournalIndex['jobs'][number], pause: BatchListPauseState): BatchListJob {
    const meta = readMeta(entry.id);
    const items = entry.itemIds.map((videoId) => readShardedItem(meta, videoId));
    const job = { ...meta, items, ratingsComplete: items.every((item) => item.ratingsComplete) } satisfies BatchListJob;
    if (!isJob(job)) corrupt();
    const paused = pause[entry.id];
    if (paused) { job.paused = paused.paused; job.pauseRevision = paused.pauseRevision; }
    return job;
}

/** 待办标记只随登记与结算更新。旧日志没有标记，仍须逐项检查，不能据此丢弃任务。 */
function readPendingStateOrNull(): Record<string, boolean> | null {
    const raw: unknown = GM_getValue(pendingKey(), null);
    if (raw === null) return null;
    const state = parseStored(raw);
    if (!state || typeof state !== 'object' || Array.isArray(state) ||
        !Object.values(state).every((value) => typeof value === 'boolean')) corrupt();
    return state as Record<string, boolean>;
}

function readPendingState(): Record<string, boolean> {
    return readPendingStateOrNull() ?? {};
}

function legacyRaw(): string | null {
    const raw: unknown = GM_getValue(storageKey(), null);
    if (raw === null || raw === undefined) return null;
    return typeof raw === 'string' ? raw : JSON.stringify(raw) ?? null;
}

/** v3 索引记录自身对应的单键快照摘要；不一致说明旧版页面写过单键日志。 */
function legacyMatchesIndex(index: JournalIndex): boolean {
    const raw = legacyRaw();
    if (raw === null) return true;
    return typeof index.legacyDigest === 'string' && index.legacyDigest === fingerprint(raw);
}

function isTerminalOperation(state: BatchListJournalOperation['state']): boolean {
    return state !== 'pending';
}

/** 同一视频同一清单只保留终态；旧页 pause/supersede 不更新时间戳时仍能推进待办。 */
function mergeLegacyOperation(existing: BatchListJournalOperation, incoming: BatchListJournalOperation,
    preferLegacy: boolean): BatchListJournalOperation {
    if (isTerminalOperation(existing.state)) return { ...existing };
    if (isTerminalOperation(incoming.state)) return { ...incoming };
    const base = preferLegacy ? incoming : existing;
    const other = preferLegacy ? existing : incoming;
    const route = base.route ?? other.route;
    return { listId: existing.listId, state: 'pending', error: base.error || other.error,
        ...(route ? { route: { ...route, listIds: [...route.listIds] } } : {}) };
}

function mergeLegacyItem(existing: BatchListJournalItem, incoming: BatchListJournalItem,
    preferLegacy: boolean): BatchListJournalItem {
    const base = preferLegacy ? incoming : existing;
    const other = preferLegacy ? existing : incoming;
    const operations = existing.operations.map((operation) => {
        const old = incoming.operations.find((entry) => entry.listId === operation.listId);
        return old ? mergeLegacyOperation(operation, old, preferLegacy) : { ...operation };
    });
    const existingRatingTerminal = !!existing.rating && ['success', 'superseded'].includes(existing.rating.phase);
    const incomingRatingTerminal = !!incoming.rating && ['success', 'superseded'].includes(incoming.rating.phase);
    const rating = existingRatingTerminal ? existing.rating
        : incomingRatingTerminal ? incoming.rating : base.rating ?? other.rating;
    const merged: BatchListJournalItem = {
        ...base,
        operations,
        ratingsComplete: existing.ratingsComplete || incoming.ratingsComplete,
        error: base.error || other.error
    };
    if (rating) merged.rating = { ...rating };
    else delete merged.rating;
    updateBatchListItemState(merged);
    return merged;
}

/** 合并旧版单键快照与 v3 索引：暂停按修订号、逐项操作保留终态，新任务与已放弃状态不被旧页撤回。 */
function mergeLegacyJob(existing: BatchListJob, incoming: BatchListJob): BatchListJob {
    const preferLegacy = incoming.updatedAt > existing.updatedAt;
    const existingRevision = existing.pauseRevision ?? 0;
    const incomingRevision = incoming.pauseRevision ?? 0;
    let paused: boolean;
    let pauseRevision: number;
    if (incomingRevision > existingRevision) {
        paused = incoming.paused ?? false;
        pauseRevision = incomingRevision;
    } else if (existingRevision > incomingRevision) {
        paused = existing.paused ?? false;
        pauseRevision = existingRevision;
    } else {
        // 同一修订下暂停必然已递增修订；未递增的 false 视为恢复结果，避免旧快照复活暂停。
        // 仅无修订的老日志保留显式暂停，避免从未记录修订的旧页暂停丢失。
        paused = existingRevision === 0
            ? (existing.paused ?? false) || (incoming.paused ?? false)
            : (existing.paused ?? false) && (incoming.paused ?? false);
        pauseRevision = existingRevision;
    }
    const items = existing.items.map((item) => {
        const old = incoming.items.find((entry) => entry.videoId === item.videoId);
        return old ? mergeLegacyItem(item, old, preferLegacy) : { ...item };
    });
    for (const old of incoming.items) {
        if (!items.some((item) => item.videoId === old.videoId)) items.push({ ...old });
    }
    return {
        ...existing,
        createdAt: Math.min(existing.createdAt, incoming.createdAt),
        updatedAt: Math.max(existing.updatedAt, incoming.updatedAt),
        attempts: Math.max(existing.attempts, incoming.attempts),
        retryAt: Math.max(existing.retryAt, incoming.retryAt),
        paused, pauseRevision,
        discarded: !!existing.discarded || !!incoming.discarded,
        ratingsComplete: items.every((item) => item.ratingsComplete),
        items
    };
}

function mergeLegacyJobs(index: JournalIndex, pause: BatchListPauseState): BatchListJob[] {
    const current = index.jobs.map((entry) => readJobFromShards(entry, pause));
    const legacy = readLegacyJobs();
    if (!legacy.length) return current;
    const merged = new Map(current.map((job) => [job.id, job]));
    const completed = new Set(recentCompletions());
    for (const old of legacy) {
        const existing = merged.get(old.id);
        if (!existing) {
            if (!completed.has(old.id)) merged.set(old.id, old);
            continue;
        }
        merged.set(old.id, mergeLegacyJob(existing, old));
    }
    return [...merged.values()];
}

/** 旧页面的 GM 视图可能整批滞后。同源只记最近已结算的随机 ID，不提供任何可执行数据。 */
function recentCompletions(): string[] {
    try {
        const raw = window.localStorage?.getItem(RECENT_COMPLETIONS_KEY);
        if (!raw) return [];
        const ids: unknown = JSON.parse(raw);
        return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
    } catch { return []; }
}

export function readBatchListJobs(scope: 'all' | 'pending' = 'all'): BatchListJob[] {
    const index = readIndex();
    if (index) {
        const pause = readPauseStateFromStorage();
        if (!legacyMatchesIndex(index)) {
            const merged = mergeLegacyJobs(index, pause);
            if (scope === 'all') return merged;
            const state = readPendingState();
            const completed = new Set(recentCompletions());
            return merged.filter((job) => state[job.id] !== false && !completed.has(job.id) && isBatchListJobPending(job));
        }
        if (scope === 'all') return index.jobs.map((entry) => readJobFromShards(entry, pause));
        const state = readPendingState();
        const entries = index.jobs.filter(({ id }) => state[id] !== false);
        if (!entries.length) return [];
        const completed = new Set(recentCompletions());
        return entries.filter(({ id }) => !completed.has(id)).map((entry) => readJobFromShards(entry, pause)).filter(isBatchListJobPending);
    }
    const state = readPendingState();
    // 单键回退点可能仍是执行前快照，不能把已经结算的旧待办重新登记。
    const jobs = readLegacyJobs().filter((job) => state[job.id] !== false || !isBatchListJobPending(job));
    if (scope === 'all' || !jobs.length) return jobs;
    const completed = new Set(recentCompletions());
    return jobs.filter((job) => !completed.has(job.id) && isBatchListJobPending(job));
}

/** 待办恢复热路径：先用待办映射、暂停映射和元数据筛出候选，再只加载命中任务的视频分片。 */
export function readBatchListPendingJobs(match: (meta: Omit<BatchListJob, 'items'>) => boolean): BatchListJob[] {
    const index = readIndex();
    if (!index || !legacyMatchesIndex(index)) return readBatchListJobs('pending').filter((job) => match(job));
    const state = readPendingStateOrNull();
    if (!state) return readBatchListJobs('pending').filter((job) => match(job));
    const completed = new Set(recentCompletions());
    const pause = readPauseStateFromStorage();
    const result: BatchListJob[] = [];
    for (const entry of index.jobs) {
        if (state[entry.id] === false || completed.has(entry.id)) continue;
        const meta = readMeta(entry.id);
        const paused = pause[entry.id];
        const view = paused ? { ...meta, paused: paused.paused, pauseRevision: paused.pauseRevision } : meta;
        if (view.discarded || !match(view)) continue;
        const job = readJobFromShards(entry, pause);
        if (isBatchListJobPending(job)) result.push(job);
    }
    return result;
}

/** 快速判断是否存在待办任务；缺少待办映射时回退到逐项读取。 */
export function hasPendingBatchListJobs(): boolean {
    const index = readIndex();
    if (!index || !legacyMatchesIndex(index)) return readBatchListJobs('pending').length > 0;
    const state = readPendingStateOrNull();
    if (!state) return readBatchListJobs('pending').length > 0;
    const completed = new Set(recentCompletions());
    for (const entry of index.jobs) {
        if (state[entry.id] === false || completed.has(entry.id)) continue;
        if (!readMeta(entry.id).discarded) return true;
    }
    return false;
}

/** 执行前把旧版单键快照与 v3 索引合流并重写索引摘要，避免旧页更新被忽略或重复恢复。 */
export async function reconcileLegacyBatchListJournal(): Promise<boolean> {
    return withBatchListJournalLock(async () => {
        const index = readIndex();
        if (!index || legacyMatchesIndex(index)) return false;
        if (legacyRaw() === null) return false;
        const merged = mergeLegacyJobs(index, readPauseStateFromStorage());
        writeBatchListJobs(merged);
        return true;
    });
}

/** 热路径读取单个视频，不解析整份日志；旧格式仅在首次迁移时回退。 */
export function readBatchListItem(jobId: string, videoId: string): BatchListJournalItem | null {
    if (!readIndex()) {
        const job = readLegacyJobs().find((entry) => entry.id === jobId);
        return job?.items.find((item) => item.videoId === videoId) ?? null;
    }
    const meta = readMeta(jobId);
    return readShardedItem(meta, videoId);
}

export function writeBatchListJobs(jobs: BatchListJob[]): void {
    if (typeof GM_setValue !== 'function') throw new Error('无法保存批量清单恢复日志');
    if (!jobs.every(isJob)) throw new Error('批量清单日志状态不完整，已停止写入');
    // 同一任务不会增加新的关联，已结算的 ID 不因别页回写旧视频分片而重新成为待办。
    const previous = readPendingState();
    const pending = Object.fromEntries(jobs.map((job) => [job.id, previous[job.id] !== false && isBatchListJobPending(job)]));
    const payload = JSON.stringify(jobs);
    // 先作废旧分片索引，再写旧版单键快照：索引失效失败时保留旧索引与旧快照，不把半新状态当成旧页更新。
    writeVerified(indexKey(), 'null');
    // 单键快照是全量重写失败时的回退点；分片或暂停写一半时读取会回退到它。
    writeVerified(storageKey(), payload);
    writeVerified(pauseKey(), JSON.stringify(Object.fromEntries(jobs.map((job) => [job.id, {
        paused: job.paused ?? false, pauseRevision: job.pauseRevision ?? 0
    }]))));
    const index: JournalIndex = { version: 3, legacyDigest: fingerprint(payload), jobs: jobs.map((job) => {
        const { items, ...meta } = job;
        for (const item of items) writeVerified(itemKey(job.id, item.videoId), JSON.stringify(item));
        writeVerified(metaKey(job.id), JSON.stringify(meta));
        return { id: job.id, itemIds: items.map((item) => item.videoId) };
    }) };
    writeVerified(indexKey(), JSON.stringify(index));
    writeVerified(pendingKey(), JSON.stringify(pending));
}

/** 已确认的批次退出恢复范围；部分失败从结算时起退避，不拿任务运行时长抵扣等待。 */
export async function settleBatchListJobs(jobs: readonly BatchListJob[]): Promise<boolean> {
    return withBatchListJournalLock(async () => {
        if (!readIndex()) {
            const legacy = readLegacyJobs();
            if (jobs.some((job) => legacy.some((entry) => entry.id === job.id))) writeBatchListJobs(legacy);
        }
        const completed: string[] = [];
        const now = Date.now();
        for (const job of jobs) {
            if (isBatchListJobPending(job)) {
                const meta = readMeta(job.id);
                meta.retryAt = now + Math.min(300000, 30000 * 2 ** Math.min(meta.attempts - 1, 4));
                writeVerified(metaKey(job.id), JSON.stringify(meta));
            } else {
                completed.push(job.id);
            }
        }
        if (!completed.length) return true;
        // 逐项回执已经写后回读。两种防重标记独立保存，不能把辅助索引故障当成业务失败。
        try {
            window.localStorage?.setItem(RECENT_COMPLETIONS_KEY, JSON.stringify([...recentCompletions(), ...completed].slice(-20)));
        } catch (error) {
            clog.error('[批量清单] 同源完成回执未保存', error);
        }
        try {
            const pending = readPendingState();
            for (const id of completed) pending[id] = false;
            writeVerified(pendingKey(), JSON.stringify(pending));
            return true;
        } catch (error) {
            clog.error('[批量清单] 已完成批次的待办标记未保存', error);
            return false;
        }
    });
}

export function isBatchListItemPending(item: BatchListJournalItem): boolean {
    return !item.ratingsComplete || item.operations.some((operation) => operation.state === 'pending');
}

export function isBatchListJobPending(job: BatchListJob): boolean {
    return !job.discarded && job.items.some(isBatchListItemPending);
}

export function updateBatchListItemState(item: BatchListJournalItem): void {
    item.state = item.operations.some((operation) => operation.state === 'pending') ? 'pending'
        : item.operations.every((operation) => operation.state === 'superseded') ? 'superseded' : 'success';
    if (!isBatchListItemPending(item)) item.error = '';
}

function mergeBatchListItem(previous: BatchListJournalItem, item: BatchListJournalItem): BatchListJournalItem {
    const merged = { ...item, operations: item.operations.map((operation) => {
        const old = previous.operations.find((entry) => entry.listId === operation.listId);
        if (!old) throw new Error('清单恢复记录丢失，已停止执行');
        return old.state === 'superseded' || (old.state === 'success' && operation.state === 'pending')
            ? { ...old } : { ...operation };
    }) };
    if (previous.rating && ['success', 'superseded'].includes(previous.rating.phase)) merged.rating = previous.rating;
    merged.ratingsComplete = previous.ratingsComplete || item.ratingsComplete;
    updateBatchListItemState(merged);
    return merged;
}

/** 合并单视频进度；只写当前任务/当前视频分片，其他 worker 与后续标签页状态以分片为准。 */
export async function persistBatchListProgress(job: BatchListJob, items: readonly BatchListJournalItem[] = []): Promise<void> {
    await withBatchListJournalLock(async () => {
        if (!readIndex()) {
            const legacy = readLegacyJobs();
            if (!legacy.some((entry) => entry.id === job.id)) throw new Error('任务恢复日志丢失，已停止执行');
            writeBatchListJobs(legacy);
        }
        const meta = readMeta(job.id);
        const pause = readPauseStateFromStorage();
        const paused = pause[job.id] ?? { paused: meta.paused ?? false, pauseRevision: meta.pauseRevision ?? 0 };
        for (const item of items) {
            const previous = readShardedItem(meta, item.videoId);
            const merged = mergeBatchListItem(previous, item);
            writeVerified(itemKey(job.id, item.videoId), JSON.stringify(merged));
            syncBatchListItem(item, merged);
        }
        const updated: JobMeta = { ...meta,
            updatedAt: Math.max(meta.updatedAt, job.updatedAt),
            attempts: Math.max(meta.attempts, job.attempts),
            retryAt: Math.max(meta.retryAt, job.retryAt),
            paused: paused.paused,
            pauseRevision: paused.pauseRevision,
            ratingsComplete: meta.ratingsComplete || job.items.every((item) => item.ratingsComplete)
        };
        writeVerified(metaKey(job.id), JSON.stringify(updated));
        job.paused = updated.paused;
        job.pauseRevision = updated.pauseRevision;
        job.ratingsComplete = updated.ratingsComplete;
    });
}

/** 保留执行中的对象身份，评价准备与路由回调不会持有被替换的旧引用。 */
export function syncBatchListItem(item: BatchListJournalItem, stored: BatchListJournalItem): void {
    item.state = stored.state;
    item.error = stored.error;
    item.ratingsComplete = stored.ratingsComplete;
    if (item.rating && stored.rating) Object.assign(item.rating, stored.rating);
    for (const operation of item.operations) {
        const fresh = stored.operations.find((entry) => entry.listId === operation.listId);
        if (fresh) Object.assign(operation, fresh);
    }
}

/** 只放弃指定任务；其他任务仍保留待办资格，后续自动恢复不受影响。 */
export async function discardBatchListJobs(ids: ReadonlySet<string>): Promise<BatchListJob[]> {
    return withBatchListJournalLock(async () => {
        const current = readBatchListJobs();
        const selected = current.filter((job) => ids.has(job.id) && isBatchListJobPending(job));
        if (!selected.length) return [];
        for (const job of selected) {
            job.discarded = true;
            // 运行中的旧页面也会通过暂停标记停止后续请求；该字段对旧版本同样可读。
            job.paused = true;
            job.pauseRevision = (job.pauseRevision ?? 0) + 1;
        }
        writeBatchListJobs(current);
        try {
            window.localStorage?.setItem(RECENT_COMPLETIONS_KEY,
                JSON.stringify([...recentCompletions(), ...selected.map((job) => job.id)].slice(-20)));
        } catch (error) {
            clog.error('[批量清单] 放弃任务的同源回执未保存', error);
        }
        return selected;
    });
}

/** 仅更新暂停指令；较早排队的继续不能清除较新的跨页停止。 */
export async function setBatchListJobsPaused(ids: ReadonlySet<string>, paused: boolean, options: {
    signal?: AbortSignal; expectedRevisions?: ReadonlyMap<string, number>; newIntent?: boolean
} = {}): Promise<BatchListJob[]> {
    return withBatchListJournalLock(async () => {
        const current = readBatchListJobs();
        const selected = current.filter((job) => ids.has(job.id));
        const nextPaused = paused || !!options.signal?.aborted;
        for (const job of selected) {
            if (!nextPaused && options.expectedRevisions && options.expectedRevisions.get(job.id) !== (job.pauseRevision ?? 0)) continue;
            if (nextPaused && !isBatchListJobPending(job)) continue;
            if (nextPaused && (options.newIntent || !job.paused)) job.pauseRevision = (job.pauseRevision ?? 0) + 1;
            job.paused = nextPaused;
        }
        writeBatchListJobs(current);
        return selected;
    });
}

export function isBatchListChoice(value: unknown): value is BatchListChoice {
    if (!value || typeof value !== 'object') return false;
    const choice = value as Partial<BatchListChoice>;
    if (typeof choice.id !== 'string' || !choice.id.trim() || typeof choice.name !== 'string' ||
        !choice.name.trim() || typeof choice.url !== 'string') return false;
    if (choice.members !== undefined && (!Array.isArray(choice.members) || !choice.members.every((member) =>
        member && typeof member.id === 'string' && !!member.id.trim() && typeof member.name === 'string' &&
        !!member.name.trim() && Number.isSafeInteger(member.num) && member.num >= 0))) return false;
    if (choice.group !== undefined) {
        const group = choice.group;
        if (!group || typeof group.base !== 'string' || !group.base.trim() || typeof group.pattern !== 'string' ||
            !Array.isArray(group.excludeNames) || !group.excludeNames.every((name) => typeof name === 'string') ||
            !choice.members?.length) return false;
        try { new RegExp(group.pattern); } catch { return false; }
    }
    return true;
}

function isRoute(value: unknown): value is BatchListRoute {
    if (!value || typeof value !== 'object') return false;
    const route = value as Partial<BatchListRoute>;
    return Array.isArray(route.listIds) && route.listIds.every((id) => typeof id === 'string' && !!id.trim()) &&
        (route.createName === undefined || (typeof route.createName === 'string' && !!route.createName.trim())) &&
        (route.createAttempted === undefined || typeof route.createAttempted === 'boolean') &&
        (route.uncertain === undefined || typeof route.uncertain === 'boolean') &&
        (!route.createAttempted || !!route.createName) && (!route.uncertain || route.listIds.length > 0 || !!route.createName);
}

function hasJobFields(job: Partial<BatchListJob> | Partial<LegacyJob>): boolean {
    return typeof job.id === 'string' && !!job.id && job.origin === window.location.origin &&
        typeof job.desiredChecked === 'boolean' && Number.isFinite(job.createdAt) && Number.isFinite(job.updatedAt) &&
        Number.isFinite(job.retryAt) && Number.isInteger(job.attempts) && (job.attempts ?? -1) >= 0 &&
        typeof job.ratingsComplete === 'boolean' && (job.rating === undefined || isBatchRatingChoice(job.rating)) &&
        (job.paused === undefined || typeof job.paused === 'boolean') &&
        (job.discarded === undefined || typeof job.discarded === 'boolean') &&
        (job.pauseRevision === undefined || (Number.isSafeInteger(job.pauseRevision) && job.pauseRevision >= 0));
}

function hasItemFields(value: unknown, rating: BatchRatingChoice | undefined): value is LegacyItem {
    if (!value || typeof value !== 'object') return false;
    const item = value as Partial<LegacyItem>;
    return typeof item.carNum === 'string' && !!item.carNum.trim() && typeof item.url === 'string' &&
        typeof item.videoId === 'string' && /^[\w-]+$/.test(item.videoId) && item.url.includes('/v/' + item.videoId) &&
        typeof item.error === 'string' && ['pending', 'success', 'superseded'].includes(item.state ?? '') &&
        (item.publishTime === undefined || typeof item.publishTime === 'string') &&
        (item.names === undefined || typeof item.names === 'string') &&
        (rating ? isRatingIntent(item.rating) : item.rating === undefined);
}

function isOperation(value: unknown): value is BatchListJournalOperation {
    if (!value || typeof value !== 'object') return false;
    const operation = value as Partial<BatchListJournalOperation>;
    return typeof operation.listId === 'string' && !!operation.listId.trim() && typeof operation.error === 'string' &&
        ['pending', 'success', 'superseded'].includes(operation.state ?? '') &&
        (operation.route === undefined || isRoute(operation.route));
}

function isItem(value: unknown, ids: Set<string>, rating: BatchRatingChoice | undefined): value is BatchListJournalItem {
    if (!hasItemFields(value, rating)) return false;
    const item = value as Partial<BatchListJournalItem>;
    if (typeof item.ratingsComplete !== 'boolean' || !Array.isArray(item.operations) ||
        item.operations.length !== ids.size || !item.operations.every(isOperation) ||
        new Set(item.operations.map((operation) => operation.listId)).size !== ids.size ||
        !item.operations.every((operation) => ids.has(operation.listId))) return false;
    const state = item.operations.some((operation) => operation.state === 'pending') ? 'pending'
        : item.operations.every((operation) => operation.state === 'superseded') ? 'superseded' : 'success';
    return item.state === state && (!item.ratingsComplete || !rating || ['success', 'superseded'].includes(item.rating!.phase));
}

function isJob(value: unknown): value is BatchListJob {
    if (!value || typeof value !== 'object') return false;
    const job = value as Partial<BatchListJob>;
    if (job.version !== 2 || !hasJobFields(job) || !Array.isArray(job.lists) || !job.lists.length ||
        !job.lists.every(isBatchListChoice) || new Set(job.lists.map((list) => list.id)).size !== job.lists.length ||
        !Array.isArray(job.items) || !job.items.length) return false;
    const ids = new Set(job.lists.map((list) => list.id));
    return new Set(job.items.map((item) => item?.videoId)).size === job.items.length &&
        job.items.every((item) => isItem(item, ids, job.rating)) &&
        job.ratingsComplete === job.items.every((item) => item.ratingsComplete);
}

function isJobMeta(value: unknown): value is JobMeta {
    if (!value || typeof value !== 'object') return false;
    const meta = value as Partial<JobMeta>;
    return meta.version === 2 && hasJobFields(meta) && Array.isArray(meta.lists) && meta.lists.length > 0 &&
        meta.lists.every(isBatchListChoice) && new Set(meta.lists.map((list) => list.id)).size === meta.lists.length;
}

function isIndex(value: unknown): value is JournalIndex {
    if (!value || typeof value !== 'object') return false;
    const index = value as Partial<JournalIndex>;
    if (index.version !== 3 || !Array.isArray(index.jobs) ||
        (index.legacyDigest !== undefined && typeof index.legacyDigest !== 'string')) return false;
    const ids = new Set<string>();
    return index.jobs.every((entry) => entry && typeof entry.id === 'string' && !!entry.id &&
        !ids.has(entry.id) && !!ids.add(entry.id) &&
        Array.isArray(entry.itemIds) && entry.itemIds.length > 0 &&
        entry.itemIds.every((id) => typeof id === 'string' && /^[\w-]+$/.test(id)) &&
        new Set(entry.itemIds).size === entry.itemIds.length);
}

function isPauseState(value: unknown): value is BatchListPauseState {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    return Object.values(value as Record<string, unknown>).every((entry) => {
        if (!entry || typeof entry !== 'object') return false;
        const state = entry as { paused?: unknown; pauseRevision?: unknown };
        return typeof state.paused === 'boolean' &&
            Number.isSafeInteger(state.pauseRevision) && (state.pauseRevision as number) >= 0;
    });
}

function isLegacyJob(value: unknown): value is LegacyJob {
    if (!value || typeof value !== 'object') return false;
    const job = value as Partial<LegacyJob>;
    return job.version === 1 && hasJobFields(job) && isBatchListChoice(job.list) &&
        Array.isArray(job.items) && job.items.length > 0 && new Set(job.items.map((item) => item?.videoId)).size === job.items.length &&
        job.items.every((item) => hasItemFields(item, job.rating) && (item.route === undefined || isRoute(item.route)));
}

export function isBatchRatingChoice(value: unknown): value is BatchRatingChoice {
    if (!value || typeof value !== 'object') return false;
    const rating = value as Partial<BatchRatingChoice>;
    return (rating.kind === 'favorite' || rating.kind === 'watched') && Number.isInteger(rating.score) &&
        (rating.score ?? -1) >= 0 && (rating.score ?? 6) <= 5 && (rating.kind !== 'favorite' || rating.score === 0);
}

function isRatingIntent(value: unknown): value is BatchRatingIntent {
    if (!value || typeof value !== 'object') return false;
    const intent = value as Partial<BatchRatingIntent>;
    return typeof intent.revision === 'string' && !!intent.revision && Number.isSafeInteger(intent.requestedAt) && (intent.requestedAt ?? -1) >= 0 &&
        typeof intent.baseline === 'string' && !!intent.before && typeof intent.before.status === 'string' &&
        typeof intent.before.score === 'number' && Number.isFinite(intent.before.score) &&
        ['pending', 'applying', 'registered', 'success', 'superseded'].includes(intent.phase ?? '');
}
