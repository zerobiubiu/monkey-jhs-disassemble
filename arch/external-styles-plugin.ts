/**
 * external-styles-plugin.ts —— 构建期外置 `src/styles/**\/*.css?raw` 至独立 JSON 资源。
 *
 * 背景：Greasy Fork / Sleazy Fork 严格限制用户脚本本体不超过 2,097,152 字符，
 * 且禁止通过 minify/混淆代码绕过上限。本插件仅在 `vite build` 阶段把所有
 * `src/styles/**\/*.css?raw` 抽离为单个可读 JSON 资产 `javdb-power-tools-styles.json`，
 * 由用户脚本 `@resource jhs_styles` + `GM_getResourceText` 运行时按需读取，
 * 零功能变更、零样式顺序变更、零额外页面请求（安装/更新时由脚本管理器预缓存）。
 *
 * 非 build 场景（`vite dev` / `vitest`）不启用，保持原有 `?raw` 内联行为。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

export const STYLES_ASSET_NAME = 'javdb-power-tools-styles.json';

/**
 * 仅处理 `src/styles/` 下的 `.css?raw` 导入（不含 Shoelace 等 node_modules 主题 CSS）。
 */
export function externalStylesPlugin(): Plugin {
    const stylesDir = path.resolve('src/styles').replace(/\\/g, '/') + '/';
    const collected = new Map<string, string>();

    return {
        name: 'jhs-external-styles',
        apply: 'build',
        enforce: 'pre',
        buildStart() {
            collected.clear();
        },
        load(id: string) {
            if (!id.endsWith('.css?raw')) return null;
            const rawPath = id.slice(0, -'?raw'.length);
            const normalized = rawPath.replace(/\\/g, '/');
            if (!normalized.startsWith(stylesDir)) return null;

            const relKey = normalized.slice(stylesDir.length);
            const cssText = readFileSync(rawPath, 'utf8').replace(/\r\n/g, '\n');
            collected.set(relKey, cssText);
            this.addWatchFile(rawPath);

            return [
                "import { getStyleResource } from '@platform/runtime/style-resources';",
                `export default getStyleResource(${JSON.stringify(relKey)});`
            ].join('\n');
        },
        generateBundle() {
            if (collected.size === 0) {
                this.error('jhs-external-styles: 未收集到任何 src/styles/*.css?raw 资源');
            }
            const sorted = Object.fromEntries(
                [...collected.entries()].sort(([a], [b]) => a.localeCompare(b))
            );
            this.emitFile({
                type: 'asset',
                fileName: STYLES_ASSET_NAME,
                source: `${JSON.stringify(sorted, null, 2)}\n`
            });
        }
    };
}
