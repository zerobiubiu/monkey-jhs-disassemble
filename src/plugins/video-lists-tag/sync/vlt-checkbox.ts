/**
 * Checkbox 同步逻辑 —— handleCheckboxChange + 自动收藏 + 等待更新清单移出。
 *
 * 提取自 vlt-sync.tsx：
 * - handleCheckboxChange：checkbox 勾选/取消 → IDB 同步 + 三重广播
 * - autoRemoveFromPendingUpdateOnWatch：评分/已读后自动移出「等待更新」清单
 * - syncMoviesLists：聚合同步（影片 upsert + 清单 upsert + 关联 add/remove）
 * - autoFavoriteIfPendingUpdate：添加至「等待更新」清单时自动收藏
 */

import { DETAIL_CONVERT_TO_FAV_EVENT, FAVORITE_ACTION } from '@constants/status';

import { VltDb } from '@plugins/video-lists-tag/vlt-db';
import type { SyncResult } from '@plugins/video-lists-tag/vlt-db';
import { showToast } from '@plugins/video-lists-tag/ui/vlt-toast';
import { broadcastSyncComplete } from '@plugins/video-lists-tag/sync/vlt-broadcast';
import { AUTO_FAVORITE_KEYWORD, getListName, getMovieInfo, LOG_PREFIX } from '@plugins/video-lists-tag/vlt-helpers';
import type { ListInfo, MovieInfo } from '@plugins/video-lists-tag/vlt-helpers';
// 端口反转（规范 4.3 第 4 步）：依赖本域端口而非 vlt-server，破解运行时环。
import { enqueueServerCheckboxMutation } from '@plugins/video-lists-tag/server/vlt-server-port';

// ── doc/205 自动化配置（由 VLT 插件 handle 从设置注入） ──
/** 自动收藏/移除总开关（doc/205 D5，默认开）。 */
let autoFavCleanupEnabled = true;
/** 受保护清单关键词（doc/205 D4，包含匹配，默认「值得复盘」）。 */
let protectedKeywords: string[] = ['值得复盘'];

/** 设置自动收藏/移除总开关。 */
export function setAutoFavCleanupEnabled(enabled: boolean): void {
    autoFavCleanupEnabled = enabled;
}

/** 设置受保护清单关键词（空数组不覆盖默认）。 */
export function setProtectedKeywords(keywords: string[]): void {
    if (keywords.length > 0) protectedKeywords = keywords;
}

/** 清单名是否受保护（含任一受保护关键词则不自动收藏/不移出，doc/205）。 */
export function isProtectedList(name: string): boolean {
    return protectedKeywords.some((kw) => kw !== '' && name.includes(kw));
}

/** association → toast 映射。 */
const ASSOC_TOAST: Record<
    string,
    (des: string, lname: string, created: string[]) => { msg: string; type: 'success' | 'error' }
> = {
    created: (des: string, lname: string, created: string[]) => {
        const extra = created.length > 0 ? `（已登记${created.join('和')}）` : '';
        return { msg: `✓ [${des}] 已添加至「${lname}」${extra}`, type: 'success' };
    },
    existed: (des: string, lname: string) => ({
        msg: `✓ [${des}] 已在「${lname}」中，数据一致`,
        type: 'success'
    }),
    limit_exceeded: (des: string, lname: string) => ({
        msg: `✗ [${des}]「${lname}」已达收藏上限（501 条）`,
        type: 'error'
    }),
    deleted: (des: string, lname: string) => ({
        msg: `✓ [${des}] 已从「${lname}」移除`,
        type: 'success'
    }),
    unchanged: (des: string, lname: string) => ({
        msg: `✓ [${des}] 未关联「${lname}」，数据一致`,
        type: 'success'
    })
};

/**
 * 聚合同步：影片 upsert + 清单 upsert + 关联 add/remove。
 * 对应原 L438-481 的 syncMoviesLists，但调用 VltDb.sync() 替代 GM_xmlhttpRequest。
 */
async function syncMoviesLists(
    movieInfo: MovieInfo,
    listInfo: ListInfo,
    action: 'add' | 'remove',
    serverConfirmed = false
): Promise<SyncResult> {
    console.log(
        `${LOG_PREFIX} 同步(IDB): ${movieInfo.designation} → ${listInfo.info.name} (${action})`
    );

    const result = await VltDb.sync(
        movieInfo.designation,
        listInfo.list_id,
        {
            href: movieInfo.info.href,
            title: movieInfo.info.title,
            cover_src: movieInfo.info.cover_src,
            score: movieInfo.info.score,
            release_date: movieInfo.info.release_date,
            series: movieInfo.info.series,
            code: movieInfo.info.code
        },
        {
            url: listInfo.info.url,
            name: listInfo.info.name
        },
        action,
        { serverConfirmed }
    );

    console.log(
        `${LOG_PREFIX} 同步结果: movie=${result.movie} list=${result.list} association=${result.association}`
    );
    return result;
}

