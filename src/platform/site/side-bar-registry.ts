/**
 * 列表页左侧常驻操作栏注册中心（独立运行时服务，申报制）。
 *
 * 类似通知系统（`platform/ui/toast.ts`），本模块不依赖任何业务插件：
 * - 各功能按需调用 `registerSideBarButton(spec)` 申报按钮（文案、顺序、分组、状态与回调）；
 * - 本模块唯一持有 `.jhs-lp-batch-side` 容器（懒创建，全部注销后自动移除空容器）；
 * - 按 `order`（权威值见 `SIDE_BAR_ORDER`）确定性排布并保留节点身份，
 *   消除插件间 `prepend` / `insertBefore` / `querySelector` 互相探测与闪烁覆盖。
 *
 * 兼容性：沿用既有类名 `.jhs-lp-batch-side`、`.jhs-lp-batch-side-btn` 与 `data-act` 属性，
 * 样式表与 `ShortcutPlugin` 均无需改动。
 */

import { BATCH_SIDE_CLASS } from '@constants/list-page';

import sideBarCssRaw from '@styles/site/side-bar-registry.css?raw';

/** 左侧常驻按钮逻辑分组（供语义标注与后续分组样式扩展）。 */
export type SideBarButtonGroup = 'page' | 'selection';

/**
 * 左侧常驻按钮默认排序权重（**唯一顺序权威**，数值越小越靠上）。
 * 任何插件无论何时完成初始化，最终 DOM 顺序均按此表收敛。
 */
export const SIDE_BAR_ORDER = {
    weeklyRecommend: 10,
    loadAll: 20,
    mslProgress: 30,
    requestList: 40,
    selectAll: 50,
    invert: 60,
    clear: 70
} as const;

/** 申报一枚左侧常驻按钮的配置。 */
export interface SideBarButtonSpec {
    /** 唯一按钮 ID（同 ID 重复申报时原地更新并复用同一 DOM 节点）。 */
    id: string;
    /** 排序权重（越小越靠上；权威值见 `SIDE_BAR_ORDER`）。 */
    order: number;
    /** 按钮展示文案。 */
    label: string;
    /** 逻辑分组（写入 `data-jhs-side-group`）。 */
    group?: SideBarButtonGroup;
    /** 语义动作名（写入 `data-act`，供快捷键与行为定位复用）。 */
    act?: string;
    /** 额外样式类（空格分隔；自动附带 `.jhs-lp-batch-side-btn`）。 */
    className?: string;
    /** 悬停提示文案。 */
    title?: string;
    /** 是否禁用。 */
    disabled?: boolean;
    /** 额外 DOM 属性（值为 `null` 或 `undefined` 时移除该属性）。 */
    attrs?: Readonly<Record<string, string | null | undefined>>;
    /** 点击回调（直接绑定在按钮节点上）。 */
    onClick?: (event: MouseEvent) => void;
}

/** 局部更新参数（省略的字段保持原值）。 */
export type SideBarButtonPatch = Partial<Omit<SideBarButtonSpec, 'id'>>;

/** 已注册按钮的控制句柄。 */
export interface SideBarButtonHandle {
    /** 按钮 DOM 节点（由注册中心创建并持有）。 */
    readonly element: HTMLButtonElement;
    /** 原地更新文案、禁用态、属性、类名、顺序或回调（不销毁节点）。 */
    update(patch: SideBarButtonPatch): void;
    /** 注销按钮并移除 DOM；若侧栏变空则一并清理空容器。 */
    dispose(): void;
}

const SIDE_BTN_CLASS = 'jhs-lp-batch-side-btn';
const SIDE_STYLE_ATTR = 'data-jhs-style';
const SIDE_STYLE_ID = 'side-bar-registry';

/** 独立懒注入左侧按钮系统统一样式（幂等，不依赖任何业务插件的 initCss）。 */
function ensureSideBarStyle(): void {
    if (typeof document === 'undefined' || !document.head) return;
    if (document.head.querySelector(`style[${SIDE_STYLE_ATTR}="${SIDE_STYLE_ID}"]`)) return;
    const style = document.createElement('style');
    style.setAttribute(SIDE_STYLE_ATTR, SIDE_STYLE_ID);
    style.textContent = sideBarCssRaw;
    document.head.appendChild(style);
}

interface RegisteredEntry {
    id: string;
    spec: SideBarButtonSpec;
    element: HTMLButtonElement;
    seq: number;
    disposed: boolean;
}

const entries = new Map<string, RegisteredEntry>();
let containerEl: HTMLElement | null = null;
let registerSeq = 0;

/** 若现有容器已从 DOM 脱离（例如测试重置 `body.innerHTML`），则丢弃旧引用。 */
function ensureContainer(): HTMLElement {
    ensureSideBarStyle();
    if (containerEl && containerEl.isConnected) return containerEl;
    const existing = document.querySelector<HTMLElement>(`.${BATCH_SIDE_CLASS}`);
    if (existing) {
        containerEl = existing;
        return existing;
    }
    const created = document.createElement('div');
    created.className = BATCH_SIDE_CLASS;
    document.body.appendChild(created);
    containerEl = created;
    return created;
}

