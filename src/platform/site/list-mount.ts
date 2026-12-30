/**
 * 列表页「过滤/筛选栏」挂载点 —— 站点 DOM 事实的**共享单点**（doc/48、doc/49）。
 *
 * 背景：JavDB 首页/改版页面上 `.tabs.is-boxed` 不一定落在标准层，且可能嵌在影片网格内部。
 * 挂载链与插入方位此前分散在三处（`stf-ui.findMountTarget` + `doBuild` 的 matches 分支、
 * `vlt-filter-bar.buildFilterBar`），一旦各处口径不同就会出现两种坏结果：
 * - 只认结构式 → 命中 0 静默不挂（doc/48）；
 * - 用宽松式回退但插在其后 → 插入点落在卡片网格里，整页布局错乱（doc/49）。
 *
 * 现统一为「挂载点 = 目标元素 + 插入方位」：
 * 1. 演员页标签区 → 之后；
 * 2. 结构式筛选标签栏（既有页面既有位置）→ 之后；
 * 3. **影片列表容器本身 → 之前**（与列表同层兄弟，绝不会落进网格）；
 * 4. 页面容器 → 作为首子元素（`afterbegin`）。
 *
 * 五根筛选栏（状态 / 筛选 / 预加载 / 标签 / MissAV）均作为栈容器的独立直属子行展开，
 * 默认按 `FILTER_BAR_PRIORITY` 排序，并支持通过 `filter-bar-order` 自由垂直拖放与持久化记忆。
 * 全部选择器取自注册表，本模块不持有站点字面量。
 */

import {
    FILTER_BAR_ORDER_STORAGE_KEY,
    FILTER_ROW_KEY_ATTR,
    applyFilterStackOrder,
    bindFilterStackDragReorder,
    loadFilterBarOrder,
    saveFilterBarOrder,
    type FilterBarRowKey
} from '@platform/site/filter-bar-order';
import { bindFilterContainerClear } from '@platform/site/filter-chips';
import { attachFilterShell } from '@platform/site/filter-shell';
import { siteSelector } from '@platform/site/selectors';

export {
    FILTER_BAR_ORDER_STORAGE_KEY,
    FILTER_ROW_KEY_ATTR,
    loadFilterBarOrder,
    saveFilterBarOrder
};

/** 挂载点：目标元素 + 插入方位（`insertAdjacentElement` 的第二参）。 */
export interface ListMountPoint {
    target: Element;
    position: 'beforebegin' | 'afterend' | 'afterbegin';
}

/** 判断元素 a 在文档顺序上是否位于 b 之前（或包含 b，此时插在 a 开头同样高于 b）。 */
function isAboveOrContains(a: Element, b: Element, position: ListMountPoint['position']): boolean {
    if (a === b) return false;
    const rel = a.compareDocumentPosition(b);
    if (position === 'afterbegin') {
        return Boolean(rel & (Node.DOCUMENT_POSITION_FOLLOWING | Node.DOCUMENT_POSITION_CONTAINED_BY));
    }
    return Boolean(rel & Node.DOCUMENT_POSITION_FOLLOWING);
}

/**
 * 寻找过滤/筛选栏的挂载点。
 *
 * 保证挂载结果永远位于 listToolbar（body > section > div > div.toolbar）下方：
 * 导演/片商/番号等页面上 tabsBoxed 可能高于 toolbar，命中此类前置锚点时
 * 自动改挂到位于 toolbar 下方的 .movie-list 之前（无列表时兜底挂在 toolbar 之后）。
 *
 * @param pathname 当前路径（默认读 location，便于测试注入）
 * @returns 挂载点；页面无可用锚点时返回 null（调用方自决，如超时强挂）
 */
