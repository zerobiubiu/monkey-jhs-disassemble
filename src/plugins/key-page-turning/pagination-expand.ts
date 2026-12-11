/**
 * JavDB 分页栏增强：省略号补全 + 横向滚动 + 滚轮横向滑动。
 *
 * JavDB 分页栏（导航条内的页码列表）在页码较多时只输出
 * `1 … 5 6 7 … 28` 这类折叠结果，且窄屏下页码换行挤压。本模块把省略号补全为
 * 真实页码、固定单行不换行、并把纵向滚轮映射为横向滚动。
 *
 * 边界约束：
 * - 末尾省略号（`1 2 3 4 5 …`）保留：总页数未知，不猜测。
 * - Top250 页有独立的 5 页逻辑（`handleTop=`），整体跳过。
 * - 居中当前页只用 `scrollLeft` 算术，绝不调用 `scrollIntoView`
 *   （那会连带纵向滚动页面，劫持用户阅读位置）。
 */

import { siteSelector } from '@platform/site/selectors';

/** 单次补全的最大页码间隔；异常畸形页码（如 1 与 999999）不展开。 */
export const MAX_GAP_EXPAND = 2000;

/**
 * 数字页链接的类名 token：从注册表 paginationCurrent 的类名派生，
 * 避免新增站点选择器字面量（check:selectors 棘轮门禁）。
 */
const PAGINATION_LINK_CLASS = siteSelector('paginationCurrent').slice(1).split('.')[0]!;

/** 分页栏 nav 选择器（注册表派生，避免新增站点字面量）。 */
const PAGINATION_NAV_SELECTOR = siteSelector('paginationNav');

/** 分页列表选择器（注册表派生）。 */
const PAGINATION_LIST_SELECTOR = `ul${siteSelector('paginationList')}`;

/** 分页栏类名：增强后的 nav / ul。 */
const NAV_CLASS = 'jhs-pagination-nav';
const SCROLL_CLASS = 'jhs-pagination-scroll';

/** 数字页链接文本：纯正整数。 */
const PAGE_TEXT_RE = /^\d+$/;

/** 溢出状态类名。 */
const OVERFLOW_LEFT_CLASS = 'is-overflow-left';
const OVERFLOW_RIGHT_CLASS = 'is-overflow-right';

/** 单条数字页记录。 */
interface PageItem {
    li: HTMLElement;
    pageNum: number;
    /** 原始 href（可能为空串）。 */
    href: string;
}

/** `expandPaginationList` 的可选上下文（便于单测脱离 `window`）。 */
export interface ExpandOptions {
    /** 当前页面 URL；默认 `window.location.href`。 */
    locationHref?: string;
    /** URL 解析基准；默认取 `locationHref`（保证相对 href `?page=2` 保留当前路径）。 */
    baseOrigin?: string;
}

/** 已绑定滚轮监听的清理函数表：重复 attach 返回同一清理函数。 */
const wheelCleanupMap = new WeakMap<HTMLElement, () => void>();

/**
 * 用模板链接生成指定页码的 href。
 *
 * `new URL` 会完整保留模板上的全部 query 参数（如 `f=all&q=123`、
 * `vft=1&vst=2`），只覆写 `page`。
 *
 * @param templateHref 模板链接（绝对路径 / 相对路径 / 完整 URL 均可）
 * @param pageNum 目标页码
 * @param baseOrigin URL 解析基准（通常为当前页 URL 或站点 origin）
 * @returns 保留 pathname / 其余 query / hash 的相对链接
 */
export function buildPageHref(templateHref: string, pageNum: number, baseOrigin: string): string {
    const url = new URL(templateHref, baseOrigin);
    url.searchParams.set('page', String(pageNum));
    return `${url.pathname}${url.search}${url.hash}`;
}

/** 判断 href 是否带 `page` 查询参数（畸形链接按否处理）。 */
function hasPageParam(href: string, base: string): boolean {
    try {
        return new URL(href, base).searchParams.has('page');
    } catch {
        return false;
    }
}

