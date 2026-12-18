/**
 * 存储管理模块（提取自 archetype/jhs.user.js L228-1080 `class z`）
 *
 * 基于 localforage（IndexedDB）封装，管理番号清单（carList）、黑名单演员
 * （blacklist）、黑名单番号清单（blacklistCarList）、收藏演员
 * （favoriteActresses）、高亮标签（highlightedTags）、标题/评论过滤关键词、
 * 以及全局设置（setting）。并提供数据结构迁移与导入/导出能力。
 *
 * 具体操作已拆分至 src/platform/storage/ 子模块：
 * - car-list-ops.ts：番号清单增删改查
 * - blacklist-ops.ts：黑名单演员增删改查
 * - blacklist-car-list-ops.ts：黑名单番号清单
 * - favorite-actress-ops.ts：收藏演员
 * - keyword-ops.ts：过滤关键词
 * - storage-migrations.ts：数据结构迁移
 *
 * 本文件保留类定义、单例管理、缓存字段、设置读写、导入/导出，
 * 以及指向子模块的薄委托方法。
 *
 * 依赖（已由 src/types/globals.d.ts 声明为 any）：
 * - localforage：IndexedDB 封装库（@require 引入）；
 * - show / utils / clog：运行时全局；
 * - window.cleanCache_filter_actor_actress_car_list / clean_cacheSettingObj：
 *   由 legacy 启动逻辑挂载的缓存清理钩子。
 *
 * 仅 JS→TS 转换与命名优化，控制流与原脚本保持一致。
 */

import { featureFlags } from '@platform/runtime/feature-flags';
import { storageRevision } from '@platform/storage/storage-revision';
import { withExclusiveLock } from '@platform/sync/sync-lock';
import { generateEventId } from '@platform/sync/event-id';
import { restoreBackupEntries } from '@platform/storage/backup-restore';
import {
    CAR_LIST_CHUNK_META_KEY,
    clearCarListChunkStorage,
    isCarListChunkKey,
    readCarListAll
} from '@platform/storage/car-list-store';
import type { CarListChangeEvent, CarRecord, CarSaveInput } from '@platform/storage/car-list-ops';
import {
    batchRemoveCars,
    clearCarWatchStatus,
    getCar,
    getCarList,
    removeCar,
    saveCar,
    saveCarList,
    saveSingleCar,
    updateCarInfo
} from '@platform/storage/car-list-ops';
import type { BlacklistItem } from '@platform/storage/blacklist-ops';
import {
    addBlacklistItem,
    deleteBlacklistItem,
    getBlacklist,
    updateBlacklistItem
} from '@platform/storage/blacklist-ops';
import {
    batchSaveBlacklistCarList,
    getBlacklistCarList,
    removeBlacklistCarList
} from '@platform/storage/blacklist-car-list-ops';
import type { FavoriteActress } from '@platform/storage/favorite-actress-ops';
import {
    addFavoriteActressList,
    getFavoriteActressList,
    removeFavoriteActress,
    removeNewVideoList,
    updateFavoriteActress
} from '@platform/storage/favorite-actress-ops';
import {
    getReviewFilterKeywordList,
    getTitleFilterKeyword,
    saveReviewFilterKeyword,
    saveTitleFilterKeyword
} from '@platform/storage/keyword-ops';
import {
    async_merge_other, clean_no_url_blacklist, runMigrations,
    CURRENT_SCHEMA_VERSION, SCHEMA_VERSION_KEY
} from '@platform/storage/storage-migrations';

// Re-export types for external consumers (importers use `from '../core/storage-manager'`)
export type { CarListChangeEvent, CarRecord, CarSaveInput } from '@platform/storage/car-list-ops';
export type { BlacklistItem } from '@platform/storage/blacklist-ops';
export type { FavoriteActress } from '@platform/storage/favorite-actress-ops';

/** 全局设置对象 */
export interface Setting {
    [key: string]: unknown;
}

