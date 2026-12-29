/**
 * MissAV 列表多栏筛选插件 MissavStatusFilterPlugin —— 与 JavDB 筛选栈功能完全同步。
 *
 * 在 MissAV 列表页顶部原生「过滤: 所有」行下方注入无框 Nord 暗色筛选栈 `.jhs-missav-filter-stack`，
 * 按 subgrid 对齐承载三栏（各自交集生效、空栏自动隐藏）：
 * 1. `状态:`（`.missav-status-filter-bar`）—— 依据 `.missav-status-tag` 筛选 JavDB 收藏/观看/屏蔽/下载状态，
 *    以及封面右下角 `.jhs-missav-user-rating[data-score]` 的已观看星级
 * 2. `MissAV:`（`.missav-saved-filter-bar`）—— 依据 `.jhs-missav-card-meta` 筛选 MissAV 自身收藏状态
 * 3. `清单:`（`.missav-vlt-filter-bar`）—— 依据 `.jhs-missav-vlt-tag` 筛选 JavDB 归属清单
 * 收藏页（`/{lang}/saved`）底部额外提供「补齐 MissAV 收藏」快捷按钮（`.jhs-missav-sync-saved-btn`），派发事件复用油猴菜单同一同步链路。
 *
 * 三栏共享 `core/util/site/filter-chips.ts` 交互引擎：
 * - 左键单击包含（OR）/ 右键单击排除（拦截菜单）/ 左右键双击本栏独立单选；
 * - 双击外层筛选栈空白处一键清空全部三栏条件；
 * - 完整 Enter/Space 键盘与 `aria-pressed` 无障碍支持。
 */
import { TaskSupervisor } from '@platform/runtime/task-supervisor';
import {
    FILTER_ROW_KEY_ATTR,
    applyFilterStackOrder,
    bindFilterStackDragReorder
} from '@platform/site/filter-bar-order';
import {
    bindFilterBarInteraction,
    bindFilterContainerClear,
    getChipState,
    readFilterSelections
} from '@platform/site/filter-chips';
import { attachFilterShell, detachFilterShell } from '@platform/site/filter-shell';
import { getMissavGridCell } from '@platform/site/missav-grid-cell';
import { isMissavSavedPage, isVideoDetailPath } from '@platform/site/missav-paths';

import { BasePlugin } from '@plugins/base-plugin';
import { isVideoPage } from '@plugins/car-status-sync/car-status-sync.contract';
import {
    INCLUDE_CLASS,
    SAVED_CHIP_SEL,
    STATUS_CHIP_SEL,
    VLT_CHIP_SEL,
    renderSavedChips,
    renderStatusChips,
    renderVltChips
} from '@plugins/missav-status-filter/mstf-render';
import {
    applyFilter,
    applyMissavSavedFilter,
    applyMissavVltFilter
} from '@plugins/missav-status-filter/mstf-apply';

import missavStatusFilterCssRaw from '@styles/missav-status-filter/missav-status-filter.css?raw';

/** 挂载点：grid 上方的原生「过滤: 所有」行（Camoufox 实测）。 */
const MOUNT_SELECTOR = 'div.flex.justify-between.mb-6';

/** 筛选结果变化事件：供同番号折叠等外部消费者重新选主卡（零跨域 import）。 */
const FILTER_CHANGED_EVENT = 'jhs-missav-filter-changed';
/** 请求全量同步 MissAV 收藏的事件名（与 `missav-sync-menus.ts` 约定，零跨域 import）。 */
const SAVED_REQUEST_SYNC_EVENT = 'jhs-missav-saved-request-sync';
/** 全量同步状态广播事件名（detail: `{ syncing: boolean }`）。 */
const SAVED_SYNC_STATE_EVENT = 'jhs-missav-saved-sync-state';

/** 观察器需要响应的卡片与元数据节点选择器。 */
const RELEVANT_NODE_SEL =
    '.thumbnail.group, .missav-status-tag, .jhs-missav-user-rating, .jhs-missav-card-meta, .jhs-missav-saved-badge, .jhs-missav-vlt-tag';

/**
 * MissAV 多栏筛选插件主类。
 */
