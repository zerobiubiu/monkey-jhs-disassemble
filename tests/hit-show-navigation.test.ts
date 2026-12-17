// @vitest-environment jsdom
/**
 * 热播榜工具栏路由回归（doc/81 P1-21）。
 *
 * 站点已把高级检索路由从 `/advanced_search` 改名为 `/search_advanced`
 * （doc/68/69 实测迁移），旧路由返回 404。工具栏三个周期按钮必须全部指向
 * 新路由，否则热播榜单整体不可用。
 */
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { HitShowToolBar } from '@components/hit-show/hit-show-tool-bar';
import { jsxToString } from '@platform/ui/jsx-to-string';

/** 渲染工具栏并把 HTML 解析成 DOM，返回全部链接。 */
function renderLinks(period: string | null): { html: string; links: HTMLAnchorElement[] } {
    const html = jsxToString(createElement(HitShowToolBar, { period }));
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return { html, links: Array.from(doc.querySelectorAll('a')) };
}

describe('热播榜工具栏入口路由（P1-21）', () => {
    it.each(['daily', 'weekly', 'monthly'])('%s 榜按钮全部指向 /search_advanced', (period) => {
        const { html, links } = renderLinks(period);

        expect(links).toHaveLength(3);
        for (const link of links) {
            const href = link.getAttribute('href');
            expect(href).toBeTruthy();
            expect(new URL(href!, 'https://javdb.com').pathname).toBe('/search_advanced');
        }
        // 旧 404 路由不得以任何形式残留。
        expect(html).not.toContain('/advanced_search');
    });
});

// —— 热播榜接口鉴权失败处理（doc/159）：clear token + 弹登录框 + 停止重试 ——
import { webcrypto } from 'node:crypto';
import $ from 'jquery';
import { afterEach, beforeEach, vi } from 'vitest';
import { APP_AUTH_KEY } from '@constants/api';
import { HitShowPlugin } from '@plugins/hit-show-plugin';

describe('热播榜接口鉴权失败处理', () => {
    const gmRequest = vi.fn();
    const layerOpen = vi.fn();
    const showError = vi.fn();

    beforeEach(() => {
        vi.stubGlobal('$', $);
        const store = new Map<string, string>();
        vi.stubGlobal('localStorage', {
            getItem: (k: string) => store.get(k) ?? null,
            setItem: (k: string, v: string) => store.set(k, String(v)),
            removeItem: (k: string) => store.delete(k)
        });
        vi.stubGlobal('crypto', webcrypto);
        vi.stubGlobal('layer', { open: layerOpen });
        vi.stubGlobal('show', { error: showError, ok: vi.fn() });
        vi.stubGlobal('clog', { log() {}, debug() {}, warn() {}, error() {} });
        vi.stubGlobal('loading', () => ({ close: vi.fn() }));
        vi.stubGlobal('storageManager', { getSetting: vi.fn().mockResolvedValue(1) });
        gmRequest.mockReset();
        layerOpen.mockClear();
        showError.mockClear();
        vi.stubGlobal('gmHttp', { gmRequest });
        document.body.innerHTML =
            '<section class="section"><div class="container"><h2 class="section-title">热播</h2><div class="box"></div></div></section>';
        history.replaceState(null, '', '/search_advanced?handlePlayback=1&period=daily');
    });

    afterEach(() => {
        document.body.replaceChildren();
        history.replaceState(null, '', '/');
        vi.unstubAllGlobals();
    });

    it('接口要求登录时清除过期令牌并弹登录框，不重复重试', async () => {
        localStorage.setItem(APP_AUTH_KEY, 'stale-token');
        gmRequest
            .mockResolvedValueOnce({
                success: 1,
                action: null,
                message: null,
                data: { device_id: 'dev-1', device_secret: 'sec-1' }
            })
            .mockResolvedValueOnce({
                success: 0,
                action: 'JWTVerificationError',
                message: '帐号不存在',
                data: null
            });

        await new HitShowPlugin().handlePlayback();

        expect(gmRequest).toHaveBeenCalledTimes(2);
        expect(localStorage.getItem(APP_AUTH_KEY)).toBeNull();
        expect(layerOpen).toHaveBeenCalledOnce();
        expect(showError).toHaveBeenCalledWith('热播榜依赖移动端接口，请先完成登录');
    });
});
