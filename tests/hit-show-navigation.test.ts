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