export class MissavStatusFilterPlugin extends BasePlugin {
    /** 统一生命周期管理器：observer 与防抖定时器注册与清理。 */
    private supervisor = new TaskSupervisor();
    /** MutationObserver 防抖计时器。 */
    private observerDebounce = 0;
    /** 外层多栏筛选栈容器引用。 */
    private filterStack: HTMLDivElement | null = null;
    private statusBar: HTMLDivElement | null = null;
    private savedBar: HTMLDivElement | null = null;
    private vltBar: HTMLDivElement | null = null;

    getName(): string {
        return 'MissavStatusFilterPlugin';
    }

    async initCss(): Promise<string> {
        return missavStatusFilterCssRaw;
    }

    async handle(): Promise<void> {
        if (isVideoPage() || isVideoDetailPath(location.pathname)) return;
        this.tryBuild();
        this.startObserving();
    }

    /** 尝试构建多栏筛选栈。挂载点按优先级：原生「过滤: 所有」行 → h1 → 缩略图容器父链。 */
    private tryBuild(): boolean {
        if (document.querySelector('.jhs-missav-filter-stack')) return true;
        const mount =
            document.querySelector(MOUNT_SELECTOR) ??
            document.querySelector('h1') ??
            document.querySelector('.thumbnail.group')?.parentElement?.parentElement;
        if (!mount) return false;
        this.buildFilterStack(mount);
        return true;
    }

    /** 创建单行筛选栏骨架（标签 + 芯片容器）。 */
    private createBarRow(
        barClass: string,
        labelClass: string,
        labelText: string,
        chipsClass: string,
        ariaLabel: string
    ): { bar: HTMLDivElement; chips: HTMLDivElement } {
        const bar = document.createElement('div');
        bar.className = barClass;

        const label = document.createElement('span');
        label.className = labelClass;
        label.textContent = labelText;

        const chips = document.createElement('div');
        chips.className = chipsClass;
        chips.setAttribute('role', 'group');
        chips.setAttribute('aria-label', ariaLabel);

        bar.append(label, chips);
        return { bar, chips };
    }

    /** 构建三栏无框筛选栈，接入共享三态交互与外层空白区双击全清。 */
    private buildFilterStack(mount: Element): void {
        const stack = document.createElement('div');
        stack.className = 'jhs-missav-filter-stack';

        // 1) JavDB 影片状态栏（保留既有类名与属性契约）
        const statusRow = this.createBarRow(
            'missav-status-filter-bar',
            'missav-status-filter-label',
            '状态:',
            'missav-status-filter-chips',
            '影片状态筛选'
        );

        // 2) MissAV 原生收藏栏（芯片区保持纯净；补齐入口独立放在筛选栈底部操作位）
        const savedRow = this.createBarRow(
            'missav-saved-filter-bar',
            'missav-saved-filter-label',
            'MissAV:',
            'missav-saved-filter-chips',
            'MissAV 原生收藏筛选'
        );
        // 3) JavDB 归属清单栏
        const vltRow = this.createBarRow(
            'missav-vlt-filter-bar',
            'missav-vlt-filter-label',
            '清单:',
            'missav-vlt-filter-chips',
            'JavDB 归属清单筛选'
        );

        statusRow.bar.setAttribute(FILTER_ROW_KEY_ATTR, 'status');
        statusRow.bar.draggable = true;
        savedRow.bar.setAttribute(FILTER_ROW_KEY_ATTR, 'missav-saved');
        savedRow.bar.draggable = true;
        vltRow.bar.setAttribute(FILTER_ROW_KEY_ATTR, 'vlt');
        vltRow.bar.draggable = true;

        stack.append(statusRow.bar, savedRow.bar, vltRow.bar);
        // 仅在收藏页（/{lang}/saved）挂载补齐快捷按钮，避免在其他列表页全局显示
        if (isMissavSavedPage(location.pathname)) {
            stack.append(this.createSyncSavedButton());
        }
        mount.insertAdjacentElement('afterend', stack);
        applyFilterStackOrder(stack);
        bindFilterStackDragReorder(stack);

        this.filterStack = stack;
        this.statusBar = statusRow.bar;
        this.savedBar = savedRow.bar;
        this.vltBar = vltRow.bar;

        bindFilterBarInteraction(statusRow.bar, {
            chipSelector: STATUS_CHIP_SEL,
            includeClass: INCLUDE_CLASS,
            onChange: () => {
                this.applyStatusBar();
                this.pruneInactiveZeroChips(statusRow.chips, STATUS_CHIP_SEL, () =>
                    renderStatusChips(statusRow.chips)
                );
                this.notifyFilterChanged();
            },
            onRefresh: () => renderStatusChips(statusRow.chips)
        });

        bindFilterBarInteraction(savedRow.bar, {
            chipSelector: SAVED_CHIP_SEL,
            includeClass: INCLUDE_CLASS,
            onChange: () => {
                this.applySavedBar();
                this.pruneInactiveZeroChips(savedRow.chips, SAVED_CHIP_SEL, () =>
                    renderSavedChips(savedRow.chips)
                );
                this.notifyFilterChanged();
            },
            onRefresh: () => renderSavedChips(savedRow.chips)
        });

        bindFilterBarInteraction(vltRow.bar, {
            chipSelector: VLT_CHIP_SEL,
            includeClass: INCLUDE_CLASS,
            onChange: () => {
                this.applyVltBar();
                this.pruneInactiveZeroChips(vltRow.chips, VLT_CHIP_SEL, () =>
                    renderVltChips(vltRow.chips)
                );
                this.notifyFilterChanged();
            },
            onRefresh: () => renderVltChips(vltRow.chips)
        });

        // 外层筛选栈绑定空白区双击全清：双击任意一行标签旁或栈内空白处即一键重置全部三栏
        bindFilterContainerClear(stack);
        attachFilterShell(stack, {
            theme: 'missav',
            persistExpanded: true,
            countItems: () => {
                const thumbs = document.querySelectorAll<HTMLElement>('.thumbnail.group');
                let visible = 0;
                for (const thumb of Array.from(thumbs)) {
                    const cell = getMissavGridCell(thumb);
                    if (cell.style.display !== 'none') visible++;
                }
                return { visible, total: thumbs.length };
            }
        });

        this.renderAllBars();
    }

