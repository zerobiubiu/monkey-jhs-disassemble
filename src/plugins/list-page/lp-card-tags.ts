/**
 * 列表卡片番号右侧标签区动态收窄与 `+N` 溢出折叠。
 *
 * 契约约束：
 * - 不删除、不移动 `.tags.has-addons` 内的原生 `.tag` 节点，仅用 `data-jhs-tag-collapsed` 隐藏，
 *   保证 `SiteTagFilterPlugin`（`listNativeTag`）与 `JavdbMissavSavedPlugin` 的采集与更新完整；
 * - 溢出按钮采用 `<button type="button">`（非 `span`），避免被 `listNativeTag` 误收为站点标签，
 *   且天然被 `CARD_INNER_INTERACTIVE_SELECTOR` 放行，点击不打开详情页；
 * - 绝不改动 `.tags.has-addons` 的 `position: static`，避免拦截 `.jhs-lp-batch-item` 包含块；
 * - 全页共享单一浮层 `#jhs-tags-popover`（懒挂载至 `document.body`）与单一 `ResizeObserver`。
 */

import type { TaskSupervisor } from '@platform/runtime/task-supervisor';
import { siteSelector } from '@platform/site/selectors';

/** 卡片隐藏溢出标签使用的属性（仅影响显示，不改变采集语义）。 */
export const TAG_COLLAPSED_ATTR = 'data-jhs-tag-collapsed';
/** 标签区完成一次动态测量后标记，切换为 `overflow: hidden` 杜绝半字裁切。 */
export const TAGS_READY_ATTR = 'data-jhs-tags-ready';
/** 折叠数量按钮类名。 */
export const TAGS_MORE_CLASS = 'jhs-tags-more';
/** 单例浮层 ID（配合 aria-controls）。 */
export const TAGS_POPOVER_ID = 'jhs-tags-popover';
/** MissAV 收藏镜像刷新事件名（与 javdb-missav-saved-render.ts 保持一致，避免跨域依赖）。 */
const MISSAV_SAVED_INDEX_EVENT = 'jhs:missav-saved-index';
const MISSAV_INLINE_TAG_CLASS = 'jhs-javdb-missav-inline-tag';

/** 几何预算常量（与 lp-card.css / lp-card-tags.css 对齐）。 */
const TAG_GAP = 3;
const MIN_MIDDLE_GAP = 5;
const STRONG_SHARE = 0.48;
const STRONG_MIN_W = 48;
const NO_TAG_PLACEHOLDER_MIN = 50;
const MORE_BTN_FALLBACK_W = 22;
const MORE_BTN_WIDE_FALLBACK_W = 28;
const POPOVER_CLOSE_DELAY_MS = 140;
const POPOVER_VIEWPORT_MARGIN = 8;
const POPOVER_OFFSET = 6;

export interface TagCollapseInput {
    innerW: number;
    strongNaturalW: number;
    copyW: number;
    tagWidths: number[];
    moreBtnW?: number;
    moreBtnWideW?: number;
}

export interface TagCollapsePlan {
    strongMaxW: number;
    tagsMaxW: number;
    visibleCount: number;
    hiddenCount: number;
}

/**
 * 纯布局计算：根据首行净宽、番号自然宽、复制按钮宽与各标签视觉顺序宽度，
 * 消除 42%/58% 固定死区并计算可完整显示的标签前缀与折叠数量。
 */
