import { jsxToString } from '@platform/ui/jsx-to-string';
import type { BatchListChoice, BatchListItem, BatchListProgress, BatchRatingChoice } from '@types-app/batch-lists';

import { emptyBatchListProgress, isBatchListExecutionRunning, recoverBatchListJobs, startBatchListJob } from '@plugins/list-page/batch-lists/service';
import { progressForBatchListJobs } from '@plugins/list-page/batch-lists/executor';
import { fetchBatchListChoices } from '@plugins/list-page/batch-lists/site';
import { discardBatchListJobs, readBatchListJobs, setBatchListJobsPaused } from '@plugins/list-page/batch-lists/journal';
import { findPendingUpdateChoice } from '@plugins/list-page/batch-lists/shortcuts';
import { withBatchListOwner } from '@plugins/list-page/batch-lists/window-claim';

import { BatchListsDialogShell, BatchListsFloatingButton, BatchListsNotice, BatchListsPicker, BatchListsProgress,
    getBatchListProgressState } from '@components/list-page/batch-lists-dialog';

import batchListsCss from '@styles/list-page/batch-lists.css?raw';

let activeDialog: HTMLDialogElement | null = null;
let activePromise: Promise<void> | null = null;
let restoreActiveDialog: (() => void) | null = null;

interface BatchStartParams {
    selected: BatchListChoice[];
    desired: boolean;
    rating?: BatchRatingChoice;
}

/** 模态窗口句柄：执行、收起与结果均操作同一个窗口实例。 */
interface BatchDialogView {
    dialog: HTMLDialogElement;
    body: HTMLElement;
    live: HTMLElement;
    closed: Promise<void>;
    close: () => void;
    isMinimized: () => boolean;
    getProgress: () => BatchListProgress;
    renderResult: (progress: BatchListProgress, error?: string) => void;
    renderNotice: (title: string, message: string) => void;
    updateFloating: (progress: BatchListProgress, executing: boolean, error: string, stopping: boolean) => void;
    isRunning: () => boolean;
    setStopHandler: (handler: () => void) => void;
    setRunning: (value: boolean) => void;
}

export function isBatchListDialogOpen(): boolean {
    return activeDialog?.isConnected === true;
}

/** 活跃页面拥有执行锁时不提供恢复入口；手动停止的任务仍可继续。 */
async function hasRecoverableJobs(): Promise<boolean> {
    try {
        if (await isBatchListExecutionRunning()) return false;
        return readBatchListJobs('pending').length > 0;
    } catch (error: unknown) {
        clog.error('[批量清单] 无法读取未完成操作', error);
        return false;
    }
}

/** 仅把用户本轮显式选择的评价交给组合任务，不触发旧快捷评价路径。 */
function readSelectedRating(container: HTMLElement): BatchRatingChoice | undefined {
    const kind = container.querySelector<HTMLSelectElement>('#jhs-batch-rating-kind')?.value;
    if (kind === 'favorite') return { kind, score: 0 };
    if (kind === 'watched') {
        const score = Number(container.querySelector<HTMLSelectElement>('#jhs-batch-rating-score')?.value ?? 0);
        return { kind, score };
    }
    return undefined;
}

/** 搜索仅隐藏目录行，所有勾选仍保留并作为同一个任务提交。 */
function readSelectedLists(container: HTMLElement, choices: BatchListChoice[]): BatchListChoice[] {
    const selectedIds = new Set(Array.from(
        container.querySelectorAll<HTMLInputElement>('input[name="jhs-batch-list-choice"]:checked'),
        (input) => input.value
    ));
    return choices.filter((choice) => selectedIds.has(choice.id));
}