    /** 创建底部「补齐 MissAV 收藏」快捷按钮（复用事件通信，零跨域依赖）。 */
    private createSyncSavedButton(): HTMLButtonElement {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'jhs-missav-sync-saved-btn';
        btn.title = '全量抓取 MissAV 收藏页并写入本地缓存与 JavDB 镜像';
        btn.setAttribute('aria-label', '一键补齐 MissAV 收藏记录到缓存');
        btn.setAttribute('aria-busy', 'false');

        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('class', 'jhs-missav-sync-saved-icon');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('width', '13');
        svg.setAttribute('height', '13');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        const path1 = document.createElementNS(svgNS, 'path');
        path1.setAttribute('d', 'M21 12a9 9 0 1 1-2.64-6.36');
        const path2 = document.createElementNS(svgNS, 'path');
        path2.setAttribute('d', 'M21 3v6h-6');
        svg.append(path1, path2);

        const label = document.createElement('span');
        label.className = 'jhs-missav-sync-saved-label';
        label.textContent = '补齐 MissAV 收藏';
        btn.append(svg, label);

        this.supervisor.addEventListener(btn, 'click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (btn.disabled) return;
            document.dispatchEvent(new CustomEvent(SAVED_REQUEST_SYNC_EVENT));
        });
        // 阻止双击冒泡到筛选栈空白区清空全部筛选条件
        this.supervisor.addEventListener(btn, 'dblclick', (event) => {
            event.stopPropagation();
        });
        this.supervisor.addEventListener(document, SAVED_SYNC_STATE_EVENT, (event) => {
            const syncing = Boolean((event as CustomEvent<{ syncing?: boolean }>).detail?.syncing);
            btn.disabled = syncing;
            btn.classList.toggle('is-syncing', syncing);
            btn.setAttribute('aria-busy', String(syncing));
            label.textContent = syncing ? '同步收藏中…' : '补齐 MissAV 收藏';
        });

