/**
 * 跨站状态**发布侧**用例回归（doc/47）。
 *
 * 靶心：全量快照只有一个权威构造点 —— 自动全量同步与设置面板「同步到 missav」
 * 按钮都走 `publishFullSnapshot`，产出的载荷必须是**协议完整**的
 * （`revision`/`mode`/`ready` 齐备、`ts === revision`、`hwm` 由同一 revision 派生），
 * 并同步维护修订号与同步指针 —— 修复前面板路径自建载荷缺三个字段，
 * 消费端只能回退 `ts`（墙钟）当修订号写水位线。
 *
 * environment: node（注入 GM 替身；Web Locks 缺失时 withExclusiveLock 直接执行）。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RatingCache } from '@platform/storage/rating-cache/rating-cache';
import type { CarRecord } from '@platform/storage/storage-manager';
import {
    CAR_STATUS_SNAPSHOT_VERSION,
    GM_KEY_CAR_STATUS_DATA,
    GM_KEY_CAR_STATUS_DELTA,
    GM_KEY_CAR_STATUS_REVISION,
    GM_KEY_CAR_STATUS_SCHEMA,
    GM_KEY_CAR_STATUS_SNAPSHOT_REV,
    type CarStatusPayload
} from '@plugins/car-status-sync/domain/car-status-config';
import {
    columnarToFlat,
    gunzipFromBase64,
    toColumnar,
    validateColumnarSnapshot
} from '@plugins/car-status-sync/car-status-columnar';
import {
    __resetPublisherForTest,
    allocateRevision,
    appendDeltaJournal,
    DAILY_SYNC_INTERVAL,
    isSnapshotSchemaStale,
    migrateLegacySnapshotMetaKeys,
    publishFullSnapshot,
    readSnapshotSchemaVersion,
    shouldScheduleFullSync
} from '@plugins/car-status-sync/car-status-publish';

/** GM 存储替身（GM_getValue / GM_setValue）。 */
const gm = new Map<string, unknown>();

function installGmStubs(): void {
    gm.clear();
    (globalThis as unknown as Record<string, unknown>).GM_getValue = (key: string, fallback?: unknown): unknown =>
        gm.has(key) ? gm.get(key) : fallback;
    (globalThis as unknown as Record<string, unknown>).GM_setValue = (key: string, value: unknown): void => {
        gm.set(key, value);
    };
}

/** 一条可进列存的 car_list 记录（status/url 齐备）。 */
const record = (carNum: string): CarRecord => ({
    carNum,
    url: `https://javdb.com/v/${carNum.toLowerCase()}`,
    status: 'favorite'
});

/** 一条已读记录（可带显式评分）。 */
const watch = (carNum: string, score?: number): CarRecord => ({
    carNum,
    url: `https://javdb.com/v/${carNum.toLowerCase()}`,
    status: 'hasWatch',
    ...(score === undefined ? {} : { score })
});

/** 解出当前发布的全量列存，便于断言 scores 列。 */
async function decodePublished(): Promise<
    Record<string, { carNums: string[]; urls: string[]; update_date: string[]; scores?: number[] }>
> {
    const payload = gm.get(GM_KEY_CAR_STATUS_DATA) as CarStatusPayload;
    const decoded = await gunzipFromBase64<Record<string, never>>(payload.data);
    return decoded as Record<
        string,
        { carNums: string[]; urls: string[]; update_date: string[]; scores?: number[] }
    >;
}

const getList =
    (records: CarRecord[]) =>
    async (): Promise<CarRecord[]> =>
        records;

