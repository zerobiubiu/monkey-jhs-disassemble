// @vitest-environment jsdom
/**
 * tooltip 空文案回归测试（jsdom）。
 *
 * 覆盖三处修复：
 * 1. `resolveTooltip` 忽略空串 / 纯空白 `data-tip*`，并在带方向后缀属性为空时回落到非空项；
 * 2. `setupTooltip` 对空文案不创建 `.js-tooltip` 节点（悬停/聚焦），非空文案正常渲染；
 * 3. `StatusTagHtml` 经 `jsxToString` 输出时不再写入无意义的 `data-tip=""`。
 *
 * jsdom 的 `:hover` 恒为 false，故悬停路径仅断言「不创建空 tooltip」；
 * 非空文案的渲染走 `focusin`（与 mouseover 共用 `resolveTooltip`）。
 */
import { createElement } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { StatusTagHtml } from '@platform/ui/status-tag-html';
import { jsxToString } from '@platform/ui/jsx-to-string';
import { resolveTooltip, setupTooltip } from '@platform/ui/tooltip';

/** 创建带 data-tip* 属性的状态标签并挂到 body。 */
function tipElement(attrs: Record<string, string>): HTMLElement {
    const el = document.createElement('span');
    el.className = 'status-tag';
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
    document.body.appendChild(el);
    return el;
}

/** 文档内 tooltip 节点数量。 */
function tooltipCount(): number {
    return document.querySelectorAll('.js-tooltip').length;
}

beforeAll(() => {
    // setupTooltip 非幂等，整套文件只绑定一次全局监听。
    setupTooltip();
});

beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '';
});

afterEach(() => {
    document.querySelectorAll('.js-tooltip').forEach((el) => el.remove());
    // 清理悬停/聚焦路径可能残留的延时器，避免跨用例影响。
    vi.clearAllTimers();
    vi.useRealTimers();
});

describe('resolveTooltip', () => {
    it('无属性 / 空串 / 纯空白均返回 null', () => {
        expect(resolveTooltip(tipElement({}))).toBeNull();
        expect(resolveTooltip(tipElement({ 'data-tip': '' }))).toBeNull();
        expect(resolveTooltip(tipElement({ 'data-tip': '   ' }))).toBeNull();
        expect(resolveTooltip(tipElement({ 'data-tip-bottom': '' }))).toBeNull();
        expect(resolveTooltip(tipElement({ 'data-tip-top': '\t\n ' }))).toBeNull();
    });

    it('非空属性按方向返回，内容保持原样', () => {
        expect(resolveTooltip(tipElement({ 'data-tip': '说明' }))).toEqual({
            content: '说明',
            direction: 'top'
        });
        expect(resolveTooltip(tipElement({ 'data-tip-bottom': '底部' }))).toEqual({
            content: '底部',
            direction: 'bottom'
        });
        expect(resolveTooltip(tipElement({ 'data-tip-left': '左侧' }))).toEqual({
            content: '左侧',
            direction: 'left'
        });
        expect(resolveTooltip(tipElement({ 'data-tip-right': '右侧' }))).toEqual({
            content: '右侧',
            direction: 'right'
        });
        expect(resolveTooltip(tipElement({ 'data-tip-top': '顶部' }))).toEqual({
            content: '顶部',
            direction: 'top'
        });
    });

    it('带方向后缀属性为空时回落到非空的通用 data-tip', () => {
        expect(
            resolveTooltip(tipElement({ 'data-tip-bottom': '', 'data-tip': '说明' }))
        ).toEqual({ content: '说明', direction: 'top' });
        expect(
            resolveTooltip(tipElement({ 'data-tip-left': '  ', 'data-tip-top': '顶部' }))
        ).toEqual({ content: '顶部', direction: 'top' });
    });
});

describe('setupTooltip 空文案不渲染', () => {
    it('悬停空串 / 纯空白 data-tip 不产生 .js-tooltip', () => {
        const empty = tipElement({ 'data-tip': '' });
        const blank = tipElement({ 'data-tip': '   ' });

        empty.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
        blank.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
        vi.advanceTimersByTime(200);

        expect(tooltipCount()).toBe(0);
    });

    it('聚焦空串 / 纯空白 data-tip 不产生 .js-tooltip', () => {
        const empty = tipElement({ 'data-tip': '' });
        const blank = tipElement({ 'data-tip': '   ' });

        empty.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        blank.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));

        expect(tooltipCount()).toBe(0);
    });

    it('聚焦非空 data-tip 正常渲染含文案的 .js-tooltip', () => {
        const el = tipElement({ 'data-tip': '屏蔽原因' });

        el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));

        expect(tooltipCount()).toBe(1);
        expect(document.querySelector('.js-tooltip')?.textContent).toBe('屏蔽原因');

        el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
        expect(tooltipCount()).toBe(0);
    });
});

describe('StatusTagHtml 空 data-tip 不落 DOM', () => {
    /** 渲染状态标签 HTML。 */
    function renderTag(dataTip: string): string {
        return jsxToString(
            createElement(StatusTagHtml, {
                text: '已看',
                color: '#6c757d',
                dataTip,
                positionStyle: 'right: 0; top:5px;'
            })
        );
    }

    it('空串 / 纯空白不输出 data-tip 属性', () => {
        expect(renderTag('')).not.toContain('data-tip');
        expect(renderTag('   ')).not.toContain('data-tip');
    });

    it('非空文案正常输出 data-tip', () => {
        const html = renderTag('演员屏蔽');
        expect(html).toContain('data-tip="演员屏蔽"');
        expect(html).toContain('已看');
    });
});