/** 卡片发布日期：日历差用于倒计时，只有色阶在第 8 天封顶。 */
import type { TaskSupervisor } from '@platform/runtime/task-supervisor';
import { siteSelector } from '@platform/site/selectors';

/** 卡片日期元素上的色阶属性（0–8；无效/过去日期不设该属性）。 */
export const PUBLISH_DATE_TONE_ATTR = 'data-jhs-publish-tone';

const DAY_MS = 86400000;
const DATE_TEXT_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?$/;

/** 将日期文本转换为 UTC 日序号；格式不匹配或日期非法返回 null。 */
function toDayNumber(dateText: string): number | null {
    const match = DATE_TEXT_RE.exec(dateText.trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const utc = Date.UTC(year, month - 1, day);
    const date = new Date(utc);
    if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day
    ) {
        return null;
    }
    return utc / DAY_MS;
}

/** 两端都只取日历年月日，避免夏令时切换把一天算成 23 或 25 小时。 */
function localDayNumber(now: Date): number {
    return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS;
}

const META_SELECTOR = `:scope > a > div${siteSelector('listMeta')}`;
const SCORE_VALUE_SELECTOR = `:scope > a > ${siteSelector('listScore')} > .value`;
const DATE_SELECTOR = ':scope > .jhs-publish-date__date';
const COUNTDOWN_SELECTOR = ':scope > .jhs-publish-date__countdown';

/** 真实站点在 .score-stars 后带 `&nbsp; `，首尾去空白保证第二行首字与星级左缘严格对齐。 */
function trimScoreWhitespace(item: Element): void {
    const value = item.querySelector<HTMLElement>(SCORE_VALUE_SELECTOR);
    if (!value) return;
    const textNodes = Array.from(value.childNodes).filter(
        (node): node is Text => node.nodeType === Node.TEXT_NODE
    );
    const nonEmpty = textNodes.filter((node) => (node.textContent ?? '').trim().length > 0);
    const first = nonEmpty[0];
    const last = nonEmpty[nonEmpty.length - 1];
    if (!first || !last) return;
    for (const node of textNodes) {
        let text = node.textContent ?? '';
        if (node === first) text = text.replace(/^[\s\u00a0]+/, '');
        if (node === last) text = text.replace(/[\s\u00a0]+$/, '');
        if (text !== node.textContent) node.textContent = text;
    }
}

/** 双行徽章：上行色点 + 倒计时，下行原日期文本；倒计时由 CSS attr 渲染，不写入 .meta 文本。 */
function ensureBadge(meta: HTMLElement): {
    badge: HTMLElement;
    countdownEl: HTMLElement;
} {
    const child = meta.firstElementChild;
    let badge =
        child instanceof HTMLElement && child.classList.contains('jhs-publish-date') ? child : null;
    if (!badge) {
        badge = document.createElement('span');
        badge.className = 'jhs-publish-date';
        badge.append(...meta.childNodes);
        meta.append(badge);
    }
    let dateEl = badge.querySelector<HTMLElement>(DATE_SELECTOR);
    let countdownEl = badge.querySelector<HTMLElement>(COUNTDOWN_SELECTOR);
    if (!dateEl || !countdownEl) {
        const originalNodes = Array.from(badge.childNodes).filter(
            (node) =>
                !(node instanceof Element) ||
                (!node.classList.contains('jhs-publish-date__date') &&
                    !node.classList.contains('jhs-publish-date__countdown'))
        );
        if (!dateEl) {
            dateEl = document.createElement('span');
            dateEl.className = 'jhs-publish-date__date';
            dateEl.append(...originalNodes);
        }
        if (!countdownEl) {
            countdownEl = document.createElement('span');
            countdownEl.className = 'jhs-publish-date__countdown';
        }
        badge.replaceChildren(countdownEl, dateEl);
    }
    return { badge, countdownEl };
}

