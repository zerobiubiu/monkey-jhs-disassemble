/**
 * MissAV 同番号卡片分组纯逻辑（分组 / 标题归一化 / 版本优先级 / 选主卡）。
 *
 * 分组判定必须**双校验**：番号相同且标题兼容，缺一不可 —— 只用番号会把
 * 「同番号但不同作品」的卡片错误折叠（例如同一编号的多部纪录片），只用标题
 * 则会把不同番号的同名作品合并。
 *
 * 本模块只读取 DOM 与纯计算，不做任何写入（折叠属性、DOM 迁移、按钮渲染
 * 全部由 `missav-card-group-plugin.ts` 负责），便于单测直接驱动。
 *
 * 依赖约束：仅允许 `@kernel/*`、`@platform/*`，严禁 import 任何 `@plugins/*`。
 */

import {
    extractMissavCardIdentity,
    getMissavGridCell,
    hasMissavFilterHidden,
    isMissavPlaceholderCard
} from '@platform/site/missav-grid-cell';

/** 版本优先级：2 = 中文字幕，1 = 蓝标变体，0 = 普通版。 */
export type MissavCardVariantPriority = 0 | 1 | 2;

/** 版本识别结果（优先级 + 展示文案）。 */
export interface MissavCardVariant {
    priority: MissavCardVariantPriority;
    label: string;
}

/** 参与分组的单张卡片。 */
export interface MissavCardGroupMember {
    /** 卡片本体（`.thumbnail.group`）。 */
    card: HTMLElement;
    /** 显隐裁决单元（可能是包装 DIV，也可能是卡片自身）。 */
    cell: HTMLElement;
    slug: string;
    carNum: string;
    /** 归一化标题（用于双校验与分组 ID）。 */
    title: string;
    priority: MissavCardVariantPriority;
    label: string;
    /** 网格内 DOM 原序（选主卡的次排序键）。 */
    order: number;
}

/** 一个可折叠的同番号分组。 */
export interface MissavCardGroupPlan {
    /** 分组稳定 ID（番号 + 归一化标题），供展开态记忆与按钮 data 属性使用。 */
    id: string;
    /** 归属网格。 */
    grid: HTMLElement;
    carNum: string;
    title: string;
    /** 主卡（版本优先级最高、DOM 最靠前的可用卡片）。 */
    lead: MissavCardGroupMember;
    /** 需要折叠的成员（不含主卡，不含被筛选隐藏的卡片）。 */
    members: MissavCardGroupMember[];
}

/** 需要从标题中剔除的标记词（含中英文与常见清晰度/来源标记）。 */
const MARKER_WORDS = [
    '中文字幕',
    '英文字幕',
    'chinese subtitle',
    'english subtitle',
    '4k',
    'hd',
    'uncensored',
    'leak'
] as const;

/** 成对空括号（标记词被剔除后残留的空括号一并去掉）。 */
const EMPTY_BRACKETS = /\(\s*\)|\[\s*\]|【\s*】|〔\s*〕|（）|［\s*］/g;

