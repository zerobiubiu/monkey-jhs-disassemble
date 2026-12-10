// @vitest-environment jsdom
/**
 * rightClick 委托去重（doc/81 P1-09）。
 *
 * 修复前每次打开预告片都向 body 叠加同一选择器的委托，打开 N 次后
 * 一次右键触发 N 个确认框/N 次写入。同一容器 + 同一选择器只允许绑定一次。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { rightClick } from '@platform/util/util-dom';

afterEach(() => {
    document.body.replaceChildren();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('rightClick 委托去重', () => {
    it('同一容器同一选择器重复绑定只触发一次', () => {
        vi.stubGlobal('clog', { warn: vi.fn(), error: vi.fn() });
        document.body.innerHTML = '<div id="host"><span class="target"></span></div>';
        const host = document.getElementById('host')!;
        const handler = vi.fn();

        rightClick(host, '.target', handler);
        rightClick(host, '.target', handler);

        host.querySelector('.target')!.dispatchEvent(
            new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
        );
        expect(handler).toHaveBeenCalledTimes(1);
    });

    it('同一容器不同选择器各自生效', () => {
        vi.stubGlobal('clog', { warn: vi.fn(), error: vi.fn() });
        document.body.innerHTML =
            '<div id="host"><span class="first"></span><span class="second"></span></div>';
        const host = document.getElementById('host')!;
        const first = vi.fn();
        const second = vi.fn();

        rightClick(host, '.first', first);
        rightClick(host, '.second', second);
        host.querySelector('.first')!.dispatchEvent(
            new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
        );
        host.querySelector('.second')!.dispatchEvent(
            new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
        );

        expect(first).toHaveBeenCalledTimes(1);
        expect(second).toHaveBeenCalledTimes(1);
    });
});
