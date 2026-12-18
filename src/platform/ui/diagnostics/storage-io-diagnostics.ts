/**
 * 存储 IO 诊断（WS-E）。
 *
 * 油猴脚本运行在沙箱内，页面控制台拿不到 GM 存储与脚本内存储实例；
 * 本模块由脚本内诊断菜单调用，测量 GM 小键/大键读取、car_list 整表读取、
 * PersistentData 各 namespace 读取耗时与体积，以及临时独立 IndexedDB 的写入基准。
 * 不修改任何业务键：写基准只使用随机命名的临时库并在结束后删除。
 */
import {
    readCarListAll,
    readCarListBucket,
    readCarListChunkMeta,
    readCarListRawReadDebug,
    type CarListStorage
} from '@platform/storage/car-list-store';
import {
    LAZY_PERSISTENT_NAMESPACES,
    PERSISTENT_DATA_DB_NAME,
    PERSISTENT_DATA_META_STORE,
    PERSISTENT_DATA_NAMESPACES,
    PERSISTENT_DATA_RECORD_STORE,
    isPersistentNamespaceLoaded
} from '@platform/storage/persistent-data-store';

const GM_DIAGNOSTIC_KEYS = [
    'jhs_car_status_schema',
    'jhs_car_status_snapshot_rev',
    'jhs_vlt_lists_snapshot_rev',
    'jhs_vlt_lists_content_hash',
    'jhs_car_status_revision',
    'jhs_car_status_delta',
    'jhs_car_status_data',
    'jhs_vlt_lists_data'
] as const;

const IDB_RECORD_STORE = PERSISTENT_DATA_RECORD_STORE;
const IDB_META_STORE = PERSISTENT_DATA_META_STORE;

function round(value: number, digits = 1): number {
    if (!Number.isFinite(value)) return 0;
    const factor = 10 ** digits;
    return Math.round(value * factor) / factor;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('IndexedDB 请求失败'));
    });
}

function openDatabase(name: string): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(name);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('IndexedDB 打开失败'));
        request.onblocked = () => reject(new Error('IndexedDB 打开被其他标签页阻塞'));
    });
}

function utf8Bytes(value: unknown): number {
    try {
        const text = typeof value === 'string' ? value : JSON.stringify(value);
        if (!text) return 0;
        return new TextEncoder().encode(text).byteLength;
    } catch {
        return 0;
    }
}

/** 测量一个数组/对象 JSON 序列化与近似体积。 */
function measurePayload(value: unknown): { bytes: number; mb: number; stringifyMs: number } {
    const start = performance.now();
    let json: string | undefined;
    try {
        json = JSON.stringify(value);
    } catch {
        json = undefined;
    }
    const stringifyMs = performance.now() - start;
    const bytes = json === undefined ? 0 : new TextEncoder().encode(json).byteLength;
    return { bytes, mb: round(bytes / 1048576, 2), stringifyMs: round(stringifyMs, 2) };
}

