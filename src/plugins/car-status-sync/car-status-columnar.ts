/**
 * 列存转换模块 —— car_list 原始行式数据 ↔ 列存压缩格式互转。
 *
 * 来源：archetype/jhsCarListReader.user.js L147-284 + L340-389（normalizeUrl/
 * toColumnar/buildDelta）+ archetype/missavStatusTag.user.js L310-330（columnarToFlat）。
 *
 * 列存格式将 5.5 万条行式记录按 status 分组为 4 组并列数组（carNums/urls），
 * 相同结构的同质数据 gzip 压缩率更高（~85%），base64 后约 600KB，
 * 远低于 GM 存储限制，适合跨域传递。
 */

import { HAS_WATCH_ACTION } from '@constants/status';
import { normalizeCarNum } from '@kernel/car-num';
import type { CarRecord } from '@platform/storage/storage-manager';
import {
    CAR_STATUS_SCORE_UNKNOWN,
    normalizeCarStatusScore,
    STATUS_LIST,
    VIDEO_ROUTE_PREFIX,
    type ColumnarStore,
    type StatusColumn
} from '@plugins/car-status-sync/domain/car-status-config';

/**
 * 把 url 规整为「仅保留 /v/ 后的短码」或「原样保留路径」。
 *
 * 转换示例（来源：jhsCarListReader.user.js L195-218）：
 *   https://javdb.com/v/ZGY1J   →  ZGY1J
 *   /v/ZGY1J                    →  ZGY1J
 *   https://javdb.com/v/a?a=1   →  a?a=1（保留 query）
 *   https://javdb.com/actors/12 →  /actors/12（非 /v/ 路径原样保留）
 *
 * @param rawUrl 原始 URL
 * @returns code 规整后的值；malformed 是否无法解析
 */
export function normalizeUrl(rawUrl: string): { code: string; malformed: boolean } {
    let path: string;
    try {
        if (/^https?:\/\//.test(rawUrl)) {
            const u = new URL(rawUrl);
            path = u.pathname + (u.search || '');
        } else if (rawUrl.startsWith('/')) {
            path = rawUrl;
        } else {
            return { code: rawUrl, malformed: true };
        }
    } catch {
        return { code: rawUrl, malformed: true };
    }

    // 剥离 /v/ 路由前缀（仅当出现这个前缀时才剥离）
    if (path.startsWith(VIDEO_ROUTE_PREFIX)) {
        return { code: path.slice(VIDEO_ROUTE_PREFIX.length), malformed: false };
    }
    return { code: path, malformed: false };
}

/**
 * 将服务端返回的 url_path 还原为完整 javdb URL。
 * 来源：missavStatusTag.user.js L140-146。
 * @param urlPath vid 短码（如 "ZGY1J"）或以 "/" 开头的路径（如 "/actors/12"）
 * @returns 完整 URL
 */
export function buildJavdbUrl(urlPath: string): string {
    if (!urlPath) return 'https://javdb.com';
    if (urlPath.startsWith('/')) {
        return 'https://javdb.com' + urlPath;
    }
    return 'https://javdb.com/v/' + urlPath;
}

/**
 * 将原始 car_list（每条含 carNum/url/status/updateDate 等字段）
 * 转换为「按 status 分组」的列存压缩格式。
 *
 * 来源：jhsCarListReader.user.js L241-284。
 *
 * 设计点：
 *  - url 只保留 path + 剥离 /v/ 路由前缀（只需存 vid 短码）
 *  - 不输出 names/createDate/publishTime/remark/starId（同步任务用不到）
 *  - 同一 carNum 在同一 status 中出现时，后写覆盖（保留 updateDate 最新原则）
 *
 * @param carList 原始数据（storageManager.getCarList() 返回的 CarRecord[]）
 * @returns byStatus 列存分组；dropped 无效记录数；malformed url 异常数
 */