/**
 * 当向名称包含「等待更新」的清单添加视频时，自动将未收藏视频收藏。
 */
async function autoFavoriteIfPendingUpdate(movieInfo: MovieInfo, lname: string): Promise<void> {
    // doc/205 Feature A：除受保护清单外的任意清单均自动收藏（泛化自 doc/53 的等待更新专属）
    if (!autoFavCleanupEnabled) return;
    if (isProtectedList(lname)) return;

    const des = movieInfo.designation;
    try {
        const carRecord = await storageManager.getCar(des);
        if (carRecord && carRecord.status === FAVORITE_ACTION) {
            return;
        }
        if (carRecord && carRecord.status) {
            showToast(`ℹ️ [${des}] 已标记为「${carRecord.status}」，跳过自动收藏`, 'info');
            return;
        }
    } catch (err: unknown) {
        clog.error(`${LOG_PREFIX} 自动收藏前读取状态失败: ${des}`, err);
        return;
    }

    // doc/209：复用脚本「收藏」按钮（.jhs-fav-btn → quickConvertToFav，含 JHS 收藏 + JavDB 端想看 +
    // 评分条同步）。直接点击等价手动操作，规避 pluginManager 模块作用域不可达——doc/55 的
    // triggerJavdbWantAndSyncRatingBar 因 pluginManager 非运行时全局而失效（doc/208 暴露）。
    // 须先确认无状态再点击，避免 quickConvertToFav 误判「已是已收藏」而跳过 JavDB 端。
    const favBtn = document.querySelector<HTMLButtonElement>('.jhs-fav-btn');
    if (favBtn) {
        favBtn.click();
    } else {
        // 评分条可能尚未注入（Rails 替换 innerHTML / 慢加载）——派发详情页事件兜底，
        // 避免「加入清单 → 自动收藏」这条联动静默丢失。
        document.dispatchEvent(
            new CustomEvent(DETAIL_CONVERT_TO_FAV_EVENT, { detail: { carNum: des } })
        );
    }
    console.log(`${LOG_PREFIX} 自动收藏: ${des}（触发清单：${lname}）`);
}

/**
 * 处理 checkbox 勾选/取消。
 * 对应原 L515-571 的 handleCheckboxChange。
 */
export async function handleCheckboxChange(
    movieInfo: MovieInfo,
    listInfo: ListInfo,
    checked: boolean,
    options: {
        serverConfirmed?: boolean;
        silent?: boolean;
        skipAutomation?: boolean;
    } = {}
): Promise<SyncResult | null> {
    const des = movieInfo.designation;
    const lname = listInfo.info.name;
    const action = checked ? 'add' : 'remove';

    console.log(`${LOG_PREFIX} ═══ ${checked ? '勾选' : '取消'} [${des}] → ${lname} ═══`);

    let result: SyncResult;
    try {
        result = await syncMoviesLists(
            movieInfo,
            listInfo,
            action,
            options.serverConfirmed === true
        );
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : '请检查 IndexedDB';
        clog.error(`${LOG_PREFIX} 同步失败`, err);
        if (!options.silent) {
            showToast(`✗ [${des}] 同步失败：${message}`, 'error');
        }
        return null;
    }

    const created: string[] = [];
    if (result.movie === 'created') created.push('影片');
    if (result.list === 'created') created.push('清单');

    if (!options.silent) {
        const entry = ASSOC_TOAST[result.association];
        if (entry) {
            const { msg, type } = entry(des, lname, created);
            showToast(msg, type);
        } else {
            showToast(`✗ [${des}] 未知响应：${result.association}`, 'error');
        }
    }

    if (
        checked &&
        !options.skipAutomation &&
        result.association !== 'limit_exceeded' &&
        autoFavCleanupEnabled
    ) {
        autoFavoriteIfPendingUpdate(movieInfo, lname).then();
        // doc/125 保留：加入非等待更新清单时移出等待更新（等待更新专属逻辑）
        if (!lname.includes(AUTO_FAVORITE_KEYWORD)) {
            uncheckPendingUpdateListCheckboxes();
        }
    }

    console.log(`${LOG_PREFIX} ═══ 完成 ═══`);

    broadcastSyncComplete(des, action, result.association);
    return result;
}

