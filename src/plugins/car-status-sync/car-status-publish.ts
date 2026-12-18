/**
 * javdb 发布侧跨站状态发布用例（doc/47）—— 全量/增量载荷的**唯一权威构造点**。
 *
 * 背景：此前有两个构造点 —— 本插件（`car-list-reader-plugin`）的全量同步，与
 * 设置面板「同步到 missav」按钮（`setting/data-import-export.handleMissavSync`）。
 * 后者自建载荷 `{data, hwm: now, count, ts: now}`，**缺 `revision`/`mode`/`ready`**，
 * 且不写修订号指针、不裁剪增量日志。消费端按「缺 revision 回退 ts」兼容，于是把
 * 墙钟时间当作修订号写进水位线 —— 协议上「修订号 = 由分配器分配的单调值」这一不变量
 * 被绕过。现统一到本用例：两处调用点都拿到完整协议载荷与同一套指针/日志副作用。
 *
 * 归属：跨站同步域的应用层（编排 GM 存储 + 列存压缩 + 修订号分配），
 * 数据源由调用方以取数函数注入（不在本模块直接读 storageManager）。
 */

import { HAS_WATCH_ACTION } from '@constants/status';
import { normalizeCarNum } from '@kernel/car-num';
import { RatingCache } from '@platform/storage/rating-cache/rating-cache';
import type { CarRecord } from '@platform/storage/storage-manager';
import { withExclusiveLock } from '@platform/sync/index';
import {
    CAR_STATUS_DELTA_COMPACT_THRESHOLD,
    CAR_STATUS_SNAPSHOT_VERSION,
    extractWatchedScore,
    GM_KEY_CAR_STATUS_DATA,
    GM_KEY_CAR_STATUS_DELTA,
    GM_KEY_CAR_STATUS_REVISION,
    GM_KEY_CAR_STATUS_SCHEMA,
    GM_KEY_CAR_STATUS_SNAPSHOT_REV,
    normalizeCarStatusScore,
    type CarStatusDeltaPayload,
    type CarStatusPayload
} from '@plugins/car-status-sync/domain/car-status-config';
import {
    compactDeltaJournal,
    countDeltaItems,
    getPayloadRevision,
    readDeltaJournal,
    sortDeltaJournal
} from '@plugins/car-status-sync/car-status-journal';
import { countColumnar, gzipToBase64, toColumnar } from '@plugins/car-status-sync/car-status-columnar';

/** javdb 发布侧跨标签页读改写互斥的 Web Lock 名称。 */
const JAVDB_SYNC_LOCK_NAME = 'jhs-javdb-car-status-publisher';

/** car_list 变更代号（每次增量推送时递增）。 */
const GM_KEY_CAR_LIST_REV = 'jhs_car_list_rev';
/** 上次全量同步时的变更代号。 */
const GM_KEY_SYNCED_REV = 'jhs_car_status_synced_rev';
/** 上次全量同步时间戳。 */
const GM_KEY_LAST_SYNC_TIME = 'jhs_car_status_last_sync';

/** 全量快照每日兜底同步间隔（24 小时）。 */
export const DAILY_SYNC_INTERVAL = 24 * 60 * 60 * 1000;

/**
 * 页面加载时是否需要调度全量快照。
 * 增量由 journal 实时发布、超阈值会立即触发全量；页面加载只承担 schema 升级与每日兜底，
 * 不再因任意增量修订号变化就在下一次页面加载整包重发（2MB+ GM 写 + gzip/base64）。
 */
export function shouldScheduleFullSync(
    schemaUpgradeNeeded: boolean,
    lastSyncTime: number,
    now: number = Date.now()
): boolean {
    return schemaUpgradeNeeded || now - lastSyncTime > DAILY_SYNC_INTERVAL;
}

/** 当前 javdb 标签页内的单调修订号逻辑时钟。 */
let lastIssuedRevision = 0;

/** 本项目实例内是否已尝试加载 RatingCache（避免每条增量都触发一次 IDB 读取）。 */
let ratingCacheLoaded = false;

/** 确保 RatingCache 已加载（只读回退评分时使用；失败允许下次重试）。 */
async function ensureRatingCacheLoaded(): Promise<void> {
    if (ratingCacheLoaded) return;
    ratingCacheLoaded = true;
    try {
        await RatingCache.load();
    } catch {
        ratingCacheLoaded = false;
    }
}

/**
 * 解析一条记录在跨站通道中的评分（仅对 `hasWatch` 有意义）。
 *
 * 显式有限数值优先（0..5 含明确 0 星，绝不回退覆盖）；缺失时只读回退
 * `RatingCache`（0..5），**绝不写回 car_list**。
 *
 * @param record car_list 记录（含可选 score）
 * @returns 0..5 归一化分值（-1 = 未知）；无有效评分时 undefined
 */
