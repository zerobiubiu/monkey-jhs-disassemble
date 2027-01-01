/**
 * ShortcutPanel —— 快捷键管理面板（React 函数组件，JSX）。
 *
 * 目标布局（方案 B）：
 * - 顶部固定工具栏：总开关 + 实时摘要（总项数 / 已改 / 冲突）+ 范围筛选 + 全部恢复默认；
 * - 冲突条（仅冲突时展开，点击可定位到冲突行）；
 * - 独立滚动的主体：四个分组（全局 / 列表页 / 详情页与批量浮条 / 详情页专属），
 *   评分 1–5 星合并为横向紧凑矩阵。
 *
 * 每行脱离 180px 表单网格：左侧「动作名 + 偏离默认圆点 + 简短说明」，
 * 右侧「键位槽 + 轻量图标操作」。键位槽用视觉键帽层 + 透明覆盖的
 * `<input class="shortcut-input">`：值、录制属性与 E2E 契约保持不变，
 * 视觉由 DOM 同步模块按状态渲染。
 *
 * 状态计算见 `@platform/ui/shortcut-panel-state`，DOM 同步与事件见
 * `plugins/setting/shortcut-panel-dom.ts` / `shortcut-recorder.ts`。
 */

import { PanelHeader } from '@components/setting/panel-header';
import { SHORTCUT_DEFINITIONS } from '@constants/shortcuts';
import type { ShortcutDefinition, ShortcutScope } from '@constants/shortcuts';

/** ShortcutPanel 的属性。 */
export interface ShortcutPanelProps {
    /** 当前激活面板名，控制面板 display。 */
    panelName: string;
}

/** 分组定义：scope 决定成员与筛选归属。 */
interface ShortcutGroup {
    /** 分组 id（DOM 标记）。 */
    id: string;
    /** 分组标题。 */
    title: string;
    /** 分组副标题（承担范围语义，替代行内药丸）。 */
    subtitle: string;
    /** 对应动作范围。 */
    scope: ShortcutScope;
}

/** 分组顺序与标题。 */
const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
    { id: 'global', title: '全局', subtitle: '所有页面', scope: 'all' },
    { id: 'list', title: '列表页', subtitle: '翻页与批量', scope: 'list' },
    {
        id: 'detail-batch',
        title: '详情页与批量浮条',
        subtitle: '收藏、已看、屏蔽与快捷评分',
        scope: 'detail-batch'
    },
    { id: 'detail', title: '详情页专属', subtitle: '清单搜索与预告片', scope: 'detail' }
];

/** 范围筛选按钮。 */
const SHORTCUT_FILTERS: ReadonlyArray<{ id: string; label: string }> = [
    { id: 'all', label: '全部' },
    { id: 'global', label: '全局' },
    { id: 'list', label: '列表' },
    { id: 'detail', label: '详情' }
];

/** 是否评分动作（合并进矩阵）。 */
function isRatingShortcut(definition: ShortcutDefinition): boolean {
    return definition.id.startsWith('rate-');
}

/**
 * 渲染键位槽：视觉层（键帽/未设置/录制提示）+ 透明输入框。
 * @param props.definition 动作定义
 * @param props.compact 是否为评分矩阵紧凑形态
 */
function ShortcutSlot({
    definition,
    compact
}: {
    definition: ShortcutDefinition;
    compact?: boolean;
}) {
    return (
        <div
            className={`shortcut-slot${compact ? ' shortcut-slot--compact' : ''}`}
            data-shortcut-slot={definition.id}
        >
            <span className="shortcut-keys" data-shortcut-keys aria-hidden="true"></span>
            <span className="shortcut-slot-empty" data-shortcut-empty>
                未设置
            </span>
            <span className="shortcut-slot-recording">按下组合键…</span>
            <input
                id={`shortcut-${definition.id}`}
                type="text"
                className="shortcut-input"
                readOnly
                autoComplete="off"
                data-shortcut-id={definition.id}
                aria-label={`${definition.label}快捷键`}
            />
        </div>
    );
}

/**
 * 渲染一个动作行。
 * @param props.definition 动作定义
 */
function ShortcutRow({ definition }: { definition: ShortcutDefinition }) {
    return (
        <div className="shortcut-row" data-shortcut-row={definition.id}>
            <div className="shortcut-row-main">
                <span className="shortcut-row-name">
                    {definition.label}
                    <span className="shortcut-row-dot" data-shortcut-dot hidden aria-hidden="true"></span>
                </span>
                <span className="shortcut-row-hint">{definition.hint}</span>
                <span className="shortcut-row-conflict" data-shortcut-conflict hidden role="status"></span>
            </div>
            <div className="shortcut-row-control">
                <ShortcutSlot definition={definition} />
            </div>
            <div className="shortcut-row-actions">
                <button
                    type="button"
                    className="shortcut-icon-btn"
                    data-shortcut-clear={definition.id}
                    title="清除"
                    aria-label={`清除${definition.label}快捷键`}
                >
                    ×
                </button>
                <button
                    type="button"
                    className="shortcut-icon-btn"
                    data-shortcut-reset={definition.id}
                    title="恢复默认"
                    aria-label={`恢复${definition.label}默认快捷键`}
                >
                    ↺
                </button>
            </div>
        </div>
    );
}