async function readPersistentDiagnostics(): Promise<Record<string, unknown>> {
    const started = performance.now();
    let db: IDBDatabase | null = null;
    const namespaces: Record<
        string,
        {
            count: number;
            readMs: number;
            bytesMB: number;
            stringifyMs: number;
            loadedInStore: boolean;
            error?: string;
        }
    > = {};
    try {
        db = await openDatabase(PERSISTENT_DATA_DB_NAME);
        for (const namespace of PERSISTENT_DATA_NAMESPACES) {
            try {
                const readStart = performance.now();
                const tx = db.transaction(IDB_RECORD_STORE, 'readonly');
                const records = (await requestResult(
                    tx.objectStore(IDB_RECORD_STORE).index('namespace').getAll(namespace)
                )) as Array<{ value?: unknown }>;
                const readMs = performance.now() - readStart;
                const measured = measurePayload(records.map((record) => record.value ?? null));
                namespaces[namespace] = {
                    count: records.length,
                    readMs: round(readMs, 2),
                    bytesMB: measured.mb,
                    stringifyMs: measured.stringifyMs,
                    loadedInStore: isPersistentNamespaceLoaded(namespace)
                };
            } catch (error) {
                namespaces[namespace] = {
                    count: -1,
                    readMs: -1,
                    bytesMB: 0,
                    stringifyMs: 0,
                    loadedInStore: isPersistentNamespaceLoaded(namespace),
                    error: error instanceof Error ? error.message : String(error)
                };
            }
        }

        const metaTx = db.transaction(IDB_META_STORE, 'readonly');
        const metaStart = performance.now();
        await requestResult(metaTx.objectStore(IDB_META_STORE).getAll());
        const metaMs = performance.now() - metaStart;

        // 主键单键读取基准：先取一个真实主键做命中 get，再用不存在的键做 miss get。
        let sampleKey: IDBValidKey | undefined;
        try {
            const keysTx = db.transaction(IDB_RECORD_STORE, 'readonly');
            const keys = await requestResult(
                keysTx.objectStore(IDB_RECORD_STORE).getAllKeys(null, 1)
            );
            sampleKey = keys[0];
        } catch {
            sampleKey = undefined;
        }
        let singleKeyGetMs: number | null = null;
        if (sampleKey !== undefined) {
            const start = performance.now();
            const tx = db.transaction(IDB_RECORD_STORE, 'readonly');
            await requestResult(tx.objectStore(IDB_RECORD_STORE).get(sampleKey));
            singleKeyGetMs = round(performance.now() - start, 2);
        }
        const missStart = performance.now();
        const missTx = db.transaction(IDB_RECORD_STORE, 'readonly');
        await requestResult(
            missTx.objectStore(IDB_RECORD_STORE).get('__jhs_io_probe_missing_record__')
        );
        const singleKeyMissGetMs = round(performance.now() - missStart, 2);

        return {
            totalMs: round(performance.now() - started),
            metaReadMs: round(metaMs, 2),
            singleKeyGetMs,
            singleKeyMissGetMs,
            lazyNamespaces: Array.from(LAZY_PERSISTENT_NAMESPACES),
            namespaces
        };
    } catch (error) {
        return {
            totalMs: round(performance.now() - started),
            error: error instanceof Error ? error.message : String(error)
        };
    } finally {
        try {
            db?.close();
        } catch {
            /* ignore */
        }
    }
}

async function readGmDiagnostics(): Promise<Record<string, unknown>> {
    const rows: Record<string, { ms: number; bytes: number; type: string }> = {};
    for (const key of GM_DIAGNOSTIC_KEYS) {
        const start = performance.now();
        try {
            const value = GM_getValue(key, undefined);
            const ms = performance.now() - start;
            rows[key] = {
                ms: round(ms, 2),
                bytes: value === undefined ? 0 : utf8Bytes(value),
                type: value === undefined ? 'undefined' : typeof value
            };
        } catch (error) {
            rows[key] = {
                ms: round(performance.now() - start, 2),
                bytes: 0,
                type: `error:${error instanceof Error ? error.message : String(error)}`
            };
        }
    }
    return {
        note: '只读测量 GM_getValue；不写业务键。大键值可能包含整包快照，耗时会随体积增长。',
        keys: rows
    };
}

