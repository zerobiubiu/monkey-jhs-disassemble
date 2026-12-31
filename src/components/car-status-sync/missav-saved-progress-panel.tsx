/**
 * MissavSavedProgressPanel —— 本地「MissAV 收藏清单」查询进度表浮层内容。
 *
 * 视觉与 `PreloadQueuePanel` 同构（Floating Panel）：
 * - 汇总全部条目（命中 / 待查 / 查询中 / 未命中 / 失败 / 受限）；
 * - 支持状态页签过滤、番号/标题关键字搜索、直达 JavDB / MissAV 与单条重试。
 */

import { jsxToString } from '@platform/ui/jsx-to-string';

export type ProgressRowState = 'hit' | 'pending' | 'loading' | 'miss' | 'error' | 'blocked';
export type ProgressFilterKey = 'all' | ProgressRowState;

export interface MissavSavedProgressRow {
    index: number;
    carNum: string;
    state: ProgressRowState;
    title: string;
    scoreText: string;
    releaseDate: string;
    reason: string;
    javdbUrl: string;
    missavUrl: string;
}

export interface MissavSavedProgressCounts {
    total: number;
    hit: number;
    pending: number;
    loading: number;
    miss: number;
    error: number;
    blocked: number;
}

export interface MissavSavedProgressPanelProps {
    rows: readonly MissavSavedProgressRow[];
    counts: MissavSavedProgressCounts;
    filter: ProgressFilterKey;
    keyword: string;
    running: boolean;
}

const STATE_META: Readonly<Record<ProgressRowState, { label: string; symbol: string }>> = {
    hit: { label: '命中', symbol: '✓' },
    pending: { label: '待查', symbol: '○' },
    loading: { label: '查询中', symbol: '◌' },
    miss: { label: '未命中', symbol: '—' },
    error: { label: '失败', symbol: '✕' },
    blocked: { label: '受限', symbol: '!' }
};

const FILTER_TABS: readonly { key: ProgressFilterKey; label: string }[] = [
    { key: 'all', label: '全部' },
    { key: 'hit', label: '命中' },
    { key: 'loading', label: '查询中' },
    { key: 'pending', label: '待查' },
    { key: 'miss', label: '未命中' },
    { key: 'error', label: '失败' },
    { key: 'blocked', label: '受限' }
];

function countForFilter(counts: MissavSavedProgressCounts, key: ProgressFilterKey): number {
    return key === 'all' ? counts.total : counts[key];
}

export function MissavSavedProgressPanel({
    rows,
    counts,
    filter,
    keyword,
    running
}: MissavSavedProgressPanelProps) {
    const pct = counts.total > 0 ? Math.round((counts.hit / counts.total) * 100) : 0;
    const hitW = counts.total > 0 ? Math.min(100, (counts.hit / counts.total) * 100) : 0;
    const errW =
        counts.total > 0 ? Math.min(100 - hitW, ((counts.error + counts.blocked) / counts.total) * 100) : 0;
    const missW =
        counts.total > 0 ? Math.min(100 - hitW - errW, (counts.miss / counts.total) * 100) : 0;

    return (
        <div className="jhs-msl-pg-panel" role="dialog" aria-modal="false" aria-label="清单查询进度表">
            <div className="jhs-msl-pg-header">
                <div className="jhs-msl-pg-title-wrap">
                    <h3 className="jhs-msl-pg-title">清单查询进度表</h3>
                    <span className="jhs-msl-pg-run-state">{running ? '补查进行中' : '当前空闲'}</span>
                </div>
                <div className="jhs-msl-pg-progress-wrap">
                    <span className="jhs-msl-pg-bar" aria-hidden="true">
                        <i className="is-hit" style={{ width: `${hitW}%` }} />
                        <i className="is-err" style={{ width: `${errW}%` }} />
                        <i className="is-miss" style={{ width: `${missW}%` }} />
                    </span>
                    <span className="jhs-msl-pg-pct">
                        {pct}%（{counts.hit}/{counts.total}）
                    </span>
                </div>
                <button
                    type="button"
                    className="jhs-msl-pg-close"
                    data-jhs-msl-pg="close"
                    aria-label="关闭进度表"
                    title="关闭"
                >
                    ×
                </button>
            </div>

            <div className="jhs-msl-pg-toolbar">
                <div className="jhs-msl-pg-tabs" role="tablist" aria-label="按查询状态筛选">
                    {FILTER_TABS.map((tab) => {
                        const count = countForFilter(counts, tab.key);
                        const active = filter === tab.key;
                        return (
                            <button
                                type="button"
                                role="tab"
                                aria-selected={active ? 'true' : 'false'}
                                className={`jhs-msl-pg-tab${active ? ' is-active' : ''}`}
                                data-jhs-msl-pg="filter"
                                data-filter={tab.key}
                            >
                                {tab.label} <span>{count}</span>
                            </button>
                        );
                    })}
                </div>
                <input
                    type="search"
                    className="jhs-msl-pg-search"
                    data-jhs-msl-pg="search"
                    value={keyword}
                    placeholder="搜番号或标题…"
                    aria-label="搜索番号或标题"
                />
            </div>

            <div className="jhs-msl-pg-body jhs-scrollbar">
                {rows.length === 0 ? (
                    <div className="jhs-msl-pg-empty">当前筛选条件下没有匹配记录</div>
                ) : (
                    <table className="jhs-msl-pg-table">
                        <thead>
                            <tr>
                                <th className="col-idx">#</th>
                                <th className="col-code">番号</th>
                                <th className="col-state">状态</th>
                                <th className="col-detail">JavDB 信息 / 说明</th>
                                <th className="col-act">操作</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => {
                                const meta = STATE_META[row.state];
                                const detailText =
                                    row.state === 'hit'
                                        ? [row.title || '（无标题）', row.scoreText, row.releaseDate]
                                              .filter(Boolean)
                                              .join(' · ')
                                        : row.reason || (row.state === 'miss' ? 'JavDB 未命中精确番号' : '尚未获取影片详情');
                                return (
                                    <tr key={row.carNum} data-pg-car={row.carNum}>
                                        <td className="col-idx">{row.index}</td>
                                        <td className="col-code">
                                            <strong>{row.carNum}</strong>
                                        </td>
                                        <td className="col-state">
                                            <span className={`jhs-msl-pg-badge is-${row.state}`}>
                                                <span aria-hidden="true">{meta.symbol}</span> {meta.label}
                                            </span>
                                        </td>
                                        <td className="col-detail" title={detailText}>
                                            {detailText}
                                        </td>
                                        <td className="col-act">
                                            <a
                                                className="jhs-msl-pg-link"
                                                href={row.javdbUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                            >
                                                JavDB ↗
                                            </a>
                                            {row.missavUrl ? (
                                                <a
                                                    className="jhs-msl-pg-link is-missav"
                                                    href={row.missavUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                >
                                                    MissAV ↗
                                                </a>
                                            ) : null}
                                            {row.state !== 'loading' ? (
                                                <button
                                                    type="button"
                                                    className="jhs-msl-pg-retry"
                                                    data-jhs-msl-pg="retry"
                                                    data-car={row.carNum}
                                                >
                                                    {row.state === 'hit' ? '重查' : '重试'}
                                                </button>
                                            ) : null}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}

export function missavSavedProgressPanelHtml(props: MissavSavedProgressPanelProps): string {
    return jsxToString(<MissavSavedProgressPanel {...props} />);
}
