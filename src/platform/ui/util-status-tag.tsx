/**
 * 状态标签共享配置与工具函数（提取自 list-page-plugin.tsx）。
 *
 * 提供 STATUS_TAG_CONFIG 配置表、位置样式计算、StatusTagHtml 渲染、
 * 以及 DOM 注入辅助函数，供 list-page-plugin 等模块复用。
 */
import {
    BLOCKED_TEXT,
    BLOCK_COLOR,
    FAVORITED_TEXT,
    FAVORITE_COLOR,
    WATCHED_TEXT,
    WATCHED_COLOR
} from '@constants/status';

import { jsxToString } from '@platform/ui/jsx-to-string';

import { StatusTagHtml } from '@platform/ui/status-tag-html';
import type { StatusTagVariant } from '@platform/ui/status-tag-html';

/** 状态标签配置项结构（原顶层 Te 对象的每个条目）。 */
export interface StatusTagConfig {
    text: string;
    color: string;
    reasonType: string;
    isCounted: boolean;
    countKey: string;
}

/**
 * 状态标签配置表（原顶层 Te）。
 * 将原 u/f/b/w/k/S 等单字母文本/颜色常量替换为 ../constants/status 的语义常量。
 */
export const STATUS_TAG_CONFIG: Record<string, StatusTagConfig> = {
    IS_FILTERED: {
        text: BLOCKED_TEXT,
        color: BLOCK_COLOR,
        reasonType: '单番号屏蔽',
        isCounted: true,
        countKey: 'currentPageFilterCount'
    },
    IS_FAVORITE: {
        text: FAVORITED_TEXT,
        color: FAVORITE_COLOR,
        reasonType: '',
        isCounted: true,
        countKey: 'currentPageFavoriteCount'
    },
    IS_HAS_WATCH: {
        text: WATCHED_TEXT,
        color: WATCHED_COLOR,
        reasonType: '',
        isCounted: true,
        countKey: 'currentPageHasWatchCount'
    },
    IS_KEYWORD_FILTER: {
        text: '❌ 关键词屏蔽',
        color: '#de3333',
        reasonType: '',
        isCounted: true,
        countKey: 'currentPageKeywordFilterCount'
    },
    IS_ACTOR_FILTER: {
        text: '♂️ 男演员屏蔽',
        color: '#b22222',
        reasonType: '',
        isCounted: true,
        countKey: 'currentPageActorFilterCount'
    },
    IS_ACTRESS_FILTER: {
        text: '♀️ 女演员屏蔽',
        color: '#cd5c5c',
        reasonType: '',
        isCounted: true,
        countKey: 'currentPageActorFilterCount'
    },
    IS_WAIT_CHECK: {
        text: '',
        color: '',
        reasonType: '',
        isCounted: true,
        countKey: 'currentPageWaitCheckCount'
    }
};

/**
 * 根据 tagPosition 设置值计算状态标签的 CSS 定位片段。
 * @param tagPosition 'rightTop' | 'leftTop'（默认 rightTop）
 * @returns CSS 定位字符串
 */
export function getStatusTagPositionStyle(tagPosition: string): string {
    return tagPosition === 'rightTop' ? 'right: 0; top:5px;' : 'left: 0; top:5px;';
}

/** 双站共用的融合评分徽记类名（JavDB `.status-tag` 与 MissAV `.missav-status-tag` 统一使用）。 */
export const WATCHED_STATUS_SCORE_CLASS = 'jhs-status-score';

/**
 * 归一化已观看评分（0–5 有限整数有效；`undefined` / 非法值表示未知评分，不显示分值）。
 */
export function normalizeWatchedScore(score: unknown): number | undefined {
    if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 5) {
        return undefined;
    }
    return Math.round(score);
}

/**
 * 双站共用：原地将已观看评分融合/更新/清理到状态徽标元素内（JavDB `.status-tag` 与 MissAV `.missav-status-tag` 共用）。
 *
 * - 明确分值 `0..5`：写入 `data-score`、添加 `.is-watched-rated`，并在徽标末尾渲染内嵌 `.jhs-status-score`（`★ N`）；
 * - 未知评分（`undefined`）：移除 `.jhs-status-score` 与 `data-score`，仅保留纯状态文案。
 *
 * @param badge 状态徽标元素
 * @param score 评分值（0–5 或 undefined）
 * @param inlineStyle 是否为无样式表环境写入内联样式（MissAV 侧传 true）
 * @returns 是否发生 DOM 变更
 */
