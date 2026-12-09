/**
 * 已读星级筛选 + car_list 状态索引 —— 按**本脚本自己的记录**做筛选/补渲染。
 *
 * 背景（需求：doc/24）：
 * - 状态标签筛选原本只能按标签文本筛选，已读无法按星级细分；
 * - 评分来源是 `car_list`（IndexedDB `appData`）里的 `CarRecord.score`，**不是站点评分**；
 *   当 `car_list` 记录**没有 score** 时，回退到 JavDB 个人评分缓存（`RatingCache`，
 *   RatingDisplayPlugin 悬停懒加载 / 菜单全量加载抓取的「你亲自打的分」）—— 由
 *   `setScoreFallbackResolver` 注入，本模块自身不依赖任何插件；
 * - 刻度为整数 0–5，`0` 表示未评分（`dpb-review-sync.tsx`：「已看评分 0-5（0 表示未评分）」）。
 *
 * 数据流：插件在初始化与存储变更时把 `car_list` 灌入 {@link setCarRecords}，
 * 之后的**同步**筛选/计数/补渲染直接读模块级索引（`applyFilter` 是同步函数，不能 await）。
 *
 * **纯读取**：本模块不写 car_list、不触发任何迁移。
 */

import { HAS_WATCH_ACTION } from '@constants/status';

import type { CarRecord } from '@platform/storage/storage-manager';
import { isHiddenByOtherFilters, queryFilterItems } from '@platform/site/filter-scope';
import { siteSelector } from '@platform/site/selectors';

import type { FilterScope } from '@types-app/filter-scope';

import { JHS_HIDE_ATTR } from '@plugins/status-tag-filter/stf-collect';

/** 星级芯片值前缀（与普通标签芯片的 `dataset.value` 区分）。 */
export const SCORE_VALUE_PREFIX = 'score:';

/** 已读未知评分芯片值（归属已观看 7 种子状态之一）。 */
export const SCORE_UNKNOWN_VALUE = 'score:unknown';

/** 已读未知评分芯片文案。 */
export const SCORE_UNKNOWN_LABEL = '未知评分';

/** 可选星级（0–5；0 表示明确 0 星）。 */
export const SCORE_RANGE: readonly number[] = [0, 1, 2, 3, 4, 5];

/** 星级芯片文案（与封面右下角评分徽标一致，如 `★ 4`）。 */
export function formatScoreLabel(score: number): string {
    return `★ ${score}`;
}

/**
 * 计算应展示的星级芯片档位。
 *
 * 与「已观看 / 已收藏 / 无状态标签」芯片一致：**只看当前页实际有什么**，
 * 不再把 0–5 六档全铺开。两条保留规则：
 * - 计数 > 0 的档位展示；
 * - **已激活**的档位即使本轮计数为 0 也保留 —— 否则筛选态会在结果出现前无声消失。
 *
 * @param counts 分数 → 卡片数（来自 {@link countWatchedByScore}）
 * @param activeValues 当前激活的芯片值集合（形如 `score:3`）
 * @returns 应按升序展示的分数列表
 */
export function visibleScoreChips(
    counts: Record<number, number>,
    activeValues: ReadonlySet<string>
): number[] {
    return SCORE_RANGE.filter(
        (score) => (counts[score] ?? 0) > 0 || activeValues.has(`${SCORE_VALUE_PREFIX}${score}`)
    );
}

/** 索引条目：一条 car_list 记录在本页需要用到的最小信息。 */
interface CarIndexEntry {
    /** 记录状态（`FAVORITE_ACTION` / `HAS_WATCH_ACTION` / `FILTER_ACTION` / 其他原值）。 */
    status: string;
    /** 已读评分（0–5；仅已读记录有意义，非已读固定 0）。 */
    score: number;
    /** car_list 记录里是否真的有 score 字段（区分「未评分」与「评分为 0」）。 */
    hasScore: boolean;
}

/** carNum → 索引条目；由 {@link setCarRecords} 重建。 */
let carIndex = new Map<string, CarIndexEntry>();

/**
 * 用当前 `car_list` 重建索引（插件初始化 / 存储变更时调用）。
 *
 * 评分归一化为 0–5 整数（缺失/非法 → 0，越界截断），防历史脏数据；
 * 空番号记录被忽略。
 *
 * @param records car_list 全量记录
 */
export function setCarRecords(records: CarRecord[]): void {
    const next = new Map<string, CarIndexEntry>();
    for (const record of records) {
        if (!record) continue;
        const carNum = typeof record.carNum === 'string' ? record.carNum.trim() : '';
        if (!carNum) continue;
        const status = typeof record.status === 'string' ? record.status : '';
        const hasScore = typeof record.score === 'number' && Number.isFinite(record.score);
        const raw = typeof record.score === 'number' && Number.isFinite(record.score) ? record.score : 0;
        next.set(carNum, {
            status,
            hasScore,
            score: Math.min(5, Math.max(0, Math.round(raw)))
        });
    }
    carIndex = next;
}

/** 索引中是否存在已读记录（无已读时不应生成星级芯片）。 */
export function hasScoreIndex(): boolean {
    for (const entry of carIndex.values()) {
        if (entry.status === HAS_WATCH_ACTION) return true;
    }
    return false;
}

/**
 * 取某条 car_list 记录的状态。
 *
 * @param carNum 番号
 * @returns 状态原值；无记录返回 null
 */
export function getStatus(carNum: string): string | null {
    return carIndex.get(carNum)?.status ?? null;
}

/**
 * 取某番号的**本脚本评分**（仅已读记录）。
 *
 * @param carNum 番号
 * @returns 0–5 评分；非已读或无记录返回 null
 */
