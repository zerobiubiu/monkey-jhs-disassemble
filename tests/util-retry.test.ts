/**
 * retry 的最小尝试次数（doc/81 P1-08）。
 *
 * 旧实现 `for (i = 0; i < maxRetries; i++)` 在 maxRetries=0 时一次都不执行，
 * 静默返回 undefined，调用方会把 undefined 当成功响应。修复后单点归一为至少 1 次。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { retry } from '@kernel/util-retry';

const debug = vi.fn();

beforeEach(() => {
    (globalThis as unknown as Record<string, unknown>).clog = { debug };
});

afterEach(() => {
    vi.clearAllMocks();
    delete (globalThis as unknown as Record<string, unknown>).clog;
});

describe('retry 最小尝试次数', () => {
    it.each([0, -1, Number.NaN])('maxRetries=%s 仍至少执行一次并返回结果', async (maxRetries) => {
        const fn = vi.fn(async () => 'ok');
        await expect(retry(fn, maxRetries)).resolves.toBe('ok');
        expect(fn).toHaveBeenCalledTimes(1);
    });

    it('可重试错误按 attempts 次执行后抛出原错误', async () => {
        const fn = vi.fn(async () => {
            throw new Error('network');
        });
        await expect(retry(fn, 3)).rejects.toThrow('network');
        expect(fn).toHaveBeenCalledTimes(3);
    });

    it('致命错误（Cloudflare / 重定向 / 404）立即抛出，不重试', async () => {
        const fn = vi.fn(async () => {
            throw new Error('Just a moment...');
        });
        await expect(retry(fn, 3)).rejects.toThrow('Just a moment');
        expect(fn).toHaveBeenCalledTimes(1);
    });
});
