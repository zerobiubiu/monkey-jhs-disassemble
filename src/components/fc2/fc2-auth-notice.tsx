/**
 * Fc2AuthNotice —— FC2 弹窗内的移动端接口登录态提示（React 函数组件，JSX，doc/80）。
 *
 * FC2 详情/磁力/评论/相关数据全部来自 JavDB 移动端 API（jdforrepam.com），
 * 与浏览器网页登录是两套账号体系。当接口返回「账号未登录」类提示时，
 * 用它替代原来的红色 toast + 重复错误块：说明数据来源、给出可直接操作的
 * 「登录移动端接口」按钮（登录成功后原地重试加载，不刷新页面）。
 *
 * 按钮事件由 fc2-plugin.tsx 的 handleMovieDetail 在渲染后按
 * `#fc2-auth-login-btn` 绑定（data/ID 契约），本组件只产出 DOM 与文案。
 * 视觉样式由 styles/fc2-plugin.css 的 `.fc2-auth-notice` 规则提供。
 */

/** Fc2AuthNotice 的属性。 */
export interface Fc2AuthNoticeProps {
    /** 服务器返回的原始 message（如「账号未登录」）。 */
    message: string;
}

/**
 * 渲染移动端登录态提示块。
 * @param props.message 服务器返回的原始 message
 * @returns 提示块 JSX，经 jsxToString 转 HTML 字符串后写入 .movie-info-container。
 */
export function Fc2AuthNotice({ message }: Fc2AuthNoticeProps) {
    return (
        <div className="fc2-auth-notice">
            <p className="fc2-auth-notice__title">此页数据来自 JavDB 移动端接口</p>
            <p className="fc2-auth-notice__desc">
                与网站登录属于两套体系，当前接口返回「{message}」。完成移动端登录后即可加载，
                无需刷新页面。
            </p>
            <button type="button" id="fc2-auth-login-btn" className="fc2-auth-notice__btn">
                登录移动端接口
            </button>
        </div>
    );
}