export function findListMountPoint(pathname: string = window.location.pathname): ListMountPoint | null {
    const toolbar = document.querySelector(siteSelector('listToolbar'));
    const list = document.querySelector(siteSelector('list'));

    const ensureBelowToolbar = (candidate: ListMountPoint): ListMountPoint => {
        if (!toolbar || !isAboveOrContains(candidate.target, toolbar, candidate.position)) {
            return candidate;
        }
        if (list && !isAboveOrContains(list, toolbar, 'beforebegin')) {
            return { target: list, position: 'beforebegin' };
        }
        return { target: toolbar, position: 'afterend' };
    };

    if (/^\/actors\//.test(pathname)) {
        const actorTags = document.querySelector(siteSelector('actorTags'));
        if (actorTags) return ensureBelowToolbar({ target: actorTags, position: 'afterend' });
    }

    // 1) 结构式筛选标签栏：既有页面（清单/搜索/系列）保持既有位置，但不得高于 toolbar
    const tabsBoxed = document.querySelector(siteSelector('tabsBoxed'));
    if (tabsBoxed) return ensureBelowToolbar({ target: tabsBoxed, position: 'afterend' });

    // 2) 影片列表正上方：插在列表之前 —— 与列表同层，不会成为网格项（首页走这条）
    if (list) return ensureBelowToolbar({ target: list, position: 'beforebegin' });

    // 3) 无列表容器：优先在 toolbar 之后，否则挂到页面容器顶部
    if (toolbar) return { target: toolbar, position: 'afterend' };
    for (const key of ['sectionListInner', 'sectionList'] as const) {
        const container = document.querySelector(siteSelector(key));
        if (container) return { target: container, position: 'afterbegin' };
    }

    return null;
}

/**
 * 按挂载点把筛选栏插入 DOM（单根直插，用于超时兜底等无栈场景）。
 *
 * @param mount 挂载点
 * @param bar 待插入的筛选栏元素
 */
export function applyListMountPoint(mount: ListMountPoint, bar: HTMLElement): void {
    mount.target.insertAdjacentElement(mount.position, bar);
}

/** 筛选栏统一容器（所有列表筛选栏都进这个栈，顺序由排序配置与优先级决定）。 */
export const FILTER_STACK_CLASS = 'jhs-filter-stack';

/**
 * 筛选栏默认显示优先级（**唯一的默认顺序权威**，与异步挂载先后无关）：
 * 状态（含星级）10 → 视频清单 20 → 预加载 30 → 网站标签 40 → MissAV 收藏 50。
 */
export const FILTER_BAR_PRIORITY = {
    status: 10,
    vlt: 20,
    preload: 30,
    siteTag: 40,
    missavSaved: 50
} as const;

/** 默认优先级 → 稳定行键映射（用于五栏统一拖放排序与持久化）。 */
const PRIORITY_TO_ROW_KEY: Readonly<Record<number, FilterBarRowKey>> = {
    [FILTER_BAR_PRIORITY.status]: 'status',
    [FILTER_BAR_PRIORITY.vlt]: 'vlt',
    [FILTER_BAR_PRIORITY.preload]: 'preload',
    [FILTER_BAR_PRIORITY.siteTag]: 'site-tag',
    [FILTER_BAR_PRIORITY.missavSaved]: 'missav-saved'
};

/** 优先级在栈内子元素上的属性名。 */
const STACK_PRIORITY_ATTR = 'data-jhs-filter-priority';

/**
 * 把筛选栏作为独立直属行放进指定栈容器（主列表栈与推荐浮层命名空间范围共用）。
 *
 * 五根标准栏（状态 / 视频清单 / 预加载 / 网站标签 / MissAV 收藏）各自独立成行、
 * 写入稳定行键并启用拖放排序；未知优先级栏按原始 `priority` 插入，互不干扰。
 *
 * @param container 栈容器（`.jhs-filter-stack` 或 `.jhs-weekly-recommend-filters`）
 * @param bar 筛选栏元素
 * @param priority 显示优先级（取值见 `FILTER_BAR_PRIORITY`）
 */
