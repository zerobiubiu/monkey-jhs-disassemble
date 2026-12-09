/**
 * 筛选栏排序权威 —— 五栏独立展开后的垂直顺序、持久化与拖放交互唯一单点。
 *
 * 职责：
 * 1. 类型与归一化：维护五栏（状态 / 筛选 / 预加载 / 标签 / MissAV）单一平面顺序，
 *    自动兼容并迁移旧版 `{ rows, compactSlots }` 紧凑行存储格式，任何损坏值安全回落默认；
 * 2. GM + localStorage 双通道持久化与跨标签页同步；
 * 3. DOM 顺序同步（仅在顺序实际变化时移动节点，零闪烁）；
 * 4. HTML5 垂直拖放交互引擎（`draggable` 挂在筛选栏 `bar` 本身，芯片刷新替换子节点不受影响）。
 *
 * 注意：本模块属于平台层，严禁依赖 `@plugins/*` 或 `@components/*`。
 */

/** 排序配置存储键（GM 与 localStorage 共用）。 */
export const FILTER_BAR_ORDER_STORAGE_KEY = 'jhs_filter_bar_order_v1';

/** 筛选行标识属性（`status` / `vlt` / `preload` / `site-tag` / `missav-saved`）。 */
export const FILTER_ROW_KEY_ATTR = 'data-jhs-filter-row';

/** 筛选栏优先级属性（与 `list-mount.ts` 同值，供未知扩展栏按原优先级排序）。 */
const STACK_PRIORITY_ATTR = 'data-jhs-filter-priority';

/** 五根筛选栏的稳定行键。 */
export type FilterBarRowKey = 'status' | 'vlt' | 'preload' | 'site-tag' | 'missav-saved';

/** 筛选栏排序配置（五栏统一平面顺序）。 */
export interface FilterBarOrder {
    rows: FilterBarRowKey[];
}

/** 全部已知行键集合（亦为默认顺序：状态 → 筛选 → 预加载 → 标签 → MissAV）。 */
export const DEFAULT_FILTER_BAR_ROWS: readonly FilterBarRowKey[] = [
    'status',
    'vlt',
    'preload',
    'site-tag',
    'missav-saved'
];

/** 默认排序配置。 */
export const DEFAULT_FILTER_BAR_ORDER: FilterBarOrder = {
    rows: [...DEFAULT_FILTER_BAR_ROWS]
};

/** 交互元素选择器：按下芯片或控件时禁止启动拖拽。 */
const INTERACTIVE_SELECTOR = '[data-jhs-filter-chip], button, a, input, select, textarea';

/** 垂直落点指示类。 */
const DROP_CLASSES = ['jhs-filter-drop-before', 'jhs-filter-drop-after'] as const;

/** 拖拽中态类。 */
const DRAGGING_CLASS = 'jhs-filter-dragging';

/** 栈级拖拽中态类。 */
const STACK_DRAGGING_CLASS = 'jhs-filter-stack-dragging';

/** 旧版紧凑行三槽默认顺序（用于无缝迁移 v2.9.2 的 `{ rows, compactSlots }`）。 */
const LEGACY_COMPACT_SLOTS: readonly FilterBarRowKey[] = ['preload', 'site-tag', 'missav-saved'];

/** 内存缓存（`null` 表示尚未读取）。 */
let cachedOrder: FilterBarOrder | null = null;

/** 已登记的栈容器（自动清理已脱离文档的节点）。 */
const registeredStacks = new Set<HTMLElement>();

/** 跨标签页 GM 监听是否已注册。 */
let gmListenerBound = false;

function isRowKey(value: unknown): value is FilterBarRowKey {
    return typeof value === 'string' && (DEFAULT_FILTER_BAR_ROWS as readonly string[]).includes(value);
}

/**
 * 归一化排序配置：
 * - 支持新版 `{ rows: FilterBarRowKey[] }` 与裸数组 `FilterBarRowKey[]`；
 * - 自动迁移旧版 `{ rows: ['status'|'vlt'|'compact', ...], compactSlots: [...] }`（把 `'compact'` 就地展开）；
 * - 去重、过滤非法/未知项，并按默认顺序补齐缺失行键。
 */
