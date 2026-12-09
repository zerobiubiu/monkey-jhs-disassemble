/**
 * 列表筛选栏共享交互引擎 —— 三态芯片（未选/包含/排除）、左右键单双击与空白区双击清空。
 *
 * 供 `video-lists-tag`（筛选）、`status-tag-filter`（状态）、`other-site`（预加载）、
 * `site-tag-filter`（标签）四栏共享同一交互契约，消除各插件重复事件与状态代码：
 * - 左键单击：切换「包含」态（含排除态切回包含）
 * - 右键单击（屏蔽原生菜单）：切换「排除」态（含包含态切至排除）
 * - 左键双击芯片：清空本栏其他芯片后单选本项为「包含」（不影响其他三栏）
 * - 右键双击芯片（350ms 窗内连续两次右键同一芯片）：清空本栏其他芯片后单选本项为「排除」（不影响其他三栏）
 * - 栈容器空白区双击：清空该容器内所有筛选栏的全部包含/排除条件并刷新计数
 */

/** 单个筛选芯片的三态语义。 */
export type ChipFilterState = 'none' | 'include' | 'exclude';

/** 单个筛选栏内的包含/排除语义值集合。 */
export interface FilterSelections {
    included: Set<string>;
    excluded: Set<string>;
}

/** 筛选栏交互配置。 */
export interface FilterBarInteractionOptions {
    /** 芯片元素选择器（如 `.jhs-vlt-filter-chip`）。 */
    chipSelector: string;
    /** 本栏既有「包含」态激活类名（如 `jhs-vlt-active` 或 `active`）。 */
    includeClass: string;
    /** 芯片状态发生任意变化（单击/右键/双击/清空）时回调。 */
    onChange: (detail: {
        bar: HTMLElement;
        chip?: HTMLElement;
        nextState?: ChipFilterState;
    }) => void;
    /** 整组清空全部隐藏标记后回调，用于重算可见计数与清理过期零计数芯片。 */
    onRefresh?: () => void;
}

interface BarController {
    options: FilterBarInteractionOptions;
    lastRightClick: { value: string; time: number } | null;
    clearOnly: () => void;
    refresh: () => void;
}

/** 共享排除态类名（与各栏既有包含态类名互斥）。 */
export const FILTER_EXCLUDED_CLASS = 'jhs-filter-excluded';

/** 芯片元素标识属性（供空白区双击判定排除芯片）。 */
export const FILTER_CHIP_ATTR = 'data-jhs-filter-chip';

/** 芯片语义状态属性（`include` | `exclude`；未选中时移除）。 */
export const FILTER_STATE_ATTR = 'data-filter-state';

/** 筛选状态变化自定义事件（冒泡，供推荐浮层等外层协调器感知四栏变更）。 */
export const FILTER_CHANGE_EVENT = 'jhs-filter-change';

/** 右键双击判定时间窗（毫秒，标准浏览器无右键原生 dblclick 事件）。 */
export const RIGHT_DOUBLE_CLICK_MS = 350;

/** 空白区双击排除的选择器：命中芯片或任意交互控件时不触发全局清空。 */
const NON_BLANK_SELECTOR = `[${FILTER_CHIP_ATTR}], button, a, input, select, textarea, summary`;

const barControllers = new WeakMap<Element, BarController>();
const boundClearContainers = new WeakSet<Element>();

/** 读取单个芯片当前三态（兼容直接设置旧版 includeClass 的测试夹具）。 */
export function getChipState(chip: Element, includeClass: string): ChipFilterState {
    if (
        chip.classList.contains(FILTER_EXCLUDED_CLASS) ||
        chip.getAttribute(FILTER_STATE_ATTR) === 'exclude'
    ) {
        return 'exclude';
    }
    if (
        chip.classList.contains(includeClass) ||
        chip.getAttribute(FILTER_STATE_ATTR) === 'include'
    ) {
        return 'include';
    }
    return 'none';
}