export function computeTagCollapsePlan(input: TagCollapseInput): TagCollapsePlan {
    const innerW = Math.max(0, Math.floor(input.innerW));
    const strongNaturalW = Math.max(0, Math.ceil(input.strongNaturalW));
    const copyW = Math.max(0, Math.ceil(input.copyW));
    const tagWidths = input.tagWidths.map((w) => Math.max(0, Math.ceil(w)));
    const moreBtnW = Math.max(18, Math.ceil(input.moreBtnW ?? MORE_BTN_FALLBACK_W));
    const moreBtnWideW = Math.max(moreBtnW, Math.ceil(input.moreBtnWideW ?? MORE_BTN_WIDE_FALLBACK_W));

    if (tagWidths.length === 0) {
        const strongMaxW = Math.max(STRONG_MIN_W, innerW - copyW - MIN_MIDDLE_GAP - NO_TAG_PLACEHOLDER_MIN);
        const usedStrongW = Math.min(strongNaturalW, strongMaxW);
        const tagsMaxW = Math.max(0, innerW - copyW - MIN_MIDDLE_GAP - usedStrongW);
        return { strongMaxW, tagsMaxW, visibleCount: 0, hiddenCount: 0 };
    }

    const totalTagsW = tagWidths.reduce((sum, w) => sum + w, 0) + (tagWidths.length - 1) * TAG_GAP;
    // 两侧同时放不下时，允许番号占至多 48% 净宽（236px 宽卡约 78px，可完整容纳常见 8-9 字符番号）。
    const strongCapW = Math.max(STRONG_MIN_W, Math.floor(innerW * STRONG_SHARE) - copyW);

    if (strongNaturalW + copyW + MIN_MIDDLE_GAP + totalTagsW <= innerW) {
        const strongMaxW = Math.max(strongCapW, strongNaturalW);
        const tagsMaxW = Math.max(0, innerW - copyW - MIN_MIDDLE_GAP - strongNaturalW);
        return {
            strongMaxW,
            tagsMaxW,
            visibleCount: tagWidths.length,
            hiddenCount: 0
        };
    }

    const strongMaxW = strongCapW;
    const usedStrongW = Math.min(strongNaturalW, strongMaxW);
    const tagsMaxW = Math.max(0, innerW - copyW - MIN_MIDDLE_GAP - usedStrongW);

    if (totalTagsW <= tagsMaxW) {
        const reclaimedStrongMaxW = Math.max(strongMaxW, innerW - copyW - MIN_MIDDLE_GAP - totalTagsW);
        const reclaimedUsedStrongW = Math.min(strongNaturalW, reclaimedStrongMaxW);
        return {
            strongMaxW: reclaimedStrongMaxW,
            tagsMaxW: Math.max(totalTagsW, innerW - copyW - MIN_MIDDLE_GAP - reclaimedUsedStrongW),
            visibleCount: tagWidths.length,
            hiddenCount: 0
        };
    }

    let prefixW = 0;
    let chosenPrefixW = 0;
    let bestVisible = 0;
    for (let i = 0; i < tagWidths.length - 1; i++) {
        prefixW += tagWidths[i] + (i > 0 ? TAG_GAP : 0);
        const hidden = tagWidths.length - (i + 1);
        const btnW = hidden >= 10 ? moreBtnWideW : moreBtnW;
        if (prefixW + TAG_GAP + btnW <= tagsMaxW) {
            bestVisible = i + 1;
            chosenPrefixW = prefixW;
        } else {
            break;
        }
    }

    const hiddenCount = tagWidths.length - bestVisible;
    const moreW = hiddenCount >= 10 ? moreBtnWideW : moreBtnW;
    const actualTagsW = bestVisible === 0 ? moreW : chosenPrefixW + TAG_GAP + moreW;
    // 折叠后若标签区仍有未用余量，回补给番号上限（避免「ATID...     [+3]」式的无意义留白）。
    const finalStrongMaxW = Math.max(strongMaxW, innerW - copyW - MIN_MIDDLE_GAP - actualTagsW);
    const finalUsedStrongW = Math.min(strongNaturalW, finalStrongMaxW);
    const finalTagsMaxW = Math.max(actualTagsW, innerW - copyW - MIN_MIDDLE_GAP - finalUsedStrongW);

    return {
        strongMaxW: finalStrongMaxW,
        tagsMaxW: finalTagsMaxW,
        visibleCount: bestVisible,
        hiddenCount
    };
}

