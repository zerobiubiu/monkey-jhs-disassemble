/**
 * 分块下载只接受 206 回归（doc/81 P1-08）。
 *
 * 背景：`downloadFileInChunks` 先以 `Range: bytes=0-0` 探测总大小，再按 1MB
 * 分块下载。若服务器忽略 Range、对分块请求返回 200 + 全量正文，旧实现仍按块
 * 拼接，得到的是重复内容而非原文件（且每块都是全量，体积成倍）。
 * 现在分块响应不是 206 一律拒绝，并且不得触发 `utils.download`。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';

import { GmHttp } from '@platform/net/gm-http';

interface StubRequest {
    headers: Record<string, string>;
    onload: (response: Record<string, unknown>) => void;
}

let gm: Mock;
let utils: {
    retry: (fn: () => Promise<unknown>) => Promise<unknown>;
    download: ReturnType<typeof vi.fn>;
};

beforeEach(() => {
    gm = vi.fn();
    vi.stubGlobal('GM_xmlhttpRequest', gm);
    utils = {
        // 真实实现带退避重试；测试里直接执行一次，避免计时器
        retry: (fn) => fn(),
        download: vi.fn()
    };
    vi.stubGlobal('utils', utils);
    vi.stubGlobal('storageManager', {
        getSetting: async (_key: string, fallback: number): Promise<number> => fallback
    });
    vi.stubGlobal('clog', {
        log: vi.fn(),
        warn: vi.fn(),
        error: vi.fn()
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

/** 文件总大小 1MB + 1 字节，确保分 2 块。 */
const FILE_SIZE = 1048577;

describe('downloadFileInChunks 的 206 约束（doc/81 P1-08）', () => {
    it('大小探测 206 后，分块响应 200 → 拒绝且不拼接下载', async () => {
        gm.mockImplementation((request: StubRequest) => {
            if (request.headers.Range === 'bytes=0-0') {
                // 大小探测：206 + Content-Range 给出总大小
                request.onload({
                    status: 206,
                    responseHeaders:
                        'content-range: bytes 0-0/' +
                        FILE_SIZE +
                        '\r\ncontent-type: application/octet-stream'
                });
                return {};
            }
            // 分块请求：服务器忽略 Range，返回 200 + 全量正文
            request.onload({
                status: 200,
                responseHeaders: '',
                response: new ArrayBuffer(16)
            });
            return {};
        });

        await expect(
            new GmHttp().downloadFileInChunks(
                'https://example.test/file.bin',
                {},
                'file.bin'
            )
        ).rejects.toThrow(/206/);
        expect(utils.download).not.toHaveBeenCalled();
        // 探测 1 次 + 第 1 块 1 次，失败后不再请求后续块
        expect(gm).toHaveBeenCalledTimes(2);
    });

    it('对照：分块响应均为 206 时正常合并并触发下载', async () => {
        gm.mockImplementation((request: StubRequest) => {
            if (request.headers.Range === 'bytes=0-0') {
                request.onload({
                    status: 206,
                    responseHeaders:
                        'content-range: bytes 0-0/' +
                        FILE_SIZE +
                        '\r\ncontent-type: application/octet-stream'
                });
                return {};
            }
            request.onload({
                status: 206,
                responseHeaders: '',
                response: new ArrayBuffer(8)
            });
            return {};
        });

        await new GmHttp().downloadFileInChunks(
            'https://example.test/file.bin',
            {},
            'file.bin'
        );

        expect(utils.download).toHaveBeenCalledTimes(1);
        expect(utils.download.mock.calls[0][1]).toBe('file.bin');
        expect(gm).toHaveBeenCalledTimes(3); // 探测 + 2 个分块
    });
});