/**
 * 渲染评分矩阵中的一格。
 * @param props.definition 评分动作定义
 */
function ShortcutRatingCell({ definition }: { definition: ShortcutDefinition }) {
    const score = definition.id.replace('rate-', '');
    return (
        <div className="shortcut-rating-cell" data-shortcut-row={definition.id}>
            <span className="shortcut-rating-label">
                <span className="shortcut-rating-star" aria-hidden="true">
                    ★
                </span>
                {score}
                <span className="shortcut-row-dot" data-shortcut-dot hidden aria-hidden="true"></span>
            </span>
            <ShortcutSlot definition={definition} compact />
        </div>
    );
}

/**
 * 渲染快捷键管理面板的 JSX。
 * @returns shortcut-panel JSX，经 jsxToString 转 HTML 字符串后供 SettingDialog 消费。
 */
export function ShortcutPanel({ panelName }: ShortcutPanelProps) {
    const ratingDefinitions = SHORTCUT_DEFINITIONS.filter(isRatingShortcut);
    return (
        <div
            id="shortcut-panel"
            className="content-panel"
            role="tabpanel"
            aria-labelledby="tab-shortcut-panel"
            style={{ display: panelName === 'shortcut-panel' ? 'flex' : 'none' }}
        >
            <PanelHeader
                title="快捷键"
                description="查看、录制与修复各页面的键盘快捷键。"
            />
            <div className="shortcut-toolbar">
                <div className="shortcut-toolbar-main">
                    <label className="shortcut-switch-label" htmlFor="shortcutEnabled">
                        <input
                            id="shortcutEnabled"
                            type="checkbox"
                            role="switch"
                            className="jhs-set-switch shortcut-switch"
                        />
                        启用快捷键
                    </label>
                    <span
                        id="shortcut-status-summary"
                        className="shortcut-summary"
                        aria-live="polite"
                    ></span>
                    <div className="shortcut-filters" role="group" aria-label="快捷键范围筛选">
                        {SHORTCUT_FILTERS.map((filter) => (
                            <button
                                key={filter.id}
                                type="button"
                                className={`shortcut-filter${filter.id === 'all' ? ' is-active' : ''}`}
                                data-shortcut-filter={filter.id}
                                aria-pressed={filter.id === 'all' ? 'true' : 'false'}
                            >
                                {filter.label}
                            </button>
                        ))}
                    </div>
                    <div className="shortcut-toolbar-actions">
                        <button
                            id="shortcut-auto-fix"
                            type="button"
                            className="shortcut-filter shortcut-auto-fix"
                            title="自动修复冲突（保留每组第一个动作，其余分配未占用键位）"
                            disabled
                        >
                            修复冲突
                        </button>
                        <button
                            id="shortcut-reset-all"
                            type="button"
                            className="shortcut-icon-btn shortcut-reset-all"
                            title="全部恢复默认"
                            aria-label="全部恢复默认"
                            disabled
                        >
                            ↺
                        </button>
                    </div>
                </div>
                <div
                    id="shortcut-conflict-hint"
                    className="shortcut-conflict-bar"
                    role="alert"
                    hidden
                ></div>
            </div>

            <div className="shortcut-body jhs-scrollbar">
                {SHORTCUT_GROUPS.map((group) => (
                    <section
                        key={group.id}
                        className="shortcut-group"
                        data-shortcut-group={group.id}
                        data-shortcut-scope={group.scope}
                    >
                        <h4 className="shortcut-group-title">
                            {group.title}
                            <span className="shortcut-group-sub">{group.subtitle}</span>
                        </h4>
                        <div className="shortcut-rows">
                            {SHORTCUT_DEFINITIONS.filter(
                                (definition) =>
                                    definition.scope === group.scope &&
                                    !isRatingShortcut(definition)
                            ).map((definition) => (
                                <ShortcutRow key={definition.id} definition={definition} />
                            ))}
                            {group.scope === 'detail-batch' ? (
                                <div className="shortcut-rating-block">
                                    <div className="shortcut-rating-title">
                                        快捷评分
                                        <span>详情评分条 / 批量浮条</span>
                                    </div>
                                    <div className="shortcut-rating-grid">
                                        {ratingDefinitions.map((definition) => (
                                            <ShortcutRatingCell
                                                key={definition.id}
                                                definition={definition}
                                            />
                                        ))}
                                    </div>
                                </div>
                            ) : null}
                        </div>
                    </section>
                ))}
            </div>
        </div>
    );
}