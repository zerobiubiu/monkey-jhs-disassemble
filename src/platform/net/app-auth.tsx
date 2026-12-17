/**
 * 移动端接口登录共享入口（doc/80、doc/157）。
 *
 * 背景：JavDB 的 FC2 详情/榜单等数据来自移动端 API（jdforrepam.com），
 * 与浏览器网页登录是**两套账号体系**。网页已登录不代表移动端接口已登录；
 * 接口在缺少 app 令牌（localStorage `jhs_appAuthorization`）时返回
 * 「账号未登录 / 請登錄帳號」，原实现把它当作红色 toast 直接甩给用户，
 * 且 FC2 弹窗与热播评分共用同一请求，会重复弹窗。
 *
 * 本模块把原先只存在于 Top250 插件内的登录弹窗抽取为共享能力，供：
 * - Top250 增强榜单（原有行为：登录成功后刷新页面）
 * - FC2 详情弹窗（登录成功后重试数据加载，不刷新页面）
 * 复用同一套登录流程（/v1/auth/captcha 图形验证码 → /v1/sessions 表单登录 →
 * 写入 app 令牌），避免第二份实现。登录请求走 `@platform/net/javdb-app-api`
 * 的 X-JD v2 签名与设备登记。
 */
import { withLoading } from '@kernel/util-async';

import { APP_AUTH_KEY, appPostForm } from '@platform/net/javdb-app-api';
import { jsxToString } from '@platform/ui/jsx-to-string';
import { LoginDialog } from '@platform/ui/login-dialog';

/** 图形验证码响应数据。 */
interface LoginCaptchaData {
    captcha_type?: string;
    captcha_key?: string;
    image?: string;
    expires_in?: number;
}

/** 打开移动端登录框的可选参数。 */
export interface AppLoginOptions {
    /** 打开登录框前的提示文案（不传则不提示）。 */
    notice?: string;
    /** 登录成功后的回调；缺省刷新当前页（Top250 原有行为）。 */
    onSuccess?: () => void;
}

/**
 * 打开移动端登录弹窗（用户名/密码/图形验证码 → /v1/sessions → 写入 app 令牌）。
 * @param options 提示文案与成功回调
 */
export function openAppLoginDialog(options: AppLoginOptions = {}): void {
    if (options.notice) {
        show.error(options.notice);
    }
    layer.open({
        type: 1,
        title: 'JavDB',
        closeBtn: 1,
        area: ['360px', 'auto'],
        shadeClose: false,
        content: jsxToString(<LoginDialog />),
        success: (_layero: unknown, index: number) => {
            // 补回原版内联 onfocus/onblur/onmouseover/onmouseout 视觉装饰
            // （jsxToString 忽略 on* 事件属性，组件只保留静态结构）。
            // jQuery `on` 回调内 `this` 为 DOM 元素，须用 function 非 arrow。
            $('#username, #password, #captcha')
                .on('focus', function (this: HTMLElement) {
                    this.style.borderColor = '#4a8bfc';
                    this.style.background = '#fff';
                })
                .on('blur', function (this: HTMLElement) {
                    this.style.borderColor = '#e0e0e0';
                    this.style.background = '#f9f9f9';
                });
            $('#loginBtn')
                .on('mouseover', function (this: HTMLElement) {
                    this.style.background = '#3a7be0';
                })
                .on('mouseout', function (this: HTMLElement) {
                    this.style.background = '#4a8bfc';
                });

            /** 当前验证码挑战 key（随图片一起刷新）。 */
            let captchaKey = '';

            const loadCaptcha = async (): Promise<void> => {
                try {
                    const response = await appPostForm<LoginCaptchaData>(
                        '/api/v1/auth/captcha',
                        {}
                    );
                    const data = response.data;
                    if (!data || !data.captcha_key || !data.image) {
                        throw new Error(response.message || '获取验证码失败');
                    }
                    captchaKey = data.captcha_key;
                    const mime = data.image.startsWith('/9j/')
                        ? 'image/jpeg'
                        : data.image.startsWith('R0lGOD')
                          ? 'image/gif'
                          : 'image/png';
                    $('#captchaImg')
                        .attr('src', `data:${mime};base64,${data.image}`)
                        .show();
                    $('#captchaRefresh').text('换一张');
                    $('#captcha').val('');
                } catch (error: unknown) {
                    captchaKey = '';
                    $('#captchaImg').hide().removeAttr('src');
                    clog.error('获取验证码失败:', error);
                    show.error(
                        '获取验证码失败: ' +
                            (error instanceof Error ? error.message : String(error))
                    );
                }
            };

            $('#captchaRefresh').on('click', () => {
                void loadCaptcha();
            });
            $('#captchaImg').on('click', () => {
                void loadCaptcha();
            });
            void loadCaptcha();

            $('#loginBtn').click(function () {
                const username = $('#username').val();
                const password = $('#password').val();
                const captcha = $('#captcha').val();
                if (!username || !password) {
                    show.error('请输入用户名和密码');
                    return;
                }
                if (!captchaKey || !captcha) {
                    show.error('请输入验证码');
                    return;
                }
                withLoading(async () => {
                    const response = await appPostForm<{
                        token?: string;
                        access_token?: string;
                    }>('/api/v1/sessions', {
                        username,
                        password,
                        captcha_key: captchaKey,
                        captcha
                    });
                    const successFlag = response.success;
                    if (successFlag === 0) {
                        show.error(response.message || '登录失败');
                        await loadCaptcha();
                        return;
                    }
                    if (successFlag !== 1) {
                        clog.error('登录失败', response);
                        throw new Error(response.message || '登录失败');
                    }
                    const token = response.data?.token || response.data?.access_token;
                    if (!token) {
                        throw new Error('登录响应缺少令牌');
                    }
                    localStorage.setItem(APP_AUTH_KEY, token);
                    show.ok('登录成功');
                    layer.close(index);
                    if (options.onSuccess) {
                        options.onSuccess();
                    } else {
                        window.location.reload();
                    }
                }).catch((error: unknown) => {
                    clog.error('登录异常:', error);
                    show.error(error instanceof Error ? error.message : String(error));
                    void loadCaptcha();
                });
            });
        }
    });
}