export function normalizeFilterBarOrder(raw: unknown): FilterBarOrder {
    const collected: FilterBarRowKey[] = [];
    const seen = new Set<FilterBarRowKey>();
    const pushKey = (key: unknown): void => {
        if (!isRowKey(key) || seen.has(key)) return;
        seen.add(key);
        collected.push(key);
    };

    const rawRows = Array.isArray(raw)
        ? raw
        : raw && typeof raw === 'object' && Array.isArray((raw as { rows?: unknown }).rows)
          ? ((raw as { rows: unknown[] }).rows)
          : null;

    const legacySlotsRaw =
        raw && typeof raw === 'object' && Array.isArray((raw as { compactSlots?: unknown }).compactSlots)
            ? ((raw as { compactSlots: unknown[] }).compactSlots)
            : null;

    if (rawRows) {
        for (const item of rawRows) {
            if (item === 'compact') {
                // 兼容旧版紧凑行占位：按旧 compactSlots 顺序就地展开三栏
                if (legacySlotsRaw) {
                    for (const slot of legacySlotsRaw) pushKey(slot);
                }
                for (const fallback of LEGACY_COMPACT_SLOTS) pushKey(fallback);
            } else {
                pushKey(item);
            }
        }
    }

    for (const fallback of DEFAULT_FILTER_BAR_ROWS) {
        pushKey(fallback);
    }

    return { rows: collected };
}

function cloneOrder(order: FilterBarOrder): FilterBarOrder {
    return { rows: [...order.rows] };
}

/** 将 `fromKey` 移动到 `toKey` 之前或之后；无效或同键时返回原列表副本。 */
export function reorderKeys<T extends string>(
    list: readonly T[],
    fromKey: T,
    toKey: T,
    position: 'before' | 'after'
): T[] {
    if (fromKey === toKey) return [...list];
    const fromIndex = list.indexOf(fromKey);
    const toIndex = list.indexOf(toKey);
    if (fromIndex < 0 || toIndex < 0) return [...list];

    const next = list.filter((item) => item !== fromKey);
    const anchor = next.indexOf(toKey);
    if (anchor < 0) return [...list];
    next.splice(position === 'before' ? anchor : anchor + 1, 0, fromKey);
    return next;
}

function parseStoredValue(raw: unknown): unknown {
    if (typeof raw === 'string') {
        try {
            return JSON.parse(raw);
        } catch {
            return null;
        }
    }
    return raw;
}

function readFromGm(): unknown {
    try {
        if (typeof GM_getValue !== 'function') return undefined;
        return GM_getValue(FILTER_BAR_ORDER_STORAGE_KEY, undefined);
    } catch {
        return undefined;
    }
}

function writeToGm(serialized: string): void {
    try {
        if (typeof GM_setValue === 'function') {
            GM_setValue(FILTER_BAR_ORDER_STORAGE_KEY, serialized);
        }
    } catch {
        /* 忽略 GM 写入异常，回退 localStorage */
    }
}

function readFromLocalStorage(): unknown {
    try {
        if (typeof localStorage === 'undefined') return undefined;
        const text = localStorage.getItem(FILTER_BAR_ORDER_STORAGE_KEY);
        return text === null ? undefined : text;
    } catch {
        return undefined;
    }
}

function writeToLocalStorage(serialized: string): void {
    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(FILTER_BAR_ORDER_STORAGE_KEY, serialized);
        }
    } catch {
        /* 隐私模式或配额受限时忽略 */
    }
}

function refreshRegisteredStacks(order: FilterBarOrder): void {
    for (const stack of Array.from(registeredStacks)) {
        if (!stack.isConnected) {
            registeredStacks.delete(stack);
            continue;
        }
        applyFilterStackOrder(stack, order);
    }
}

function ensureGmOrderListener(): void {
    if (gmListenerBound) return;
    try {
        if (typeof GM_addValueChangeListener !== 'function') return;
        gmListenerBound = true;
        GM_addValueChangeListener(
            FILTER_BAR_ORDER_STORAGE_KEY,
            (_name: string, _oldValue: unknown, newValue: unknown, remote: boolean) => {
                if (!remote) return;
                const next = normalizeFilterBarOrder(parseStoredValue(newValue));
                cachedOrder = next;
                writeToLocalStorage(JSON.stringify(next));
                refreshRegisteredStacks(next);
            }
        );
    } catch {
        gmListenerBound = false;
    }
}