/** 外部注入的评分回退源（car_list 缺失 score 时使用）。 */
let scoreFallbackResolver: ((carNum: string) => number | null) | null = null;

/**
 * 设置评分回退源（`car_list` 记录**没有 score** 时使用）。
 *
 * 本脚本的评分有两个独立来源：
 * 1. `car_list.score`（详情页星级评分等入口写入，随清单持久化）；
 * 2. JavDB 个人评分缓存 `RatingCache`（RatingDisplayPlugin 抓取 —— 悬停懒加载 /
 *    菜单「全量加载当前页评分」；移植自 archetype/jhsRatingDisplay.user.js）。
 * 只有一边有值时，筛选/计数应取**有值的那一边**，而不是把缺失当成 0。
 *
 * @param resolver 回退评分（返回 null 表示确实无评分）；传 null 取消回退
 */
export function setScoreFallbackResolver(resolver: ((carNum: string) => number | null) | null): void {
    scoreFallbackResolver = resolver;
}

/**
 * 取某番号的**明确评分**（仅已读记录，0–5）。
 *
 * `car_list` 无 score 时回退到外部评分源（JavDB 个人评分缓存）；两边都没有 → `null`（归入「未知评分」子状态，不再误归 0 星）。
 *
 * @param carNum 番号
 * @returns 0–5 明确评分；非已读、无记录或评分未知返回 null
 */
export function getScore(carNum: string): number | null {
    const entry = carIndex.get(carNum);
    if (!entry || entry.status !== HAS_WATCH_ACTION) return null;
    if (entry.hasScore) return entry.score;
    const fallback = scoreFallbackResolver?.(carNum) ?? null;
    return fallback === null ? null : Math.min(5, Math.max(0, Math.round(fallback)));
}

/**
 * 判断某番号是否属于「已观看 · 未知评分」子状态。
 *
 * @param carNum 番号
 * @returns 是已读记录且 car_list 与回退缓存均无明确分值时返回 true
 */
export function isWatchedUnknownScore(carNum: string): boolean {
    const entry = carIndex.get(carNum);
    if (!entry || entry.status !== HAS_WATCH_ACTION) return false;
    if (entry.hasScore) return false;
    return (scoreFallbackResolver?.(carNum) ?? null) === null;
}

/** 统计当前页「已观看 · 未知评分」卡片数量（交叉排除他栏隐藏卡片）。 */
export function countWatchedUnknownScore(scope?: FilterScope): number {
    let count = 0;
    for (const item of Array.from(queryFilterItems(scope))) {
        if (isHiddenByOtherFilters(item, 'data-status-tag-hidden')) continue;
        if (isWatchedUnknownScore(getItemCarNum(item))) count++;
    }
    return count;
}

/**
 * 解析星级芯片值。
 *
 * @param value 芯片 `dataset.value`
 * @returns 0–5 的分数；非星级芯片返回 null
 */
export function parseScoreChipValue(value: string): number | null {
    if (!value.startsWith(SCORE_VALUE_PREFIX)) return null;
    const raw = Number(value.slice(SCORE_VALUE_PREFIX.length));
    return Number.isInteger(raw) && raw >= 0 && raw <= 5 ? raw : null;
}

/**
 * 取卡片上的番号（站点列表卡片标题 `strong` 的文本）。
 *
 * @param item `.item` 元素
 * @returns 番号文本；取不到返回空串
 */
export function getItemCarNum(item: Element): string {
    return item.querySelector(siteSelector('listTitleStrong'))?.textContent?.trim() ?? '';
}

/** 遍历当前页未被其他脚本隐藏的卡片番号。 */
function eachVisibleItemCarNum(visit: (carNum: string, item: Element) => void, scope?: FilterScope): void {
    for (const item of Array.from(queryFilterItems(scope))) {
        if (item.hasAttribute(JHS_HIDE_ATTR)) continue;
        visit(getItemCarNum(item), item);
    }
}

/**
 * 统计当前页面上「已读」卡片按评分的分布（供星级芯片计数）。
 *
 * **不依赖 DOM 里是否已渲染「已读」标签** —— 判定依据是 car_list 里存在该番号的
 * 已读记录（`getScore` 非 null）。这样「有记录但标签未渲染」的卡片也会被正确计入
 * 与筛选。跳过被其他脚本隐藏（`data-hide`）的卡片，与筛选口径一致。
 *
 * @returns 分数 → 卡片数
 */
export function countWatchedByScore(scope?: FilterScope): Record<number, number> {
    const counts: Record<number, number> = {};
    for (const item of Array.from(queryFilterItems(scope))) {
        if (isHiddenByOtherFilters(item, 'data-status-tag-hidden')) continue;
        const score = getScore(getItemCarNum(item));
        if (score === null) continue;
        counts[score] = (counts[score] ?? 0) + 1;
    }
    return counts;
}

/**
 * 找出当前页「有 car_list 记录、但页面未渲染对应状态标签」的卡片。
 *
 * 用于**从缓存补渲染**（需求 doc/24 Q2a）：这些卡片的记录真实存在，
 * 只是渲染路径（`.tags` 容器缺失、番号解析失败、渲染时序）没落地。
 *
 * @param hasTag 判断该卡片当前是否已有某个状态标签文本
 * @returns 待补渲染的 `{ item, carNum, status }` 列表
 */
export function collectMissingStatusTags(
    hasTag: (item: Element, status: string) => boolean
): Array<{ item: Element; carNum: string; status: string }> {
    const missing: Array<{ item: Element; carNum: string; status: string }> = [];
    eachVisibleItemCarNum((carNum: string, item: Element) => {
        const status = getStatus(carNum);
        if (!status) return;
        if (hasTag(item, status)) return;
        missing.push({ item, carNum, status });
    });
    return missing;
}