interface CardRecord {
    box: HTMLElement;
    titleEl: HTMLElement;
    strongEl: HTMLElement;
    copyBtn: HTMLElement | null;
    tagsEl: HTMLElement;
    orderedTags: HTMLElement[];
    signature: string;
    innerW: number;
    strongNaturalW: number;
    copyW: number;
    tagWidths: number[];
}

interface MoreButtonMeta {
    tagsEl: HTMLElement;
}

const cardSignatures = new WeakMap<Element, string>();
const moreButtonMeta = new WeakMap<HTMLButtonElement, MoreButtonMeta>();

let activeSupervisor: TaskSupervisor | null = null;
let resizeObserver: ResizeObserver | null = null;
let observedContainers = new WeakSet<Element>();
let observedWidths = new WeakMap<Element, number>();
let scheduledRaf = 0;

let popoverEl: HTMLElement | null = null;
let activeMoreBtn: HTMLButtonElement | null = null;
let popoverPinned = false;
let closeTimer = 0;

const CHINESE_TAG_RE = /中字|中文|字幕/;
const NO_CHINESE_TAG_RE = /[無无](?:字幕|中字|中文)/;
const MAGNET_TAG_RE = /磁[鏈链]/;
const NO_MAGNET_TAG_RE = /[無无]磁[鏈链]/;

/**
 * 卡片标签展示与折叠优先级（越小越靠前，超出时优先保留）：
 * 0 = MissAV 内联收藏标签；
 * 1 = 中文 / 中字 / 字幕（含「含中字磁鏈」，排除「無字幕/无中字」）；
 * 2 = 含磁链 / 含磁鏈 / 含LTX磁鏈 等（排除「无磁链/無磁鏈」）；
 * 3 = 其余标签（保持原始 DOM 相对顺序）。
 */
export function getTagDisplayPriority(el: Element): number {
    if (el.classList.contains(MISSAV_INLINE_TAG_CLASS)) return 0;
    const text = el.textContent?.trim() ?? '';
    if (CHINESE_TAG_RE.test(text) && !NO_CHINESE_TAG_RE.test(text)) return 1;
    if (MAGNET_TAG_RE.test(text) && !NO_MAGNET_TAG_RE.test(text)) return 2;
    return 3;
}

/** 按优先级稳定排序标签元素（同优先级保留原 DOM 顺序）。 */
export function sortTagsByPriority(tags: HTMLElement[]): HTMLElement[] {
    return tags
        .map((el, idx) => ({ el, idx, priority: getTagDisplayPriority(el) }))
        .sort((a, b) => a.priority - b.priority || a.idx - b.idx)
        .map((entry) => entry.el);
}

/** 按展示优先级排列 `.tag` 子元素（不改动 DOM 顺序，仅通过 flex `order` 生效）。 */
function getOrderedTags(tagsEl: HTMLElement): HTMLElement[] {
    const tags: HTMLElement[] = [];
    for (const child of Array.from(tagsEl.children)) {
        if (child instanceof HTMLElement && child.classList.contains('tag')) {
            tags.push(child);
        }
    }
    return sortTagsByPriority(tags);
}

/** 测量 `+N` 按钮真实宽度（仅在当次批次确有需要时挂载一次离屏探测节点并复用）。 */
function measureMoreButtonWidths(): { single: number; wide: number } {
    if (!document.body) {
        return { single: MORE_BTN_FALLBACK_W, wide: MORE_BTN_WIDE_FALLBACK_W };
    }
    const probe = document.createElement('button');
    probe.type = 'button';
    probe.className = TAGS_MORE_CLASS;
    probe.style.position = 'fixed';
    probe.style.left = '-9999px';
    probe.style.top = '0';
    probe.style.visibility = 'hidden';
    probe.style.pointerEvents = 'none';
    probe.textContent = '+8';
    document.body.appendChild(probe);
    const single = Math.ceil(probe.getBoundingClientRect().width) || MORE_BTN_FALLBACK_W;
    probe.textContent = '+18';
    const wide = Math.ceil(probe.getBoundingClientRect().width) || MORE_BTN_WIDE_FALLBACK_W;
    probe.remove();
    return { single, wide };
}

