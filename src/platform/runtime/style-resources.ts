/**
 * 外部 `@resource` 样式读取与注入（配合 `arch/external-styles-plugin.ts` 与 `vite.config.ts`）。
 *
 * 将第三方库 CSS（jsDelivr CDN）与项目自有 `src/styles/**\/*.css`（版本化 Release JSON）
 * 移出用户脚本本体，避免超过 Greasy Fork / Sleazy Fork 的 2,097,152 字符上限；
 * 安装或更新时由脚本管理器预缓存，运行时同步读取、零页面额外请求。
 */
import { injectCss } from '@platform/ui/style-injector';

/** 项目自有样式表 JSON 的 `@resource` 键名（与 `vite.config.ts` 保持一致）。 */
export const STYLE_RESOURCE_NAME = 'jhs_styles';

let cachedStyles: Record<string, string> | null = null;

function readRawResource(name: string): string {
    if (typeof GM_getResourceText !== 'function') return '';
    try {
        return GM_getResourceText(name) || '';
    } catch {
        return '';
    }
}

/**
 * 将 CSS 内的相对 `url(...)` 改写为指定 CDN 目录下的绝对地址。
 *
 * 仅跳过 `data:` / `http:` / `https:` / 协议相对 `//` / 根绝对 `/` / 锚点 `#`；
 * 用于 `layui-layer/layer.css` 这类依赖同目录图片资产的外部样式表。
 */
export function rewriteRelativeCssUrls(css: string, baseUrl: string): string {
    const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (full, quote: string, rawUrl: string) => {
        const trimmed = rawUrl.trim();
        if (!trimmed || /^(?:data:|https?:|\/\/|\/|#)/i.test(trimmed)) {
            return full;
        }
        return `url(${quote}${normalizedBase}${trimmed}${quote})`;
    });
}

/** 读取并缓存 `@resource` 中的单张项目样式表（键为相对 `src/styles/` 的 POSIX 路径）。 */
export function getStyleResource(key: string): string {
    if (cachedStyles === null) {
        const raw = readRawResource(STYLE_RESOURCE_NAME);
        if (!raw) {
            cachedStyles = {};
        } else {
            try {
                const parsed = JSON.parse(raw) as unknown;
                cachedStyles =
                    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
                        ? (parsed as Record<string, string>)
                        : {};
            } catch {
                cachedStyles = {};
            }
        }
    }
    return cachedStyles[key] ?? '';
}

/** 读取单个外部 CSS `@resource` 文本，可选改写其中的相对 `url(...)`。 */
export function getExternalCssResource(name: string, relativeBaseUrl?: string): string {
    const raw = readRawResource(name);
    if (!raw) return '';
    return relativeBaseUrl ? rewriteRelativeCssUrls(raw, relativeBaseUrl) : raw;
}

/** 读取外部 CSS `@resource` 并注入 `document.head`。 */
export function injectExternalCssResource(name: string, relativeBaseUrl?: string): void {
    injectCss(getExternalCssResource(name, relativeBaseUrl));
}