/**
 * doc/205 Feature B：收藏→已读星级后，移出所有非受保护清单（泛化自 doc/124 的等待更新专属）。
 * DOM 优先（取消勾选派发 change），DOM 不可用时退而查 VltDb 直接服务端移除。
 */
export async function removeFromNonProtectedListsOnWatch(): Promise<void> {
    if (!autoFavCleanupEnabled) return;
    try {
        if (uncheckNonProtectedListCheckboxes() > 0) return;

        const pending = await findCurrentMovieListsMatching((name) => !isProtectedList(name));
        if (pending.length === 0) return;

        // 上面的 IDB 查询已给清单面板留出渲染时间，再试一次 DOM 勾选；
        // 仍不可用就直接用本地关联记录走服务端移除（清单名/URL 来自 VltDb，
        // 无需等待 DOM 渲染），并立即把已渲染的勾选框置为未勾选。
        if (uncheckNonProtectedListCheckboxes() > 0) return;

        for (const item of pending) {
            const movieInfo = getMovieInfo(item.videoId);
            if (!movieInfo) continue;
            enqueueServerCheckboxMutation(
                movieInfo,
                { list_id: item.listId, info: { url: item.url, name: item.name } },
                false,
                null,
                true
            ).catch((err: unknown) => {
                clog.error(`${LOG_PREFIX} 移出清单失败「${item.name}」`, err);
            });
        }
    } catch (err: unknown) {
        clog.error(`${LOG_PREFIX} 评分后移出非保护清单失败`, err);
    }
}

/**
 * 取消勾选符合谓词的已勾选清单 checkbox（doc/125 等待更新 / doc/205 非保护 共用核心）。
 * @param predicate 清单名判定（true 则取消勾选）
 * @returns 成功触发取消的清单数量（按 listId 去重）
 */
function uncheckListsMatching(predicate: (name: string) => boolean): number {
    const inputs = document.querySelectorAll(
        '#modal-save-list input[type="checkbox"][data-action="change->list#listCheckboxChanged"]'
    ) as NodeListOf<HTMLInputElement>;

    const seen = new Set<string>();
    let count = 0;

    for (const input of inputs) {
        if (!input.checked) continue;
        const listId = input.dataset.listId || '';
        if (!listId || seen.has(listId)) continue;
        const name = getListName(listId);
        if (!predicate(name)) continue;

        seen.add(listId);
        count++;
        input.checked = false;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        // 中间态保持「操作前」勾选态：派发后立即恢复，最终态由服务端管线落地。
        // 否则派发到 perform 置回之间会闪现一帧「已取消」。
        input.checked = true;
        const panelCb = document.querySelector(
            `.jhs-list-panel input[data-list-id="${listId}"]`
        ) as HTMLInputElement | null;
        if (panelCb) panelCb.checked = true;

        console.log(`${LOG_PREFIX} 取消勾选「${name}」(listId=${listId})`);
    }

    return count;
}

/** doc/125：取消勾选名称含「等待更新」的已勾选清单。 */
function uncheckPendingUpdateListCheckboxes(): number {
    return uncheckListsMatching((name) => name.includes(AUTO_FAVORITE_KEYWORD));
}

/** doc/205 Feature B：取消勾选所有非受保护清单的已勾选清单。 */
function uncheckNonProtectedListCheckboxes(): number {
    return uncheckListsMatching((name) => !isProtectedList(name));
}

/**
 * 从 VltDb 查询当前详情页影片关联的符合谓词的清单（doc/125/doc/205 共用核心）。
 * @param predicate 清单名判定（true 则纳入）
 */
async function findCurrentMovieListsMatching(
    predicate: (name: string) => boolean
): Promise<{ videoId: string; listId: string; name: string; url: string }[]> {
    const m = window.location.pathname.match(/\/v\/([^/?#]+)/);
    const videoId = m?.[1];
    if (!videoId) return [];

    const movieInfo = getMovieInfo(videoId);
    if (!movieInfo) return [];

    const map = await VltDb.queryMoviesLists([movieInfo.designation]);
    const lists = map[movieInfo.designation] || [];
    const result: { videoId: string; listId: string; name: string; url: string }[] = [];

    for (const item of lists) {
        if (!predicate(item.name)) continue;
        const listId = item.url?.match(/\/lists\/([^/?#]+)/)?.[1];
        if (!listId) continue;
        result.push({
            videoId,
            listId,
            name: item.name,
            url: item.url || `https://javdb.com/lists/${listId}?locale=zh`
        });
    }

    return result;
}