/** 还原原始日期节点（过去/无效日期不保留任何包裹或空 span）。 */
function unwrapBadge(meta: HTMLElement, badge: HTMLElement): void {
    const dateEl = badge.querySelector<HTMLElement>(DATE_SELECTOR);
    badge.replaceWith(...(dateEl ? Array.from(dateEl.childNodes) : Array.from(badge.childNodes)));
    if (meta.hasAttribute(PUBLISH_DATE_TONE_ATTR)) meta.removeAttribute(PUBLISH_DATE_TONE_ATTR);
}

function updatePublishDate(item: Element, today: number): void {
    trimScoreWhitespace(item);
    const meta = item.querySelector<HTMLElement>(META_SELECTOR);
    if (!meta) return;

    const day = toDayNumber(meta.textContent);
    const previous = meta.getAttribute(PUBLISH_DATE_TONE_ATTR);
    const child = meta.firstElementChild;
    const existing =
        child instanceof HTMLElement && child.classList.contains('jhs-publish-date') ? child : null;
    if (day === null || day < today) {
        if (previous !== null) meta.removeAttribute(PUBLISH_DATE_TONE_ATTR);
        if (existing) unwrapBadge(meta, existing);
        return;
    }

    const diffDays = day - today;
    const tone = String(Math.min(diffDays, 8));
    const countdown = diffDays === 0 ? '今天' : `+${diffDays}天`;
    if (previous !== tone) meta.setAttribute(PUBLISH_DATE_TONE_ATTR, tone);

    const { badge, countdownEl } = ensureBadge(meta);
    if (badge.dataset.jhsCountdown !== countdown) badge.dataset.jhsCountdown = countdown;
    if (countdownEl.dataset.jhsCountdown !== countdown) countdownEl.dataset.jhsCountdown = countdown;
}

export function applyPublishDateTone(items: Iterable<Element>, now: Date = new Date()): void {
    const today = localDayNumber(now);
    for (const item of items) updatePublishDate(item, today);
}

export function refreshPublishDateTones(now: Date = new Date()): void {
    applyPublishDateTone(document.querySelectorAll(siteSelector('displayItem')), now);
}

/** 仅处理各主列表的新增卡片，不等待异步过滤，也不在「加载全部」期间逐页重扫。 */
export function initPublishDates(supervisor: TaskSupervisor): void {
    const itemSelector = siteSelector('parsedItem');
    const listSelector = siteSelector('list');
    const boundLists = new WeakSet<Element>();
    let mountObserver: MutationObserver | null = null;

    /** 绑定单个主列表：立即处理已存在卡片，再监听后续直接追加的卡片。 */
    function bindList(list: Element): void {
        if (boundLists.has(list)) return;
        boundLists.add(list);
        const today = localDayNumber(new Date());
        list.querySelectorAll<HTMLElement>(`:scope > ${itemSelector}`).forEach((item) => {
            updatePublishDate(item, today);
        });
        supervisor.observe(list, (records) => {
            const day = localDayNumber(new Date());
            for (const record of records) {
                for (const node of record.addedNodes) {
                    if (node instanceof Element && node.matches(itemSelector)) updatePublishDate(node, day);
                }
            }
        }, { childList: true });
    }

    const existingLists = document.querySelectorAll(listSelector);
    if (existingLists.length > 0) {
        existingLists.forEach((list) => bindList(list));
    } else {
        // 首页列表可能晚于 document-idle 才挂载：临时观察 body，出现后立即绑定并停止等待。
        const root = document.body ?? document.documentElement;
        mountObserver = supervisor.observe(root, (records) => {
            let found = false;
            for (const record of records) {
                for (const node of record.addedNodes) {
                    if (!(node instanceof Element)) continue;
                    if (node.matches(listSelector)) {
                        bindList(node);
                        found = true;
                    } else if (node.querySelector(listSelector)) {
                        node.querySelectorAll(listSelector).forEach((list) => bindList(list));
                        found = true;
                    }
                }
            }
            if (found) mountObserver?.disconnect();
        }, { childList: true, subtree: true });
    }

    function scheduleNextDay(): void {
        const now = new Date();
        const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        supervisor.setTimeout(() => {
            refreshPublishDateTones(new Date());
            scheduleNextDay();
        }, midnight.getTime() - now.getTime());
    }
    scheduleNextDay();
}