/** 写入单个芯片三态并同步类名、`data-filter-state` 与 `aria-pressed`。 */
export function setChipState(
    chip: HTMLElement,
    state: ChipFilterState,
    includeClass: string
): void {
    chip.classList.toggle(includeClass, state === 'include');
    chip.classList.toggle(FILTER_EXCLUDED_CLASS, state === 'exclude');
    if (state === 'none') {
        chip.removeAttribute(FILTER_STATE_ATTR);
    } else {
        chip.setAttribute(FILTER_STATE_ATTR, state);
    }
    chip.setAttribute(
        'aria-pressed',
        state === 'include' ? 'true' : state === 'exclude' ? 'mixed' : 'false'
    );
}

/**
 * 温和增强筛选芯片 DOM 结构：
 * - 将末尾计数拆分为 `.jhs-chip-label` + 空格 + `.jhs-chip-count`，保持 `chip.textContent` 精确不变；
 * - 附加空文本 `.jhs-chip-ban` 按钮（由 CSS `::before` 渲染 `−`），同样不改变 `chip.textContent`。
 */
function decorateFilterChip(chip: HTMLElement): void {
    if (chip.dataset.jhsChipDecorated === '1') return;
    // 若芯片已有复杂子节点（例如含 SVG 图标），只补排除按钮，不破坏原有结构
    const hasElementChild = chip.childElementCount > 0;
    const rawCount = chip.dataset.count;
    const rawText = chip.textContent ?? '';

    if (!hasElementChild && rawCount !== undefined && rawText.endsWith(` ${rawCount}`)) {
        const labelText = rawText.slice(0, rawText.length - rawCount.length - 1);
        chip.textContent = '';
        const labelEl = document.createElement('span');
        labelEl.className = 'jhs-chip-label';
        labelEl.textContent = labelText;
        const countEl = document.createElement('span');
        countEl.className = 'jhs-chip-count';
        countEl.textContent = rawCount;
        chip.append(labelEl, document.createTextNode(' '), countEl);
    } else if (!hasElementChild && rawText) {
        chip.textContent = '';
        const labelEl = document.createElement('span');
        labelEl.className = 'jhs-chip-label';
        labelEl.textContent = rawText;
        chip.append(labelEl);
    }

    chip.dataset.jhsChipDecorated = '1';
}

/** 原地更新已存在芯片的数量文本与 `dataset.count`（保留原 DOM 节点，避免交叉刷新时销毁节点）。 */
export function syncFilterChipCount(chip: HTMLElement, count: number): void {
    chip.dataset.count = String(count);
    const countEl = chip.querySelector('.jhs-chip-count');
    if (countEl) {
        countEl.textContent = String(count);
    }
}

/** 初始化筛选芯片的无障碍角色、聚焦能力与初始三态。 */
export function initFilterChip(
    chip: HTMLElement,
    opts: { includeClass: string; initialState?: ChipFilterState }
): void {
    chip.setAttribute(FILTER_CHIP_ATTR, '');
    if (chip.tagName !== 'BUTTON') {
        chip.setAttribute('role', 'button');
        chip.tabIndex = 0;
    }
    decorateFilterChip(chip);
    setChipState(chip, opts.initialState ?? 'none', opts.includeClass);
}

/** 快照容器内当前所有已包含/已排除芯片的语义值映射，供 `refreshChips` 保活状态。 */
export function collectChipStates(
    container: ParentNode,
    chipSelector: string,
    includeClass: string
): Map<string, Exclude<ChipFilterState, 'none'>> {
    const states = new Map<string, Exclude<ChipFilterState, 'none'>>();
    container.querySelectorAll<HTMLElement>(chipSelector).forEach((chip) => {
        const value = chip.dataset.value ?? '';
        if (!value) return;
        const state = getChipState(chip, includeClass);
        if (state !== 'none') states.set(value, state);
    });
    return states;
}