export function toColumnar(carList: CarRecord[]): {
    byStatus: Record<
        string,
        { carNums: string[]; urls: string[]; update_date: string[]; scores?: number[] }
    >;
    dropped: number;
    malformed: number;
} {
    // status -> Map(carNum -> {url, updateDate, score})
    const groups: Record<
        string,
        Map<string, { url: string; updateDate: string; score: number }>
    > = Object.create(null);
    let dropped = 0;
    let malformed = 0;

    for (const item of carList) {
        if (!item || typeof item !== 'object') {
            dropped++;
            continue;
        }
        // 字段缺失校验：carNum / url / status 三者必须都有
        if (!item.carNum || !item.url || !item.status) {
            dropped++;
            continue;
        }

        const status = item.status;
        if (!groups[status]) {
            groups[status] = new Map();
        }

        const { code, malformed: bad } = normalizeUrl(item.url);
        if (bad) malformed++;

        // 仅 hasWatch 桶收集评分；未知评分记 -1（v3 哨兵），明确 0 星保留 0。
        const score =
            status === HAS_WATCH_ACTION
                ? (normalizeCarStatusScore(item.score) ?? CAR_STATUS_SCORE_UNKNOWN)
                : CAR_STATUS_SCORE_UNKNOWN;

        // 同 carNum 在同一 status 重复时，后写覆盖（保留 updateDate 最新原则由 carList 自身排序保证）
        groups[status].set(item.carNum, { url: code, updateDate: item.updateDate || '', score });
    }

    // Map → 列存数组
    const byStatus: Record<
        string,
        { carNums: string[]; urls: string[]; update_date: string[]; scores?: number[] }
    > = {};
    for (const status of Object.keys(groups)) {
        const map = groups[status];
        const carNums: string[] = [];
        const urls: string[] = [];
        const update_date: string[] = [];
        const scores: number[] = [];
        let hasScore = false;
        for (const [carNum, { url, updateDate, score }] of map) {
            carNums.push(carNum);
            urls.push(url);
            update_date.push(updateDate);
            if (status === HAS_WATCH_ACTION) {
                scores.push(score);
                // 任一 0..5（含明确 0 星）即输出评分列；全未知（-1）时省略省体积。
                if (score >= 0) hasScore = true;
            }
        }
        const column: { carNums: string[]; urls: string[]; update_date: string[]; scores?: number[] } = {
            carNums,
            urls,
            update_date
        };
        // 全未评分时省略 scores 列，节省体积（旧快照亦无该列）。
        if (status === HAS_WATCH_ACTION && hasScore) column.scores = scores;
        byStatus[status] = column;
    }

    return { byStatus, dropped, malformed };
}

/**
 * 将列存格式转换为行式数组（missav 端写入本地 IndexedDB 用）。
 *
 * 来源：missavStatusTag.user.js L310-330 columnarToFlat。
 * 列存: {filter:{carNums:[],urls:[]}, favorite:{...}, ...}
 * 行式: [{carNum, status, url_path}, ...]
 *
 * 评分解码按快照协议版本区分（v3 起精确区分明确 0 星与未知评分）：
 * - `schemaVersion >= 3`：0..5 原样回填（0 = 明确未评分），-1 = 未知省略；
 * - 旧快照（默认 v2）：0 与 -1 一律视为未知省略，仅 1..5 回填（零破坏兼容）。
 *
 * @param store 列存数据（解压后的 ColumnarStore 或部分 status）
 * @param schemaVersion 快照协议版本（缺失按旧口径 v2 处理）
 * @returns 行式记录数组
 */
export function columnarToFlat(
    store: Record<string, StatusColumn>,
    schemaVersion = 2
): Array<{
    carNum: string;
    status: string;
    url_path: string;
    score?: number;
}> {
    const records: Array<{ carNum: string; status: string; url_path: string; score?: number }> = [];
    // v3 起 0 是「明确 0 星」；旧口径 0 仍是「未知/无评分」。
    const minKnownScore = schemaVersion >= 3 ? 0 : 1;
    for (const status of Object.keys(store)) {
        const group = store[status];
        if (!group || !group.carNums || !group.urls) continue;
        const { carNums, urls, scores } = group;
        for (let i = 0; i < carNums.length; i++) {
            const record: { carNum: string; status: string; url_path: string; score?: number } = {
                carNum: carNums[i],
                status,
                url_path: urls[i]
            };
            const score = scores?.[i];
            // 仅 hasWatch 桶的有效整数回填评分；未知（-1 或旧口径 0）省略。
            if (
                status === HAS_WATCH_ACTION &&
                typeof score === 'number' &&
                Number.isInteger(score) &&
                score >= minKnownScore &&
                score <= 5
            ) {
                record.score = score;
            }
            records.push(record);
        }
    }
    return records;
}

