/**
 * JavDB 大型持久数据存储门面。
 *
 * PersistentDataStore 类与命名空间常量位于 `persistent-data-store-core.ts`；
 * 本文件负责单例、启动/备份协调与旧 localStorage 兼容读写 helper。
 * 大型缓存和恢复日志从 JavDB Origin 的 localStorage 迁移到独立 IndexedDB，
 * 不触碰现有的 JAV-JHS/appData 或 MissAV-CarStatus 数据库。
 */

import {
    PersistentDataStore,
    type PersistentNamespace
} from '@platform/storage/persistent-data-store-core';

export {
    PERSISTENT_DATA_DB_NAME,
    PERSISTENT_DATA_DB_VERSION,
    PERSISTENT_DATA_RECORD_STORE,
    PERSISTENT_DATA_META_STORE
} from '@platform/storage/persistent-data-backend';
export type {
    PersistentDataBackend,
    PersistentDataMeta,
    PersistentDataRecord
} from '@platform/storage/persistent-data-backend';
export {
    LAZY_PERSISTENT_NAMESPACES,
    PERSISTENT_DATA_NAMESPACES,
    PersistentDataStore,
    getPersistentNamespaceForLegacyKey
} from '@platform/storage/persistent-data-store-core';
export type { PersistentNamespace } from '@platform/storage/persistent-data-store-core';

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function reportPersistenceError(error: unknown): void {
    const logger = typeof window !== 'undefined' && window.clog ? window.clog : null;
    if (logger) {
        logger.error('持久数据写入 IndexedDB 失败', error);
    } else {
        console.error('持久数据写入 IndexedDB 失败', error);
    }
}

export const persistentDataStore = new PersistentDataStore();

/** 等待当前页已发起的持久数据写入后再执行备份。 */
export async function flushPersistentData(): Promise<void> {
    if (persistentDataStore.isActive) await persistentDataStore.flush();
}

/** 按需加载指定持久数据 namespace（未激活旧路径时为空操作）。 */
export async function ensurePersistentNamespaceLoaded(
    namespace: PersistentNamespace
): Promise<void> {
    if (persistentDataStore.isActive && persistentDataStore.isInitialized) {
        await persistentDataStore.ensureNamespaceLoaded(namespace);
    }
}

/** namespace 是否已加载（旧 localStorage 回退路径恒为 true）。 */
export function isPersistentNamespaceLoaded(namespace: PersistentNamespace): boolean {
    if (!persistentDataStore.isActive || !persistentDataStore.isInitialized) return true;
    return persistentDataStore.isNamespaceLoaded(namespace);
}

/** 单键异步读取（lazy namespace 用）；未激活时回退旧 localStorage 映射。 */
export async function readPersistentEntry<T>(
    namespace: PersistentNamespace,
    entryKey: string,
    legacyKey: string
): Promise<T | undefined> {
    if (persistentDataStore.isActive) {
        return persistentDataStore.readEntry<T>(namespace, entryKey);
    }
    try {
        const raw = localStorage.getItem(legacyKey);
        if (!raw) return undefined;
        const value: unknown = JSON.parse(raw);
        return isRecord(value) ? (value[entryKey] as T) : undefined;
    } catch {
        return undefined;
    }
}

/**
 * 批量单键异步读取（懒加载 namespace 用）；未激活时只解析一次旧 localStorage 映射。
 * 返回仅包含命中条目的映射，缺失键不出现，调用方按 undefined 处理。
 */
export async function readPersistentEntries<T>(
    namespace: PersistentNamespace,
    entryKeys: readonly string[],
    legacyKey: string
): Promise<Record<string, T>> {
    const result = Object.create(null) as Record<string, T>;
    if (entryKeys.length === 0) return result;
    if (persistentDataStore.isActive) {
        return persistentDataStore.readEntries<T>(namespace, entryKeys);
    }
    try {
        const raw = localStorage.getItem(legacyKey);
        if (!raw) return result;
        const value: unknown = JSON.parse(raw);
        if (!isRecord(value)) return result;
        for (const entryKey of entryKeys) {
            if (Object.prototype.hasOwnProperty.call(value, entryKey)) {
                result[entryKey] = value[entryKey] as T;
            }
        }
    } catch {
        /* 旧 localStorage 损坏按无缓存处理，与 readPersistentEntry 一致 */
    }
    return result;
}

/** 读取已迁移 namespace；迁移未激活时返回 localStorage 的兼容副本。 */
export function readPersistentMap<T>(namespace: PersistentNamespace, legacyKey: string): Record<string, T> {
    if (persistentDataStore.isActive) return persistentDataStore.getNamespace<T>(namespace);
    try {
        const raw = localStorage.getItem(legacyKey);
        if (!raw) return {};
        const value: unknown = JSON.parse(raw);
        return isRecord(value) ? (value as Record<string, T>) : {};
    } catch {
        return {};
    }
}

