/**
 * 列表页标题翻译功能模块。
 * 从 list-page-plugin.tsx 提取，逻辑与原实现一致。
 *
 * 含 translate（JavDb 列表项标题就地翻译，带持久数据存储中的 jhs_translate
 * 番号→译文缓存 + 串行写入队列）与 revertTranslation（还原译文为原文）。
 * 文本节点替换统一委托 lp-dom.replaceTitleTextNodes（D1）。
 * 翻译缓存（cache）与写入队列（writeQueue）保留为插件实例字段，经 plugin 透传。
 */
import { isJavdbSite } from '@constants/site';
import { YES } from '@constants/status';

import { translateText } from '@platform/util/util-translate';
import { readPersistentEntry, writePersistentEntry } from '@platform/storage/persistent-data-store';
import { siteSelector } from '@platform/site/selectors';

import type { ListPagePlugin } from '@plugins/list-page-plugin';
import { replaceTitleTextNodes } from '@plugins/list-page/lp-dom';

/** 翻译 JavDb 列表项标题为中文（带持久数据缓存；未缓存时按可见性延迟请求）。 */
export async function translate(
    plugin: ListPagePlugin,
    $item: JQuery,
    immediate = false
): Promise<void> {
    // 列表页标题就地替换逻辑保留在本方法；TranslatePlugin 负责详情页
    if ((await storageManager.getSetting('translateTitle', YES)) !== YES) {
        return;
    }
    let sourceText = '';
    let carNum = '';
    const videoTitleEl = $item.find(siteSelector('listTitle'));
    if (isJavdbSite) {
        sourceText = videoTitleEl
            .contents()
            .filter(
                (_index: number, node: Node & { textContent: string }) =>
                    node.nodeType === 3 && node.textContent.trim() !== ''
            )
            .text()
            .trim();
        carNum = $item.find(siteSelector('listTitleStrong')).text().trim();
    }
    let cached = plugin.cache[carNum];
    if (!cached && carNum && !plugin.translationChecked.has(carNum)) {
        plugin.translationChecked.add(carNum);
        let stored: string | undefined;
        try {
            stored = await readPersistentEntry<string>('translate', carNum, 'jhs_translate');
        } catch (error: unknown) {
            clog.warn('读取翻译缓存失败:', error);
        }
        if (stored) {
            cached = stored;
            plugin.cache[carNum] = stored;
        }
    }
    if (cached) {
        // 每轮 filterMovieList 都会调用本函数：标题已是译文时跳过重写，
        // 避免 40 张卡每轮各产生一条 childList mutation 并扇出到 body 观察者。
        if (videoTitleEl.attr('title') !== cached) {
            replaceTitleTextNodes(videoTitleEl, cached, carNum);
            videoTitleEl.attr('title', cached);
        }
        return;
    }
    const itemEl: HTMLElement | undefined = $item.get(0);
    if (!immediate && itemEl) {
        plugin.observeTranslation(itemEl);
        return;
    }
    translateText(sourceText)
        .then((translation) => {
            if (isJavdbSite && videoTitleEl.attr('title') !== translation) {
                replaceTitleTextNodes(videoTitleEl, translation, carNum);
                videoTitleEl.attr('title', translation);
            }
            plugin.writeQueue = plugin.writeQueue.then(async () => {
                plugin.cache[carNum] = translation;
                await writePersistentEntry('translate', 'jhs_translate', carNum, translation);
            });
        })
        .catch((err: unknown) => {
            clog.error('翻译失败:', err);
        });
}

/** 还原翻译后的标题为原文。对应原 L8998-9023。 */
export async function revertTranslation(_plugin: ListPagePlugin): Promise<void> {
    $(siteSelector('displayItem'))
        .toArray()
        .forEach((itemEl: HTMLElement) => {
            const $item = $(itemEl);
            const originalTitle =
                $item.find('.box').attr('title') ||
                $item.find(siteSelector('listTitle')).attr('title') ||
                $item.find('img').attr('data-title');
            const carNum = $item.find(siteSelector('listTitleStrong')).text().trim();
            const videoTitleEl = $item.find(siteSelector('listTitle'));
            replaceTitleTextNodes(videoTitleEl, originalTitle, carNum);
            videoTitleEl.removeAttr('title');
        });
}