/** 从 ul 的相邻兄弟节点移除位于两个数字页之间的省略号 li。 */
function removeEllipsisBetween(prevLi: HTMLElement, nextLi: HTMLElement): void {
    let node: Element | null = prevLi.nextElementSibling;
    while (node && node !== nextLi) {
        const following: Element | null = node.nextElementSibling;
        if (node.querySelector(siteSelector('paginationEllipsis'))) node.remove();
        node = following;
    }
}

/** 从 nav 内的上一页/下一页链接取 URL 模板。 */
function templateFromNav(ul: HTMLElement): string {
    const nav = ul.closest('nav') ?? ul.parentElement;
    if (!nav) return '';
    const anchor =
        nav.querySelector<HTMLAnchorElement>(siteSelector('paginationNext')) ??
        nav.querySelector<HTMLAnchorElement>(siteSelector('paginationPrev'));
    return anchor?.getAttribute('href') ?? '';
}

/**
 * 补全分页栏中的省略号。
 *
 * @param ul 分页列表（注册表 paginationList 命中项）
 * @param options 可选的当前 URL / 解析基准（单测注入）
 * @returns 实际插入的页码数；0 表示无需补全或已连续（幂等）
 */
export function expandPaginationList(ul: HTMLElement, options: ExpandOptions = {}): number {
    const locationHref = options.locationHref ?? window.location.href;
    // Top250 专属 5 页逻辑，不参与通用补全。
    if (locationHref.includes('handleTop=')) return 0;
    const base = options.baseOrigin ?? locationHref;

    const items: PageItem[] = [];
    for (const child of Array.from(ul.children)) {
        if (!(child instanceof HTMLElement) || child.tagName !== 'LI') continue;
        // 跳页控件（gemini-jump-page-control、用户页 form.pagination-jump）不属于数字页。
        if (child.id === 'gemini-jump-page-control') continue;
        if (child.querySelector('form')) continue;
        const link = child.querySelector<HTMLAnchorElement>(siteSelector('paginationLink'));
        if (!link) continue;
        const text = (link.textContent ?? '').trim();
        if (!PAGE_TEXT_RE.test(text)) continue;
        const pageNum = Number(text);
        if (pageNum < 1) continue;
        items.push({ li: child, pageNum, href: link.getAttribute('href') ?? '' });
    }

    if (items.length < 2) return 0;

    // URL 模板优先级：带 page= 的数字页 → 任意非空数字页 → 上/下一页 → 当前 URL。
    const withPage = items.find((item) => item.href && hasPageParam(item.href, base));
    const anyHref = items.find((item) => item.href);
    const templateHref =
        withPage?.href || anyHref?.href || templateFromNav(ul) || locationHref;

    let inserted = 0;
    for (let i = 0; i < items.length - 1; i += 1) {
        const prev = items[i]!;
        const next = items[i + 1]!;
        const gap = next.pageNum - prev.pageNum - 1;
        if (gap <= 0 || gap > MAX_GAP_EXPAND) continue;

        removeEllipsisBetween(prev.li, next.li);

        const fragment = ul.ownerDocument.createDocumentFragment();
        for (let pageNum = prev.pageNum + 1; pageNum < next.pageNum; pageNum += 1) {
            const li = ul.ownerDocument.createElement('li');
            const a = ul.ownerDocument.createElement('a');
            a.className = PAGINATION_LINK_CLASS;
            a.href = buildPageHref(templateHref, pageNum, base);
            a.dataset.jhsExpandedPage = '1';
            a.textContent = String(pageNum);
            li.appendChild(a);
            fragment.appendChild(li);
            inserted += 1;
        }
        ul.insertBefore(fragment, next.li);
    }

    return inserted;
}

/**
 * 刷新左右溢出淡出状态类。
 *
 * @param ul 分页列表
 */
export function updateScrollOverflowState(ul: HTMLElement): void {
    const canLeft = ul.scrollLeft > 1;
    const canRight = ul.scrollLeft + ul.clientWidth < ul.scrollWidth - 1;
    ul.classList.toggle(OVERFLOW_LEFT_CLASS, canLeft);
    ul.classList.toggle(OVERFLOW_RIGHT_CLASS, canRight);
}

