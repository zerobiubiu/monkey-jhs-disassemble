/**
 * 「MissAV 收藏 → JavDB 影片卡片」本地映射缓存与实时采集。
 *
 * 存储载体：迁移至统一持久数据存储 `JAV-JHS-PersistentData` 的 `missavSavedJavdb` 命名空间
 * （懒加载、随 WebDAV / Git / 本地 JSON 自动备份与恢复、在设置中心「缓存管理」中统计与清理），
 * 并保留对旧版独立 IDB `JAV-JHS-MissavSavedCache` 的一次性无损迁移。
 *
 * 刻意继续隔离 `JAV-JHS`（`vlt_inventory` / `car_list`），绝不触发 VLT 自动回推或 501 条上限。
 */

import { normalizeCarNum } from '@kernel/car-num';
import { siteSelector } from '@platform/site/selectors';
import {
    clearPersistentNamespace,
    ensurePersistentNamespaceLoaded,
    persistentDataStore,
    readPersistentEntries,
    readPersistentMap,
    writePersistentEntry
} from '@platform/storage/persistent-data-store';

import {
    getDetailCarNum
} from '@plugins/car-status-sync/javdb-saved/javdb-missav-saved-render';
import type { MissavSavedIndex } from '@plugins/car-status-sync/missav-saved-protocol';

import { parseMovieItem, type JavdbListMovie } from './missav-saved-list-search';

/** 持久数据命名空间名（与 `persistent-data-store-core.ts` 对齐）。 */
export const MSL_CACHE_NAMESPACE = 'missavSavedJavdb' as const;
/** 设置中心「缓存管理」与旧 localStorage 兼容键名。 */
export const MSL_CACHE_LEGACY_KEY = 'jhs_missav_saved_javdb_cache';

/** 旧版独立 IndexedDB 常量（仅用于一次性迁移与清理）。 */
export const MSL_CACHE_DB_NAME = 'JAV-JHS-MissavSavedCache';
export const MSL_CACHE_DB_VERSION = 1;
export const MSL_CACHE_STORE_NAME = 'movies';

/** 单条本地缓存记录（永久有效；仅记录缺失/异常或打开对应详情页核对时刷新）。 */
export type MissavSavedJavdbCacheEntry =
    | { carNum: string; status: 'hit'; movie: JavdbListMovie; fetchedAt: number }
    | { carNum: string; status: 'miss'; fetchedAt: number };

/** 本页内存去重表：避免 MutationObserver 高频回调重复读写 IDB。 */
const harvestedSignatures = new Map<string, string>();
let legacyMigrationPromise: Promise<void> | null = null;

/** 判断缓存记录是否有效（永久不过期；仅缺失、结构异常或非有限时间戳返回 false 以触发补查）。 */
export function isCacheEntryFresh(
    entry: MissavSavedJavdbCacheEntry | undefined | null
): boolean {
    if (
        !entry ||
        typeof entry.carNum !== 'string' ||
        !entry.carNum ||
        typeof entry.fetchedAt !== 'number' ||
        !Number.isFinite(entry.fetchedAt)
    ) {
        return false;
    }
    if (entry.status === 'hit') return isValidMovie(entry.movie);
    return entry.status === 'miss';
}

function isValidMovie(value: unknown): value is JavdbListMovie {
    if (!value || typeof value !== 'object') return false;
    const movie = value as Partial<JavdbListMovie>;
    return (
        typeof movie.id === 'string' &&
        movie.id.length > 0 &&
        typeof movie.href === 'string' &&
        movie.href.startsWith('/v/') &&
        typeof movie.carNum === 'string' &&
        movie.carNum.length > 0
    );
}