export function placeFilterBar(container: HTMLElement, bar: HTMLElement, priority: number): void {
    bar.setAttribute(STACK_PRIORITY_ATTR, String(priority));

    const rowKey = PRIORITY_TO_ROW_KEY[priority] ?? null;
    if (rowKey) {
        bar.setAttribute(FILTER_ROW_KEY_ATTR, rowKey);
        bar.draggable = true;
    } else {
        bar.removeAttribute(FILTER_ROW_KEY_ATTR);
        bar.draggable = false;
    }

    const next = Array.from(container.children).find(
        (child) => Number(child.getAttribute(STACK_PRIORITY_ATTR) ?? 0) > priority
    );
    container.insertBefore(bar, next ?? null);
    applyFilterStackOrder(container);
}

let mainListCountProvider: (() => { visible: number; total: number }) | null = null;

/** 注入或清除主列表全量计数提供器（供虚拟瀑布流筛选壳层摘要读取全量而非视口 DOM）。 */
export function setMainListCountProvider(
    provider: (() => { visible: number; total: number }) | null
): void {
    mainListCountProvider = provider;
}

/** 统计主列表卡片总数与当前可见数（排除推荐浮层等局部作用域卡片）。 */
export function countMainListItems(): { visible: number; total: number } {
    if (mainListCountProvider) return mainListCountProvider();
    const items = document.querySelectorAll<HTMLElement>(
        `${siteSelector('filterItem')}:not([data-jhs-filter-scope], [data-jhs-filter-scope] *)`
    );
    let visible = 0;
    for (const item of Array.from(items)) {
        if (item.style.display !== 'none') visible++;
    }
    return { visible, total: items.length };
}

/**
 * 取回（必要时创建）筛选栏栈容器，并幂等绑定空白双击清空、五栏垂直拖放排序与方案 A 筛选壳层。
 *
 * 容器挂在 `findListMountPoint()` 给出的位置；页面暂无可用锚点时返回 null
 * （调用方自决：等待锚点 / 超时兜底直挂）。
 *
 * @returns 栈容器或 null
 */
export function ensureFilterStack(): HTMLElement | null {
    const existing = document.querySelector<HTMLElement>(`.${FILTER_STACK_CLASS}`);
    if (existing) {
        bindFilterContainerClear(existing);
        bindFilterStackDragReorder(existing);
        attachFilterShell(existing, {
            theme: 'javdb',
            persistExpanded: true,
            countItems: countMainListItems
        });
        return existing;
    }

    const mount = findListMountPoint();
    if (!mount) return null;

    const stack = document.createElement('div');
    stack.className = FILTER_STACK_CLASS;
    bindFilterContainerClear(stack);
    bindFilterStackDragReorder(stack);
    applyListMountPoint(mount, stack);
    attachFilterShell(stack, {
        theme: 'javdb',
        persistExpanded: true,
        countItems: countMainListItems
    });
    return stack;
}

/**
 * 把筛选栏按排序配置/优先级放进栈容器。
 *
 * @param bar 筛选栏元素
 * @param priority 显示优先级（取值见 `FILTER_BAR_PRIORITY`）
 * @returns 是否入栈成功（无可用锚点时为 false）
 */
export function mountFilterBar(bar: HTMLElement, priority: number): boolean {
    const stack = ensureFilterStack();
    if (!stack) return false;

    placeFilterBar(stack, bar, priority);
    return true;
}

/**
 * 获取或创建列表页左侧常驻操作栏容器（幂等）。
 *
 * 批量选择组、首页推荐入口与「加载全部」按钮共用同一容器，调用方直接挂载，
 * 避免各自先挂 `body` 再轮询停靠产生的闪烁与样式双轨。
 *
 * @param sideClass 侧栏容器类名（取 `@constants/list-page` 的 `BATCH_SIDE_CLASS`）
 * @returns 已挂载在 `document.body` 的侧栏容器
 */
export function ensureSideBarContainer(sideClass: string): HTMLElement {
    let side = document.querySelector<HTMLElement>(`.${sideClass}`);
    if (!side) {
        side = document.createElement('div');
        side.className = sideClass;
        document.body.appendChild(side);
    }
    return side;
}
