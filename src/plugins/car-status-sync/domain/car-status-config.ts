import {
    FAVORITE_ACTION,
    FILTER_ACTION,
    HAS_DOWN_ACTION,
    HAS_WATCH_ACTION
} from '@constants/status';

/** 车辆状态同步配置模块 —— javdb 与 missav 跨域数据传递的共享常量。
 *
 * 来源：archetype/jhsCarListReader.user.js + archetype/missavStatusTag.user.js。
 * 原架构通过后端服务器（Cloudflare Workers + D1）中转，现改为油猴原生
 * GM_setValue/GM_getValue/GM_addValueChangeListener 跨域传递。
 *
 * 核心原理：集成后 javdb 和 missav 运行的是同一个 userscript（同一打包产物），
 * GM 存储在同一脚本的所有实例间共享，GM_addValueChangeListener 的 remote=true
 * 表示变更来自其他标签页/域名实例，因此可实现零网络请求的实时跨域同步。
 *
 * WebDav 仅用于 missav 端本地 IndexedDB 的备份/恢复（随 jhs 主数据库一起备份）。
 */

/**
 * 影片状态枚举（与 jhs.user.js / 后端 cars 表 status 一致）。
 *
 * doc/47：值**取自** `constants/status.ts` 的动作常量（同一事实的单源），
 * 顺序是列存/快照的协议顺序（filter → favorite → hasDown → hasWatch），不可改。
 */
export const STATUS_LIST = [FILTER_ACTION, FAVORITE_ACTION, HAS_DOWN_ACTION, HAS_WATCH_ACTION] as const;
export type CarStatus = (typeof STATUS_LIST)[number];
/** 状态键（列存/增量载荷使用的状态字符串）。 */
export type CarStatusKey = CarStatus;

/**
 * 跨站快照协议版本。
 * - v2 起列存 `hasWatch` 桶可携带 `scores`（已读评分），0 表示未知评分；
 * - v3 起精确区分「明确 0 星」（scores 记 0）与「未知评分」（scores 记
 *   `CAR_STATUS_SCORE_UNKNOWN` = -1）；旧快照缺失该字段仍兼容。
 */
export const CAR_STATUS_SCHEMA_VERSION = 3;

/** 全量快照写入的协议版本（与 CAR_STATUS_SCHEMA_VERSION 同源，避免两套版本号漂移）。 */
export const CAR_STATUS_SNAPSHOT_VERSION = CAR_STATUS_SCHEMA_VERSION;

/**
 * 协议中「未知评分」哨兵值（列存 scores 列 / 增量 score 字段）。
 * 与「明确 0 星」区分：0 是网站确认未评分，-1 表示本地没有具体分值。
 */
export const CAR_STATUS_SCORE_UNKNOWN = -1;

/**
 * 归一化评分分值（对齐 `status-tag-filter/stf-score.ts` 口径）。
 * - 有限数值四舍五入后落在 0..5 → 返回该整数（0 = 明确未评分，1..5 = 星级）
 * - 四舍五入为 -1 → 返回 -1（协议内「未知评分」哨兵，供解码识别）
 * - 其余（非数值、非有限、越界）→ undefined（无评分语义）
 */
export function normalizeCarStatusScore(score: unknown): number | undefined {
    if (typeof score !== 'number' || !Number.isFinite(score)) return undefined;
    const rounded = Math.round(score);
    if (rounded === CAR_STATUS_SCORE_UNKNOWN) return CAR_STATUS_SCORE_UNKNOWN;
    if (rounded >= 0 && rounded <= 5) return rounded;
    return undefined;
}

/**
 * 提取「已读评分」：仅 `hasWatch` 且归一化结果为 0..5（含明确 0 星）时返回分值。
 * 未知评分（-1）与其他状态一律返回 undefined（存储/展示层据此省略 score）。
 */
export function extractWatchedScore(status: CarStatusKey, score: unknown): number | undefined {
    if (status !== HAS_WATCH_ACTION) return undefined;
    const normalized = normalizeCarStatusScore(score);
    return normalized !== undefined && normalized >= 0 ? normalized : undefined;
}

/**
 * 状态 → 标签映射（missav 端渲染用）。
 * 值与 jhs.user.js / cars 表的 status 枚举一致。
 * 来源：missavStatusTag.user.js L53-58。
 */
export const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
    favorite: { label: '⭐ 已收藏', color: '#25b1dc' },
    hasWatch: { label: '🔍 已观看', color: '#d7a80c' },
    filter: { label: '🚫 已屏蔽', color: '#de3333' },
    hasDown: { label: '💾 已下载', color: '#1f7a3d' }
};

/** GM 存储键：跨域传递的车辆状态数据（全量，列存 + gzip + base64）。 */
export const GM_KEY_CAR_STATUS_DATA = 'jhs_car_status_data';

/** GM 存储键：跨域传递的车辆状态增量变更（单条/批量，不压缩）。 */
export const GM_KEY_CAR_STATUS_DELTA = 'jhs_car_status_delta';

/** GM 存储键：JavDB 端跨标签页共享的修订号分配器。 */
export const GM_KEY_CAR_STATUS_REVISION = 'jhs_car_status_revision';

/** GM 存储键：已发布全量快照的协议版本（小键，避免每页读取整包快照检查 schema）。 */
export const GM_KEY_CAR_STATUS_SCHEMA = 'jhs_car_status_schema';

/** GM 存储键：已发布全量快照的修订号（小键，避免发布前回读整包快照）。 */
export const GM_KEY_CAR_STATUS_SNAPSHOT_REV = 'jhs_car_status_snapshot_rev';

/** 增量日志记录项超过此数量时按番号压缩。 */
export const CAR_STATUS_DELTA_COMPACT_THRESHOLD = 256;

