/**
 * 本地「MissAV 收藏清单」页面组件（React 函数组件，经 `jsxToString` 输出 HTML）。
 *
 * 视觉方案 A（原版同构）：
 * - 去除多余白底控制大框，标题与影片数量直接透贴宿主画布；
 * - 单行工具栏：左侧放基础顺序（如有 `order`）、补查/重试按钮与行内状态胶囊（点击展开详情气泡，零遮挡零抖动），
 *   右侧放 6 项排序按钮组（名称/评分/时间升降序）；
 * - `视口渲染 X/Y`、随机间隔与配额等调试参数收进标题副行 `ⓘ` 气泡；
 * - 占位卡保持独立 `.jhs-msl-placeholder` 类（不含 `.item`、`.cover`、`.video-title strong` 或 `a.box`），
 *   同时对齐封面比例（67%）、状态图标、标题/说明/底栏操作及左上角 `.jhs-lp-batch-item` 批量勾选框。
 */

import { PAGE_SORT_OPTIONS, type PageSortKey } from '@kernel/util-sort';

import { siteSelector } from '@platform/site/selectors';
import { jsxToString } from '@platform/ui/jsx-to-string';
import type { JavdbListMovie } from '@plugins/car-status-sync/javdb-saved/missav-saved-list-search';

const CLS_VIDEO_TITLE = siteSelector('listTitle').replace(/^\./, '');
const CLS_SCORE_STARS = siteSelector('listScoreStars').replace(/^\./, '');

/** 虚拟清单页路由常量（与 `page-context.ts` 的 `MISSAV_SAVED_LIST_PATH` 同源，免登录 HTTP 200）。 */
export const MISSAV_SAVED_LIST_HREF = '/about?handleMissavSaved=1';

/** 占位卡状态。 */
export type PlaceholderState = 'pending' | 'loading' | 'miss' | 'blocked' | 'error';

/** 排序模式。 */
export type MissavSavedListSort = 'order' | 'code';

/** 顶部工具栏统计与状态。 */
export interface MissavSavedListHeaderProps {
    totalCars: number;
    renderedCount: number;
    hitCount: number;
    missCount: number;
    pendingCount: number;
    errorCount: number;
    running: boolean;
    /** 是否因正在执行批量操作而暂缓后台补查。 */
    batchPaused?: boolean;
    blockedReason: string;
    cooldownMessage?: string;
    paceLabel?: string;
    /** 调试参数气泡（`ⓘ`）展开态。 */
    infoPopoverOpen?: boolean;
    /** 异常/限流状态气泡展开态。 */
    statusPopoverOpen?: boolean;
    sort: MissavSavedListSort;
    /** 当前激活的内容排序（名称/评分/时间升降序），null 表示恢复基础顺序。 */
    pageSort?: PageSortKey | null;
    hasOrderMetadata: boolean;
    hasSnapshot: boolean;
}

/** 导航栏入口链接。 */
export function MissavSavedNavLink() {
    return (
        <a
            className="navbar-item jhs-msl-nav-link"
            href={MISSAV_SAVED_LIST_HREF}
            title="浏览由 MissAV 收藏番号本地反查 JavDB 组成的虚拟清单（不写入 JavDB 服务端）"
        >
            MissAV 收藏
        </a>
    );
}

