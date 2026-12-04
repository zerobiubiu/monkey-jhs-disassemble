/**
 * MissAV 端本地 IndexedDB 数据层。
 *
 * 来源：archetype/missavStatusTag.user.js L156-273（openLocalDB/upsertLocalCars/queryLocalCars）。
 *
 * 独立于 jhs 的 JAV-JHS/appData，使用独立的数据库 MissAV-CarStatus/cars，
 * 以 carNum 为主键存储最新状态。此数据可通过设置面板的导出功能生成 JSON，
 * 再由 jhs 的 WebDav 备份链路上传（与 vlt-panel 模式一致）。
 */

import { normalizeCarNum } from '../../core/domain/car-num';
import { withExclusiveLock } from '../../core/sync';

import {
    MISSAV_DB_META_STORE,
    MISSAV_DB_NAME,
    MISSAV_DB_SAVED_STORE,
    MISSAV_DB_STORE,
    MISSAV_DB_VERSION,
    MISSAV_DB_VLT_CARS_STORE,
    MISSAV_SYNC_LOCK_NAME,
    MISSAV_SYNC_META_KEY,
    STATUS_LIST,
    type CarStatusSyncKind,
    type CarStatusSyncMeta
} from './car-status-config';
import { buildJavdbUrl } from './car-status-columnar';

/**
 * 打开本地 IndexedDB（不存在则创建，版本 MISSAV_DB_VERSION）。
 * 统一 opener：同时创建 cars 与 sync_meta 仓库（sync_meta 仅在升级时创建）。
 * 来源：missavStatusTag.user.js L156-173。
 * @returns IDBDatabase 实例
 */
export function openLocalDB(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(MISSAV_DB_NAME, MISSAV_DB_VERSION);
        request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
            const db = (event.target as IDBOpenDBRequest).result;
            if (!db.objectStoreNames.contains(MISSAV_DB_STORE)) {
                db.createObjectStore(MISSAV_DB_STORE, { keyPath: 'carNum' });
            }
            if (!db.objectStoreNames.contains(MISSAV_DB_META_STORE)) {
                db.createObjectStore(MISSAV_DB_META_STORE, { keyPath: 'key' });
            }
            if (!db.objectStoreNames.contains(MISSAV_DB_VLT_CARS_STORE)) {
                db.createObjectStore(MISSAV_DB_VLT_CARS_STORE, { keyPath: 'carNum' });
            }
            if (!db.objectStoreNames.contains(MISSAV_DB_SAVED_STORE)) {
                db.createObjectStore(MISSAV_DB_SAVED_STORE, { keyPath: 'slug' });
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('数据库被阻塞，请关闭其他标签页后刷新'));
    });
}



/**
 * 从本地 IndexedDB 批量查询番号对应的记录。
 * 来源：missavStatusTag.user.js L237-273 queryLocalCars。
 * @param carNums 番号数组
 * @returns carNum → {status, url} 映射
 */
export async function queryLocalCars(
    carNums: string[]
): Promise<Map<string, { status: string; url: string }>> {
    if (!carNums || carNums.length === 0) return new Map();
    const db = await openLocalDB();
    try {
        return await new Promise<Map<string, { status: string; url: string }>>((resolve) => {
            const tx = db.transaction(MISSAV_DB_STORE, 'readonly');
            const store = tx.objectStore(MISSAV_DB_STORE);
            const result = new Map<string, { status: string; url: string }>();
            let pending = carNums.length;

            if (pending === 0) {
                resolve(result);
                return;
            }

            for (const cn of carNums) {
                const req = store.get(cn);
                req.onsuccess = () => {
                    if (req.result) {
                        result.set(cn, {
                            status: req.result.status,
                            url: req.result.url
                        });
                    }
                    pending--;
                    if (pending === 0) resolve(result);
                };
                req.onerror = () => {
                    pending--;
                    if (pending === 0) resolve(result);
                };
            }
        });
    } finally {
        db.close();
    }
}

/**
 * 从本地 IndexedDB 批量删除番号记录。
 * @param carNums 待删除的番号数组
 */