/** 获取或创建单例全部标签浮层。 */
function ensurePopover(): HTMLElement {
    if (popoverEl && popoverEl.isConnected) return popoverEl;
    const el = document.createElement('div');
    el.id = TAGS_POPOVER_ID;
    el.className = 'jhs-tags-popover';
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', '全部标签');
    el.hidden = true;
    el.addEventListener('pointerenter', cancelCloseTimer);
    el.addEventListener('pointerleave', () => {
        if (!popoverPinned) scheduleClosePopover();
    });
    el.addEventListener('focusout', () => {
        window.setTimeout(() => {
            if (!activeMoreBtn || !popoverEl) return;
            const active = document.activeElement;
            if (active === activeMoreBtn || popoverEl.contains(active)) return;
            closePopover();
        }, 0);
    });
    document.body.appendChild(el);
    popoverEl = el;
    return el;
}

function cancelCloseTimer(): void {
    if (closeTimer) {
        window.clearTimeout(closeTimer);
        closeTimer = 0;
    }
}

function scheduleClosePopover(): void {
    cancelCloseTimer();
    closeTimer = window.setTimeout(() => {
        closeTimer = 0;
        closePopover();
    }, POPOVER_CLOSE_DELAY_MS);
}

function closePopover(restoreFocus = false): void {
    cancelCloseTimer();
    const prevBtn = activeMoreBtn;
    activeMoreBtn = null;
    popoverPinned = false;
    if (prevBtn) {
        prevBtn.setAttribute('aria-expanded', 'false');
        prevBtn.removeAttribute('aria-controls');
    }
    if (popoverEl) {
        popoverEl.hidden = true;
        popoverEl.replaceChildren();
    }
    if (restoreFocus && prevBtn?.isConnected) {
        prevBtn.focus();
    }
}

/** 用目标卡片的实时标签（按视觉顺序）填充并定位浮层。 */
function openPopover(btn: HTMLButtonElement, pin: boolean): void {
    const meta = moreButtonMeta.get(btn);
    if (!meta || !meta.tagsEl.isConnected) return;
    cancelCloseTimer();

    if (activeMoreBtn && activeMoreBtn !== btn) {
        activeMoreBtn.setAttribute('aria-expanded', 'false');
        activeMoreBtn.removeAttribute('aria-controls');
    }
    activeMoreBtn = btn;
    popoverPinned = pin;

    const pop = ensurePopover();
    const orderedTags = getOrderedTags(meta.tagsEl);
    const fragment = document.createDocumentFragment();
    orderedTags.forEach((orig, idx) => {
        const isMissav = orig.classList.contains(MISSAV_INLINE_TAG_CLASS);
        const chip = document.createElement(isMissav ? 'button' : 'span');
        chip.className = orig.className;
        chip.style.order = String(idx);
        chip.textContent = orig.textContent ?? '';
        if (isMissav) {
            (chip as HTMLButtonElement).type = 'button';
            chip.classList.add('jhs-tags-popover-missav');
            const title = orig.getAttribute('title') || '打开 MissAV';
            chip.setAttribute('title', title);
            chip.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                closePopover();
                if (orig.isConnected) orig.click();
            });
        }
        fragment.appendChild(chip);
    });
    pop.replaceChildren(fragment);

    // 先以隐藏态挂载测量实际尺寸，再按视口边界上下/左右贴合翻转。
    pop.style.visibility = 'hidden';
    pop.hidden = false;
    const anchor = btn.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = anchor.right - popRect.width;
    left = Math.max(POPOVER_VIEWPORT_MARGIN, Math.min(left, vw - popRect.width - POPOVER_VIEWPORT_MARGIN));

    let top = anchor.bottom + POPOVER_OFFSET;
    if (top + popRect.height > vh - POPOVER_VIEWPORT_MARGIN) {
        const aboveTop = anchor.top - popRect.height - POPOVER_OFFSET;
        top = aboveTop >= POPOVER_VIEWPORT_MARGIN
            ? aboveTop
            : Math.max(POPOVER_VIEWPORT_MARGIN, vh - popRect.height - POPOVER_VIEWPORT_MARGIN);
    }

    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
    pop.style.visibility = '';

    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-controls', TAGS_POPOVER_ID);
}

