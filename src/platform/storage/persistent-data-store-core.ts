/**
 * JavDB 大型持久数据存储核心：命名空间常量与 PersistentDataStore 类。
 *
 * 单例、启动协调与旧 localStorage 兼容读写 helper 位于门面模块
 * `persistent-data-store.ts`；本文件不依赖该门面，避免循环导入。
 */

import {
    IndexedDbBackend,
    type PersistentDataBackend,
    type PersistentDataMeta,
    type PersistentDataRecord
} from '@platform/storage/persistent-data-backend';
import { backupValuesEqual } from '@platform/storage/backup-restore';

export type PersistentNamespace =
    | 'translate'
    | 'dmmVideo'
    | 'otherSite'
    | 'otherSiteDmm'
    | 'screenShot'
    | 'actressInfo'
    | 'scoreInfo'
    | 'visitHistory'
    | 'externalVisit'
    | 'missavSavedJavdb'
    | 'syncSession'
    | 'vltPending'
    | 'carSyncIntent'
    | 'reflowJournal'
    | 'reflowRollback';

export const PERSISTENT_DATA_NAMESPACES: readonly PersistentNamespace[] = [
    'translate',
    'dmmVideo',
    'otherSite',
    'otherSiteDmm',
    'screenShot',
    'actressInfo',
    'scoreInfo',
    'visitHistory',
    'externalVisit',
    'missavSavedJavdb',
    'syncSession',
    'vltPending',
    'carSyncIntent',
    'reflowJournal',
    'reflowRollback'
];

/**
 * 启动时不预加载的大缓存 namespace；由调用方按需 ensureNamespaceLoaded 或单键读取。
 * externalVisit 保留 eager：其读写封装为同步 API，未加载时读改写会覆盖已有计数。
 */
export const LAZY_PERSISTENT_NAMESPACES: readonly PersistentNamespace[] = [
    'translate',
    'dmmVideo',
    'otherSite',
    'otherSiteDmm',
    'screenShot',
    'visitHistory',
    'missavSavedJavdb'
];

const LEGACY_KEY_NAMESPACES: Readonly<Record<string, PersistentNamespace>> = {
    jhs_translate: 'translate',
    jhs_dmm_video: 'dmmVideo',
    jhs_other_site: 'otherSite',
    jhs_other_site_dmm: 'otherSiteDmm',
    jhs_screenShot: 'screenShot',
    jhs_actress_info: 'actressInfo',
    jhs_score_info: 'scoreInfo',
    jhs_visit_history: 'visitHistory',
    jhs_external_visit: 'externalVisit',
    jhs_missav_saved_javdb_cache: 'missavSavedJavdb'
};

export function getPersistentNamespaceForLegacyKey(key: string): PersistentNamespace | undefined {
    return LEGACY_KEY_NAMESPACES[key];
}

function recordId(namespace: string, entryKey: string): string {
    return `${namespace}\u0000${entryKey}`;
}

export class PersistentDataStore {
    private readonly records = new Map<string, PersistentDataRecord>();
    private readonly byNamespace = new Map<string, Map<string, PersistentDataRecord>>();
    private readonly loadedNamespaces = new Set<string>();
    private readonly lazyNamespaces = new Set<string>();
    private readonly loadingNamespaces = new Map<string, Promise<void>>();
    private writeQueue: Promise<void> = Promise.resolve();
    private initialized = false;
    private active = false;

    constructor(private readonly backend: PersistentDataBackend = new IndexedDbBackend()) {}

    async initialize(options: { lazyNamespaces?: readonly string[] } = {}): Promise<void> {
        this.records.clear();
        this.byNamespace.clear();
        this.loadedNamespaces.clear();
        this.lazyNamespaces.clear();
        this.loadingNamespaces.clear();
        const lazy = new Set(options.lazyNamespaces ?? []);
        if (lazy.size === 0 || typeof this.backend.loadNamespaceRecords !== 'function') {
            for (const record of await this.backend.loadRecords()) this.indexRecord(record);
            for (const namespace of PERSISTENT_DATA_NAMESPACES) this.loadedNamespaces.add(namespace);
            for (const namespace of lazy) this.loadedNamespaces.add(namespace);
        } else {
            for (const namespace of lazy) this.lazyNamespaces.add(namespace);
            for (const namespace of PERSISTENT_DATA_NAMESPACES) {
                if (lazy.has(namespace)) continue;
                const records = await this.backend.loadNamespaceRecords(namespace);
                for (const record of records) this.indexRecord(record);
                this.loadedNamespaces.add(namespace);
            }
        }
        this.initialized = true;
        this.active = false;
    }

