/**
 * external-styles-plugin.ts —— 构建期将 `src/styles/**\/*.css?raw` 映射为 jsDelivr `@resource`。
 *
 * 背景：
 * 1. Greasy Fork / Sleazy Fork 限制用户脚本本体不超过 2,097,152 字符，禁止靠 minify 绕过；
 * 2. v2.25.25 曾将样式打包为 GitHub Release JSON，但 GitHub Releases 强制返回
 *    `Content-Type: application/octet-stream` 与 `Content-Disposition: attachment`（且含 302 跳转），
 *    导致 Tampermonkey `GM_getResourceText` 读取失败、全站样式丢失。
 *
 * 本插件改为让每张 `src/styles/**\/*.css` 直接走 `cdn.jsdelivr.net/gh/<repo>@v<version>/src/styles/...`
 * （实测 `HTTP 200`、`Content-Type: text/css; charset=utf-8`、`immutable`），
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