export class StorageManager {
    /** 单例实例（原 n.instance） */
    private static instance: StorageManager | null = null;

    /** @internal 存储键（子模块通过 StorageManager 实例访问） */
    readonly car_list_key = 'car_list';
    /** @internal */
    readonly filter_keyword_title_key = 'filter_keyword_title';
    /** @internal */
    readonly filter_keyword_review_key = 'filter_keyword_review';
    /** @internal */
    readonly setting_key = 'setting';
    /** @internal */
    readonly blacklist_key = 'blacklist';
    /** @internal */
    readonly blacklist_car_list_key = 'blacklist_car_list';
    /** @internal */
    readonly favorite_actresses_key = 'favorite_actresses';
    /** @internal */
    readonly highlighted_tags_key = 'highlighted_tags';

    /** localforage 实例（可通过构造函数注入测试替身） */
    /** @internal */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- localforage 无类型声明
    readonly forage: any;

    /** 番号清单缓存（新版） @internal */
    cacheCarList: CarRecord[] | null = null;
    /** 收藏演员缓存（新版） @internal */
    cacheFavoriteActressList: FavoriteActress[] | null = null;
    /** 黑名单番号清单缓存 @internal */
    cache_filter_actor_actress_car_list: CarRecord[] | null = null;
    /** 设置对象缓存 @internal */
    cacheSettingObj: Setting | null = null;

    /**
     * car_list 领域事件监听器集合（规范 5.7：领域事件在**提交后**进程内分发，
     * 允许同一事实有多个消费者）。
     *
     * 历史形态是单槽回调 `carListChangeCallback`，由 CarListReaderPlugin 独占；
     * 多播后多个订阅方互不干扰，且单个监听器抛错不会影响写入路径或其他监听器。
     * @internal
     */
    private carListListeners = new Set<(event: CarListChangeEvent) => void>();

    constructor(forageInstance?: unknown) {
        if (StorageManager.instance) {
            throw new Error('StorageManager已被实例化过了!');
        }
        StorageManager.instance = this;
        this.forage =
            forageInstance ??
            localforage.createInstance({
                driver: localforage.INDEXEDDB,
                name: 'JAV-JHS',
                version: 1,
                storeName: 'appData'
            });
    }

    /**
     * 重置单例（仅限测试）。生产代码不应调用。
     * 允许测试创建新的 StorageManager 实例以隔离各用例。
     */
    static __resetForTesting(): void {
        StorageManager.instance = null;
    }

    /**
     * 注入 car_list 变更回调（**兼容旧 API**：清空既有监听器后只保留这一个）。
     *
     * 新代码请使用 `addCarListChangeListener`（多播、可取消）。
     * @param cb 回调函数，接收变更事件（upsert/delete + 受影响的记录/番号）
     */
    setCarListChangeCallback(cb: (event: CarListChangeEvent) => void): void {
        this.carListListeners.clear();
        this.carListListeners.add(cb);
    }

    /**
     * 订阅 car_list 领域事件（规范 5.7 进程内分发）。
     *
     * 事件在 `forage.setItem` 成功之后发出，即**写入已提交**；监听器同步执行，
     * 抛出的异常被隔离（记录日志后继续通知其余监听器），不会回滚写入。
     *
     * @param cb 监听器
     * @returns 取消订阅函数
     */
    addCarListChangeListener(cb: (event: CarListChangeEvent) => void): () => void {
        this.carListListeners.add(cb);
        return () => {
            this.carListListeners.delete(cb);
        };
    }