/** 把 `spec` 同步到按钮 DOM（只改差异属性，保留焦点与过渡态）。 */
function applySpec(entry: RegisteredEntry, prevAttrs?: SideBarButtonSpec['attrs']): void {
    const { element: btn, spec } = entry;
    const nextClass = spec.className?.trim()
        ? `${SIDE_BTN_CLASS} ${spec.className.trim()}`
        : SIDE_BTN_CLASS;
    if (btn.className !== nextClass) btn.className = nextClass;
    if (btn.textContent !== spec.label) btn.textContent = spec.label;

    btn.dataset.jhsSideId = spec.id;
    if (spec.group) btn.dataset.jhsSideGroup = spec.group;
    else delete btn.dataset.jhsSideGroup;

    if (spec.act) btn.dataset.act = spec.act;
    else delete btn.dataset.act;

    if (spec.title !== undefined && spec.title !== '') btn.title = spec.title;
    else btn.removeAttribute('title');

    btn.disabled = Boolean(spec.disabled);

    if (prevAttrs) {
        for (const key of Object.keys(prevAttrs)) {
            if (!spec.attrs || !(key in spec.attrs)) {
                btn.removeAttribute(key);
            }
        }
    }
    if (spec.attrs) {
        for (const [key, value] of Object.entries(spec.attrs)) {
            if (value === null || value === undefined) btn.removeAttribute(key);
            else if (btn.getAttribute(key) !== value) btn.setAttribute(key, value);
        }
    }
}

/** 按 `order`（同权重按登记顺序 `seq`）原位协调子节点，避免销毁重建。 */
function reconcileContainer(): void {
    if (entries.size === 0) {
        if (containerEl && containerEl.childElementCount === 0) {
            containerEl.remove();
        }
        containerEl = null;
        return;
    }
    const container = ensureContainer();
    const sorted = Array.from(entries.values()).sort(
        (a, b) => a.spec.order - b.spec.order || a.seq - b.seq
    );
    for (let i = 0; i < sorted.length; i++) {
        const el = sorted[i].element;
        if (container.children[i] !== el) {
            container.insertBefore(el, container.children[i] ?? null);
        }
    }
}

/**
 * 向左侧常驻操作栏申报一枚按钮（幂等：同 ID 复用同一 DOM 节点并更新定义）。
 *
 * - 同步执行并在当前 JS 轮次完成有序插入，同一轮启动的多个插件在浏览器首帧前一次性齐备；
 * - 异步就绪的插件随时申报即可按 `SIDE_BAR_ORDER` 自动落位，不打乱既有按钮顺序。
 */
export function registerSideBarButton(spec: SideBarButtonSpec): SideBarButtonHandle {
    const existing = entries.get(spec.id);
    if (existing) {
        const prevAttrs = existing.spec.attrs;
        existing.spec = spec;
        applySpec(existing, prevAttrs);
        reconcileContainer();
        return createHandle(existing);
    }

    const element = document.createElement('button');
    element.type = 'button';
    const entry: RegisteredEntry = {
        id: spec.id,
        spec,
        element,
        seq: ++registerSeq,
        disposed: false
    };
    element.addEventListener('click', (event) => {
        if (entry.disposed || entry.element.disabled) return;
        entry.spec.onClick?.(event);
    });
    entries.set(spec.id, entry);
    applySpec(entry);
    reconcileContainer();
    return createHandle(entry);
}

function createHandle(entry: RegisteredEntry): SideBarButtonHandle {
    return {
        get element(): HTMLButtonElement {
            return entry.element;
        },
        update(patch: SideBarButtonPatch): void {
            if (entry.disposed) return;
            const prevAttrs = entry.spec.attrs;
            const nextAttrs =
                patch.attrs === undefined
                    ? entry.spec.attrs
                    : { ...entry.spec.attrs, ...patch.attrs };
            const orderChanged = patch.order !== undefined && patch.order !== entry.spec.order;
            entry.spec = {
                ...entry.spec,
                ...patch,
                attrs: nextAttrs
            };
            applySpec(entry, prevAttrs);
            if (orderChanged || !entry.element.isConnected) {
                reconcileContainer();
            }
        },
        dispose(): void {
            if (entry.disposed) return;
            entry.disposed = true;
            if (entries.get(entry.id) === entry) {
                entries.delete(entry.id);
            }
            entry.element.remove();
            reconcileContainer();
        }
    };
}

/** 按 ID 查询当前已注册按钮（仅用于调试或外部状态读取）。 */
export function getSideBarButton(id: string): HTMLButtonElement | null {
    return entries.get(id)?.element ?? null;
}

/** 清空注册表与容器（仅测试环境隔离用）。 */
export function resetSideBarRegistryForTest(): void {
    for (const entry of entries.values()) {
        entry.disposed = true;
        entry.element.remove();
    }
    entries.clear();
    if (containerEl && containerEl.childElementCount === 0) {
        containerEl.remove();
    }
    containerEl = null;
    registerSeq = 0;
}
