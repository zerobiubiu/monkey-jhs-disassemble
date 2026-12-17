/**
 * LoginDialog —— JavDB 移动端登录弹窗（React 函数组件，JSX）。
 *
 * 提取自 src/plugins/top250-plugin.ts 的 openLoginDialog（L322-323，
 * 原 archetype/jhs.user.js L4666 的 layer.open content）：
 * 用户名 / 密码 / 图形验证码输入框 + 获取验证码按钮 + 验证码图片 + 登录按钮。
 *
 * 2026-12 上游 App API 登录接口要求图形验证码（/v1/auth/captcha → captcha_key + image，
 * /v1/sessions 提交 username/password/captcha_key/captcha），缺少验证码会直接返回
 * UpgradeRequired；故在原 username/password/loginBtn 基础上新增 captcha/captchaRefresh/
 * captchaImg 三个元素，原结构、id 与内联 style 保持不变。
 *
 * jsxToString 忽略 on* 事件属性，视觉装饰（输入框 focus/blur 切 borderColor/background、
 * #loginBtn mouseover/mouseout 切 background）与事件绑定（获取/刷新验证码、登录提交）
 * 由 `@platform/net/app-auth` 的 success 回调持有，组件只负责静态结构。
 *
 * 渲染方式：本组件返回 JSX（React 元素），经 jsxToString 转为 HTML 字符串供
 * `layer.open({ content })` 消费。
 */

/** 输入框共用内联样式。 */
const inputStyle = {
    width: '100%',
    padding: '12px 15px',
    border: '1px solid #e0e0e0',
    borderRadius: '4px',
    boxSizing: 'border-box' as const,
    transition: 'all 0.3s',
    fontSize: '14px',
    background: '#f9f9f9',
    color: '#333'
};

/** 验证码「获取/刷新」按钮内联样式。 */
const captchaRefreshStyle = {
    flex: '0 0 auto',
    padding: '0 12px',
    border: '1px solid #e0e0e0',
    borderRadius: '4px',
    background: '#f9f9f9',
    color: '#4a8bfc',
    fontSize: '13px',
    cursor: 'pointer',
    whiteSpace: 'nowrap' as const
};

/**
 * 渲染 JavDB 登录弹窗的 JSX。
 * @returns 登录表单 JSX（用户名 + 密码 + 验证码输入 + 登录按钮），
 *          经 jsxToString 转 HTML 字符串后供 layer.open({ content }) 消费。
 */
export function LoginDialog() {
    return (
        <div
            style={{
                padding: '30px',
                fontFamily: "'Helvetica Neue', Arial, sans-serif"
            }}
        >
            <div style={{ marginBottom: '25px' }}>
                <input
                    type="text"
                    id="username"
                    name="username"
                    style={inputStyle}
                    placeholder="用户名 | 邮箱"
                />
            </div>

            <div style={{ marginBottom: '15px' }}>
                <input
                    type="password"
                    id="password"
                    name="password"
                    style={inputStyle}
                    placeholder="密码"
                />
            </div>

            <div style={{ display: 'flex', gap: '8px', marginBottom: '15px' }}>
                <input
                    type="text"
                    id="captcha"
                    name="captcha"
                    style={{ ...inputStyle, flex: '1 1 auto', minWidth: 0 }}
                    placeholder="验证码"
                    autoComplete="off"
                />
                <button type="button" id="captchaRefresh" style={captchaRefreshStyle}>
                    获取验证码
                </button>
            </div>

            <img
                id="captchaImg"
                alt="验证码"
                style={{
                    display: 'none',
                    width: '100%',
                    height: '48px',
                    objectFit: 'contain',
                    marginBottom: '15px',
                    border: '1px solid #e0e0e0',
                    borderRadius: '4px',
                    background: '#fff',
                    cursor: 'pointer'
                }}
            />

            <button
                id="loginBtn"
                style={{
                    width: '100%',
                    padding: '12px',
                    background: '#4a8bfc',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    fontSize: '15px',
                    cursor: 'pointer',
                    transition: 'background 0.3s'
                }}
            >
                登录
            </button>
        </div>
    );
}
