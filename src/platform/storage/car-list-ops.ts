/**
 * 番号清单操作（提取自 StorageManager）。
 *
 * 包含番号记录的增删改查：getCarList / getCar / saveCar / saveCarList /
 * updateCarInfo / removeCar / batchRemoveCars，以及内部同步写入辅助
 * saveSingleCar。所有函数以 StorageManager 实例为首参，通过其 @internal
 * 字段访问 forage / 缓存 / 回调。
 */

import { FAVORITE_ACTION, FILTER_ACTION, HAS_WATCH_ACTION } from '@constants/status';

import { carNumEquals, carNumKey } from '@kernel/car-num';
import { featureFlags } from '@platform/runtime/feature-flags';
import { storageRevision } from '@platform/storage/storage-revision';
import { withExclusiveLock } from '@platform/sync/sync-lock';
import { failWithToast } from '@platform/ui/toast';
import type { StorageManager } from '@platform/storage/storage-manager';

/** 番号记录（carList / blacklistCarList 通用） */
export interface CarRecord {
    carNum: string;
    url?: string;
    names?: string;
    status?: string;
    createDate?: string;
    updateDate?: string;
    publishTime?: string;
    starId?: string;
    score?: number;
    remark?: string;
    /** 旧字段，merge_tow_car_list_table 中迁移到 names */
    actress?: string;
    /** 旧字段，merge_blacklist 中删除 */
    type?: unknown;
    [key: string]: unknown;
}

/**
 * car_list 变更事件（由 carListChangeCallback 触发，供 CarListReaderPlugin 增量推送）。
 * - upsert：记录被新增或更新，upserts 为受影响的完整 CarRecord 数组
 * - delete：记录被删除，deletes 为被删除的番号数组
 */
export interface CarListChangeEvent {
    action: 'upsert' | 'delete';
    upserts?: CarRecord[];
    deletes?: string[];
    /** 事件唯一 ID（规范化 5.7「集成事件必须带唯一 ID」的进程内对应物；消费者可据此去重）。 */
    eventId?: string;
    /** 事件发生时间（毫秒时间戳）。 */
    occurredAt?: number;
    /** 写入后的存储修订号（消费者可据此判断事件是否已过期）。 */
    revision?: number;
}

/** 番号保存入参（saveSingleCar / saveCar / saveCarList / updateCarInfo） */
export interface CarSaveInput {
    carNum: string;
    url?: string;
    names?: string;
    actionType?: string;
    publishTime?: string;
    starId?: string;
    score?: number;
    remark?: string;
    [key: string]: unknown;
}

/** 「已下载」状态兼容常量（原 g，已下载功能删除后保留以兼容历史数据） */
const HAS_DOWN_STATUS = 'hasDown';
/** 六个读改写入口及组合评价守卫共用，覆盖完整的读取、判定与提交。 */
const CAR_LIST_WRITE_LOCK = 'jhs:car-list-write';

/** 写入必须读取 IndexedDB 当前快照，不使用实例内可能过期的列表缓存。 */
async function readFreshCarList(sm: StorageManager): Promise<CarRecord[]> {
    return (await sm.forage.getItem(sm.car_list_key)) || [];
}

/**
 * 保存/更新单条番号记录到给定清单（同步，不落库）。
 * @param input 番号保存入参
 * @param list  目标清单（就地修改）
 * @throws carNum 为空 / url 为空 / 已在对应列表 / actionType 非法
 */