/**
 * 把当前页水平居中（仅 `scrollLeft` 算术，绝不触碰纵向滚动）。
 *
 * @param ul 分页列表
 */
export function centerCurrentPage(ul: HTMLElement): void {
    if (ul.scrollWidth <= ul.clientWidth) return;
    const current = ul.querySelector<HTMLElement>(siteSelector('paginationCurrent'));
    if (!current) return;
    const max = ul.scrollWidth - ul.clientWidth;
    const target = current.offsetLeft - ul.clientWidth / 2 + current.offsetWidth / 2;
    ul.scrollLeft = Math.max(0, Math.min(target, max));
}

/**
 * 绑定「纵向滚轮 → 横向滚动」与溢出状态刷新。
 *
 * 幂等：同一 ul 重复调用返回已注册的清理函数。`ctrlKey`（浏览器缩放）、
 * 未溢出（保留页面纵向滚动）直接放行。
 *
 * @param ul 分页列表
 * @returns 解绑函数（移除全部监听并允许重新绑定）
 */
export function attachPaginationHorizontalWheel(ul: HTMLElement): () => void {
    const existing = wheelCleanupMap.get(ul);
    if (existing) return existing;

    const onWheel = (event: WheelEvent): void => {
        if (event.ctrlKey) return;
        if (ul.scrollWidth <= ul.clientWidth) return;

        const dominant =
            Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
        if (dominant === 0) return;

        const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? ul.clientWidth : 1;
        const delta = dominant * scale;
        if (delta === 0) return;

        event.preventDefault();
        const max = ul.scrollWidth - ul.clientWidth;
        ul.scrollLeft = Math.max(0, Math.min(ul.scrollLeft + delta, max));
        updateScrollOverflowState(ul);
    };

    const onScroll = (): void => updateScrollOverflowState(ul);
    const onResize = (): void => updateScrollOverflowState(ul);

    ul.addEventListener('wheel', onWheel, { passive: false });
    ul.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    const cleanup = (): void => {
        ul.removeEventListener('wheel', onWheel);
        ul.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onResize);
        wheelCleanupMap.delete(ul);
    };
    wheelCleanupMap.set(ul, cleanup);

    return cleanup;
}

/** 查询 root 下全部 JavDB 分页列表。 */
function findPaginationLists(root: ParentNode): HTMLElement[] {
    return Array.from(
        root.querySelectorAll<HTMLElement>(
            `${PAGINATION_NAV_SELECTOR} > ${PAGINATION_LIST_SELECTOR}`
        )
    );
}

/** 分页列表结构签名：子项数 + 链接数，用于跳过自身补全产生的重复刷新。 */
const paginationSignatures = new WeakMap<HTMLElement, string>();

/** 计算分页列表结构签名。 */
function paginationSignature(ul: HTMLElement): string {
    return `${ul.children.length}:${ul.querySelectorAll('a').length}`;
}

/** 节点本身或其子树是否包含分页栏。 */
function containsPagination(node: Node): boolean {
    if (!(node instanceof Element)) return false;
    if (node.matches(PAGINATION_NAV_SELECTOR) || node.matches(PAGINATION_LIST_SELECTOR)) {
        return true;
    }
    return node.querySelector(`${PAGINATION_NAV_SELECTOR}, ${PAGINATION_LIST_SELECTOR}`) !== null;
}

/**
 * 该次 DOM 变更是否与分页栏有关。
 *
 * 观察器挂在分页栏父容器（无分页栏时退回页面主内容区），瀑布流逐页追加 40 张卡片
 * 也会触发回调；若不过滤，每次追加都会重新读取 scrollWidth/scrollLeft 触发强制布局，
 * 卡片越多单次越贵（500 卡实测约 164ms）。这里只放行分页栏自身的增删改。
 */
