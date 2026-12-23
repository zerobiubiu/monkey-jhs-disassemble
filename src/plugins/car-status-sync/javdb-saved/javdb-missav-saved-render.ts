/**
 * JavDB 侧 MissAV 收藏徽标渲染 —— 列表卡片、瀑布流与每周推荐浮层。
 *
 * - 徽标 `.jhs-javdb-missav-cover-badge` 直接挂进封面 `.cover` 内部左下角（心形圆标），
 *   不插入任何额外行，卡片高度与原生卡片完全一致；无 `.cover` 时静默跳过（保留状态标记）；
 * - 挂载前清理旧版独立行 `.jhs-javdb-missav-saved-row` 与旧徽标残留，防止历史页面撑高；
 * - 严禁触碰 `.status-tag`，也不塞进任何其他插件的容器；
 * - `data-jhs-missav-saved` 记录状态，`data-jhs-missav-saved-sig` 记录签名防重复写入
 *   （签名 = 修订号 + 变体 slug 列表），未收藏时移除旧徽标并置 `no`。
 */

import { normalizeCarNum } from '@kernel/car-num';

import { siteSelector } from '@platform/site/selectors';

import {
    DEFAULT_MISSAV_ORIGIN,
    DETAIL_SAVED_ROW_CLASS,
    javdbCardMissavInlineTagHtml,
    javdbCardMissavSavedBadgeHtml,
    javdbDetailMissavSavedRowHtml
} from '@components/car-status-sync/javdb-missav-saved';

import {
    formatMissavVariantLabel,
    lookupMissavSavedSlugs,
    type MissavSavedIndex
} from '@plugins/car-status-sync/missav-saved-protocol';

/** 卡片标记属性：标识是否已在 MissAV 收藏（`yes` / `no`）。 */
export const CARD_SAVED_ATTR = 'data-jhs-missav-saved';
/** 收藏镜像更新后派发（供每周推荐等独立筛选范围刷新）。 */
export const MISSAV_SAVED_INDEX_EVENT = 'jhs:missav-saved-index';

/** 卡片封面徽标 class（胶囊徽标）。 */
export const CARD_BADGE_CLASS = 'jhs-javdb-missav-cover-badge';
/** 卡片封面徽标选择器。 */
export const CARD_BADGE_SELECTOR = `.${CARD_BADGE_CLASS}`;
/** 卡片原生标签栏内联 MissAV 标签 class。 */
export const CARD_INLINE_TAG_CLASS = 'jhs-javdb-missav-inline-tag';
/** 卡片原生标签栏内联标签选择器。 */
export const CARD_INLINE_TAG_SELECTOR = `.${CARD_INLINE_TAG_CLASS}`;
/** 卡片封面徽标身份属性。 */
export const CARD_BADGE_ATTR = 'data-jhs-missav-saved-badge';
/** 旧版独立行 class（仅用于清理历史残留节点）。 */
export const LEGACY_CARD_ROW_CLASS = 'jhs-javdb-missav-saved-row';
/** 旧版独立行选择器。 */
export const LEGACY_CARD_ROW_SELECTOR = `.${LEGACY_CARD_ROW_CLASS}`;
/** 卡片签名属性（防重复 DOM 写入）。 */
export const CARD_SIG_ATTR = 'data-jhs-missav-saved-sig';
/** 详情页收藏状态行选择器。 */
export const DETAIL_SAVED_ROW_SELECTOR = `.${DETAIL_SAVED_ROW_CLASS}`;
/** 详情页收藏状态行签名属性（防重复 DOM 写入）。 */
export const DETAIL_SIG_ATTR = 'data-jhs-missav-saved-sig';

/** 把组件 HTML 解析为单个元素。 */
function parseElement(html: string): HTMLElement | null {
    const template = document.createElement('template');
    template.innerHTML = html.trim();
    return template.content.firstElementChild as HTMLElement | null;
}

/**
 * 取列表卡片番号（标题 `strong` 文本）。
 *
 * @param item 卡片元素
 * @returns 原始番号文本；取不到返回空串
 */
export function getCardCarNum(item: Element): string {
    return item.querySelector(siteSelector('listTitleStrong'))?.textContent?.trim() ?? '';
}

/** 移除卡片内全部旧徽标（含原生标签栏内联标签与旧版独立行）残留。 */
function removeCardNodes(item: Element): void {
    item.querySelectorAll(
        `${CARD_BADGE_SELECTOR}, ${CARD_INLINE_TAG_SELECTOR}, ${LEGACY_CARD_ROW_SELECTOR}`
    ).forEach((node) => {
        const parent = node.parentElement;
        node.remove();
        if (parent?.classList.contains('jhs-status-tags') && parent.children.length === 0) {
            parent.remove();
        }
    });
}

/**
 * 渲染/更新单张卡片的 MissAV 收藏徽标（封面左下角心形圆标）。
 *
 * @param item 卡片元素（`.item`）
 * @param index 当前收藏索引
 */
