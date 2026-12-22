import type { BatchListChoice, BatchListProgress } from '@types-app/batch-lists';

/** 阶段色调：文字分别表达状态，颜色只作为辅助。 */
export type BatchProgressTone = 'running' | 'success' | 'warning' | 'error';

/** 默认保持原评价；只有显式选择已读时才提供星级。 */
function BatchRatingControls({ disabled }: { disabled: boolean }) {
    return (
        <section className="jhs-batch-lists-section" aria-labelledby="jhs-batch-rating-title">
            <h3 className="jhs-batch-lists-group-title" id="jhs-batch-rating-title">评价</h3>
            <div className="jhs-batch-lists-rating">
                <label className="jhs-batch-lists-field jhs-batch-lists-rating-kind" htmlFor="jhs-batch-rating-kind">
                    设为
                    <select id="jhs-batch-rating-kind" disabled={disabled}>
                        <option value="unchanged">不修改评价</option>
                        <option value="favorite">收藏</option>
                        <option value="watched">已读</option>
                    </select>
                </label>
                <label className="jhs-batch-lists-field jhs-batch-lists-rating-score" htmlFor="jhs-batch-rating-score" hidden>
                    已读评分
                    <select id="jhs-batch-rating-score" disabled>
                        {[0, 1, 2, 3, 4, 5].map((score) => <option value={score} key={score}>{score === 0 ? '0星（不评分）' : `${score}星`}</option>)}
                    </select>
                </label>
            </div>
        </section>
    );
}

/** 目录已按详情页配置归组；仅展示逻辑名称，不读取或展开具体成员。 */
export function BatchListsPicker({ choices, loading, error, hasRecoverable = false, quickTarget = '' }: {
    choices: BatchListChoice[];
    loading: boolean;
    error: string;
    hasRecoverable?: boolean;
    /** 名称含「等待更新」的快捷目标；空串表示无可用清单集合。 */
    quickTarget?: string;
}) {
    const disabled = loading || choices.length === 0;
    return (
        <>
            {quickTarget && <div className="jhs-batch-lists-quick">
                <div className="jhs-batch-lists-quick-main">
                    <span className="jhs-batch-lists-quick-label">常用</span>
                    <button type="button" className="a-primary" data-list-act="pending">加入「{quickTarget}」并收藏</button>
                </div>
                <p className="jhs-batch-lists-quick-note">直接执行，不使用下方设置。</p>
            </div>}
            <BatchRatingControls disabled={disabled} />
            <fieldset className="jhs-batch-lists-section jhs-batch-lists-direction" disabled={disabled}>
                <legend className="jhs-batch-lists-group-title">清单操作</legend>
                <div className="jhs-batch-lists-direction-options">
                    <label><input type="radio" name="jhs-batch-list-direction" value="add" checked /> 加入清单</label>
                    <label><input type="radio" name="jhs-batch-list-direction" value="remove" /> 移出清单</label>
                </div>
            </fieldset>
            <label className="jhs-batch-lists-search-label" htmlFor="jhs-batch-list-search">选择视频清单（可多选）</label>
            <input id="jhs-batch-list-search" type="search" placeholder="搜索清单名称" autoComplete="off" disabled={disabled} />
            <p className="jhs-batch-lists-selected" data-role="selected-target" aria-live="polite">尚未选择清单</p>
            {(loading || choices.length > 0 || !error) && <div className="jhs-batch-lists-choices jhs-scrollbar" role="group" aria-label="网站视频清单" aria-busy={loading}>
                {loading && <p className="jhs-batch-lists-loading" role="status">正在读取网站清单…</p>}
                {!loading && choices.length === 0 && !error && <p className="jhs-batch-lists-empty">网站暂无可用清单，请先在网站创建清单。</p>}
                {choices.map((choice) => (
                    <label className="jhs-batch-lists-choice" key={choice.id}>
                        <input type="checkbox" name="jhs-batch-list-choice" value={choice.id} />
                        <span className="jhs-batch-lists-choice-name">{choice.name}</span>
                        {choice.group && <span className="jhs-batch-lists-auto-label">
                            {choice.members?.length ? `自动分配 · ${choice.members.length} 个清单` : '自动分配'}
                        </span>}
                    </label>
                ))}
                <p data-role="no-matches" hidden>没有匹配的清单，请修改搜索词。</p>
            </div>}
            <p className="jhs-batch-lists-note" data-role="group-behavior" hidden />
            {error && <div className="jhs-batch-lists-error" role="alert">
                <p>{error}</p>
                <button type="button" className="a-normal" data-list-act="reload">重新读取</button>
            </div>}
            {hasRecoverable && !loading && <div className="jhs-batch-lists-recovery">
                <p>有未完成的批量任务，将按原记录继续，不使用当前选择。</p>
                <button type="button" className="a-normal" data-list-act="resume">继续未完成操作</button>
            </div>}
            <div className="jhs-batch-lists-footer">
                <button type="button" className="a-normal" data-list-act="close">取消</button>
                <button type="button" className="a-primary" data-list-act="start" disabled>开始执行</button>
            </div>
        </>
    );
}