/**
 * 统计列存数据中的总记录数。
 * @param store 列存数据
 * @returns 总记录数
 */
export function countColumnar(store: Record<string, StatusColumn>): number {
    let n = 0;
    for (const status of Object.keys(store)) {
        const col = store[status];
        if (col && col.carNums) n += col.carNums.length;
    }
    return n;
}

/**
 * 使用 CompressionStream('gzip') 将任意 JSON 可序列化数据压缩为 base64 字符串。
 *
 * 来源：jhsCarListReader.user.js L399-410 gzipToBuffer。
 * 必须在 secure context (https / localhost) 下可用。
 *
 * @param value 待压缩数据
 * @returns base64 编码的 gzip 字符串；失败时返回 null
 */
export async function gzipToBase64(value: unknown): Promise<string | null> {
    try {
        if (typeof CompressionStream === 'undefined') return null;
        const json = JSON.stringify(value);
        const blob = new Blob([json], { type: 'application/json' });
        const cs = new CompressionStream('gzip');
        const stream = blob.stream().pipeThrough(cs);
        const buf = await new Response(stream).arrayBuffer();
        // ArrayBuffer → base64（兼容大数组，避免 String.fromCharCode 栈溢出）
        const bytes = new Uint8Array(buf);
        let binary = '';
        const chunkSize = 0x8000;
        for (let i = 0; i < bytes.length; i += chunkSize) {
            binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
        }
        return btoa(binary);
    } catch {
        return null;
    }
}

/**
 * 将 base64 编码的 gzip 字符串解压为原始 JSON 对象。
 *
 * 来源：missavStatusTag.user.js L353-361 fetchCarsSince 的解压逻辑。
 *
 * @param base64 base64 编码的 gzip 字符串
 * @returns 解压后的对象；失败时返回 null
 */
export async function gunzipFromBase64<T = unknown>(base64: string): Promise<T | null> {
    try {
        if (typeof DecompressionStream === 'undefined') return null;
        // base64 → Uint8Array
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        const ds = new DecompressionStream('gzip');
        const stream = new Blob([bytes]).stream().pipeThrough(ds);
        const text = await new Response(stream).text();
        return JSON.parse(text) as T;
    } catch {
        return null;
    }
}

/**
 * 构造空列存结构（4 个 status 各一个空 StatusColumn）。
 */
export function emptyStore(): ColumnarStore {
    const empty: StatusColumn = { carNums: [], urls: [], update_date: [] };
    return {
        filter: { ...empty },
        favorite: { ...empty },
        hasDown: { ...empty },
        hasWatch: { ...empty }
    } as ColumnarStore;
}

/* ===========================================================================
 * 严格列存校验/导入解析/安全 URL 判定。
 * ========================================================================= */

/** 控制字符判定（由字符码构造，避免正则字面量触发 no-control-regex；协议升级）。 */
const CONTROL_CHAR_REGEX = new RegExp(`[\\u0000-\\u001f\\u007f]`);

/** 已校验的快照行式记录（协议升级）。 */
export interface ValidatedCarStatusRecord {
    carNum: string;
    status: string;
    url_path: string;
    /** 仅 hasWatch 且明确 0..5 时存在（v3 起 0 = 未评分；未知评分省略）。 */
    score?: number;
}

/** 列存校验结果（协议升级）。 */
export type ColumnarValidationResult =
    | { ok: true; records: ValidatedCarStatusRecord[]; count: number }
    | { ok: false; reason: string };