function normalizeCacheRow(raw: unknown): MissavSavedJavdbCacheEntry | null {
    if (!raw || typeof raw !== 'object') return null;
    const row = raw as Partial<MissavSavedJavdbCacheEntry>;
    const carNum = typeof row.carNum === 'string' ? normalizeCarNum(row.carNum, 'upper') : '';
    if (!carNum || typeof row.fetchedAt !== 'number' || !Number.isFinite(row.fetchedAt)) return null;
    if (row.status === 'hit' && isValidMovie(row.movie)) {
        return { carNum, status: 'hit', movie: row.movie, fetchedAt: row.fetchedAt };
    }
    if (row.status === 'miss') {
        return { carNum, status: 'miss', fetchedAt: row.fetchedAt };
    }
    return null;
}

/** 构造用于判断是否需要刷新落盘的轻量特征签名。 */
function movieHarvestSignature(movie: JavdbListMovie): string {
    return `${movie.id}|${movie.coverUrl ? 1 : 0}|${movie.scoreText}|${movie.playableText}|${movie.tags.map((t) => t.text).join(',')}`;
}

/** 判断新采集的命中条目是否值得覆盖已有缓存（永不过期，仅在缺失/异常/字段补全或影片 ID 变更时写入）。 */
export function shouldUpdateHarvestedEntry(
    existing: MissavSavedJavdbCacheEntry | undefined | null,
    incoming: JavdbListMovie
): boolean {
    if (!existing || existing.status === 'miss' || !isValidMovie(existing.movie)) return true;
    const oldMovie = existing.movie;
    if (oldMovie.id !== incoming.id) return true;
    if (!oldMovie.coverUrl && incoming.coverUrl) return true;
    if (!oldMovie.title && incoming.title) return true;
    if (!oldMovie.scoreText && incoming.scoreText) return true;
    if (!oldMovie.releaseDate && incoming.releaseDate) return true;
    if (oldMovie.tags.length === 0 && incoming.tags.length > 0) return true;
    return false;
}

/** 检查旧版独立缓存库是否真实存在（避免无谓创建空库）。 */
async function hasLegacyCacheDb(): Promise<boolean> {
    if (typeof indexedDB === 'undefined') return false;
    if (typeof indexedDB.databases === 'function') {
        try {
            const list = await indexedDB.databases();
            return list.some((db) => db?.name === MSL_CACHE_DB_NAME);
        } catch {
            return false;
        }
    }
    return false;
}

function readLegacyCacheDbRows(): Promise<MissavSavedJavdbCacheEntry[]> {
    return new Promise((resolve) => {
        let req: IDBOpenDBRequest;
        try {
            req = indexedDB.open(MSL_CACHE_DB_NAME);
        } catch {
            resolve([]);
            return;
        }
        req.onupgradeneeded = () => {
            // 若数据库原本不存在，立即中止避免留下空库
            req.transaction?.abort();
        };
        req.onerror = () => resolve([]);
        req.onsuccess = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(MSL_CACHE_STORE_NAME)) {
                db.close();
                resolve([]);
                return;
            }
            try {
                const tx = db.transaction(MSL_CACHE_STORE_NAME, 'readonly');
                const getAll = tx.objectStore(MSL_CACHE_STORE_NAME).getAll();
                getAll.onsuccess = () => {
                    const rows = Array.isArray(getAll.result) ? getAll.result : [];
                    const entries: MissavSavedJavdbCacheEntry[] = [];
                    for (const raw of rows) {
                        const normalized = normalizeCacheRow(raw);
                        if (normalized) entries.push(normalized);
                    }
                    db.close();
                    resolve(entries);
                };
                getAll.onerror = () => {
                    db.close();
                    resolve([]);
                };
            } catch {
                db.close();
                resolve([]);
            }
        };
    });
}