    private indexRecord(record: PersistentDataRecord): void {
        this.records.set(record.id, record);
        let namespaceMap = this.byNamespace.get(record.namespace);
        if (!namespaceMap) {
            namespaceMap = new Map();
            this.byNamespace.set(record.namespace, namespaceMap);
        }
        namespaceMap.set(record.entryKey, record);
    }

    private removeRecord(id: string): void {
        const record = this.records.get(id);
        if (!record) return;
        this.records.delete(id);
        const namespaceMap = this.byNamespace.get(record.namespace);
        if (namespaceMap) {
            namespaceMap.delete(record.entryKey);
            if (namespaceMap.size === 0) this.byNamespace.delete(record.namespace);
        }
    }

    private removeNamespaceRecords(namespace: string): void {
        const namespaceMap = this.byNamespace.get(namespace);
        if (!namespaceMap) return;
        for (const record of namespaceMap.values()) this.records.delete(record.id);
        this.byNamespace.delete(namespace);
    }

    get isInitialized(): boolean {
        return this.initialized;
    }

    get isActive(): boolean {
        return this.active;
    }

    activate(): void {
        this.assertInitialized();
        this.active = true;
    }

    deactivate(): void {
        this.active = false;
    }

    /** 指定 namespace 是否已加载进内存镜像。 */
    isNamespaceLoaded(namespace: string): boolean {
        return this.loadedNamespaces.has(namespace);
    }

    /** 按需加载 lazy namespace；幂等，并发请求复用同一 Promise。 */
    async ensureNamespaceLoaded(namespace: string): Promise<void> {
        this.assertInitialized();
        if (this.loadedNamespaces.has(namespace)) return;
        const pending = this.loadingNamespaces.get(namespace);
        if (pending) return pending;
        const task = (async () => {
            const records =
                typeof this.backend.loadNamespaceRecords === 'function'
                    ? await this.backend.loadNamespaceRecords(namespace)
                    : (await this.backend.loadRecords()).filter(
                          (record) => record.namespace === namespace
                      );
            for (const record of records) {
                // 保留本页尚未落盘的写入（同 id 内存值更新）
                if (!this.records.has(record.id)) this.indexRecord(record);
            }
            this.loadedNamespaces.add(namespace);
        })();
        this.loadingNamespaces.set(namespace, task);
        try {
            await task;
        } finally {
            if (this.loadingNamespaces.get(namespace) === task) {
                this.loadingNamespaces.delete(namespace);
            }
        }
    }

    /** 加载全部 namespace（备份导出/缓存统计前调用）。 */
    async ensureAllNamespacesLoaded(): Promise<void> {
        this.assertInitialized();
        for (const namespace of PERSISTENT_DATA_NAMESPACES) {
            if (!this.loadedNamespaces.has(namespace)) {
                await this.ensureNamespaceLoaded(namespace);
            }
        }
    }

    /**
     * 单键异步读取：优先本页内存（含尚未落盘的写入）；
     * 未加载 lazy namespace 时走后端主键查询，无主键查询能力时回退加载整个 namespace。
     */
    async readEntry<T>(namespace: string, entryKey: string): Promise<T | undefined> {
        this.assertInitialized();
        const id = recordId(namespace, entryKey);
        const cached = this.records.get(id);
        if (cached) return cached.value as T;
        if (this.loadedNamespaces.has(namespace)) return undefined;
        if (typeof this.backend.getRecord === 'function') {
            const record = await this.backend.getRecord(id);
            return record ? (record.value as T) : undefined;
        }
        await this.ensureNamespaceLoaded(namespace);
        return this.get<T>(namespace, entryKey);
    }

