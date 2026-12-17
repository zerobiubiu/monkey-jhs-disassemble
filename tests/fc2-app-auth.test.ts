// @vitest-environment jsdom
/**
 * 移动端接口协议与登录态处理契约（doc/80、doc/157）。
 *
 * 断言：
 * 1. 请求走 X-JD v2：首次先登记设备（X-JD-Key），业务请求使用设备签名头；
 * 2. 有 app 令牌时附带 Bearer 授权头（无令牌时不附加）；
 * 3. 公共参数与业务参数按键排序进入查询串，签名与算法一致；
 * 4. 详情接口缺 data 时抛出服务器 message、不再触发红色 toast；
 * 5. DeviceExpired（含 4xx reject 信封）时清除失效设备并重新登记后重试；
 * 6. 登录态失效文案判定、登录弹窗验证码结构与 Fc2AuthNotice 渲染契约。
 */
import { createHash, createHmac, webcrypto } from 'node:crypto';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_AUTH_KEY, fetchMovieDetail, isAppAuthErrorMessage } from '@constants/api';
import { jsxToString } from '@platform/ui/jsx-to-string';
import { LoginDialog } from '@platform/ui/login-dialog';
import { Fc2AuthNotice } from '@components/fc2/fc2-auth-notice';
import { createStorage } from './helpers/storage-stub';

/** 设备登记成功响应。 */
const DEVICE_RESPONSE = {
    success: 1,
    action: null,
    message: null,
    data: { device_id: 'dev-1', device_secret: 'sec-1' }
};