export function saveSingleCar(input: CarSaveInput, list: CarRecord[]): void {
    const { carNum, actionType, publishTime, starId, score } = input;
    let { url, names } = input;
    if (!carNum) {
        failWithToast('番号为空!');
    }
    if (!url) {
        failWithToast('url为空!');
    }
    if (!url.includes('http')) {
        url = window.location.origin + url;
    }
    if (names) {
        names = names.trim();
    }
    let car = list.find((item) =>
        carNumEquals(item.carNum, carNum, featureFlags.caseInsensitiveCarNum)
    );
    if (car) {
        if (names) {
            car.names = names;
        }
        if (url) {
            car.url = url;
        }
        if (publishTime) {
            car.publishTime = publishTime;
        }
        if (score !== undefined) {
            car.score = score;
        }
        car.updateDate = utils.getNowStr();
    } else {
        const now = utils.getNowStr();
        car = {
            carNum,
            url,
            names,
            status: '',
            createDate: now,
            updateDate: now,
            publishTime
        };
        if (starId) {
            car.starId = starId;
        }
        if (score !== undefined) {
            car.score = score;
        }
        list.push(car);
    }
    switch (actionType) {
        case FILTER_ACTION:
            if (car.status === FILTER_ACTION) {
                const msg = `${carNum} 已在屏蔽列表中`;
                failWithToast(msg);
            }
            car.status = FILTER_ACTION;
            break;
        case FAVORITE_ACTION:
            if (car.status === FAVORITE_ACTION) {
                const msg = `${carNum} 已在收藏列表中`;
                failWithToast(msg);
            }
            car.status = FAVORITE_ACTION;
            break;
        case HAS_DOWN_STATUS:
            car.status = HAS_DOWN_STATUS;
            break;
        case HAS_WATCH_ACTION:
            car.status = HAS_WATCH_ACTION;
            break;
        default: {
            const msg = 'actionType错误, 请联系作者更正: ' + actionType;
            failWithToast(msg);
        }
    }
}

/**
 * 获取全部番号记录。 @returns carList（空时返回 []）
 *
 * 返回**数组浅拷贝**：列表结构（增删/排序）与缓存隔离，记录对象仍共享。
 * 记录字段的写入一律经 `saveCar/updateCarInfo` 等存储操作（它们自己改缓存并落库），
 * 读取方（筛选、历史、预加载、统计）只读字段，浅拷贝足够。
 * 深拷贝整表在 2 万条时约 5ms/次，而启动与每次追加都有多个读取方调用。
 */
export async function getCarList(sm: StorageManager): Promise<CarRecord[]> {
    if (featureFlags.storageCacheDeepCopy) {
        if (!sm.cacheCarList) {
            sm.cacheCarList = (await sm.forage.getItem(sm.car_list_key)) || [];
        }
        return (sm.cacheCarList ?? []).slice();
    }
    return (await sm.forage.getItem(sm.car_list_key)) || [];
}

/**
 * 按番号查询单条记录。
 *
 * 单条查询不复制整表：缓存已就绪时直接在缓存里查找，只对命中的那条记录做浅拷贝
 * （字段全为基本类型）。详情页/列表页联动一次事件常要查多张卡片，避免每次
 * `getCar` 都 `JSON.parse(JSON.stringify(整表))` 造成明显延迟。
 *
 * @param carNum 番号
 * @returns 命中记录（副本）或 undefined
 */
export async function getCar(sm: StorageManager, carNum: string): Promise<CarRecord | undefined> {
    const list =
        featureFlags.storageCacheDeepCopy && sm.cacheCarList
            ? sm.cacheCarList
            : await getCarList(sm);
    const found = list.find((car) =>
        carNumEquals(car.carNum, carNum, featureFlags.caseInsensitiveCarNum)
    );
    return found ? { ...found } : undefined;
}

/**
 * 保存单条番号并清理关联新作品。
 * @param input 番号保存入参
 * @throws 透传 saveSingleCar
 */
export async function saveCar(sm: StorageManager, input: CarSaveInput): Promise<void> {
    return withExclusiveLock(CAR_LIST_WRITE_LOCK, () => saveCarUnlocked(sm, input));
}

async function saveCarUnlocked(sm: StorageManager, input: CarSaveInput): Promise<void> {
    const list = await readFreshCarList(sm);
    saveSingleCar(input, list);
    await sm.forage.setItem(sm.car_list_key, list);
    storageRevision.increment();
    sm.cacheCarList = list;
    await sm.removeNewVideoList([input.carNum]);
    // 增量通知：推送被修改的单条记录
    const car = list.find((c) => carNumEquals(c.carNum, input.carNum, featureFlags.caseInsensitiveCarNum));
    if (car) sm.emitCarListChange({ action: 'upsert', upserts: [car] });
}

/**
 * 更新已有番号记录信息。
 * @param input 番号保存入参（使用 carNum 定位）
 * @throws 番号为空 / url 为空 / 数据不存在 / actionType 非法
 */
