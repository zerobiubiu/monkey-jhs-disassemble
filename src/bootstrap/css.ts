/**
 * 启动序列 · CSS 注入（P2 从 `main.tsx` 提取）。
 *
 * 规范 3.3.6：组合根「不承载任何业务逻辑」。原 `main.tsx` 里的占位符填充与
 * 滚条 CSS 生成是纯技术装配，抽到此处后 `main.tsx` 只剩「按序调用」。
 *
 * 注入顺序即层叠顺序，**不可调整**（后注入者覆盖前者）：
 *   javdb-site（仅 JavDB）→ a-normal-buttons → common-toolbar
 *   → accessibility → design-tokens → filter-chip-base
 *
 * 另导出 `injectLoadingCss` / `injectViewerCss` / `injectLoggerCss`：
 * 这三张样式表由各自的启动阶段在**恰当时机**注入（loading 在挂载 loading 前、
 * viewer 在图片查看器初始化时、logger 在日志控制台创建时），故拆为独立函数。
 */
import { CSS_PLACEHOLDER, fillCssPlaceholder, injectCss } from '@platform/ui/style-injector';
import { isJavdbHomePath } from '@platform/runtime/page-context';
import { siteSelector } from '@platform/site/selectors';

import { isJavdbSite } from '@constants/site';

import aNormalButtonsCssRaw from '@styles/a-normal-buttons.css?raw';
import accessibilityCssRaw from '@styles/accessibility.css?raw';
import commonToolbarCssRaw from '@styles/common-toolbar.css?raw';
import designTokensCssRaw from '@styles/design-tokens.css?raw';
import filterChipBaseCssRaw from '@styles/filter-chip-base.css?raw';
import filterShellCssRaw from '@styles/filter-shell/filter-shell.css?raw';
import javdbSiteCssRaw from '@styles/javdb-site.css?raw';
import loggerCssRaw from '@styles/logger.css?raw';
import loadingCssRaw from '@styles/loading.css?raw';
import viewerCssRaw from '@styles/viewer.css?raw';

/**
 * 生成滚条样式（替换 `__SCROLLBAR__` 占位符）。
 *
 * 原实现内联在 `main.tsx`，逐字保留以维持零偏差。
 */
function generateScrollbarCss(): string {
    const scrollbarSelectors: string[] = [
        '.jhs-scrollbar',
        '.content-panel',
        '.tabulator-tableholder',
        '.has-navbar-fixed-top',
        '.layui-layer-content'
    ];
    const appendPseudo = (selectors: string[], pseudo: string) =>
        selectors.map((selector: string) => `${selector}${pseudo}`).join(',');
    const trackPseudo = '::-webkit-scrollbar-track';
    const thumbPseudo = '::-webkit-scrollbar-thumb';
    const thumbHoverPseudo = '::-webkit-scrollbar-thumb:hover';
    return `\n    ${appendPseudo(scrollbarSelectors, '::-webkit-scrollbar')}{width:6px;height:6px;}\n    ${appendPseudo(scrollbarSelectors, trackPseudo)}{background:#f1f1f1;border-radius:10px;}\n    ${appendPseudo(scrollbarSelectors, thumbPseudo)}{background:#888;border-radius:10px;}\n    ${appendPseudo(scrollbarSelectors, thumbHoverPseudo)}{background:#555;}\n    `
        .trim()
        .replace(/\n/g, '');
}

/** `hideNav=1` 时隐藏站点原生导航（原 `javdbHideNavCss`）。 */
function buildHideNavCss(): string {
    if (!window.location.href.includes('hideNav=1')) return '';
    // 选择器取自注册表（规范：站点原生选择器唯一权威在 platform/site/selectors.ts）
    const mainNav = siteSelector('mainNav');
    const searchBar = siteSelector('searchBarContainer');
    return `\n        ${mainNav},${searchBar} {\n            display: none !important;\n        }\n        \n        html {\n            padding-top:0px!important;\n        }\n    `;
}

/** doc/51：首页隐藏站点原生「大封面 / 小封面」切换（非首页替换为空串）。 */
function buildHideCoverSizeCss(): string {
    return isJavdbHomePath() ? `${siteSelector('listCoverSizeSwitch')}{display:none!important;}` : '';
}

/**
 * 注入启动阶段的全局样式表（页面判定之前，仅用 `main.tsx` 的静态判断）。
 *
 * 注意：本函数只依赖 `isJavdbSite` 常量与 `window.location`，不依赖
 * `initPageContext()` 的检测结果 —— 与 `main.tsx` 原顺序一致。
 */
export function injectGlobalCss(): void {
    const javdbSiteCss = fillCssPlaceholder(
        fillCssPlaceholder(javdbSiteCssRaw, CSS_PLACEHOLDER.hideNav, buildHideNavCss()),
        CSS_PLACEHOLDER.hideCoverSize,
        buildHideCoverSizeCss()
    );
    const commonToolbarCss = fillCssPlaceholder(
        commonToolbarCssRaw,
        CSS_PLACEHOLDER.scrollbar,
        generateScrollbarCss()
    );

    if (isJavdbSite) {
        injectCss(javdbSiteCss);
    }
    injectCss(aNormalButtonsCssRaw);
    injectCss(commonToolbarCss);
    injectCss(accessibilityCssRaw);
    injectCss(designTokensCssRaw);
    injectCss(filterChipBaseCssRaw);
    injectCss(filterShellCssRaw);
}

/** 注入 loading 样式（在挂载 `window.loading` 之前调用）。 */
export function injectLoadingCss(): void {
    injectCss(loadingCssRaw);
}

/** 注入图片查看器样式（在初始化查看器之前调用）。 */
export function injectViewerCss(): void {
    injectCss(viewerCssRaw);
}

/** 注入日志控制台样式（在创建 `clog` 之前调用）。 */
export function injectLoggerCss(): void {
    injectCss(loggerCssRaw);
}