/** 使用浏览器模态层保护焦点，不受 layer 全局关闭逻辑影响。 */
function createDialog(title: string, canMinimize = false, count?: number): BatchDialogView {
    if (typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) {
        throw new Error('当前浏览器不支持模态对话框，无法安全显示批量执行进度');
    }
    if (!document.getElementById('jhs-batch-lists-style')) {
        const style = document.createElement('style');
        style.id = 'jhs-batch-lists-style';
        style.textContent = batchListsCss;
        document.head.appendChild(style);
    }
    const dialog = document.createElement('dialog');
    dialog.id = 'jhs-batch-list-dialog';
    dialog.className = 'jhs-batch-lists-dialog';
    dialog.tabIndex = -1;
    dialog.setAttribute('aria-labelledby', 'jhs-batch-list-title');
    dialog.innerHTML = jsxToString(<BatchListsDialogShell title={title} count={count} canMinimize={canMinimize} />);
    const floatingContainer = document.createElement('div');
    if (canMinimize) floatingContainer.innerHTML = jsxToString(<BatchListsFloatingButton />);
    const floating = floatingContainer.querySelector<HTMLButtonElement>('button');
    const body = dialog.querySelector<HTMLElement>('[data-role="batch-list-body"]')!;
    const live = dialog.querySelector<HTMLElement>('[data-role="batch-list-live"]')!;
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    let lastProgress = emptyBatchListProgress();
    let running = false;
    let minimized = false;
    // 原生 close 异步派发；快速展开后也要消费此前最小化产生的事件。
    let pendingMinimizeCloses = 0;
    let requestStop = (): void => undefined;
    let resolveClosed: () => void = () => undefined;
    const closed = new Promise<void>((resolve) => { resolveClosed = resolve; });
    const beforeUnload = (event: BeforeUnloadEvent): void => {
        if (!running) return;
        event.preventDefault();
        event.returnValue = '';
    };
    const close = (): void => {
        if (running) requestStop();
        else dialog.close();
    };
    const onEscape = (event: KeyboardEvent): void => {
        if (event.key !== 'Escape' || minimized) return;
        // window 捕获先于项目既有的 document 捕获关闭器，避免关掉底下的 layer。
        event.preventDefault();
        event.stopImmediatePropagation();
        close();
    };
    window.addEventListener('keydown', onEscape, true);
    window.addEventListener('beforeunload', beforeUnload);
    dialog.addEventListener('cancel', (event) => {
        event.preventDefault();
        close();
    });
    dialog.addEventListener('click', (event) => {
        const minimize = (event.target as Element).closest('[data-list-act="minimize"]');
        if (minimize && floating && !minimized) {
            minimized = true;
            floating.hidden = false;
            floating.setAttribute('aria-expanded', 'false');
            pendingMinimizeCloses++;
            dialog.close();
            floating.focus();
            return;
        }
        const button = (event.target as Element).closest<HTMLButtonElement>('[data-list-act="stop"]');
        if (button && !button.disabled && running) requestStop();
    });
    dialog.addEventListener('close', () => {
        if (pendingMinimizeCloses > 0) {
            pendingMinimizeCloses--;
            return;
        }
        // 手动关闭也仅请求停止后续执行；保留遮罩直到已发出的请求完成确认。
        if (running && dialog.isConnected) {
            requestStop();
            dialog.showModal();
            return;
        }
        window.removeEventListener('keydown', onEscape, true);
        window.removeEventListener('beforeunload', beforeUnload);
        dialog.remove();
        floating?.remove();
        if (activeDialog === dialog) {
            activeDialog = null;
            restoreActiveDialog = null;
        }
        activePromise = null;
        returnFocus?.focus();
        resolveClosed();
    });
    const restore = (): void => {
        if (!minimized || !dialog.isConnected || !floating) return;
        minimized = false;
        floating.hidden = true;
        floating.setAttribute('aria-expanded', 'true');
        floating.classList.remove('is-unread');
        dialog.showModal();
        dialog.querySelector<HTMLElement>('[data-role="progress-heading"]')?.focus();
    };
    const updateFloating = (progress: BatchListProgress, executing: boolean, error: string, stopping: boolean): void => {
        lastProgress = progress;
        if (!floating) return;
        const { state, tone } = getBatchListProgressState(progress, executing, error, stopping);
        floating.querySelector('[data-role="floating-state"]')!.textContent = state;
        floating.querySelector('[data-role="floating-progress"]')!.textContent = `${progress.done} / ${progress.total} · ${executing ? '点击展开' : '查看结果'}`;
        const bar = floating.querySelector<HTMLElement>('[data-role="floating-bar"]');
        if (bar) bar.style.width = `${progress.total > 0 ? Math.min(100, Math.round(progress.done / progress.total * 100)) : 0}%`;
        for (const value of ['is-running', 'is-success', 'is-warning', 'is-error']) {
            floating.classList.toggle(value, value === `is-${tone}`);
        }
        floating.classList.toggle('is-unread', minimized && !executing);
    };
    const renderResult = (progress: BatchListProgress, error = ''): void => {
        if (!dialog.isConnected) return;
        lastProgress = progress;
        body.innerHTML = jsxToString(<BatchListsProgress progress={progress} running={false} error={error} />);
        updateFloating(progress, false, error, false);
        const { state } = getBatchListProgressState(progress, false, error);
        live.textContent = `${state}。${progress.current || ''}`;
        if (!minimized) body.querySelector<HTMLElement>('[data-list-act="close"]')?.focus();
    };
    const renderNotice = (title: string, message: string): void => {
        if (!dialog.isConnected) return;
        body.innerHTML = jsxToString(<BatchListsNotice title={title} message={message} />);
        live.textContent = title;
        if (floating) {
            floating.querySelector('[data-role="floating-state"]')!.textContent = title;
            floating.querySelector('[data-role="floating-progress"]')!.textContent = '点击展开';
            for (const value of ['is-running', 'is-success', 'is-error']) floating.classList.remove(value);
            floating.classList.add('is-warning');
            floating.classList.remove('is-unread');
        }
        if (!minimized) body.querySelector<HTMLElement>('[data-list-act="close"]')?.focus();
    };
    document.body.appendChild(dialog);
    if (floating) {
        document.body.appendChild(floating);
        floating.addEventListener('click', restore);
    }
    activeDialog = dialog;
    restoreActiveDialog = restore;
    dialog.showModal();
    // 与真正关闭绑定；最小化触发的原生 close 不会释放占位。
    const released = navigator.locks ? withBatchListOwner(() => closed).catch((error) => {
        clog.error('[批量清单] 窗口占位失败', error);
        return closed;
    }) : closed;
    return {
        dialog, body, live, closed: released, close,
        isMinimized: (): boolean => minimized,
        getProgress: (): BatchListProgress => lastProgress,
        renderResult,
        renderNotice,
        updateFloating,
        isRunning: (): boolean => running,
        setStopHandler: (handler: () => void): void => { requestStop = handler; },
        setRunning: (value: boolean): void => { running = value; }
    };
}