/** 构造卡片内 `+N` 按钮（幂等绑定交互监听）。 */
function ensureMoreButton(tagsEl: HTMLElement): HTMLButtonElement {
    const existing = tagsEl.querySelector<HTMLButtonElement>(`:scope > button.${TAGS_MORE_CLASS}`);
    if (existing) return existing;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = TAGS_MORE_CLASS;
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('pointerenter', () => {
        openPopover(btn, popoverPinned && activeMoreBtn === btn);
    });
    btn.addEventListener('pointerleave', () => {
        if (!popoverPinned && activeMoreBtn === btn) {
            scheduleClosePopover();
        }
    });
    btn.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (activeMoreBtn === btn && popoverPinned) {
            closePopover();
        } else {
            openPopover(btn, true);
        }
    });
    btn.addEventListener('focusin', () => {
        if (btn.matches(':focus-visible')) {
            openPopover(btn, false);
        }
    });
    btn.addEventListener('focusout', () => {
        window.setTimeout(() => {
            if (activeMoreBtn !== btn) return;
            const active = document.activeElement;
            if (active === btn || popoverEl?.contains(active)) return;
            if (!popoverPinned) closePopover();
        }, 0);
    });
    tagsEl.appendChild(btn);
    return btn;
}

const LIST_CONTAINER_SELECTOR = () => `${siteSelector('list')}, ${siteSelector('weeklyRecommend')}`;

/** 观察列表容器尺寸变化（单实例 ResizeObserver 复用，不按卡片创建观察器）。 */
function observeContainerForItem(item: Element): void {
    if (!resizeObserver) return;
    const container = item.closest(LIST_CONTAINER_SELECTOR());
    if (container && !observedContainers.has(container)) {
        observedContainers.add(container);
        resizeObserver.observe(container);
    }
}

/**
 * 批量测量并折叠指定卡片的番号右侧标签区（三阶段：批量准备 → 批量读取 → 批量写入，避免布局抖动）。
 */