    /**
     * 按主键批量读取单值：懒加载 namespace 不触发整表加载，未命中返回空项；
     * 本页内存值（含尚未落盘的写入）优先于后端。
     */
    async readEntries<T>(namespace: string, entryKeys: readonly string[]): Promise<Record<string, T>> {
        this.assertInitialized();
        const result = Object.create(null) as Record<string, T>;
        const missingKeys: string[] = [];
        const seen = new Set<string>();
        for (const entryKey of entryKeys) {
            if (seen.has(entryKey)) continue;
            seen.add(entryKey);
            const id = recordId(namespace, entryKey);
            const cached = this.records.get(id);
            if (cached) {
                result[entryKey] = cached.value as T;
                continue;
            }
            if (this.loadedNamespaces.has(namespace)) continue;
            missingKeys.push(entryKey);
        }
        if (missingKeys.length === 0) return result;
        const ids = missingKeys.map((entryKey) => recordId(namespace, entryKey));
        let records: PersistentDataRecord[];
        if (typeof this.backend.getRecords === 'function') {
            records = await this.backend.getRecords(ids);
        } else if (typeof this.backend.getRecord === 'function') {
            const loaded = await Promise.all(ids.map((id) => this.backend.getRecord!(id)));
            records = loaded.filter((record): record is PersistentDataRecord => record !== null);
        } else {
            await this.ensureNamespaceLoaded(namespace);
            for (const entryKey of missingKeys) {
                const record = this.records.get(recordId(namespace, entryKey));
                if (record) result[entryKey] = record.value as T;
            }
            return result;
        }
        const byId = new Map(records.map((record) => [record.id, record]));
        for (const entryKey of missingKeys) {
            const id = recordId(namespace, entryKey);
            const latest = this.records.get(id);
            if (latest) {
                result[entryKey] = latest.value as T;
                continue;
            }
            const record = byId.get(id);
            if (record) result[entryKey] = record.value as T;
        }
        return result;
    }

    get<T>(namespace: string, entryKey: string): T | undefined {
        this.assertInitialized();
        this.assertNamespaceLoadedForSyncRead(namespace);
        return this.records.get(recordId(namespace, entryKey))?.value as T | undefined;
    }

    getNamespace<T>(namespace: string): Record<string, T> {
        this.assertInitialized();
        this.assertNamespaceLoadedForSyncRead(namespace);
        const result = Object.create(null) as Record<string, T>;
        const namespaceMap = this.byNamespace.get(namespace);
        if (!namespaceMap) return result;
        for (const record of namespaceMap.values()) {
            Object.defineProperty(result, record.entryKey, {
                configurable: true,
                enumerable: true,
                value: record.value as T,
                writable: true
            });
        }
        return result;
    }

    private assertNamespaceLoadedForSyncRead(namespace: string): void {
        if (this.loadedNamespaces.has(namespace)) return;
        if (this.lazyNamespaces.has(namespace)) {
            throw new Error(
                `持久数据 namespace 尚未加载：${namespace}（请先 ensureNamespaceLoaded 或使用 readPersistentEntry）`
            );
        }
    }

    async set<T>(namespace: string, entryKey: string, value: T): Promise<void> {
        await this.setMany([{ namespace, entryKey, value }]);
    }

    async setMany<T>(
        entries: readonly { namespace: string; entryKey: string; value: T }[]
    ): Promise<void> {
        this.assertInitialized();
        const records = entries.map((entry) => ({
            id: recordId(entry.namespace, entry.entryKey),
            namespace: entry.namespace,
            entryKey: entry.entryKey,
            value: entry.value
        }));
        for (const record of records) this.indexRecord(record);
        await this.enqueueWrite(() => this.backend.putRecords(records));
    }

    async delete(namespace: string, entryKey: string): Promise<void> {
        this.assertInitialized();
        const id = recordId(namespace, entryKey);
        this.removeRecord(id);
        await this.enqueueWrite(() => this.backend.deleteRecord(id));
    }