/** 本轮错误保留最后已观察到的计数，不把异常包装成完成。 */
async function executeInDialog(
    view: BatchDialogView,
    work: (notify: (progress: BatchListProgress) => void, signal?: AbortSignal) => Promise<BatchListProgress>
): Promise<void> {
    if (view.isRunning()) return;
    view.setRunning(true);
    const controller = new AbortController();
    let stopping = false;
    let progress = emptyBatchListProgress();
    const render = (running: boolean, error = ''): void => {
        const active = document.activeElement;
        const action = active instanceof HTMLElement && view.body.contains(active)
            ? active.closest<HTMLElement>('[data-list-act]')?.dataset.listAct : undefined;
        view.body.innerHTML = jsxToString(<BatchListsProgress progress={progress} running={running} stopping={stopping} error={error} />);
        view.updateFloating(progress, running, error, stopping);
        if (action) view.body.querySelector<HTMLElement>(`[data-list-act="${action}"]`)?.focus();
        const { state } = getBatchListProgressState(progress, running, error, stopping);
        view.live.textContent = `${state}。${progress.current || ''}`;
    };
    view.setStopHandler(() => {
        if (controller.signal.aborted) return;
        stopping = true;
        controller.abort();
        render(true);
        if (!view.isMinimized()) view.dialog.focus();
    });
    render(true);
    if (!view.isMinimized()) view.dialog.focus();
    let errorText = '';
    try {
        progress = await work((value) => { progress = value; render(true); }, controller.signal);
    } catch (error: unknown) {
        errorText = error instanceof Error ? error.message : String(error);
        clog.error('[批量清单] 执行未完成', error);
    } finally {
        view.setRunning(false);
        view.setStopHandler(() => undefined);
        // 结算后不再有等待中的请求；避免结果态继续显示停止占位。
        stopping = false;
        if (!errorText && progress.total === 0 && progress.phase === 'done' && !progress.stopped) {
            view.renderNotice('没有可恢复的任务', '未找到待继续的持久任务，可能已在其他标签页完成。');
        } else {
            render(false, errorText);
        }
        if (!view.isMinimized()) view.body.querySelector<HTMLButtonElement>('[data-list-act="close"]')?.focus();
    }
}

