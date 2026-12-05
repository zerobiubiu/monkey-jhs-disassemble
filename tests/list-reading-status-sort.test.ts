// @vitest-environment jsdom
/**
 * 清单阅读进度的元数据提取与排序（零测试域补测，P1-4）。
 *
 * 覆盖 `list-reading-status` 域的纯决策部分：
 *   - `getListMeta`：从 li 解析清单 ID / 标题 / 影片数 / 点击数 / 原始顺序；
 *   - `compareLi`：10 种排序的升降序语义 + 相同值时按原始顺序稳定 tiebreaker。
 *
 * 存储读取（评分、最近访问）用 mock 隔离——被测的是排序比较本身，不是 GM 存储。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = vi.hoisted(() => ({
    ratings: {} as Record<string, number>,
    lastUri: {} as Record<string, { path: string; timestamp: number }>
}));

vi.mock('@plugins/list-reading-status/lrs-storage', () => ({
    getRating: (listId: string) => storage.ratings[listId] ?? 0,
    getLastUri: (listId: string) => storage.lastUri[listId]
}));

import { LRS_ORDER_ATTR } from '@plugins/list-reading-status/domain/lrs-types';
import { compareLi, getListMeta } from '@plugins/list-reading-status/lrs-sort';

interface FakePlugin {
    currentSort: string;
    orderCounter: number;
}

/** 构造一个清单 li（结构与站点列表页一致：标题链接 + .meta 文本）。 */
function makeLi(options: {
    id: string;
    title: string;
    movies?: string;
    clicks?: string;
    order?: number;
}): Element {
    const li = document.createElement('li');
    li.id = options.id;
    const a = document.createElement('a');
    a.href = `/lists/${options.id}`;
    a.textContent = options.title;
    li.appendChild(a);
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = [
        options.movies ? `${options.movies}部影片` : '',
        options.clicks ? `點擊了 ${options.clicks} 次` : ''
    ]
        .filter(Boolean)
        .join(' · ');
    li.appendChild(meta);
    if (options.order !== undefined) li.setAttribute(LRS_ORDER_ATTR, String(options.order));
    return li;
}

beforeEach(() => {
    storage.ratings = {};
    storage.lastUri = {};
});

describe('getListMeta（list-reading-status 域）', () => {
    it('解析标题、影片数（含千分位）、点击数', () => {
        const li = makeLi({ id: 'L1', title: '我的清单', movies: '1,234', clicks: '5,678', order: 3 });
        const meta = getListMeta({} as FakePlugin as never, li);
        expect(meta.listId).toBe('L1');
        expect(meta.title).toBe('我的清单');
        expect(meta.movies).toBe(1234);
        expect(meta.clicks).toBe(5678);
        expect(meta.order).toBe(3);
    });

    it('meta 缺失时数值归零，不抛错', () => {
        const li = document.createElement('li');
        li.id = 'L2';
        const meta = getListMeta({} as FakePlugin as never, li);
        expect(meta.movies).toBe(0);
        expect(meta.clicks).toBe(0);
        expect(meta.title).toBe('');
    });

    it('评分与最近访问来自存储层（注入生效）', () => {
        storage.ratings = { L3: 4.5 };
        storage.lastUri = { L3: { path: '/lists/L3', timestamp: 1700000000000 } };
        const meta = getListMeta({} as FakePlugin as never, makeLi({ id: 'L3', title: 'T' }));
        expect(meta.rating).toBe(4.5);
        expect(meta.visited).toBe(1700000000000);
    });
});

describe('compareLi 排序语义（list-reading-status 域）', () => {
    const plugin = (sort: string): FakePlugin => ({ currentSort: sort, orderCounter: 0 });

    it('movies-desc 大数在前，asc 相反', () => {
        const small = makeLi({ id: 'A', title: 'A', movies: '10', order: 0 });
        const big = makeLi({ id: 'B', title: 'B', movies: '99', order: 1 });
        expect(compareLi(plugin('movies-desc') as never, big, small)).toBeLessThan(0);
        expect(compareLi(plugin('movies-asc') as never, big, small)).toBeGreaterThan(0);
    });

    it('rating-desc 高评分在前', () => {
        storage.ratings = { A: 2, B: 5 };
        const a = makeLi({ id: 'A', title: 'A', order: 0 });
        const b = makeLi({ id: 'B', title: 'B', order: 1 });
        expect(compareLi(plugin('rating-desc') as never, b, a)).toBeLessThan(0);
    });

    it('title-asc 按中文排序', () => {
        const a = makeLi({ id: 'A', title: '阿', order: 0 });
        const b = makeLi({ id: 'B', title: '波', order: 1 });
        expect(compareLi(plugin('title-asc') as never, a, b)).toBeLessThan(0);
    });

    it('排序键相同时按原始顺序稳定（tiebreaker）', () => {
        const first = makeLi({ id: 'A', title: 'A', movies: '5', order: 0 });
        const second = makeLi({ id: 'B', title: 'B', movies: '5', order: 1 });
        expect(compareLi(plugin('movies-desc') as never, first, second)).toBeLessThan(0);
        expect(compareLi(plugin('movies-desc') as never, second, first)).toBeGreaterThan(0);
    });

    it('default 排序完全依赖原始顺序', () => {
        const first = makeLi({ id: 'A', title: 'Z', order: 0 });
        const second = makeLi({ id: 'B', title: 'A', order: 1 });
        expect(compareLi(plugin('default') as never, first, second)).toBeLessThan(0);
    });
});