    /**
     * 发出 car_list 领域事件（内部使用：由 car-list-ops 在写入成功后调用）。
     *
     * 事件补充 `eventId` / `occurredAt` / `revision`：消费者可据 `eventId` 去重、
     * 据 `revision` 判断是否过期（规范 5.7「集成事件必须带唯一 ID、发生时间、
     * 聚合 ID、版本」的进程内对应物）。
     *
     * @param event 原始变更事件
     */
    emitCarListChange(event: CarListChangeEvent): void {
        const enriched: CarListChangeEvent = {
            ...event,
            eventId: event.eventId ?? generateEventId(),
            occurredAt: event.occurredAt ?? Date.now(),
            revision: event.revision ?? storageRevision.current
        };
        for (const listener of [...this.carListListeners]) {
            try {
                listener(enriched);
            } catch (error: unknown) {
                // 规范 5.7：领域事件是 best-effort；单个消费者失败不得影响
                // 已提交的写入，也不得阻断其他消费者。
                clog.error('car_list 领域事件监听器执行失败', error);
            }
        }
    }

    /** 清空黑名单番号清单缓存，供跨标签页消息和数据迁移后刷新运行时数据。 */
    clearFilterActorActressCarListCache(): void {
        this.cache_filter_actor_actress_car_list = null;
    }

    /** 清空设置缓存，供跨标签页消息和设置保存后刷新运行时数据。 */
    clearSettingCache(): void {
        this.cacheSettingObj = null;
    }

    /** 清空番号清单缓存。 */
    clearCarListCache(): void {
        this.cacheCarList = null;
    }

    /** 清空收藏演员缓存。 */
    clearFavoriteActressListCache(): void {
        this.cacheFavoriteActressList = null;
    }

    // ===== 番号清单（委托至 storage/car-list-ops） =====

    /** 获取全部番号记录。 @returns carList（空时返回 []） */
    async getCarList(): Promise<CarRecord[]> { return getCarList(this); }

    /** 按番号查询单条记录。 @param carNum 番号 @returns 命中记录或 undefined */
    async getCar(carNum: string): Promise<CarRecord | undefined> { return getCar(this, carNum); }

    /**
     * 保存/更新单条番号记录到给定清单（同步，不落库）。
     * @param input 番号保存入参
     * @param list  目标清单（就地修改）
     */
    _saveSingleCar(input: CarSaveInput, list: CarRecord[]): void { saveSingleCar(input, list); }

    /** 保存单条番号并清理关联新作品。 */
    async saveCar(input: CarSaveInput): Promise<void> { return saveCar(this, input); }

    /** 更新已有番号记录信息。 */
    async updateCarInfo(input: CarSaveInput): Promise<void> { return updateCarInfo(this, input); }

    /** 批量保存番号记录。 */
    async saveCarList(inputs: CarSaveInput[]): Promise<void> { return saveCarList(this, inputs); }

    /** 删除单条番号记录。 */
    async removeCar(carNum: string): Promise<boolean> { return removeCar(this, carNum); }
    /** 批量清除「已读」状态（保留记录与其余字段）；@returns 实际清除数 */
    async clearCarWatchStatus(carNums: string[]): Promise<number> {
        return clearCarWatchStatus(this, carNums);
    }

    /** 批量删除番号记录。 */
    async batchRemoveCars(carNums: string[]): Promise<boolean | number> { return batchRemoveCars(this, carNums); }

    // ===== 黑名单演员（委托至 storage/blacklist-ops） =====

    /** 获取黑名单演员列表。 */
    async getBlacklist(): Promise<BlacklistItem[]> { return getBlacklist(this); }

    /** 新增或更新黑名单演员。 */
    async addBlacklistItem(item: BlacklistItem): Promise<void> { return addBlacklistItem(this, item); }

    /** 更新黑名单演员的检查/发布时间。 */
    async updateBlacklistItem(item: BlacklistItem): Promise<void> { return updateBlacklistItem(this, item); }

    /** 按 starId 删除黑名单演员。 */
    async deleteBlacklistItem(starId: string): Promise<void> { return deleteBlacklistItem(this, starId); }

    // ===== 黑名单番号清单（委托至 storage/blacklist-car-list-ops） =====