    async replaceNamespace<T>(namespace: string, values: Record<string, T>): Promise<void> {
        this.assertInitialized();
        // 懒加载 namespace 需先读取旧记录，才能在替换后正确删除后端旧条目。
        await this.ensureNamespaceLoaded(namespace);
        const oldRecords = [...(this.byNamespace.get(namespace)?.values() ?? [])];
        const nextRecords = Object.entries(values).map(([entryKey, value]) => ({
            id: recordId(namespace, entryKey),
            namespace,
            entryKey,
            value
        }));

        // 先更新镜像，调用方不会在异步后端写入期间读到混合的新旧 namespace。
        this.removeNamespaceRecords(namespace);
        for (const record of nextRecords) this.indexRecord(record);
        this.loadedNamespaces.add(namespace);

        await this.enqueueWrite(async () => {
            for (const record of nextRecords) await this.backend.putRecord(record);
            for (const record of oldRecords) {
                if (!this.records.has(record.id)) await this.backend.deleteRecord(record.id);
            }
        });
    }

    async clearNamespace(namespace: string): Promise<void> {
        await this.replaceNamespace(namespace, {});
    }

    /**
     * 从持久后端回读某个 namespace 并替换内存镜像。
     *
     * 跨标签页访问或 bfcache 前进/后退后，本页内存镜像可能落后于后端；
     * 调用方（如访问记录 hover）按需刷新即可拿到其他页面写入的最新数据。
     * 先 flush 本页待写队列，避免用旧的后端内容覆盖尚未落盘的本地条目。
     *
     * @param namespace 命名空间
     * @returns 刷新后的镜像副本
     */
    async refreshNamespace<T>(namespace: string): Promise<Record<string, T>> {
        this.assertInitialized();
        await this.flush();
        // 快照：flush 与回读之间的 await 窗口内，本页可能仍有新写入/删除。
        // 回读完成后要把这些「刷新期间变更」回放回镜像，否则会被旧后端快照覆盖（doc/81 P2-7）。
        const beforeSnapshot = new Map(this.records);
        const records = this.backend.loadNamespaceRecords
            ? await this.backend.loadNamespaceRecords(namespace)
            : await this.backend.loadRecords();
        const changedDuringRefresh = new Map<string, PersistentDataRecord>();
        const deletedDuringRefresh = new Set<string>();
        for (const [id, record] of this.records) {
            if (beforeSnapshot.get(id) !== record) changedDuringRefresh.set(id, record);
        }
        for (const id of beforeSnapshot.keys()) {
            if (!this.records.has(id)) deletedDuringRefresh.add(id);
        }
        this.removeNamespaceRecords(namespace);
        for (const record of records) {
            if (record.namespace === namespace) this.indexRecord(record);
        }
        for (const record of changedDuringRefresh.values()) {
            if (record.namespace === namespace) this.indexRecord(record);
        }
        for (const id of deletedDuringRefresh) {
            this.removeRecord(id);
        }
        this.loadedNamespaces.add(namespace);
        return this.getNamespace<T>(namespace);
    }

    exportNamespaces(namespaces: readonly PersistentNamespace[]): Record<string, Record<string, unknown>> {
        this.assertInitialized();
        const result: Record<string, Record<string, unknown>> = {};
        for (const namespace of namespaces) {
            result[namespace] = this.getNamespace<unknown>(namespace);
        }
        return result;
    }


    /** 从持久后端回读而非读取内存镜像，确保恢复内容已真正落盘。 */
    async verifyNamespaces(expected: Record<string, Record<string, unknown>>): Promise<void> {
        await this.flush();
        const records = await this.backend.loadRecords();
        for (const [namespace, values] of Object.entries(expected)) {
            const actual: Record<string, unknown> = Object.create(null);
            for (const record of records) {
                if (record.namespace === namespace) actual[record.entryKey] = record.value;
            }
            if (!backupValuesEqual(actual, values)) {
                throw new Error(`持久数据恢复校验失败：${namespace}`);
            }
        }
    }

    async getMeta<T extends PersistentDataMeta>(key: string): Promise<T | null> {
        return (await this.backend.loadMeta(key)) as T | null;
    }

    async setMeta(meta: PersistentDataMeta): Promise<void> {
        await this.backend.saveMeta(meta);
    }

    async flush(): Promise<void> {
        await this.writeQueue;
    }

    private enqueueWrite(task: () => Promise<void>): Promise<void> {
        const operation = this.writeQueue.then(task);
        this.writeQueue = operation.catch(() => undefined);
        return operation;
    }

    private assertInitialized(): void {
        if (!this.initialized) throw new Error('持久数据存储尚未初始化');
    }
}