export async function resolvePublishScore(record: CarRecord): Promise<number | undefined> {
    if (typeof record.score === 'number' && Number.isFinite(record.score)) {
        return normalizeCarStatusScore(record.score);
    }
    await ensureRatingCacheLoaded();
    const rating = RatingCache.get(normalizeCarNum(record.carNum, 'rating'))?.rating;
    return extractWatchedScore(HAS_WATCH_ACTION, rating);
}

/**
 * 补全快照记录的已读评分（只读回退 RatingCache，不写回 car_list）。
 * 无 hasWatch 记录缺评分时直接复用原数组，避免无谓复制。
 */
async function attachWatchScores(carList: CarRecord[]): Promise<CarRecord[]> {
    const needsFallback = carList.some(
        (record) =>
            record &&
            record.status === HAS_WATCH_ACTION &&
            !(typeof record.score === 'number' && Number.isFinite(record.score))
    );
    if (!needsFallback) return carList;
    const enriched: CarRecord[] = [];
    for (const record of carList) {
        if (!record || record.status !== HAS_WATCH_ACTION) {
            enriched.push(record);
            continue;
        }
        const score = await resolvePublishScore(record);
        enriched.push(score !== undefined ? { ...record, score } : record);
    }
    return enriched;
}

/** 从快照载荷提取 schemaVersion；非对象返回 null，缺失按旧协议 v1。 */
export function readSnapshotSchemaVersion(existing: unknown): number | null {
    if (existing === null || typeof existing !== 'object' || Array.isArray(existing)) return null;
    const schemaVersion = 'schemaVersion' in existing ? existing.schemaVersion : undefined;
    return typeof schemaVersion === 'number' && Number.isFinite(schemaVersion) ? schemaVersion : 1;
}

/** 已有全量快照是否来自旧协议（缺失 schemaVersion 按 v1），需要升级后重发一次。 */
export function isSnapshotSchemaStale(existing: unknown): boolean {
    const version = readSnapshotSchemaVersion(existing);
    if (version === null) return false;
    return version < CAR_STATUS_SNAPSHOT_VERSION;
}

/** 从快照载荷读取 revision（缺省回退 ts）；非法或缺失返回 -1。 */
function readLegacySnapshotRevision(existing: unknown): number {
    if (existing === null || typeof existing !== 'object' || Array.isArray(existing)) return -1;
    const revision = 'revision' in existing ? existing.revision : undefined;
    const ts = 'ts' in existing ? existing.ts : undefined;
    const value = revision ?? ts;
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : -1;
}

/**
 * 升级自动迁移：旧版只有整包快照、没有小键时，从旧快照一次补写 schema 与修订号小键。
 * 幂等且保留旧整包键（不删除）；后续页面加载与发布门控只读小键。
 */
export function migrateLegacySnapshotMetaKeys(): void {
    const schemaRaw = GM_getValue(GM_KEY_CAR_STATUS_SCHEMA, undefined);
    const revRaw = GM_getValue(GM_KEY_CAR_STATUS_SNAPSHOT_REV, undefined);
    const hasSchema = typeof schemaRaw === 'number' && Number.isFinite(schemaRaw);
    const hasRev = typeof revRaw === 'number' && Number.isFinite(revRaw);
    if (hasSchema && hasRev) return;

    const legacy = GM_getValue(GM_KEY_CAR_STATUS_DATA, undefined);
    if (!hasSchema) {
        const version = readSnapshotSchemaVersion(legacy);
        GM_setValue(
            GM_KEY_CAR_STATUS_SCHEMA,
            version === null ? CAR_STATUS_SNAPSHOT_VERSION : version
        );
    }
    if (!hasRev) {
        const revision = readLegacySnapshotRevision(legacy);
        if (revision >= 0) GM_setValue(GM_KEY_CAR_STATUS_SNAPSHOT_REV, revision);
    }
}

/** 全量发布未成功的原因（供调用方给出准确提示）。 */
export type PublishFailureReason = 'empty' | 'no-valid' | 'compress-failed' | 'superseded';

/** 全量发布结果。 */
export interface PublishFullResult {
    ok: boolean;
    /** 失败原因（ok=true 时缺省）。 */
    reason?: PublishFailureReason;
    /** 列存后的有效记录数（ok=true 时为实际写入条数）。 */
    count: number;
    /** 本次分配的修订号；未分配（空输入等早返回）为 null。 */
    revision: number | null;
}

/** 分配下一个单调修订号（跨标签页以 GM 持久值 + 本地逻辑时钟取大）。 */
export async function allocateRevision(): Promise<number> {
    return withExclusiveLock(JAVDB_SYNC_LOCK_NAME, async () => {
        const now = Date.now();
        let persisted = 0;
        try {
            const value = GM_getValue(GM_KEY_CAR_STATUS_REVISION, 0);
            if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
                persisted = value;
            }
        } catch {
            /* 读取失败时仍用当前标签页的逻辑时钟，后续全量同步会校正状态。 */
        }
        lastIssuedRevision = Math.max(now, persisted + 1, lastIssuedRevision + 1);
        GM_setValue(GM_KEY_CAR_STATUS_REVISION, lastIssuedRevision);
        return lastIssuedRevision;
    });
}

