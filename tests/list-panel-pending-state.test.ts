// @vitest-environment jsdom
/**
 * 详情页清单面板的中间态与结果回执：
 * 1. 请求进行中显示「处理中…」+ busy 状态（勾选框降权由 CSS 承担）；
 * 2. 成功/失败后短时显示「已加入 / 已移除 / 未生效」，随后自动清除；
 * 3. 回执在面板重建（重新执行 updateListPanelEntryState）后仍可读取。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { refreshMergedRowDisplay } from '../src/plugins/detail-page-button/dpb-list-merge-ui';
import { updateListPanelEntryState } from '../src/plugins/detail-page-button/dpb-list-panel';
import {
    __resetListPanelStateForTesting,
    flashListPanelResult,
    isListPanelPending,
    markListPanelPending,
    readListPanelResult,
    withListPanelPending
} from '../src/plugins/video-lists-tag/vlt-helpers';

const LIST_ID = 'L1';

function renderRow(): HTMLInputElement {
    document.body.innerHTML = `<div class="jhs-list-panel"><div class="jhs-list-panel__items">
        <div class="jhs-list-item" data-list-id="${LIST_ID}">
            <label class="jhs-list-item__label">
                <input type="checkbox" data-list-id="${LIST_ID}" checked>
                <span class="jhs-list-item__name">清单甲</span>
                <span class="jhs-list-item__count">12</span>
                <span class="jhs-list-item__status" hidden></span>
            </label>
        </div>
    </div></div>`;
    return document.querySelector<HTMLInputElement>(`input[data-list-id="${LIST_ID}"]`)!;
}

function statusOf(): HTMLElement {
    return document.querySelector<HTMLElement>('.jhs-list-item__status')!;
}

beforeEach(() => {
    vi.useFakeTimers();
    __resetListPanelStateForTesting();
});

afterEach(() => {
    document.body.replaceChildren();
    vi.clearAllTimers();
    vi.useRealTimers();
});

describe('清单面板中间态与结果回执', () => {
    it('请求进行中显示「处理中…」', () => {
        const input = renderRow();
        input.disabled = true;
        input.dataset.vltWasDisabled = '0';

        updateListPanelEntryState(input);

        const status = statusOf();
        expect(status.hidden).toBe(false);
        expect(status.dataset.state).toBe('busy');
        expect(status.textContent).toBe('处理中…');
    });

    it('成功后短时显示「已加入」，并在面板重建后保留', () => {
        const input = renderRow();
        input.disabled = false;
        delete input.dataset.vltWasDisabled;

        flashListPanelResult(LIST_ID, 'done', true);
        updateListPanelEntryState(input);
        expect(statusOf().dataset.state).toBe('done');
        expect(statusOf().textContent).toBe('已加入');

        // 模拟面板重建后重新计算状态：回执仍可读
        const rebuilt = renderRow();
        updateListPanelEntryState(rebuilt);
        expect(statusOf().textContent).toBe('已加入');

        vi.advanceTimersByTime(1500);
        expect(readListPanelResult(LIST_ID)).toBeNull();
    });

    it('移除成功显示「已移除」；失败显示「未生效」', () => {
        const input = renderRow();
        input.checked = false;

        flashListPanelResult(LIST_ID, 'done', false);
        updateListPanelEntryState(input);
        expect(statusOf().textContent).toBe('已移除');

        flashListPanelResult(LIST_ID, 'failed', true);
        updateListPanelEntryState(input);
        expect(statusOf().dataset.state).toBe('failed');
        expect(statusOf().textContent).toBe('未生效');
    });
});
describe('进行中标记（含自动移出清单与合并行）', () => {
    function renderGroup(): HTMLElement {
        document.body.innerHTML = `<div id="modal-save-list"><div data-list-target="listContainer">
            <label><input type="checkbox" data-list-id="L1" checked><span>5</span></label>
            <label><input type="checkbox" data-list-id="L2" checked><span>5</span></label>
        </div></div>
        <div class="jhs-list-group" data-list-group="清单一"
             data-list-members='[{"id":"L1","name":"清单一"},{"id":"L2","name":"清单二"}]'>
            <label class="jhs-list-item__label">
                <input type="checkbox">
                <span class="jhs-list-item__count"></span>
                <span class="jhs-list-item__status" hidden></span>
            </label>
            <button class="jhs-list-group__toggle"></button>
            <ul class="jhs-list-group__detail" hidden></ul>
        </div>`;
        return document.querySelector<HTMLElement>('.jhs-list-group')!;
    }

    it('标记后即便没有 disabled 属性也显示处理中，清除后恢复', () => {
        const input = renderRow();
        markListPanelPending(LIST_ID, true);
        updateListPanelEntryState(input);
        expect(statusOf().dataset.state).toBe('busy');
        expect(statusOf().textContent).toBe('处理中…');

        markListPanelPending(LIST_ID, false);
        updateListPanelEntryState(input);
        expect(statusOf().hidden).toBe(true);
        expect(isListPanelPending(LIST_ID)).toBe(false);
    });

    it('合并行任一成员进行中即显示处理中并禁用组勾选框', () => {
        const group = renderGroup();
        markListPanelPending('L1', true);
        refreshMergedRowDisplay(group);

        const status = group.querySelector<HTMLElement>('.jhs-list-item__status')!;
        const checkbox = group.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
        expect(status.hidden).toBe(false);
        expect(status.dataset.state).toBe('busy');
        expect(status.textContent).toBe('处理中…');
        expect(checkbox.disabled).toBe(true);

        markListPanelPending('L1', false);
        refreshMergedRowDisplay(group);
        expect(status.hidden).toBe(true);
        expect(checkbox.disabled).toBe(false);
    });
});

describe('withListPanelPending 后台任务标记', () => {
    it('任务执行期间标记，结束后清除', async () => {
        let during = false;
        const value = await withListPanelPending(LIST_ID, async () => {
            during = isListPanelPending(LIST_ID);
            return 42;
        });
        expect(during).toBe(true);
        expect(value).toBe(42);
        expect(isListPanelPending(LIST_ID)).toBe(false);
    });
});

describe('进行中标记引用计数', () => {
    it('两个持有者时先清除一个仍保持进行中', () => {
        markListPanelPending(LIST_ID, true);
        markListPanelPending(LIST_ID, true);
        markListPanelPending(LIST_ID, false);
        expect(isListPanelPending(LIST_ID)).toBe(true);
        markListPanelPending(LIST_ID, false);
        expect(isListPanelPending(LIST_ID)).toBe(false);
    });
});
