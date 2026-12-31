/**
 * 本地「MissAV 收藏清单」左侧「查询进度」入口与进度表浮层控制器。
 *
 * - 入口按钮挂载在公共侧栏容器 `.jhs-lp-batch-side`（复用 `ensureSideBarContainer`）；
 * - 浮层支持状态筛选、关键字搜索、单条重试与 `Escape` 关闭；
 * - 实时刷新时保留滚动位置、当前筛选与搜索焦点。
 */

import {
    SIDE_BAR_ORDER,
    registerSideBarButton,
    type SideBarButtonHandle
} from '@platform/site/side-bar-registry';

import type { MissavSavedIndex } from '@plugins/car-status-sync/missav-saved-protocol';
import { buildJavdbSearchUrl, type JavdbListMovie } from './missav-saved-list-search';

import {
    buildMissavVideoUrl,
    pickPrimaryMissavSlug
} from '@components/car-status-sync/javdb-missav-saved';
import {
    missavSavedProgressPanelHtml,
    type MissavSavedProgressCounts,
    type MissavSavedProgressRow,
    type ProgressFilterKey
} from '@components/car-status-sync/missav-saved-progress-panel';

export type ProgressSlotState =
    | { kind: 'hit'; movie: JavdbListMovie }
    | { kind: 'miss' }
    | { kind: 'pending' }
    | { kind: 'loading' }
    | { kind: 'blocked'; reason: string }
    | { kind: 'error'; reason: string };

/** 汇总全量槽位状态与详情，生成进度表渲染数据。 */
export function buildMissavSavedProgressSnapshot(
    orderedCars: readonly string[],
    slotStates: ReadonlyMap<string, ProgressSlotState>,
    index: MissavSavedIndex | null,
    missAvBaseUrl: string
): { rows: MissavSavedProgressRow[]; counts: MissavSavedProgressCounts } {
    const counts: MissavSavedProgressCounts = {
        total: orderedCars.length,
        hit: 0,
        pending: 0,
        loading: 0,
        miss: 0,
        error: 0,
        blocked: 0
    };
    const rows: MissavSavedProgressRow[] = [];
    for (let i = 0; i < orderedCars.length; i++) {
        const carNum = orderedCars[i];
        const state = slotStates.get(carNum) ?? { kind: 'pending' as const };
        counts[state.kind]++;
        const slugs = index?.byCarNum.get(carNum) ?? [];
        const primarySlug = pickPrimaryMissavSlug(slugs);
        rows.push({
            index: i + 1,
            carNum,
            state: state.kind,
            title: state.kind === 'hit' ? state.movie.title : '',
            scoreText: state.kind === 'hit' ? state.movie.scoreText : '',
            releaseDate: state.kind === 'hit' ? state.movie.releaseDate : '',
            reason: state.kind === 'error' || state.kind === 'blocked' ? state.reason : '',
            javdbUrl: state.kind === 'hit' ? state.movie.href : buildJavdbSearchUrl(carNum),
            missavUrl: primarySlug ? buildMissavVideoUrl(missAvBaseUrl, primarySlug) : ''
        });
    }
    return { rows, counts };
}

export interface ProgressPanelDataProvider {
    getRows(): { rows: MissavSavedProgressRow[]; counts: MissavSavedProgressCounts; running: boolean };
    onRetry(carNum: string): void;
}

const PROGRESS_BTN_CLASS = 'jhs-msl-progress-btn';
const PROGRESS_LAYER_CLASS = 'jhs-msl-pg-layer';

export class MissavSavedProgressController {
    private sideBtnHandle: SideBarButtonHandle | null = null;
    private layerEl: HTMLElement | null = null;
    private filter: ProgressFilterKey = 'all';
    private keyword = '';
    private disposed = false;

    private readonly onKeydown = (event: KeyboardEvent): void => {
        if (event.key === 'Escape' && this.layerEl) {
            event.stopPropagation();
            this.close();
        }
    };

    constructor(private readonly provider: ProgressPanelDataProvider) {}

