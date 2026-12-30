/**
 * MissAV 原生收藏反向镜像协议 —— MissAV → GM 存储 → JavDB。
 *
 * 与 JavDB → MissAV 的清单同步（`vlt-sync-protocol.ts`）完全对称，但方向相反、
 * GM 键与修订号分配器独立，彼此水位线互不干扰：
 * - MissAV 侧所有收藏写入入口（全量同步 / 浏览收藏页自动校对 / 详情页按钮点击）
 *   在本地 `missav_saved` 仓库落库后调度发布全量快照；
 * - 快照以「归一化番号 → 小写 slug 数组」紧凑结构经 gzip + base64 写入 GM，
 *   同一番号的普通版 / 蓝标变体 / 中文字幕等变体各自独立保留；
 * - JavDB 侧只读消费该 GM 键，按番号反查收藏变体，用于卡片徽标与详情提示。
 *
 * 空快照同样发布（`count: 0, ready: true`），保证用户清空 MissAV 收藏后
 * JavDB 侧的旧徽标能被正确清掉，而不是因「无数据不写」永久残留。
 */

import { normalizeCarNum } from '@kernel/car-num';
import { withExclusiveLock } from '@platform/sync/index';

import { gunzipFromBase64, gzipToBase64 } from '@plugins/car-status-sync/car-status-columnar';
import { createLogger } from '@plugins/car-status-sync/car-status-logger';
import { getAllMissavSavedRecords, readMissavSavedMeta } from '@plugins/car-status-sync/missav-saved-db';

/** GM 存储键：MissAV 收藏反向镜像全量快照（gzip + base64）。 */
export const GM_KEY_MISSAV_SAVED_DATA = 'jhs_missav_saved_data';

/** GM 存储键：MissAV 收藏反向镜像单调修订号分配器。 */
export const GM_KEY_MISSAV_SAVED_REVISION = 'jhs_missav_saved_revision';

/** MissAV 侧发布互斥锁名（跨标签页串行化修订号分配与写入）。 */
export const MISSAV_SAVED_GM_PUBLISHER_LOCK = 'jhs-missav-saved-gm-publisher';

/** 默认发布防抖间隔（毫秒）：只需合并极短时间连点，保持跨站低延迟。 */
const DEFAULT_PUBLISH_DELAY_MS = 50;

/** 变体后缀 → 可读标签；未登记的后缀保留原始短标签。 */
const VARIANT_LABELS: Record<string, string> = {
    'chinese-subtitle': '中文字幕',
    'uncensored-leak': '蓝标变体'
};

const { warn: logWarn, err: logErr } = createLogger('[MissAV 收藏]');

/** 解压后的紧凑收藏快照。 */
export interface MissavSavedSnapshotData {
    /** 标准大写番号 → 已收藏的小写 slug 去重升序数组。 */
    byCarNum: Record<string, string[]>;
    /** 按 `/{lang}/saved` 分页顺序去重后的标准大写番号列表（旧快照可缺省）。 */
    order?: string[];
}

/** 写入 GM 存储的收藏反向镜像载荷。 */
export interface MissavSavedSyncPayload {
    /** `MissavSavedSnapshotData` JSON 经 gzip + base64 编码的字符串。 */
    data: string;
    /** 单调递增修订号。 */
    revision: number;
    /** 收藏 slug 总数（消费侧一致性校验）。 */
    count: number;
    /** 覆盖番号总数（消费侧一致性校验）。 */
    carCount: number;
    /** 发布时间戳（毫秒，等于本轮修订号）。 */
    ts: number;
    /** 就绪标记（允许空快照合法清空 JavDB 侧旧徽标）。 */
    ready: boolean;
    /** 发布来源站点 origin（跨域名防覆盖保护，旧载荷可缺失）。 */
    sourceOrigin?: string;
}

/** 消费侧解压后的收藏索引。 */
export interface MissavSavedIndex {
    byCarNum: Map<string, string[]>;
    /** 按 MissAV 收藏页顺序去重的番号数组（旧快照无此字段时为空数组）。 */
    order?: string[];
    revision: number;
    count: number;
    carCount: number;
    ts: number;
    ready: boolean;
    sourceOrigin?: string;
}

