/**
 * MissAV 跨站同步 —— 消费管线（增量/全量应用、水位线判定；从 missav-status-tag-plugin.ts 拆分，P1-5）。
 *
 * 为什么用「模块函数 + 类内薄委托」而不是继续放大类：
 *   1. 管线逻辑只依赖少量状态（水位线）与少量能力（DB 写入、渲染、日志），
 *      用显式 host 接口表达比隐藏的 this 更清楚；
 *   2. 类保留同名薄方法，既有调用方（监听器/菜单）零改动；
 *   3. 与项目既有模式一致（detail-page-button-plugin 同样用薄委托）。
 *
 * 依赖方向：本模块 → host 接口；插件类实现该接口。不反向依赖具体类。
 */
import type { CarStatusDeltaPayload, CarStatusPayload, CarStatusSyncKind } from '@plugins/car-status-sync/domain/car-status-config';
import type { MissavVltSyncPayload } from '@plugins/car-status-sync/vlt-sync-protocol';

import { gunzipFromBase64, validateColumnarSnapshot } from '@plugins/car-status-sync/car-status-columnar';
import { deleteLocalCars, upsertLocalCars, withSyncRevision } from '@plugins/car-status-sync/car-status-db';
import { readLocalCarsSelection, readLocalCarsSnapshot, replaceLocalCars, restoreLocalCarsSelection, restoreLocalCarsSnapshot } from '@plugins/car-status-sync/car-status-db-io';
import { createLogger } from '@plugins/car-status-sync/car-status-logger';
import { getPayloadRevision, isDeltaPayload, readDeltaJournal, sortDeltaJournal } from '@plugins/car-status-sync/car-status-journal';
import { replaceMissavVltData } from '@plugins/car-status-sync/missav-vlt-db';
import { validateVltSnapshot } from '@plugins/car-status-sync/vlt-sync-protocol';
import { clearIntent, writeIntent } from '@platform/sync/index';
import {
    CAR_STATUS_SCORE_UNKNOWN,
    GM_KEY_CAR_STATUS_DATA,
    LOG_PREFIX_MISSAV
} from '@plugins/car-status-sync/domain/car-status-config';
import { GM_KEY_VLT_SYNC_DATA } from '@plugins/car-status-sync/vlt-sync-protocol';

const { info: logInfo, ok: logOk, warn: logWarn, err: logErr } = createLogger(LOG_PREFIX_MISSAV);


/** 增量应用的可选行为（`consumeDeltaJournal` 批内跳过逐条渲染）。 */
export interface ApplyDeltaOptions {
    /** 跳过应用后的页面重渲染（批量消费结束时统一渲染一次）。 */
    skipRender?: boolean;
}

/** 管线所需的插件能力与状态（由 MissavStatusTagPlugin 实现）。 */
export interface MissavConsumeHost {
    /** 已应用的最高车辆状态修订号。 */
    lastAppliedRevision: number;
    /** 已应用的修订号对应的载荷类型。 */
    lastAppliedKind: CarStatusSyncKind | null;
    /** 已应用的最高归属清单修订号。 */
    lastAppliedVltRevision: number;
    /** 串行消费队列（键控）。 */
    readonly consumeQueue: { enqueue<T>(key: string, task: () => Promise<T>): Promise<T> };
    /** 应用车辆状态增量。 */
    applyDelta(delta: CarStatusDeltaPayload, options?: ApplyDeltaOptions): Promise<void>;
    /** 应用车辆状态全量。 */
    applyFull(payload?: CarStatusPayload): Promise<void>;
    /** 应用归属清单快照。 */
    applyVltLists(payload?: MissavVltSyncPayload): Promise<void>;
    /** 全量渲染当前页面。 */
    processAll(): Promise<void>;
}

/** 消费 JavDB 归属清单跨站全量快照（串行队列 + 修订号门控 + 严格校验）。 */
export async function consumeVltLists(plugin: MissavConsumeHost, payload?: MissavVltSyncPayload): Promise<void> {
        return plugin.consumeQueue.enqueue('vlt-consume', () => plugin.applyVltLists(payload));
    }