/** 从芯片列表读取当前包含集合与排除集合。 */
export function readFilterSelections(
    chips: Iterable<Element>,
    includeClass: string
): FilterSelections {
    const included = new Set<string>();
    const excluded = new Set<string>();
    for (const chip of chips) {
        const value = (chip as HTMLElement).dataset.value ?? '';
        if (!value) continue;
        const state = getChipState(chip, includeClass);
        if (state === 'include') included.add(value);
        else if (state === 'exclude') excluded.add(value);
    }
    return { included, excluded };
}

/** 判断是否存在任意包含或排除条件。 */
export function hasActiveSelections(selections: FilterSelections): boolean {
    return selections.included.size > 0 || selections.excluded.size > 0;
}

/**
 * 统一判定卡片是否通过本栏的包含/排除条件：
 * - 命中任意排除项 → 隐藏
 * - 存在包含项时，必须命中至少一项包含项才显示（OR）
 * - 无包含项且未命中排除项 → 显示
 */
export function matchesIncludeExclude(
    selections: FilterSelections,
    matchesAny: (values: ReadonlySet<string>) => boolean
): boolean {
    if (selections.excluded.size > 0 && matchesAny(selections.excluded)) return false;
    if (selections.included.size > 0 && !matchesAny(selections.included)) return false;
    return true;
}

/**
 * 为单个筛选栏委托绑定三态芯片交互（幂等；重复调用仅更新回调引用）。
 */
export function bindFilterBarInteraction(
    bar: HTMLElement,
    options: FilterBarInteractionOptions
): void {
    // 三态交互是隐藏手势：在栏上提供 title 提示，避免无从发现（doc/81 P3）
    if (!bar.title) {
        bar.title =
            '左键包含 · 右键排除 · 双击单选（右键双击为单独排除）· 空白处双击清空 · 拖动标签排序';
    }
    const existing = barControllers.get(bar);
    if (existing) {
        existing.options = options;
        return;
    }

    const controller: BarController = {
        options,
        lastRightClick: null,
        clearOnly: () => {
            const { chipSelector, includeClass, onChange } = controller.options;
            controller.lastRightClick = null;
            bar.querySelectorAll<HTMLElement>(chipSelector).forEach((chip) => {
                setChipState(chip, 'none', includeClass);
            });
            onChange({ bar });
        },
        refresh: () => {
            controller.options.onRefresh?.();
        }
    };
    barControllers.set(bar, controller);

    const findChip = (target: EventTarget | null): HTMLElement | null => {
        if (!(target instanceof Element)) return null;
        const chip = target.closest<HTMLElement>(controller.options.chipSelector);
        return chip && bar.contains(chip) ? chip : null;
    };

    const emitChange = (chip?: HTMLElement, nextState?: ChipFilterState): void => {
        controller.options.onChange({ bar, chip, nextState });
        bar.dispatchEvent(new CustomEvent(FILTER_CHANGE_EVENT, { bubbles: true, detail: { bar } }));
    };

    const toggleLeft = (chip: HTMLElement): void => {
        const { includeClass } = controller.options;
        controller.lastRightClick = null;
        const nextState: ChipFilterState =
            getChipState(chip, includeClass) === 'include' ? 'none' : 'include';
        setChipState(chip, nextState, includeClass);
        emitChange(chip, nextState);
    };

    const applySolo = (targetChip: HTMLElement, state: 'include' | 'exclude'): void => {
        const { chipSelector, includeClass } = controller.options;
        controller.lastRightClick = null;
        bar.querySelectorAll<HTMLElement>(chipSelector).forEach((chip) => {
            setChipState(chip, chip === targetChip ? state : 'none', includeClass);
        });
        emitChange(targetChip, state);
    };

    bar.addEventListener('click', (event: MouseEvent) => {
        const chip = findChip(event.target);
        if (!chip) return;
        toggleLeft(chip);
    });

    bar.addEventListener('dblclick', (event: MouseEvent) => {
        const chip = findChip(event.target);
        if (!chip) return;
        event.stopPropagation();
        applySolo(chip, event.button === 2 ? 'exclude' : 'include');
    });

    bar.addEventListener('contextmenu', (event: MouseEvent) => {
        const chip = findChip(event.target);
        if (!chip) return;
        event.preventDefault();
        const value = chip.dataset.value ?? '';
        const now = Date.now();
        const prev = controller.lastRightClick;
        const isDouble =
            event.detail >= 2 ||
            (prev !== null && prev.value === value && now - prev.time <= RIGHT_DOUBLE_CLICK_MS);

        if (isDouble) {
            applySolo(chip, 'exclude');
            return;
        }

        controller.lastRightClick = { value, time: now };
        const { includeClass } = controller.options;
        const nextState: ChipFilterState =
            getChipState(chip, includeClass) === 'exclude' ? 'none' : 'exclude';
        setChipState(chip, nextState, includeClass);
        emitChange(chip, nextState);
    });

    // 仅为非原生 button 芯片（span[role="button"]）补齐 Enter/Space 键盘交互；
    // 原生 <button> 已自带标准键盘激活行为，不重复绑定。
    bar.addEventListener('keydown', (event: KeyboardEvent) => {
        const chip = findChip(event.target);
        if (!chip || chip.tagName === 'BUTTON') return;
        if (event.key === 'Enter') {
            event.preventDefault();
            toggleLeft(chip);
        } else if (event.key === ' ') {
            event.preventDefault();
        }
    });

    bar.addEventListener('keyup', (event: KeyboardEvent) => {
        const chip = findChip(event.target);
        if (!chip || chip.tagName === 'BUTTON') return;
        if (event.key === ' ') {
            toggleLeft(chip);
        }
    });
}