/** 收藏反向镜像发布结果。 */
export interface PublishMissavSavedResult {
    ok: boolean;
    revision: number;
    count: number;
    carCount: number;
    /** 已被更新修订号抢占（旧写不覆盖新写）或无需重复发布。 */
    skipped?: boolean;
}

/** 从本地库发布时的选项。 */
export interface PublishMissavSavedFromLocalOptions {
    /** 仅当 GM 缺失或落后于本地库时才写（启动补发布用）。 */
    onlyIfMissingOrStale?: boolean;
}

/** 当前标签页内的修订号逻辑时钟。 */
let lastIssuedRevision = 0;

/** 待执行的防抖发布定时器。 */
let scheduledTimer: ReturnType<typeof setTimeout> | undefined;

/** 取可选的 GM_removeValueChangeListener（部分油猴环境未提供）。 */
function getGmRemoveValueChangeListener(): ((id: number) => void) | null {
    const candidate: unknown = Reflect.get(globalThis, 'GM_removeValueChangeListener');
    if (typeof candidate !== 'function') return null;
    // 已知油猴全局 API：运行时类型已校验为函数，签名与 GM_addValueChangeListener 的返回值一致
    return candidate as (id: number) => void;
}

/** 读取 GM 值（GM API 不可用时返回 undefined，不抛异常）。 */
function readGmValue(key: string): unknown {
    try {
        if (typeof GM_getValue !== 'function') return undefined;
        return GM_getValue(key);
    } catch {
        return undefined;
    }
}

function getCurrentOrigin(): string | undefined {
    const origin = (globalThis as { location?: { origin?: unknown } }).location?.origin;
    return typeof origin === 'string' && origin.length > 0 && origin !== 'null' ? origin : undefined;
}

/** 写入 GM 值（GM 不可用或写入失败时告警记录，不影响本地收藏同步）。 */
function writeGmValue(key: string, value: unknown): void {
    try {
        if (typeof GM_setValue !== 'function') return;
        GM_setValue(key, value as string | number | boolean | object);
    } catch (err: unknown) {
        logWarn('写入 GM 键失败', key, err instanceof Error ? err.message : String(err));
    }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}

/**
 * 解析快照使用的标准番号。
 *
 * `normalizeCarNum(..., 'path')` 对带变体后缀的 FC2 slug
 * （如 `fc2-ppv-4955762-chinese-subtitle`）只会截取前两段得到 `FC2-PPV`，
 * 让所有 FC2 影片塌缩到同一个键；这里先从 slug 里恢复完整 FC2 编号，
 * 其余番号仍走领域层唯一权威归一化。
 */
function resolveSnapshotCarNum(carNumRaw: string | undefined, slug: string): string {
    const fc2 = /^fc2-ppv-(\d+)/i.exec(slug);
    if (fc2) return `FC2-PPV-${fc2[1]}`;
    return normalizeCarNum(carNumRaw || slug, 'path');
}

/**
 * 将 MissAV 收藏记录构造成跨站紧凑快照。
 *
 * slug 统一 trim + 小写（空串跳过）；归一化番号取自 `carNum`，
 * 缺省时回退 slug 本身，统一走 `normalizeCarNum(..., 'path')` 与本地库同源。
 * 同一番号下的多个变体聚合去重后按 slug 字典序排序，保证载荷幂等。
 */
