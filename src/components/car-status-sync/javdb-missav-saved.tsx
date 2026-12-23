/**
 * JavDB 侧 MissAV 原生收藏展示组件（React 函数组件，JSX）。
 *
 * 两处 UI 共用同一套视觉语言（心形图标表态，不只靠颜色）：
 * 1. `JavdbCardMissavSavedBadge` —— 列表卡片（含瀑布流 / 每周推荐浮层）封面左下角心形角标；
 * 2. `JavdbMissavSavedFilterBar` —— 筛选栏（`MissAV:` 两枚三态芯片）；
 * 3. `JavdbDetailMissavSavedRow` —— 详情页信息面板原生 `.panel-block` 收藏状态行。
 *
 * 渲染方式：返回 JSX，`.ts` 侧用同名 `*Html` 辅助函数（内部走 `jsxToString`，
 * 轻量 JSX→HTML 渲染器，不引入 react-dom/server）转字符串后注入 DOM。
 *
 * 配色（WCAG 2.1 AA，亮/暗双主题）：卡片角标为覆盖在封面上的暗色半透明磨砂圆标 +
 * 半透明玫瑰心形，明暗主题共用一套；筛选芯片：亮色深玫瑰字 `#be123c` +
 * 浅玫瑰底 `#fff1f2` + 边框 `#fecdd3`；暗色 `#fecaca` + 玫瑰半透明底/描边。
 */

import type { ChipFilterState } from '@platform/site/filter-chips';
import { jsxToString } from '@platform/ui/jsx-to-string';

/** MissAV 默认站点源（设置项 `missAvUrl` 缺失/非法时回退）。 */
export const DEFAULT_MISSAV_ORIGIN = 'https://missav.ws';
/** 中文字幕变体后缀（最高跳转优先级）。 */
const CHINESE_SUBTITLE_SUFFIX = '-chinese-subtitle';
/** 蓝标无码流出变体后缀（次高优先级）。 */
const UNCENSORED_LEAK_SUFFIX = '-uncensored-leak';
/** 可点击直达时的 `title` 尾注。 */
const LINK_TITLE_SUFFIX = '（点击直达 MissAV 视频页）';

/** 卡片封面心形胶囊 class。 */
export const CARD_BADGE_CLASS = 'jhs-javdb-missav-cover-badge';
/** 卡片封面徽标心形图标 class。 */
export const CARD_ICON_CLASS = 'jhs-javdb-missav-cover-badge-icon';
/** 卡片原生标签栏内联 MissAV 标签 class。 */
export const CARD_INLINE_TAG_CLASS = 'jhs-javdb-missav-inline-tag';
/** 筛选栏芯片 class。 */
export const FILTER_CHIP_CLASS = 'jhs-missav-saved-filter-chip';
/** 详情页信息面板行 class。 */
export const DETAIL_SAVED_ROW_CLASS = 'jhs-detail-missav-saved-row';

/**
 * 组装徽标 `title`（列出全部变体标签与 slug，供悬停溯源）。
 *
 * @param labels 变体可读标签（如「中文字幕」「蓝标变体」「原版」）
 * @param slugs 变体 slug（小写）
 * @returns 如 `MissAV 已收藏：中文字幕、蓝标变体（royd-380-chinese-subtitle、royd-380-uncensored-leak）`
 */
export function buildMissavSavedTitle(labels: readonly string[], slugs: readonly string[]): string {
    if (slugs.length === 0) return 'MissAV 已收藏';
    if (labels.every((label) => label === '原版')) return 'MissAV 已收藏';
    return `MissAV 已收藏：${labels.join('、')}（${slugs.join('、')}）`;
}

/** 单个变体跳转项。 */
export interface MissavSavedVariantLink {
    slug: string;
    label: string;
}