const COLUMNAR_IMPORT_META_KEYS: Record<string, true> = {
    count: true,
    count_total: true,
    high_water_mark: true,
    hwm: true,
    mode: true,
    ready: true,
    revision: true,
    ts: true,
    schemaVersion: true
};

function isPlainRecord(value: unknown): value is Record<string, unknown> {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
}

function isStringArray(value: unknown): value is string[] {
    return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

/** 判定 url_path 是否安全（协议升级）：拒绝控制字符、协议相对链接与外部 scheme。 */
function isSafeUrlPath(value: string): boolean {
    const raw = value.trim();
    if (!raw || CONTROL_CHAR_REGEX.test(raw)) return false;
    if (/^https?:\/\//i.test(raw) || raw.startsWith('/')) {
        return !normalizeUrl(raw).malformed;
    }
    return !raw.startsWith('//') && !/^[a-z][a-z\d+.-]*:/i.test(raw);
}

/**
 * 严格校验来自 GM 的列存快照（协议升级），再允许其进入 replaceLocalCars。
 * 不能只依赖 count：损坏载荷可能让 carNums 数量看似正确但 urls 缺项，
 * 之后会被写入层过滤并触发「空快照删除全部旧数据」。
 *
 * @param store 解压后的列存
 * @param expectedCount 声明的总记录数
 * @param schemaVersion 快照协议版本（缺失按旧口径 v2：0 视为未知评分）
 */
export function validateColumnarSnapshot(
    store: unknown,
    expectedCount: unknown,
    schemaVersion = 2
): ColumnarValidationResult {
    if (!Number.isInteger(expectedCount) || (expectedCount as number) < 0) {
        return { ok: false, reason: '快照 count 必须是非负整数' };
    }
    if (!isPlainRecord(store)) {
        return { ok: false, reason: '快照列存必须是普通对象' };
    }
    const validStatuses = new Set<string>(STATUS_LIST);
    const seenCarNums = new Set<string>();
    const records: ValidatedCarStatusRecord[] = [];
    for (const [status, rawGroup] of Object.entries(store)) {
        if (!validStatuses.has(status)) {
            return { ok: false, reason: `快照包含未知状态：${status}` };
        }
        if (!isPlainRecord(rawGroup)) {
            return { ok: false, reason: `状态 ${status} 的列不是普通对象` };
        }
        const carNums = rawGroup.carNums;
        const urls = rawGroup.urls;
        const updateDates = rawGroup.update_date;
        if (!isStringArray(carNums) || !isStringArray(urls)) {
            return { ok: false, reason: `状态 ${status} 的 carNums/urls 必须是字符串数组` };
        }
        if (carNums.length !== urls.length) {
            return { ok: false, reason: `状态 ${status} 的 carNums/urls 长度不一致` };
        }
        if (
            updateDates !== undefined &&
            (!isStringArray(updateDates) || updateDates.length !== carNums.length)
        ) {
            return { ok: false, reason: `状态 ${status} 的 update_date 长度或类型无效` };
        }
        // 可选评分列：旧快照无 scores 正常通过；存在则严格校验长度与 -1..5 整数取值
        // （-1 = 未知评分哨兵，0..5 = 明确星级）。
        const rawScores = rawGroup.scores;
        if (rawScores !== undefined) {
            if (
                !Array.isArray(rawScores) ||
                rawScores.length !== carNums.length ||
                !rawScores.every(
                    (value) =>
                        typeof value === 'number' &&
                        Number.isInteger(value) &&
                        value >= CAR_STATUS_SCORE_UNKNOWN &&
                        value <= 5
                )
            ) {
                return { ok: false, reason: `状态 ${status} 的 scores 列非法（长度或取值）` };
            }
        }
        const scoreColumn = rawScores as number[] | undefined;
        // v3 起 0 是「明确 0 星」；旧快照 0 仍按未知处理（零破坏兼容）。
        const minKnownScore = schemaVersion >= 3 ? 0 : 1;
        for (let index = 0; index < carNums.length; index++) {
            const carNum = carNums[index].trim();
            const urlPath = urls[index].trim();
            if (!carNum || !urlPath) {
                return { ok: false, reason: `状态 ${status} 包含空番号或空路径` };
            }
            if (!isSafeUrlPath(urlPath)) {
                return { ok: false, reason: `状态 ${status} 包含不安全链接` };
            }
            const normalizedCarNum = normalizeCarNum(carNum, 'upper');
            if (seenCarNums.has(normalizedCarNum)) {
                return { ok: false, reason: `快照包含重复番号：${carNum}` };
            }
            seenCarNums.add(normalizedCarNum);
            const record: ValidatedCarStatusRecord = { carNum, status, url_path: urlPath };
            const score = scoreColumn?.[index];
            if (
                status === HAS_WATCH_ACTION &&
                typeof score === 'number' &&
                score >= minKnownScore &&
                score <= 5
            ) {
                record.score = score;
            }
            records.push(record);
        }
    }
    const count = expectedCount as number;
    if (records.length !== count) {
        return { ok: false, reason: `快照记录数不一致：声明 ${count}，实际 ${records.length}` };
    }
    return { ok: true, records, count };
}

/**
 * 严格解析设置面板选择的历史「后端列存」文件（协议升级）。
 * 兼容状态列位于根对象或 groups 字段两种旧形态；拒绝 {}、主程序备份及带未知业务键的 JSON，
 * 防止它们被误判为空快照而清库。
 */
export function parseColumnarImport(value: unknown): ValidatedCarStatusRecord[] {
    if (!isPlainRecord(value)) throw new Error('列存导入文件必须是普通对象');
    const root = value;
    const hasGroups = Object.prototype.hasOwnProperty.call(root, 'groups');
    if (hasGroups && !isPlainRecord(root.groups)) {
        throw new Error('列存导入文件的 groups 字段格式无效');
    }
    const rawStore = hasGroups ? (root.groups as Record<string, unknown>) : root;
    const statusSet = new Set<string>(STATUS_LIST);
    const statusKeys = Object.keys(rawStore).filter((key) => statusSet.has(key));
    if (statusKeys.length === 0) {
        throw new Error('列存导入文件不包含任何已知状态分组');
    }
    const allowedRootKeys: Record<string, true> = { ...COLUMNAR_IMPORT_META_KEYS };
    if (hasGroups) allowedRootKeys.groups = true;
    for (const key of Object.keys(root)) {
        if (!hasGroups && statusSet.has(key)) continue;
        // 用自有属性判定，避免 constructor/toString/__proto__ 命中原型链被误放行。
        if (!Object.prototype.hasOwnProperty.call(allowedRootKeys, key)) {
            throw new Error(`列存导入文件包含未知字段：${key}`);
        }
    }
    if (hasGroups) {
        for (const key of Object.keys(rawStore)) {
            if (!statusSet.has(key)) {
                throw new Error(`列存导入文件包含未知状态：${key}`);
            }
        }
    }
    const store = Object.fromEntries(statusKeys.map((key) => [key, rawStore[key]]));
    const declaredCount = root.count_total ?? root.count;
    let expectedCount: number;
    if (declaredCount !== undefined) {
        if (!Number.isInteger(declaredCount) || (declaredCount as number) < 0) {
            throw new Error('列存导入文件的记录数必须是非负整数');
        }
        expectedCount = declaredCount as number;
    } else {
        expectedCount = statusKeys.reduce((sum, status) => {
            const group = rawStore[status];
            if (!isPlainRecord(group) || !Array.isArray(group.carNums)) return sum;
            return sum + group.carNums.length;
        }, 0);
    }
    const declaredVersion = root.schemaVersion;
    if (
        declaredVersion !== undefined &&
        (typeof declaredVersion !== 'number' ||
            !Number.isInteger(declaredVersion) ||
            declaredVersion < 0)
    ) {
        throw new Error('列存导入文件的协议版本必须是非负整数');
    }
    // 缺失协议版本的历史文件按 v2 口径解码（0 视为未知评分）。
    const validation = validateColumnarSnapshot(
        store,
        expectedCount,
        typeof declaredVersion === 'number' ? declaredVersion : 2
    );
    if (!validation.ok) throw new Error(validation.reason);
    return validation.records;
}