export function buildMissavSavedSnapshotData(
    records: ReadonlyArray<{ slug: string; carNum?: string; order?: number }>
): { snapshot: MissavSavedSnapshotData; count: number; carCount: number } {
    const hasExplicitOrder = records.some(
        (rec) => rec && typeof rec.order === 'number' && Number.isFinite(rec.order)
    );
    const orderedRecords = hasExplicitOrder
        ? records
              .map((rec, index) => ({ rec, index }))
              .sort((a, b) => {
                  const oa =
                      a.rec && typeof a.rec.order === 'number' && Number.isFinite(a.rec.order)
                          ? a.rec.order
                          : Number.POSITIVE_INFINITY;
                  const ob =
                      b.rec && typeof b.rec.order === 'number' && Number.isFinite(b.rec.order)
                          ? b.rec.order
                          : Number.POSITIVE_INFINITY;
                  return oa !== ob ? oa - ob : a.index - b.index;
              })
              .map((entry) => entry.rec)
        : records;

    const byCarSet = new Map<string, Set<string>>();
    const carOrder: string[] = [];
    let count = 0;

    for (const rec of orderedRecords) {
        if (!rec || typeof rec.slug !== 'string') continue;
        const slug = rec.slug.trim().toLowerCase();
        if (!slug) continue;
        const carNum = resolveSnapshotCarNum(rec.carNum, slug);
        if (!carNum) continue;
        let set = byCarSet.get(carNum);
        if (!set) {
            set = new Set<string>();
            byCarSet.set(carNum, set);
            carOrder.push(carNum);
        }
        if (set.has(slug)) continue;
        set.add(slug);
        count++;
    }

    const byCarNum: Record<string, string[]> = {};
    for (const [carNum, set] of byCarSet) {
        byCarNum[carNum] = Array.from(set).sort();
    }
    return {
        snapshot: hasExplicitOrder ? { byCarNum, order: carOrder } : { byCarNum },
        count,
        carCount: byCarSet.size
    };
}

/** 将快照压缩为 gzip + base64（与列存/清单快照同一套压缩实现）。 */
export function encodeMissavSavedSnapshot(snapshot: MissavSavedSnapshotData): Promise<string | null> {
    return gzipToBase64(snapshot);
}

/** 解压并严格校验快照；压缩或校验失败返回 null。 */
export async function decodeMissavSavedSnapshot(base64: string): Promise<MissavSavedSnapshotData | null> {
    if (typeof base64 !== 'string' || !base64) return null;
    const raw = await gunzipFromBase64<unknown>(base64);
    return validateMissavSavedSnapshot(raw);
}

/**
 * 严格校验解压后的收藏快照：`byCarNum` 必须是纯对象，
 * 每个番号键非空，每个值必须是非空字符串数组。
 */
export function validateMissavSavedSnapshot(raw: unknown): MissavSavedSnapshotData | null {
    if (!isPlainObject(raw) || !isPlainObject(raw.byCarNum)) return null;

    const byCarNum: Record<string, string[]> = {};
    for (const [rawKey, rawSlugs] of Object.entries(raw.byCarNum)) {
        const carNum = rawKey.trim();
        if (!carNum || !Array.isArray(rawSlugs) || rawSlugs.length === 0) return null;
        const slugs: string[] = [];
        for (const slug of rawSlugs) {
            if (typeof slug !== 'string' || !slug.trim()) return null;
            slugs.push(slug);
        }
        byCarNum[carNum] = slugs;
    }

    if (raw.order === undefined) return { byCarNum };
    if (!Array.isArray(raw.order)) return null;
    const seen = new Set<string>();
    const order: string[] = [];
    for (const item of raw.order) {
        if (typeof item !== 'string' || !item.trim()) return null;
        const key = item.trim();
        if (seen.has(key) || !byCarNum[key]) continue;
        seen.add(key);
        order.push(key);
    }
    return { byCarNum, order };
}

/** 校验 GM 载荷外层字段类型。 */
export function isMissavSavedPayload(raw: unknown): raw is MissavSavedSyncPayload {
    if (!isPlainObject(raw)) return false;
    const { data, revision, count, carCount, ts, ready } = raw;
    return (
        typeof data === 'string' &&
        data.length > 0 &&
        typeof revision === 'number' &&
        Number.isInteger(revision) &&
        revision >= 0 &&
        typeof count === 'number' &&
        Number.isInteger(count) &&
        count >= 0 &&
        typeof carCount === 'number' &&
        Number.isInteger(carCount) &&
        carCount >= 0 &&
        typeof ts === 'number' &&
        Number.isFinite(ts) &&
        ts >= 0 &&
        typeof ready === 'boolean'
    );
}