/** 变体显示与跳转优先级：中文字幕 > 蓝标无码流出 > 其他扩展变体 > 原版。 */
function variantPriority(slug: string, slugs: readonly string[]): number {
    if (slug.endsWith(CHINESE_SUBTITLE_SUFFIX)) return 0;
    if (slug.endsWith(UNCENSORED_LEAK_SUFFIX)) return 1;
    const isPrefixOfAnother = slugs.some((other) => other !== slug && other.startsWith(`${slug}-`));
    return isPrefixOfAnother ? 3 : 2;
}

/**
 * 选主跳转变体：中文字幕 > 蓝标无码流出 > 其他带后缀变体 > 普通原版（数组首项）。
 *
 * 「普通原版」是其他更长 slug 的前缀（如 `royd-380` 之于 `royd-380-4k`），
 * 因此非特殊后缀里优先取「不是任何其他 slug 前缀」的那一项。
 *
 * @param slugs 变体 slug 列表
 * @returns 主跳转 slug；空数组返回 `''`
 */
export function pickPrimaryMissavSlug(slugs: readonly string[]): string {
    if (slugs.length === 0) return '';
    return [...slugs].sort((a, b) => variantPriority(a, slugs) - variantPriority(b, slugs))[0];
}

/**
 * 构造 MissAV 视频详情页 URL。
 *
 * @param baseUrl 站点基础地址（设置项 `missAvUrl`；非法/空回退 {@link DEFAULT_MISSAV_ORIGIN}）
 * @param slug 视频 slug
 * @returns `${origin}/cn/${slug}`；`slug` 为空返回 `''`
 */
export function buildMissavVideoUrl(baseUrl: string, slug: string): string {
    if (!slug) return '';
    let origin = DEFAULT_MISSAV_ORIGIN;
    try {
        const parsed = new URL(baseUrl.trim());
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') origin = parsed.origin;
    } catch {
        /* 非法地址回退默认站点 */
    }
    return `${origin}/cn/${encodeURIComponent(slug)}`;
}

/** 组装徽标 `title`（区分是否可点击直达）。 */
function buildBadgeTitle(labels: readonly string[], slugs: readonly string[], primarySlug: string): string {
    const base = buildMissavSavedTitle(labels, slugs);
    return primarySlug ? `${base}${LINK_TITLE_SUFFIX}` : base;
}

/** MissAV 收藏实心心形内联 SVG（路径与 `missav-card-meta.ts` 同源）。 */
export function MissavSavedHeartIcon({ className }: { className: string }) {
    return (
        <svg className={className} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false">
            <path d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" />
        </svg>
    );
}

/** 卡片徽标属性。 */
export interface JavdbCardMissavSavedBadgeProps {
    /** 变体可读标签（缺省为空数组）。 */
    labels?: readonly string[];
    /** 变体 slug（缺省为空数组）。 */
    slugs?: readonly string[];
}

/**
 * 列表卡片 MissAV 收藏心形角标（封面左下角纯图标，无文字/计数）。
 *
 * 低亮度半透明心形静默表态；`title`/`aria-label` 列出全部变体与点击直达提示，
 * 悬停或读屏时仍可完整溯源。
 * 用 `role="link"` 而非真实 `<a>`：外层已有 `<a class="box">`，嵌套链接非法；
 * 点击/Enter/Space 由插件在捕获阶段接管并同步打开 MissAV 视频页。
 */
export function JavdbCardMissavSavedBadge({ labels = [], slugs = [] }: JavdbCardMissavSavedBadgeProps) {
    const primarySlug = pickPrimaryMissavSlug(slugs);
    const title = buildBadgeTitle(labels, slugs, primarySlug);
    return (
        <span
            role="link"
            tabIndex={0}
            className={CARD_BADGE_CLASS}
            data-jhs-missav-saved-badge="1"
            data-missav-slug={primarySlug || undefined}
            title={title}
            aria-label={title}
        >
            <MissavSavedHeartIcon className={CARD_ICON_CLASS} />
            <span className="jhs-javdb-missav-cover-badge-text">MissAV</span>
        </span>
    );
}