beforeEach(() => {
    installGmStubs();
    __resetPublisherForTest();
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('publishFullSnapshot：协议完整载荷（面板与自动同步同一条路径）', () => {
    it('写出 revision/mode/ready，且 ts === revision、hwm 由同一 revision 派生', async () => {
        const result = await publishFullSnapshot(getList([record('ABC-1'), record('DEF-2')]));

        expect(result.ok).toBe(true);
        expect(result.count).toBe(2);
        const payload = gm.get(GM_KEY_CAR_STATUS_DATA) as CarStatusPayload;
        expect(payload.revision).toBe(result.revision);
        expect(payload.ts).toBe(payload.revision);
        expect(payload.mode).toBe('snapshot');
        expect(payload.ready).toBe(true);
        expect(payload.count).toBe(2);
        expect(payload.hwm).toBe(new Date(payload.revision as number).toISOString());
        expect(payload.schemaVersion).toBe(CAR_STATUS_SNAPSHOT_VERSION);
        // 协议 v3：明确 0 星与未知评分（-1）区分，消费端据此解码。
        expect(payload.schemaVersion).toBe(3);
        expect(typeof payload.data).toBe('string');
        expect((payload.data as string).length).toBeGreaterThan(0);
        expect(gm.get(GM_KEY_CAR_STATUS_SCHEMA)).toBe(CAR_STATUS_SNAPSHOT_VERSION);
        expect(gm.get(GM_KEY_CAR_STATUS_SNAPSHOT_REV)).toBe(result.revision);
    });

    it('同步维护修订号与同步指针（SYNCED_REV / LAST_SYNC_TIME）', async () => {
        gm.set('jhs_car_list_rev', 7);
        await publishFullSnapshot(getList([record('ABC-1')]));

        expect(gm.get(GM_KEY_CAR_STATUS_REVISION)).toBeGreaterThan(0);
        expect(gm.get('jhs_car_status_synced_rev')).toBe(7);
        expect(typeof gm.get('jhs_car_status_last_sync')).toBe('number');
    });

    it('空 car_list → 不写快照（reason=empty）', async () => {
        const result = await publishFullSnapshot(getList([]));

        expect(result.ok).toBe(false);
        expect(result.reason).toBe('empty');
        expect(gm.has(GM_KEY_CAR_STATUS_DATA)).toBe(false);
        expect(gm.has(GM_KEY_CAR_STATUS_REVISION)).toBe(false);
    });

    it('行全部无效（缺 status/url）→ 不写快照（reason=no-valid，与消费端拒收 count=0 一致）', async () => {
        const result = await publishFullSnapshot(getList([{ carNum: 'ABC-1' }, { carNum: 'DEF-2' }]));

        expect(result.ok).toBe(false);
        expect(result.reason).toBe('no-valid');
        expect(gm.has(GM_KEY_CAR_STATUS_DATA)).toBe(false);
    });

    it('旧快照不能覆盖新快照（reason=superseded），且不改动现场', async () => {
        // 构造「已发布一份修订号远高于本次分配值」的现场：本次分配 = max(now, …) 必低于它
        const futureRevision = Date.now() + 10_000_000;
        gm.set(GM_KEY_CAR_STATUS_REVISION, 0);
        gm.set(GM_KEY_CAR_STATUS_DATA, {
            data: 'existing',
            hwm: new Date(futureRevision).toISOString(),
            count: 1,
            ts: futureRevision,
            revision: futureRevision,
            mode: 'snapshot',
            ready: true
        });
        const seededJournal = [
            { action: 'upsert', items: [{ carNum: 'OLD-1', status: 'favorite', url_path: 'x' }], ts: 1, revision: 1 }
        ];
        gm.set(GM_KEY_CAR_STATUS_DELTA, seededJournal);

        const result = await publishFullSnapshot(getList([record('DEF-2')]));

        expect(result.ok).toBe(false);
        expect(result.reason).toBe('superseded');
        expect((gm.get(GM_KEY_CAR_STATUS_DATA) as CarStatusPayload).revision).toBe(futureRevision);
        // 被拒的发布不写快照、也不裁剪日志（裁剪只在真正写入时发生）
        expect(gm.get(GM_KEY_CAR_STATUS_DELTA)).toEqual(seededJournal);
    });

    it('发布成功后裁剪比快照更旧的增量日志', async () => {
        gm.set(GM_KEY_CAR_STATUS_DELTA, [
            { action: 'upsert', items: [{ carNum: 'OLD-1', status: 'favorite', url_path: 'x' }], ts: 1, revision: 1 }
        ]);

        const result = await publishFullSnapshot(getList([record('ABC-1')]));

        expect(result.ok).toBe(true);
        expect(gm.get(GM_KEY_CAR_STATUS_DELTA)).toEqual([]);
    });

    it('小键记录更高快照修订号时拒绝旧发布，且不需要读取整包数据', async () => {
        gm.set(GM_KEY_CAR_STATUS_SNAPSHOT_REV, Date.now() + 10_000_000);

        const result = await publishFullSnapshot(getList([record('DEF-2')]));

        expect(result.ok).toBe(false);
        expect(result.reason).toBe('superseded');
        expect(gm.has(GM_KEY_CAR_STATUS_DATA)).toBe(false);
    });
});

describe('修订号与增量日志（发布侧基础能力）', () => {
    it('allocateRevision 单调递增且写入 GM', async () => {
        const first = await allocateRevision();
        const second = await allocateRevision();

        expect(second).toBeGreaterThan(first);
        expect(gm.get(GM_KEY_CAR_STATUS_REVISION)).toBe(second);
    });

    it('appendDeltaJournal 追加并保留 revision 字段', async () => {
        await appendDeltaJournal({
            action: 'delete',
            items: [{ carNum: 'ABC-1' }],
            ts: 10,
            revision: 10
        });

        const journal = gm.get(GM_KEY_CAR_STATUS_DELTA) as Array<Record<string, unknown>>;
        expect(journal).toHaveLength(1);
        expect(journal[0].revision).toBe(10);
    });
});
describe('列存 scores 编解码（已读评分）', () => {
    it('hasWatch 桶收集 0..5，未知评分记 -1；非已读桶不输出 scores', () => {
        const { byStatus } = toColumnar([watch('A-1', 4), watch('B-2')]);

        expect(byStatus.hasWatch.carNums).toEqual(['A-1', 'B-2']);
        expect(byStatus.hasWatch.scores).toEqual([4, -1]);

        const flat = columnarToFlat(byStatus, 3);
        expect(flat.find((row) => row.carNum === 'A-1')?.score).toBe(4);
        expect(flat.find((row) => row.carNum === 'B-2')?.score).toBeUndefined();
    });

    it('明确 0 星写入 0（与未知 -1 区分）', () => {
        const { byStatus } = toColumnar([watch('A-1', 0)]);
        expect(byStatus.hasWatch.scores).toEqual([0]);
    });

    it('hasWatch 全未评分时省略 scores 列（节省体积，等同旧快照）', () => {
        const { byStatus } = toColumnar([watch('A-1')]);
        expect(byStatus.hasWatch.scores).toBeUndefined();
    });

    it('状态切换为非已读后不再携带评分', () => {
        const { byStatus } = toColumnar([
            { carNum: 'A-1', url: 'https://javdb.com/v/a1', status: 'favorite', score: 5 }
        ]);
        expect(byStatus.favorite.scores).toBeUndefined();
        expect(columnarToFlat(byStatus, 3).every((row) => row.score === undefined)).toBe(true);
    });

    it('旧口径（无 schemaVersion）：0 与越界值均视为未知，仅回填 1..5', () => {
        const flat = columnarToFlat({
            hasWatch: {
                carNums: ['A-1', 'B-2', 'C-3'],
                urls: ['a1', 'b2', 'c3'],
                update_date: ['', '', ''],
                scores: [0, 6, 3]
            }
        });
        expect(flat.map((row) => row.score)).toEqual([undefined, undefined, 3]);
    });

    it('v3：0 保留为明确 0 星，-1 视为未知', () => {
        const flat = columnarToFlat(
            {
                hasWatch: {
                    carNums: ['A-1', 'B-2', 'C-3'],
                    urls: ['a1', 'b2', 'c3'],
                    update_date: ['', '', ''],
                    scores: [0, -1, 3]
                }
            },
            3
        );
        expect(flat.map((row) => row.score)).toEqual([0, undefined, 3]);
    });
});

describe('validateColumnarSnapshot：scores 校验', () => {
    it('旧快照（无 scores）正常通过', () => {
        const res = validateColumnarSnapshot(
            { hasWatch: { carNums: ['A-1'], urls: ['a1'], update_date: [''] } },
            1
        );
        expect(res.ok).toBe(true);
        if (res.ok) expect(res.records[0].score).toBeUndefined();
    });

    it('合法 scores 通过：默认旧口径仅 1..5 回填 score，0 省略', () => {
        const res = validateColumnarSnapshot(
            {
                hasWatch: {
                    carNums: ['A-1', 'B-2'],
                    urls: ['a1', 'b2'],
                    update_date: ['', ''],
                    scores: [5, 0]
                }
            },
            2
        );
        expect(res.ok).toBe(true);
        if (res.ok) {
            expect(res.records[0].score).toBe(5);
            expect(res.records[1].score).toBeUndefined();
        }
    });

    it('v3 快照：0 回填为明确 0 星，-1 视为未知', () => {
        const res = validateColumnarSnapshot(
            {
                hasWatch: {
                    carNums: ['A-1', 'B-2', 'C-3'],
                    urls: ['a1', 'b2', 'c3'],
                    update_date: ['', '', ''],
                    scores: [0, -1, 4]
                }
            },
            3,
            3
        );
        expect(res.ok).toBe(true);
        if (res.ok) {
            expect(res.records.map((record) => record.score)).toEqual([0, undefined, 4]);
        }
    });

    it('长度不齐 / 越界 / NaN 一律拒绝', () => {
        const base = { carNums: ['A-1', 'B-2'], urls: ['a1', 'b2'], update_date: ['', ''] };
        expect(validateColumnarSnapshot({ hasWatch: { ...base, scores: [3] } }, 2).ok).toBe(false);
        expect(validateColumnarSnapshot({ hasWatch: { ...base, scores: [3, 6] } }, 2).ok).toBe(
            false
        );
        expect(validateColumnarSnapshot({ hasWatch: { ...base, scores: [3, -2] } }, 2).ok).toBe(
            false
        );
        expect(validateColumnarSnapshot({ hasWatch: { ...base, scores: [3, NaN] } }, 2).ok).toBe(
            false
        );
    });
});

describe('发布侧评分：显式值优先与 RatingCache 只读回退', () => {
    it('hasWatch 缺 score 时回退 RatingCache，且不写回 car_list', async () => {
        vi.spyOn(RatingCache, 'load').mockResolvedValue(undefined);
        vi.spyOn(RatingCache, 'get').mockImplementation((code: string) =>
            code === 'ABC-1' ? { rating: 4, updatedAt: 0 } : null
        );
        const source = [watch('ABC-1')];

        const result = await publishFullSnapshot(getList(source));

        expect(result.ok).toBe(true);
        const store = await decodePublished();
        expect(store.hasWatch.scores).toEqual([4]);
        expect(source[0].score).toBeUndefined();
    });

    it('显式 score:0 尊重不回退（不查 RatingCache），并作为明确 0 星入 scores 列', async () => {
        const get = vi.spyOn(RatingCache, 'get');
        const result = await publishFullSnapshot(getList([watch('ABC-1', 0)]));

        expect(result.ok).toBe(true);
        expect(get).not.toHaveBeenCalled();
        const store = await decodePublished();
        expect(store.hasWatch.scores).toEqual([0]);
    });

    it('显式 0 与 1..5 混排时保留列对齐', async () => {
        const result = await publishFullSnapshot(getList([watch('A-1', 0), watch('B-2', 3)]));

        expect(result.ok).toBe(true);
        const store = await decodePublished();
        expect(store.hasWatch.scores).toEqual([0, 3]);
    });
});

describe('快照小键辅助：schemaVersion 读取与全量调度', () => {
    it('readSnapshotSchemaVersion 兼容缺失 schemaVersion（按 v1）', () => {
        expect(readSnapshotSchemaVersion({ data: 'x' })).toBe(1);
        expect(readSnapshotSchemaVersion({ schemaVersion: 3 })).toBe(3);
        expect(readSnapshotSchemaVersion(null)).toBeNull();
    });

    it('shouldScheduleFullSync 只在 schema 升级或超过 24h 兜底时调度', () => {
        const now = 2_000_000_000_000;
        expect(shouldScheduleFullSync(false, now - 1000, now)).toBe(false);
        expect(shouldScheduleFullSync(false, now - DAILY_SYNC_INTERVAL, now)).toBe(false);
        expect(shouldScheduleFullSync(false, now - DAILY_SYNC_INTERVAL - 1, now)).toBe(true);
        expect(shouldScheduleFullSync(true, now, now)).toBe(true);
    });
});

describe('migrateLegacySnapshotMetaKeys：旧版整包快照自动迁移小键', () => {
    it('小键缺失时从旧整包回填 schema 与修订号，旧整包保留', () => {
        const legacy = {
            data: 'x',
            count: 1,
            hwm: '2026-01-01T00:00:00.000Z',
            ts: 100,
            revision: 200,
            mode: 'snapshot',
            ready: true,
            schemaVersion: 2
        };
        gm.set(GM_KEY_CAR_STATUS_DATA, legacy);

        migrateLegacySnapshotMetaKeys();

        expect(gm.get(GM_KEY_CAR_STATUS_SCHEMA)).toBe(2);
        expect(gm.get(GM_KEY_CAR_STATUS_SNAPSHOT_REV)).toBe(200);
        expect(gm.get(GM_KEY_CAR_STATUS_DATA)).toBe(legacy);
    });

    it('已有小键时不覆盖旧值', () => {
        gm.set(GM_KEY_CAR_STATUS_SCHEMA, 3);
        gm.set(GM_KEY_CAR_STATUS_SNAPSHOT_REV, 50);
        gm.set(GM_KEY_CAR_STATUS_DATA, { schemaVersion: 1, revision: 999, ts: 999 });

        migrateLegacySnapshotMetaKeys();

        expect(gm.get(GM_KEY_CAR_STATUS_SCHEMA)).toBe(3);
        expect(gm.get(GM_KEY_CAR_STATUS_SNAPSHOT_REV)).toBe(50);
    });
});

describe('isSnapshotSchemaStale：老用户升级重发判定', () => {
    it('缺失 schemaVersion 或 v1/v2 → true', () => {
        expect(isSnapshotSchemaStale({ data: 'x', count: 1 })).toBe(true);
        expect(isSnapshotSchemaStale({ schemaVersion: 1 })).toBe(true);
        expect(isSnapshotSchemaStale({ schemaVersion: 2 })).toBe(true);
    });

    it('当前版本 → false；无快照 / 非对象 → false', () => {
        expect(isSnapshotSchemaStale({ schemaVersion: CAR_STATUS_SNAPSHOT_VERSION })).toBe(false);
        expect(isSnapshotSchemaStale(undefined)).toBe(false);
        expect(isSnapshotSchemaStale(null)).toBe(false);
        expect(isSnapshotSchemaStale('str')).toBe(false);
    });
});