/** 渲染方案 A 原版同构头部：轻标题 + 细分割线 + 单行左右工具栏。 */
export function MissavSavedListHeader({
    totalCars,
    renderedCount,
    hitCount,
    missCount,
    pendingCount,
    errorCount,
    running,
    batchPaused = false,
    blockedReason,
    cooldownMessage,
    paceLabel,
    infoPopoverOpen = false,
    statusPopoverOpen = false,
    sort,
    pageSort = null,
    hasOrderMetadata,
    hasSnapshot
}: MissavSavedListHeaderProps) {
    const sortOrderHref = buildListPageHref('order');
    const sortCodeHref = buildListPageHref('code');
    const hitPct = totalCars > 0 ? Math.min(100, (hitCount / totalCars) * 100) : 0;
    const missPct = totalCars > 0 ? Math.min(100 - hitPct, (missCount / totalCars) * 100) : 0;
    const errPct =
        totalCars > 0 ? Math.min(100 - hitPct - missPct, (errorCount / totalCars) * 100) : 0;
    const coveredPct = totalCars > 0 ? Math.round((hitCount / totalCars) * 100) : 0;
    const busyOrIncomplete = running || pendingCount > 0 || errorCount > 0;
    const hasStatusChip = Boolean(blockedReason || cooldownMessage || batchPaused);
    const chipLabel = batchPaused
        ? '批量处理中 · 已暂停补查'
        : blockedReason
          ? '已自动暂停'
          : cooldownMessage
            ? extractCooldownChipLabel(cooldownMessage)
            : '';

    return (
        <>
            <header className="jhs-msl-header">
                <div className="jhs-msl-title-row">
                    <h2 className="jhs-msl-title">MissAV 收藏本地清单</h2>
                    <span className="jhs-msl-local-note">仅本地镜像 · 不同步 JavDB</span>
                </div>

                <div className="jhs-msl-subtitle">
                    {!hasSnapshot ? (
                        <span className="jhs-msl-empty-hint">
                            尚未读取到 MissAV 收藏镜像（<code>jhs_missav_saved_data</code>）。请先登录 MissAV，在油猴菜单执行一次「同步 MissAV 自身收藏」。
                        </span>
                    ) : totalCars === 0 ? (
                        <span>0部影片</span>
                    ) : busyOrIncomplete ? (
                        <>
                            <span>{totalCars}部影片</span>
                            <span
                                className="jhs-msl-progress"
                                role="progressbar"
                                aria-label="缓存命中进度"
                                aria-valuenow={coveredPct}
                                aria-valuemin={0}
                                aria-valuemax={100}
                            >
                                <span className="jhs-msl-progress-hit" style={{ width: `${hitPct}%` }} />
                                <span className="jhs-msl-progress-err" style={{ width: `${errPct}%` }} />
                                <span className="jhs-msl-progress-miss" style={{ width: `${missPct}%` }} />
                            </span>
                            <span className="jhs-msl-sub-detail">
                                {`${coveredPct}%（命中 ${hitCount} · 待查 ${pendingCount}`}
                                {missCount > 0 ? ` · 未命中 ${missCount}` : ''}
                                {errorCount > 0 ? (
                                    <>
                                        {' · '}
                                        <strong className="is-err">失败 {errorCount}</strong>
                                    </>
                                ) : null}
                                ）
                            </span>
                        </>
                    ) : (
                        <span>
                            {totalCars}部影片{missCount > 0 ? ` · 未命中 ${missCount}` : ''}
                        </span>
                    )}

                    {totalCars > 0 ? (
                        <span className="jhs-msl-pop-wrap">
                            <button
                                type="button"
                                className="jhs-msl-info-btn"
                                data-jhs-msl-action="toggle-info"
                                aria-expanded={infoPopoverOpen ? 'true' : 'false'}
                                aria-label="查看视口渲染与限流参数"
                                title="查看运行与限流参数"
                            >
                                i
                            </button>
                            {infoPopoverOpen ? (
                                <div className="jhs-msl-popover" role="dialog" aria-label="运行参数">
                                    <div className="jhs-msl-pop-row">
                                        <span>视口渲染</span>
                                        <strong className="jhs-msl-stat-rendered">
                                            视口渲染 {renderedCount}/{totalCars}
                                        </strong>
                                    </div>
                                    {paceLabel ? (
                                        <div className="jhs-msl-pop-row">
                                            <span>限流节奏</span>
                                            <strong>{paceLabel}</strong>
                                        </div>
                                    ) : null}
                                    <div className="jhs-msl-pop-row">
                                        <span>数据范围</span>
                                        <strong>仅本地 · 不同步 JavDB</strong>
                                    </div>
                                </div>
                            ) : null}
                        </span>
                    ) : null}
                </div>
            </header>

            <hr className="jhs-msl-divider" />

            {totalCars > 0 ? (
                <div className="jhs-msl-toolbar">
                    <div className="jhs-msl-toolbar-left">
                        {hasOrderMetadata ? (
                            <div className="jhs-msl-sort-group" role="group" aria-label="基础顺序">
                                <a
                                    className={`jhs-msl-seg-btn${sort === 'order' ? ' is-active' : ''}`}
                                    href={sortOrderHref}
                                    aria-current={sort === 'order' ? 'true' : undefined}
                                    title="按 MissAV 收藏页顺序排列"
                                >
                                    收藏页顺序
                                </a>
                                <a
                                    className={`jhs-msl-seg-btn${sort === 'code' ? ' is-active' : ''}`}
                                    href={sortCodeHref}
                                    aria-current={sort === 'code' ? 'true' : undefined}
                                >
                                    按番号
                                </a>
                            </div>
                        ) : null}

                        <div className="jhs-msl-actions">
                            {running ? (
                                <button
                                    type="button"
                                    className="jhs-msl-btn jhs-msl-btn-warning"
                                    data-jhs-msl-action="stop"
                                >
                                    暂停补查
                                </button>
                            ) : pendingCount > 0 || blockedReason ? (
                                <button
                                    type="button"
                                    className="jhs-msl-btn jhs-msl-btn-primary"
                                    data-jhs-msl-action="resume"
                                    disabled={batchPaused}
                                >
                                    {blockedReason ? '继续补查' : '开始补查'}
                                </button>
                            ) : null}
                            <button
                                type="button"
                                className="jhs-msl-btn"
                                data-jhs-msl-action="retry-miss"
                                disabled={totalCars === 0 || batchPaused}
                            >
                                重试未命中
                            </button>
                        </div>

                        {hasStatusChip ? (
                            <span className="jhs-msl-pop-wrap">
                                <button
                                    type="button"
                                    className={`jhs-msl-status-chip${blockedReason && !batchPaused ? ' is-warning' : ' is-info'}`}
                                    data-jhs-msl-action="toggle-status"
                                    aria-expanded={statusPopoverOpen ? 'true' : 'false'}
                                >
                                    <span className="jhs-msl-chip-dot" aria-hidden="true" />
                                    {chipLabel}
                                </button>
                                {statusPopoverOpen ? (
                                    <div
                                        className={`jhs-msl-popover${blockedReason && !batchPaused ? ' is-warning' : ''}`}
                                        role={blockedReason ? 'alert' : 'status'}
                                    >
                                        {batchPaused
                                            ? '正在执行批量操作，已暂停后台自动补查；未加载的选中番号会按限流顺手补查，完成后自动恢复。'
                                            : blockedReason
                                              ? `已自动暂停查询：${blockedReason}。请确认登录态或冷却结束后再点击「继续补查」。`
                                              : `限流保护：${cooldownMessage}`}
                                    </div>
                                ) : null}
                            </span>
                        ) : null}
                    </div>

                    <div className="jhs-msl-sort-toolbar" role="group" aria-label="列表排序">
                        <div className="buttons has-addons">
                            {PAGE_SORT_OPTIONS.map((opt) => {
                                const active = pageSort === opt.key;
                                return (
                                    <button
                                        type="button"
                                        className={`button is-small${active ? ' selected-method' : ''}`}
                                        data-jhs-msl-action="page-sort"
                                        data-jhs-msl-sort={opt.key}
                                        aria-pressed={active ? 'true' : 'false'}
                                    >
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>
            ) : null}
        </>
    );
}

function extractCooldownChipLabel(message: string): string {
    const match = /(\d+(?:s|m))/.exec(message);
    return match ? `限流等待 ${match[1]}` : '限流等待中';
}

/** 构造清单排序 URL（瀑布流模式无分页参数）。 */
export function buildListPageHref(sort: MissavSavedListSort): string {
    const params = new URLSearchParams({ handleMissavSaved: '1' });
    if (sort === 'code') params.set('sort', 'code');
    return `/about?${params.toString()}`;
}

/** 命中卡片：输出标准 JavDB `.item` 结构，点卡片直达 `/v/<id>` 详情页。 */
export function MissavSavedMovieCard({ movie }: { movie: JavdbListMovie }) {
    const fullTitle = movie.title ? `${movie.carNum} ${movie.title}` : movie.carNum;
    return (
        <div className="item" id={movie.id} data-jhs-msl-car={movie.carNum}>
            <a href={movie.href} className="box" title={movie.title || fullTitle}>
                <div className="cover ">
                    {movie.playableText ? (
                        <span
                            className={
                                movie.playableClass
                                    ? `tag-can-play ${movie.playableClass}`
                                    : 'tag-can-play'
                            }
                        >
                            {movie.playableText}
                        </span>
                    ) : null}
                    {movie.coverUrl ? (
                        <img loading="eager" decoding="async" src={movie.coverUrl} alt="" />
                    ) : null}
                </div>
                <div className={CLS_VIDEO_TITLE}>
                    <strong>{movie.carNum}</strong>
                    {movie.title ? ` ${movie.title}` : ''}
                </div>
                <div className="score">
                    {movie.stars.length > 0 || movie.scoreText ? (
                        <span className="value">
                            {movie.stars.length > 0 ? (
                                <span className={CLS_SCORE_STARS}>
                                    {movie.stars.map((state) => (
                                        <i
                                            className={
                                                state === 'gray'
                                                    ? 'icon-star gray'
                                                    : state === 'half'
                                                      ? 'icon-star-half-empty'
                                                      : 'icon-star'
                                            }
                                        />
                                    ))}
                                </span>
                            ) : null}
                            {movie.scoreText ? ` ${movie.scoreText}` : ''}
                        </span>
                    ) : null}
                </div>
                <div className="meta">{movie.releaseDate}</div>
                <div className="tags has-addons">
                    {movie.tags.map((tag) => (
                        <span className={tag.className}>{tag.text}</span>
                    ))}
                </div>
            </a>
        </div>
    );
}

/** 占位卡属性。 */
export interface MissavSavedPlaceholderCardProps {
    carNum: string;
    state: PlaceholderState;
    variantCount: number;
    missavUrl: string;
    searchUrl: string;
    reason?: string;
}

const PLACEHOLDER_LABEL: Record<PlaceholderState, string> = {
    pending: '待查询 JavDB',
    loading: '正在查询 JavDB…',
    miss: 'JavDB 未命中精确番号',
    blocked: '请求受限已暂停',
    error: '查询失败'
};

const PLACEHOLDER_BADGE: Record<PlaceholderState, string> = {
    pending: '待查',
    loading: '查询中',
    miss: '未命中',
    blocked: '受限',
    error: '失败'
};

const PLACEHOLDER_HINT: Record<PlaceholderState, string> = {
    pending: '勾选批量操作时将自动补查',
    loading: '正在按限流规则查询详情…',
    miss: '未在 JavDB 找到同名番号',
    blocked: '请求受限，请确认登录态后重试',
    error: '网络或页面结构异常，可重试'
};

/**
 * 占位卡片（独立类名，不含 `.item`、`.cover`、`.video-title strong` 或 `a.box`，避免污染列表插件扫描），
 * 同时对齐已加载卡片封面比例（67%）、内容层次、操作底栏与 `.jhs-lp-batch-item` 勾选框。
 */
export function MissavSavedPlaceholderCard({
    carNum,
    state,
    variantCount,
    missavUrl,
    searchUrl,
    reason
}: MissavSavedPlaceholderCardProps) {
    const hintText = reason && (state === 'error' || state === 'blocked') ? reason : PLACEHOLDER_HINT[state];
    return (
        <div
            className={`jhs-msl-placeholder is-${state}`}
            data-jhs-msl-placeholder="1"
            data-jhs-msl-car={carNum}
        >
            <div className="jhs-msl-placeholder-box">
                <label className="jhs-lp-batch-item" data-car-num={carNum} title={`选择 ${carNum}`}>
                    <input
                        type="checkbox"
                        className="jhs-lp-batch-checkbox"
                        aria-label={`选择 ${carNum}`}
                        tabIndex={0}
                    />
                </label>

                <div className="jhs-msl-placeholder-cover">
                    <span className={`jhs-msl-placeholder-pill is-${state}`}>{PLACEHOLDER_BADGE[state]}</span>
                    {variantCount > 1 ? (
                        <span className="jhs-msl-placeholder-variant">{`${variantCount} 版`}</span>
                    ) : null}
                    <div className="jhs-msl-placeholder-center">
                        <span className="jhs-msl-placeholder-watermark">{carNum}</span>
                        <span className="jhs-msl-placeholder-sub">{PLACEHOLDER_LABEL[state]}</span>
                    </div>
                </div>

                <div className="jhs-msl-placeholder-body">
                    <div className="jhs-msl-placeholder-title-row">
                        <span className="jhs-msl-placeholder-code">{carNum}</span>
                        {missavUrl ? (
                            <span className="jhs-msl-placeholder-missav-tag">MissAV</span>
                        ) : null}
                    </div>
                    <div
                        className={`jhs-msl-placeholder-reason${state === 'error' || state === 'blocked' ? ' is-err' : ''}`}
                        title={hintText}
                    >
                        {hintText}
                    </div>
                    <div className="jhs-msl-placeholder-actions">
                        <a
                            className="jhs-msl-ph-btn"
                            href={searchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            搜 JavDB ↗
                        </a>
                        {missavUrl ? (
                            <a
                                className="jhs-msl-ph-btn is-missav"
                                href={missavUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                MissAV ↗
                            </a>
                        ) : null}
                        {state !== 'loading' ? (
                            <button
                                type="button"
                                className="jhs-msl-ph-btn is-retry"
                                data-jhs-msl-retry={carNum}
                            >
                                重试
                            </button>
                        ) : null}
                    </div>
                </div>
            </div>
        </div>
    );
}

/** 瀑布流底部状态提示（替代分页栏）。 */
export function MissavSavedWaterfallStatus({
    totalCars,
    windowStart,
    windowEnd
}: {
    totalCars: number;
    windowStart: number;
    windowEnd: number;
}) {
    if (totalCars === 0) return null;
    const shownCount = Math.max(0, windowEnd - windowStart);
    const rangeText =
        shownCount > 0 ? `当前 DOM 渲染第 ${windowStart + 1}–${windowEnd} 条` : '当前视口无挂载条目';
    return (
        <div className="jhs-msl-waterfall-status" role="status">
            {`懒加载瀑布流 · 共 ${totalCars} 部 · ${rangeText}（滚动按需渲染，未入屏卡片不占 DOM）`}
        </div>
    );
}

export function missavSavedNavLinkHtml(): string {
    return jsxToString(<MissavSavedNavLink />);
}

export function missavSavedListHeaderHtml(props: MissavSavedListHeaderProps): string {
    return jsxToString(<MissavSavedListHeader {...props} />);
}

export function missavSavedMovieCardHtml(movie: JavdbListMovie): string {
    return jsxToString(<MissavSavedMovieCard movie={movie} />);
}

export function missavSavedPlaceholderCardHtml(props: MissavSavedPlaceholderCardProps): string {
    return jsxToString(<MissavSavedPlaceholderCard {...props} />);
}

export function missavSavedWaterfallStatusHtml(
    totalCars: number,
    windowStart: number,
    windowEnd: number
): string {
    return jsxToString(
        <MissavSavedWaterfallStatus
            totalCars={totalCars}
            windowStart={windowStart}
            windowEnd={windowEnd}
        />
    );
}