/** 一次性将旧版 `JAV-JHS-MissavSavedCache` 数据无损迁入 `missavSavedJavdb` 并删旧库。 */
export function migrateLegacyMissavSavedCacheIfNeeded(): Promise<void> {
    if (legacyMigrationPromise) return legacyMigrationPromise;
    if (!persistentDataStore.isActive || !persistentDataStore.isInitialized) {
        return Promise.resolve();
    }
    legacyMigrationPromise = (async () => {
        if (!(await hasLegacyCacheDb())) return;
        const legacyRows = await readLegacyCacheDbRows();
        if (legacyRows.length > 0) {
            await ensurePersistentNamespaceLoaded(MSL_CACHE_NAMESPACE);
            const current = readPersistentMap<unknown>(MSL_CACHE_NAMESPACE, MSL_CACHE_LEGACY_KEY);
            const toWrite: { namespace: string; entryKey: string; value: MissavSavedJavdbCacheEntry }[] = [];
            for (const entry of legacyRows) {
                const existing = normalizeCacheRow(current[entry.carNum]);
                if (!existing || existing.fetchedAt < entry.fetchedAt) {
                    toWrite.push({
                        namespace: MSL_CACHE_NAMESPACE,
                        entryKey: entry.carNum,
                        value: entry
                    });
                }
            }
            if (toWrite.length > 0) {
                await persistentDataStore.setMany(toWrite);
            }
        }
        try {
            indexedDB.deleteDatabase(MSL_CACHE_DB_NAME);
        } catch {
            /* 忽略删除旧库失败 */
        }
    })().catch(() => undefined);
    return legacyMigrationPromise;
}

/** 测试隔离用：重置一次性内存去重与迁移标记。 */
export function resetMissavSavedCacheRuntimeState(): void {
    harvestedSignatures.clear();
    legacyMigrationPromise = null;
}

/** 读取全部本地缓存映射（含旧版 IDB 一次性迁移）。 */
export async function loadAllMissavSavedCache(): Promise<Map<string, MissavSavedJavdbCacheEntry>> {
    await migrateLegacyMissavSavedCacheIfNeeded();
    await ensurePersistentNamespaceLoaded(MSL_CACHE_NAMESPACE);
    const rawMap = readPersistentMap<unknown>(MSL_CACHE_NAMESPACE, MSL_CACHE_LEGACY_KEY);
    const map = new Map<string, MissavSavedJavdbCacheEntry>();
    for (const [key, raw] of Object.entries(rawMap)) {
        if (!raw || typeof raw !== 'object') continue;
        const entry = normalizeCacheRow(raw) ?? normalizeCacheRow({ ...raw, carNum: key });
        if (entry) map.set(entry.carNum, entry);
    }
    return map;
}

/** 批量懒读取指定番号的缓存条目（不触发整表加载）。 */
export async function readMissavSavedCacheEntries(
    carNums: readonly string[]
): Promise<Map<string, MissavSavedJavdbCacheEntry>> {
    await migrateLegacyMissavSavedCacheIfNeeded();
    const keys = Array.from(
        new Set(carNums.map((item) => normalizeCarNum(item, 'upper')).filter(Boolean))
    );
    const result = new Map<string, MissavSavedJavdbCacheEntry>();
    if (keys.length === 0) return result;
    const rawMap = await readPersistentEntries<unknown>(
        MSL_CACHE_NAMESPACE,
        keys,
        MSL_CACHE_LEGACY_KEY
    );
    for (const [key, raw] of Object.entries(rawMap)) {
        if (!raw || typeof raw !== 'object') continue;
        const entry = normalizeCacheRow(raw) ?? normalizeCacheRow({ ...raw, carNum: key });
        if (entry) result.set(entry.carNum, entry);
    }
    return result;
}

/** 写入单条命中/未命中缓存。 */
export async function putMissavSavedCacheEntry(entry: MissavSavedJavdbCacheEntry): Promise<void> {
    await putMissavSavedCacheEntries([entry]);
}