        return btn;
    }

    /** 若存在计数归零且刚取消选中的残留芯片，触发单栏重建清理。 */
    private pruneInactiveZeroChips(
        chips: HTMLElement,
        chipSelector: string,
        rerender: () => void
    ): void {
        const hasInactiveZero = Array.from(
            chips.querySelectorAll<HTMLElement>(`${chipSelector}[data-count="0"]`)
        ).some((el) => getChipState(el, INCLUDE_CLASS) === 'none');
        if (hasInactiveZero) rerender();
    }

    /** 统一刷新全部三栏芯片（保活已包含/已排除状态）。 */
    private renderAllBars(): void {
        const statusChips = this.statusBar?.querySelector<HTMLDivElement>('.missav-status-filter-chips');
        const savedChips = this.savedBar?.querySelector<HTMLDivElement>('.missav-saved-filter-chips');
        const vltChips = this.vltBar?.querySelector<HTMLDivElement>('.missav-vlt-filter-chips');
        if (statusChips) renderStatusChips(statusChips);
        if (savedChips) renderSavedChips(savedChips);
        if (vltChips) renderVltChips(vltChips);
    }

    /** 统一重应用全部三栏筛选，并广播筛选结果变化事件。 */
    private applyAllBars(): void {
        this.applyStatusBar();
        this.applySavedBar();
        this.applyVltBar();
        this.notifyFilterChanged();
    }

    /** 派发筛选变化事件：同番号折叠等外部消费者据此重新选主卡（零跨域 import）。 */
    private notifyFilterChanged(): void {
        document.dispatchEvent(new CustomEvent(FILTER_CHANGED_EVENT));
    }

    private applyStatusBar(): void {
        if (!this.statusBar) return;
        const chips = this.statusBar.querySelectorAll<HTMLElement>(STATUS_CHIP_SEL);
        applyFilter(readFilterSelections(chips, INCLUDE_CLASS));
    }

    private applySavedBar(): void {
        if (!this.savedBar) return;
        const chips = this.savedBar.querySelectorAll<HTMLElement>(SAVED_CHIP_SEL);
        applyMissavSavedFilter(readFilterSelections(chips, INCLUDE_CLASS));
    }

    private applyVltBar(): void {
        if (!this.vltBar) return;
        const chips = this.vltBar.querySelectorAll<HTMLElement>(VLT_CHIP_SEL);
        applyMissavVltFilter(readFilterSelections(chips, INCLUDE_CLASS));
    }

    /** 启动 MutationObserver：感知状态标签、底部卡片信息区与新卡片加入，防抖刷新并重应用三栏交集。 */
    private startObserving(): void {
        this.supervisor.observe(
            document.body,
            (mutations) => {
                if (!this.observerNeedsRefresh(mutations)) return;
                if (!this.filterStack) this.tryBuild();
                clearTimeout(this.observerDebounce);
                this.observerDebounce = this.supervisor.setTimeout(() => {
                    if (!this.filterStack) return;
                    this.renderAllBars();
                    this.applyAllBars();
                }, 150);
            },
            {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['data-status', 'data-score', 'data-missav-saved', 'data-meta-sig']
            }
        );
    }

    private observerNeedsRefresh(mutations: MutationRecord[]): boolean {
        for (const mutation of mutations) {
            if (
                mutation.type === 'attributes' &&
                (mutation.attributeName === 'data-status' ||
                    mutation.attributeName === 'data-score' ||
                    mutation.attributeName === 'data-missav-saved' ||
                    mutation.attributeName === 'data-meta-sig')
            ) {
                return true;
            }
            if (mutation.type !== 'childList') continue;
            for (const node of mutation.addedNodes) {
                if (node.nodeType !== Node.ELEMENT_NODE) continue;
                const el = node as HTMLElement;
                if (el.matches?.(RELEVANT_NODE_SEL) || el.querySelector?.(RELEVANT_NODE_SEL)) {
                    return true;
                }
            }
            for (const node of mutation.removedNodes) {
                if (node.nodeType !== Node.ELEMENT_NODE) continue;
                const el = node as HTMLElement;
                if (el.matches?.(RELEVANT_NODE_SEL) || el.querySelector?.(RELEVANT_NODE_SEL)) {
                    return true;
                }
            }
        }
        return false;
    }

    destroy(): void {
        this.supervisor.abort();
        detachFilterShell(this.filterStack);
    }
}