/**
 * 分配下一个单调修订号并写回 GM。
 *
 * 与 VLT 发布器同款逻辑时钟：`max(now, persisted + 1, local + 1)`，
 * 保证跨标签页、跨刷新都不会回退。调用方须处于发布锁内。
 */
export function allocateMissavSavedRevision(): number {
    const now = Date.now();
    const persisted = readGmValue(GM_KEY_MISSAV_SAVED_REVISION);
    const base = typeof persisted === 'number' && Number.isInteger(persisted) && persisted >= 0 ? persisted : 0;
    lastIssuedRevision = Math.max(now, base + 1, lastIssuedRevision + 1);
    writeGmValue(GM_KEY_MISSAV_SAVED_REVISION, lastIssuedRevision);
    return lastIssuedRevision;
}

/**
 * 发布 MissAV 收藏全量快照到 GM。
 *
 * 在发布锁内分配修订号、压缩快照，并比对 GM 现有载荷的修订号防止旧写覆盖新写；
 * `records` 为空数组时照常发布空快照（清空收藏后的同步语义）。
 */
export async function publishMissavSavedSnapshot(
    records: ReadonlyArray<{ slug: string; carNum?: string; order?: number }>
): Promise<PublishMissavSavedResult> {
    const { snapshot, count, carCount } = buildMissavSavedSnapshotData(records);

    return withExclusiveLock(MISSAV_SAVED_GM_PUBLISHER_LOCK, async () => {
        const revision = allocateMissavSavedRevision();
        const data = await encodeMissavSavedSnapshot(snapshot);
        if (!data) {
            logErr('收藏快照压缩失败，跳过本次发布');
            return { ok: false, revision, count, carCount };
        }

        const current = readGmValue(GM_KEY_MISSAV_SAVED_DATA);
        const currentRevision =
            isPlainObject(current) && typeof current.revision === 'number' ? current.revision : -1;
        if (currentRevision >= revision) {
            return { ok: false, revision, count, carCount, skipped: true };
        }

        const sourceOrigin = getCurrentOrigin();
        const payload: MissavSavedSyncPayload = {
            data, revision, count, carCount, ts: revision, ready: true,
            ...(sourceOrigin ? { sourceOrigin } : {})
        };
        writeGmValue(GM_KEY_MISSAV_SAVED_DATA, payload);
        return { ok: true, revision, count, carCount };
    });
}

/**
 * 读取本地 `missav_saved` 全量记录与同步元数据后发布镜像。
 * - `onlyIfMissingOrStale`：GM 已就绪且（本地无记录且非本源刚清空，或 GM 不早于本地且条数一致）时跳过；
 * - 跨域名防覆盖：另一域名或从未全量同步的更少本地库不覆盖共享 GM 大快照。
 */