/** 读取单个已注册筛选栏的芯片选择器与激活类名（供统一筛选壳层零耦合查询）。 */
export function getFilterBarMeta(
    bar: Element
): { chipSelector: string; includeClass: string } | null {
    const controller = barControllers.get(bar);
    if (!controller) return null;
    return {
        chipSelector: controller.options.chipSelector,
        includeClass: controller.options.includeClass
    };
}

/** 清空单个筛选栏的全部选中状态并触发刷新与变更事件。 */
export function clearFilterBar(bar: Element): void {
    const controller = barControllers.get(bar);
    if (!controller) return;
    controller.clearOnly();
    controller.refresh();
    bar.dispatchEvent(new CustomEvent(FILTER_CHANGE_EVENT, { bubbles: true, detail: { bar } }));
}

/** 取消单个芯片的包含/排除状态并触发对应筛选栏的变更回调。 */
export function resetFilterChip(bar: Element, chip: HTMLElement): void {
    const controller = barControllers.get(bar);
    if (!controller) return;
    setChipState(chip, 'none', controller.options.includeClass);
    controller.options.onChange({ bar: bar as HTMLElement, chip, nextState: 'none' });
    bar.dispatchEvent(new CustomEvent(FILTER_CHANGE_EVENT, { bubbles: true, detail: { bar } }));
}

/** 刷新同一容器内除 `sourceBar` 之外的其他所有已注册筛选栏（供多维交叉计数联动）。 */
export function refreshOtherFilterBars(container: ParentNode, sourceBar?: Element): void {
    for (const child of Array.from(container.children)) {
        if (child === sourceBar) continue;
        barControllers.get(child)?.refresh();
    }
}

/**
 * 清空指定筛选容器内所有已注册筛选栏的全部过滤条件：
 * 第一遍统一重置状态并移除各栏隐藏标记，第二遍统一刷新计数与清理零计数残留芯片。
 */