/** 批量写入命中/未命中缓存（一次事务落盘）。 */
export async function putMissavSavedCacheEntries(
    entries: readonly MissavSavedJavdbCacheEntry[]
): Promise<void> {
    if (entries.length === 0) return;
    const normalized = entries
        .map((entry) => {
            const carNum = normalizeCarNum(entry.carNum, 'upper');
            return carNum ? { ...entry, carNum } : null;
        })
        .filter((entry): entry is MissavSavedJavdbCacheEntry => entry !== null);
    if (normalized.length === 0) return;

    if (persistentDataStore.isActive && persistentDataStore.isInitialized) {
        await persistentDataStore.setMany(
            normalized.map((entry) => ({
                namespace: MSL_CACHE_NAMESPACE,
                entryKey: entry.carNum,
                value: entry
            }))
        );
        return;
    }
    if (normalized.length === 1) {
        writePersistentEntry(MSL_CACHE_NAMESPACE, MSL_CACHE_LEGACY_KEY, normalized[0].carNum, normalized[0]);
        return;
    }
    const existing = readPersistentMap<MissavSavedJavdbCacheEntry>(
        MSL_CACHE_NAMESPACE,
        MSL_CACHE_LEGACY_KEY
    );
    for (const entry of normalized) existing[entry.carNum] = entry;
    try {
        localStorage.setItem(MSL_CACHE_LEGACY_KEY, JSON.stringify(existing));
    } catch {
        /* 兼容路径存储不可用时静默跳过 */
    }
}

/** 批量删除指定番号缓存（如强制刷新本页）。 */
export async function deleteMissavSavedCacheEntries(carNums: readonly string[]): Promise<void> {
    const normalized = Array.from(
        new Set(carNums.map((item) => normalizeCarNum(item, 'upper')).filter(Boolean))
    );
    if (normalized.length === 0) return;
    for (const key of normalized) harvestedSignatures.delete(key);

    if (persistentDataStore.isActive && persistentDataStore.isInitialized) {
        for (const key of normalized) {
            await persistentDataStore.delete(MSL_CACHE_NAMESPACE, key);
        }
        return;
    }
    const existing = readPersistentMap<MissavSavedJavdbCacheEntry>(
        MSL_CACHE_NAMESPACE,
        MSL_CACHE_LEGACY_KEY
    );
    for (const key of normalized) delete existing[key];
    try {
        localStorage.setItem(MSL_CACHE_LEGACY_KEY, JSON.stringify(existing));
    } catch {
        /* 忽略存储异常 */
    }
}

/** 清空整张本地映射缓存（并重置内存去重签名）。 */
export async function clearMissavSavedCache(): Promise<void> {
    harvestedSignatures.clear();
    await clearPersistentNamespace(MSL_CACHE_NAMESPACE, MSL_CACHE_LEGACY_KEY);
}

/**
 * 浏览任意 JavDB 列表/首页/搜索/榜单/推荐页时，实时收集命中的 MissAV 收藏卡片元数据。
 *
 * 仅收录 `index.byCarNum` 中存在的番号（控制体积、不污染备份），
 * 经内存签名去重与批量懒查比较后再一次性写入，避免高频 DOM 变动拖慢页面。
 */
export async function harvestMissavSavedCardsFromDom(
    index: MissavSavedIndex | null,
    root: ParentNode = document
): Promise<number> {
    if (!index || !index.ready || index.byCarNum.size === 0) return 0;

    const candidates = new Map<string, JavdbListMovie>();
    root.querySelectorAll(siteSelector('parsedItem')).forEach((item: Element) => {
        const rawCode = item.querySelector(siteSelector('listTitleStrong'))?.textContent?.trim() ?? '';
        if (!rawCode) return;
        const carNum = normalizeCarNum(rawCode, 'upper');
        if (!carNum || !index.byCarNum.has(carNum) || candidates.has(carNum)) return;

        const movie = parseMovieItem(item);
        if (!movie || movie.carNum !== carNum) return;
        const sig = movieHarvestSignature(movie);
        if (harvestedSignatures.get(carNum) === sig) return;
        candidates.set(carNum, movie);
    });

    if (candidates.size === 0) return 0;
    const carNums = Array.from(candidates.keys());
    const existingMap = await readMissavSavedCacheEntries(carNums);
    const now = Date.now();
    const toWrite: MissavSavedJavdbCacheEntry[] = [];

    for (const [carNum, movie] of candidates) {
        const sig = movieHarvestSignature(movie);
        if (shouldUpdateHarvestedEntry(existingMap.get(carNum), movie)) {
            toWrite.push({ carNum, status: 'hit', movie, fetchedAt: now });
        }
        harvestedSignatures.set(carNum, sig);
    }

    if (toWrite.length === 0) return 0;
    await putMissavSavedCacheEntries(toWrite);
    return toWrite.length;
}