/** 写入一个大型缓存条目；迁移未激活时保留旧 localStorage 兼容路径。 */
export function writePersistentEntry<T>(
    namespace: PersistentNamespace,
    legacyKey: string,
    entryKey: string,
    value: T
): void {
    if (persistentDataStore.isActive) {
        void persistentDataStore.set(namespace, entryKey, value).catch(reportPersistenceError);
        return;
    }
    try {
        const cache = readPersistentMap<T>(namespace, legacyKey);
        cache[entryKey] = value;
        localStorage.setItem(legacyKey, JSON.stringify(cache));
    } catch (error) {
        reportPersistenceError(error);
    }
}

/** 替换一个 namespace；用于访问记录等需要淘汰旧条目的缓存。 */
export function replacePersistentMap<T>(
    namespace: PersistentNamespace,
    legacyKey: string,
    values: Record<string, T>
): void {
    if (persistentDataStore.isActive) {
        void persistentDataStore.replaceNamespace(namespace, values).catch(reportPersistenceError);
        return;
    }
    try {
        localStorage.setItem(legacyKey, JSON.stringify(values));
    } catch (error) {
        reportPersistenceError(error);
    }
}

/** 读取单条恢复数据；迁移未激活时解析旧 key。 */
export function readPersistentValue<T>(
    namespace: PersistentNamespace,
    entryKey: string,
    legacyKey: string
): T | null {
    if (persistentDataStore.isActive) return persistentDataStore.get<T>(namespace, entryKey) ?? null;
    try {
        const raw = localStorage.getItem(legacyKey);
        return raw ? (JSON.parse(raw) as T) : null;
    } catch {
        return null;
    }
}

/** 写入单条恢复数据；迁移未激活时保留旧 key。 */
export function writePersistentValue<T>(
    namespace: PersistentNamespace,
    entryKey: string,
    legacyKey: string,
    value: T
): void {
    if (persistentDataStore.isActive) {
        void persistentDataStore.set(namespace, entryKey, value).catch(reportPersistenceError);
        return;
    }
    try {
        localStorage.setItem(legacyKey, JSON.stringify(value));
    } catch (error) {
        reportPersistenceError(error);
    }
}

/** 写入单条恢复数据并等待 IndexedDB 提交；用于不可丢失的操作前恢复日志。 */
export async function writePersistentValueAndWait<T>(
    namespace: PersistentNamespace,
    entryKey: string,
    legacyKey: string,
    value: T
): Promise<void> {
    if (persistentDataStore.isActive) {
        await persistentDataStore.set(namespace, entryKey, value);
        return;
    }
    localStorage.setItem(legacyKey, JSON.stringify(value));
}

/** 删除单条恢复数据。 */
export function removePersistentValue(
    namespace: PersistentNamespace,
    entryKey: string,
    legacyKey: string
): void {
    if (persistentDataStore.isActive) {
        void persistentDataStore.delete(namespace, entryKey).catch(reportPersistenceError);
        return;
    }
    try {
        localStorage.removeItem(legacyKey);
    } catch (error) {
        reportPersistenceError(error);
    }
}


/** 读取按前缀拆分的旧版条目。 */
export function readPersistentPrefix<T>(
    namespace: PersistentNamespace,
    legacyPrefix: string
): Record<string, T> {
    if (persistentDataStore.isActive) return persistentDataStore.getNamespace<T>(namespace);
    const result: Record<string, T> = {};
    try {
        for (let index = 0; index < localStorage.length; index++) {
            const key = localStorage.key(index);
            if (!key?.startsWith(legacyPrefix)) continue;
            try {
                const raw = localStorage.getItem(key);
                if (raw !== null && raw !== '') {
                    result[key.slice(legacyPrefix.length)] = JSON.parse(raw) as T;
                }
            } catch {
                /* 单条损坏数据不阻断其他日志读取 */
            }
        }
    } catch {
        /* localStorage 不可用 */
    }
    return result;
}

/** 清理按前缀拆分的旧版条目。 */
export function clearPersistentPrefix(
    namespace: PersistentNamespace,
    legacyPrefix: string
): void {
    if (persistentDataStore.isActive) {
        void persistentDataStore.clearNamespace(namespace).catch(reportPersistenceError);
    }
    try {
        const keys: string[] = [];
        for (let index = 0; index < localStorage.length; index++) {
            const key = localStorage.key(index);
            if (key?.startsWith(legacyPrefix)) keys.push(key);
        }
        for (const key of keys) localStorage.removeItem(key);
    } catch (error) {
        reportPersistenceError(error);
    }
}

/** 清理整个 namespace 及其兼容 localStorage key。 */
export function clearPersistentNamespace(
    namespace: PersistentNamespace,
    legacyKey: string
): void {
    if (persistentDataStore.isActive) {
        void persistentDataStore.clearNamespace(namespace).catch(reportPersistenceError);
    }
    try {
        localStorage.removeItem(legacyKey);
    } catch (error) {
        reportPersistenceError(error);
    }
}
