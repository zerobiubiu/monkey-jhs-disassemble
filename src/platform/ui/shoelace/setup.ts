/**
 * Shoelace 按需注册与主题样式（宿主零污染）。
 *
 * 只注册设置中心实际用到的 8 个组件：顶层静态副作用 import 触发
 * `customElements.define`（静态引入让 vite-plugin-monkey 保持 IIFE 产物，
 * 不切换 SystemJS 通道）；`ensureShoelaceComponents()` 只做宿主守卫。
 *
 * 主题变量：把 Shoelace 官方 light/dark 主题的选择器作用域收窄到
 * `.jhs-settings-shell`，避免 `:root` 上的 `--sl-*` 与 `color-scheme` 泄漏到宿主页面。
 * 同时覆写品牌主色与浮层层级（必须高于 layer.js 的动态 z-index）。
 *
 * 产物体积：8 个组件 + 两份主题 CSS 全部打进用户脚本，实测见交付报告。
 */

import '@shoelace-style/shoelace/dist/components/switch/switch.js';
import '@shoelace-style/shoelace/dist/components/input/input.js';
import '@shoelace-style/shoelace/dist/components/select/select.js';
import '@shoelace-style/shoelace/dist/components/option/option.js';
import '@shoelace-style/shoelace/dist/components/textarea/textarea.js';
import '@shoelace-style/shoelace/dist/components/button/button.js';
import '@shoelace-style/shoelace/dist/components/badge/badge.js';
import '@shoelace-style/shoelace/dist/components/tooltip/tooltip.js';

import { getExternalCssResource } from '@platform/runtime/style-resources';

/** 设置壳层根类名（主题变量的作用域锚点）。 */
export const SETTINGS_SHELL_CLASS = 'jhs-settings-shell';

/**
 * 把官方主题的 `:root` / `:host` 选择器收窄到设置壳层。
 *
 * light.css 首个选择器为 `:root, :host, .sl-theme-light`，dark.css 为
 * `:host, .sl-theme-dark`；替换后变量只在 `.jhs-settings-shell` 内生效。
 * @param raw 官方主题 CSS 原文
 * @param isDark 是否处理暗色主题
 * @returns 收窄作用域后的 CSS
 */
function scopeTheme(raw: string, isDark: boolean): string {
    const pattern = isDark
        ? /:host,\s*\.sl-theme-dark\s*\{/
        : /:root,\s*:host,\s*\.sl-theme-light\s*\{/;
    const replacement = isDark
        ? `.${SETTINGS_SHELL_CLASS}.sl-theme-dark {`
        : `.${SETTINGS_SHELL_CLASS} {`;
    return raw.replace(pattern, replacement);
}

/** 品牌令牌与浮层层级覆写（追加在官方主题之后，同权重靠后者生效）。 */
const BRAND_OVERRIDES = `
.jhs-settings-shell,
.jhs-settings-shell.sl-theme-dark {
    --sl-color-primary-500: #6c96cf;
    --sl-color-primary-600: #5d87c2;
    --sl-color-primary-700: #4a73b0;
    --sl-z-index-dropdown: 1000000000;
    --sl-z-index-tooltip: 1000000000;
    --sl-font-sans: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC',
        'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
}
`;

/** 供设置样式注入的完整 Shoelace 主题 CSS（亮/暗主题经 `@resource` 外置 + 品牌覆写）。 */
export const SHOELACE_THEMES_CSS = `${scopeTheme(
    getExternalCssResource('jhs_css_shoelace_light'),
    false
)}\n${scopeTheme(getExternalCssResource('jhs_css_shoelace_dark'), true)}\n${BRAND_OVERRIDES}`;

/** 注册结果缓存（幂等：组件在模块求值时已由静态 import 注册）。 */
let registration: Promise<void> | null = null;

/**
 * 确保 8 个 Shoelace 组件已注册（幂等）。
 *
 * 组件在模块求值时由顶层静态 import 完成 `customElements.define`；
 * 此处只做宿主守卫（无 `window` / `customElements` 时安全返回）。
 * @returns 注册完成信号（组件注册在模块求值时已同步完成）
 */
export function ensureShoelaceComponents(): Promise<void> {
    if (typeof window === 'undefined' || typeof customElements === 'undefined') {
        return Promise.resolve();
    }
    registration ??= Promise.resolve();
    return registration;
}