export async function publishMissavSavedFromLocalDB(
    options: PublishMissavSavedFromLocalOptions = {}
): Promise<PublishMissavSavedResult> {
    const records = await getAllMissavSavedRecords();
    const current = readGmValue(GM_KEY_MISSAV_SAVED_DATA);
    const hasReadyGm = isMissavSavedPayload(current) && current.ready === true;
    const currentOrigin = getCurrentOrigin();
    let metaLoaded = false;
    let meta: Awaited<ReturnType<typeof readMissavSavedMeta>> = null;
    const loadMetaOnce = async () => (metaLoaded ? meta : ((metaLoaded = true), (meta = await readMissavSavedMeta())));

    if (options.onlyIfMissingOrStale) {
        // 仅在启动补发布判定需要时读元数据，普通发布省去一次 IDB 打开与事务
        const localMeta = await loadMetaOnce();
        if (hasReadyGm) {
            const ownedByCurrent = current.sourceOrigin ? current.sourceOrigin === currentOrigin : localMeta !== null;
            const emptiedLocally =
                records.length === 0 && ownedByCurrent && current.count > 0 && (localMeta?.updatedAt ?? 0) > current.ts;
            const fresh =
                (records.length === 0 && !emptiedLocally) ||
                (current.ts >= (localMeta?.updatedAt ?? 0) && current.count === records.length);
            if (fresh) return { ok: true, revision: current.revision, count: current.count, carCount: current.carCount, skipped: true };
        }
    }

    if (hasReadyGm && current.count > records.length) {
        const differentOrigin = Boolean(current.sourceOrigin && currentOrigin && current.sourceOrigin !== currentOrigin);
        if (differentOrigin) {
            logWarn('检测到跨域名收藏快照来源不一致，已跳过局部覆盖', `GM(${current.sourceOrigin})=${current.count}，当前(${currentOrigin})=${records.length}`);
            return { ok: false, revision: current.revision, count: current.count, carCount: current.carCount, skipped: true };
        }
        if (!current.sourceOrigin && (await loadMetaOnce())?.lastFullSyncAt == null) {
            logWarn('当前站点尚未完成全量收藏同步，已跳过用更少本地记录覆盖既有 GM 快照', `GM=${current.count}，本地=${records.length}`);
            return { ok: false, revision: current.revision, count: current.count, carCount: current.carCount, skipped: true };
        }
    }

    return publishMissavSavedSnapshot(
        records.map((rec) => ({
            slug: rec.slug,
            carNum: rec.carNum,
            ...(rec.order !== undefined ? { order: rec.order } : {})
        }))
    );
}

function runScheduledPublish(): void {
    void publishMissavSavedFromLocalDB().catch((err: unknown) => {
        logErr('收藏镜像发布失败（本地收藏不受影响）', err instanceof Error ? err.message : String(err));
    });
}

/** 防抖调度一次本地库发布；重复调用只保留最后一次。 */
export function scheduleMissavSavedPublish(delayMs: number = DEFAULT_PUBLISH_DELAY_MS): void {
    clearTimeout(scheduledTimer);
    scheduledTimer = setTimeout(() => {
        scheduledTimer = undefined;
        runScheduledPublish();
    }, Math.max(0, delayMs));
}

/** 立即冲刷待执行的防抖发布（详情页/iframe 卸载前减少同步丢失）。 */
export function flushScheduledMissavSavedPublish(): void {
    if (scheduledTimer === undefined) return;
    clearTimeout(scheduledTimer);
    scheduledTimer = undefined;
    runScheduledPublish();
}

/** 取消尚未执行的防抖发布（测试 / 页面销毁清理用）。 */
export function cancelScheduledMissavSavedPublish(): void {
    clearTimeout(scheduledTimer);
    scheduledTimer = undefined;
}

/** 解压并校验载荷，同时核对声明计数，防止损坏载荷污染消费侧。 */
async function toMissavSavedIndex(payload: MissavSavedSyncPayload): Promise<MissavSavedIndex | null> {
    const snapshot = await decodeMissavSavedSnapshot(payload.data);
    if (!snapshot) {
        logWarn('MissAV 收藏快照解压或校验失败');
        return null;
    }
    let count = 0;
    for (const slugs of Object.values(snapshot.byCarNum)) count += slugs.length;
    const carCount = Object.keys(snapshot.byCarNum).length;
    if (count !== payload.count || carCount !== payload.carCount) {
        logWarn(
            'MissAV 收藏快照计数不一致，拒绝应用',
            `声明 ${payload.count}/${payload.carCount}，实际 ${count}/${carCount}`
        );
        return null;
    }
    return {
        byCarNum: new Map(Object.entries(snapshot.byCarNum)),
        ...(snapshot.order ? { order: snapshot.order } : {}),
        revision: payload.revision,
        count,
        carCount,
        ts: payload.ts,
        ready: true,
        ...(typeof payload.sourceOrigin === 'string' && payload.sourceOrigin ? { sourceOrigin: payload.sourceOrigin } : {})
    };
}

