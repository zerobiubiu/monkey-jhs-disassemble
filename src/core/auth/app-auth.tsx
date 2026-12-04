/**
 * 移动端接口登录共享入口（doc/80）。
 *
 * 背景：JavDB 的 FC2 详情/榜单等数据来自移动端 API（jdforrepam.com），
 * 与浏览器网页登录是**两套账号体系**。网页已登录不代表移动端接口已登录；
 * 接口在缺少 app 令牌（localStorage `jhs_appAuthorization`）时返回
 * 「账号未登录」，原实现把它当作红色 toast 直接甩给用户，且 FC2 弹窗与热播
 * 评分共用同一请求，会重复弹窗。
 *
 * 本模块把原先只存在于 Top250 插件内的登录弹窗抽取为共享能力，供：
 * - Top250 增强榜单（原有行为：登录成功后刷新页面）
 * - FC2 详情弹窗（登录成功后重试数据加载，不刷新页面）
 * 复用同一套 /v1/sessions 提交流程，避免第二份实现。
 *
 * $ / layer / show / clog / gmHttp 由 globals.d.ts 声明为 any。
 */
import { API_BASE, APP_AUTH_KEY, reBuildSignature } from '../../constants/api';

import { jsxToString } from '../jsx-to-string';
import { withLoading } from '../util/util-async';

import { LoginDialog } from '../../components/dialogs/login-dialog';

/** 打开移动端登录框的可选参数。 */
export interface AppLoginOptions {
    /** 打开登录框前的提示文案（不传则不提示）。 */
    notice?: string;
    /** 登录成功后的回调；缺省刷新当前页（Top250 原有行为）。 */
    onSuccess?: () => void;
}

/**
 * 打开移动端登录弹窗（用户名/密码 → /v1/sessions → 写入 app 令牌）。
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
            $('#username, #password')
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
            $('#loginBtn').click(function () {
                const username = $('#username').val();
                const password = $('#password').val();
                if (!username || !password) {
                    show.error('请输入用户名和密码');
                    return;
                }
                withLoading(async () => {
                    const response = await (async (username: string, password: string) => {
                        const url = `${API_BASE}/v1/sessions?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}&device_uuid=04b9534d-5118-53de-9f87-2ddded77111e&device_name=iPhone&device_model=iPhone&platform=ios&system_version=17.4&app_version=official&app_version_number=1.9.29&app_channel=official`;
                        const headers = {
                            'user-agent': 'Dart/3.5 (dart:io)',
                            'accept-language': 'zh-TW',
                            'content-type':
                                'multipart/form-data; boundary=--dio-boundary-2210433284',
                            jdsignature: reBuildSignature()
                        };
                        return (await gmHttp.post(url, undefined, headers)) as {
                            success: number;
                            message: string;
                            data: { token: string };
                        };
                    })(username, password);
                    const successFlag = response.success;
                    if (successFlag === 0) {
                        show.error(response.message);
                    } else {
                        if (successFlag !== 1) {
                            clog.error('登录失败', response);
                            throw new Error(response.message);
                        }
                        const token = response.data.token;
                        localStorage.setItem(APP_AUTH_KEY, token);
                        show.ok('登录成功');
                        layer.close(index);
                        if (options.onSuccess) {
                            options.onSuccess();
                        } else {
                            window.location.reload();
                        }
                    }
                }).catch((error: unknown) => {
                    clog.error('登录异常:', error);
                    show.error(error instanceof Error ? error.message : String(error));
                });
            });
        }
    });
}