    /** 向左侧常驻操作栏申报「查询进度」按钮（幂等）。 */
    mountButton(): void {
        if (this.disposed || typeof document === 'undefined') return;
        const handle = registerSideBarButton({
            id: 'msl-progress',
            order: SIDE_BAR_ORDER.mslProgress,
            group: 'page',
            act: 'msl-progress',
            label: '查询进度',
            className: this.isOpen() ? `${PROGRESS_BTN_CLASS} is-active` : PROGRESS_BTN_CLASS,
            title: '打开 MissAV 收藏清单查询进度表',
            onClick: () => {
                this.toggle();
            }
        });
        this.sideBtnHandle = handle;
    }

    isOpen(): boolean {
        return this.layerEl !== null && this.layerEl.isConnected;
    }

    toggle(): void {
        if (this.isOpen()) this.close();
        else this.open();
    }

    open(): void {
        if (this.disposed) return;
        if (!this.layerEl) {
            const layer = document.createElement('div');
            layer.className = PROGRESS_LAYER_CLASS;
            layer.addEventListener('click', (event) => {
                const target = event.target;
                if (!(target instanceof Element)) return;
                const ctrl = target.closest<HTMLElement>('[data-jhs-msl-pg]');
                if (!ctrl) return;
                const act = ctrl.dataset.jhsMslPg;
                if (act === 'close') {
                    this.close();
                } else if (act === 'filter') {
                    const next = ctrl.dataset.filter as ProgressFilterKey | undefined;
                    if (next) {
                        this.filter = next;
                        this.render(false);
                    }
                } else if (act === 'retry') {
                    const carNum = ctrl.dataset.car;
                    if (carNum) this.provider.onRetry(carNum);
                }
            });
            layer.addEventListener('input', (event) => {
                const target = event.target;
                if (!(target instanceof HTMLInputElement) || target.dataset.jhsMslPg !== 'search') return;
                this.keyword = target.value;
                this.render(true);
            });
            document.body.appendChild(layer);
            this.layerEl = layer;
            document.addEventListener('keydown', this.onKeydown);
        }
        this.sideBtnHandle?.update({ className: `${PROGRESS_BTN_CLASS} is-active` });
        this.render(false);
    }

    close(): void {
        document.removeEventListener('keydown', this.onKeydown);
        this.layerEl?.remove();
        this.layerEl = null;
        this.sideBtnHandle?.update({ className: PROGRESS_BTN_CLASS });
    }

    /** 仅当浮层打开时刷新内容，保留滚动位置与搜索输入焦点。 */
    refreshIfOpen(): void {
        if (!this.isOpen()) return;
        this.render(true);
    }

    dispose(): void {
        this.disposed = true;
        this.close();
        this.sideBtnHandle?.dispose();
        this.sideBtnHandle = null;
    }

    private render(preserveFocus: boolean): void {
        if (!this.layerEl) return;
        const prevScroll = this.layerEl.querySelector<HTMLElement>('.jhs-msl-pg-body')?.scrollTop ?? 0;
        const activeEl = document.activeElement;
        const hadSearchFocus =
            preserveFocus &&
            activeEl instanceof HTMLInputElement &&
            activeEl.dataset.jhsMslPg === 'search';
        const selStart = hadSearchFocus ? (activeEl.selectionStart ?? this.keyword.length) : 0;

        const { rows: allRows, counts, running } = this.provider.getRows();
        const kw = this.keyword.trim().toLowerCase();
        const filtered = allRows.filter((row) => {
            if (this.filter !== 'all' && row.state !== this.filter) return false;
            if (!kw) return true;
            return (
                row.carNum.toLowerCase().includes(kw) ||
                row.title.toLowerCase().includes(kw) ||
                row.reason.toLowerCase().includes(kw)
            );
        });

        this.layerEl.innerHTML = missavSavedProgressPanelHtml({
            rows: filtered,
            counts,
            filter: this.filter,
            keyword: this.keyword,
            running
        });

        const body = this.layerEl.querySelector<HTMLElement>('.jhs-msl-pg-body');
        if (body) body.scrollTop = prevScroll;
        if (hadSearchFocus) {
            const input = this.layerEl.querySelector<HTMLInputElement>('[data-jhs-msl-pg="search"]');
            if (input) {
                input.focus();
                try {
                    input.setSelectionRange(selStart, selStart);
                } catch {
                    /* ignore */
                }
            }
        }
    }
}