function isPaginationMutation(record: MutationRecord): boolean {
    if (record.type !== 'childList') return false;
    const target = record.target;
    if (target instanceof Element && target.closest(PAGINATION_NAV_SELECTOR)) return true;
    for (const node of record.addedNodes) {
        if (containsPagination(node)) return true;
    }
    for (const node of record.removedNodes) {
        if (containsPagination(node)) return true;
    }
    return false;
}

/** 增强单个分页栏，返回解绑函数。 */
function enhanceList(ul: HTMLElement): () => void {
    ul.closest('nav')?.classList.add(NAV_CLASS);
    ul.classList.add(SCROLL_CLASS);
    expandPaginationList(ul);
    centerCurrentPage(ul);
    updateScrollOverflowState(ul);
    paginationSignatures.set(ul, paginationSignature(ul));
    return attachPaginationHorizontalWheel(ul);
}

/**
 * 增强页面内全部 JavDB 分页栏。
 *
 * @param root 查询根节点（默认 document）
 * @returns 汇总清理函数，供插件 `destroy()` 调用
 */
export function enhanceJavdbPagination(root: ParentNode = document): () => void {
    const cleanups: Array<() => void> = [];
    for (const ul of findPaginationLists(root)) cleanups.push(enhanceList(ul));

    return () => {
        for (const cleanup of cleanups) cleanup();
        cleanups.length = 0;
    };
}

/**
 * 持续增强分页栏，直到返回的清理函数被调用。
 *
 * 瀑布流 AutoPagePlugin 会整块替换分页栏 DOM，一次性增强会随之丢失。本函数
 * 观察分页栏父容器（无分页栏时退回页面主内容区），在重入守卫保护下：
 * - 只响应与分页栏有关的 DOM 变更；瀑布流追加卡片不触发重新测量；
 * - 对未带增强类的新分页栏重新执行完整增强；
 * - 对已增强分页栏补全新出现的可展开省略号并刷新左右溢出状态；
 * - 解绑已脱离 DOM 的旧分页栏监听。
 *
 * @param root 查询根节点（默认 document）
 * @returns 断开观察并解绑全部分页栏监听的清理函数
 */
export function observeJavdbPagination(root: ParentNode = document): () => void {
    const attached = new Map<HTMLElement, () => void>();
    let enhancing = false;

    const refresh = (): void => {
        if (enhancing) return;
        enhancing = true;
        try {
            for (const [ul, cleanup] of Array.from(attached)) {
                if (!ul.isConnected) {
                    cleanup();
                    attached.delete(ul);
                }
            }
            for (const ul of findPaginationLists(root)) {
                if (!ul.classList.contains(SCROLL_CLASS)) {
                    attached.get(ul)?.();
                    attached.delete(ul);
                    attached.set(ul, enhanceList(ul));
                    continue;
                }
                // 已增强的列表：仅在结构真的变化（如 JumpPageControl 后挂）时补全并刷新溢出。
                // 补全自身插入的页码不会再次触发整轮测量。
                const signature = paginationSignature(ul);
                if (paginationSignatures.get(ul) === signature) continue;
                expandPaginationList(ul);
                updateScrollOverflowState(ul);
                paginationSignatures.set(ul, paginationSignature(ul));
            }
        } finally {
            enhancing = false;
        }
    };

    // 先完成首轮增强，再开始观察，避免自身插入触发无意义回调。
    refresh();

    const containers = new Set<Element>();
    for (const ul of findPaginationLists(root)) {
        const parent = ul.closest('nav')?.parentElement;
        if (parent) containers.add(parent);
    }
    if (containers.size === 0) {
        const fallback =
            root.querySelector('section > div') ??
            (root instanceof Document ? root.body : root instanceof Element ? root : null);
        if (fallback) containers.add(fallback);
    }

    const observer = new MutationObserver((records) => {
        if (records.some(isPaginationMutation)) refresh();
    });
    for (const container of containers) {
        observer.observe(container, { childList: true, subtree: true });
    }

    return () => {
        observer.disconnect();
        for (const cleanup of attached.values()) cleanup();
        attached.clear();
    };
}