export async function applyVltLists(plugin: MissavConsumeHost, payload?: MissavVltSyncPayload): Promise<void> {
        try {
            const data: MissavVltSyncPayload | undefined =
                payload ?? (GM_getValue(GM_KEY_VLT_SYNC_DATA) as MissavVltSyncPayload | undefined);
            if (!data || typeof data !== 'object' || typeof data.data !== 'string' || !data.data) {
                return;
            }
            if (
                typeof data.revision !== 'number' ||
                !Number.isInteger(data.revision) ||
                data.revision < 0 ||
                data.ready !== true
            ) {
                logWarn('忽略格式无效的归属清单快照');
                return;
            }
            if (data.revision <= plugin.lastAppliedVltRevision) {
                return;
            }

            const raw = await gunzipFromBase64<unknown>(data.data);
            if (!raw) {
                logErr('归属清单快照解压失败');
                return;
            }
            const validation = validateVltSnapshot(raw, data.listCount, data.movieCount);
            if (!validation.ok) {
                logErr('归属清单快照校验失败，拒绝应用', validation.reason);
                return;
            }
            const res = await replaceMissavVltData(validation.snapshot, data.revision);
            plugin.lastAppliedVltRevision = Math.max(plugin.lastAppliedVltRevision, data.revision);
            if (res.applied) {
                logOk('归属清单已同步到本地', `清单 ${res.listCount} 个，覆盖 ${res.movieCount} 部影片`);
                await plugin.processAll();
            }
        } catch (err: unknown) {
            logErr('归属清单消费失败', err instanceof Error ? err.message : String(err));
        }
    }

/** 消费增量日志（兼容数组 journal 与单对象载荷），按修订号排序后串行应用。 */
export async function consumeDeltaJournal(plugin: MissavConsumeHost, value: unknown): Promise<void> {
        const journal = sortDeltaJournal(readDeltaJournal(value));
        const revisionBefore = plugin.lastAppliedRevision;
        for (const delta of journal) {
            // 批内跳过逐条渲染，避免 N+1 次全页扫描
            await plugin.consumeQueue.enqueue('consume', () =>
                plugin.applyDelta(delta, { skipRender: true })
            );
        }
        // 至少成功应用过一条（修订号水位线前进）时统一刷新一次页面
        if (journal.length > 0 && plugin.lastAppliedRevision > revisionBefore) {
            await plugin.processAll();
        }
    }

/** 全量消费入口：串行队列 + 修订号门控 + 条件回滚。 */
export async function consumeFull(plugin: MissavConsumeHost, payload?: CarStatusPayload): Promise<void> {
        return plugin.consumeQueue.enqueue('consume', () => plugin.applyFull(payload));
    }

/** 增量应用：修订号门控 + 条件回滚。 */
export async function applyDelta(
    plugin: MissavConsumeHost,
    delta: CarStatusDeltaPayload,
    options: ApplyDeltaOptions = {}
): Promise<void> {
        try {
            const revision = getPayloadRevision(delta);
            if (revision < 0 || !isDeltaPayload(delta)) {
                logWarn('忽略无效增量载荷');
                return;
            }
            if (!shouldApply(plugin, revision, 'delta')) return;
            // 意图日志：记录「已接收但未完成消费」，崩溃后下次加载可恢复（doc/195）
            await writeIntent(revision, 'delta');
            let rollback: (() => Promise<void>) | undefined;
            const result = await withSyncRevision(
                revision,
                'delta',
                async () => {
                    const affectedCarNums = delta.items.map((item) => item.carNum);
                    const previous = await readLocalCarsSelection(affectedCarNums);
                    rollback = () => restoreLocalCarsSelection(previous);
                    if (delta.action === 'upsert') {
                        const records = delta.items.map((item) => ({
                            carNum: item.carNum.trim(),
                            status: (item.status || '').trim(),
                            url_path: (item.url_path || '').trim(),
                            // 透传已读评分：0..5 为明确星级（0 = 未评分），
                            // -1（未知哨兵）映射为 undefined 以清除旧评分。
                            score:
                                item.score === CAR_STATUS_SCORE_UNKNOWN ? undefined : item.score
                        }));
                        await upsertLocalCars(records);
                        logInfo('增量更新', `upsert ${records.length} 条`);
                    } else {
                        const carNums = delta.items.map((item) => item.carNum.trim());
                        await deleteLocalCars(carNums);
                        logInfo('增量更新', `delete ${carNums.length} 条`);
                    }
                },
                async () => {
                    if (rollback) await rollback();
                }
            );
            if (!result.applied) {
                markApplied(plugin, revision, 'delta');
                clearIntent(revision);
                return;
            }
            markApplied(plugin, revision, 'delta');
            clearIntent(revision);
            // 增量只是改库：默认立即按新库重渲染；批量消费时由调用方统一渲染一次。
            if (!options.skipRender) {
                await plugin.processAll();
            }
        } catch (err: unknown) {
            logErr('增量消费失败', err instanceof Error ? err.message : String(err));
        }
    }