/** 与 JavDB 原生 `.tags.has-addons` 并排的 MissAV 收藏内联标签。 */
export function JavdbCardMissavInlineTag({ labels = [], slugs = [] }: JavdbCardMissavSavedBadgeProps) {
    const primarySlug = pickPrimaryMissavSlug(slugs);
    const title = buildBadgeTitle(labels, slugs, primarySlug);
    return (
        <span
            role="link"
            tabIndex={0}
            className={`tag is-danger is-light ${CARD_INLINE_TAG_CLASS}`}
            data-jhs-missav-saved-badge="1"
            data-missav-slug={primarySlug || undefined}
            title={title}
            aria-label={title}
        >
            MissAV
        </span>
    );
}

/** 芯片三态 → class / 属性。 */
function chipStateProps(state: ChipFilterState): {
    className: string;
    filterState?: ChipFilterState;
    ariaPressed: 'true' | 'false' | 'mixed';
} {
    const classes = [FILTER_CHIP_CLASS];
    if (state === 'include') classes.push('active');
    if (state === 'exclude') classes.push('jhs-filter-excluded');
    return {
        className: classes.join(' '),
        filterState: state === 'none' ? undefined : state,
        ariaPressed: state === 'include' ? 'true' : state === 'exclude' ? 'mixed' : 'false'
    };
}

/** 单枚筛选芯片。 */
function SavedFilterChip({
    value,
    label,
    count,
    state
}: {
    value: string;
    label: string;
    count: number;
    state: ChipFilterState;
}) {
    const props = chipStateProps(state);
    return (
        <button
            type="button"
            className={props.className}
            data-value={value}
            data-count={String(count)}
            data-filter-state={props.filterState}
            data-jhs-filter-chip=""
            aria-pressed={props.ariaPressed}
        >
            <span className="jhs-chip-label">{label}</span>{' '}
            <span className="jhs-chip-count">{count}</span>
        </button>
    );
}

/** 第五栏筛选栏属性。 */
export interface JavdbMissavSavedFilterBarProps {
    /** 已收藏卡片数。 */
    savedCount: number;
    /** 未收藏卡片数（含无法解析番号的卡片）。 */
    unsavedCount: number;
    /** 已收藏芯片当前三态。 */
    savedState?: ChipFilterState;
    /** 未收藏芯片当前三态。 */
    unsavedState?: ChipFilterState;
}

/**
 * 第五栏筛选栏骨架：前缀标签 `MissAV:` + 两枚固定芯片（`saved` / `unsaved`）。
 *
 * 三态交互由 `@platform/site/filter-chips` 运行时接管；组件只负责初始状态渲染。
 */
export function JavdbMissavSavedFilterBar({
    savedCount,
    unsavedCount,
    savedState = 'none',
    unsavedState = 'none'
}: JavdbMissavSavedFilterBarProps) {
    return (
        <div className="jhs-missav-saved-filter-bar">
            <span className="jhs-missav-saved-filter-label">MissAV:</span>
            <div className="jhs-missav-saved-filter-chips" role="group" aria-label="MissAV 收藏状态筛选">
                <SavedFilterChip value="unsaved" label="未收藏" count={unsavedCount} state={unsavedState} />
                <SavedFilterChip value="saved" label="已收藏" count={savedCount} state={savedState} />
            </div>
        </div>
    );
}

/** 卡片徽标 HTML（供 `.ts` 侧直接注入）。 */
export function javdbCardMissavSavedBadgeHtml(labels: readonly string[], slugs: readonly string[]): string {
    return jsxToString(<JavdbCardMissavSavedBadge labels={labels} slugs={slugs} />);
}

/** 卡片原生标签栏内联 MissAV 标签 HTML。 */
export function javdbCardMissavInlineTagHtml(labels: readonly string[], slugs: readonly string[]): string {
    return jsxToString(<JavdbCardMissavInlineTag labels={labels} slugs={slugs} />);
}

