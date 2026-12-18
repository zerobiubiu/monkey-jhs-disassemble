/**
 * JAV-JHS-PersistentData 的 IndexedDB 后端与公共记录类型。
 *
 * 该文件只负责数据库连接和事务，不包含迁移策略或业务 namespace 逻辑。
 */

export const PERSISTENT_DATA_DB_NAME = 'JAV-JHS-PersistentData';
export const PERSISTENT_DATA_DB_VERSION = 1;
export const PERSISTENT_DATA_RECORD_STORE = 'records';
export const PERSISTENT_DATA_META_STORE = 'meta';

export interface PersistentDataRecord {
    id: string;
    namespace: string;
    entryKey: string;
    value: unknown;
}
export interface PersistentDataMeta {
    key: string;
    [property: string]: unknown;
}

export interface PersistentDataBackend {
    loadRecords(): Promise<PersistentDataRecord[]>;
    /** 可选：按 namespace 索引读取，避免全库扫描（大库回读用）。 */
    loadNamespaceRecords?(namespace: string): Promise<PersistentDataRecord[]>;
    /** 可选：按主键读取单条记录（懒加载 namespace 的单键读取用）。 */
    getRecord?(id: string): Promise<PersistentDataRecord | null>;
    /** 可选：按一组主键批量读取（懒加载 namespace 的多键读取用）。 */
    getRecords?(ids: readonly string[]): Promise<PersistentDataRecord[]>;
    putRecords(records: PersistentDataRecord[]): Promise<void>;
    putRecord(record: PersistentDataRecord): Promise<void>;
    deleteRecord(id: string): Promise<void>;
    loadMeta(key: string): Promise<PersistentDataMeta | null>;
    saveMeta(meta: PersistentDataMeta): Promise<void>;
}

export class IndexedDbBackend implements PersistentDataBackend {
    private dbPromise: Promise<IDBDatabase> | null = null;