export async function deleteLocalCars(carNums: string[]): Promise<void> {
    if (!carNums || carNums.length === 0) return;
    const db = await openLocalDB();
    try {
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(MISSAV_DB_STORE, 'readwrite');
            const store = tx.objectStore(MISSAV_DB_STORE);
            for (const cn of carNums) {
                // 主键统一为大写（upsert 走 normalizeLocalRecord）；删除必须同口径，
                // 否则小写番号永远删不掉且已标记修订号、不再重试（doc/81 P1-16）。
                const key = normalizeCarNum(cn, 'upper');
                if (key) store.delete(key);
            }
            tx.oncomplete = () => resolve();
            // 删除事务失败必须上抛：否则消费侧会推进修订号、失败记录永不重试（复检 r2 P2）
            tx.onerror = () => reject(tx.error ?? new Error('删除本地番号记录失败'));
        });
    } finally {
        db.close();
    }
}

/**
 * 导出本地 IndexedDB 全量数据为 JSON（供 WebDav 备份用）。
 * @returns 行式记录数组 [{carNum, status, url}]
 */
export async function exportLocalDB(): Promise<
    Array<{ carNum: string; status: string; url: string }>
> {
    const db = await openLocalDB();
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(MISSAV_DB_STORE, 'readonly');
            const store = tx.objectStore(MISSAV_DB_STORE);
            const result: Array<{ carNum: string; status: string; url: string }> = [];
            const req = store.openCursor();
            req.onsuccess = (event: Event) => {
                const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
                if (cursor) {
                    result.push({
                        carNum: cursor.value.carNum,
                        status: cursor.value.status,
                        url: cursor.value.url
                    });
                    cursor.continue();
                } else {
                    resolve(result);
                }
            };
            req.onerror = () => reject(req.error);
        });
    } finally {
        db.close();
    }
}





/** 控制字符判定（由字符码构造，避免正则字面量触发 no-control-regex）。 */
const CONTROL_CHAR_REGEX = new RegExp(`[\\u0000-\\u001f\\u007f]`);

const JAVDB_BASE_URL = 'https://javdb.com';
const JAVDB_HOSTNAME = 'javdb.com';

/** 本地车辆状态记录。 */
export interface LocalCarStatusRecord {
    carNum: string;
    status: string;
    url_path: string;
}

/** 已存储的车辆状态记录（含完整 url）。 */
export interface StoredCarStatusRecord {
    carNum: string;
    status: string;
    url: string;
    updateDate?: string;
}

/**
 * 将内部/导入的 URL 统一为安全的 url_path。
 * 拒绝 javascript/data/外部主机等危险或无法回放的值，避免静默回退到首页造成数据损坏。
 */
export function normalizeJavdbUrlPath(value: unknown): string {
    if (typeof value !== 'string') throw new Error('车辆记录链接必须是字符串');
    const raw = value.trim();
    if (!raw || CONTROL_CHAR_REGEX.test(raw)) {
        throw new Error('车辆记录链接为空或包含控制字符');
    }
    let candidate: URL;
    try {
        if (/^https?:\/\//i.test(raw)) {
            candidate = new URL(raw);
        } else if (raw.startsWith('/')) {
            if (raw.startsWith('//')) throw new Error('不允许协议相对链接');
            candidate = new URL(raw, JAVDB_BASE_URL);
        } else {
            if (/^[a-z][a-z\d+.-]*:/i.test(raw)) throw new Error('不允许非 HTTPS 链接');
            candidate = new URL(`/v/${raw}`, JAVDB_BASE_URL);
            if (!candidate.pathname.startsWith('/v/')) throw new Error('车辆短码路径无效');
        }
    } catch (error) {
        // eslint-disable-next-line preserve-caught-error -- ES2020 target 不支持 Error cause
        throw new Error(`车辆记录链接无效：${error instanceof Error ? error.message : String(error)}`);
    }
    if (candidate.protocol !== 'https:' || candidate.hostname !== JAVDB_HOSTNAME) {
        throw new Error('车辆记录链接必须指向 https://javdb.com');
    }
    if (candidate.pathname === '/') throw new Error('车辆记录链接路径为空');
    const suffix = candidate.pathname.startsWith('/v/')
        ? candidate.pathname.slice('/v/'.length)
        : candidate.pathname;
    if (!suffix) throw new Error('车辆记录链接路径为空');
    return `${suffix}${candidate.search}${candidate.hash}`;
}