export function collapseCardTags(rootOrItems: Iterable<Element>, force = false): void {
    const dirty: CardRecord[] = [];
    let titlePadX = -1;

    // 阶段 1：筛选可见且签名变化（或强制重算）的卡片，并仅对这些卡片解除限制以便测量真实宽度。
    for (const item of rootOrItems) {
        observeContainerForItem(item);
        const box = item.querySelector<HTMLElement>(':scope > a.box');
        if (!box) continue;
        const titleEl = box.querySelector<HTMLElement>(`:scope > ${siteSelector('listTitle')}`);
        const strongEl = titleEl?.querySelector<HTMLElement>(':scope > strong');
        const tagsEl = box.querySelector<HTMLElement>(`:scope > ${siteSelector('listTags')}`);
        if (!titleEl || !strongEl || !tagsEl) continue;

        const rawWidth = titleEl.clientWidth;
        if (rawWidth <= 0) continue; // 隐藏卡片延后至可见时重算
        if (titlePadX < 0) {
            const cs = getComputedStyle(titleEl);
            titlePadX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
        }
        const innerW = Math.floor(rawWidth - titlePadX);
        if (innerW <= 0) continue;

        const copyBtn = titleEl.querySelector<HTMLElement>(':scope > .jhs-copy-carnum-btn');
        const orderedTags = getOrderedTags(tagsEl);
        const strongText = strongEl.textContent?.trim() ?? '';
        const tagSig = orderedTags.map((el) => `${el.classList.contains(MISSAV_INLINE_TAG_CLASS) ? 'M' : 'N'}:${el.textContent?.trim() ?? ''}`).join('|');
        const signature = `${innerW}|${copyBtn ? 1 : 0}|${strongText}|${tagSig}`;
        if (!force && cardSignatures.get(box) === signature) continue;

        // 仅在需要重算时临时放开宽度与折叠态，为阶段 2 提供准确自然宽。
        box.style.setProperty('--jhs-strong-max-w', 'none');
        for (const tag of orderedTags) {
            tag.removeAttribute(TAG_COLLAPSED_ATTR);
        }
        const existingMore = tagsEl.querySelector<HTMLButtonElement>(`:scope > button.${TAGS_MORE_CLASS}`);
        if (existingMore) {
            existingMore.hidden = true;
        }

        dirty.push({
            box,
            titleEl,
            strongEl,
            copyBtn,
            tagsEl,
            orderedTags,
            signature,
            innerW,
            strongNaturalW: 0,
            copyW: 0,
            tagWidths: []
        });
    }

    if (dirty.length === 0) return;

    // 阶段 2：集中读取所有几何尺寸（期间零写入，彻底消除 forced reflow）。
    const hasTagsCard = dirty.some((rec) => rec.orderedTags.length > 0);
    const moreWidths = hasTagsCard
        ? measureMoreButtonWidths()
        : { single: MORE_BTN_FALLBACK_W, wide: MORE_BTN_WIDE_FALLBACK_W };

    for (const rec of dirty) {
        rec.strongNaturalW = rec.strongEl.getBoundingClientRect().width;
        if (rec.copyBtn) {
            const copyCs = getComputedStyle(rec.copyBtn);
            rec.copyW =
                rec.copyBtn.getBoundingClientRect().width +
                (parseFloat(copyCs.marginLeft) || 0) +
                (parseFloat(copyCs.marginRight) || 0);
        }
        rec.tagWidths = rec.orderedTags.map((tag) => tag.getBoundingClientRect().width);
    }

    // 阶段 3：集中应用布局结果与折叠属性。
    for (const rec of dirty) {
        const plan = computeTagCollapsePlan({
            innerW: rec.innerW,
            strongNaturalW: rec.strongNaturalW,
            copyW: rec.copyW,
            tagWidths: rec.tagWidths,
            moreBtnW: moreWidths.single,
            moreBtnWideW: moreWidths.wide
        });

        rec.box.style.setProperty('--jhs-strong-max-w', `${plan.strongMaxW}px`);
        rec.box.style.setProperty('--jhs-tags-max-w', `${plan.tagsMaxW}px`);
        rec.tagsEl.setAttribute(TAGS_READY_ATTR, 'true');

        let hasCollapsedMissav = false;
        rec.orderedTags.forEach((tag, idx) => {
            tag.style.order = String(idx);
            if (idx >= plan.visibleCount) {
                tag.setAttribute(TAG_COLLAPSED_ATTR, 'true');
                if (tag.classList.contains(MISSAV_INLINE_TAG_CLASS)) {
                    hasCollapsedMissav = true;
                }
            } else {
                tag.removeAttribute(TAG_COLLAPSED_ATTR);
            }
        });

        const existingMore = rec.tagsEl.querySelector<HTMLButtonElement>(`:scope > button.${TAGS_MORE_CLASS}`);
        if (plan.hiddenCount > 0) {
            const btn = existingMore ?? ensureMoreButton(rec.tagsEl);
            btn.hidden = false;
            btn.textContent = `+${plan.hiddenCount}`;
            const label = `展开其余 ${plan.hiddenCount} 个标签（共 ${rec.orderedTags.length} 个）`;
            btn.setAttribute('aria-label', label);
            if (hasCollapsedMissav) {
                btn.setAttribute('data-has-missav', 'true');
            } else {
                btn.removeAttribute('data-has-missav');
            }
            moreButtonMeta.set(btn, { tagsEl: rec.tagsEl });
            // 若浮层正停留在当前按钮上，刷新内容防止展示旧标签。
            if (activeMoreBtn === btn) {
                openPopover(btn, popoverPinned);
            }
        } else if (existingMore) {
            if (activeMoreBtn === existingMore) {
                closePopover();
            }
            existingMore.remove();
        }

        cardSignatures.set(rec.box, rec.signature);
    }
}