export async function updateCarInfo(sm: StorageManager, input: CarSaveInput): Promise<void> {
    return withExclusiveLock(CAR_LIST_WRITE_LOCK, () => updateCarInfoUnlocked(sm, input));
}

async function updateCarInfoUnlocked(sm: StorageManager, input: CarSaveInput): Promise<void> {
    const { carNum, url, actionType, remark } = input;
    let { names } = input;
    if (!carNum) {
        failWithToast('番号为空!');
    }
    if (!url) {
        failWithToast('url为空!');
    }
    if (names) {
        names = names.trim();
    }
    const list = await readFreshCarList(sm);
    // 番号匹配跟随 caseInsensitiveCarNum（与 saveSingleCar/getCar 同口径，doc/47）
    const car = list.find((item) => carNumEquals(item.carNum, carNum, featureFlags.caseInsensitiveCarNum));
    if (!car) {
        const msg = '数据不存在: ' + carNum;
        failWithToast(msg);
    }
    car.names = names;
    car.url = url;
    car.remark = remark;
    car.updateDate = utils.getNowStr();
    switch (actionType) {
        case FAVORITE_ACTION:
            car.status = FAVORITE_ACTION;
            break;
        case HAS_WATCH_ACTION:
            car.status = HAS_WATCH_ACTION;
            break;
        case FILTER_ACTION:
            car.status = FILTER_ACTION;
            break;
        case HAS_DOWN_STATUS:
            // 历史「已下载」记录仍可被编辑弹窗保存（doc/81 P1-05）
            car.status = HAS_DOWN_STATUS;
            break;
        default: {
            if (!actionType) {
                // 编辑弹窗的「-- 请选择 --」：保留原状态，仅更新其它字段
                break;
            }
            const msg = 'actionType错误, 请联系作者更正: ' + actionType;
            failWithToast(msg);
        }
    }
    await sm.forage.setItem(sm.car_list_key, list);
    storageRevision.increment();
    sm.cacheCarList = list;
    // 增量通知：推送被更新的单条记录
    sm.emitCarListChange({ action: 'upsert', upserts: [car] });
}

/**
 * 批量保存番号记录。
 * @param inputs 番号保存入参列表
 * @throws 记录列表为空 / 透传 saveSingleCar
 */
export async function saveCarList(sm: StorageManager, inputs: CarSaveInput[]): Promise<void> {
    if (!inputs || !Array.isArray(inputs) || inputs.length === 0) {
        failWithToast('记录列表为空!');
    }
    return withExclusiveLock(CAR_LIST_WRITE_LOCK, () => saveCarListUnlocked(sm, inputs));
}

/**
 * 同一写锁内读取最新状态并执行同步守卫；拒绝时不写入、不通知、不递增修订号。
 * 空 inputs 仍检查守卫，允许调用方只原子确认目标状态，不触发任何提交副作用。
 */
export async function saveCarListGuarded(
    sm: StorageManager,
    inputs: CarSaveInput[],
    guard: (records: readonly CarRecord[]) => boolean
): Promise<boolean> {
    return withExclusiveLock(CAR_LIST_WRITE_LOCK, async () => {
        const list = await readFreshCarList(sm);
        if (!guard(list)) return false;
        if (inputs.length > 0) await saveCarListUnlocked(sm, inputs, list);
        return true;
    });
}

async function saveCarListUnlocked(sm: StorageManager, inputs: CarSaveInput[], snapshot?: CarRecord[]): Promise<void> {
    const list = snapshot ?? await readFreshCarList(sm);
    for (const item of inputs) {
        saveSingleCar(item, list);
    }
    await sm.forage.setItem(sm.car_list_key, list);
    storageRevision.increment();
    sm.cacheCarList = list;
    // 增量通知：推送所有被修改的记录
    const caseInsensitive = featureFlags.caseInsensitiveCarNum;
    const numSet = new Set(inputs.map((i) => carNumKey(i.carNum, caseInsensitive)));
    const upserts = list.filter((c) => numSet.has(carNumKey(c.carNum, caseInsensitive)));
    if (upserts.length > 0) sm.emitCarListChange({ action: 'upsert', upserts });
}

/**
 * 删除单条番号记录。
 * @param carNum 番号
 * @returns 成功 true；不存在 false
 */
