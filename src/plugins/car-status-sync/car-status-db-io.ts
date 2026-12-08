/**
 * MissAV 跨站状态的**快照 / 导入导出**操作（从 car-status-db.ts 拆分，P1-5）。
 *
 * 职责：全库导出、快照读写、选区读写、替换与导入（含失败回滚）。
 * 依赖方向：本模块 → car-status-db（打开库 / 批量写 / 规范化 / 修订号），
 * 反向不依赖 —— 避免 db ↔ io 成环（导入回滚需要快照，故快照必须在本侧）。
 *
 * 事务语义：每个函数各自开一个 IndexedDB 事务；跨函数的一致性由调用方
 * 用快照 + 回滚补偿（导入失败会恢复快照与修订号），不是单事务。
 */
import { HAS_WATCH_ACTION } from '@constants/status';
import { normalizeCarNum } from '@kernel/car-num';
import { withExclusiveLock } from '@platform/sync/sync-lock';
import {
    clearAppliedRevision,
    normalizeLocalRecord,
    openLocalDB,
    readAppliedRevision,
    upsertLocalCars,
    writeAppliedRevision
} from '@plugins/car-status-sync/car-status-db';
import type {
    LocalCarStatusRecord,
    LocalCarsSelectionSnapshot,
    StoredCarStatusRecord
} from '@plugins/car-status-sync/car-status-db';
import {
    MISSAV_DB_STORE,
    MISSAV_SYNC_LOCK_NAME
} from '@plugins/car-status-sync/domain/car-status-config';

/**
 * 导出本地 IndexedDB 全量数据为 JSON（供 WebDav 备份用）。
 * @returns 行式记录数组 [{carNum, status, url}]
 */
export async function exportLocalDB(): Promise<
    Array<{ carNum: string; status: string; url: string; score?: number }>
> {
    const db = await openLocalDB();
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(MISSAV_DB_STORE, 'readonly');
            const store = tx.objectStore(MISSAV_DB_STORE);
            const result: Array<{ carNum: string; status: string; url: string; score?: number }> = [];
            const req = store.openCursor();
            req.onsuccess = (event: Event) => {
                const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
                if (cursor) {
                    const record: { carNum: string; status: string; url: string; score?: number } = {
                        carNum: cursor.value.carNum,
                        status: cursor.value.status,
                        url: cursor.value.url
                    };
                    const score = cursor.value.score;
                    // 仅导出有效已读评分（v3：0..5，0 = 明确未评分）；旧记录无 score 时保持缺省。
                    if (
                        typeof score === 'number' &&
                        Number.isInteger(score) &&
                        score >= 0 &&
                        score <= 5 &&
                        cursor.value.status === HAS_WATCH_ACTION
                    ) {
                        record.score = score;
                    }
                    result.push(record);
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
    records: Array<{ carNum: string; status: string; url: string; score?: number }>
): Promise<number> {
    return withExclusiveLock(MISSAV_SYNC_LOCK_NAME, async () => {
        if (!Array.isArray(records)) throw new Error('导入记录必须是数组');
        const normalizedRecords = records.map((record) =>
            normalizeLocalRecord({
                carNum: record?.carNum,
                status: record?.status,
                url_path: record?.url,
                score: record?.score
            })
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