function scheduleCollapseAll(force = false): void {
    if (activeSupervisor?.aborted) return;
    if (scheduledRaf) return;
    scheduledRaf = window.requestAnimationFrame(() => {
        scheduledRaf = 0;
        if (activeSupervisor?.aborted) return;
        collapseCardTags(document.querySelectorAll(siteSelector('displayItem')), force);
    });
}

function cleanup(): void {
    if (scheduledRaf) {
        window.cancelAnimationFrame(scheduledRaf);
        scheduledRaf = 0;
    }
    closePopover();
    if (popoverEl) {
        popoverEl.remove();
        popoverEl = null;
    }
    resizeObserver?.disconnect();
    resizeObserver = null;
    observedContainers = new WeakSet<Element>();
    observedWidths = new WeakMap<Element, number>();
    activeSupervisor = null;
}

/**
 * 初始化卡片标签折叠生命周期（ResizeObserver、MissAV 标签刷新、浮层外部关闭与销毁清理）。
 */
export function initCardTagCollapse(supervisor: TaskSupervisor): void {
    if (activeSupervisor === supervisor) {
        scheduleCollapseAll();
        return;
    }
    cleanup();
    activeSupervisor = supervisor;

    if (typeof ResizeObserver === 'function') {
        // 仅在容器宽度变化时重算标签折叠；忽略纵向滚屏/虚拟 paddingTop 引起的纯高度变动
        resizeObserver = new ResizeObserver((entries) => {
            let widthChanged = false;
            for (const entry of entries) {
                const nextW = Math.round(entry.contentRect.width);
                if (observedWidths.get(entry.target) === nextW) continue;
                observedWidths.set(entry.target, nextW);
                widthChanged = true;
            }
            if (widthChanged) scheduleCollapseAll();
        });
        document.querySelectorAll(LIST_CONTAINER_SELECTOR()).forEach((el) => {
            observedContainers.add(el);
            resizeObserver?.observe(el);
        });
    }

    supervisor.addEventListener(window, 'resize', () => {
        closePopover();
        scheduleCollapseAll();
    });
    // scroll 不冒泡，开启 capture 以捕获 #jhs-weekly-recommend-panel 等内部滚动容器。
    supervisor.addEventListener(window, 'scroll', () => closePopover(), { passive: true, capture: true });
    supervisor.addEventListener(document, MISSAV_SAVED_INDEX_EVENT, () => scheduleCollapseAll(true));
    supervisor.addEventListener(document, 'click', (event) => {
        if (!activeMoreBtn) return;
        const target = event.target as Element | null;
        if (target?.closest(`.${TAGS_MORE_CLASS}, #${TAGS_POPOVER_ID}`)) return;
        closePopover();
    });
    supervisor.addEventListener(document, 'keydown', (event) => {
        if ((event as KeyboardEvent).key === 'Escape' && activeMoreBtn) {
            const focusInPopover = !!popoverEl?.contains(document.activeElement);
            closePopover(focusInPopover);
        }
    });
    supervisor.signal.addEventListener('abort', cleanup, { once: true });

    if (typeof document.fonts?.ready?.then === 'function') {
        void document.fonts.ready.then(() => {
            if (!supervisor.aborted) scheduleCollapseAll(true);
        });
    }

    collapseCardTags(document.querySelectorAll(siteSelector('displayItem')));
}