/** GM 写基准：仅使用独立临时键，测完立即删除，不触碰任何业务键。 */
async function measureGmWriteDiagnostics(sample: unknown[]): Promise<Record<string, unknown>> {
    const prefix = `__jhs_io_probe_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
    const largePayload = {
        kind: 'jhs-io-probe',
        ts: Date.now(),
        sample: sample.slice(0, 500),
        pad: 'x'.repeat(512 * 1024)
    };
    const cases: Array<{ label: string; value: string | object }> = [
        { label: 'small', value: 'probe-value-1' },
        { label: 'largeJson', value: largePayload }
    ];
    const results: Record<
        string,
        { bytes: number; setMs: number; getMs: number; deleteMs: number | null; error?: string }
    > = {};
    for (const testCase of cases) {
        const key = `${prefix}_${testCase.label}`;
        let deleteMs: number | null = null;
        try {
            const bytes = utf8Bytes(testCase.value);
            const setStart = performance.now();
            GM_setValue(key, testCase.value);
            const setMs = round(performance.now() - setStart, 2);
            const getStart = performance.now();
            const readBack = GM_getValue(key, undefined);
            const getMs = round(performance.now() - getStart, 2);
            const delStart = performance.now();
            if (typeof GM_deleteValue === 'function') {
                GM_deleteValue(key);
            } else {
                // 极旧管理器不支持删除时至少清空临时值，避免留下大载荷。
                GM_setValue(key, '');
            }
            deleteMs = round(performance.now() - delStart, 2);
            results[testCase.label] = {
                bytes,
                setMs,
                getMs,
                deleteMs,
                error: readBack === undefined ? '回读为空' : undefined
            };
        } catch (error) {
            try {
                if (typeof GM_deleteValue === 'function') GM_deleteValue(key);
                else GM_setValue(key, '');
            } catch {
                /* ignore cleanup failure */
            }
            results[testCase.label] = {
                bytes: 0,
                setMs: 0,
                getMs: 0,
                deleteMs,
                error: error instanceof Error ? error.message : String(error)
            };
        }
    }
    return {
        note: '临时键写入测量，测后立即删除；largeJson 约 512KB+ 样本。',
        keys: results
    };
}

async function measureCarList(
    forage: CarListStorage
): Promise<Record<string, unknown> & { sample?: unknown[] }> {
    const meta = await readCarListChunkMeta(forage);
    const start = performance.now();
    let records: unknown[] = [];
    let error: string | undefined;
    let rawRead: Record<string, unknown> | null;
    try {
        records = (await readCarListAll(forage)) as unknown[];
        rawRead = readCarListRawReadDebug() as Record<string, unknown> | null;
    } catch (err) {
        error = err instanceof Error ? err.message : String(err);
        rawRead = readCarListRawReadDebug() as Record<string, unknown> | null;
    }
    const readMs = performance.now() - start;
    const payload = measurePayload(records);
    let sample: unknown[] = records.slice(0, meta ? 500 : Math.min(records.length, 2700));
    let bucketSample: Record<string, unknown> | null = null;
    if (meta) {
        const sampleIndex = meta.generations.findIndex((generation) => generation > 0);
        if (sampleIndex >= 0) {
            try {
                const bucketStart = performance.now();
                const bucketRecords = await readCarListBucket(forage, sampleIndex);
                bucketSample = {
                    bucketIndex: sampleIndex,
                    count: bucketRecords.length,
                    readMs: round(performance.now() - bucketStart, 2)
                };
                if (bucketRecords.length > 0) sample = bucketRecords;
            } catch (err) {
                bucketSample = {
                    error: err instanceof Error ? err.message : String(err)
                };
            }
        }
    }
    return {
        mode: meta ? 'chunked' : 'legacy',
        count: records.length,
        readMs: round(readMs, 2),
        bytes: payload.bytes,
        mb: payload.mb,
        stringifyMs: payload.stringifyMs,
        error,
        meta: meta
            ? {
                  revision: meta.revision,
                  nextSeq: meta.nextSeq,
                  bucketCount: meta.bucketCount,
                  nonEmptyBuckets: meta.generations.filter((generation) => generation > 0)
                      .length
              }
            : null,
        bucketSample,
        rawRead,
        sample
    };
}

async function measureTempIdbWriteBench(sample: unknown[]): Promise<Record<string, unknown>> {
    const name = `__jhs_io_probe_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
    const payload = sample.length > 0 ? sample : [{ carNum: 'PROBE-001', url: 'https://javdb.com/v/probe' }];
    let db: IDBDatabase | null = null;
    try {
        const openStart = performance.now();
        db = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open(name, 1);
            request.onupgradeneeded = () => {
                request.result.createObjectStore('kv');
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error ?? new Error('临时库创建失败'));
            request.onblocked = () => reject(new Error('临时库打开被阻塞'));
        });
        const openMs = performance.now() - openStart;
        const putStart = performance.now();
        await new Promise<void>((resolve, reject) => {
            const tx = db!.transaction('kv', 'readwrite');
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error ?? new Error('临时写入失败'));
            tx.onabort = () => reject(tx.error ?? new Error('临时写入中止'));
            tx.objectStore('kv').put(payload, 'sample');
        });
        const putMs = performance.now() - putStart;
        const getStart = performance.now();
        await new Promise<unknown>((resolve, reject) => {
            const tx = db!.transaction('kv', 'readonly');
            const request = tx.objectStore('kv').get('sample');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error ?? new Error('临时读取失败'));
        });
        const getMs = performance.now() - getStart;
        const payloadSize = measurePayload(payload);
        return {
            payloadCount: payload.length,
            payloadMB: payloadSize.mb,
            openMs: round(openMs, 2),
            putMs: round(putMs, 2),
            getMs: round(getMs, 2)
        };
    } catch (error) {
        return { error: error instanceof Error ? error.message : String(error) };
    } finally {
        try {
            db?.close();
        } catch {
            /* ignore */
        }
        await new Promise<void>((resolve) => {
            try {
                const request = indexedDB.deleteDatabase(name);
                request.onsuccess = () => resolve();
                request.onerror = () => resolve();
                request.onblocked = () => resolve();
            } catch {
                resolve();
            }
            setTimeout(resolve, 2000);
        });
    }
}