/** 合法的详情响应。 */
const DETAIL_RESPONSE = {
    success: 1,
    action: null,
    message: null,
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

const gmRequest = vi.fn();

beforeEach(() => {
    vi.stubGlobal('localStorage', createStorage());
    vi.stubGlobal('crypto', webcrypto);
    gmRequest.mockReset();
    vi.stubGlobal('gmHttp', { gmRequest });
    vi.stubGlobal('storageManager', {
        getSetting: vi.fn().mockResolvedValue(1)
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('X-JD v2 请求签名与设备登记', () => {
    it('首次请求先登记设备，再以设备签名请求详情', async () => {
        gmRequest.mockResolvedValueOnce(DEVICE_RESPONSE).mockResolvedValueOnce(DETAIL_RESPONSE);
        await fetchMovieDetail('1');
        expect(gmRequest).toHaveBeenCalledTimes(2);

        const [registerMethod, registerUrl, registerBody, , registerHeaders] =
            gmRequest.mock.calls[0];
        expect(registerMethod).toBe('POST');
        expect(registerUrl).toBe('https://jdforrepam.com/api/v2/devices');
        expect(registerBody).toBeNull();
        expect(registerHeaders['X-JD-Key']).toBe('zgderkluz0');
        expect(registerHeaders['X-JD-Sign']).toMatch(/^[0-9a-f]{64}$/);
        expect(registerHeaders.authorization).toBeUndefined();

        const [method, url, data, , headers] = gmRequest.mock.calls[1];
        expect(method).toBe('GET');
        expect(data).toBeNull();
        const parsed = new URL(url);
        expect(parsed.origin).toBe('https://jdforrepam.com');
        expect(parsed.pathname).toBe('/api/v4/movies/1');
        const keys = Array.from(parsed.searchParams.keys());
        expect(keys).toEqual([...keys].sort());
        expect(parsed.searchParams.get('app_channel')).toBe('official');
        expect(parsed.searchParams.get('app_version')).toBe('1.9.44');
        expect(parsed.searchParams.get('app_version_number')).toBe('10944');
        expect(parsed.searchParams.get('platform')).toBe('android');
        expect(parsed.searchParams.get('device_uuid')).toBeTruthy();
        expect(headers['X-JD-Device']).toBe('dev-1');
        expect(headers['X-JD-Ts']).toMatch(/^\d+$/);
        expect(headers['X-JD-Nonce']).toMatch(/^[0-9a-f]{32}$/);

        const expectedSign = createHmac('sha256', 'sec-1')
            .update(
                [
                    'JD2',
                    method,
                    parsed.pathname,
                    parsed.search.slice(1),
                    createHash('sha256').update('').digest('hex'),
                    headers['X-JD-Ts'],
                    headers['X-JD-Nonce'],
                    'dev-1'
                ].join('\n')
            )
            .digest('hex');
        expect(headers['X-JD-Sign']).toBe(expectedSign);
    });

    it('设备凭据落盘后后续请求不再重复登记', async () => {
        gmRequest
            .mockResolvedValueOnce(DEVICE_RESPONSE)
            .mockResolvedValueOnce(DETAIL_RESPONSE)
            .mockResolvedValueOnce(DETAIL_RESPONSE);
        await fetchMovieDetail('1');
        await fetchMovieDetail('2');
        expect(gmRequest).toHaveBeenCalledTimes(3);
        const [, secondUrl, , , secondHeaders] = gmRequest.mock.calls[2];
        expect(secondUrl).toContain('/api/v4/movies/2');
        expect(secondHeaders['X-JD-Device']).toBe('dev-1');
    });

    it('有 app 令牌时附带 Bearer 授权头，无令牌时不附加', async () => {
        localStorage.setItem(APP_AUTH_KEY, 'token-abc');
        gmRequest.mockResolvedValueOnce(DEVICE_RESPONSE).mockResolvedValueOnce(DETAIL_RESPONSE);
        await fetchMovieDetail('1');
        expect(gmRequest.mock.calls[1][4].authorization).toBe('Bearer token-abc');

        localStorage.removeItem(APP_AUTH_KEY);
        gmRequest.mockResolvedValueOnce(DETAIL_RESPONSE);
        await fetchMovieDetail('2');
        expect(gmRequest.mock.calls[2][4].authorization).toBeUndefined();
    });

    it('gmRequest 拒绝的 Error（超时/网络错误）不被当业务信封，按次数重试后抛出', async () => {
        vi.stubGlobal('storageManager', {
            getSetting: vi.fn(async (key: string, def: unknown) =>
                key === 'httpRetryCount' ? 3 : def
            )
        });
        gmRequest
            .mockResolvedValueOnce(DEVICE_RESPONSE)
            .mockRejectedValue(new Error('请求超时: https://jdforrepam.com/api/v1/movies/top?x'));

        await expect(fetchMovieDetail('1')).rejects.toThrow('请求超时');

        expect(gmRequest).toHaveBeenCalledTimes(4);
        const retryNonces = gmRequest.mock.calls.slice(1).map((call) => call[4]['X-JD-Nonce']);
        expect(new Set(retryNonces).size).toBe(3);
    });

    it('DeviceExpired（4xx 拒绝信封）会清除设备并重新登记重试', async () => {
        gmRequest
            .mockResolvedValueOnce(DEVICE_RESPONSE)
            .mockRejectedValueOnce({
                success: 0,
                action: 'DeviceExpired',
                message: '设备已过期',
                data: null
            })
            .mockResolvedValueOnce({
                success: 1,
                action: null,
                message: null,
                data: { device_id: 'dev-2', device_secret: 'sec-2' }
            })
            .mockResolvedValueOnce(DETAIL_RESPONSE);
        await fetchMovieDetail('1');
        expect(gmRequest).toHaveBeenCalledTimes(4);
        expect(gmRequest.mock.calls[2][1]).toBe('https://jdforrepam.com/api/v2/devices');
        expect(gmRequest.mock.calls[3][4]['X-JD-Device']).toBe('dev-2');
    });
});

describe('详情接口错误路径', () => {
    it('缺 data 时抛出服务器 message，且不触发红色 toast', async () => {
        const toastify = vi.fn();
        vi.stubGlobal('Toastify', toastify);
        gmRequest.mockResolvedValueOnce(DEVICE_RESPONSE).mockResolvedValueOnce({
            success: 0,
            action: 'JWTVerificationError',
            message: '账号未登录',
            data: null
        });
        await expect(fetchMovieDetail('1')).rejects.toThrow('账号未登录');
        expect(toastify).not.toHaveBeenCalled();
    });

    it('缺 data 且无 message 时回退为通用失败文案', async () => {
        gmRequest.mockResolvedValueOnce(DEVICE_RESPONSE).mockResolvedValueOnce({
            success: 0,
            action: null,
            message: '',
            data: null
        });
        await expect(fetchMovieDetail('1')).rejects.toThrow('获取视频详情失败');
    });
});

describe('登录态失效文案判定', () => {
    it('识别服务器登录态失效文案', () => {
        expect(isAppAuthErrorMessage('账号未登录')).toBe(true);
        expect(isAppAuthErrorMessage('JWTVerificationError')).toBe(true);
        expect(isAppAuthErrorMessage('請先登入')).toBe(true);
        expect(isAppAuthErrorMessage('请先登录')).toBe(true);
        expect(isAppAuthErrorMessage('請登錄帳號')).toBe(true);
        expect(isAppAuthErrorMessage('请登录帐号')).toBe(true);
        expect(isAppAuthErrorMessage('帐号不存在')).toBe(true);
    });

    it('普通错误不误判为登录态失效', () => {
        expect(isAppAuthErrorMessage('请求超时')).toBe(false);
        expect(isAppAuthErrorMessage('获取视频详情失败')).toBe(false);
    });
});

describe('登录弹窗与提示渲染契约', () => {
    it('登录弹窗包含用户名、密码、验证码输入与验证码图片元素', () => {
        const html = jsxToString(createElement(LoginDialog));
        const doc = new DOMParser().parseFromString(html, 'text/html');
        expect(doc.querySelector('#username')).toBeTruthy();
        expect(doc.querySelector('#password')).toBeTruthy();
        expect(doc.querySelector('#captcha')).toBeTruthy();
        expect(doc.querySelector('#captchaRefresh')).toBeTruthy();
        expect(doc.querySelector('#captchaImg')).toBeTruthy();
        expect(doc.querySelector('#loginBtn')).toBeTruthy();
    });

    it('Fc2AuthNotice 展示两套体系说明、服务器 message 与登录按钮', () => {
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
