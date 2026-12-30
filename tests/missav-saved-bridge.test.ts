/**
 * MissAV 收藏反向镜像协议回归测试（MissAV → GM → JavDB）。
 *
 * coverage：
 * 1. 快照构造（多变体 / FC2 / 大小写去重 / 空记录）；
 * 2. gzip + base64 往返与畸形载荷拒收；
 * 3. 发布修订号单调、旧写不覆盖新写、空快照照常发布；
 * 4. GM 消费读取、按番号反查、变更订阅（旧修订号忽略 / AbortSignal 退订）；
 * 5. 变体标签格式化。
 *
 * environment: node（注入 GM 替身；Web Locks 缺失时 withExclusiveLock 直接执行）。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { gzipToBase64 } from '@plugins/car-status-sync/car-status-columnar';
import * as savedDb from '@plugins/car-status-sync/missav-saved-db';
import {
    GM_KEY_MISSAV_SAVED_DATA,
    GM_KEY_MISSAV_SAVED_REVISION,
    allocateMissavSavedRevision,
    buildMissavSavedSnapshotData,
    cancelScheduledMissavSavedPublish,
    decodeMissavSavedSnapshot,
    encodeMissavSavedSnapshot,
    flushScheduledMissavSavedPublish,
    formatMissavVariantLabel,
    getOrderedMissavSavedCarNums,
    isMissavSavedPayload,
    lookupMissavSavedSlugs,
    publishMissavSavedFromLocalDB,
    publishMissavSavedSnapshot,
    readMissavSavedIndexFromGM,
    scheduleMissavSavedPublish,
    subscribeMissavSavedGMChanges,
    validateMissavSavedSnapshot,
    type MissavSavedIndex,
    type MissavSavedSyncPayload
} from '@plugins/car-status-sync/missav-saved-protocol';

/** GM 存储替身。 */
const gm = new Map<string, unknown>();

/** GM 变更监听器替身（记录回调与退订调用）。 */
type GmListener = (name: string, oldValue: unknown, newValue: unknown, remote: boolean) => void;

let gmListener: GmListener | null = null;
const removedListenerIds: number[] = [];

function installGmStubs(): void {
    gm.clear();
    gmListener = null;
    removedListenerIds.length = 0;
    vi.stubGlobal('GM_getValue', (key: string, fallback?: unknown) => (gm.has(key) ? gm.get(key) : fallback));
    vi.stubGlobal('GM_setValue', (key: string, value: unknown) => {
        gm.set(key, value);
    });
    vi.stubGlobal('GM_addValueChangeListener', (_key: string, cb: GmListener) => {
        gmListener = cb;
        return 11;
    });
    vi.stubGlobal('GM_removeValueChangeListener', (id: number) => {
        removedListenerIds.push(id);
    });
}

beforeEach(() => {
    installGmStubs();
});