/**
 * 浏览 JavDB 详情页（`/v/<id>`）时，若当前番号在 MissAV 收藏镜像中，补录或升级本地缓存。
 * 不覆盖已有更完整的列表卡片信息（如星级与磁链标签）。
 */
export async function harvestMissavSavedDetailFromDom(
    index: MissavSavedIndex | null,
    root: ParentNode = document,
    pathname: string = window.location.pathname
): Promise<boolean> {
    if (!index || !index.ready || index.byCarNum.size === 0) return false;
    const match = /^\/v\/([A-Za-z0-9_-]+)(?:[/?#].*)?$/.exec(pathname.trim());
    if (!match) return false;

    const rawCode = getDetailCarNum(root);
    const carNum = normalizeCarNum(rawCode, 'upper');
    if (!carNum || !index.byCarNum.has(carNum)) return false;

    const id = match[1];
    const existingMap = await readMissavSavedCacheEntries([carNum]);
    const existing = existingMap.get(carNum);

    const coverEl = root.querySelector<HTMLImageElement>(siteSelector('detailCoverImg'));
    const coverSrc = coverEl?.getAttribute('src')?.trim() ?? '';
    const coverUrl = /^https?:\/\//i.test(coverSrc) ? coverSrc : '';
    const titleEl =
        root.querySelector(siteSelector('detailCurrentTitle')) ??
        root.querySelector(siteSelector('detailOriginTitle')) ??
        root.querySelector(siteSelector('detailTitle'));
    const rawTitle = (titleEl?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const title = rawTitle.startsWith(carNum) ? rawTitle.slice(carNum.length).trim() : rawTitle;
    const releaseDate = (root.querySelector(siteSelector('detailPublishTime'))?.textContent ?? '')
        .replace(/\s+/g, ' ')
        .trim();

    // 每次打开该番号详情页都核对权威详情字段（id/href/title/coverUrl/releaseDate），
    // 有变化则刷新缓存并保留列表独有字段（评分/星级/可播标记/磁链标签）。
    if (existing && existing.status === 'hit' && isValidMovie(existing.movie)) {
        const nextHref = `/v/${id}`;
        const merged: JavdbListMovie = {
            ...existing.movie,
            id: id || existing.movie.id,
            href: nextHref,
            title: title || existing.movie.title,
            coverUrl: coverUrl || existing.movie.coverUrl,
            releaseDate: releaseDate || existing.movie.releaseDate
        };
        if (
            merged.id === existing.movie.id &&
            merged.href === existing.movie.href &&
            merged.title === existing.movie.title &&
            merged.coverUrl === existing.movie.coverUrl &&
            merged.releaseDate === existing.movie.releaseDate
        ) {
            return false;
        }
        await putMissavSavedCacheEntry({
            carNum,
            status: 'hit',
            movie: merged,
            fetchedAt: Date.now()
        });
        return true;
    }

    const movie: JavdbListMovie = {
        id,
        href: `/v/${id}`,
        carNum,
        title,
        coverUrl,
        scoreText: '',
        stars: [],
        releaseDate,
        playableText: '',
        playableClass: '',
        tags: []
    };
    await putMissavSavedCacheEntry({
        carNum,
        status: 'hit',
        movie,
        fetchedAt: Date.now()
    });
    return true;
}