export function renderCardMissavSaved(item: Element, index: MissavSavedIndex | null): void {
    const rawCarNum = getCardCarNum(item);
    if (!rawCarNum) return;
    const carNum = normalizeCarNum(rawCarNum, 'upper');
    const slugs = lookupMissavSavedSlugs(index, carNum);
    const signature = `${index?.revision ?? 0}|${slugs.join(',')}`;
    const badge = item.querySelector(CARD_BADGE_SELECTOR);
    const legacyRow = item.querySelector(LEGACY_CARD_ROW_SELECTOR);
    // 签名一致、无旧行残留且（无收藏时无残留 / 有收藏时徽标仍在）→ 跳过重复写入。
    if (item.getAttribute(CARD_SIG_ATTR) === signature && !legacyRow && (slugs.length === 0 || badge)) return;

    if (slugs.length === 0) {
        removeCardNodes(item);
        item.setAttribute(CARD_SAVED_ATTR, 'no');
        item.setAttribute(CARD_SIG_ATTR, signature);
        return;
    }

    const cover = item.querySelector(siteSelector('listCover'));
    if (!cover) return;

    const labels = slugs.map((slug) => formatMissavVariantLabel(slug, carNum));
    const node = parseElement(javdbCardMissavSavedBadgeHtml(labels, slugs));
    if (!node) return;

    removeCardNodes(item);
    cover.appendChild(node);
    const inlineTag = parseElement(javdbCardMissavInlineTagHtml(labels, slugs));
    if (inlineTag) {
        const nativeTags = item.querySelector(siteSelector('listTags'));
        if (nativeTags) {
            nativeTags.appendChild(inlineTag);
        } else {
            const box = item.querySelector('a.box') ?? item;
            const fallback = document.createElement('div');
            fallback.className = 'tags has-addons jhs-status-tags';
            fallback.appendChild(inlineTag);
            box.appendChild(fallback);
        }
    }
    item.setAttribute(CARD_SAVED_ATTR, 'yes');
    item.setAttribute(CARD_SIG_ATTR, signature);
}

/**
 * 渲染文档内全部影片卡片（主列表 + 瀑布流 + 每周推荐浮层）。
 *
 * 以「卡片标题存在」为卡片判据，避免误伤站内其他 `.item` 节点。
 *
 * @param index 当前收藏索引
 */
export function renderAllMissavSavedCards(index: MissavSavedIndex | null): void {
    document.querySelectorAll(siteSelector('parsedItem')).forEach((item: Element) => {
        if (!item.querySelector(siteSelector('listTitleStrong'))) return;
        renderCardMissavSaved(item, index);
    });
}

/**
 * 应用最新收藏索引：写筛选数据 → 刷新卡片底部 MissAV 标签 → 广播事件供「标签:」筛选栏同步。
 *
 * MissAV 筛选已并入 JavDB「标签:」行（单标签包含/排除），不再挂载独立第五栏。
 *
 * @param index 最新收藏索引（`null` = 无镜像，清理全部展示）
 */
export function applyMissavSavedIndex(index: MissavSavedIndex | null): void {
    renderAllMissavSavedCards(index);
    document.dispatchEvent(new CustomEvent(MISSAV_SAVED_INDEX_EVENT, { detail: { index } }));
}

/**
 * 读取 JavDB 详情页番号（优先语言无关剪贴板锚点，兼容 zh-TW / zh-CN / en）。
 *
 * @param root 查询根（默认 document）
 */
export function getDetailCarNum(root: ParentNode = document): string {
    const clip = root.querySelector(siteSelector('detailMetaClipboard'));
    const fromClip = clip?.getAttribute('data-clipboard-text')?.trim() ?? '';
    if (fromClip) return fromClip;
    const firstValue = root.querySelector(`${siteSelector('detailMetaFirstBlock')} .value`);
    const fromValue = firstValue?.textContent?.trim() ?? '';
    if (fromValue) return fromValue;
    return root.querySelector(`${siteSelector('detailTitle')} strong`)?.textContent?.trim() ?? '';
}

/**
 * 在 JavDB 详情页信息面板（`detailMetaPanel`）渲染 MissAV 原生收藏状态行（位于评价按钮区上方）。
 *
 * - 快照缺失或未就绪（`index === null || !index.ready`）：移除旧行，不误报「未收藏」；
 * - 快照就绪但未命中：展示静默 `未收藏`；
 * - 命中 1 个或多个变体：展示玫瑰徽标及各变体直达 MissAV 链接；
 * - 不触碰 `#otherSiteBox` 与 `missAvBtn`，避免与外站探测结果色冲突。
 */
export function renderDetailMissavSaved(
    index: MissavSavedIndex | null,
    baseUrl: string = DEFAULT_MISSAV_ORIGIN
): void {
    const panel = document.querySelector<HTMLElement>(siteSelector('detailMetaPanel'));
    if (!panel) return;
    const existing = panel.querySelector<HTMLElement>(DETAIL_SAVED_ROW_SELECTOR);

    if (!index || !index.ready) {
        existing?.remove();
        return;
    }

    const rawCarNum = getDetailCarNum(document);
    if (!rawCarNum) {
        existing?.remove();
        return;
    }
    const carNum = normalizeCarNum(rawCarNum, 'upper');
    if (!carNum) {
        existing?.remove();
        return;
    }

    const slugs = lookupMissavSavedSlugs(index, carNum);
    const signature = `${index.revision}|${baseUrl}|${slugs.join(',')}`;
    if (existing?.getAttribute(DETAIL_SIG_ATTR) === signature) return;

    const variants = slugs.map((slug) => ({
        slug,
        label: formatMissavVariantLabel(slug, carNum)
    }));
    const row = parseElement(javdbDetailMissavSavedRowHtml({ variants, baseUrl }));
    if (!row) return;
    row.setAttribute(DETAIL_SIG_ATTR, signature);

    if (existing) {
        existing.replaceWith(row);
        return;
    }
    const reviewButtons = panel.querySelector(siteSelector('detailReviewButtons'));
    if (reviewButtons) {
        reviewButtons.before(row);
    } else {
        panel.appendChild(row);
    }
}