/** 追加一条增量到 journal；超过压缩阈值时返回 true 提示调用方发布全量。 */
export async function appendDeltaJournal(payload: CarStatusDeltaPayload): Promise<boolean> {
    return withExclusiveLock(JAVDB_SYNC_LOCK_NAME, async () => {
        const journal = readDeltaJournal(GM_getValue(GM_KEY_CAR_STATUS_DELTA));
        journal.push(payload);
        const compacted = compactDeltaJournal(sortDeltaJournal(journal));
        GM_setValue(GM_KEY_CAR_STATUS_DELTA, compacted);
        return countDeltaItems(compacted) > CAR_STATUS_DELTA_COMPACT_THRESHOLD;
    });
}

/**
 * 发布全量快照并保护 GM 中的「最后快照」指针。
 * 较早开始、较晚压缩完成的旧全量不能覆盖已发布的新全量；同修订号增量保留由消费端兜底。
 */
export async function publishSnapshot(payload: CarStatusPayload): Promise<boolean> {
    return withExclusiveLock(JAVDB_SYNC_LOCK_NAME, async () => {
        const payloadRevision = getPayloadRevision(payload);
        let currentRevision = -1;
        const storedRevision = GM_getValue(GM_KEY_CAR_STATUS_SNAPSHOT_REV, undefined);
        if (typeof storedRevision === 'number' && Number.isFinite(storedRevision)) {
            currentRevision = storedRevision;
        } else {
            // 兼容升级前未写小键的旧快照：仅在首次发布回退读一次整包并记下修订号，
            // 后续发布（含拒绝覆盖）都不再读取 MB 级 GM 快照。
            const current = GM_getValue(GM_KEY_CAR_STATUS_DATA, undefined) as
                | CarStatusPayload
                | undefined;
            if (current) {
                currentRevision = getPayloadRevision(current);
                if (Number.isFinite(currentRevision) && currentRevision >= 0) {
                    GM_setValue(GM_KEY_CAR_STATUS_SNAPSHOT_REV, currentRevision);
                }
            }
        }
        if (currentRevision >= payloadRevision) {
            return false;
        }
        GM_setValue(GM_KEY_CAR_STATUS_DATA, payload);
        GM_setValue(GM_KEY_CAR_STATUS_SNAPSHOT_REV, payloadRevision);
        const schemaVersion = payload.schemaVersion;
        GM_setValue(
            GM_KEY_CAR_STATUS_SCHEMA,
            typeof schemaVersion === 'number' && Number.isFinite(schemaVersion)
                ? schemaVersion
                : 1
        );
        const journal = readDeltaJournal(GM_getValue(GM_KEY_CAR_STATUS_DELTA));
        const retained = journal.filter((delta) => getPayloadRevision(delta) >= payloadRevision);
        if (retained.length !== journal.length) {
            GM_setValue(GM_KEY_CAR_STATUS_DELTA, sortDeltaJournal(retained));
        }
        return true;
    });
}

/**
 * 全量发布用例：取数 → 列存 → gzip → 分配修订号 → 协议完整载荷 → 指针保护写入 → 日志裁剪。
 *
 * 调用方（自动全量同步、设置面板手动同步）只需给出取数函数；副作用（修订号指针
 * `SYNCED_REV`/`LAST_SYNC_TIME`）在此统一完成，避免出现「发布了但指针没动」的分支。
 *
 * @param getCarList car_list 取数函数（由调用方注入，便于测试与解耦）
 * @returns 发布结果（含失败原因与条数）
 */
export async function publishFullSnapshot(getCarList: () => Promise<CarRecord[]>): Promise<PublishFullResult> {
    const carList = await getCarList();
    if (carList.length === 0) {
        return { ok: false, reason: 'empty', count: 0, revision: null };
    }
    const enriched = await attachWatchScores(carList);
    const columnar = toColumnar(enriched);
    const count = countColumnar(columnar.byStatus);
    if (count === 0) {
        return { ok: false, reason: 'no-valid', count: 0, revision: null };
    }
    const revision = await allocateRevision();
    const base64 = await gzipToBase64(columnar.byStatus);
    if (!base64) {
        return { ok: false, reason: 'compress-failed', count, revision };
    }
    const payload: CarStatusPayload = {
        data: base64,
        hwm: new Date(revision).toISOString(),
        count,
        ts: revision,
        revision,
        mode: 'snapshot',
        ready: true,
        schemaVersion: CAR_STATUS_SNAPSHOT_VERSION
    };
    const published = await publishSnapshot(payload);
    if (!published) {
        return { ok: false, reason: 'superseded', count, revision };
    }
    GM_setValue(GM_KEY_SYNCED_REV, GM_getValue(GM_KEY_CAR_LIST_REV, 0));
    GM_setValue(GM_KEY_LAST_SYNC_TIME, Date.now());
    return { ok: true, count, revision };
}

/** 重置发布侧模块态（仅限测试）。 */
export function __resetPublisherForTest(): void {
    lastIssuedRevision = 0;
    ratingCacheLoaded = false;
}