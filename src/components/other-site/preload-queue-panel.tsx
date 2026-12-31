/**
 * PreloadQueuePanel —— 「批量预加载请求列表」浮层内容（React 函数组件，JSX）。
 *
 * 设计要点：
 * - 两段式清晰表头：顶行标题 + 并发胶囊 + 右对齐单行操作（无尴尬换行），次行语义圆点统计条；
 * - 行内使用「圆点 + 状态名」徽标、等宽对齐番号、截断站点名与右对齐紧凑操作；
 * - 空态配备简洁 SVG 图标与说明，明暗双主题一致。
 *
 * 交互由 `osp-preload-panel.tsx` 的容器级事件委托处理（按钮带 data-act / data-key）。
 */

import type {
    PreloadTaskCounts,
    PreloadTaskStatus
} from '@plugins/other-site/osp-preload-tasks';
import { PRELOAD_TASK_STATUS_TEXT } from '@plugins/other-site/osp-preload-tasks';

/** 面板中的一行。 */
export interface PreloadQueueRow {
    /** 业务键（`${carNum}_${siteId}`）。 */
    key: string;
    /** 番号。 */
    carNum: string;
    /** 站点显示名。 */
    siteLabel: string;
    /** 展示状态。 */
    status: PreloadTaskStatus;
    /** 是否处于队列中（排队或执行中）——决定「置顶 / 取消」是否可用。 */
    inQueue: boolean;
    /** 是否正在执行（不可置顶）。 */
    running: boolean;
}

/** PreloadQueuePanel 属性。 */
export interface PreloadQueuePanelProps {
    /** 行数据（队列顺序在前，终态记录在后）。 */
    rows: PreloadQueueRow[];
    /** 各状态计数。 */
    counts: PreloadTaskCounts;
    /** 当前并发上限。 */
    concurrency: number;
}

const EMPTY_QUEUE_ICON_SVG =
    '<svg class="jhs-pqp-empty-icon" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="3" y="4" width="18" height="16" rx="2.5"></rect>' +
    '<path d="M3 13h4.5a1.5 1.5 0 0 1 1.3.75l.4.5a1.5 1.5 0 0 0 1.3.75h3a1.5 1.5 0 0 0 1.3-.75l.4-.5a1.5 1.5 0 0 1 1.3-.75H21"></path>' +
    '</svg>';

function EmptyQueueIcon() {
    return <span dangerouslySetInnerHTML={{ __html: EMPTY_QUEUE_ICON_SVG }} />;
}

/**
 * 渲染请求列表浮层内容。
 *
 * @returns `.jhs-pqp` 面板 JSX（含双段表头、行列表、空态提示）。
 */
export function PreloadQueuePanel({ rows, counts, concurrency }: PreloadQueuePanelProps) {
    const terminalCount = counts.failed + counts.cancelled;
    return (
        <div className="jhs-pqp" role="dialog" aria-modal="false" aria-label="预加载请求列表">
            <div className="jhs-pqp-header">
                <div className="jhs-pqp-head-top">
                    <div className="jhs-pqp-title-wrap">
                        <span className="jhs-pqp-title">预加载请求列表</span>
                        <span className="jhs-pqp-concurrency" title="当前预加载并发上限">
                            并发 {concurrency}
                        </span>
                    </div>
                    <div className="jhs-pqp-header-actions">
                        <button
                            type="button"
                            className="jhs-pqp-btn"
                            data-act="retry-failed"
                            disabled={counts.failed === 0}
                        >
                            全部重试
                        </button>
                        <button
                            type="button"
                            className="jhs-pqp-btn"
                            data-act="clear-terminal"
                            disabled={terminalCount === 0}
                        >
                            清空已结束
                        </button>
                        <button
                            type="button"
                            className="jhs-pqp-btn jhs-pqp-close"
                            data-act="close"
                            aria-label="关闭请求列表"
                            title="关闭"
                        >
                            ×
                        </button>
                    </div>
                </div>

                <div className="jhs-pqp-stats" aria-live="polite">
                    <span className={`jhs-pqp-stat is-requesting${counts.requesting === 0 ? ' is-zero' : ''}`}>
                        <span className="jhs-pqp-dot" aria-hidden="true" />
                        执行中 <strong>{counts.requesting}</strong>
                    </span>
                    <span className={`jhs-pqp-stat is-queued${counts.queued === 0 ? ' is-zero' : ''}`}>
                        <span className="jhs-pqp-dot" aria-hidden="true" />
                        排队 <strong>{counts.queued}</strong>
                    </span>
                    <span className={`jhs-pqp-stat is-failed${counts.failed === 0 ? ' is-zero' : ''}`}>
                        <span className="jhs-pqp-dot" aria-hidden="true" />
                        失败 <strong>{counts.failed}</strong>
                    </span>
                    {counts.cancelled > 0 ? (
                        <span className="jhs-pqp-stat is-cancelled">
                            <span className="jhs-pqp-dot" aria-hidden="true" />
                            已取消 <strong>{counts.cancelled}</strong>
                        </span>
                    ) : null}
                </div>
            </div>

            {rows.length === 0 ? (
                <div className="jhs-pqp-empty">
                    <EmptyQueueIcon />
                    <div className="jhs-pqp-empty-title">当前页暂无预加载请求</div>
                    <div className="jhs-pqp-empty-hint">
                        未命中本地缓存的新卡片进入视口时会自动入队
                    </div>
                </div>
            ) : (
                <ul className="jhs-pqp-list jhs-scrollbar">
                    {rows.map((row) => (
                        <li className="jhs-pqp-row" data-key={row.key} key={row.key}>
                            <span className={`jhs-pqp-status jhs-pqp-st-${row.status}`}>
                                <span className="jhs-pqp-dot" aria-hidden="true" />
                                {PRELOAD_TASK_STATUS_TEXT[row.status]}
                            </span>
                            <span className="jhs-pqp-car">{row.carNum}</span>
                            <span className="jhs-pqp-site" title={row.siteLabel}>
                                {row.siteLabel}
                            </span>
                            <span className="jhs-pqp-row-actions">
                                {row.inQueue && !row.running ? (
                                    <button
                                        type="button"
                                        className="jhs-pqp-btn"
                                        data-act="prioritize"
                                        data-key={row.key}
                                    >
                                        置顶
                                    </button>
                                ) : null}
                                {row.inQueue ? (
                                    <button
                                        type="button"
                                        className="jhs-pqp-btn"
                                        data-act="cancel"
                                        data-key={row.key}
                                    >
                                        取消
                                    </button>
                                ) : (
                                    <>
                                        <button
                                            type="button"
                                            className="jhs-pqp-btn"
                                            data-act="retry"
                                            data-key={row.key}
                                        >
                                            重试
                                        </button>
                                        <button
                                            type="button"
                                            className="jhs-pqp-btn"
                                            data-act="remove"
                                            data-key={row.key}
                                        >
                                            移除
                                        </button>
                                    </>
                                )}
                            </span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