/** 展开与最小化视图共用结果口径，结束不等同于全部成功。 */
export function getBatchListProgressState(progress: BatchListProgress, running: boolean, error: string, stopping = false) {
    const incomplete = progress.pending > 0 || progress.ratingFailed > 0 || progress.failed > 0 ||
        (progress.ratingPending ?? 0) > 0 || progress.stopped === true || Boolean(error);
    const state = running ? stopping ? '正在停止，等待当前请求确认' : '执行中'
        : error ? '执行未完成' : progress.stopped ? '已停止' : incomplete ? '仍有项目待完成' : '同步完成';
    const tone: BatchProgressTone = running ? 'running' : error ? 'error' : incomplete ? 'warning' : 'success';
    return { incomplete, state, tone };
}

/** 进度表示已处理数；成功数独立列出，失败与待完成不会充当成功。 */
export function BatchListsProgress({ progress, running, error, stopping = false }: {
    progress: BatchListProgress;
    running: boolean;
    error: string;
    stopping?: boolean;
}) {
    const { incomplete, state, tone } = getBatchListProgressState(progress, running, error, stopping);
    const value = progress.done;
    const total = progress.total;
    const pendingRatings = progress.ratingPending ?? 0;
    const discardIds = progress.failedJobIds ?? [];
    const failures = progress.failures ?? [];
    const hint = running
        ? stopping ? '当前请求确认后即可关闭窗口。' : '保持此页面打开；已发出的请求会先完成确认。'
        : progress.stopped ? '未完成记录已保留，点击“继续执行”恢复。'
            : error ? '已登记但未完成的操作会自动核对并继续。'
                : incomplete ? '未完成记录已保留，可立即重试、放弃失败任务或等待自动继续。' : '网站确认成功的清单关联已写入本地。';
    return (
        <div className={`jhs-batch-lists-progress is-${tone}${!running && incomplete ? ' is-incomplete' : ''}`} aria-busy={running}>
            <div className="jhs-batch-lists-state">
                <h3 tabIndex={-1} data-role="progress-heading">
                    <span className="jhs-batch-lists-state-dot" aria-hidden="true" />
                    {state}
                </h3>
            </div>
            {(running || progress.current) && <p className="jhs-batch-lists-current">
                <span className="jhs-batch-lists-current-label">{running ? '当前' : '结果'}</span>
                {progress.current || (stopping ? '等待当前请求确认…' : '正在准备执行…')}
            </p>}
            <div className="jhs-batch-lists-meter">
                <div className="jhs-batch-lists-meter-head">
                    <label htmlFor="jhs-batch-list-progress">视频处理</label>
                    <span className="jhs-batch-lists-meter-value">{value} / {total}</span>
                </div>
                <progress id="jhs-batch-list-progress" max={Math.max(total, 1)} value={value} />
            </div>
            {progress.ratingTotal > 0 && <div className="jhs-batch-lists-rating-meter">
                <div className="jhs-batch-lists-meter-head">
                    <span>评价</span>
                    <span className="jhs-batch-lists-meter-value">
                        {progress.ratingDone} / {progress.ratingTotal}
                        {progress.ratingFailed > 0 && <span className="jhs-batch-lists-meter-flag">失败 {progress.ratingFailed}</span>}
                        {pendingRatings > 0 && <span className="jhs-batch-lists-meter-flag">待确认 {pendingRatings}</span>}
                    </span>
                </div>
                <progress className="jhs-batch-lists-rating-progress" max={Math.max(progress.ratingTotal, 1)} value={progress.ratingDone} aria-label="所选视频评价处理" />
            </div>}
            <dl className="jhs-batch-lists-summary" aria-label="视频处理结果">
                <div><dt>确认成功</dt><dd>{progress.succeeded}</dd></div>
                <div><dt>待完成</dt><dd>{progress.pending}</dd></div>
                <div><dt>其中失败</dt><dd>{progress.failed}</dd></div>
                {(progress.superseded ?? 0) > 0 && <div><dt>已替代</dt><dd>{progress.superseded}</dd></div>}
            </dl>
            {!running && failures.length > 0 && <ul className="jhs-batch-lists-failures" aria-label="失败原因">
                {failures.slice(0, 3).map((failure) => <li key={`${failure.jobId}:${failure.videoId}`}>
                    <strong>{failure.carNum}</strong>
                    <span title={failure.error}>{failure.error}</span>
                </li>)}
                {failures.length > 3 && <li className="jhs-batch-lists-failure-more">另有 {failures.length - 3} 项失败</li>}
            </ul>}
            {error && <div className="jhs-batch-lists-error" role="alert"><p>{error}</p></div>}
            <p className="jhs-batch-lists-note">{hint}</p>
            <div className="jhs-batch-lists-footer">
                {running && <button type="button" className="a-warning" data-list-act="stop" disabled={stopping}>{stopping ? '正在停止…' : '停止执行'}</button>}
                {!running && incomplete && !progress.stopped && (progress.jobIds?.length ?? 0) > 0 &&
                    <button type="button" className="a-normal" data-list-act="pause">暂停自动恢复</button>}
                {!running && incomplete && !progress.stopped && discardIds.length > 0 &&
                    <button type="button" className="a-normal" data-list-act="discard" title="只放弃当前失败的这些任务，其他任务仍会自动恢复">放弃任务</button>}
                {!running && <button type="button" className={incomplete ? 'a-normal' : 'a-primary'} data-list-act="close">关闭</button>}
                {!running && incomplete && <button type="button" className="a-primary" data-list-act="retry">{progress.stopped ? '继续执行' : '立即重试'}</button>}
            </div>
        </div>
    );
}

