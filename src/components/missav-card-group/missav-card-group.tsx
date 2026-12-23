/**
 * MissAV 同番号卡片分组 UI 组件（React 函数组件，JSX）。
 *
 * 三件套，全部返回 HTML 字符串（经 `jsxToString`），供插件以
 * `template.innerHTML` 转为节点插入 —— 插件内零硬编码 HTML（AGENTS §9.7）：
 * - `MissavGroupToggle`：主卡封面左上角的磨砂微胶囊（`+N` / `收起`），不撑高卡片；
 * - `MissavGroupMemberPill`：展开成员封面左上角的静默角标（`2/3`），纯装饰；
 * - `MissavGroupInlineToggle`：筛选栈末尾的无框静默文字开关（`已折叠 X 组` / `已全部展开`）；
 * - `MissavGroupSavedBadge`：折叠态主卡底部的组级 MissAV 收藏聚合徽标（`×N` 计数 / 虚线态）。
 *
 * 文案由 `missav-card-group-plan.ts` 的纯函数生成，本文件只负责结构与语义属性。
 */
import { jsxToString } from '@platform/ui/jsx-to-string';

/** 叠层图标（折叠态 / 筛选栈内联开关共用）：12×12 线性 SVG。 */
function StackLayersIcon() {
    return (
        <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            focusable="false"
        >
            <path d="m12 3 9 5-9 5-9-5 9-5Z" />
            <path d="m3 13 9 5 9-5" />
        </svg>
    );
}

/** 收起图标（展开态）：12×12 线性 SVG。 */
function CollapseIcon() {
    return (
        <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            focusable="false"
        >
            <path d="m18 15-6-6-6 6" />
        </svg>
    );
}

/** 单组展开/收起按钮属性。 */
export interface MissavGroupToggleProps {
    /** 分组稳定 ID（写入 `data-jhs-group-id`，供事件委托定位）。 */
    groupId: string;
    /** 按钮可见文案（折叠态 `+2`，展开态 `收起`）。 */
    label: string;
    /** 组内其他版本数量（供 aria-label 用）。 */
    count: number;
    /** 悬停说明（列出折叠成员的版本标签）。 */
    title: string;
    /** 当前是否已展开。 */
    expanded: boolean;
}

/** 渲染主卡封面左上角的展开/收起胶囊。 */
export function MissavGroupToggle({
    groupId,
    label,
    count,
    title,
    expanded
}: MissavGroupToggleProps) {
    return (
        <button
            type="button"
            className="jhs-missav-group-toggle"
            data-jhs-group-id={groupId}
            aria-expanded={expanded ? 'true' : 'false'}
            aria-label={`${expanded ? '收起' : '展开'}同番号的 ${count} 个其他版本`}
            title={title}
        >
            {expanded ? <CollapseIcon /> : <StackLayersIcon />}
            <span className="jhs-missav-group-toggle-text">{label}</span>
        </button>
    );
}

/** 展开成员静默角标属性。 */
export interface MissavGroupMemberPillProps {
    /** 角标文案（`2/3`：组内序号 / 组内总数，主卡为 1）。 */
    label: string;
    /** 悬停说明（版本标签，如「中文字幕」）。 */
    title: string;
}

/** 渲染展开成员封面左上角的静默角标（装饰性，不接收点击）。 */
export function MissavGroupMemberPill({ label, title }: MissavGroupMemberPillProps) {
    return (
        <span className="jhs-missav-group-member-pill" aria-hidden="true" title={title}>
            {label}
        </span>
    );
}

/** 筛选栈内联开关属性。 */
export interface MissavGroupInlineToggleProps {
    /** 可见文案（`已折叠 X 组` / `已全部展开`）。 */
    label: string;
    /** 当前是否处于折叠（开启）态。 */
    collapsed: boolean;
    /** 变更签名（`1:3`），插件据此判断是否需要重绘。 */
    signature: string;
}

/** 渲染筛选栈末尾的无框静默文字开关。 */
export function MissavGroupInlineToggle({ label, collapsed, signature }: MissavGroupInlineToggleProps) {
    return (
        <button
            type="button"
            className="jhs-missav-group-inline-toggle"
            aria-pressed={collapsed ? 'true' : 'false'}
            data-signature={signature}
            title={collapsed ? '点击展开同番号的全部版本' : '点击折叠同番号的重复版本'}
        >
            <StackLayersIcon />
            <span className="jhs-missav-group-inline-toggle-text">{label}</span>
        </button>
    );
}

/** 单组按钮 HTML 字符串。 */
export function missavGroupToggleHtml(props: MissavGroupToggleProps): string {
    return jsxToString(<MissavGroupToggle {...props} />);
}

/** 成员静默角标 HTML 字符串。 */
export function missavGroupMemberPillHtml(props: MissavGroupMemberPillProps): string {
    return jsxToString(<MissavGroupMemberPill {...props} />);
}

/** MissAV 收藏心形路径（与 `missav-card-meta.ts` 同源）。 */
const SAVED_HEART_PATH =
    'M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z';

/** 组级收藏心形图标（实心 = 含暴露主卡；空心描边 = 仅折叠成员已收藏）。 */
function SavedHeartIcon({ dashed }: { dashed: boolean }) {
    if (dashed) {
        return (
            <svg
                className="jhs-missav-saved-icon"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linejoin="round"
                aria-hidden="true"
                focusable="false"
            >
                <path d={SAVED_HEART_PATH} />
            </svg>
        );
    }
    return (
        <svg
            className="jhs-missav-saved-icon"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
            focusable="false"
        >
            <path fill-rule="evenodd" d={SAVED_HEART_PATH} clip-rule="evenodd" />
        </svg>
    );
}

/** 折叠态组级 MissAV 收藏聚合徽标属性。 */
export interface MissavGroupSavedBadgeProps {
    /** 是否虚线模式（组内有收藏但不含暴露主卡）。 */
    dashed: boolean;
    /** 数量后缀（`×2` / `×3`，单收藏时为空串）。 */
    countLabel: string;
    /** 悬停说明（列出组内已收藏的版本）。 */
    title: string;
    /** 读屏标签。 */
    ariaLabel: string;
}

/** 渲染折叠态主卡底部的组级 MissAV 收藏聚合徽标。 */
export function MissavGroupSavedBadge({
    dashed,
    countLabel,
    title,
    ariaLabel
}: MissavGroupSavedBadgeProps) {
    const className = dashed
        ? 'jhs-missav-saved-badge jhs-missav-group-saved-badge is-dashed'
        : 'jhs-missav-saved-badge jhs-missav-group-saved-badge';
    return (
        <span
            className={className}
            data-jhs-group-saved-state={dashed ? 'dashed' : 'solid'}
            title={title}
            aria-label={ariaLabel}
        >
            <SavedHeartIcon dashed={dashed} />
            <span>MissAV</span>
            {countLabel ? <span className="jhs-missav-group-saved-count">{countLabel}</span> : null}
        </span>
    );
}

/** 筛选栈内联开关 HTML 字符串。 */
export function missavGroupInlineToggleHtml(props: MissavGroupInlineToggleProps): string {
    return jsxToString(<MissavGroupInlineToggle {...props} />);
}

/** 折叠态组级 MissAV 收藏聚合徽标 HTML 字符串。 */
export function missavGroupSavedBadgeHtml(props: MissavGroupSavedBadgeProps): string {
    return jsxToString(<MissavGroupSavedBadge {...props} />);
}