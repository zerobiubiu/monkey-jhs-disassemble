/**
 * 视频流筛选统一壳层（双层工具条 + 维度 Popover + 按需收起/展开面板 + 已选摘要条）。
 *
 * 设计要点：
 * - 非侵入式挂载：`toolbar` 与 `activeStrip` 作为 `stack` 的紧邻前后兄弟，绝不污染 `stack.children`，
 *   完整保留既有 `placeFilterBar` / `applyFilterStackOrder` / `clearFilterContainer` 与所有筛选栏契约；
 * - 默认展开，顶部工具条保持极简克制；收起后点击维度胶囊直接托起原 `bar` 作为 Popover 浮层；
 * - 双站同构：`theme: 'javdb' | 'missav'`，支持 JavDB 亮/暗（含每周推荐独立 `FilterScope`）与 MissAV Nord 暗色。
 */
import {
    FILTER_CHANGE_EVENT,
    clearFilterBar,
    clearFilterContainer,
    refreshOtherFilterBars
} from '@platform/site/filter-chips';
import {
    collectDimensionSnapshots,
    loadFilterShellExpanded,
    saveFilterShellExpanded,
    type FilterDimensionSnapshot,
    type FilterItemCount
} from '@platform/site/filter-shell-state';

/** 筛选壳层配置选项。 */
export interface FilterShellOptions {
    /** 视觉主题族（决定配色与圆角体系）。 */
    theme: 'javdb' | 'missav';
    /** 是否持久化展开/收起状态（主列表为 true，浮层等独立作用域为 false）。 */
    persistExpanded?: boolean;
    /** 未持久化时的默认展开状态（默认 true = 展开）。 */
    defaultExpanded?: boolean;
    /** 若属于局部作用域（如每周推荐浮层），为壳层节点打上隔离标记避免串入主页面查询。 */
    scoped?: boolean;
    /** 可选：实时统计当前可见/总卡片数（用于工具条右侧命中计数器）。 */
    countItems?: () => FilterItemCount;
}

/** 筛选壳层句柄。 */
export interface FilterShellHandle {
    refresh: () => void;
    destroy: () => void;
}

const POPOVER_ATTR = 'data-jhs-fs-popover';
const EXPANDED_ATTR = 'data-jhs-fs-expanded';
const THEME_ATTR = 'data-jhs-fs-theme';
const HAS_ACTIVE_ATTR = 'data-jhs-fs-has-active';
const POPOVER_ACTIVE_ATTR = 'data-jhs-fs-popover-active';
const POP_HEAD_CLASS = 'jhs-fs-pop-head';

const shells = new WeakMap<HTMLElement, FilterShellController>();

class FilterShellController {
    private toolbar: HTMLDivElement;
    private facetsBox: HTMLDivElement;
    private meterEl: HTMLSpanElement;
    private resetBtn: HTMLButtonElement;
    private expandBtn: HTMLButtonElement;

    private expanded: boolean;
    private openBar: HTMLElement | null = null;
    private popHeadEl: HTMLDivElement | null = null;

    private observer: MutationObserver;
    private syncScheduled = false;
    private disposed = false;

    constructor(
        private stack: HTMLElement,
        private options: FilterShellOptions
    ) {
        this.expanded = options.persistExpanded
            ? loadFilterShellExpanded()
            : (options.defaultExpanded ?? true);

        // 1) 构建顶部工具条（展开态极简低存在感，收起态展示维度胶囊）
        this.toolbar = document.createElement('div');
        this.toolbar.className = 'jhs-fs-toolbar';
        this.toolbar.setAttribute(THEME_ATTR, options.theme);
        if (options.scoped) this.toolbar.dataset.jhsFilterScope = 'shell';

        this.facetsBox = document.createElement('div');
        this.facetsBox.className = 'jhs-fs-facets';

        const actionsBox = document.createElement('div');
        actionsBox.className = 'jhs-fs-actions';

        this.meterEl = document.createElement('span');
        this.meterEl.className = 'jhs-fs-meter';
        this.meterEl.hidden = true;

        this.resetBtn = document.createElement('button');
        this.resetBtn.type = 'button';
        this.resetBtn.className = 'jhs-fs-btn jhs-fs-btn-ghost jhs-fs-reset-btn';
        this.resetBtn.textContent = '重置';
        this.resetBtn.hidden = true;

        this.expandBtn = document.createElement('button');
        this.expandBtn.type = 'button';
        this.expandBtn.className = 'jhs-fs-expand-btn';
        this.expandBtn.innerHTML =
            '<svg class="jhs-fs-chevron" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">' +
            '<path d="M2.5 4.25L6 7.75L9.5 4.25" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
            '</svg>';

        actionsBox.append(this.meterEl, this.resetBtn, this.expandBtn);
        this.toolbar.append(this.facetsBox, actionsBox);

        // 2) 标记栈容器并挂载工具条
        this.stack.setAttribute(THEME_ATTR, options.theme);
        this.stack.setAttribute(EXPANDED_ATTR, String(this.expanded));
        this.ensureMounted();

        // 4) 绑定事件
        this.bindEvents();

        // 5) 观察栈容器子栏与芯片变化（芯片刷新/跨标签页同步/拖拽排序）
        this.observer = new MutationObserver(() => this.scheduleSync());
        this.observer.observe(this.stack, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['data-filter-state', 'data-count', 'class']
        });