/** 校验并归一化单条记录。 */
export function normalizeLocalRecord(record: LocalCarStatusRecord): LocalCarStatusRecord {
    if (record === null || typeof record !== 'object') throw new Error('车辆记录格式无效');
    if (typeof record.carNum !== 'string' || record.carNum.trim() === '') {
        throw new Error('车辆记录番号为空');
    }
    if (
        typeof record.status !== 'string' ||
        !STATUS_LIST.includes(record.status.trim() as (typeof STATUS_LIST)[number])
    ) {
        throw new Error(`车辆记录状态无效：${String(record.status)}`);
    }
    return {
        carNum: normalizeCarNum(record.carNum, 'upper'),
        status: record.status.trim(),
        url_path: normalizeJavdbUrlPath(record.url_path)
    };
}



/** 修订号门控：旧/重复载荷不可应用；同修订号下增量优先于全量。 */
function canApplyRevision(
    incomingRevision: number,
    incomingKind: CarStatusSyncKind,
    current: CarStatusSyncMeta | null
): boolean {
    if (!Number.isInteger(incomingRevision) || incomingRevision < 0) return false;
    if (!current) return true;
    if (incomingRevision < current.revision) return false;
    if (incomingRevision === current.revision && incomingKind === 'full') return false;
    return true;
}

async function readAppliedRevision(): Promise<CarStatusSyncMeta | null> {
    const db = await openLocalDB();
    try {
        return await new Promise<CarStatusSyncMeta | null>((resolve, reject) => {
            const tx = db.transaction(MISSAV_DB_META_STORE, 'readonly');
            const request = tx.objectStore(MISSAV_DB_META_STORE).get(MISSAV_SYNC_META_KEY);
            request.onsuccess = () => {
                const value = request.result as Partial<CarStatusSyncMeta> | undefined;
                if (
                    value &&
                    value.key === MISSAV_SYNC_META_KEY &&
                    typeof value.revision === 'number' &&
                    Number.isInteger(value.revision) &&
                    value.revision >= 0 &&
                    (value.kind === 'full' || value.kind === 'delta')
                ) {
                    resolve(value as CarStatusSyncMeta);
                } else {
                    resolve(null);
                }
            };
            request.onerror = () => reject(request.error || new Error('读取同步修订号失败'));
            tx.onerror = () => reject(tx.error || new Error('读取同步元数据事务失败'));
        });
    } finally {
        db.close();
    }
}

async function writeAppliedRevision(meta: CarStatusSyncMeta): Promise<void> {
    const db = await openLocalDB();
    try {
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(MISSAV_DB_META_STORE, 'readwrite');
            tx.objectStore(MISSAV_DB_META_STORE).put(meta);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error || new Error('写入同步修订号失败'));
            tx.onabort = () => reject(tx.error || new Error('写入同步修订号事务中止'));
        });
    } finally {
        db.close();
    }
}

async function clearAppliedRevision(): Promise<void> {
    const db = await openLocalDB();
    try {
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(MISSAV_DB_META_STORE, 'readwrite');
            tx.objectStore(MISSAV_DB_META_STORE).delete(MISSAV_SYNC_META_KEY);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error || new Error('清理同步修订号失败'));
            tx.onabort = () => reject(tx.error || new Error('清理同步修订号事务中止'));
        });
    } finally {
        db.close();
    }
}

/**
 * 在跨标签页锁内检查并提交修订号。
 * task 失败时不推进水位线，后续收到同一载荷仍可重试。
 */
