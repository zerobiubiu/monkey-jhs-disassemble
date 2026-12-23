// @vitest-environment jsdom
/**
 * 快捷键分发中心与钩子代理回归测试。
 *
 * 锁定以下核心契约：
 * 1. 预编译索引按注册顺序命中首个可用动作，未命中/不可用放行；
 * 2. 命中 keydown 后同步拦截对应 keyup，失焦清空挂起状态，绝不触碰 Escape；
 * 3. `EventTarget.prototype.addEventListener` 代理仅影响 window/document 的 keydown/keyup，
 *    保持 removeEventListener / once / EventListenerObject 语义透明，unmount 后完整还原；
 * 4. Shadow DOM 内 `<input>` 通过 composedPath()[0] 正确让路。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { shortcutHub } from '@platform/ui/shortcut-hub';
import { resolveEventTarget } from '@platform/ui/shortcut-keys';

describe('shortcutHub 钩子抢占与 keyup/Shadow DOM 契约', () => {
    const originalAdd = EventTarget.prototype.addEventListener;
    const originalRemove = EventTarget.prototype.removeEventListener;

    beforeEach(() => {
        shortcutHub.unmount();
        shortcutHub.configure({ enabled: true, bindings: {} });
        shortcutHub.mount();
    });

    afterEach(() => {
        shortcutHub.unmount();
        document.body.innerHTML = '';
        expect(EventTarget.prototype.addEventListener).toBe(originalAdd);
        expect(EventTarget.prototype.removeEventListener).toBe(originalRemove);
    });

    it('命中快捷键时拦截后续 window/document 钩子与对应 keyup，未绑定键原样放行', () => {
        const run = vi.fn();
        shortcutHub.register({
            id: 'test-hook-hit',
            label: '测试命中',
            defaultKeys: 'Alt+K',
            run
        });

        const docDown = vi.fn();
        const docUp = vi.fn();
        const winDown = vi.fn();
        document.addEventListener('keydown', docDown, true);
        document.addEventListener('keyup', docUp, true);
        window.addEventListener('keydown', winDown, true);

        const downHit = new KeyboardEvent('keydown', {
            key: 'k',
            code: 'KeyK',
            altKey: true,
            bubbles: true,
            cancelable: true
        });
        document.body.dispatchEvent(downHit);
        expect(run).toHaveBeenCalledTimes(1);
        expect(downHit.defaultPrevented).toBe(true);
        expect(shortcutHub.isInterceptedEvent(downHit)).toBe(true);
        expect(docDown).not.toHaveBeenCalled();
        expect(winDown).not.toHaveBeenCalled();

        // 先松开 Alt 再松开 K，仍应配对拦截 K 的 keyup
        const upHit = new KeyboardEvent('keyup', {
            key: 'k',
            code: 'KeyK',
            bubbles: true,
            cancelable: true
        });
        document.body.dispatchEvent(upHit);
        expect(upHit.defaultPrevented).toBe(true);
        expect(docUp).not.toHaveBeenCalled();

        // 第二次相同 keyup 不再拦截
        const upAgain = new KeyboardEvent('keyup', {
            key: 'k',
            code: 'KeyK',
            bubbles: true,
            cancelable: true
        });
        document.body.dispatchEvent(upAgain);
        expect(upAgain.defaultPrevented).toBe(false);
        expect(docUp).toHaveBeenCalledTimes(1);

        // 未绑定键必须放行
        const miss = new KeyboardEvent('keydown', {
            key: 'F9',
            code: 'F9',
            bubbles: true,
            cancelable: true
        });
        document.body.dispatchEvent(miss);
        expect(miss.defaultPrevented).toBe(false);
        expect(docDown).toHaveBeenCalledTimes(1);
        expect(winDown).toHaveBeenCalledTimes(1);

        document.removeEventListener('keydown', docDown, true);
        document.removeEventListener('keyup', docUp, true);
        window.removeEventListener('keydown', winDown, true);
    });

    it('removeEventListener、once 与 EventListenerObject 语义保持透明', () => {
        const removed = vi.fn();
        document.addEventListener('keydown', removed, true);
        document.removeEventListener('keydown', removed, true);

        const onceFn = vi.fn();
        document.addEventListener('keydown', onceFn, { capture: true, once: true });

        const objListener = { handleEvent: vi.fn() };
        window.addEventListener('keydown', objListener, true);

        const makeF8 = () =>
            new KeyboardEvent('keydown', { key: 'F8', code: 'F8', bubbles: true, cancelable: true });

        document.body.dispatchEvent(makeF8());
        document.body.dispatchEvent(makeF8());

        expect(removed).not.toHaveBeenCalled();
        expect(onceFn).toHaveBeenCalledTimes(1);
        expect(objListener.handleEvent).toHaveBeenCalledTimes(2);

        window.removeEventListener('keydown', objListener, true);
        document.body.dispatchEvent(makeF8());
        expect(objListener.handleEvent).toHaveBeenCalledTimes(2);
    });

    it('Escape 永不被拦截（含 keydown 与 keyup），即使配置里写入 Escape', () => {
        const run = vi.fn();
        shortcutHub.register({
            id: 'test-esc-guard',
            label: '测试ESC',
            defaultKeys: 'Escape',
            run
        });
        const docDown = vi.fn();
        const docUp = vi.fn();
        document.addEventListener('keydown', docDown, true);
        document.addEventListener('keyup', docUp, true);

        document.body.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
        );
        document.body.dispatchEvent(
            new KeyboardEvent('keyup', { key: 'Escape', bubbles: true, cancelable: true })
        );

        expect(run).not.toHaveBeenCalled();
        expect(docDown).toHaveBeenCalledTimes(1);
        expect(docUp).toHaveBeenCalledTimes(1);

        document.removeEventListener('keydown', docDown, true);
        document.removeEventListener('keyup', docUp, true);
    });

    it('失焦清空挂起的 keyup 令牌，避免切回后误吞松键', () => {
        const run = vi.fn();
        shortcutHub.register({
            id: 'test-blur-clear',
            label: '测试失焦',
            defaultKeys: 'Alt+J',
            run
        });
        const docUp = vi.fn();
        document.addEventListener('keyup', docUp, true);

        document.body.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: 'j',
                code: 'KeyJ',
                altKey: true,
                bubbles: true,
                cancelable: true
            })
        );
        window.dispatchEvent(new Event('blur'));
        document.body.dispatchEvent(
            new KeyboardEvent('keyup', {
                key: 'j',
                code: 'KeyJ',
                bubbles: true,
                cancelable: true
            })
        );

        expect(run).toHaveBeenCalledTimes(1);
        expect(docUp).toHaveBeenCalledTimes(1);
        document.removeEventListener('keyup', docUp, true);
    });

    it('同一键位按注册顺序取首个可用动作，Shadow DOM 输入框通过 composedPath 让路', () => {
        const first = vi.fn();
        const second = vi.fn();
        let firstAvailable = false;
        shortcutHub.register({
            id: 'test-order-1',
            label: '优先动作',
            defaultKeys: 'Alt+U',
            available: () => firstAvailable,
            run: first
        });
        shortcutHub.register({
            id: 'test-order-2',
            label: '备选动作',
            defaultKeys: 'Alt+U',
            run: second
        });

        const pressU = () =>
            new KeyboardEvent('keydown', {
                key: 'u',
                code: 'KeyU',
                altKey: true,
                bubbles: true,
                cancelable: true
            });

        document.body.dispatchEvent(pressU());
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledTimes(1);

        firstAvailable = true;
        document.body.dispatchEvent(pressU());
        expect(first).toHaveBeenCalledTimes(1);
        expect(second).toHaveBeenCalledTimes(1);

        // Shadow DOM 内部输入框：event.target 重定向为宿主，composedPath 首项才是 input
        const host = document.createElement('div');
        const shadow = host.attachShadow({ mode: 'open' });
        const innerInput = document.createElement('input');
        innerInput.type = 'text';
        shadow.appendChild(innerInput);
        document.body.appendChild(host);

        const shadowEvent = new KeyboardEvent('keydown', {
            key: 'u',
            code: 'KeyU',
            altKey: true,
            bubbles: true,
            cancelable: true,
            composed: true
        });
        expect(resolveEventTarget({ target: host, composedPath: () => [innerInput, shadow, host] })).toBe(
            innerInput
        );
        innerInput.dispatchEvent(shadowEvent);
        expect(first).toHaveBeenCalledTimes(1);
        expect(shadowEvent.defaultPrevented).toBe(false);
    });
});
