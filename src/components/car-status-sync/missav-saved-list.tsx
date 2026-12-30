/**
 * 本地「MissAV 收藏清单」页面组件（React 函数组件，经 `jsxToString` 输出 HTML）。
 *
 * 视觉沿用 JavDB 原生 Bulma 风格：
 * - 无分页：全量条目在内存管理，配合控制器按视口窗口懒加载挂载 DOM；
 * - 命中卡片输出标准 `.item` + `<a class="box" href="/v/<id>">`，可直接接入列表页状态/清单/筛选生态；
 * - 占位卡使用独立 `.jhs-msl-placeholder` 类（不含 `.item`、封面、标题 strong 或 `a.box`），
 *   避免被列表插件误当成真实影片卡片处理。
 */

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
    blockedReason: string;
    cooldownMessage?: string;
    paceLabel?: string;
    sort: MissavSavedListSort;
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

/** 渲染顶部标题、统计、操作栏与限流/熔断提示。 */
export function MissavSavedListHeader({
    totalCars,
    renderedCount,
    hitCount,
    missCount,
    pendingCount,
    errorCount,
    running,
    blockedReason,
    cooldownMessage,
    paceLabel,
    sort,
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

    return (
        <header className="jhs-msl-header">
            <div className="jhs-msl-head-top">
                <div className="jhs-msl-title-group">
                    <h2 className="jhs-msl-title">MissAV 收藏本地清单</h2>
                    <span className="jhs-msl-local-badge">仅本地 · 不同步 JavDB</span>
                </div>

                <div className="jhs-msl-controls">
                    {hasOrderMetadata ? (
                        <>
                            <div className="jhs-msl-sort-group" role="group" aria-label="排序方式">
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

                            <span className="jhs-msl-ctrl-divider" aria-hidden="true" />
                        </>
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
                            >
                                {blockedReason ? '继续补查' : '开始补查'}
                            </button>
                        ) : null}
                        <button
                            type="button"
                            className="jhs-msl-btn"
                            data-jhs-msl-action="retry-miss"
                            disabled={totalCars === 0}
                        >
                            重试未命中
                        </button>
                    </div>
                </div>
            </div>

            {totalCars > 0 ? (
                <div className="jhs-msl-telemetry">
                    <div className="jhs-msl-stats">
                        <span className="jhs-msl-stat-total">
                            共 <strong>{totalCars}</strong> 部
                        </span>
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
                        <span className="jhs-msl-progress-pct">{coveredPct}%</span>
                        <span className="jhs-msl-stat-sep" aria-hidden="true" />
                        <span className="jhs-msl-stat-item is-hit">
                            <span className="jhs-msl-dot" aria-hidden="true" />
                            命中 <strong>{hitCount}</strong>
                        </span>
                        <span className="jhs-msl-stat-item">
                            <span className="jhs-msl-dot is-pending" aria-hidden="true" />
                            待查 <strong>{pendingCount}</strong>
                        </span>
                        <span className={`jhs-msl-stat-item${missCount === 0 ? ' is-muted' : ''}`}>
                            <span className="jhs-msl-dot is-miss" aria-hidden="true" />
                            未命中 <strong>{missCount}</strong>
                        </span>
                        {errorCount > 0 ? (
                            <span className="jhs-msl-stat-item is-err">
                                <span className="jhs-msl-dot" aria-hidden="true" />
                                失败 <strong>{errorCount}</strong>
                            </span>
                        ) : null}
                    </div>

                    <div className="jhs-msl-meta-right">
                        <span className="jhs-msl-stat-pace jhs-msl-stat-rendered">
                            视口渲染 {renderedCount}/{totalCars}
                        </span>
                        {paceLabel ? (
                            <>
                                <span className="jhs-msl-stat-sep" aria-hidden="true" />
                                <span className="jhs-msl-stat-pace">{paceLabel}</span>
                            </>
                        ) : null}
                    </div>
                </div>
            ) : (
                <div className="jhs-msl-telemetry">
                    <div className="jhs-msl-stats">
                        <span className="jhs-msl-stat-total">
                            共 <strong>0</strong> 部
                        </span>
                        {paceLabel ? <span className="jhs-msl-stat-pace">{paceLabel}</span> : null}
                    </div>
                </div>
            )}

            {blockedReason || cooldownMessage || !hasSnapshot || (!hasOrderMetadata && totalCars > 0) ? (
                <div className="jhs-msl-notices">
                    {blockedReason ? (
                        <div className="jhs-msl-notice is-warning" role="alert">
                            <strong>已自动暂停查询：</strong>
                            {blockedReason}。请确认登录态或冷却结束后再点击「继续补查」。
                        </div>
                    ) : null}

                    {cooldownMessage ? (
                        <div className="jhs-msl-notice is-info" role="status">
                            <strong>限流保护：</strong>
                            {cooldownMessage}
                        </div>
                    ) : null}

                    {!hasSnapshot ? (
                        <div className="jhs-msl-notice is-info">
                            尚未读取到 MissAV 收藏镜像（<code>jhs_missav_saved_data</code>）。请先登录 MissAV，在油猴菜单执行一次「同步 MissAV 自身收藏」。
                        </div>
                    ) : !hasOrderMetadata && totalCars > 0 ? (
                        <div className="jhs-msl-notice is-neutral">
                            跨站镜像为旧版格式，尚未记录收藏页顺序（暂按番号排序）；到 MissAV 执行一次全量同步即可恢复收藏页顺序。
                        </div>
                    ) : null}
                </div>
            ) : null}
        </header>
    );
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

/**
 * 占位卡片（独立类名，不含 `.item`、封面、标题 strong 或 `a.box`，避免污染列表插件扫描）。
 */
export function MissavSavedPlaceholderCard({
    carNum,
    state,
    variantCount,
    missavUrl,
    searchUrl,
    reason
}: MissavSavedPlaceholderCardProps) {
    return (
        <div
            className={`jhs-msl-placeholder is-${state}`}
            data-jhs-msl-placeholder="1"
            data-jhs-msl-car={carNum}
        >
            <div className="jhs-msl-placeholder-box">
                <div className="jhs-msl-placeholder-head">
                    <span className="jhs-msl-placeholder-code">{carNum}</span>
                    {variantCount > 1 ? (
                        <span className="tag is-light is-small">{`${variantCount} 版`}</span>
                    ) : null}
                </div>
                <div className="jhs-msl-placeholder-status" title={reason || undefined}>
                    {PLACEHOLDER_LABEL[state]}
                </div>
                {reason && (state === 'error' || state === 'blocked') ? (
                    <div className="jhs-msl-placeholder-reason">{reason}</div>
                ) : null}
                <div className="jhs-msl-placeholder-actions">
                    <a
                        className="button is-small is-light"
                        href={searchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        搜 JavDB ↗
                    </a>
                    {missavUrl ? (
                        <a
                            className="button is-small is-danger is-light"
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
                            className="button is-small is-light"
                            data-jhs-msl-retry={carNum}
                        >
                            重试
                        </button>
                    ) : null}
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