/** 全量应用：严格校验 + 批量对账 + 修订号门控。 */
export async function applyFull(plugin: MissavConsumeHost, payload?: CarStatusPayload): Promise<void> {
        try {
            // 读取全量快照（双读一致性：防止读取期间 javdb 正在写入导致混合数据，doc/195）
            let data: CarStatusPayload | undefined =
                payload ?? (GM_getValue(GM_KEY_CAR_STATUS_DATA) as CarStatusPayload | undefined);
            if (!payload && data) {
                const rev1 = data.revision ?? data.ts;
                await new Promise((resolve) => setTimeout(resolve, 50));
                const data2 = GM_getValue(GM_KEY_CAR_STATUS_DATA) as CarStatusPayload | undefined;
                const rev2 = data2 ? (data2.revision ?? data2.ts) : -1;
                if (rev1 !== rev2) {
                    logWarn('全量快照双读不一致', `rev1=${rev1} rev2=${rev2}，使用第二次读取结果`);
                    data = data2;
                }
            }
            if (!data || typeof data !== 'object' || typeof data.data !== 'string' || !data.data) {
                if (payload !== undefined) logWarn('GM 存储中无全量数据');
                return;
            }
            const revision = getPayloadRevision(data);
            if (
                revision < 0 ||
                !Number.isInteger(data.count) ||
                data.count < 0 ||
                (data.mode !== undefined && data.mode !== 'snapshot') ||
                data.ready === false ||
                (data.count === 0 && data.ready !== true)
            ) {
                logWarn('拒绝未就绪或格式无效的全量快照');
                return;
            }
            if (!shouldApply(plugin, revision, 'full')) return;
            // 意图日志：记录「已接收但未完成消费」（doc/195）
            await writeIntent(revision, 'full');
            logInfo('全量消费开始', `count=${data.count} hwm=${data.hwm} revision=${revision}`);
            const store = await gunzipFromBase64<unknown>(data.data);
            if (!store) {
                logErr('解压失败（DecompressionStream 不可用？数据损坏？）');
                return;
            }
            const validation = validateColumnarSnapshot(store, data.count, data.schemaVersion);
            if (!validation.ok) {
                logErr('全量快照校验失败，拒绝覆盖本地数据', validation.reason);
                return;
            }
            logInfo('解压完成', `${validation.records.length} 条记录`);
            let rollback: (() => Promise<void>) | undefined;
            const result = await withSyncRevision(
                revision,
                'full',
                async () => {
                    const previous = await readLocalCarsSnapshot();
                    rollback = () => restoreLocalCarsSnapshot(previous);
                    return replaceLocalCars(validation.records, previous);
                },
                async () => {
                    if (rollback) await rollback();
                }
            );
            if (!result.applied) {
                markApplied(plugin, revision, 'full');
                clearIntent(revision);
                return;
            }
            const { written, deleted } = result.value!;
            logOk('对账本地 IDB', `写入 ${written} 条，删除 ${deleted} 条`);
            markApplied(plugin, revision, 'full');
            await plugin.processAll();
            clearIntent(revision);
        } catch (err: unknown) {
            logErr('全量消费失败', err instanceof Error ? err.message : String(err));
        }
    }

/** 拒绝旧修订；同修订号下增量优先于全量，防止慢压缩快照复活已删除记录（协议升级）。 */
export function shouldApply(plugin: MissavConsumeHost, revision: number, kind: CarStatusSyncKind): boolean {
        if (revision < plugin.lastAppliedRevision) {
            logWarn('忽略过期同步载荷', `${kind} revision=${revision} < ${plugin.lastAppliedRevision}`);
            return false;
        }
        if (revision === plugin.lastAppliedRevision && kind === 'full') {
            logWarn('忽略重复或落后的全量快照', `revision=${revision}, last=${plugin.lastAppliedKind || 'none'}`);
            return false;
        }
        return true;
    }

export function markApplied(plugin: MissavConsumeHost, revision: number, kind: CarStatusSyncKind): void {
        plugin.lastAppliedRevision = Math.max(plugin.lastAppliedRevision, revision);
        plugin.lastAppliedKind = kind;
    }