    /** 获取黑名单番号清单（带缓存）。 */
    async getBlacklistCarList(): Promise<CarRecord[]> { return getBlacklistCarList(this); }

    /** 批量保存黑名单番号清单。 */
    async batchSaveBlacklistCarList(inputs: CarSaveInput[]): Promise<void> { return batchSaveBlacklistCarList(this, inputs); }

    /** 按演员 starId 移除黑名单番号。 */
    async removeBlacklistCarList(starId: string): Promise<void> { return removeBlacklistCarList(this, starId); }

    // ===== 收藏演员（委托至 storage/favorite-actress-ops） =====

    /** 获取收藏演员列表。 */
    async getFavoriteActressList(): Promise<FavoriteActress[]> { return getFavoriteActressList(this); }

    /** 同步收藏演员，补全头像/类别并更正名字。 */
    async addFavoriteActressList(inputs: FavoriteActress[]): Promise<number> { return addFavoriteActressList(this, inputs); }

    /** 移除收藏演员。 */
    async removeFavoriteActress(starId: string): Promise<boolean> { return removeFavoriteActress(this, starId); }

    /** 更新收藏演员信息（仅更新提供的字段）。 */
    async updateFavoriteActress(item: FavoriteActress): Promise<boolean | void> { return updateFavoriteActress(this, item); }

    /** 从收藏演员的新作品列表中移除指定番号。 */
    async removeNewVideoList(carNums: string[]): Promise<void> { return removeNewVideoList(this, carNums); }

    // ===== 高亮标签 =====

    async getHighlightedTags(): Promise<string[]> {
        return (await this.forage.getItem(this.highlighted_tags_key)) || [];
    }

    async setHighlightedTags(tags: string[]): Promise<string[]> {
        return await this.forage.setItem(this.highlighted_tags_key, tags);
    }

    // ===== 过滤关键词（委托至 storage/keyword-ops） =====

    /** 保存标题过滤关键词，并清理命中前缀的关联新作品。 */
    async saveTitleFilterKeyword(keyword: string | string[]): Promise<void | null> { return saveTitleFilterKeyword(this, keyword); }

    /** 保存评论过滤关键词。 */
    async saveReviewFilterKeyword(keyword: string | string[]): Promise<string[]> { return saveReviewFilterKeyword(this, keyword); }

    /** 获取标题过滤关键词列表。 */
    async getTitleFilterKeyword(): Promise<string[]> { return getTitleFilterKeyword(this); }

    /** 获取评论过滤关键词列表。 */
    async getReviewFilterKeywordList(): Promise<string[]> { return getReviewFilterKeywordList(this); }

    // ===== 设置 =====

    /**
     * 读取设置项（带缓存）。
     * @param key          设置键（null 返回整个设置对象）
     * @param defaultValue 键不存在时的返回值
     * @returns 布尔/数值/原值，或 defaultValue
     */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- 30+ callers across plugins rely on any return
    async getSetting(key: string | null = null, defaultValue?: any): Promise<any> {
        if (!this.cacheSettingObj) {
            this.cacheSettingObj = (await this.forage.getItem(this.setting_key)) || {};
        }
        const setting = featureFlags.storageCacheDeepCopy
            ? utils.copyObj(this.cacheSettingObj!)
            : this.cacheSettingObj!;
        if (key === null) {
            return setting;
        }
        const val = setting[key];
        // 显式保存的假值（false / 0 / 空串）必须能读回：用 nullish 判定而非真值判定
        if (val !== undefined && val !== null) {
            if (val === 'true' || val === 'false') {
                return val.toLowerCase() === 'true';
            } else if (typeof val != 'string' || val.trim() === '' || isNaN(Number(val))) {
                return val;
            } else {
                return Number(val);
            }
        } else {
            return defaultValue;
        }
    }