/** 正则元字符转义。 */
function escapeRegex(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 番号前缀模式：忽略大小写，`-` / `_` / 空白可互换。 */
function carNumPrefixPattern(carNum: string): RegExp | null {
    const parts = carNum
        .toLowerCase()
        .split(/[-_\s]+/)
        .filter(Boolean);
    if (parts.length === 0) return null;
    const body = parts.map(escapeRegex).join('[-_\\s]*');
    return new RegExp(`^[-_\\s]*${body}[-_\\s]*`, 'i');
}

/** 标记词模式：ASCII 标记加字母/数字边界，避免误伤 `hdxxx` 这类单词内部片段。 */
function markerPattern(word: string): RegExp {
    const body = word
        .split(/\s+/)
        .filter(Boolean)
        .map(escapeRegex)
        .join('[-_\\s]*');
    return new RegExp(`(?<![a-z0-9])${body}(?![a-z0-9])`, 'gi');
}

/**
 * 归一化卡片标题：去番号前缀 → 去版本标记词 → 去空括号与标点 → 仅留字母/数字/CJK。
 *
 * 归一化后同一作品的不同版本（字幕词、4K、截断省略号差异）应得到相同或前缀兼容的字符串。
 *
 * @param rawTitle 卡片标题原文（`.my-2 a` 文本或封面 alt）
 * @param carNum 标准番号（用于剔除标题开头重复的番号）
 * @returns 归一化标题；无有效内容时返回空串
 */
export function normalizeMissavCardTitle(rawTitle: string, carNum: string): string {
    let text = (rawTitle || '').normalize('NFKC').trim().toLowerCase();
    if (!text) return '';
    // 标题常以「【番号】」形式出现：先摘掉开头标点，番号才落在可匹配位置
    text = text.replace(/^[^\p{L}\p{N}]+/u, '');

    const prefix = carNumPrefixPattern(carNum);
    if (prefix) text = text.replace(prefix, '');

    for (const word of MARKER_WORDS) text = text.replace(markerPattern(word), '');

    text = text.replace(EMPTY_BRACKETS, '');
    return text.replace(/[^\p{L}\p{N}]+/gu, '');
}

/** 拆分为字符 2-gram 集合（少于 2 字符时返回单字集合）。 */
function charBigrams(text: string): Set<string> {
    const chars = Array.from(text);
    if (chars.length < 2) return new Set(chars);
    const grams = new Set<string>();
    for (let i = 0; i < chars.length - 1; i++) grams.add(chars[i] + chars[i + 1]);
    return grams;
}

/**
 * 判定两个归一化标题是否属于同一作品。
 *
 * - 任一方为空 → false（未水合时宁可不合并，也不能误合）；
 * - 完全相等 → true；
 * - 互为前缀且较短方长度 >= 6 → true（兼容列表页省略号截断）；
 * - 2-gram Jaccard 相似度 >= 0.72 → true。
 */
export function areTitlesCompatible(a: string, b: string): boolean {
    if (!a || !b) return false;
    if (a === b) return true;
    const shorter = a.length <= b.length ? a : b;
    const longer = shorter === a ? b : a;
    if (shorter.length >= 6 && longer.startsWith(shorter)) return true;

    const setA = charBigrams(a);
    const setB = charBigrams(b);
    if (setA.size === 0 || setB.size === 0) return false;
    let intersection = 0;
    for (const gram of setA) if (setB.has(gram)) intersection++;
    const union = setA.size + setB.size - intersection;
    return union > 0 && intersection / union >= 0.72;
}

/** 元素自身或到 `stop`（含）的任一祖先是否被内联 `style.display: none` 隐藏。 */
function isInlineHidden(el: Element, stop: Element): boolean {
    let current: Element | null = el;
    while (current) {
        if ((current as HTMLElement).style?.display === 'none') return true;
        if (current === stop) break;
        current = current.parentElement;
    }
    return false;
}

/** 仅按精确 slug 后缀判定版本优先级（用于站方角标全量错标时纠偏）。 */
function detectSlugVariantPriority(slug: string): MissavCardVariant {
    const lower = (slug || '').toLowerCase();
    if (lower.includes('-chinese-subtitle')) return { priority: 2, label: '中文字幕' };
    if (lower.includes('-uncensored')) return { priority: 1, label: '蓝标版' };
    return { priority: 0, label: '其他版本' };
}

/**
 * 识别卡片版本优先级。
 *
 * 先看 `div.relative a` 内**可见**的角标 span（排除 Alpine `x-show` 写入的
 * 内联 `display: none`，否则隐藏节点会把普通版误判成中文字幕版）；DOM 无可见
 * 角标时按 slug 后缀兜底。
 *
 * @param card 卡片本体
 * @param slug 卡片 slug
 * @returns 优先级与展示文案（文案优先取 DOM 原始文本，避免硬编码词）
 */
export function detectMissavCardVariantPriority(card: Element, slug: string): MissavCardVariant {
    const spans = Array.from(card.querySelectorAll<HTMLElement>('div.relative a span'));
    let blue: MissavCardVariant | null = null;

    for (const span of spans) {
        const anchor = span.closest('a');
        if (!anchor || isInlineHidden(span, anchor)) continue;
        const text = (span.textContent || '').trim();
        const isRed = span.classList.contains('bg-red-800');
        const isBlue = span.classList.contains('bg-blue-800');
        const isChinese = text.includes('中文字幕') || (isRed && !text.includes('英文字幕'));
        if (isChinese) return { priority: 2, label: text || '中文字幕' };
        if (isBlue && !blue) blue = { priority: 1, label: text || '蓝标版' };
    }

    if (blue) return blue;

    return detectSlugVariantPriority(slug);
}

/** 读取卡片标题原文：优先 `.my-2 a` 文本，回退封面 `img[alt]`。 */
export function readMissavCardTitle(card: Element): string {
    const titleLink = card.querySelector('.my-2 a');
    const titleText = (titleLink?.textContent || '').trim();
    if (titleText) return titleText;
    return (card.querySelector('img[alt]')?.getAttribute('alt') || '').trim();
}

/**
 * 单个网格的分组：同番号内按标题兼容性聚桶，再按可用性选主卡。
 *
 * @param grid 目标网格
 * @param gridIndex 网格序号（并进分组 ID：同页多个网格出现同番号同题卡片时 ID 不得撞车）
 */
function planGridGroups(grid: HTMLElement, gridIndex: number): MissavCardGroupPlan[] {
    const buckets: Array<{ carNum: string; title: string; items: MissavCardGroupMember[] }> = [];
    const cards = Array.from(grid.querySelectorAll<HTMLElement>('.thumbnail.group'));

    cards.forEach((card, order) => {
        if (isMissavPlaceholderCard(card)) return;
        const identity = extractMissavCardIdentity(card);
        if (!identity) return;

        const title = normalizeMissavCardTitle(readMissavCardTitle(card), identity.carNum);
        const variant = detectMissavCardVariantPriority(card, identity.slug);
        const member: MissavCardGroupMember = {
            card,
            cell: getMissavGridCell(card),
            slug: identity.slug,
            carNum: identity.carNum,
            title,
            priority: variant.priority,
            label: variant.label,
            order
        };

        const bucket = buckets.find(
            (item) => item.carNum === identity.carNum && areTitlesCompatible(item.title, title)
        );
        if (bucket) bucket.items.push(member);
        else buckets.push({ carNum: identity.carNum, title, items: [member] });
    });

    const plans: MissavCardGroupPlan[] = [];
    for (const bucket of buckets) {
        const available = bucket.items.filter((member) => !hasMissavFilterHidden(member.cell));
        if (available.length < 2) continue;

        // 站方可能把同组所有卡片都标上红底「中文字幕」（JUQ-963 实测）：
        // 含 `-chinese-subtitle` slug 且非中字 slug 也声称中字、或全组无 `-chinese-subtitle` 却全部 priority=2 时，
        // 改用精确 slug 后缀排序与展示文案，防止普通版因 DOM 靠前抢占主卡。
        const slugVariants = new Map(
            available.map((member) => [member, detectSlugVariantPriority(member.slug)])
        );
        const explicitZhCount = available.filter(
            (member) => (slugVariants.get(member)?.priority ?? 0) === 2
        ).length;
        const nonZhDomClaimed = available.some(
            (member) => member.priority === 2 && (slugVariants.get(member)?.priority ?? 0) < 2
        );
        const useSlugPriority =
            (explicitZhCount > 0 && nonZhDomClaimed) ||
            (explicitZhCount === 0 && available.every((member) => member.priority === 2));

        const ranked = useSlugPriority
            ? available.map((member) => {
                  const fallback = slugVariants.get(member)!;
                  return { ...member, priority: fallback.priority, label: fallback.label };
              })
            : available;

        const sorted = [...ranked].sort(
            (a, b) => b.priority - a.priority || a.order - b.order
        );
        const [lead, ...members] = sorted;
        plans.push({
            id: `${gridIndex}::${lead.carNum}::${bucket.title}`,
            grid,
            carNum: lead.carNum,
            title: bucket.title,
            lead,
            members
        });
    }
    return plans;
}

/**
 * 扫描页面（或给定根）内所有 `div.grid`，产出可折叠分组计划。
 *
 * 每个网格独立分组；无合法身份、Alpine 骨架占位、可用卡片少于 2 张的分组
 * 都不会出现在结果里。
 *
 * @param root 扫描根（默认 document）
 */
export function planMissavCardGroups(root: ParentNode = document): MissavCardGroupPlan[] {
    const grids = Array.from(root.querySelectorAll<HTMLElement>('div.grid'));
    if (root instanceof HTMLElement && root.matches('div.grid')) grids.unshift(root);

    const plans: MissavCardGroupPlan[] = [];
    grids.forEach((grid, index) => plans.push(...planGridGroups(grid, index)));
    return plans;
}

/** 单组展开按钮文案（折叠态 `+N`，展开态 `收起`）。 */
export function formatGroupToggleLabel(count: number, expanded: boolean): string {
    return expanded ? '收起' : `+${count}`;
}

/** 单组展开按钮 title：列出折叠成员的版本标签与 slug。 */
export function formatGroupToggleTitle(members: readonly MissavCardGroupMember[]): string {
    const detail = members.map((member) => `${member.label} ${member.slug}`).join('；');
    return `折叠同组卡片：${detail}`;
}

/** 展开成员的静默角标文案（`2/3` = 组内第 2 个 / 共 3 个版本，主卡记为 1）。 */
export function formatGroupMemberPillLabel(ordinal: number, total: number): string {
    return `${ordinal}/${total}`;
}

/** 筛选栈内联开关文案（折叠态报组数，展开态报全展开）。 */
export function formatGroupInlineLabel(collapsed: boolean, groupCount: number): string {
    return collapsed ? `已折叠 ${groupCount} 组` : '已全部展开';
}

/** 筛选栈内联开关的变更签名（状态 + 组数），供插件判断是否需要重绘。 */
export function formatGroupInlineSignature(collapsed: boolean, groupCount: number): string {
    return `${collapsed ? '1' : '0'}:${groupCount}`;
}

/** 折叠组内 MissAV 原生收藏聚合摘要。 */
export interface MissavGroupSavedSummary {
    /** 组内（含主卡与折叠成员）已收藏视频总数。 */
    totalSaved: number;
    /** 暴露的主卡自身是否已收藏。 */
    leadSaved: boolean;
    /** 是否需要渲染组级聚合徽标（总数 >= 2，或主卡未收藏但折叠成员中有收藏）。 */
    shouldRenderBadge: boolean;
    /** 是否使用虚线模式（有收藏且不含暴露的主卡）。 */
    dashed: boolean;
    /** 数量后缀文案（`>= 2` 时为 `×N`，否则为空串）。 */
    countLabel: string;
    /** 悬停说明文案。 */
    title: string;
    /** 读屏标签文案。 */
    ariaLabel: string;
}

/** 读取单张卡片的 MissAV 原生收藏态（忽略本插件注入的组级聚合徽标）。 */
export function isMissavCardSaved(card: Element): boolean {
    const meta = card.querySelector<HTMLElement>(':scope > .jhs-missav-card-meta');
    if (meta?.dataset.missavSaved === 'yes') return true;
    if (meta?.dataset.missavSaved === 'no') return false;
    return card.querySelector('.jhs-missav-saved-badge:not(.jhs-missav-group-saved-badge)') !== null;
}

/**
 * 计算折叠分组的 MissAV 收藏聚合显示摘要。
 *
 * - 组内无收藏（`totalSaved === 0`）或仅主卡自身已收藏（`leadSaved && totalSaved === 1`）
 *   时 `shouldRenderBadge` 为 `false`，直接保留主卡原生徽标；
 * - 组内多个版本已收藏（`totalSaved >= 2`）时显示 `×N`；
 * - 组内有收藏但不含暴露主卡（`!leadSaved`）时置位 `dashed: true`（虚线模式）。
 */
export function summarizeGroupSaved(plan: MissavCardGroupPlan): MissavGroupSavedSummary {
    const leadSaved = isMissavCardSaved(plan.lead.card);
    const savedMembers = plan.members.filter((member) => isMissavCardSaved(member.card));
    const totalSaved = (leadSaved ? 1 : 0) + savedMembers.length;
    const dashed = totalSaved > 0 && !leadSaved;
    const shouldRenderBadge = totalSaved >= 2 || dashed;
    const countLabel = totalSaved >= 2 ? `×${totalSaved}` : '';

    if (!shouldRenderBadge) {
        return {
            totalSaved,
            leadSaved,
            shouldRenderBadge,
            dashed,
            countLabel,
            title: '',
            ariaLabel: ''
        };
    }

    const savedDetail = [
        ...(leadSaved ? [`当前 ${plan.lead.label} ${plan.lead.slug}`] : []),
        ...savedMembers.map((member) => `${member.label} ${member.slug}`)
    ].join('；');

    const title = dashed
        ? `当前版本未收藏；折叠的 ${totalSaved} 个版本已在 MissAV 收藏（${savedDetail}），展开查看`
        : `组内共 ${totalSaved} 个版本已在 MissAV 收藏（${savedDetail}），展开查看`;
    const ariaLabel = dashed
        ? `折叠的 ${totalSaved} 个版本已在 MissAV 收藏，当前版本未收藏`
        : `组内共 ${totalSaved} 个版本已在 MissAV 收藏`;

    return {
        totalSaved,
        leadSaved,
        shouldRenderBadge,
        dashed,
        countLabel,
        title,
        ariaLabel
    };
}