/** 从 GM 读取并解压收藏索引；缺失、损坏或未就绪时返回 null。 */
export async function readMissavSavedIndexFromGM(): Promise<MissavSavedIndex | null> {
    const payload = readGmValue(GM_KEY_MISSAV_SAVED_DATA);
    if (!isMissavSavedPayload(payload) || payload.ready !== true) return null;
    return toMissavSavedIndex(payload);
}

/**
 * 订阅 GM 收藏快照变更（JavDB 侧实时刷新用）。
 *
 * 维护单调 `lastRevision`，乱序到达的旧载荷直接忽略；
 * 返回取消订阅函数，并支持 `AbortSignal` 自动退订
 * （`GM_removeValueChangeListener` 可选存在，缺失时仅解除本地回调）。
 */
export function subscribeMissavSavedGMChanges(
    onUpdate: (index: MissavSavedIndex | null) => void,
    signal?: AbortSignal
): () => void {
    if (signal?.aborted) return () => undefined;
    if (typeof GM_addValueChangeListener !== 'function') return () => undefined;

    let lastRevision = -1;
    let disposed = false;
    let listenerId: number | null = null;

    const cleanup = (): void => {
        if (disposed) return;
        disposed = true;
        const remove = getGmRemoveValueChangeListener();
        if (listenerId !== null && remove) {
            try {
                remove(listenerId);
            } catch {
                /* 监听器可能已被脚本卸载 */
            }
        }
        signal?.removeEventListener('abort', cleanup);
    };

    try {
        listenerId = GM_addValueChangeListener(
            GM_KEY_MISSAV_SAVED_DATA,
            (_name: string, _oldValue: unknown, newValue: unknown) => {
                if (disposed || !isMissavSavedPayload(newValue) || newValue.ready !== true) return;
                if (newValue.revision <= lastRevision) return;
                lastRevision = newValue.revision;
                void toMissavSavedIndex(newValue)
                    .then((index) => {
                        if (disposed || !index || index.revision < lastRevision) return;
                        onUpdate(index);
                    })
                    .catch((err: unknown) => {
                        logErr('MissAV 收藏快照消费失败', err instanceof Error ? err.message : String(err));
                    });
            }
        );
    } catch {
        return () => undefined;
    }

    signal?.addEventListener('abort', cleanup, { once: true });
    return cleanup;
}

/**
 * 按 MissAV 收藏页顺序返回去重后的标准番号数组。
 * - 若快照含 `order`：先按 `order` 排列，再补齐任何不在 `order` 中的剩余键（字典序）；
 * - 若为旧版快照（无 `order`）：直接按标准番号字典序返回。
 */
export function getOrderedMissavSavedCarNums(index: MissavSavedIndex | null): string[] {
    if (!index) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    if (Array.isArray(index.order) && index.order.length > 0) {
        for (const carNum of index.order) {
            if (!index.byCarNum.has(carNum) || seen.has(carNum)) continue;
            seen.add(carNum);
            result.push(carNum);
        }
    }
    const remaining = Array.from(index.byCarNum.keys())
        .filter((carNum) => !seen.has(carNum))
        .sort();
    return [...result, ...remaining];
}

/** 按标准番号反查已收藏的 slug 列表；无命中返回空数组（返回值只读）。 */
export function lookupMissavSavedSlugs(index: MissavSavedIndex | null, carNum: string): string[] {
    if (!index) return [];
    const key = normalizeCarNum(carNum, 'upper');
    if (!key) return [];
    return index.byCarNum.get(key) ?? [];
}

/** 提取 slug 相对标准番号的变体后缀并格式化可读标签（纯番号 → 原版）。 */
export function formatMissavVariantLabel(slug: string, carNum: string): string {
    const slugLower = (slug || '').trim().toLowerCase();
    if (!slugLower) return '原版';
    const base = normalizeCarNum(carNum || slugLower, 'path').toLowerCase();
    if (!base || slugLower === base) return '原版';
    const prefix = `${base}-`;
    if (!slugLower.startsWith(prefix)) return '原版';
    const suffix = slugLower.slice(prefix.length);
    if (!suffix) return '原版';
    return VARIANT_LABELS[suffix] ?? suffix;
}