        this.syncNow();
    }

    updateOptions(options: FilterShellOptions): void {
        this.options = options;
        this.ensureMounted();
        this.scheduleSync();
    }

    ensureMounted(): void {
        if (!this.stack.parentElement) return;
        if (this.toolbar.parentElement !== this.stack.parentElement) {
            this.stack.insertAdjacentElement('beforebegin', this.toolbar);
        }
    }

    scheduleSync(): void {
        if (this.disposed || this.syncScheduled) return;
        this.syncScheduled = true;
        queueMicrotask(() => {
            this.syncScheduled = false;
            if (!this.disposed) this.syncNow();
        });
    }

    private bindEvents(): void {
        this.expandBtn.addEventListener('click', () => {
            this.expanded = !this.expanded;
            this.closePopover();
            if (this.options.persistExpanded) {
                saveFilterShellExpanded(this.expanded);
            }
            this.syncNow();
        });

        this.resetBtn.addEventListener('click', () => {
            clearFilterContainer(this.stack);
            this.scheduleSync();
        });

        this.stack.addEventListener(FILTER_CHANGE_EVENT, (event: Event) => {
            const detail = (event as CustomEvent<{ bar?: Element; cleared?: boolean }>).detail;
            if (!detail?.cleared) {
                refreshOtherFilterBars(this.stack, detail?.bar);
            }
            this.scheduleSync();
        });

        document.addEventListener('click', this.onDocumentClick, true);
        document.addEventListener('keydown', this.onDocumentKeydown, true);
    }

    private onDocumentClick = (event: MouseEvent): void => {
        if (!this.openBar) return;
        const target = event.target instanceof Node ? event.target : null;
        if (!target) return;
        if (this.openBar.contains(target) || this.facetsBox.contains(target)) return;
        this.closePopover();
    };

    private onDocumentKeydown = (event: KeyboardEvent): void => {
        if (event.key !== 'Escape' || !this.openBar) return;
        event.stopPropagation();
        this.closePopover();
    };

    private togglePopover(bar: HTMLElement, triggerBtn: HTMLButtonElement): void {
        if (this.openBar === bar) {
            this.closePopover();
            return;
        }
        this.closePopover();
        this.openBar = bar;
        bar.setAttribute(POPOVER_ATTR, 'open');
        this.stack.setAttribute(POPOVER_ACTIVE_ATTR, 'true');

        const stackRect = this.stack.getBoundingClientRect();
        const btnRect = triggerBtn.getBoundingClientRect();
        const rawLeft = Math.max(0, Math.round(btnRect.left - stackRect.left));
        const maxLeft = Math.max(0, Math.round(stackRect.width - 300));
        bar.style.setProperty('--jhs-pop-left', `${Math.min(rawLeft, maxLeft)}px`);

        this.syncPopoverHead();
        this.syncNow();
    }

    private closePopover(): void {
        if (!this.openBar) return;
        const bar = this.openBar;
        this.openBar = null;
        bar.removeAttribute(POPOVER_ATTR);
        bar.style.removeProperty('--jhs-pop-left');
        this.removePopoverHead();
        this.stack.removeAttribute(POPOVER_ACTIVE_ATTR);
        this.syncNow();
    }

    private removePopoverHead(): void {
        if (this.popHeadEl) {
            this.popHeadEl.remove();
            this.popHeadEl = null;
        }
    }

    private syncPopoverHead(): void {
        if (!this.openBar) {
            this.removePopoverHead();
            return;
        }
        const bar = this.openBar;
        const snap = collectDimensionSnapshots(this.stack).find((s) => s.bar === bar);
        if (!snap) {
            this.closePopover();
            return;
        }

        const needClear = snap.includedCount + snap.excludedCount > 0;
        if (!this.popHeadEl || this.popHeadEl.parentElement !== bar) {
            this.removePopoverHead();
            const head = document.createElement('div');
            head.className = POP_HEAD_CLASS;

            const title = document.createElement('span');
            title.className = 'jhs-fs-pop-title';
            title.textContent = `${snap.label}筛选`;
            head.appendChild(title);

            const clearBtn = document.createElement('button');
            clearBtn.type = 'button';
            clearBtn.className = 'jhs-fs-btn jhs-fs-btn-ghost jhs-fs-pop-clear';
            clearBtn.textContent = '清空';
            clearBtn.hidden = !needClear;
            clearBtn.addEventListener('click', () => {
                clearFilterBar(bar);
                this.scheduleSync();
            });
            head.appendChild(clearBtn);

            bar.insertAdjacentElement('afterbegin', head);
            this.popHeadEl = head;
        } else {
            const clearBtn = this.popHeadEl.querySelector<HTMLButtonElement>('.jhs-fs-pop-clear');
            if (clearBtn) clearBtn.hidden = !needClear;
        }
    }

    private syncNow(): void {
        if (this.disposed) return;
        this.ensureMounted();

        const snapshots = collectDimensionSnapshots(this.stack);
        const activeCount = snapshots.reduce((sum, s) => sum + s.includedCount + s.excludedCount, 0);
        const hasAnyDimension = snapshots.length > 0;
        const hasInlineExtra = Boolean(this.stack.querySelector('.jhs-missav-group-inline-toggle'));

        const showShell = hasAnyDimension || hasInlineExtra;
        this.toolbar.hidden = !showShell;
        if (!showShell) return;

        if (this.openBar && (!this.openBar.isConnected || !snapshots.some((s) => s.bar === this.openBar))) {
            this.closePopover();
            return;
        }

        this.stack.setAttribute(EXPANDED_ATTR, String(this.expanded));
        this.stack.setAttribute(HAS_ACTIVE_ATTR, String(activeCount > 0));
        this.toolbar.setAttribute(EXPANDED_ATTR, String(this.expanded));
        this.toolbar.setAttribute(HAS_ACTIVE_ATTR, String(activeCount > 0));

        this.facetsBox.hidden = this.expanded;
        this.resetBtn.hidden = this.expanded || activeCount === 0;
        this.expandBtn.setAttribute('aria-expanded', String(this.expanded));
        this.expandBtn.setAttribute('aria-label', this.expanded ? '收起筛选' : '展开筛选');
        this.expandBtn.title = this.expanded ? '收起筛选' : '展开筛选';

        if (!this.expanded) {
            this.renderFacetButtons(snapshots);
        }

        this.renderMeter();

        if (this.openBar) {
            this.syncPopoverHead();
        }
    }

    private renderFacetButtons(snapshots: FilterDimensionSnapshot[]): void {
        const frag = document.createDocumentFragment();
        for (const snap of snapshots) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'jhs-fs-btn jhs-fs-facet-btn';
            const isOpen = this.openBar === snap.bar;
            const total = snap.includedCount + snap.excludedCount;
            if (isOpen || total > 0) btn.classList.add('is-active');
            btn.setAttribute('aria-expanded', String(isOpen));

            const label = document.createElement('span');
            label.textContent = snap.label;
            btn.appendChild(label);

            if (snap.includedCount > 0) {
                const badge = document.createElement('span');
                badge.className = 'jhs-fs-badge';
                badge.textContent = String(snap.includedCount);
                btn.appendChild(badge);
            }
            if (snap.excludedCount > 0) {
                const badge = document.createElement('span');
                badge.className = 'jhs-fs-badge is-danger';
                badge.textContent = `−${snap.excludedCount}`;
                btn.appendChild(badge);
            }

            const caret = document.createElement('span');
            caret.className = 'jhs-fs-caret';
            caret.textContent = isOpen ? '▴' : '▾';
            btn.appendChild(caret);

            btn.addEventListener('click', () => this.togglePopover(snap.bar, btn));
            frag.appendChild(btn);
        }
        this.facetsBox.replaceChildren(frag);
    }

    private renderMeter(): void {
        if (!this.options.countItems || this.expanded) {
            this.meterEl.hidden = true;
            return;
        }
        const { visible, total } = this.options.countItems();
        if (total <= 0) {
            this.meterEl.hidden = true;
            return;
        }
        this.meterEl.hidden = false;
        this.meterEl.textContent = '';
        const strong = document.createElement('strong');
        strong.textContent = String(visible);
        this.meterEl.append(document.createTextNode('显示 '), strong, document.createTextNode(` / ${total}`));
    }

    destroy(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.closePopover();
        this.observer.disconnect();
        document.removeEventListener('click', this.onDocumentClick, true);
        document.removeEventListener('keydown', this.onDocumentKeydown, true);
        this.toolbar.remove();
        this.stack.removeAttribute(EXPANDED_ATTR);
        this.stack.removeAttribute(THEME_ATTR);
        this.stack.removeAttribute(HAS_ACTIVE_ATTR);
        this.stack.removeAttribute(POPOVER_ACTIVE_ATTR);
        shells.delete(this.stack);
    }
}

/**
 * 为筛选栈容器幂等挂载统一筛选壳层。
 *
 * @param stack 筛选栈容器（`.jhs-filter-stack` / `.jhs-weekly-recommend-filters` / `.jhs-missav-filter-stack`）
 * @param options 壳层主题、持久化与计数配置
 */
export function attachFilterShell(
    stack: HTMLElement,
    options: FilterShellOptions
): FilterShellHandle {
    const existing = shells.get(stack);
    if (existing) {
        existing.updateOptions(options);
        return {
            refresh: () => existing.scheduleSync(),
            destroy: () => existing.destroy()
        };
    }

    const controller = new FilterShellController(stack, options);
    shells.set(stack, controller);
    return {
        refresh: () => controller.scheduleSync(),
        destroy: () => controller.destroy()
    };
}

/** 卸载指定筛选栈上挂载的筛选壳层（若未挂载则静默跳过）。 */
export function detachFilterShell(stack: HTMLElement | null | undefined): void {
    if (!stack) return;
    shells.get(stack)?.destroy();
}