/** 详情页 MissAV 收藏状态行属性。 */
export interface JavdbDetailMissavSavedRowProps {
    /** 已收藏变体列表（空数组表示快照已就绪但当前影片未收藏）。 */
    variants: readonly MissavSavedVariantLink[];
    /** MissAV 站点基础地址（用于拼接真实跳转链接）。 */
    baseUrl: string;
}

/**
 * 详情页信息面板（`detailMetaPanel`）原生 `.panel-block` 收藏状态行。
 *
 * - 未收藏（快照已就绪）：静默中性文本 `未收藏`；
 * - 单变体已收藏：单枚可点击玫瑰胶囊（`已收藏` 或 `已收藏 | 变体` + `↗`）；
 * - 多变体已收藏：1 枚实心汇总徽标（`已收藏 | ×N`）+ 各变体独立直达链接（避免重复字样）。
 */
export function JavdbDetailMissavSavedRow({
    variants,
    baseUrl
}: JavdbDetailMissavSavedRowProps) {
    const slugs = variants.map((item) => item.slug);
    const ordered = [...variants].sort(
        (a, b) => variantPriority(a.slug, slugs) - variantPriority(b.slug, slugs)
    );
    const isSaved = ordered.length > 0;

    return (
        <div
            className={`panel-block ${DETAIL_SAVED_ROW_CLASS}`}
            data-jhs-missav-saved={isSaved ? 'yes' : 'no'}
        >
            <strong>MissAV:</strong>
            <span className="value jhs-detail-missav-saved-value">
                {!isSaved ? (
                    <span className="jhs-detail-missav-saved-empty">未收藏</span>
                ) : ordered.length === 1 ? (
                    (() => {
                        const single = ordered[0];
                        const href = buildMissavVideoUrl(baseUrl, single.slug);
                        const title = buildBadgeTitle([single.label], [single.slug], single.slug);
                        return (
                            <a
                                className="jhs-detail-missav-saved-link is-single"
                                href={href || undefined}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-missav-slug={single.slug}
                                title={title}
                                aria-label={title}
                            >
                                <MissavSavedHeartIcon className="jhs-detail-missav-saved-icon" />
                                <span>已收藏</span>
                                {single.label !== '原版' ? (
                                    <span className="jhs-detail-missav-saved-variant">
                                        {single.label}
                                    </span>
                                ) : null}
                                <span className="jhs-detail-missav-saved-arrow" aria-hidden="true">
                                    ↗
                                </span>
                            </a>
                        );
                    })()
                ) : (
                    <>
                        <span
                            className="jhs-detail-missav-saved-summary"
                            aria-label={`已在 MissAV 收藏 ${ordered.length} 个版本`}
                        >
                            <MissavSavedHeartIcon className="jhs-detail-missav-saved-icon" />
                            <span>已收藏</span>
                            <span className="jhs-detail-missav-saved-count">{`×${ordered.length}`}</span>
                        </span>
                        {ordered.map((item) => {
                            const href = buildMissavVideoUrl(baseUrl, item.slug);
                            const title = `在 MissAV 打开已收藏版本：${item.label}（${item.slug}）`;
                            return (
                                <a
                                    className="jhs-detail-missav-saved-link"
                                    href={href || undefined}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    data-missav-slug={item.slug}
                                    title={title}
                                    aria-label={title}
                                >
                                    <span>{item.label}</span>
                                    <span
                                        className="jhs-detail-missav-saved-arrow"
                                        aria-hidden="true"
                                    >
                                        ↗
                                    </span>
                                </a>
                            );
                        })}
                    </>
                )}
            </span>
        </div>
    );
}

/** 第五栏筛选栏 HTML。 */
export function javdbMissavSavedFilterBarHtml(props: JavdbMissavSavedFilterBarProps): string {
    return jsxToString(<JavdbMissavSavedFilterBar {...props} />);
}

/** 详情页 MissAV 收藏状态行 HTML。 */
export function javdbDetailMissavSavedRowHtml(props: JavdbDetailMissavSavedRowProps): string {
    return jsxToString(<JavdbDetailMissavSavedRow {...props} />);
}