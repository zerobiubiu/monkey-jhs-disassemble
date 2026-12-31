/**
 * 通用排序工具（提取自 CommonUtil）。
 * 纯函数，无外部依赖。
 */

/** 列表页通用排序方式键（`PageSortPlugin` 与本地「MissAV 收藏清单」共享）。 */
export type PageSortKey =
    | 'name-asc'
    | 'name-desc'
    | 'score-asc'
    | 'score-desc'
    | 'time-asc'
    | 'time-desc';

/** 排序比较所需的标准化文本字段。 */
export interface PageSortComparable {
    name: string;
    scoreText: string;
    dateText: string;
}

/** 列表页 6 项排序按钮唯一权威定义（文案与顺序与 `PageSortPlugin` 保持一致）。 */
export const PAGE_SORT_OPTIONS: readonly { key: PageSortKey; label: string }[] = [
    { key: 'name-asc', label: '按照名称升序' },
    { key: 'name-desc', label: '按照名称降序' },
    { key: 'score-asc', label: '按照评分升序' },
    { key: 'score-desc', label: '按照评分降序' },
    { key: 'time-asc', label: '按照时间升序' },
    { key: 'time-desc', label: '按照时间降序' }
];

const PAGE_SORT_KEYS = new Set<string>(PAGE_SORT_OPTIONS.map((opt) => opt.key));

/** 判断字符串是否为合法 `PageSortKey`。 */
export function isPageSortKey(value: string): value is PageSortKey {
    return PAGE_SORT_KEYS.has(value);
}

/** 从评分文本中提取浮点数；无评分返回 0。 */
export function parseSortScore(text: string): number {
    const match = text.trim().match(/(\d+\.\d+)/);
    return match ? parseFloat(match[1]) || 0 : 0;
}

/** 从日期文本提取 UTC 毫秒时间戳（支持 `YYYY-MM-DD` 与可选 `HH:mm[:ss]`）；无效返回 null。 */
export function parseSortTimestamp(text: string): number | null {
    const match = text
        .trim()
        .match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (!match) return null;
    const timestamp = Date.UTC(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3]),
        Number(match[4] || 0),
        Number(match[5] || 0),
        Number(match[6] || 0)
    );
    return Number.isNaN(timestamp) ? null : timestamp;
}

/** 按指定 `PageSortKey` 比较两条记录；按时间排序时无日期项无论升降序均置末尾。 */
export function compareByPageSort(
    a: PageSortComparable,
    b: PageSortComparable,
    key: PageSortKey
): number {
    switch (key) {
        case 'name-asc':
            return a.name.localeCompare(b.name);
        case 'name-desc':
            return b.name.localeCompare(a.name);
        case 'score-asc':
            return parseSortScore(a.scoreText) - parseSortScore(b.scoreText);
        case 'score-desc':
            return parseSortScore(b.scoreText) - parseSortScore(a.scoreText);
        case 'time-asc':
        case 'time-desc': {
            const timeA = parseSortTimestamp(a.dateText);
            const timeB = parseSortTimestamp(b.dateText);
            if (timeA === null && timeB === null) return 0;
            if (timeA === null) return 1;
            if (timeB === null) return -1;
            return key === 'time-asc' ? timeA - timeB : timeB - timeA;
        }
    }
}

/** 按 `PageSortKey` 对数组返回排序后的新数组（保留原始稳定顺序，不修改入参）。 */
export function sortWithPageSort<T>(
    items: readonly T[],
    key: PageSortKey,
    toComparable: (item: T) => PageSortComparable
): T[] {
    return [...items].sort((a, b) => compareByPageSort(toComparable(a), toComparable(b), key));
}

/** genericSort 单条排序配置（原 genericSort 内 config s） */
export interface SortConfig<T = unknown> {
    key: string | ((item: T) => unknown) | null;
    order?: string;
}

/**
 * 通用多键排序（原 genericSort）：支持函数/字符串 key、升降序、日期识别。
 * @param data        待排序数组
 * @param sortConfigs 排序配置数组（key + order）
 * @param nullsFirst  空值处理开关，默认 true（保留原控制流）
 * @returns 排序后的新数组（不修改原数组）
 */
export function genericSort<T>(data: T[], sortConfigs: SortConfig<T>[], nullsFirst: boolean = true): T[] {
    if (!Array.isArray(data) || data.length === 0) {
        return [];
    }
    if (!Array.isArray(sortConfigs) || sortConfigs.length === 0) {
        return [...data];
    }
    const items = [...data];
    const coerceDate = (value: unknown): unknown => {
        if (value instanceof Date) {
            return value;
        }
        if (typeof value === 'string') {
            const parsed = new Date(value);
            if (!isNaN(parsed.getTime())) {
                return parsed;
            }
        }
        return value;
    };
    return items.sort((itemA: unknown, itemB: unknown) => {
        for (const config of sortConfigs) {
            const { key, order = 'asc' } = config;
            let valA: unknown = itemA;
            let valB: unknown = itemB;
            if (key != null) {
                if (typeof key === 'function') {
                    valA = key(itemA as T);
                    valB = key(itemB as T);
                } else {
                    valA = itemA && typeof itemA === 'object' ? (itemA as Record<string, unknown>)[key] : undefined;
                    valB = itemB && typeof itemB === 'object' ? (itemB as Record<string, unknown>)[key] : undefined;
                }
            }
            const coercedA = coerceDate(valA);
            const coercedB = coerceDate(valB);
            let cmp: number;
            const aIsNull = valA == null;
            const bIsNull = valB == null;
            if (aIsNull && bIsNull) {
                // 两个键都为空时交给下一个排序键，不能直接 return 0 中断整个比较（doc/81 P2-5）
                continue;
            }
            // nullsFirst=true 时空值排前（a 空 → a 在前 = -1）
            if (aIsNull) {
                return nullsFirst ? -1 : 1;
            }
            if (bIsNull) {
                return nullsFirst ? 1 : -1;
            }
            cmp =
                coercedA instanceof Date && coercedB instanceof Date
                    ? coercedA.getTime() - coercedB.getTime()
                    : typeof valA === 'number' && typeof valB === 'number'
                      ? valA - valB
                      : typeof valA === 'string' && typeof valB === 'string'
                        ? valA.localeCompare(valB)
                        : String(valA).localeCompare(String(valB));
            if (order === 'desc') {
                cmp *= -1;
            }
            if (cmp !== 0) {
                return cmp;
            }
        }
        return 0;
    });
}