/** 读取已保存的五栏顺序（GM 优先，缺失回退 localStorage，最终兜底默认）。 */
export function loadFilterBarOrder(): FilterBarOrder {
    ensureGmOrderListener();
    if (cachedOrder) return cloneOrder(cachedOrder);

    const gmRaw = readFromGm();
    const raw = gmRaw !== undefined && gmRaw !== null ? gmRaw : readFromLocalStorage();
    const normalized = normalizeFilterBarOrder(parseStoredValue(raw));
    cachedOrder = normalized;
    return cloneOrder(normalized);
}

/** 保存五栏顺序（双写 GM 与 localStorage），并立即同步页面上全部已挂载栈容器。 */
export function saveFilterBarOrder(order: FilterBarOrder): FilterBarOrder {
    ensureGmOrderListener();
    const normalized = normalizeFilterBarOrder(order);
    cachedOrder = normalized;
    const serialized = JSON.stringify(normalized);
    writeToGm(serialized);
    writeToLocalStorage(serialized);
    refreshRegisteredStacks(normalized);
    return cloneOrder(normalized);
}

/** 重置内存缓存并清空测试存储（仅测试用）。 */
export function resetFilterBarOrderForTest(): void {
    cachedOrder = null;
    registeredStacks.clear();
    gmListenerBound = false;
    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.removeItem(FILTER_BAR_ORDER_STORAGE_KEY);
        }
    } catch {
        /* ignore */
    }
    try {
        if (typeof GM_setValue === 'function') {
            GM_setValue(FILTER_BAR_ORDER_STORAGE_KEY, '');
        }
    } catch {
        /* ignore */
    }
}

function readRowKey(el: Element): FilterBarRowKey | null {
    const raw = el.getAttribute(FILTER_ROW_KEY_ATTR);
    return isRowKey(raw) ? raw : null;
}

/** 仅当子元素当前顺序与目标不一致时才重排 DOM，避免无意义 DOM 变动。 */
function applyChildOrder(parent: HTMLElement, desired: Element[]): void {
    const current = Array.from(parent.children);
    const same =
        current.length === desired.length && current.every((child, index) => child === desired[index]);
    if (same) return;
    for (const child of desired) {
        parent.appendChild(child);
    }
}

/**
 * 计算栈子元素排序权重：
 * - 五根已知栏按配置顺序映射到 `10 / 20 / 30 / 40 / 50`（默认恰与 `FILTER_BAR_PRIORITY` 完全一致）；
 * - 未知扩展栏保留 `data-jhs-filter-priority` 原值，兼容外部或测试自定义优先级（如 `25`、`60`）。
 */
function stackWeight(el: Element, order: FilterBarOrder): number {
    const rowKey = readRowKey(el);
    if (rowKey) {
        const index = order.rows.indexOf(rowKey);
        return (index >= 0 ? index + 1 : order.rows.length + 1) * 10;
    }
    const rawPriority = el.getAttribute(STACK_PRIORITY_ATTR);
    return rawPriority !== null ? Number(rawPriority) : Number.MAX_SAFE_INTEGER;
}

/**
 * 将自定义顺序应用到栈容器并登记该容器（后续改序/跨标签页同步时自动刷新）。
 */
export function applyFilterStackOrder(container: HTMLElement, order?: FilterBarOrder): void {
    registeredStacks.add(container);
    for (const el of Array.from(registeredStacks)) {
        if (!el.isConnected) registeredStacks.delete(el);
    }

    const effective = order ?? loadFilterBarOrder();
    const desired = Array.from(container.children)
        .map((el, index) => ({ el, index, weight: stackWeight(el, effective) }))
        .sort((a, b) => a.weight - b.weight || a.index - b.index)
        .map((entry) => entry.el);

    applyChildOrder(container, desired);
}

interface DropPlan {
    targetRowKey: FilterBarRowKey;
    position: 'before' | 'after';
    el: HTMLElement;
}

interface DragState {
    rowKey: FilterBarRowKey;
    el: HTMLElement;
}

/** 已绑定拖放交互的栈容器（幂等）。 */
const boundDragStacks = new WeakSet<HTMLElement>();

