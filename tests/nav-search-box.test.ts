// @vitest-environment jsdom
/**
 * 导航栏「進階檢索」入口路由回归（doc/81 P1-22）。
 *
 * 旧 href `/advanced_search?noFold=1` 在站点改名后返回 404；本用例锁住
 * 新路由 `/search_advanced?noFold=1`（原样保留 noFold 参数）。
 */
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { NavSearchBox } from '@components/nav/nav-search-box';
import { jsxToString } from '@platform/ui/jsx-to-string';

describe('导航栏進階檢索入口（P1-22）', () => {
    it('href 精确指向 /search_advanced?noFold=1', () => {
        const html = jsxToString(createElement(NavSearchBox));
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const link = doc.querySelector('a[title="進階檢索"]');

        expect(link).not.toBeNull();
        expect(link!.getAttribute('href')).toBe('/search_advanced?noFold=1');
        expect(html).not.toContain('/advanced_search');
    });
});