/** 暂停当前任务，并保留可手动继续的记录；关闭结果窗后不再自动重试。 */
async function pauseBatchDialog(view: BatchDialogView): Promise<void> {
    const progress = view.getProgress();
    const ids = progress.jobIds ?? [];
    if (!ids.length) {
        view.renderNotice('没有可暂停的任务', '这次执行没有写入可恢复的持久任务。');
        return;
    }
    const button = view.body.querySelector<HTMLButtonElement>('[data-list-act="pause"]');
    if (button) button.disabled = true;
    try {
        const fresh = await setBatchListJobsPaused(new Set(ids), true, { newIntent: true });
        if (!view.dialog.isConnected) return;
        if (!fresh.length) {
            view.renderNotice('没有可暂停的任务', '未找到待暂停的持久任务，可能已在其他标签页完成。');
            return;
        }
        const remaining = progressForBatchListJobs(fresh);
        view.renderResult({ ...progress, pending: remaining.pending, ratingPending: remaining.ratingPending,
            jobIds: remaining.jobIds, stopped: true, phase: 'done', current: '已暂停自动恢复，未完成记录已保留' }, '');
    } catch (error: unknown) {
        view.renderResult(progress, '暂停失败：' + (error instanceof Error ? error.message : String(error)));
    }
}

/** 放弃当前结果中的未完成任务；只撤销这些任务的恢复资格，其他任务仍可自动恢复。 */
async function discardBatchDialog(view: BatchDialogView): Promise<void> {
    const progress = view.getProgress();
    const ids = progress.pendingJobIds ?? progress.jobIds ?? [];
    if (!ids.length) {
        view.renderNotice('没有可放弃的任务', '这次执行没有写入可放弃的持久任务。');
        return;
    }
    const button = view.body.querySelector<HTMLButtonElement>('[data-list-act="discard"]');
    if (button) button.disabled = true;
    try {
        const fresh = await discardBatchListJobs(new Set(ids));
        if (!view.dialog.isConnected) return;
        if (!fresh.length) {
            view.renderNotice('没有可放弃的任务', '未找到可放弃的持久任务，可能已在其他标签页完成。');
            return;
        }
        view.renderNotice('已放弃未完成任务', '这些任务不再自动恢复，其他任务仍会继续自动恢复。');
    } catch (error: unknown) {
        view.renderResult(progress, '放弃失败：' + (error instanceof Error ? error.message : String(error)));
    }
}

/** 独立恢复窗口允许收起；主动设置窗口的权限始终保持不变。 */
export async function runBatchListProgress(
    work: (notify: (progress: BatchListProgress) => void, signal?: AbortSignal) => Promise<BatchListProgress>,
    title = '恢复批量清单操作'
): Promise<void> {
    if (isBatchListDialogOpen()) return activePromise ?? Promise.resolve();
    const view = createDialog(title, true);
    activePromise = view.closed;
    view.dialog.addEventListener('click', (event) => {
        const action = (event.target as Element).closest<HTMLElement>('[data-list-act]')?.dataset.listAct;
        if (action === 'close') view.close();
        if (action === 'pause') void pauseBatchDialog(view);
        if (action === 'discard') void discardBatchDialog(view);
        if (action === 'retry') {
            const ids = view.getProgress().jobIds ?? [];
            if (!ids.length) {
                view.renderNotice('没有可恢复的任务', '这次恢复没有登记到具体任务，已保留原记录。');
                return;
            }
            void executeInDialog(view, (notify, signal) => recoverBatchListJobs(notify, true, signal, new Set(ids)));
        }
    });
    await executeInDialog(view, work);
    await view.closed;
}