export async function withSyncRevision<T>(
    revision: number,
    kind: CarStatusSyncKind,
    task: () => Promise<T>,
    rollback?: () => Promise<void>
): Promise<{ applied: boolean; value?: T }> {
    return withExclusiveLock(MISSAV_SYNC_LOCK_NAME, async () => {
        const current = await readAppliedRevision();
        if (!canApplyRevision(revision, kind, current)) {
            return { applied: false };
        }
        let metadataWriteStarted = false;
        try {
            const value = await task();
            metadataWriteStarted = true;
            await writeAppliedRevision({ key: MISSAV_SYNC_META_KEY, revision, kind });
            return { applied: true, value };
        } catch (applyError) {
            const recoveryErrors: string[] = [];
            if (rollback) {
                try {
                    await rollback();
                } catch (rollbackError) {
                    recoveryErrors.push(
                        `数据回滚失败：${rollbackError instanceof Error ? rollbackError.message : String(rollbackError)}`
                    );
                }
            }
            if (metadataWriteStarted) {
                try {
                    if (current) await writeAppliedRevision(current);
                    else await clearAppliedRevision();
                } catch (metadataRollbackError) {
                    recoveryErrors.push(
                        `修订号回滚失败：${metadataRollbackError instanceof Error ? metadataRollbackError.message : String(metadataRollbackError)}`
                    );
                }
            }
            if (recoveryErrors.length > 0) {
                const applyMessage = applyError instanceof Error ? applyError.message : String(applyError);
                // eslint-disable-next-line preserve-caught-error -- ES2020 target 不支持 Error cause
                throw new Error(`同步提交失败（${applyMessage}）；${recoveryErrors.join('；')}`);
            }
            throw applyError;
        }
    });
}

/**
 * 将同步到的记录严格归一化后分批写入本地 IndexedDB（每批 3000 条，避免单事务过大被浏览器中止）。
 * 写入前通过 normalizeLocalRecord 校验番号、状态、链接合法性，carNum 自动转大写。
 *
 * @param records 记录数组 [{carNum, status, url_path}]
 * @returns 实际写入条数
 */
export async function upsertLocalCars(records: LocalCarStatusRecord[]): Promise<number> {
    const BATCH_SIZE = 3000;
    const normalizedRecords = records.map(normalizeLocalRecord);
    let totalWritten = 0;
    const db = await openLocalDB();
    try {
        for (let i = 0; i < normalizedRecords.length; i += BATCH_SIZE) {
            const batch = normalizedRecords.slice(i, i + BATCH_SIZE);
            totalWritten += await new Promise<number>((resolveBatch, rejectBatch) => {
                const tx = db.transaction(MISSAV_DB_STORE, 'readwrite');
                const store = tx.objectStore(MISSAV_DB_STORE);
                let count = 0;
                for (const rec of batch) {
                    const req = store.put({
                        carNum: rec.carNum,
                        status: rec.status,
                        url: buildJavdbUrl(rec.url_path),
                        updateDate: ''
                    });
                    req.onsuccess = () => count++;
                    req.onerror = () => console.warn('[MissAV] 写入失败', rec.carNum, req.error);
                }
                tx.oncomplete = () => resolveBatch(count);
                tx.onerror = () => rejectBatch(tx.error || new Error('事务失败'));
                tx.onabort = () => rejectBatch(tx.error || new Error('事务中止'));
            });
        }
        return totalWritten;
    } finally {
        db.close();
    }
}

/** 读取 cars 仓库原始快照，供对账失败时回滚。 */
export async function readLocalCarsSnapshot(): Promise<StoredCarStatusRecord[]> {
    const db = await openLocalDB();
    try {
        return await new Promise<StoredCarStatusRecord[]>((resolve, reject) => {
            const tx = db.transaction(MISSAV_DB_STORE, 'readonly');
            const store = tx.objectStore(MISSAV_DB_STORE);
            const records: StoredCarStatusRecord[] = [];
            const request = store.openCursor();
            request.onsuccess = () => {
                const cursor = request.result;
                if (!cursor) return;
                records.push(cursor.value as StoredCarStatusRecord);
                cursor.continue();
            };
            request.onerror = () => reject(request.error || new Error('读取本地状态快照失败'));
            tx.oncomplete = () => resolve(records);
            tx.onerror = () => reject(tx.error || new Error('读取本地状态快照事务失败'));
            tx.onabort = () => reject(tx.error || new Error('读取本地状态快照事务中止'));
        });
    } finally {
        db.close();
    }
}