    private open(): Promise<IDBDatabase> {
        if (this.dbPromise) return this.dbPromise;
        if (typeof indexedDB === 'undefined') {
            return Promise.reject(new Error('当前环境不支持 IndexedDB'));
        }

        this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open(PERSISTENT_DATA_DB_NAME, PERSISTENT_DATA_DB_VERSION);
            request.onupgradeneeded = () => {
                const db = request.result;
                if (!db.objectStoreNames.contains(PERSISTENT_DATA_RECORD_STORE)) {
                    const store = db.createObjectStore(PERSISTENT_DATA_RECORD_STORE, {
                        keyPath: 'id'
                    });
                    store.createIndex('namespace', 'namespace', { unique: false });
                }
                if (!db.objectStoreNames.contains(PERSISTENT_DATA_META_STORE)) {
                    db.createObjectStore(PERSISTENT_DATA_META_STORE, { keyPath: 'key' });
                }
            };
            request.onsuccess = () => {
                const db = request.result;
                db.onversionchange = () => db.close();
                resolve(db);
            };
            // 打开失败不能永久缓存失败的 Promise：阻塞解除后需要能够重试（doc/81 P2-6）
            request.onerror = () => {
                this.dbPromise = null;
                reject(request.error ?? new Error('打开持久数据数据库失败'));
            };
            request.onblocked = () => {
                this.dbPromise = null;
                reject(new Error('持久数据数据库升级被其他标签页阻塞'));
            };
        });
        return this.dbPromise;
    }

    async loadNamespaceRecords(namespace: string): Promise<PersistentDataRecord[]> {
        const db = await this.open();
        return await new Promise<PersistentDataRecord[]>((resolve, reject) => {
            const tx = db.transaction(PERSISTENT_DATA_RECORD_STORE, 'readonly');
            const request = tx
                .objectStore(PERSISTENT_DATA_RECORD_STORE)
                .index('namespace')
                .getAll(namespace);
            request.onsuccess = () => resolve(request.result as PersistentDataRecord[]);
            request.onerror = () => reject(request.error ?? new Error('按命名空间读取持久数据失败'));
        });
    }

    async getRecord(id: string): Promise<PersistentDataRecord | null> {
        const db = await this.open();
        return await new Promise<PersistentDataRecord | null>((resolve, reject) => {
            const tx = db.transaction(PERSISTENT_DATA_RECORD_STORE, 'readonly');
            const request = tx.objectStore(PERSISTENT_DATA_RECORD_STORE).get(id);
            request.onsuccess = () =>
                resolve((request.result as PersistentDataRecord | undefined) ?? null);
            request.onerror = () => reject(request.error ?? new Error('读取持久数据记录失败'));
        });
    }

    async getRecords(ids: readonly string[]): Promise<PersistentDataRecord[]> {
        if (ids.length === 0) return [];
        const db = await this.open();
        return await new Promise<PersistentDataRecord[]>((resolve, reject) => {
            const tx = db.transaction(PERSISTENT_DATA_RECORD_STORE, 'readonly');
            const store = tx.objectStore(PERSISTENT_DATA_RECORD_STORE);
            const records: PersistentDataRecord[] = [];
            for (const id of ids) {
                const request = store.get(id);
                request.onsuccess = () => {
                    if (request.result) records.push(request.result as PersistentDataRecord);
                };
                request.onerror = () =>
                    reject(request.error ?? new Error('读取持久数据记录失败'));
            }
            tx.oncomplete = () => resolve(records);
            tx.onerror = () => reject(tx.error ?? new Error('读取持久数据记录失败'));
            tx.onabort = () => reject(tx.error ?? new Error('读取持久数据事务中止'));
        });
    }

    async loadRecords(): Promise<PersistentDataRecord[]> {
        const db = await this.open();
        return await new Promise<PersistentDataRecord[]>((resolve, reject) => {
            const tx = db.transaction(PERSISTENT_DATA_RECORD_STORE, 'readonly');
            const request = tx.objectStore(PERSISTENT_DATA_RECORD_STORE).getAll();
            request.onsuccess = () => resolve(request.result as PersistentDataRecord[]);
            request.onerror = () => reject(request.error ?? new Error('读取持久数据失败'));
        });
    }

    async putRecords(records: PersistentDataRecord[]): Promise<void> {
        if (records.length === 0) return;
        const db = await this.open();
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(PERSISTENT_DATA_RECORD_STORE, 'readwrite');
            const objectStore = tx.objectStore(PERSISTENT_DATA_RECORD_STORE);
            for (const record of records) objectStore.put(record);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error ?? new Error('写入持久数据失败'));
            tx.onabort = () => reject(tx.error ?? new Error('写入持久数据事务中止'));
        });
    }

    async putRecord(record: PersistentDataRecord): Promise<void> {
        await this.putRecords([record]);
    }

    async deleteRecord(id: string): Promise<void> {
        const db = await this.open();
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(PERSISTENT_DATA_RECORD_STORE, 'readwrite');
            tx.objectStore(PERSISTENT_DATA_RECORD_STORE).delete(id);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error ?? new Error('删除持久数据失败'));
            tx.onabort = () => reject(tx.error ?? new Error('删除持久数据事务中止'));
        });
    }

    async loadMeta(key: string): Promise<PersistentDataMeta | null> {
        const db = await this.open();
        return await new Promise<PersistentDataMeta | null>((resolve, reject) => {
            const tx = db.transaction(PERSISTENT_DATA_META_STORE, 'readonly');
            const request = tx.objectStore(PERSISTENT_DATA_META_STORE).get(key);
            request.onsuccess = () => resolve((request.result as PersistentDataMeta | undefined) ?? null);
            request.onerror = () => reject(request.error ?? new Error('读取持久数据状态失败'));
        });
    }

    async saveMeta(meta: PersistentDataMeta): Promise<void> {
        const db = await this.open();
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(PERSISTENT_DATA_META_STORE, 'readwrite');
            tx.objectStore(PERSISTENT_DATA_META_STORE).put(meta);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error ?? new Error('写入持久数据状态失败'));
            tx.onabort = () => reject(tx.error ?? new Error('写入持久数据状态事务中止'));
        });
    }
}
