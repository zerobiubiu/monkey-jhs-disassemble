/**
 * PersistentDataStore.refreshNamespace：从后端回读指定 namespace 并替换内存镜像。
 * 覆盖「另一标签页/bfcache 期间写入后，本页镜像落后」的访问记录场景。
 */
import { describe, expect, it } from 'vitest';

import type {
    PersistentDataBackend,
    PersistentDataMeta,
    PersistentDataRecord
} from '../src/core/storage/persistent-data-backend';
import { PersistentDataStore } from '../src/core/storage/persistent-data-store';

const NAMESPACE = 'visitHistory';

function record(entryKey: string, value: unknown): PersistentDataRecord {
    return { id: `${NAMESPACE}\u0000${entryKey}`, namespace: NAMESPACE, entryKey, value };
}

/** 内存后端：模拟其他标签页直接写入 IndexedDB 的情况。 */
class MemoryBackend implements PersistentDataBackend {
    readonly records = new Map<string, PersistentDataRecord>();

    async loadRecords(): Promise<PersistentDataRecord[]> {
        return [...this.records.values()];
    }

    namespaceReads = 0;

    async loadNamespaceRecords(namespace: string): Promise<PersistentDataRecord[]> {
        this.namespaceReads++;
        return [...this.records.values()].filter((item) => item.namespace === namespace);
    }

    async putRecords(records: PersistentDataRecord[]): Promise<void> {
        for (const item of records) this.records.set(item.id, item);
    }

    async putRecord(value: PersistentDataRecord): Promise<void> {
        this.records.set(value.id, value);
    }

    async deleteRecord(id: string): Promise<void> {
        this.records.delete(id);
    }

    async loadMeta(_key: string): Promise<PersistentDataMeta | null> {
        return null;
    }

    async saveMeta(_meta: PersistentDataMeta): Promise<void> {}
}

async function createStore(backend: MemoryBackend): Promise<PersistentDataStore> {
    const store = new PersistentDataStore(backend);
    await store.initialize();
    store.activate();
    return store;
}

describe('refreshNamespace', () => {
    it('回读到其他页面写入的条目，同时保留本页已提交的写入', async () => {
        const backend = new MemoryBackend();
        const store = await createStore(backend);
        await store.set(NAMESPACE, '/actors/local', 100);

        // 另一标签页直接写入后端
        backend.records.set(`${NAMESPACE}\u0000/actors/remote`, record('/actors/remote', 200));

        expect(store.getNamespace(NAMESPACE)).toEqual({ '/actors/local': 100 });

        const refreshed = await store.refreshNamespace<number>(NAMESPACE);

        expect(refreshed).toEqual({ '/actors/local': 100, '/actors/remote': 200 });
        expect(store.getNamespace(NAMESPACE)).toEqual({
            '/actors/local': 100,
            '/actors/remote': 200
        });
    });

    it('刷新前先 flush 本页待写队列，避免被旧后端内容覆盖', async () => {
        const backend = new MemoryBackend();
        const store = await createStore(backend);
        const pending = store.set(NAMESPACE, '/actors/pending', 300);

        const refreshed = await store.refreshNamespace<number>(NAMESPACE);
        await pending;

        expect(refreshed).toEqual({ '/actors/pending': 300 });
        expect(backend.records.has(`${NAMESPACE}\u0000/actors/pending`)).toBe(true);
    });

    it('只替换目标 namespace，不影响其他 namespace', async () => {
        const backend = new MemoryBackend();
        const store = await createStore(backend);
        await store.set('translate', 'ABC-001', '译文');
        backend.records.set(`${NAMESPACE}\u0000/actors/a`, record('/actors/a', 1));

        await store.refreshNamespace(NAMESPACE);

        expect(store.get('translate', 'ABC-001')).toBe('译文');
    });
});
describe('refreshNamespace 使用 namespace 索引', () => {
    it('后端支持按 namespace 读取时不再全库扫描', async () => {
        const backend = new MemoryBackend();
        const store = await createStore(backend);
        backend.records.set(`${NAMESPACE}\u0000/actors/a`, record('/actors/a', 1));

        await store.refreshNamespace(NAMESPACE);

        expect(backend.namespaceReads).toBe(1);
    });

    it('后端未实现按 namespace 读取时回退全量读取', async () => {
        class LegacyBackend extends MemoryBackend {
            override async loadNamespaceRecords(): Promise<PersistentDataRecord[]> {
                throw new Error('不应调用');
            }
        }
        const backend = new LegacyBackend();
        const store = await createStore(backend);
        backend.records.set(`${NAMESPACE}\u0000/actors/b`, record('/actors/b', 2));

        // 显式移除可选方法，模拟旧后端
        const legacy = Object.create(backend) as MemoryBackend;
        Object.defineProperty(legacy, 'loadNamespaceRecords', { value: undefined });
        const legacyStore = new PersistentDataStore(legacy);
        await legacyStore.initialize();
        legacyStore.activate();

        const refreshed = await legacyStore.refreshNamespace<number>(NAMESPACE);
        expect(refreshed).toEqual({ '/actors/b': 2 });
        expect(store.getNamespace(NAMESPACE)).toEqual({});
    });
});