/** 单事务恢复 cars 仓库：删除快照之外的键并逐条 put 回原记录，不调用 clear()。 */
export async function restoreLocalCarsSnapshot(snapshot: StoredCarStatusRecord[]): Promise<void> {
    const snapshotKeys = new Set(snapshot.map((record) => String(record.carNum)));
    const db = await openLocalDB();
    try {
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(MISSAV_DB_STORE, 'readwrite');
            const store = tx.objectStore(MISSAV_DB_STORE);
            const request = store.openCursor();
            request.onsuccess = () => {
                const cursor = request.result;
                if (cursor) {
                    if (!snapshotKeys.has(String(cursor.primaryKey))) cursor.delete();
                    cursor.continue();
                    return;
                }
                for (const record of snapshot) store.put(record);
            };
            request.onerror = () => reject(request.error || new Error('恢复本地状态游标失败'));
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error || new Error('恢复本地状态事务失败'));
            tx.onabort = () => reject(tx.error || new Error('恢复本地状态事务中止'));
        });
    } finally {
        db.close();
    }
}

/** 增量回滚快照。 */
export interface LocalCarsSelectionSnapshot {
    carNums: string[];
    records: StoredCarStatusRecord[];
}

/** 只读取增量会触及的番号，避免每条增量都复制整库。 */
export async function readLocalCarsSelection(carNums: string[]): Promise<LocalCarsSelectionSnapshot> {
    const normalizedCarNums = Array.from(
        new Set(carNums.map((carNum) => normalizeCarNum(carNum, 'upper')).filter(Boolean))
    );
    if (normalizedCarNums.length === 0) return { carNums: [], records: [] };
    const db = await openLocalDB();
    try {
        const records = await new Promise<StoredCarStatusRecord[]>((resolve, reject) => {
            const tx = db.transaction(MISSAV_DB_STORE, 'readonly');
            const store = tx.objectStore(MISSAV_DB_STORE);
            const snapshot: StoredCarStatusRecord[] = [];
            let settled = false;
            const rejectOnce = (error: unknown): void => {
                if (settled) return;
                settled = true;
                reject(error);
            };
            for (const carNum of normalizedCarNums) {
                const request = store.get(carNum);
                request.onsuccess = () => {
                    if (request.result) snapshot.push(request.result as StoredCarStatusRecord);
                };
                request.onerror = () => rejectOnce(request.error || new Error(`读取增量回滚快照失败：${carNum}`));
            }
            tx.oncomplete = () => {
                if (settled) return;
                settled = true;
                resolve(snapshot);
            };
            tx.onerror = () => rejectOnce(tx.error || new Error('读取增量回滚快照事务失败'));
            tx.onabort = () => rejectOnce(tx.error || new Error('读取增量回滚快照事务中止'));
        });
        return { carNums: normalizedCarNums, records };
    } finally {
        db.close();
    }
}

/** 原子恢复一次增量触及的番号，其它番号保持不变。 */
export async function restoreLocalCarsSelection(snapshot: LocalCarsSelectionSnapshot): Promise<void> {
    if (snapshot.carNums.length === 0) return;
    const db = await openLocalDB();
    try {
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(MISSAV_DB_STORE, 'readwrite');
            const store = tx.objectStore(MISSAV_DB_STORE);
            for (const carNum of snapshot.carNums) store.delete(carNum);
            for (const record of snapshot.records) store.put(record);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error || new Error('恢复增量回滚快照事务失败'));
            tx.onabort = () => reject(tx.error || new Error('恢复增量回滚快照事务中止'));
        });
    } finally {
        db.close();
    }
}

/**
 * 用权威全量快照对账本地数据库。
 * 先完成全部 upsert，校验写入条数后再删除快照之外的旧记录；写入失败时回滚到写前快照。
 * 空数组是合法快照，会清除全部旧记录。
 */
