// @vitest-environment jsdom
/**
 * MissAV 状态导入（列存 JSON）回归：
 * v3 快照中「明确 0 星」必须透传为 0，不能被旧口径当作未知评分丢弃。
 */
import $ from 'jquery';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { importLocalDB } = vi.hoisted(() => ({
    importLocalDB: vi.fn(async () => 1)
}));

vi.mock('@plugins/car-status-sync/car-status-db-io', () => ({
    importLocalDB,
    exportLocalDB: vi.fn()
}));

import { handleMissavFileChange } from '@plugins/setting/data-import-export';

function importEvent(payload: unknown): Event {
    const file = { text: async () => JSON.stringify(payload) };
    return {
        target: { files: [file], value: 'picked.json' }
    } as unknown as Event;
}

beforeEach(() => {
    importLocalDB.mockClear();
    document.body.innerHTML = '<div id="missav-status"></div>';
    (globalThis as unknown as Record<string, unknown>).$ = $;
});

describe('MissAV 列存导入评分口径', () => {
    it('v3 快照的 0 星保留为明确 0，-1 未知不写入评分', async () => {
        await handleMissavFileChange(
            importEvent({
                schemaVersion: 3,
                hasWatch: {
                    carNums: ['ZERO-001', 'UNKNOWN-002', 'FIVE-003'],
                    urls: ['zero1', 'unknown2', 'five3'],
                    scores: [0, -1, 5]
                }
            })
        );

        expect(importLocalDB).toHaveBeenCalledTimes(1);
        const records = importLocalDB.mock.calls[0][0] as Array<{ carNum: string; score?: number }>;
        expect(records.map((r) => [r.carNum, r.score])).toEqual([
            ['ZERO-001', 0],
            ['UNKNOWN-002', undefined],
            ['FIVE-003', 5]
        ]);
    });

    it('缺省 schemaVersion 的旧快照：0 按未知处理', async () => {
        await handleMissavFileChange(
            importEvent({
                hasWatch: {
                    carNums: ['ZERO-001'],
                    urls: ['zero1'],
                    scores: [0]
                }
            })
        );

        const records = importLocalDB.mock.calls[0][0] as Array<{ carNum: string; score?: number }>;
        expect(records[0].score).toBeUndefined();
    });
});