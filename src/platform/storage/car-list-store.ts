/**
 * `car_list` 分桶存储适配（WS-B）。
 *
 * 小数据（≤ 阈值）继续使用单键 `car_list`，保持旧版/测试与单键原子写入；
 * 超过阈值后自动迁移为固定 32 个按番号哈希分桶 + manifest：
 * - manifest：`car_list__meta` = `{ version: 2, bucketCount, revision, nextSeq, generations }`
 * - 分桶键：`car_list__b<bucket>__g<generation>`，每桶为 `{ seq, record }[]`
 *
 * 写入采用两阶段提交：
 * 1. 每个受影响桶写入新的 generation 键（绝不原地覆盖旧桶，旧代仍可读）；
 * 2. 写后一次性原子切换 manifest 指向新 generation 并推进 revision；
 * 3. 切换成功后再尽力删除被替换的旧 generation 键。
 * 任一阶段失败时旧 manifest 仍指向完整旧桶；写单桶失败保留旧桶。读取发现
 * manifest revision 在读取期间变化会重试，避免跨代混合快照。
 *
 * `seq` 保留插入顺序（迁移时按旧数组下标赋值，新记录递增），`getCarList`
 * 合并全部桶后按 seq 排序，恢复原始列表语义。
 */
import type { CarRecord } from '@platform/storage/car-list-ops';
import { backupValuesEqual } from '@platform/storage/backup-restore';

export const CAR_LIST_LEGACY_KEY = 'car_list';
export const CAR_LIST_CHUNK_META_KEY = 'car_list__meta';
export const CAR_LIST_CHUNK_BUCKET_PREFIX = 'car_list__b';
export const CAR_LIST_CHUNK_THRESHOLD = 1000;
export const CAR_LIST_BUCKET_COUNT = 32;
export const CAR_LIST_CHUNK_VERSION = 2 as const;

export interface CarListBucketEntry {
    seq: number;
    record: CarRecord;
}

export interface CarListChunkMeta {
    version: typeof CAR_LIST_CHUNK_VERSION;
    bucketCount: number;
    /** 每次 manifest 切换递增；读取侧据此检测并发切换并重试。 */
    revision: number;
    /** 下一条新记录可用的顺序号。 */
    nextSeq: number;
    /** 各桶当前 generation；0 表示空桶、无存储键。 */
    generations: number[];
}

export interface CarListStorage {
    getItem(key: string): Promise<unknown>;
    setItem(key: string, value: unknown): Promise<unknown>;
    removeItem?(key: string): Promise<void>;
    keys?(): Promise<string[]>;
}

export type CarListWriteOpen =
    | { mode: 'legacy'; records: CarRecord[] }
    | { mode: 'chunk'; meta: CarListChunkMeta };

export interface CarListBucketUpdate {
    bucket: number;
    entries: CarListBucketEntry[];
}

/** 番号分桶索引：大小写不敏感归一，确保同一番号的不同大小写始终落入同一桶。 */
export function carListBucketIndex(carNum: string): number {
    const normalized = String(carNum ?? '').toLowerCase();
    let hash = 2166136261;
    for (let index = 0; index < normalized.length; index++) {
        hash ^= normalized.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) % CAR_LIST_BUCKET_COUNT;
}

/** 分桶键含 generation，旧 generation 在 manifest 切换前保持可读。 */
export function carListBucketKey(bucketIndex: number, generation: number): string {
    return `${CAR_LIST_CHUNK_BUCKET_PREFIX}${bucketIndex}__g${generation}`;
}