/** 目录加载完成前没有可提交的目标；首次读取与重新读取共用同一流程。 */
async function loadPickerChoices(
    view: BatchDialogView,
    items: BatchListItem[],
    state: { choices: BatchListChoice[]; quick: BatchListChoice | null }
): Promise<void> {
    state.choices = [];
    state.quick = null;
    view.body.innerHTML = jsxToString(<BatchListsPicker choices={[]} loading error="" />);
    view.dialog.focus();
    try {
        const choices = await Promise.race([
            fetchBatchListChoices(items[0].videoId),
            view.closed.then(() => null)
        ]);
        if (!choices || !view.dialog.isConnected) return;
        const hasRecoverable = await hasRecoverableJobs();
        if (!view.dialog.isConnected) return;
        const quick = findPendingUpdateChoice(choices);
        state.choices = choices;
        state.quick = quick ?? null;
        view.body.innerHTML = jsxToString(<BatchListsPicker choices={choices} loading={false} error="" hasRecoverable={hasRecoverable} quickTarget={quick?.name ?? ''} />);
        const search = view.body.querySelector<HTMLInputElement>('#jhs-batch-list-search');
        if (!search) return;
        const rows = Array.from(view.body.querySelectorAll<HTMLElement>('.jhs-batch-lists-choice'));
        const choiceNames = new Map(choices.map((choice) => [choice.id, choice.name.toLocaleLowerCase()]));
        search.addEventListener('input', () => {
            const query = search.value.trim().toLocaleLowerCase();
            rows.forEach((row) => {
                const id = row.querySelector<HTMLInputElement>('input')?.value ?? '';
                row.hidden = !(choiceNames.get(id) ?? '').includes(query);
            });
            const noMatches = view.body.querySelector<HTMLElement>('[data-role="no-matches"]');
            if (noMatches) noMatches.hidden = rows.some((row) => !row.hidden);
        });
        search.focus();
    } catch (error: unknown) {
        const hasRecoverable = await hasRecoverableJobs();
        if (view.dialog.isConnected) {
            view.body.innerHTML = jsxToString(<BatchListsPicker choices={[]} loading={false} error={'无法读取网站清单：' + (error instanceof Error ? error.message : String(error))} hasRecoverable={hasRecoverable} />);
        }
    }
}