export function applyWatchedScoreToBadge(
    badge: HTMLElement,
    score: unknown,
    inlineStyle = false
): boolean {
    const rating = normalizeWatchedScore(score);
    const existing = badge.querySelector<HTMLElement>(`.${WATCHED_STATUS_SCORE_CLASS}`);
    const nextAttr = rating === undefined ? undefined : String(rating);

    if (rating === undefined) {
        const changed = existing !== null || badge.dataset.score !== undefined;
        existing?.remove();
        delete badge.dataset.score;
        badge.classList.remove('is-watched-rated');
        if (inlineStyle) badge.style.padding = '0 9px';
        return changed;
    }

    if (badge.dataset.score === nextAttr && existing && existing.childElementCount === 2) {
        return false;
    }

    badge.dataset.score = nextAttr;
    badge.classList.add('is-watched-rated');
    const scoreEl = existing ?? document.createElement('span');
    scoreEl.className = WATCHED_STATUS_SCORE_CLASS;
    if (inlineStyle) {
        badge.style.padding = '0 9px';
        badge.style.gap = '0';
        scoreEl.style.cssText =
            'display:inline-flex;align-items:center;gap:2px;margin-left:6px;padding-left:6px;' +
            'border-left:1px solid rgba(255,255,255,0.36);color:#fff;font-size:11px;font-weight:700;line-height:1;';
    }
    scoreEl.textContent = '';
    const icon = document.createElement('span');
    icon.className = 'jhs-rd-icon';
    icon.textContent = '\u2605';
    if (inlineStyle) icon.style.color = '#fef08a';
    const num = document.createElement('span');
    num.className = 'jhs-rd-num';
    num.textContent = String(rating);
    scoreEl.append(icon, num);
    if (!existing) badge.appendChild(scoreEl);
    return true;
}

/**
 * 渲染状态标签 HTML 字符串（双站共用 StatusTagHtml；已观看有明确分值时一步到位输出融合态）。
 * @param variant  模板变体（render / filter）
 * @param text     标签文案
 * @param color    标签背景色
 * @param dataTip  悬停提示
 * @param positionStyle 定位片段
 * @param score    可选：已观看明确分值（0–5）
 * @returns HTML 字符串
 */
export function buildStatusTagHtml(
    variant: StatusTagVariant,
    text: string,
    color: string,
    dataTip: string,
    positionStyle: string,
    score?: number
): string {
    return jsxToString(
        <StatusTagHtml
            variant={variant}
            text={text}
            color={color}
            dataTip={dataTip}
            positionStyle={positionStyle}
            score={score}
        />
    );
}

/**
 * 将状态标签 HTML 注入到 .item 卡片的合适位置。
 * - 含 `.status-tag` 的状态胶囊优先挂入 `.cover`（与 `.jhs-user-rating` 共用封面定位锚点，
 *   确保跨屏幕宽度下精准落位在封面正下方身份栏右侧，且不产生多余的空 `.jhs-status-tags`）；
 * - 其余控件（如批量勾选框）保持原优先级：.tags → .item-tag → .photo-info > span > div → 兜底槽。
 * @param $item  jQuery 化的 .item 元素
 * @param tagHtml 状态标签 HTML 字符串
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- jQuery object, $ is any-typed
export function injectStatusTag($item: any, tagHtml: string): void {
    if (tagHtml.includes('status-tag')) {
        const coverEl = $item.find('.cover');
        if (coverEl.length) {
            coverEl.append(tagHtml);
            return;
        }
    }
    const tagsEl = $item.find('.tags');
    if (tagsEl.length) {
        tagsEl.append(tagHtml);
        return;
    }
    const itemTagEl = $item.find('.item-tag');
    if (itemTagEl.length) {
        itemTagEl.append(tagHtml);
        return;
    }
    const photoTags = $item.find('.photo-info > span > div');
    if (photoTags.length) {
        photoTags.append(tagHtml);
        return;
    }
    // 新版推荐卡片可能没有原生标签槽，创建空挂载点后复用同一标签组件。
    const container = document.createElement('div');
    container.className = 'tags has-addons jhs-status-tags';
    $item.append(container);
    $(container).append(tagHtml);
}
