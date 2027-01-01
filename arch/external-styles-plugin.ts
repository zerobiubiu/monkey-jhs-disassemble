/**
 * external-styles-plugin.ts —— 构建期样式外置/内联双模式插件。
 *
 * 背景：
 * 1. 默认构建（release / CI）：将 56 份 `src/styles/**\/*.css?raw` 映射为 jsDelivr `@resource`
 *    （`HTTP 200`、`Content-Type: text/css; charset=utf-8`），配合 `vite.config.ts` 的 6 份库 CSS
 *    `@resource`，让发布产物保持未压缩且低于 Greasy Fork / Sleazy Fork 2,097,152 字符上限。
 * 2. 本地内联构建（`vite build --mode standalone`）：输出 `dist/monkey-jhs-disassemble.local.user.js`，
 *    把全部 56 份自有 CSS 与 6 份第三方库 CSS 一并内联进产物，供 `@require file:///...`
 *    本地开发壳使用（无需在包装脚本中维护 `@resource` 与 `GM_getResourceText`）。
 *
 * 非 build 场景（`vite dev` / `vitest`）不启用，保持原有 `?raw` 内联行为。
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

const STYLE_REPO_BASE = 'https://cdn.jsdelivr.net/gh/zerobiubiu/monkey-jhs-disassemble';

/** 由相对 `src/styles/` 的 POSIX 路径生成稳定、无冲突的 `@resource` 键名。 */
export function styleResourceName(relKey: string): string {
    return `jhs_s_${relKey
        .replace(/\.css$/, '')
        .replace(/\//g, '__')
        .replace(/[^a-zA-Z0-9_-]/g, '_')}`;
}

/** 递归收集 `src/styles/` 下全部 `.css` 相对 POSIX 路径。 */
export function listStyleRelKeys(stylesDir = path.resolve('src/styles')): string[] {
    const out: string[] = [];
    const walk = (rel: string): void => {
        for (const entry of readdirSync(path.join(stylesDir, rel), { withFileTypes: true })) {
            const next = rel ? `${rel}/${entry.name}` : entry.name;
            if (entry.isDirectory()) walk(next);
            else if (entry.name.endsWith('.css')) out.push(next);
        }
    };
    walk('');
    return out.sort((a, b) => a.localeCompare(b));
}

/** 生成 `vite-plugin-monkey` `userscript.resource` 所需的全部自有样式映射。 */
export function collectStyleResources(version: string): Record<string, string> {
    const entries: Record<string, string> = {};
    const seen = new Set<string>();
    for (const relKey of listStyleRelKeys()) {
        const name = styleResourceName(relKey);
        if (seen.has(name)) {
            throw new Error(`external-styles-plugin: @resource 名称冲突 (${name} <- ${relKey})`);
        }
        seen.add(name);
        entries[name] = `${STYLE_REPO_BASE}@v${version}/src/styles/${relKey}`;
    }
    return entries;
}

/**
 * 仅在 `vite build` 阶段把 `src/styles/**\/*.css?raw` 替换为 `getExternalCssResource('<name>')`。
 */
export function externalStylesPlugin(): Plugin {
    const stylesDir = path.resolve('src/styles').replace(/\\/g, '/') + '/';

    return {
        name: 'jhs-external-styles',
        apply: 'build',
        enforce: 'pre',
        load(id: string) {
            if (!id.endsWith('.css?raw')) return null;
            const rawPath = id.slice(0, -'?raw'.length);
            const normalized = rawPath.replace(/\\/g, '/');
            if (!normalized.startsWith(stylesDir)) return null;

            const relKey = normalized.slice(stylesDir.length);
            const resourceName = styleResourceName(relKey);
            this.addWatchFile(rawPath);

            return [
                "import { getExternalCssResource } from '@platform/runtime/style-resources';",
                `export default getExternalCssResource(${JSON.stringify(resourceName)});`
            ].join('\n');
        }
    };
}

/**
 * 本地内联模式插件：将 `@platform/runtime/style-resources` 替换为直接内联 6 份库 CSS 的实现，
 * 让 `dist/monkey-jhs-disassemble.local.user.js` 完全脱离 `@resource` 与 `GM_getResourceText`。
 */
export function inlineStyleResourcesPlugin(): Plugin {
    const targetFile = path.resolve('src/platform/runtime/style-resources.ts').replace(/\\/g, '/');

    return {
        name: 'jhs-inline-style-resources',
        apply: 'build',
        enforce: 'pre',
        load(id: string) {
            const cleanId = id.split('?')[0].replace(/\\/g, '/');
            if (cleanId !== targetFile) return null;
            return [
                "import layerCss from 'layui-layer/layer.css?inline';",
                "import toastifyCss from 'toastify-js/src/toastify.css?inline';",
                "import viewerCss from 'viewerjs/dist/viewer.min.css?inline';",
                "import tabulatorCss from 'tabulator-tables/dist/css/tabulator_semanticui.min.css?inline';",
                "import shoelaceLightCss from '@shoelace-style/shoelace/dist/themes/light.css?raw';",
                "import shoelaceDarkCss from '@shoelace-style/shoelace/dist/themes/dark.css?raw';",
                "import { injectCss } from '@platform/ui/style-injector';",
                'const INLINE_CSS = {',
                '    jhs_css_layer: layerCss,',
                '    jhs_css_toastify: toastifyCss,',
                '    jhs_css_viewer: viewerCss,',
                '    jhs_css_tabulator: tabulatorCss,',
                '    jhs_css_shoelace_light: shoelaceLightCss,',
                '    jhs_css_shoelace_dark: shoelaceDarkCss',
                '};',
                'export function rewriteRelativeCssUrls(css, baseUrl) {',
                "    const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;",
                '    return css.replace(/url\\(\\s*([\'"]?)([^\'")]+)\\1\\s*\\)/gi, (full, quote, rawUrl) => {',
                '        const trimmed = rawUrl.trim();',
                '        if (!trimmed || /^(?:data:|https?:|\\/\\/|\\/|#)/i.test(trimmed)) return full;',
                '        return `url(${quote}${normalizedBase}${trimmed}${quote})`;',
                '    });',
                '}',
                'export function getExternalCssResource(name, relativeBaseUrl) {',
                "    const raw = INLINE_CSS[name] || '';",
                "    if (!raw) return '';",
                '    return relativeBaseUrl ? rewriteRelativeCssUrls(raw, relativeBaseUrl) : raw;',
                '}',
                'export function injectExternalCssResource(name, relativeBaseUrl) {',
                '    injectCss(getExternalCssResource(name, relativeBaseUrl));',
                '}'
            ].join('\n');
        }
    };
}