export async function replaceLocalCars(
    records: LocalCarStatusRecord[],
    previousSnapshot?: StoredCarStatusRecord[]
): Promise<{ written: number; deleted: number }> {
    const recordsByCarNum = new Map<string, LocalCarStatusRecord>();
    for (const record of records) {
        const normalized = normalizeLocalRecord(record);
        if (recordsByCarNum.has(normalized.carNum)) {
            throw new Error(`快照包含重复番号：${normalized.carNum}`);
        }
        recordsByCarNum.set(normalized.carNum, normalized);
    }
    const validRecords = Array.from(recordsByCarNum.values());
    const rollbackSnapshot = previousSnapshot ?? (await readLocalCarsSnapshot());
    try {
        const written = await upsertLocalCars(validRecords);
        if (written !== validRecords.length) {
            throw new Error(
                `快照写入条数不一致：声明 ${validRecords.length}，实际 ${written}，已停止删除旧数据`
            );
        }
        const snapshotKeys = new Set(recordsByCarNum.keys());
        const db = await openLocalDB();
        let deleted = 0;
        try {
            deleted = await new Promise<number>((resolve, reject) => {
                const tx = db.transaction(MISSAV_DB_STORE, 'readwrite');
                const store = tx.objectStore(MISSAV_DB_STORE);
                const request = store.openCursor();
                let deletedCount = 0;
                request.onsuccess = () => {
                    const cursor = request.result;
                    if (!cursor) return;
                    const rawCarNum = String(cursor.primaryKey);
                    const carNum = normalizeCarNum(rawCarNum, 'upper');
                    if (!snapshotKeys.has(carNum) || rawCarNum !== carNum) {
                        cursor.delete();
                        deletedCount++;
                    }
                    cursor.continue();
                };
                request.onerror = () => reject(request.error || new Error('快照对账游标读取失败'));
                tx.oncomplete = () => resolve(deletedCount);
                tx.onerror = () => reject(tx.error || new Error('快照对账事务失败'));
                tx.onabort = () => reject(tx.error || new Error('快照对账事务中止'));
            });
        } finally {
            db.close();
        }
        return { written, deleted };
    } catch (replaceError) {
        try {
            await restoreLocalCarsSnapshot(rollbackSnapshot);
        } catch (rollbackError) {
            const replaceMessage = replaceError instanceof Error ? replaceError.message : String(replaceError);
            const rollbackMessage = rollbackError instanceof Error ? rollbackError.message : String(rollbackError);
            // eslint-disable-next-line preserve-caught-error -- ES2020 target 不支持 Error cause
            throw new Error(
                `状态快照对账失败且回滚失败（对账错误：${replaceMessage}；回滚错误：${rollbackMessage}）`
            );
        }
        throw replaceError;
    }
}

/**
 * 清空并导入数据到本地 IndexedDB。
 * 严格校验 + 批量对账（先写后删、失败回滚），不使用 clear()。
 * @param records 行式记录数组
 * @returns 写入条数
 */
export async function importLocalDB(
    records: Array<{ carNum: string; status: string; url: string }>
): Promise<number> {
    return withExclusiveLock(MISSAV_SYNC_LOCK_NAME, async () => {
        if (!Array.isArray(records)) throw new Error('导入记录必须是数组');
        const normalizedRecords = records.map((record) =>
            normalizeLocalRecord({ carNum: record?.carNum, status: record?.status, url_path: record?.url })
        );
        const [previousCars, previousRevision] = await Promise.all([
            readLocalCarsSnapshot(),
            readAppliedRevision()
        ]);
        let replaced = false;
        try {
            const { written } = await replaceLocalCars(normalizedRecords, previousCars);
            replaced = true;
            await clearAppliedRevision();
            return written;
        } catch (importError) {
            if (!replaced) throw importError;
            const recoveryErrors: string[] = [];
            try {
                await restoreLocalCarsSnapshot(previousCars);
            } catch (rollbackError) {
                recoveryErrors.push(
                    `状态数据回滚失败：${rollbackError instanceof Error ? rollbackError.message : String(rollbackError)}`
                );
            }
            try {
                if (previousRevision) await writeAppliedRevision(previousRevision);
                else await clearAppliedRevision();
            } catch (metadataRollbackError) {
                recoveryErrors.push(
                    `修订号回滚失败：${metadataRollbackError instanceof Error ? metadataRollbackError.message : String(metadataRollbackError)}`
                );
            }
            if (recoveryErrors.length > 0) {
                const importMessage = importError instanceof Error ? importError.message : String(importError);
                // eslint-disable-next-line preserve-caught-error -- ES2020 target 不支持 Error cause
                throw new Error(`导入失败（${importMessage}）；${recoveryErrors.join('；')}`);
            }
            throw importError;
        }
    });
}