function isRecordObject(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** 校验 manifest；不存在或格式非法（如未发布 v1）返回 null。 */
export async function readCarListChunkMeta(
    forage: CarListStorage
): Promise<CarListChunkMeta | null> {
    const raw = await forage.getItem(CAR_LIST_CHUNK_META_KEY);
    if (!isRecordObject(raw)) return null;
    if (raw.version !== CAR_LIST_CHUNK_VERSION) return null;
    const bucketCount = raw.bucketCount;
    const revision = raw.revision;
    const nextSeq = raw.nextSeq;
    const generations = raw.generations;
    if (!Number.isInteger(bucketCount) || (bucketCount as number) <= 0) return null;
    if (!Number.isInteger(revision) || (revision as number) < 0) return null;
    if (!Number.isInteger(nextSeq) || (nextSeq as number) < 0) return null;
    if (!Array.isArray(generations) || generations.length !== bucketCount) return null;
    if (
        !generations.every(
            (generation) => Number.isInteger(generation) && (generation as number) >= 0
        )
    ) {
        return null;
    }
    return {
        version: CAR_LIST_CHUNK_VERSION,
        bucketCount: bucketCount as number,
        revision: revision as number,
        nextSeq: nextSeq as number,
        generations: (generations as number[]).slice()
    };
}

/** 读取旧单键 `car_list`（仅 legacy 模式使用）。 */
export async function readCarListLegacy(forage: CarListStorage): Promise<CarRecord[]> {
    const legacy = await forage.getItem(CAR_LIST_LEGACY_KEY);
    return Array.isArray(legacy) ? (legacy as CarRecord[]) : [];
}

/**
 * 读取热路径仅确认桶值是数组，不逐个访问 86k 条目字段。
 * 沙箱内逐字段校验 86k 包装对象耗时可达 90–160ms；异常条目由 orderBucketEntries
 * 的快路径校验失败后走安全回退分支处理。
 */
function parseBucketEntries(raw: unknown): CarListBucketEntry[] {
    return Array.isArray(raw) ? (raw as CarListBucketEntry[]) : [];
}

const RAW_APP_DATA_DB_NAME = 'JAV-JHS';
const RAW_APP_DATA_STORE = 'appData';

export interface CarListRawReadDebug {
    attempted: boolean;
    usedFallback: boolean;
    keys: number;
    openMs: number | null;
    readMs: number | null;
    fallbackMs: number | null;
    containsAppData: boolean | string | null;
    error: string | null;
    parseMs: number | null;
    orderMs: number | null;
    attempts: number | null;
    metaReadMs: number | null;
    chunksMs: number | null;
    totalReadMs: number | null;
}

let lastRawReadDebug: CarListRawReadDebug | null = null;
let rawDbPromise: Promise<IDBDatabase> | null = null;
let rawDbFactory: IDBFactory | null = null;

function roundMs(value: number): number {
    return Math.round(value * 100) / 100;
}

function errorMessage(error: unknown): string {
    return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

/** 最近一次原始 IDB 批量读取的诊断状态（供存储 IO 诊断输出）。 */
export function readCarListRawReadDebug(): CarListRawReadDebug | null {
    return lastRawReadDebug ? { ...lastRawReadDebug } : null;
}

/** 在回退 localforage 读取后补充记录回退耗时。 */
function recordRawReadFallback(fallbackMs: number): void {
    if (!lastRawReadDebug) return;
    lastRawReadDebug.usedFallback = true;
    lastRawReadDebug.fallbackMs = roundMs(fallbackMs);
}

function patchRawReadDebug(patch: Partial<CarListRawReadDebug>): void {
    if (lastRawReadDebug) Object.assign(lastRawReadDebug, patch);
}

function resetRawDbConnection(): void {
    const pending = rawDbPromise;
    rawDbPromise = null;
    rawDbFactory = null;
    if (pending) {
        void pending
            .then((db) => {
                try {
                    db.close();
                } catch {
                    /* ignore */
                }
            })
            .catch(() => undefined);
    }
}

function openRawAppDataDb(): Promise<IDBDatabase> {
    const factory = indexedDB;
    if (rawDbFactory !== factory) {
        resetRawDbConnection();
        rawDbFactory = factory;
    }
    if (rawDbPromise) return rawDbPromise;
    const promise = new Promise<IDBDatabase>((resolve, reject) => {
        const request = factory.open(RAW_APP_DATA_DB_NAME);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () =>
            reject(request.error ?? new Error('打开 car_list 数据库失败'));
        request.onblocked = () => reject(new Error('打开 car_list 数据库被阻塞'));
    });
    rawDbPromise = promise;
    void promise
        .then((db) => {
            db.onversionchange = () => {
                try {
                    db.close();
                } catch {
                    /* ignore */
                }
                if (rawDbPromise === promise) rawDbPromise = null;
            };
        })
        .catch(() => {
            if (rawDbPromise === promise) rawDbPromise = null;
        });
    return promise;
}

/**
 * 生产浏览器中单事务批量读取 `JAV-JHS/appData` 的多个键。
 * 复用 module 级 IDB 连接避免每次读取重新 open；不再用 `objectStoreNames.contains`
 * 预检（在部分沙箱代理对象上可能不可用），直接发起事务并记录真实错误。
 * 返回 null 表示环境不支持/读取失败，由调用方回退 localforage 路径。
 */
async function readRawAppDataMany(keys: readonly string[]): Promise<unknown[] | null> {
    const debug: CarListRawReadDebug = {
        attempted: false,
        usedFallback: false,
        keys: keys.length,
        openMs: null,
        readMs: null,
        fallbackMs: null,
        containsAppData: null,
        error: null,
        parseMs: null,
        orderMs: null,
        attempts: null,
        metaReadMs: null,
        chunksMs: null,
        totalReadMs: null
    };
    if (typeof indexedDB === 'undefined' || keys.length === 0) {
        debug.error =
            typeof indexedDB === 'undefined' ? 'indexedDB unavailable' : 'no keys';
        lastRawReadDebug = debug;
        return null;
    }
    debug.attempted = true;
    try {
        const openStart = performance.now();
        const db = await openRawAppDataDb();
        debug.openMs = roundMs(performance.now() - openStart);
        try {
            debug.containsAppData = db.objectStoreNames.contains(RAW_APP_DATA_STORE);
        } catch (error) {
            debug.containsAppData = `error: ${errorMessage(error)}`;
        }
        const readStart = performance.now();
        const transaction = db.transaction(RAW_APP_DATA_STORE, 'readonly');
        const store = transaction.objectStore(RAW_APP_DATA_STORE);
        const valuesPromise = Promise.all(
            keys.map(
                (key) =>
                    new Promise<unknown>((resolve, reject) => {
                        const request = store.get(key);
                        request.onsuccess = () => resolve(request.result);
                        request.onerror = () =>
                            reject(request.error ?? new Error('读取 car_list 分桶失败'));
                    })
            )
        );
        const done = new Promise<void>((resolve, reject) => {
            transaction.oncomplete = () => resolve();
            transaction.onerror = () =>
                reject(transaction.error ?? new Error('car_list 分桶事务失败'));
            transaction.onabort = () =>
                reject(transaction.error ?? new Error('car_list 分桶事务中止'));
        });
        const [values] = await Promise.all([valuesPromise, done]);
        debug.readMs = roundMs(performance.now() - readStart);
        return values;
    } catch (error) {
        debug.error = errorMessage(error);
        debug.usedFallback = true;
        resetRawDbConnection();
        return null;
    } finally {
        lastRawReadDebug = debug;
    }
}

async function readBucketEntriesByMeta(
    forage: CarListStorage,
    meta: CarListChunkMeta,
    bucketIndex: number
): Promise<CarListBucketEntry[]> {
    const generation = meta.generations[bucketIndex] ?? 0;
    if (generation <= 0) return [];
    const raw = await forage.getItem(carListBucketKey(bucketIndex, generation));
    return parseBucketEntries(raw);
}

/** 按 manifest 读取单个桶的原始条目（写路径在 Web Lock 内使用，无需重试）。 */
export async function readCarListBucketEntries(
    forage: CarListStorage,
    meta: CarListChunkMeta,
    bucketIndex: number
): Promise<CarListBucketEntry[]> {
    return readBucketEntriesByMeta(forage, meta, bucketIndex);
}

export function carListEntriesToRecords(entries: readonly CarListBucketEntry[]): CarRecord[] {
    return entries.map((entry) => entry.record);
}

/**
 * 将记录数组转回带顺序号的条目数组：
 * - 已有记录按对象引用沿用原 seq（更新/清状态就地改字段不影响顺序）；
 * - 新记录优先使用 `assignedSeqs`（批量保存按输入顺序统一分配），否则从 nextSeq 递增。
 */
export function buildCarListBucketEntries(
    records: readonly CarRecord[],
    existing: readonly CarListBucketEntry[],
    nextSeq: number,
    assignedSeqs?: ReadonlyMap<CarRecord, number>
): { entries: CarListBucketEntry[]; nextSeq: number } {
    const seqByRecord = new Map<CarRecord, number>();
    for (const entry of existing) seqByRecord.set(entry.record, entry.seq);
    let next = nextSeq;
    const entries = records.map((record) => {
        let seq = seqByRecord.get(record);
        if (seq === undefined) seq = assignedSeqs?.get(record);
        if (seq === undefined) {
            seq = next;
            next++;
        }
        return { seq, record };
    });
    return { entries, nextSeq: next };
}

function orderBucketEntries(
    buckets: readonly CarListBucketEntry[][],
    nextSeq: number
): CarRecord[] {
    let total = 0;
    for (const bucket of buckets) total += bucket.length;
    if (total === 0) return [];

    // seq 为唯一递增整数：按 nextSeq 线性落位即可还原顺序，避免 8 万条 O(n log n) 排序。
    // 快路径每条目只读 entry.seq / entry.record 一次并减少条件判断（沙箱跨边界属性访问较贵）；
    // 若出现非法/重复/越界 seq 导致数量不符或抛错，则回退到带完整校验的排序路径。
    const useSeqIndex =
        Number.isInteger(nextSeq) &&
        nextSeq >= total &&
        nextSeq <= Math.max(total * 4, total + 10000) &&
        nextSeq <= 1_000_000;
    if (useSeqIndex) {
        try {
            const ordered = new Array<CarRecord | undefined>(nextSeq);
            for (const bucket of buckets) {
                for (let index = 0; index < bucket.length; index++) {
                    const entry = bucket[index];
                    ordered[entry.seq] = entry.record;
                }
            }
            const records = new Array<CarRecord>(total);
            let output = 0;
            for (let seq = 0; seq < nextSeq; seq++) {
                const record = ordered[seq];
                if (record !== undefined) {
                    records[output] = record;
                    output++;
                }
            }
            if (output === total) return records;
        } catch {
            /* 异常条目回退安全排序路径 */
        }
    }

    const entries: CarListBucketEntry[] = [];
    for (const bucket of buckets) {
        for (const entry of bucket) {
            if (
                isRecordObject(entry) &&
                typeof entry.seq === 'number' &&
                Number.isInteger(entry.seq) &&
                isRecordObject(entry.record)
            ) {
                entries.push(entry);
            }
        }
    }
    return entries
        .slice()
        .sort((left, right) => left.seq - right.seq)
        .map((entry) => entry.record as CarRecord);
}

/** 按给定 manifest 读取全部桶并按 seq 还原顺序（写路径/锁内可直接调用）。 */
export async function readCarListChunks(
    forage: CarListStorage,
    meta: CarListChunkMeta
): Promise<CarRecord[]> {
    const activeBuckets: Array<{ index: number; key: string }> = [];
    for (let index = 0; index < meta.bucketCount; index++) {
        const generation = meta.generations[index] ?? 0;
        if (generation > 0) {
            activeBuckets.push({ index, key: carListBucketKey(index, generation) });
        }
    }
    if (activeBuckets.length === 0) return [];
    const rawValues = await readRawAppDataMany(activeBuckets.map((item) => item.key));
    let values: unknown[];
    if (rawValues) {
        values = rawValues;
    } else {
        const fallbackStart = performance.now();
        values = await Promise.all(activeBuckets.map((item) => forage.getItem(item.key)));
        recordRawReadFallback(performance.now() - fallbackStart);
    }
    const parseStart = performance.now();
    const buckets = values.map((value) => parseBucketEntries(value));
    const parseDone = performance.now();
    const ordered = orderBucketEntries(buckets, meta.nextSeq);
    patchRawReadDebug({
        parseMs: roundMs(parseDone - parseStart),
        orderMs: roundMs(performance.now() - parseDone)
    });
    return ordered;
}

const READ_RETRY_LIMIT = 3;

/**
 * 读取完整清单：manifest 优先（迁移切 manifest 后旧单键残留也不得覆盖新数据），
 * 读取期间 manifest revision 变化则重试，避免拼出新旧混合快照。
 */
export async function readCarListAll(forage: CarListStorage): Promise<CarRecord[]> {
    const readAllStart = performance.now();
    let attempts = 0;
    let metaReadMs = 0;
    let chunksMs = 0;
    for (let attempt = 0; attempt < READ_RETRY_LIMIT; attempt++) {
        attempts++;
        const metaStart = performance.now();
        const meta = await readCarListChunkMeta(forage);
        metaReadMs += performance.now() - metaStart;
        if (!meta) {
            const legacy = await readCarListLegacy(forage);
            // 若读取旧单键期间另一标签页完成迁移并写入 manifest，则重试读分桶，
            // 避免返回空/过期 legacy 快照。
            const metaAfterStart = performance.now();
            const metaAfter = await readCarListChunkMeta(forage);
            metaReadMs += performance.now() - metaAfterStart;
            if (!metaAfter) {
                patchRawReadDebug({
                    attempts,
                    metaReadMs: roundMs(metaReadMs),
                    chunksMs: roundMs(chunksMs),
                    totalReadMs: roundMs(performance.now() - readAllStart)
                });
                return legacy;
            }
            continue;
        }
        const chunksStart = performance.now();
        const records = await readCarListChunks(forage, meta);
        chunksMs += performance.now() - chunksStart;
        const metaAfterStart = performance.now();
        const metaAfter = await readCarListChunkMeta(forage);
        metaReadMs += performance.now() - metaAfterStart;
        if (metaAfter && metaAfter.revision === meta.revision) {
            patchRawReadDebug({
                attempts,
                metaReadMs: roundMs(metaReadMs),
                chunksMs: roundMs(chunksMs),
                totalReadMs: roundMs(performance.now() - readAllStart)
            });
            return records;
        }
        if (!metaAfter) {
            patchRawReadDebug({
                attempts,
                metaReadMs: roundMs(metaReadMs),
                chunksMs: roundMs(chunksMs),
                totalReadMs: roundMs(performance.now() - readAllStart)
            });
            return readCarListLegacy(forage);
        }
    }
    patchRawReadDebug({
        attempts,
        metaReadMs: roundMs(metaReadMs),
        chunksMs: roundMs(chunksMs),
        totalReadMs: roundMs(performance.now() - readAllStart)
    });
    throw new Error('car_list 在读取期间持续发生并发切换，请稍后重试');
}

/** 读路径按番号定位桶数据（用于 getCar 单桶查询），revision 变化时重试。 */
export async function readCarListBucket(
    forage: CarListStorage,
    bucketIndex: number
): Promise<CarRecord[]> {
    for (let attempt = 0; attempt < READ_RETRY_LIMIT; attempt++) {
        const meta = await readCarListChunkMeta(forage);
        if (!meta) return [];
        const entries = await readBucketEntriesByMeta(forage, meta, bucketIndex);
        const metaAfter = await readCarListChunkMeta(forage);
        if (metaAfter && metaAfter.revision === meta.revision) {
            return entries.map((entry) => entry.record);
        }
        if (!metaAfter) return [];
    }
    throw new Error('car_list 在读取期间持续发生并发切换，请稍后重试');
}

/** 提交后的清理：后端拒绝或抛错只留下可忽略旧键/孤儿桶，不影响已提交结果。 */
async function tryRemoveKey(forage: CarListStorage, key: string): Promise<boolean> {
    if (typeof forage.removeItem !== 'function') return false;
    try {
        await forage.removeItem(key);
        return true;
    } catch {
        return false;
    }
}

/**
 * 写路径打开清单：manifest 优先；无 manifest 时读旧单键（空库返回空列表，
 * 由后续写入按阈值决定单键或迁移分桶）。
 */
export async function openCarListForWrite(forage: CarListStorage): Promise<CarListWriteOpen> {
    const meta = await readCarListChunkMeta(forage);
    if (meta) return { mode: 'chunk', meta };
    return { mode: 'legacy', records: await readCarListLegacy(forage) };
}

/**
 * 两阶段提交分桶更新：
 * 先写所有受影响桶的新 generation 键，再单键原子切换 manifest；
 * 切换成功后才尽力清理被替换的旧 generation 键（清理失败仅留下忽略的孤儿键）。
 */
export async function commitCarListChunkUpdates(
    forage: CarListStorage,
    meta: CarListChunkMeta,
    updates: readonly CarListBucketUpdate[],
    nextSeq: number
): Promise<CarListChunkMeta> {
    if (updates.length === 0) return meta;
    const generations = meta.generations.slice();
    const written: Array<{ key: string; oldKey: string | null }> = [];
    for (const update of updates) {
        const oldGeneration = generations[update.bucket] ?? 0;
        const newGeneration = oldGeneration + 1;
        const key = carListBucketKey(update.bucket, newGeneration);
        await forage.setItem(key, update.entries);
        written.push({
            key,
            oldKey:
                oldGeneration > 0 ? carListBucketKey(update.bucket, oldGeneration) : null
        });
        generations[update.bucket] = newGeneration;
    }
    const nextMeta: CarListChunkMeta = {
        version: CAR_LIST_CHUNK_VERSION,
        bucketCount: meta.bucketCount,
        revision: meta.revision + 1,
        nextSeq,
        generations
    };
    await forage.setItem(CAR_LIST_CHUNK_META_KEY, nextMeta);
    for (const item of written) {
        if (!item.oldKey) continue;
        await tryRemoveKey(forage, item.oldKey);
    }
    return nextMeta;
}

/**
 * 将完整清单落盘：未超阈值写回旧单键；超过阈值时迁移为分桶并校验后切 manifest。
 */
export async function persistLegacyOrConvert(
    forage: CarListStorage,
    records: CarRecord[]
): Promise<void> {
    if (records.length <= CAR_LIST_CHUNK_THRESHOLD) {
        await forage.setItem(CAR_LIST_LEGACY_KEY, records);
        return;
    }
    await convertLegacyToChunks(forage, records);
}

/** 迁移旧整表到分桶：写 gen1 桶 → 回读校验 → 写 manifest → 尝试删除旧键。 */
export async function convertLegacyToChunks(
    forage: CarListStorage,
    records: CarRecord[]
): Promise<void> {
    const entriesByBucket: CarListBucketEntry[][] = Array.from(
        { length: CAR_LIST_BUCKET_COUNT },
        () => []
    );
    records.forEach((record, index) => {
        entriesByBucket[carListBucketIndex(record.carNum)].push({ seq: index, record });
    });
    const generations = Array.from({ length: CAR_LIST_BUCKET_COUNT }, () => 0);
    const written: Array<{ bucket: number; entries: CarListBucketEntry[]; key: string }> = [];
    for (let bucket = 0; bucket < CAR_LIST_BUCKET_COUNT; bucket++) {
        const entries = entriesByBucket[bucket];
        if (entries.length === 0) continue;
        const key = carListBucketKey(bucket, 1);
        await forage.setItem(key, entries);
        written.push({ bucket, entries, key });
        generations[bucket] = 1;
    }
    // 回读校验：确认每个已写桶与内存分组完全一致后再切 manifest，失败保留旧键。
    for (const item of written) {
        const actual = await forage.getItem(item.key);
        if (!backupValuesEqual(actual, item.entries)) {
            throw new Error(
                `car_list 分桶迁移校验失败：桶 ${item.bucket} 与预期不一致，已保留旧数据`
            );
        }
    }
    const meta: CarListChunkMeta = {
        version: CAR_LIST_CHUNK_VERSION,
        bucketCount: CAR_LIST_BUCKET_COUNT,
        revision: 1,
        nextSeq: records.length,
        generations
    };
    await forage.setItem(CAR_LIST_CHUNK_META_KEY, meta);
    // 只有后端支持 removeItem 才删除旧键；不支持的测试后端保留旧键也无妨，
    // manifest 优先判定保证旧键不会覆盖新分桶。清理失败不得让已提交迁移被误判失败。
    await tryRemoveKey(forage, CAR_LIST_LEGACY_KEY);
}

/** 清理所有分桶与 manifest（导入旧备份前/需要回退旧键时使用）。 */
export async function clearCarListChunkStorage(forage: CarListStorage): Promise<void> {
    const meta = await readCarListChunkMeta(forage);
    if (!meta) return;
    const keys = new Set<string>([CAR_LIST_CHUNK_META_KEY]);
    for (let bucket = 0; bucket < meta.bucketCount; bucket++) {
        const generation = meta.generations[bucket] ?? 0;
        if (generation > 0) keys.add(carListBucketKey(bucket, generation));
    }
    if (typeof forage.keys === 'function') {
        for (const key of await forage.keys()) {
            if (isCarListChunkKey(key)) keys.add(key);
        }
    }
    const hasRemove = typeof forage.removeItem === 'function';
    // 先移除 manifest：这是切换读取路径的关键步骤，失败必须上抛；此后读取立即回退
    // 到当前 legacy 键（导入场景已写入新 car_list），旧桶清理失败只剩孤儿键，best-effort。
    if (hasRemove) await forage.removeItem?.(CAR_LIST_CHUNK_META_KEY);
    else await forage.setItem(CAR_LIST_CHUNK_META_KEY, null);
    for (const key of keys) {
        if (key === CAR_LIST_CHUNK_META_KEY) continue;
        try {
            if (hasRemove) await forage.removeItem?.(key);
            else await forage.setItem(key, null);
        } catch {
            /* 旧桶清理失败不影响已回退的读取路径 */
        }
    }
}

/** 判断是否为分桶内部键（manifest 或分桶 generation 键）。 */
export function isCarListChunkKey(key: string): boolean {
    return key === CAR_LIST_CHUNK_META_KEY || key.startsWith(CAR_LIST_CHUNK_BUCKET_PREFIX);
}