/** 单次增量超过此数量时改发 gzip 全量快照。 */
export const CAR_STATUS_DELTA_MAX_ITEMS = 500;



/**
 * 全量载荷结构。
 * javdb 端写入 GM 存储，missav 端读取。
 */
export interface CarStatusPayload {
    /** 列存数据经 gzip 压缩后的 base64 字符串（解压后为 CarStatusColumnar JSON）。 */
    data: string;
    /** 水位线：本次数据生成时刻的 ISO8601 字符串。 */
    hwm: string;
    /** 总记录数（所有 status 分组的 carNums 长度之和）。 */
    count: number;
    /** 数据生成时间戳（毫秒）。 */
    ts: number;
    /** 单调修订号；旧载荷缺失时消费端回退到 ts。 */
    revision?: number;
    /** 全量包语义；缺失时按旧协议兼容为 snapshot。 */
    mode?: 'snapshot';
    /** 来源清单已完成初始化标记；旧载荷缺失时仍兼容。 */
    ready?: boolean;
    /** 快照协议版本；缺失按 v1（无评分列）兼容。 */
    schemaVersion?: number;
}

/** 增量变更项。 */
export interface CarStatusDeltaItem {
    carNum: string;
    status?: string;
    url_path?: string;
    /**
     * 仅 `hasWatch` upsert 可携带：0 表示明确 0 星（网站确认未评分），
     * 1..5 表示星级，-1 表示本地无具体分值（清除旧评分）。
     */
    score?: number;
}

/**
 * 增量变更载荷结构（不压缩，几条记录几十字节）。
 * javdb 端每次 saveCar/removeCar 时写入，missav 端实时消费。
 */
export interface CarStatusDeltaPayload {
    /** 变更类型：upsert（新增/更新）或 delete（删除） */
    action: 'upsert' | 'delete';
    /** 变更项列表 */
    items: CarStatusDeltaItem[];
    /** 变更时间戳（毫秒） */
    ts: number;
    /** 单调修订号；旧载荷缺失时消费端回退到 ts。 */
    revision?: number;
}

/** GM 存储中的增量日志形态。 */
export type CarStatusDeltaJournal = CarStatusDeltaPayload[];

/**
 * 单个 status 下的列存数据（三个并列数组，下标一一对应）。
 * 与后端 ColumnarStore 结构一致（来源：后端 types.ts StatusColumn）。
 */
export interface StatusColumn {
    carNums: string[];
    urls: string[];
    update_date: string[];
    /**
     * 已读评分列（仅 `hasWatch` 桶使用，长度与 carNums 对齐）。
     * v3 口径：0..5 表示明确星级（0 = 未评分），-1（`CAR_STATUS_SCORE_UNKNOWN`）
     * 表示未知评分；缺失即整列无评分（旧快照兼容）。
     */
    scores?: number[];
}

/**
 * 全量列存结构：4 个 status 各一个 StatusColumn。
 * 存储在 GM 存储中（gzip + base64 压缩后）。
 */
export type ColumnarStore = Record<CarStatus, StatusColumn>;

/** javdb 视频详情页路由前缀（剥离后节省传输体积）。 */
export const VIDEO_ROUTE_PREFIX = '/v/';

/** missav 端本地 IndexedDB 配置（来源：missavStatusTag.user.js L38-40）。 */
export const MISSAV_DB_NAME = 'MissAV-CarStatus';
export const MISSAV_DB_STORE = 'cars';
/** 同步元数据仓库：跨标签页防止旧全量覆盖新增量，兼存清单字典与收藏同步元数据。 */
export const MISSAV_DB_META_STORE = 'sync_meta';
/** JavDB 归属清单本地索引仓库（主键 carNum → { carNum, listIds }）。 */
export const MISSAV_DB_VLT_CARS_STORE = 'vlt_cars';
/** MissAV 原生收藏本地索引仓库（主键 slug → { slug, carNum, savedAt }）。 */
export const MISSAV_DB_SAVED_STORE = 'missav_saved';
/** MissAV 端 IndexedDB 版本（v2 含 sync_meta，v3 新增 vlt_cars 与 missav_saved）。 */
export const MISSAV_DB_VERSION = 3;
/** sync_meta 中记录已应用车辆状态修订号的键。 */
export const MISSAV_SYNC_META_KEY = 'car_status_revision';
/** sync_meta 中记录 JavDB 清单元数据列表的键。 */
export const MISSAV_VLT_INVENTORY_META_KEY = 'vlt_inventory';
/** sync_meta 中记录 JavDB 清单已应用修订号的键。 */
export const MISSAV_VLT_REV_META_KEY = 'vlt_lists_revision';
/** sync_meta 中记录 MissAV 原生收藏同步元数据的键。 */
export const MISSAV_SAVED_META_KEY = 'missav_saved_meta';
/** MissAV 端跨标签页写入互斥的 Web Lock 名称。 */
export const MISSAV_SYNC_LOCK_NAME = 'jhs-missav-car-status-sync';
/** MissAV 端 JavDB 清单消费互斥的 Web Lock 名称。 */
export const MISSAV_VLT_SYNC_LOCK_NAME = 'jhs-missav-vlt-lists-sync';
/** MissAV 端原生收藏写入互斥的 Web Lock 名称。 */
export const MISSAV_SAVED_LOCK_NAME = 'jhs-missav-saved-sync';

/** 同步类型。 */
export type CarStatusSyncKind = 'full' | 'delta';

/** 已应用的同步修订号元数据。 */
export interface CarStatusSyncMeta {
    key: string;
    revision: number;
    kind: CarStatusSyncKind;
}

/** 日志前缀。 */
export const LOG_PREFIX_JHS = '[JHS CarSync]';
export const LOG_PREFIX_MISSAV = '[MissAV]';