/**
 * 执行完整存储 IO 诊断并返回结构化结果。
 * @param forage localforage 存储实例（`storageManager.forage`）
 */
export async function collectStorageIoDiagnostics(
    forage: CarListStorage
): Promise<Record<string, unknown>> {
    const start = performance.now();
    const carListStart = performance.now();
    const carList = await measureCarList(forage);
    const sample = (carList.sample ?? []) as unknown[];
    delete carList.sample;
    const carListMs = performance.now() - carListStart;

    // 串行测量，避免 GM/IDB 并发互相争抢 CPU 与 IPC 掩盖单项耗时。
    const gm = await readGmDiagnostics();
    const gmWriteBench = await measureGmWriteDiagnostics(sample);
    const persistent = await readPersistentDiagnostics();
    const writeBench = await measureTempIdbWriteBench(sample);

    // localStorage 仅做轻量统计
    let localStorageInfo: Record<string, unknown>;
    try {
        let bytes = 0;
        for (let index = 0; index < localStorage.length; index++) {
            const key = localStorage.key(index);
            if (!key) continue;
            bytes += utf8Bytes(key) + utf8Bytes(localStorage.getItem(key) ?? '');
        }
        localStorageInfo = { keys: localStorage.length, bytes };
    } catch (error) {
        localStorageInfo = { error: error instanceof Error ? error.message : String(error) };
    }

    return {
        probeAt: new Date().toISOString(),
        version: typeof GM_info !== 'undefined' ? GM_info.script.version : null,
        origin: location.origin,
        path: location.pathname + location.search,
        totalMs: round(performance.now() - start),
        carList: { ...carList, totalMs: round(carListMs, 2) },
        gm,
        gmWriteBench,
        persistent,
        writeBench,
        localStorage: localStorageInfo,
        notes: [
            '仅执行只读业务键读取 + 临时 GM 键 / 临时独立 IndexedDB 写入基准，测后清理。',
            'GM 存储耗时含 Tampermonkey IPC 与整包反序列化，主要观察大键 vs 小键差异。',
            'PersistentData 逐 namespace 与临时 IDB 基准串行执行，避免并发争抢掩盖单项耗时。'
        ]
    };
}
