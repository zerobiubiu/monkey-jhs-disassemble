// @vitest-environment jsdom
/**
 * 单页演员屏蔽结果提示（doc/81 P1-20）。
 *
 * 旧实现无条件引用 `plugin.lastPageLink`：单页演员得到「跳转到最后一页: undefined」，
 * 点击跳 `/undefined`；同页第二次还会沿用上一个演员的链接。修复后仅在
 * 本次确实解析到最后一页链接时才提供跳转，否则只提示「屏蔽结束」。
 */
import $ from 'jquery';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@constants/site', () => ({ currentHref: 'https://javdb.com/actors/abc' }));
vi.mock('@plugins/blacklist/blacklist-scraper', () => ({
    filterActorVideo: vi.fn(async () => undefined)
}));

import { addBlacklist } from '@plugins/blacklist/blacklist-add';

const ok = vi.fn(() => ({ closeShow: vi.fn() }));
const error = vi.fn(() => ({ closeShow: vi.fn() }));
const addBlacklistItem = vi.fn(async () => undefined);
const close = vi.fn();

function createPlugin(lastPageLink = ''): Record<string, unknown> {
    return {
        lastPageLink,
        nextPageLink: '',
        loadObj: null,
        getActressPageInfo: () => ({
            starId: 'star-1',
            name: '演员甲',
            allName: ['演员甲'],
            role: '女优',
            movieType: '',
            blacklistUrl: 'https://javdb.com/actors/abc'
        })
    };
}

async function run(lastPageLink = ''): Promise<{ plugin: Record<string, unknown>; confirmed: Promise<void> }> {
    let confirmed!: Promise<void>;
    vi.stubGlobal('$', $);
    vi.stubGlobal('utils', {
        q: (_position: unknown, _message: unknown, confirm: () => Promise<void>) => {
            confirmed = confirm();
        }
    });
    vi.stubGlobal('navigator', {
        locks: {
            request: async (
                _name: string,
                _options: unknown,
                callback: (lock: unknown) => Promise<void>
            ) => callback({})
        }
    });
    vi.stubGlobal('storageManager', { addBlacklistItem });
    vi.stubGlobal('loading', () => ({ close }));
    vi.stubGlobal('show', { ok, error });
    vi.stubGlobal('clog', { debug: vi.fn(), error: vi.fn(), warn: vi.fn() });
    document.body.innerHTML = '<div id="addBlacklistBtn"><span>加入黑名单</span></div>';

    const plugin = createPlugin(lastPageLink);
    await addBlacklist(plugin as never, new MouseEvent('click'));
    await confirmed;
    return { plugin, confirmed };
}

beforeEach(() => {
    ok.mockClear();
    error.mockClear();
    addBlacklistItem.mockClear();
    close.mockClear();
});

afterEach(() => {
    vi.unstubAllGlobals();
    document.body.replaceChildren();
});

describe('单页演员屏蔽结果提示', () => {
    it('无 lastPageLink 时只提示「屏蔽结束」，不出现 undefined', async () => {
        await run('');

        expect(ok).toHaveBeenCalledTimes(1);
        expect(ok.mock.calls[0][0]).toBe('屏蔽结束');
        expect(String(ok.mock.calls[0][0])).not.toContain('undefined');
    });

    it('解析到最后一页链接时才提供跳转，且使用本次链接', async () => {
        const link = 'https://javdb.com/actors/abc?page=3';
        await run(link);

        expect(ok).toHaveBeenCalledTimes(1);
        expect(ok.mock.calls[0][0]).toBe(`屏蔽结束,是否跳转到最后一页: ${link}`);
        expect(error).not.toHaveBeenCalled();
    });
});
