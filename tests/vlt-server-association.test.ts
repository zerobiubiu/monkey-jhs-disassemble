/**
 * 服务端关联回填入口 —— 意图发布与标签广播单测。
 *
 * 锁定：服务端确认的每条变更都先发布最新意图（防止详情页自动对账按旧意图
 * 反向补推），再回填本地；标签广播只针对实际改变关联的变更。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { applyServerAssociations } from '@plugins/video-lists-tag/db/vlt-db-association';
import type { ServerAssociationChange } from '@plugins/video-lists-tag/db/vlt-db-association';
import { publishListIntent, readCurrentListIntent } from '@plugins/video-lists-tag/server/vlt-intent';
import { broadcastSyncComplete } from '@plugins/video-lists-tag/sync/vlt-broadcast';
import { applyServerAssociationChanges } from '@plugins/video-lists-tag/vlt-server-association';

vi.mock('@plugins/video-lists-tag/db/vlt-db-association', () => ({
    applyServerAssociations: vi.fn()
}));

vi.mock('@plugins/video-lists-tag/server/vlt-intent', () => ({
    publishListIntent: vi.fn(),
    readCurrentListIntent: vi.fn(() => null)
}));

vi.mock('@plugins/video-lists-tag/sync/vlt-broadcast', () => ({
    broadcastSyncComplete: vi.fn()
}));

const mockApply = vi.mocked(applyServerAssociations);
const mockPublish = vi.mocked(publishListIntent);
const mockRead = vi.mocked(readCurrentListIntent);
const mockBroadcast = vi.mocked(broadcastSyncComplete);

const ADD: ServerAssociationChange = {
    videoId: 'v1',
    designation: 'ABC-123',
    listId: 'L1',
    checked: true,
    listName: '王者1'
};

const REMOVE: ServerAssociationChange = {
    videoId: 'v1',
    designation: 'ABC-123',
    listId: 'L2',
    checked: false,
    listName: '王者2'
};

beforeEach(() => {
    mockApply.mockReset();
    mockPublish.mockReset();
    mockRead.mockReset();
    mockRead.mockReturnValue(null);
    mockBroadcast.mockReset();
    mockApply.mockResolvedValue({ applied: [], skipped: 0 });
});

describe('applyServerAssociationChanges', () => {
    it('每条服务端确认的变更都发布最新意图', async () => {
        await applyServerAssociationChanges([ADD, REMOVE]);

        expect(mockPublish).toHaveBeenCalledTimes(2);
        expect(mockPublish.mock.calls[0].slice(0, 5)).toEqual([
            'v1',
            'L1',
            expect.any(String),
            expect.any(Number),
            true
        ]);
        expect(mockPublish.mock.calls[1].slice(0, 5)).toEqual([
            'v1',
            'L2',
            expect.any(String),
            expect.any(Number),
            false
        ]);
    });

    it('已有同向意图时不重复写入', async () => {
        mockRead.mockReturnValue({
            version: 1,
            videoId: 'v1',
            listId: 'L1',
            intentId: 'existing',
            createdAt: 1,
            desiredChecked: true
        });

        await applyServerAssociationChanges([ADD]);

        expect(mockPublish).not.toHaveBeenCalled();
    });

    it('只为实际生效的关联广播标签刷新', async () => {
        mockApply.mockResolvedValue({ applied: [ADD], skipped: 0 });

        await applyServerAssociationChanges([ADD, REMOVE]);

        expect(mockBroadcast).toHaveBeenCalledTimes(1);
        expect(mockBroadcast).toHaveBeenCalledWith('ABC-123', 'add', 'created');
    });

    it('本地回填失败前仍已发布意图', async () => {
        mockApply.mockRejectedValue(new Error('IDB 不可用'));

        await expect(applyServerAssociationChanges([ADD])).rejects.toThrow('IDB 不可用');

        expect(mockPublish).toHaveBeenCalledTimes(1);
    });
});