    /**
     * 保存整个设置对象并使缓存失效。
     * @param setting 设置对象（为空时提示错误）
     */
    async saveSetting(setting: Setting): Promise<void> {
        if (setting) {
            await this.forage.setItem(this.setting_key, setting);
        // doc/39：设置写入只递增「设置修订号」（远程帧仅失效设置缓存，不动数据缓存）
        storageRevision.incrementSettings();
            window.clean_cacheSettingObj();
        } else {
            show.error('设置对象为空');
        }
    }

    /**
     * 保存单个设置项。
     * @param key   设置键
     * @param value 设置值
     */
    async saveSettingItem(key: string, value: unknown): Promise<void> {
        if (!key) {
            show.error('key 不能为空');
            return;
        }
        // 整份设置的无锁读改写会在并发保存时互相覆盖（doc/81 P2-2）
        await withExclusiveLock('jhs:setting-write', async () => {
            const setting = await this.getSetting();
            setting[key] = value;
            await this.saveSetting(setting);
            window.clean_cacheSettingObj();
        });
    }

    // ===== 导入/导出 =====

    /**
     * 恢复全部备份键并逐键回读校验；写入失败时补偿本次涉及的键。
     * 不清空备份未涉及的数据；不宣称跨存储、跨崩溃的全局原子性。
     */
    async importData(data: Record<string, unknown>): Promise<void> {
        if (typeof data !== 'object' || data === null || Array.isArray(data)) {
            throw new Error('备份数据格式非法：必须是键值对对象');
        }
        await withExclusiveLock('jhs-backup-import', async () => {
            try {
                await restoreBackupEntries(this.forage, data);
                // 备份始终使用逻辑键 car_list：恢复成功后清理旧分桶，避免 manifest
                // 仍指向导入前的旧桶；清理顺序为先删 manifest，使读取立即回退到新 legacy 键。
                if (Object.prototype.hasOwnProperty.call(data, this.car_list_key)) {
                    await clearCarListChunkStorage(this.forage);
                }
            } finally {
                // 补偿失败也不能继续使用导入前的缓存伪装成恢复成功。
                this.cacheCarList = null;
                this.cacheFavoriteActressList = null;
                this.cache_filter_actor_actress_car_list = null;
                this.cacheSettingObj = null;
                storageRevision.increment();
                storageRevision.incrementSettings();
            }
            await this.runMigrations();
            const version: unknown = await this.forage.getItem(SCHEMA_VERSION_KEY);
            if (typeof version !== 'number' || version < CURRENT_SCHEMA_VERSION) {
                throw new Error('备份已写入，但数据结构迁移未完成；请保留原备份并查看错误日志');
            }
        });
    }

    async exportData(): Promise<Record<string, unknown>> {
        const data: Record<string, unknown> = {};
        await this.forage.iterate((value: unknown, key: string) => {
            data[key] = value;
        });
        // 分桶模式导出为逻辑键 car_list（聚合全部桶并剔除内部 manifest/桶键），
        // 保持旧备份格式与导入/跨版本兼容。
        if (Object.prototype.hasOwnProperty.call(data, CAR_LIST_CHUNK_META_KEY)) {
            const records = await readCarListAll(this.forage);
            for (const key of Object.keys(data)) {
                if (isCarListChunkKey(key)) delete data[key];
            }
            data[this.car_list_key] = records;
        }
        if (Object.keys(data).length === 0) {
            throw new Error('没有可导出的数据');
        }
        return data;
    }

    // ===== 数据结构迁移（委托至 storage/storage-migrations） =====

    /** 版本化数据迁移入口。 */
    async runMigrations(): Promise<void> { return runMigrations(this); }

    /** 清理无 url 的黑名单番号与冗余字段（key/recordTime→createTime）。 */
    async clean_no_url_blacklist(): Promise<void> { return clean_no_url_blacklist(this); }

    /** 清理设置中的冗余键（旧定时任务配置项与 downPath115）。 */
    async async_merge_other(): Promise<void> { return async_merge_other(this); }
}
