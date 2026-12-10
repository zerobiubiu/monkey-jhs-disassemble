// @vitest-environment jsdom
/**
 * 溢出 toast 提升（doc/81 P1-11）。
 *
 * 修复前提升分支既不移除 `jdb-toast--stacked`（10px 高 / 35% 透明），
 * 也漏了 appendChild：第 3 条起通知实际不可见。本用例按真实队列走一遍：
 * 两条可见 → 第三条溢出 → 关闭一条后第三条必须挂进 DOM 且不再带堆叠类。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { showToast } from '@plugins/video-lists-tag/ui/vlt-toast';

afterEach(() => {
    vi.useRealTimers();
    vi.clearAllTimers();
    document.body.replaceChildren();
});

describe('溢出 toast 提升', () => {
    it('第三条通知提升后可见且移除堆叠态', async () => {
        vi.useFakeTimers();
        showToast('第一条', 'info');
        showToast('第二条', 'info');
        showToast('第三条', 'info');

        const container = document.getElementById('jdb-toast-container')!;
        expect(container.querySelectorAll('.jdb-toast')).toHaveLength(2);

        (container.querySelector('.jdb-toast') as HTMLElement).click();
        await vi.advanceTimersByTimeAsync(300);

        const third = Array.from(container.querySelectorAll<HTMLElement>('.jdb-toast')).find(
            (element) => element.textContent?.includes('第三条')
        );
        expect(third).toBeTruthy();
        expect(third!.isConnected).toBe(true);
        expect(third!.classList.contains('jdb-toast--stacked')).toBe(false);
    });
});