/**
 * 为栈容器绑定五栏统一 HTML5 垂直拖放排序（幂等）。
 *
 * - 芯片/按钮等交互控件按下时拦截拖拽，不影响三态筛选与双击单选；
 * - 拖拽属性挂在筛选栏 `bar` 上，芯片刷新替换子节点（`replaceChildren`）不影响拖拽；
 * - 指针短暂划出栈外仅清落点预览线，不丢失拖拽会话，拖回放手仍可完成排序。
 */
export function bindFilterStackDragReorder(stack: HTMLElement): void {
    if (boundDragStacks.has(stack)) return;
    boundDragStacks.add(stack);

    let drag: DragState | null = null;
    let blockDrag = false;
    let dropEl: HTMLElement | null = null;
    let dropClass: string | null = null;

    const clearDropMarks = (): void => {
        if (dropEl && dropClass) dropEl.classList.remove(dropClass);
        dropEl = null;
        dropClass = null;
    };

    const markDrop = (el: HTMLElement, className: string): void => {
        if (dropEl === el && dropClass === className) return;
        clearDropMarks();
        dropEl = el;
        dropClass = className;
        el.classList.add(className);
    };

    const reset = (): void => {
        clearDropMarks();
        stack
            .querySelectorAll<HTMLElement>(DROP_CLASSES.map((name) => `.${name}`).join(','))
            .forEach((el) => el.classList.remove(...DROP_CLASSES));
        if (drag) drag.el.classList.remove(DRAGGING_CLASS);
        stack.classList.remove(STACK_DRAGGING_CLASS);
        drag = null;
        blockDrag = false;
    };

    const isInteractive = (target: EventTarget | null): boolean =>
        target instanceof Element && target.closest(INTERACTIVE_SELECTOR) !== null;

    stack.addEventListener('pointerdown', (event: Event) => {
        blockDrag = isInteractive(event.target);
    });
    stack.addEventListener('mousedown', (event: Event) => {
        blockDrag = isInteractive(event.target);
    });
    stack.addEventListener('pointerup', () => {
        blockDrag = false;
    });
    stack.addEventListener('mouseup', () => {
        blockDrag = false;
    });

    const resolveRow = (target: EventTarget | null): DragState | null => {
        if (!(target instanceof Element) || !stack.contains(target)) return null;
        const bar = target.closest<HTMLElement>(`[${FILTER_ROW_KEY_ATTR}]`);
        if (!bar || bar.parentElement !== stack) return null;
        const rowKey = readRowKey(bar);
        return rowKey ? { rowKey, el: bar } : null;
    };

    stack.addEventListener('dragstart', (event: DragEvent) => {
        if (blockDrag || isInteractive(event.target)) {
            event.preventDefault();
            return;
        }
        const next = resolveRow(event.target);
        if (!next) return;

        drag = next;
        try {
            event.dataTransfer?.setData('text/plain', next.rowKey);
            if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
        } catch {
            /* 合成事件可能无 dataTransfer，不影响排序 */
        }
        next.el.classList.add(DRAGGING_CLASS);
        stack.classList.add(STACK_DRAGGING_CLASS);
    });

    const planDrop = (event: DragEvent): DropPlan | null => {
        if (!drag) return null;
        const target = resolveRow(event.target);
        if (!target || target.rowKey === drag.rowKey) return null;

        const rect = target.el.getBoundingClientRect();
        const position: 'before' | 'after' =
            event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
        return { targetRowKey: target.rowKey, position, el: target.el };
    };

    stack.addEventListener('dragover', (event: DragEvent) => {
        if (!drag) return;
        const plan = planDrop(event);
        if (!plan) {
            clearDropMarks();
            return;
        }
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
        markDrop(
            plan.el,
            plan.position === 'before' ? 'jhs-filter-drop-before' : 'jhs-filter-drop-after'
        );
    });

    stack.addEventListener('drop', (event: DragEvent) => {
        if (!drag) return;
        event.preventDefault();
        const plan = planDrop(event);
        if (plan) {
            const current = loadFilterBarOrder();
            const nextRows = reorderKeys(current.rows, drag.rowKey, plan.targetRowKey, plan.position);
            saveFilterBarOrder({ rows: nextRows });
        }
        reset();
    });

    stack.addEventListener('dragend', reset);
    stack.addEventListener('dragleave', (event: DragEvent) => {
        const related = event.relatedTarget as Node | null;
        if (related && stack.contains(related)) return;
        clearDropMarks();
    });
}