export async function openBatchListDialog(items: BatchListItem[]): Promise<void> {
    if (isBatchListDialogOpen()) {
        restoreActiveDialog?.();
        return activePromise ?? Promise.resolve();
    }
    if (items.length === 0 || !items[0].videoId) throw new Error('请先选择具有有效影片信息的视频');
    const view = createDialog('批量设置评价与清单', false, items.length);
    activePromise = view.closed;
    const state: { choices: BatchListChoice[]; quick: BatchListChoice | null } = { choices: [], quick: null };
    let lastStart: BatchStartParams | null = null;
    let persistedJobId = '';
    const beginStart = (params: BatchStartParams): void => {
        lastStart = params;
        persistedJobId = '';
        void executeInDialog(view, (notify, signal) => startBatchListJob(items, params.selected, params.desired,
            notify, signal, params.rating, (id) => { persistedJobId = id; }));
    };
    const retryCurrent = (): void => {
        if (persistedJobId) {
            void executeInDialog(view, (notify, signal) =>
                recoverBatchListJobs(notify, true, signal, new Set([persistedJobId])));
            return;
        }
        if (lastStart) {
            // 预写前失败时进度已带临时 id，但日志中还没有任务；重跑原 start 而不是空恢复。
            beginStart(lastStart);
            return;
        }
        const targetIds = view.getProgress().jobIds ?? [];
        if (targetIds.length) {
            void executeInDialog(view, (notify, signal) => recoverBatchListJobs(notify, true, signal, new Set(targetIds)));
            return;
        }
        view.renderNotice('没有可恢复的任务', '未找到待继续的持久任务，可能已在其他标签页完成。');
    };
    view.dialog.addEventListener('click', (event) => {
        const button = (event.target as Element).closest<HTMLButtonElement>('[data-list-act]');
        if (!button || button.disabled) return;
        const action = button.dataset.listAct;
        if (action === 'close') {
            view.close();
            return;
        }
        if (action === 'reload') {
            void loadPickerChoices(view, items, state);
            return;
        }
        if (action === 'pause') {
            void pauseBatchDialog(view);
            return;
        }
        if (action === 'discard') {
            void discardBatchDialog(view);
            return;
        }
        if (action === 'retry') {
            retryCurrent();
            return;
        }
        if (action === 'resume') {
            view.dialog.querySelector('h2')!.textContent = '继续未完成操作';
            // 全局恢复可能包含其他批次，不能再声称“已选 N 部视频”。
            view.dialog.querySelector('.jhs-batch-lists-context')?.remove();
            lastStart = null;
            persistedJobId = '';
            void executeInDialog(view, (notify, signal) => recoverBatchListJobs(notify, true, signal));
            return;
        }
        const start = view.body.querySelector<HTMLButtonElement>('[data-list-act="start"]');
        if (action === 'pending') {
            const quick = state.quick;
            if (!quick) return;
            if (start) start.disabled = true;
            beginStart({ selected: [quick], desired: true, rating: { kind: 'favorite', score: 0 } });
            return;
        }
        if (!start || action !== 'start' || start.disabled) return;
        const selected = readSelectedLists(view.body, state.choices);
        if (selected.length === 0) return;
        const desired = view.body.querySelector<HTMLInputElement>('input[name="jhs-batch-list-direction"]:checked')?.value !== 'remove';
        const rating = readSelectedRating(view.body);
        start.disabled = true;
        beginStart({ selected, desired, rating });
    });
    view.body.addEventListener('change', () => {
        const watched = view.body.querySelector<HTMLSelectElement>('#jhs-batch-rating-kind')?.value === 'watched';
        const scoreRow = view.body.querySelector<HTMLElement>('.jhs-batch-lists-rating-score');
        const score = view.body.querySelector<HTMLSelectElement>('#jhs-batch-rating-score');
        if (scoreRow) scoreRow.hidden = !watched;
        if (score) score.disabled = !watched;
        const selected = readSelectedLists(view.body, state.choices);
        const start = view.body.querySelector<HTMLButtonElement>('[data-list-act="start"]');
        if (start) start.disabled = selected.length === 0;
        const target = view.body.querySelector<HTMLElement>('[data-role="selected-target"]');
        if (target) {
            const summary = selected.length > 0
                ? `已选 ${selected.length} 个清单：${selected.map((choice) => choice.name).join('、')}`
                : '尚未选择清单';
            target.textContent = summary;
            target.title = selected.length > 0 ? summary : '';
            target.classList.toggle('is-selected', selected.length > 0);
        }
        const groups = selected.filter((choice) => choice.group);
        const behavior = view.body.querySelector<HTMLElement>('[data-role="group-behavior"]');
        if (behavior) {
            behavior.hidden = groups.length === 0;
            const removing = view.body.querySelector<HTMLInputElement>('input[name="jhs-batch-list-direction"]:checked')?.value === 'remove';
            behavior.textContent = groups.length === 0 ? '' : removing
                ? `所选 ${groups.length} 个清单组分别移出组内已关联的清单。`
                : `所选 ${groups.length} 个清单组分别自动分配到可用清单，全部满员时自动续建。`;
        }
    });
    await loadPickerChoices(view, items, state);
    await view.closed;
}