export async function removeCar(sm: StorageManager, carNum: string): Promise<boolean> {
    return withExclusiveLock(CAR_LIST_WRITE_LOCK, () => removeCarUnlocked(sm, carNum));
}

async function removeCarUnlocked(sm: StorageManager, carNum: string): Promise<boolean> {
    const list = await readFreshCarList(sm);
    const beforeLen = list.length;
    // 番号匹配跟随 caseInsensitiveCarNum（与 saveSingleCar/getCar 同口径，doc/47）
    const filtered = list.filter((item) => !carNumEquals(item.carNum, carNum, featureFlags.caseInsensitiveCarNum));
    if (filtered.length === beforeLen) {
        show.error(`${carNum} 不存在`);
        return false;
    } else {
        await sm.forage.setItem(sm.car_list_key, filtered);
        storageRevision.increment();
        sm.cacheCarList = filtered;
        // 增量通知：推送被删除的番号
        sm.emitCarListChange({ action: 'delete', deletes: [carNum] });
        return true;
    }
}

/**
 * 批量清除「已读」状态（列表页批量操作 doc/27）。
 *
 * **只把 status 置回未标记**（保留 carNum / url / names / remark / score / 日期等全部字段），
 * 与 `removeCar`（整条删除）刻意区分 —— 取消已读不应造成任何用户数据丢失。
 * 仅对当前 `status === HAS_WATCH_ACTION` 的记录生效（不会误清收藏/屏蔽状态）。
 *
 * @param carNums 目标番号列表
 * @returns 实际清除的记录数（0 表示无变化，不写库）
 */
export async function clearCarWatchStatus(sm: StorageManager, carNums: string[]): Promise<number> {
    return withExclusiveLock(CAR_LIST_WRITE_LOCK, () => clearCarWatchStatusUnlocked(sm, carNums));
}

async function clearCarWatchStatusUnlocked(sm: StorageManager, carNums: string[]): Promise<number> {
    if (!carNums || carNums.length === 0) {
        return 0;
    }
    const caseInsensitive = featureFlags.caseInsensitiveCarNum;
    // 与存储侧同口径（不 trim）：空白差异按不同番号处理，避免键空间不对称（doc/81 P2-5）
    const target = new Set(carNums.map((n) => carNumKey(n, caseInsensitive)));
    const list = await readFreshCarList(sm);
    const changed: CarRecord[] = [];
    for (const car of list) {
        const key = carNumKey(car.carNum, caseInsensitive);
        if (!target.has(key) || car.status !== HAS_WATCH_ACTION) {
            continue;
        }
        car.status = '';
        car.updateDate = utils.getNowStr();
        changed.push(car);
    }
    if (changed.length === 0) {
        return 0;
    }
    await sm.forage.setItem(sm.car_list_key, list);
    storageRevision.increment();
    sm.cacheCarList = list;
    sm.emitCarListChange({ action: 'upsert', upserts: changed });
    return changed.length;
}

/**
 * 批量删除番号记录。
 * @param carNums 待删除番号列表
 * @returns 删除条数（未删除返回 false）
 */
export async function batchRemoveCars(sm: StorageManager, carNums: string[]): Promise<boolean | number> {
    return withExclusiveLock(CAR_LIST_WRITE_LOCK, () => batchRemoveCarsUnlocked(sm, carNums));
}

async function batchRemoveCarsUnlocked(sm: StorageManager, carNums: string[]): Promise<boolean | number> {
    const list = await readFreshCarList(sm);
    const beforeLen = list.length;
    // 番号匹配跟随 caseInsensitiveCarNum（与 saveSingleCar/getCar 同口径，doc/47）
    const caseInsensitive = featureFlags.caseInsensitiveCarNum;
    const numSet = new Set(carNums.map((n) => carNumKey(n, caseInsensitive)));
    const filtered = list.filter((item) => !numSet.has(carNumKey(item.carNum, caseInsensitive)));
    const removed = beforeLen - filtered.length;
    if (removed === 0) return false;
    await sm.forage.setItem(sm.car_list_key, filtered);
    storageRevision.increment();
    sm.cacheCarList = filtered;
    // 增量通知：推送被删除的番号
    sm.emitCarListChange({ action: 'delete', deletes: carNums });
    return removed;
}