export function clearFilterContainer(container: ParentNode): void {
    const controllers: BarController[] = [];
    if (container instanceof Element) {
        const selfController = barControllers.get(container);
        if (selfController) controllers.push(selfController);
    }
    for (const child of Array.from(container.children)) {
        const controller = barControllers.get(child);
        if (controller) controllers.push(controller);
    }
    if (controllers.length === 0) return;

    for (const controller of controllers) {
        controller.clearOnly();
    }
    for (const controller of controllers) {
        controller.refresh();
    }
    if (container instanceof Element) {
        container.dispatchEvent(
            new CustomEvent(FILTER_CHANGE_EVENT, { bubbles: true, detail: { cleared: true } })
        );
    }
}

/**
 * 为筛选栈容器（`.jhs-filter-stack` 或独立作用域挂载点）绑定空白区域双击清空监听（幂等）。
 */
export function bindFilterContainerClear(container: HTMLElement): void {
    if (boundClearContainers.has(container)) return;
    boundClearContainers.add(container);

    container.addEventListener('dblclick', (event: MouseEvent) => {
        const target = event.target as Element | null;
        if (target?.closest(NON_BLANK_SELECTOR)) return;
        clearFilterContainer(container);
    });
}

/**
 * 把来源标签自己的底色/字色忠实映射到筛选芯片 CSS 变量：
 * - `--jhs-chip-border`：始终保留标签原色 `bg`（若 `bg` 极浅则同色相轻度加深，确保白底可见）；
 * - `--jhs-chip-fg`：保持与 `bg` 同色相且在亮底可读（亮色如黄/青同色相压深，深色直接复用 `bg`）；
 * - `--jhs-chip-solid` / `--jhs-chip-solid-fg`：选中态原样还原标签自己的 `bg` 与 `fg`（如黄底黑字、蓝底白字）。
 */
export function applyChipTone(el: HTMLElement, bg: string, fg: string): void {
    const channels = (color: string): [number, number, number] | null => {
        const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(color.trim());
        if (short) {
            const expand = (c: string) => parseInt(c + c, 16);
            return [expand(short[1]), expand(short[2]), expand(short[3])];
        }
        const hex = /^#([0-9a-f]{6})$/i.exec(color.trim());
        if (hex) {
            const n = parseInt(hex[1], 16);
            return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
        }
        const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(color.trim());
        if (!rgb) return null;
        return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
    };
    const luminance = (c: [number, number, number]): number =>
        (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
    const mix = (c: [number, number, number], target: number, ratio: number): string =>
        `rgb(${c.map((n) => Math.round(n + (target - n) * ratio)).join(' ')})`;

    const fill = channels(bg);
    const ink = channels(fg);
    const fillLum = fill ? luminance(fill) : 0.5;
    const inkLum = ink ? luminance(ink) : 0.5;

    // 极浅洗底标签（如 Bulma is-light 浅绿/浅蓝底配深色字）的主色相在 fg 上，其余实底标签的主色相在 bg 上
    const isWashTag = !!fill && !!ink && fillLum > 0.86 && inkLum < 0.55;
    const hueRgb = isWashTag ? ink : fill;
    const hueColor = isWashTag ? fg : bg;
    const hueLum = hueRgb ? luminance(hueRgb) : 0.5;

    const borderColor = hueRgb && hueLum > 0.78 ? mix(hueRgb, 0, 0.22) : hueColor;
    const fgColor = hueRgb && hueLum > 0.48 ? mix(hueRgb, 0, Math.min(0.52, (hueLum - 0.35) * 0.9)) : hueColor;

    el.style.setProperty('--jhs-chip-bg', bg);
    el.style.setProperty('--jhs-chip-border', borderColor);
    el.style.setProperty('--jhs-chip-fg', fgColor);
    el.style.setProperty('--jhs-chip-solid', bg);
    el.style.setProperty('--jhs-chip-solid-fg', fg);
    el.classList.add('jhs-chip-toned');
}
