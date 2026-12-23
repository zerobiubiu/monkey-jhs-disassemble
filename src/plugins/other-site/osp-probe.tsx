/**
 * 单站点探测 —— 从 other-site-plugin.tsx 拆出的网络 + 缓存 + DOM 方法。
 *
 * probeSite 对应原 handleSite 方法体（原 L4916-5051）：查缓存 → 请求搜索页 →
 * 解析详情链接 → 更新按钮与缓存。异常按 Just a moment / 重定向 / 404 / 其它分类着色与提示。
 */
import { jsxToString } from '@platform/ui/jsx-to-string';
import { readPersistentEntry, writePersistentEntry } from '@platform/storage/persistent-data-store';

import type { OtherSitePlugin } from '@plugins/other-site-plugin';
import { isCacheEntryValid, parseSiteSearchResult } from '@plugins/other-site/domain/osp-helpers';
import type { SiteConfig } from '@plugins/other-site/domain/osp-types';
import { rememberOtherSiteCacheEntry } from '@plugins/other-site/osp-preload-cache';

import { SiteResultTag } from '@components/other-site/site-result-tag';

/**
 * 单站点探测：查缓存 → 请求搜索页 → 解析详情链接 → 更新按钮与缓存。
 * 对应原 L4916-5051。
 * @param plugin OtherSitePlugin 实例（提供颜色配置 / 缓存 TTL 等协作状态）。
 * @param carNum 番号。
 * @param siteConfig 站点配置。
 * 异常按 Just a moment / 重定向 / 404 / 其它分类着色与提示。返回 Promise<void>。
 */
export async function probeSite(
    plugin: OtherSitePlugin,
    carNum: string,
    siteConfig: SiteConfig
): Promise<void> {
    const buttonEl = $(`#${siteConfig.id}`);
    if (siteConfig.initUrl) {
        buttonEl.attr('href', await siteConfig.initUrl(carNum));
        buttonEl.css('backgroundColor', plugin.warnBackgroundColor);
    }
    try {
        if (buttonEl.attr('href')) {
            return;
        }
        if (utils.isHidden(buttonEl)) {
            return;
        }
        const storageKey = 'jhs_other_site';
        const cacheKey = carNum + '_' + siteConfig.id.replace('Btn', '');
        const cachedResult = await readPersistentEntry<{ type?: string; url?: string }>(
            'otherSite',
            cacheKey,
            storageKey
        );
        if (cachedResult && isCacheEntryValid(cachedResult, plugin.preloadCacheTTLDays)) {
            if (cachedResult.type === 'single') {
                buttonEl.attr('href', cachedResult.url);
                buttonEl.css('backgroundColor', plugin.okBackgroundColor);
            } else if (cachedResult.type === 'multiple') {
                buttonEl.attr('href', cachedResult.url);
                buttonEl.append(jsxToString(<SiteResultTag />));
                buttonEl.css('backgroundColor', plugin.okBackgroundColor);
            }
            return;
        }
        const baseUrl = await siteConfig.getBaseUrl();
        const searchUrl = siteConfig.searchPath(baseUrl, carNum);
        buttonEl.attr('href', searchUrl);
        const htmlContent = await gmHttp.get(
            searchUrl,
            undefined,
            siteConfig.headers,
            true
        );
        const $dom = utils.htmlTo$dom(String(htmlContent));

        const resultData = parseSiteSearchResult(siteConfig, $dom, baseUrl, carNum, searchUrl);
        let tagHtml = '';
        if (resultData?.type === 'single') {
            buttonEl.attr('href', resultData.url);
            buttonEl.css('backgroundColor', plugin.okBackgroundColor);
        } else if (resultData?.type === 'multiple') {
            buttonEl.attr('href', searchUrl);
            tagHtml += jsxToString(<SiteResultTag />);
            buttonEl.css('backgroundColor', plugin.okBackgroundColor);
        } else {
            buttonEl.attr('href', searchUrl);
            buttonEl.attr('title', '未查询到, 点击前往搜索页');
            buttonEl.css('backgroundColor', plugin.errorBackgroundColor);
        }
        if (resultData) {
            const entry = { ...resultData, ts: Date.now() };
            rememberOtherSiteCacheEntry(plugin, cacheKey, entry);
            writePersistentEntry('otherSite', storageKey, cacheKey, entry);
        }
        if (tagHtml) {
            buttonEl.append(tagHtml);
        }
    } catch (error: unknown) {
        const errorMsg = String(error);
        const siteName = siteConfig.id.replace('Btn', '');
        if (errorMsg.includes('Just a moment')) {
            buttonEl.attr('title', '请求失败：Cloudflare 安全检查。');
            buttonEl.css('backgroundColor', plugin.warnBackgroundColor);
            clog.warn(`检测第三方资源失败, ${siteName} 需Cloudflare安全检查`);
        } else if (errorMsg.includes('重定向')) {
            buttonEl.attr('title', '域名失效');
            buttonEl.css('backgroundColor', plugin.domainErrorBackgroundColor);
            clog.warn(`检测第三方资源失败, ${siteName} 域名被重定向`);
        } else if (errorMsg.includes('404 Page Not Found')) {
            buttonEl.attr('title', '未查询到, 点击前往搜索页');
            buttonEl.css('backgroundColor', plugin.errorBackgroundColor);
        } else {
            clog.error(error);
            buttonEl.attr('title', '请求失败。');
            buttonEl.css('backgroundColor', plugin.errorBackgroundColor);
            clog.warn(`检测第三方资源失败, ${siteName}`);
        }
    }
}
