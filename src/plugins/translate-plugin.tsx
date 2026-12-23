/**
 * 标题翻译插件 TranslatePlugin。
 * 独立化自新版 archetype/jhs.3.3.6.027.user.js，覆盖列表页委托 + 详情页自动翻译。
 */
import { YES } from '@constants/status';

import { featureFlags } from '@platform/runtime/feature-flags';
import { siteSelector } from '@platform/site/selectors';
import { jsxToString } from '@platform/ui/jsx-to-string';
import type { PageType } from '@platform/runtime/page-context';
import { readPersistentEntry, writePersistentEntry } from '@platform/storage/persistent-data-store';
import { translateText } from '@platform/util/util-translate';

import { BasePlugin } from '@plugins/base-plugin';

import { TranslatedTitle } from '@components/misc/translated-title';

import translatePluginCssRaw from '@styles/translate-plugin.css?raw';

export class TranslatePlugin extends BasePlugin {
    getName(): string {
        return 'TranslatePlugin';
    }

    /** 仅在详情页激活（doc/140）。 */
    get pageTypes(): PageType[] {
        return ['detail'];
    }

    async initCss(): Promise<string> {
        return translatePluginCssRaw;
    }

    async handle(): Promise<void> {
        if (!featureFlags.translatePlugin) return;
        if (window.isDetailPage) {
            // 详情页 h2 首节点已有独立番号 <strong>，译文不再重复拼接番号
            this.translate(undefined, false).then();
        }
    }

    /**
     * 翻译标题：详情页注入 .translated-title；列表页可传 carNum 写入缓存。
     * @param carNum 番号（缓存 key）
     * @param showCarNum 是否在译文前显示番号
     */
    async translate(carNum?: string, showCarNum: boolean = true): Promise<void> {
        if ((await storageManager.getSetting('translateTitle', YES)) !== YES) {
            return;
        }
        let $titleElement = $(siteSelector('detailOriginTitle'));
        if (!$titleElement.length) $titleElement = $(siteSelector('detailCurrentTitle'));
        if (!$titleElement.length) $titleElement = $('h3');
        // 列表页：若在 .item 上下文，优先 video-title
        if (!$titleElement.length) return;

        const originalText = $titleElement.text().trim();
        if (!originalText) {
            show.error('获取标题失败, 无法进行翻译');
            return;
        }

        // 避免重复注入
        if ($titleElement.next('.translated-title').length) {
            return;
        }

        $titleElement.after(jsxToString(<TranslatedTitle>翻译中...</TranslatedTitle>));
        const $loadingElement = $titleElement.next('.translated-title');
        if (!carNum) {
            try {
                carNum = this.getPageInfo().carNum || '';
            } catch {
                carNum = '';
            }
        }
        let cached: string | undefined;
        if (carNum) {
            try {
                cached = await readPersistentEntry<string>('translate', carNum, 'jhs_translate');
            } catch (error: unknown) {
                clog.warn('读取翻译缓存失败:', error);
            }
        }
        if (carNum && cached) {
            $loadingElement.html(
                showCarNum ? carNum + '&nbsp;&nbsp;&nbsp;' + cached : cached
            );
            return;
        }
        try {
            const translatedText = await translateText(originalText, 'ja', 'zh-CN');
            $loadingElement.html(
                showCarNum && carNum
                    ? carNum + '&nbsp;&nbsp;&nbsp;' + translatedText
                    : translatedText
            );
            if (carNum) {
                writePersistentEntry('translate', 'jhs_translate', carNum, translatedText);
            }
        } catch (error: unknown) {
            clog.error('翻译失败:', error);
            // 区分超时（AbortError）与其他错误
            const isTimeout = error instanceof DOMException && error.name === 'AbortError';
            const message = isTimeout
                ? '翻译超时，请稍后重试'
                : `翻译失败: ${error instanceof Error ? error.message : String(error)}`;
            $loadingElement.replaceWith(
                jsxToString(<TranslatedTitle error>{message}</TranslatedTitle>)
            );
        }
    }
}
