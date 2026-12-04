// @vitest-environment jsdom
/**
 * 移动端接口登录态处理契约（doc/80）。
 *
 * 断言三件事：
 * 1. 移动端 API 请求在有 app 令牌时附带 Bearer 授权头（无令牌时不附加，保持原形态）；
 * 2. 详情接口缺 data 时抛出服务器 message、不再触发红色 toast；
 * 3. 登录态失效文案判定与 Fc2AuthNotice 渲染契约（可操作登录入口）。
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    APP_AUTH_KEY,
    fetchMovieDetail,
    isAppAuthErrorMessage
} from '../src/constants/api';
import { jsxToString } from '../src/core/jsx-to-string';
import { Fc2AuthNotice } from '../src/components/fc2/fc2-auth-notice';

/** 合法的详情响应（用于只验证请求头的场景）。 */
const DETAIL_RESPONSE = {
    data: {
        movie: {
            preview_images: [],
            id: '1',
            actors: [],
            duration: 0,
            origin_title: '标题',
            number: 'FC2-1',
            score: 0,
            release_date: '',
            watched_count: 0
        }
    }
};

const gmGet = vi.fn();

/**
 * 内存版 localStorage 替身：Node 26 的 jsdom 环境不提供 localStorage 全局，
 * 且本套件只关心键值读写语义，不依赖真实存储实现。
 */
function createStorage(): Storage {
    const map = new Map<string, string>();
    return {
        get length() {
            return map.size;
        },
        clear: () => map.clear(),
        getItem: (key: string) => (map.has(key) ? (map.get(key) as string) : null),
        key: (index: number) => Array.from(map.keys())[index] ?? null,
        removeItem: (key: string) => {
            map.delete(key);
        },
        setItem: (key: string, value: string) => {
            map.set(key, String(value));
        }
    } as Storage;
}

beforeEach(() => {
    vi.stubGlobal('localStorage', createStorage());
    gmGet.mockReset();
    vi.stubGlobal('md5', (value: string) => `md5-${value.length}`.padEnd(32, '0'));
    vi.stubGlobal('gmHttp', { get: gmGet });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('移动端接口授权头', () => {
    it('有 app 令牌时附带 Bearer 授权头', async () => {
        localStorage.setItem(APP_AUTH_KEY, 'token-abc');
        gmGet.mockResolvedValue(DETAIL_RESPONSE);
        await fetchMovieDetail('1');
        const headers = gmGet.mock.calls[0][2] as Record<string, string>;
        expect(headers.authorization).toBe('Bearer token-abc');
        expect(headers.jdSignature).toBeTruthy();
    });

    it('无 app 令牌时不附加 authorization（保持原脚本请求形态）', async () => {
        gmGet.mockResolvedValue(DETAIL_RESPONSE);
        await fetchMovieDetail('1');
        const headers = gmGet.mock.calls[0][2] as Record<string, string>;
        expect(headers.authorization).toBeUndefined();
        expect(headers.jdSignature).toBeTruthy();
    });
});

describe('详情接口错误路径', () => {
    it('缺 data 时抛出服务器 message，且不触发红色 toast', async () => {
        const toastify = vi.fn();
        vi.stubGlobal('Toastify', toastify);
        gmGet.mockResolvedValue({ message: '账号未登录' });
        await expect(fetchMovieDetail('1')).rejects.toThrow('账号未登录');
        expect(toastify).not.toHaveBeenCalled();
    });

    it('缺 data 且无 message 时回退为通用失败文案', async () => {
        gmGet.mockResolvedValue({ message: '' });
        await expect(fetchMovieDetail('1')).rejects.toThrow('获取视频详情失败');
    });
});

describe('登录态失效文案判定', () => {
    it('识别服务器登录态失效文案', () => {
        expect(isAppAuthErrorMessage('账号未登录')).toBe(true);
        expect(isAppAuthErrorMessage('JWTVerificationError')).toBe(true);
        expect(isAppAuthErrorMessage('請先登入')).toBe(true);
        expect(isAppAuthErrorMessage('请先登录')).toBe(true);
    });

    it('普通错误不误判为登录态失效', () => {
        expect(isAppAuthErrorMessage('请求超时')).toBe(false);
        expect(isAppAuthErrorMessage('获取视频详情失败')).toBe(false);
    });
});

describe('Fc2AuthNotice 渲染契约', () => {
    it('展示两套体系说明、服务器 message 与登录按钮', () => {
        const html = jsxToString(createElement(Fc2AuthNotice, { message: '账号未登录' }));
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const box = doc.querySelector('.fc2-auth-notice') as HTMLElement;
        expect(box).toBeTruthy();
        expect(box.textContent).toContain('移动端接口');
        expect(box.textContent).toContain('两套体系');
        expect(box.textContent).toContain('账号未登录');
        const btn = doc.querySelector('#fc2-auth-login-btn') as HTMLButtonElement;
        expect(btn).toBeTruthy();
        expect(btn.textContent).toBe('登录移动端接口');
    });
});