/** 重试没有找到持久任务时使用，避免把空恢复显示成同步完成。 */
export function BatchListsNotice({ title, message }: { title: string; message: string }) {
    return (
        <div className="jhs-batch-lists-progress is-warning">
            <div className="jhs-batch-lists-state">
                <h3>
                    <span className="jhs-batch-lists-state-dot" aria-hidden="true" />
                    {title}
                </h3>
            </div>
            <p className="jhs-batch-lists-current">{message}</p>
            <div className="jhs-batch-lists-footer">
                <button type="button" className="a-primary" data-list-act="close">关闭</button>
            </div>
        </div>
    );
}

export function BatchListsFloatingButton() {
    return (
        <button type="button" className="jhs-batch-lists-floating is-running" data-list-act="restore" hidden
            aria-controls="jhs-batch-list-dialog" aria-expanded="false" title="展开批量任务进度">
            <span className="jhs-batch-lists-floating-head">
                <span className="jhs-batch-lists-floating-dot" aria-hidden="true" />
                <span>批量任务</span>
                <strong data-role="floating-state" aria-live="polite" />
            </span>
            <span className="jhs-batch-lists-floating-track" aria-hidden="true"><span data-role="floating-bar" /></span>
            <span className="jhs-batch-lists-floating-progress" data-role="floating-progress" />
        </button>
    );
}

export function BatchListsDialogShell({ title, count, canMinimize = false }: {
    title: string;
    /** 当前任务涉及的视频数；恢复窗口不传，避免把历史任务说成一个新批次。 */
    count?: number;
    canMinimize?: boolean;
}) {
    return (
        <>
            <div className="jhs-batch-lists-header">
                <div className="jhs-batch-lists-heading">
                    <h2 id="jhs-batch-list-title">{title}</h2>
                    {count !== undefined && <p className="jhs-batch-lists-context">已选 <strong>{count}</strong> 部视频</p>}
                </div>
                {canMinimize && <button type="button" className="a-normal" data-list-act="minimize"
                    title="收起进度，任务继续执行">最小化</button>}
            </div>
            <p className="jhs-batch-lists-live" data-role="batch-list-live" role="status" aria-live="polite" />
            <div className="jhs-batch-lists-body jhs-scrollbar" data-role="batch-list-body" />
        </>
    );
}
