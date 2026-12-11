/**
 * 服务端关联回填本地镜像 —— 纯状态逻辑单测。
 *
 * 锁定：加入/移除改变 movieInventory、清单计数按真实关联重算、revision 递增、
 * 缺失影片记录补齐（否则后续全量对账的守卫会持续 conflict）、缺清单名时不伪造清单。
 */
import { describe, expect, it } from 'vitest';

import { applyServerAssociationsToState } from '@plugins/video-lists-tag/db/vlt-db-association';
import type { ServerAssociationChange } from '@plugins/video-lists-tag/db/vlt-db-association';
import type { VltState } from '@plugins/video-lists-tag/db/vlt-db-core';

function emptyState(): VltState {
    return {
        movies: {},
        inventory: {},
        movieInventory: {},
        meta: { epoch: 0, listRevisions: {} }
    };
}

const ADD: ServerAssociationChange = {
    videoId: '123',
    designation: 'ABC-123',
    listId: 'L1',
    checked: true,
    listName: '王者1'
};

describe('applyServerAssociationsToState', () => {
    it('加入：补清单条目、影片记录与关联，计数与 revision 落地', () => {
        const state = emptyState();
        const result = applyServerAssociationsToState(state, [ADD]);

        expect(result.applied).toEqual([ADD]);
        expect(result.skipped).toBe(0);
        expect(state.movieInventory['ABC-123::L1']).toBe(true);
        expect(state.movies['ABC-123']?.href).toBe('https://javdb.com/v/123');
        expect(state.inventory.L1).toMatchObject({
            listId: 'L1',
            name: '王者1',
            url: 'https://javdb.com/lists/L1',
            count: 1
        });
        expect(state.inventory.L1.style).toBeTruthy();
        expect(state.meta.listRevisions.L1).toBe(1);
    });

    it('加入已有清单：计数按真实关联重算（含存量关联）', () => {
        const state = emptyState();
        state.inventory.L1 = {
            listId: 'L1',
            name: '王者1',
            url: null,
            count: 99,
            style: null
        };
        state.movieInventory['OLD-1::L1'] = true;
        state.movies['OLD-1'] = {
            designation: 'OLD-1',
            href: 'https://javdb.com/v/1',
            title: 't',
            coverSrc: null,
            score: null,
            releaseDate: null,
            createdAt: null,
            series: null,
            code: null
        };

        applyServerAssociationsToState(state, [ADD]);

        expect(state.inventory.L1.count).toBe(2);
        expect(state.inventory.L1.name).toBe('王者1');
        expect(state.meta.listRevisions.L1).toBe(1);
    });

    it('缺清单名且本地无清单条目 → 跳过，不伪造关联', () => {
        const state = emptyState();
        const result = applyServerAssociationsToState(state, [{ ...ADD, listName: undefined }]);

        expect(result.applied).toEqual([]);
        expect(result.skipped).toBe(1);
        expect(state.movieInventory).toEqual({});
        expect(state.inventory).toEqual({});
    });

    it('移除：删除关联并重算计数', () => {
        const state = emptyState();
        state.inventory.L1 = { listId: 'L1', name: '王者1', url: null, count: 2, style: null };
        state.movieInventory['ABC-123::L1'] = true;
        state.movieInventory['KEEP-1::L1'] = true;

        const result = applyServerAssociationsToState(state, [{ ...ADD, checked: false }]);

        expect(result.applied).toHaveLength(1);
        expect(state.movieInventory['ABC-123::L1']).toBeUndefined();
        expect(state.movieInventory['KEEP-1::L1']).toBe(true);
        expect(state.inventory.L1.count).toBe(1);
        expect(state.meta.listRevisions.L1).toBe(1);
    });

    it('重复加入幂等：不重复计数、不重复递增 revision', () => {
        const state = emptyState();
        state.inventory.L1 = { listId: 'L1', name: '王者1', url: null, count: 1, style: null };
        state.movieInventory['ABC-123::L1'] = true;

        const result = applyServerAssociationsToState(state, [ADD]);

        expect(result.applied).toEqual([]);
        expect(state.inventory.L1.count).toBe(1);
        expect(state.meta.listRevisions.L1).toBeUndefined();
    });

    it('不覆盖已有影片元数据', () => {
        const state = emptyState();
        state.movies['ABC-123'] = {
            designation: 'ABC-123',
            href: 'https://javdb.com/v/123',
            title: '原标题',
            coverSrc: 'cover.jpg',
            score: 4.5,
            releaseDate: '2024-01-01',
            createdAt: '2024-01-01T00:00:00.000Z',
            series: '系列',
            code: 'code'
        };

        applyServerAssociationsToState(state, [ADD]);

        expect(state.movies['ABC-123'].title).toBe('原标题');
        expect(state.movies['ABC-123'].score).toBe(4.5);
    });
});
