/**
 * IndexedDB 数据层 —— 服务端已确认的清单关联回填本地镜像。
 *
 * 编号清单整理（list-reflow）直接调用 JavDB 接口搬运影片，不经过 VLT 的
 * checkbox 管线；若只改服务器，本地 movieInventory 会保留旧归属，随后
 * 自动对账还会把旧关联「补推」回服务器（doc/234），造成整理结果被反向覆盖。
 * 本模块提供单事务批量回填：关联增删、清单计数、清单修订号、影片记录一次提交。
 */
import {
    associationDesignations,
    bumpListRevision,
    randomBootstrapStyle,
    withState
} from '@plugins/video-lists-tag/db/vlt-db-core';
import type { MovieRecord, VltState } from '@plugins/video-lists-tag/db/vlt-db-core';

/** JavDB 影片地址前缀（与 VLT getMovieInfo 保持一致）。 */
const MOVIE_HREF_PREFIX = 'https://javdb.com/v/';
/** JavDB 清单地址前缀（本地缺清单条目时用于补建）。 */
const LIST_HREF_PREFIX = 'https://javdb.com/lists/';

/** 一条服务端已确认的关联变更。 */
export interface ServerAssociationChange {
    videoId: string;
    designation: string;
    listId: string;
    /** true=已加入；false=已移除。 */
    checked: boolean;
    /** 本地缺清单条目时用于补建的名称；缺省则不新建。 */
    listName?: string;
    listUrl?: string | null;
}

/** 回填结果。 */
export interface ServerAssociationApplyResult {
    /** 实际改变了本地关联的变更（供调用方广播标签刷新）。 */
    applied: ServerAssociationChange[];
    /** 因缺清单名/番号而无法回填的变更数。 */
    skipped: number;
}

/** 确保影片记录存在：本地对账守卫要求关联番号都有 movies 记录。 */
function ensureMovieRecord(state: VltState, change: ServerAssociationChange): boolean {
    if (state.movies[change.designation]) return true;
    if (!change.videoId) return false;
    const movie: MovieRecord = {
        designation: change.designation,
        href: `${MOVIE_HREF_PREFIX}${change.videoId}`,
        title: null,
        coverSrc: null,
        score: null,
        releaseDate: null,
        createdAt: new Date().toISOString(),
        series: null,
        code: null
    };
    state.movies[change.designation] = movie;
    return true;
}

/**
 * 把一批服务端确认的关联变更写入本地状态（纯逻辑，单测入口）。
 *
 * 清单计数按写入后的真实关联数重算（不信任旧 count），并为每个受影响清单
 * 递增 revision，让进行中的全量对账以 conflict 重试而不是覆盖本次回填。
 *
 * @param state 本地状态（原地修改）
 * @param changes 服务端确认的变更
 * @returns 实际生效的变更与跳过数
 */
export function applyServerAssociationsToState(
    state: VltState,
    changes: readonly ServerAssociationChange[]
): ServerAssociationApplyResult {
    const touchedLists = new Set<string>();
    const applied: ServerAssociationChange[] = [];
    let skipped = 0;

    for (const change of changes) {
        if (!change.designation || !change.listId) {
            skipped++;
            continue;
        }
        const key = `${change.designation}::${change.listId}`;

        if (change.checked) {
            if (!ensureMovieRecord(state, change)) {
                skipped++;
                continue;
            }
            if (!state.inventory[change.listId]) {
                // 仅凭清单 ID 无法生成有意义的清单名，宁可不建也不写错名称。
                if (!change.listName || change.listName === change.listId) {
                    skipped++;
                    continue;
                }
                state.inventory[change.listId] = {
                    listId: change.listId,
                    name: change.listName,
                    url: change.listUrl ?? `${LIST_HREF_PREFIX}${change.listId}`,
                    count: 0,
                    style: randomBootstrapStyle()
                };
                touchedLists.add(change.listId);
            }
            if (!state.movieInventory[key]) {
                state.movieInventory[key] = true;
                touchedLists.add(change.listId);
                applied.push(change);
            }
            continue;
        }

        if (state.movieInventory[key]) {
            delete state.movieInventory[key];
            touchedLists.add(change.listId);
            applied.push(change);
        }
    }

    for (const listId of touchedLists) {
        const inventory = state.inventory[listId];
        if (inventory) {
            inventory.count = associationDesignations(state.movieInventory, listId).length;
        }
        bumpListRevision(state.meta, listId);
    }

    return { applied, skipped };
}

/**
 * 在单个 IndexedDB readwrite 事务中回填一批服务端确认的关联变更。
 *
 * @param changes 服务端确认的变更
 * @returns 实际生效的变更与跳过数
 */
export async function applyServerAssociations(
    changes: readonly ServerAssociationChange[]
): Promise<ServerAssociationApplyResult> {
    if (changes.length === 0) return { applied: [], skipped: 0 };
    // 纯移除不需要读取/写回 2.7MB 的 movies；有新增时才加载以补建缺失影片记录。
    const needsMovies = changes.some((change) => change.checked);
    let appliedCount = 0;
    let moviesChanged = false;
    return withState(
        'readwrite',
        (state) => {
            const movieCountBefore = needsMovies ? Object.keys(state.movies).length : 0;
            const result = applyServerAssociationsToState(state, changes);
            appliedCount = result.applied.length;
            moviesChanged =
                needsMovies && Object.keys(state.movies).length !== movieCountBefore;
            return result;
        },
        {
            read: needsMovies
                ? ['movies', 'inventory', 'movieInventory', 'meta']
                : ['inventory', 'movieInventory', 'meta'],
            write: () => {
                if (moviesChanged) {
                    return appliedCount > 0
                        ? ['movies', 'inventory', 'movieInventory', 'meta']
                        : ['movies'];
                }
                if (appliedCount === 0) return [];
                return ['inventory', 'movieInventory', 'meta'];
            }
        }
    );
}