afterEach(() => {
    cancelScheduledMissavSavedPublish();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

/** 构造一份合法的 GM 载荷（真实压缩）。 */
async function makePayload(
    records: ReadonlyArray<{ slug: string; carNum?: string }>,
    revision: number
): Promise<MissavSavedSyncPayload> {
    const { snapshot, count, carCount } = buildMissavSavedSnapshotData(records);
    const data = await encodeMissavSavedSnapshot(snapshot);
    if (!data) throw new Error('测试环境不支持 CompressionStream');
    return { data, revision, count, carCount, ts: revision, ready: true };
}

// ---------------------------------------------------------------------------
// 快照构造
// ---------------------------------------------------------------------------

describe('buildMissavSavedSnapshotData', () => {
    it('同番号多变体聚合、去重并字典序排序', () => {
        const { snapshot, count, carCount } = buildMissavSavedSnapshotData([
            { slug: 'royd-380' },
            { slug: 'royd-380-chinese-subtitle' },
            { slug: 'royd-380-uncensored-leak' },
            { slug: 'ROYD-380' }
        ]);

        expect(carCount).toBe(1);
        expect(count).toBe(3);
        expect(snapshot.byCarNum['ROYD-380']).toEqual([
            'royd-380',
            'royd-380-chinese-subtitle',
            'royd-380-uncensored-leak'
        ]);
    });

    it('FC2 番号保留完整形态并归入标准大写键', () => {
        const { snapshot, count, carCount } = buildMissavSavedSnapshotData([
            { slug: 'fc2-ppv-4955762' },
            { slug: ' fc2-ppv-4955762-chinese-subtitle ' },
            // 本地库可能存入被 path 策略截断的 carNum，快照必须从 slug 恢复完整编号
            { slug: 'fc2-ppv-4955762-uncensored-leak', carNum: 'FC2-PPV' }
        ]);

        expect(carCount).toBe(1);
        expect(count).toBe(3);
        expect(snapshot.byCarNum['FC2-PPV-4955762']).toEqual([
            'fc2-ppv-4955762',
            'fc2-ppv-4955762-chinese-subtitle',
            'fc2-ppv-4955762-uncensored-leak'
        ]);
    });

    it('优先使用记录自带 carNum，大小写与空白统一', () => {
        const { snapshot } = buildMissavSavedSnapshotData([
            { slug: 'Royd-380-4K', carNum: 'royd-380' }
        ]);

        expect(snapshot.byCarNum).toEqual({ 'ROYD-380': ['royd-380-4k'] });
    });

    it('空记录与无效 slug 产出空快照', () => {
        const empty = buildMissavSavedSnapshotData([]);
        expect(empty).toEqual({ snapshot: { byCarNum: {} }, count: 0, carCount: 0 });

        const invalid = buildMissavSavedSnapshotData([{ slug: '   ' }]);
        expect(invalid.count).toBe(0);
        expect(invalid.snapshot.byCarNum).toEqual({});
    });
});

// ---------------------------------------------------------------------------
// 编解码与校验
// ---------------------------------------------------------------------------

describe('encodeMissavSavedSnapshot / decodeMissavSavedSnapshot', () => {
    it('gzip + base64 往返保持快照一致', async () => {
        const { snapshot } = buildMissavSavedSnapshotData([
            { slug: 'royd-380' },
            { slug: 'royd-380-uncensored-leak' },
            { slug: 'fc2-ppv-4955762' }
        ]);
        const encoded = await encodeMissavSavedSnapshot(snapshot);
        expect(typeof encoded).toBe('string');

        const decoded = await decodeMissavSavedSnapshot(encoded as string);
        expect(decoded).toEqual(snapshot);
    });

    it('空快照也可往返（清空收藏语义）', async () => {
        const encoded = await encodeMissavSavedSnapshot({ byCarNum: {} });
        expect(await decodeMissavSavedSnapshot(encoded as string)).toEqual({ byCarNum: {} });
    });

    it('带 order 的快照按顺序往返，旧快照缺省 order 时按字典序兜底', async () => {
        const { snapshot } = buildMissavSavedSnapshotData([
            { slug: 'ccc-003', order: 2 },
            { slug: 'aaa-001-chinese-subtitle', order: 0 },
            { slug: 'aaa-001', order: 3 },
            { slug: 'bbb-002', order: 1 }
        ]);
        expect(snapshot.order).toEqual(['AAA-001', 'BBB-002', 'CCC-003']);

        const encoded = await encodeMissavSavedSnapshot(snapshot);
        const decoded = await decodeMissavSavedSnapshot(encoded as string);
        expect(decoded).toEqual(snapshot);

        expect(
            getOrderedMissavSavedCarNums({
                byCarNum: new Map(Object.entries(snapshot.byCarNum)),
                order: snapshot.order,
                revision: 1,
                count: 4,
                carCount: 3,
                ts: 1,
                ready: true
            })
        ).toEqual(['AAA-001', 'BBB-002', 'CCC-003']);

        // 旧快照无 order 字段 → 按标准番号字典序返回
        expect(
            getOrderedMissavSavedCarNums({
                byCarNum: new Map([
                    ['ZZZ-009', ['zzz-009']],
                    ['AAA-001', ['aaa-001']]
                ]),
                revision: 1,
                count: 2,
                carCount: 2,
                ts: 1,
                ready: true
            })
        ).toEqual(['AAA-001', 'ZZZ-009']);
    });

    it('畸形 base64 / 畸形快照一律拒收', async () => {
        expect(await decodeMissavSavedSnapshot('')).toBeNull();
        expect(await decodeMissavSavedSnapshot('@@@不是 base64@@@')).toBeNull();

        const badValue = await gzipToBase64({ byCarNum: { 'ROYD-380': [] } });
        expect(await decodeMissavSavedSnapshot(badValue as string)).toBeNull();

        const badSlug = await gzipToBase64({ byCarNum: { 'ROYD-380': ['royd-380', 42] } });
        expect(await decodeMissavSavedSnapshot(badSlug as string)).toBeNull();
    });
});

describe('validateMissavSavedSnapshot', () => {
    it('接受合法结构并原样保留 slug 数组', () => {
        expect(validateMissavSavedSnapshot({ byCarNum: { 'ROYD-380': ['royd-380'] } })).toEqual({
            byCarNum: { 'ROYD-380': ['royd-380'] }
        });
    });

    it.each([
        ['非对象', null],
        ['数组', []],
        ['缺 byCarNum', {}],
        ['byCarNum 非对象', { byCarNum: [] }],
        ['空 key', { byCarNum: { '  ': ['x'] } }],
        ['值非数组', { byCarNum: { 'ROYD-380': 'royd-380' } }],
        ['空数组', { byCarNum: { 'ROYD-380': [] } }],
        ['空 slug', { byCarNum: { 'ROYD-380': ['  '] } }],
        ['order 非数组', { byCarNum: { 'ROYD-380': ['royd-380'] }, order: 'ROYD-380' }],
        ['order 含空项', { byCarNum: { 'ROYD-380': ['royd-380'] }, order: ['   '] }]
    ])('拒绝%s', (_label, raw) => {
        expect(validateMissavSavedSnapshot(raw)).toBeNull();
    });
});

describe('isMissavSavedPayload', () => {
    const valid: MissavSavedSyncPayload = {
        data: 'abc',
        revision: 1,
        count: 2,
        carCount: 1,
        ts: 1,
        ready: true
    };

    it('接受完整载荷', () => {
        expect(isMissavSavedPayload(valid)).toBe(true);
    });

    it.each([
        ['data 为空', { ...valid, data: '' }],
        ['revision 非整数', { ...valid, revision: 1.5 }],
        ['count 为负', { ...valid, count: -1 }],
        ['ts 非数字', { ...valid, ts: '1' }],
        ['ready 非布尔', { ...valid, ready: 'yes' }]
    ])('拒绝 %s', (_label, raw) => {
        expect(isMissavSavedPayload(raw)).toBe(false);
    });
});

// ---------------------------------------------------------------------------
// 发布侧
// ---------------------------------------------------------------------------

describe('allocateMissavSavedRevision', () => {
    it('单调递增且写回 GM 分配器', () => {
        const first = allocateMissavSavedRevision();
        const second = allocateMissavSavedRevision();

        expect(second).toBeGreaterThan(first);
        expect(gm.get(GM_KEY_MISSAV_SAVED_REVISION)).toBe(second);
    });
});

describe('publishMissavSavedSnapshot', () => {
    it('发布后 GM 载荷计数与修订号一致', async () => {
        const result = await publishMissavSavedSnapshot([
            { slug: 'royd-380' },
            { slug: 'royd-380-chinese-subtitle' },
            { slug: 'fc2-ppv-4955762' }
        ]);

        expect(result.ok).toBe(true);
        expect(result.count).toBe(3);
        expect(result.carCount).toBe(2);
        const payload = gm.get(GM_KEY_MISSAV_SAVED_DATA) as MissavSavedSyncPayload;
        expect(isMissavSavedPayload(payload)).toBe(true);
        expect(payload.revision).toBe(result.revision);
        expect(payload.ts).toBe(result.revision);
        expect(payload.ready).toBe(true);
    });

    it('空记录照常发布空快照（不支持「无数据不写」）', async () => {
        const result = await publishMissavSavedSnapshot([]);

        expect(result.ok).toBe(true);
        expect(result.count).toBe(0);
        expect(result.carCount).toBe(0);
        const payload = gm.get(GM_KEY_MISSAV_SAVED_DATA) as MissavSavedSyncPayload;
        expect(payload.count).toBe(0);
        expect(payload.carCount).toBe(0);
        expect(payload.ready).toBe(true);
        expect(await readMissavSavedIndexFromGM()).not.toBeNull();
    });

    it('旧写不覆盖新写（GM 已有更高修订号时跳过）', async () => {
        const future = Date.now() + 10_000_000;
        const existing = await makePayload([{ slug: 'old-001' }], future);
        gm.set(GM_KEY_MISSAV_SAVED_DATA, existing);

        const result = await publishMissavSavedSnapshot([{ slug: 'new-002' }]);

        expect(result.ok).toBe(false);
        expect(result.skipped).toBe(true);
        expect(gm.get(GM_KEY_MISSAV_SAVED_DATA)).toBe(existing);
    });

    it('连续发布修订号持续递增，GM 保留最新载荷', async () => {
        const first = await publishMissavSavedSnapshot([{ slug: 'abc-123' }]);
        const second = await publishMissavSavedSnapshot([{ slug: 'abc-123' }, { slug: 'def-456' }]);

        expect(second.revision).toBeGreaterThan(first.revision);
        const payload = gm.get(GM_KEY_MISSAV_SAVED_DATA) as MissavSavedSyncPayload;
        expect(payload.revision).toBe(second.revision);
        expect(payload.count).toBe(2);
    });
});

// ---------------------------------------------------------------------------
// 消费侧
// ---------------------------------------------------------------------------

describe('readMissavSavedIndexFromGM / lookupMissavSavedSlugs', () => {
    it('读取已发布快照并按标准番号反查变体', async () => {
        await publishMissavSavedSnapshot([
            { slug: 'royd-380' },
            { slug: 'royd-380-chinese-subtitle' },
            { slug: 'fc2-ppv-4955762' }
        ]);

        const index = await readMissavSavedIndexFromGM();
        expect(index).not.toBeNull();
        const typed = index as MissavSavedIndex;
        expect(typed.count).toBe(3);
        expect(typed.carCount).toBe(2);

        expect(lookupMissavSavedSlugs(typed, 'royd-380')).toEqual([
            'royd-380',
            'royd-380-chinese-subtitle'
        ]);
        expect(lookupMissavSavedSlugs(typed, 'ROYD-380')).toEqual([
            'royd-380',
            'royd-380-chinese-subtitle'
        ]);
        expect(lookupMissavSavedSlugs(typed, 'FC2-PPV-4955762')).toEqual(['fc2-ppv-4955762']);
        expect(lookupMissavSavedSlugs(typed, 'NOPE-001')).toEqual([]);
        expect(lookupMissavSavedSlugs(null, 'ROYD-380')).toEqual([]);
    });

    it('GM 缺失 / 未就绪 / 损坏载荷返回 null', async () => {
        expect(await readMissavSavedIndexFromGM()).toBeNull();

        const notReady = await makePayload([{ slug: 'abc-123' }], 1);
        gm.set(GM_KEY_MISSAV_SAVED_DATA, { ...notReady, ready: false });
        expect(await readMissavSavedIndexFromGM()).toBeNull();

        const broken = await makePayload([{ slug: 'abc-123' }], 2);
        gm.set(GM_KEY_MISSAV_SAVED_DATA, { ...broken, data: '@@@' });
        expect(await readMissavSavedIndexFromGM()).toBeNull();

        const mismatched = await makePayload([{ slug: 'abc-123' }], 3);
        gm.set(GM_KEY_MISSAV_SAVED_DATA, { ...mismatched, count: 9 });
        expect(await readMissavSavedIndexFromGM()).toBeNull();
    });
});

describe('subscribeMissavSavedGMChanges', () => {
    it('收到新载荷回调索引；旧修订号被忽略', async () => {
        const updates: MissavSavedIndex[] = [];
        const unsubscribe = subscribeMissavSavedGMChanges((index) => {
            if (index) updates.push(index);
        });
        expect(gmListener).not.toBeNull();

        const newer = await makePayload([{ slug: 'royd-380' }], 2000);
        gmListener!(GM_KEY_MISSAV_SAVED_DATA, undefined, newer, true);
        await vi.waitFor(() => expect(updates.length).toBe(1));
        expect(updates[0].byCarNum.get('ROYD-380')).toEqual(['royd-380']);

        const older = await makePayload([{ slug: 'old-001' }], 1000);
        // 旧修订号在同步门控处被丢弃，不进入异步解码，无需等待
        gmListener!(GM_KEY_MISSAV_SAVED_DATA, newer, older, true);
        expect(updates.length).toBe(1);

        unsubscribe();
    });

    it('AbortSignal 退订后不再回调，并调用可选移除接口', async () => {
        const controller = new AbortController();
        const updates: (MissavSavedIndex | null)[] = [];
        const unsubscribe = subscribeMissavSavedGMChanges((index) => updates.push(index), controller.signal);
        expect(gmListener).not.toBeNull();

        const wired = await makePayload([{ slug: 'abc-123' }], 3000);
        gmListener!(GM_KEY_MISSAV_SAVED_DATA, undefined, wired, true);
        await vi.waitFor(() => expect(updates.length).toBe(1));

        controller.abort();
        expect(removedListenerIds).toEqual([11]);

        // 已退订：回调首行同步返回，不进入异步解码
        const later = await makePayload([{ slug: 'def-456' }], 4000);
        gmListener!(GM_KEY_MISSAV_SAVED_DATA, wired, later, true);
        expect(updates.length).toBe(1);

        // 返回的取消函数可重复调用且不抛
        unsubscribe();
    });
});

// ---------------------------------------------------------------------------
// 变体标签
// ---------------------------------------------------------------------------

describe('formatMissavVariantLabel', () => {
    it('已知后缀映射为可读标签', () => {
        expect(formatMissavVariantLabel('royd-380-chinese-subtitle', 'ROYD-380')).toBe('中文字幕');
        expect(formatMissavVariantLabel('royd-380-uncensored-leak', 'royd-380')).toBe('蓝标变体');
    });

    it('纯番号返回原版', () => {
        expect(formatMissavVariantLabel('royd-380', 'ROYD-380')).toBe('原版');
        expect(formatMissavVariantLabel('fc2-ppv-4955762', 'FC2-PPV-4955762')).toBe('原版');
        expect(formatMissavVariantLabel('', 'ROYD-380')).toBe('原版');
    });

    it('未登记后缀保留原始短标签，大小写不敏感', () => {
        expect(formatMissavVariantLabel('ROYD-380-4K', 'royd-380')).toBe('4k');
        expect(formatMissavVariantLabel('abc-123-special-edit', 'ABC-123')).toBe('special-edit');
    });
});
// ---------------------------------------------------------------------------
// 本地库发布与防抖调度
// ---------------------------------------------------------------------------

describe('publishMissavSavedFromLocalDB / scheduleMissavSavedPublish', () => {
    it('默认发布路径跳过多余的 readMissavSavedMeta', async () => {
        const recordsSpy = vi.spyOn(savedDb, 'getAllMissavSavedRecords').mockResolvedValue([
            { slug: 'royd-380', carNum: 'ROYD-380', savedAt: 1 }
        ]);
        const metaSpy = vi.spyOn(savedDb, 'readMissavSavedMeta');

        const res = await publishMissavSavedFromLocalDB();

        expect(recordsSpy).toHaveBeenCalledTimes(1);
        expect(metaSpy).not.toHaveBeenCalled();
        expect(res.ok).toBe(true);
        expect(res.count).toBe(1);
        expect(isMissavSavedPayload(gm.get(GM_KEY_MISSAV_SAVED_DATA))).toBe(true);
    });

    it('onlyIfMissingOrStale 路径仍读取元数据判定新鲜度', async () => {
        vi.spyOn(savedDb, 'getAllMissavSavedRecords').mockResolvedValue([]);
        const metaSpy = vi.spyOn(savedDb, 'readMissavSavedMeta').mockResolvedValue(null);

        const res = await publishMissavSavedFromLocalDB({ onlyIfMissingOrStale: true });

        expect(metaSpy).toHaveBeenCalledTimes(1);
        expect(res.ok).toBe(true);
        expect(res.count).toBe(0);
    });

    it('默认防抖窗口已缩短至 <=80ms（推进 60ms 即触发发布）', async () => {
        vi.useFakeTimers();
        const recordsSpy = vi.spyOn(savedDb, 'getAllMissavSavedRecords').mockResolvedValue([]);

        scheduleMissavSavedPublish();
        await vi.advanceTimersByTimeAsync(60);

        expect(recordsSpy).toHaveBeenCalledTimes(1);
    });

    it('跨域名局部库不会覆盖另一来源更大的 GM 快照', async () => {
        const wsPayload = await makePayload(
            [{ slug: 'a-001' }, { slug: 'b-002' }, { slug: 'c-003' }],
            5000
        );
        gm.set(GM_KEY_MISSAV_SAVED_DATA, { ...wsPayload, sourceOrigin: 'https://missav.ws' });
        vi.stubGlobal('location', { origin: 'https://missav.live' });
        vi.spyOn(savedDb, 'getAllMissavSavedRecords').mockResolvedValue([
            { slug: 'only-1', carNum: 'ONLY-1', savedAt: 6000 }
        ]);

        const res = await publishMissavSavedFromLocalDB();

        expect(res.ok).toBe(false);
        expect(res.skipped).toBe(true);
        expect((gm.get(GM_KEY_MISSAV_SAVED_DATA) as MissavSavedSyncPayload).count).toBe(3);
    });

    it('无 sourceOrigin 的旧大快照不会被从未全量同步的小本地库覆盖', async () => {
        const legacyPayload = await makePayload([{ slug: 'a-001' }, { slug: 'b-002' }], 5000);
        gm.set(GM_KEY_MISSAV_SAVED_DATA, legacyPayload);
        vi.spyOn(savedDb, 'getAllMissavSavedRecords').mockResolvedValue([
            { slug: 'only-1', carNum: 'ONLY-1', savedAt: 6000 }
        ]);
        vi.spyOn(savedDb, 'readMissavSavedMeta').mockResolvedValue({
            key: 'missav_saved_meta',
            count: 1,
            lastFullSyncAt: null,
            updatedAt: 6000
        });

        const res = await publishMissavSavedFromLocalDB();

        expect(res.ok).toBe(false);
        expect(res.skipped).toBe(true);
        expect((gm.get(GM_KEY_MISSAV_SAVED_DATA) as MissavSavedSyncPayload).count).toBe(2);
    });

    it('onlyIfMissingOrStale：本源刚删空最后一条时补发空快照，未初始化站点仍跳过', async () => {
        const ownedPayload = await makePayload([{ slug: 'last-001' }], 5000);
        gm.set(GM_KEY_MISSAV_SAVED_DATA, { ...ownedPayload, sourceOrigin: 'https://missav.ws' });
        vi.stubGlobal('location', { origin: 'https://missav.ws' });
        vi.spyOn(savedDb, 'getAllMissavSavedRecords').mockResolvedValue([]);
        vi.spyOn(savedDb, 'readMissavSavedMeta').mockResolvedValue({
            key: 'missav_saved_meta',
            count: 0,
            lastFullSyncAt: 4000,
            updatedAt: 6000
        });

        const cleared = await publishMissavSavedFromLocalDB({ onlyIfMissingOrStale: true });
        expect(cleared.ok).toBe(true);
        expect(cleared.skipped).toBeUndefined();
        expect(cleared.count).toBe(0);
        expect((gm.get(GM_KEY_MISSAV_SAVED_DATA) as MissavSavedSyncPayload).count).toBe(0);

        // 换成未初始化镜像站：即使 GM 有旧记录，也不应清空
        gm.set(GM_KEY_MISSAV_SAVED_DATA, { ...ownedPayload, sourceOrigin: 'https://missav.ws' });
        vi.stubGlobal('location', { origin: 'https://missav.ai' });
        const skipped = await publishMissavSavedFromLocalDB({ onlyIfMissingOrStale: true });
        expect(skipped.ok).toBe(true);
        expect(skipped.skipped).toBe(true);
        expect((gm.get(GM_KEY_MISSAV_SAVED_DATA) as MissavSavedSyncPayload).count).toBe(1);
    });

    it('flushScheduledMissavSavedPublish 立即冲刷待执行防抖且不重复触发', async () => {
        vi.useFakeTimers();
        const recordsSpy = vi.spyOn(savedDb, 'getAllMissavSavedRecords').mockResolvedValue([]);

        scheduleMissavSavedPublish(50);
        flushScheduledMissavSavedPublish();
        await Promise.resolve();
        expect(recordsSpy).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(100);
        expect(recordsSpy).toHaveBeenCalledTimes(1);
    });

    it('GM_setValue 抛异常时记录告警而非静默吞错', async () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        vi.stubGlobal('GM_setValue', () => {
            throw new Error('quota exceeded');
        });

        await publishMissavSavedSnapshot([{ slug: 'abc-123' }]);

        expect(warnSpy).toHaveBeenCalledWith(
            expect.stringContaining('写入 GM 键失败'),
            expect.any(String),
            '',
            expect.any(String),
            'quota exceeded'
        );
    });
});
