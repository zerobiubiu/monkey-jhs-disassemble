/**
 * 列表页 DOM 解析与事件绑定功能模块。
 * 从 list-page-plugin.tsx 提取，逻辑与原实现一致。
 *
 * 含 findCarNumAndHref（番号/链接/标题提取）、replaceHdImg（高清封面替换）、
 * showCarNumBox（取消单卡片隐藏）、bindClick（卡片封面点击/视频播放委托），
 * 以及共享辅助 replaceTitleTextNodes（D1：合并三处重复的标题文本节点替换逻辑）。
 */
import { isJavdbSite } from '@constants/site';
import { YES } from '@constants/status';

import { failWithToast } from '@platform/ui/toast';
import { siteSelector } from '@platform/site/selectors';

import type { ListPagePlugin } from '@plugins/list-page-plugin';

/** 将 displayItem 组合选择器的每个分支都收窄到指定子元素（保留首页推荐区）。 */
function displayItemScoped(child: string): string {
    return siteSelector('displayItem')
        .split(',')
        .map((selector) => `${selector.trim()} ${child}`)
        .join(', ');
}

/**
 * 替换 .video-title 下的文本节点内容（D1：合并三处重复逻辑）。
 * 仅处理 nodeType===3 且 trim 后非空的文本节点；excludeCarNum 非空时
 * 跳过 textContent 含该番号的节点（避免覆盖 <strong> 内的番号文本）。
 * @param $videoTitle jQuery 化的 .video-title 元素
 * @param newText 替换后的文本（两侧补空格，与原实现一致）
 * @param excludeCarNum 需排除的番号（节点文本含此番号时不替换）
 */
export function replaceTitleTextNodes(
    $videoTitle: JQuery,
    newText: string,
    excludeCarNum?: string
): void {
    $videoTitle.contents().each((_index: number, node: Node & { textContent: string }) => {
        if (
            node.nodeType === 3 &&
            node.textContent.trim() !== '' &&
            (excludeCarNum === undefined || !node.textContent.includes(excludeCarNum))
        ) {
            node.textContent = ' ' + newText + ' ';
        }
    });
}

/**
 * 从 .item 卡片提取番号、链接、标题、发行时间。carNum 为空时抛错。
 * 对应原 L8821-8873。
 * @param $item jQuery 化的 .item 元素
 * @returns 番号信息（carNum/aHref/url/title/publishTime）
 */
export function findCarNumAndHref($item: JQuery): {
    carNum: string;
    aHref: string;
    url: string;
    title: string;
    publishTime: string;
} {
    let carNum: string | undefined;
    let title: string | undefined;
    let publishTime: string | undefined;
    const linkEl = $item.find('a');
    const aHref = linkEl.attr('href');
    const videoTitleEl = $item.find(siteSelector('listTitle'));
    if (videoTitleEl.length > 0) {
        const strongEl = videoTitleEl.find('strong');
        if (strongEl.length > 0) {
            carNum = strongEl.text().trim();
        }
        title = linkEl.attr('title')
            ? linkEl.attr('title').trim()
            : carNum
              ? videoTitleEl.text().replace(carNum, '').trim()
              : videoTitleEl.text().trim();
        publishTime = $item.find('.meta').text().trim();
    }
    if (!carNum) {
        const imgEl = $item.find('img');
        if (aHref && imgEl.length > 0) {
            title = imgEl.attr('title')?.trim() || imgEl.attr('data-title')?.trim();
        }
        const isDate = (val: string) => /^\d{4}-\d{1,2}-\d{1,2}$/.test(val);
        publishTime = $item
            .find('date')
            .map((_index: number, el: HTMLElement) => $(el).text().trim())
            .get()
            .find(isDate);
        carNum = $item
            .find('date')
            .map((_index: number, el: HTMLElement) => $(el).text().trim())
            .get()
            .find((val: string) => !isDate(val));
    }
    if (!carNum) {
        failWithToast('提取番号信息失败');
    }
    return {
        carNum,
        aHref: aHref || '',
        url: aHref || '',
        title: title || '',
        publishTime: publishTime || ''
    };
}

/**
 * 替换列表封面缩略图为高清图。对应原 L8886-8933。
 * @param plugin ListPagePlugin 实例（取封面选择器）
 * @param imgEls 可选的图片元素集合（jQuery 或 NodeList），缺省取封面选择器
 */
export function replaceHdImg(plugin: ListPagePlugin, imgEls?: JQuery): void {
    if (imgEls && typeof imgEls.jquery == 'string') {
        imgEls = imgEls.toArray();
    }
    imgEls ||= document.querySelectorAll(plugin.getSelector().coverImgSelector);
    if (isJavdbSite) {
        imgEls.forEach((img: HTMLImageElement) => {
            img.src = img.src.replace('thumbs', 'covers');
            img.title = '';
        });
    }

}

/** 显示被隐藏的指定番号卡片（取消 data-hide）。对应原 L8874-8885。 */
export function showCarNumBox(carNum: string): void {
    const matchedEls = $(siteSelector('displayItem'))
        .toArray()
        .filter((itemEl: HTMLElement) => $(itemEl).find(siteSelector('listCardTitle')).text() === carNum);
    for (const matchedEl of matchedEls) {
        const $matched = $(matchedEl);
        if ($matched.attr('data-hide') === `${carNum}-hide`) {
            $matched.show();
            $matched.removeAttr('data-hide');
        }
    }
}

/** 卡片内部交互控件：点击这些元素时不触发卡片打开详情页。 */
const CARD_INNER_INTERACTIVE_SELECTOR =
    'div.meta-buttons, .jhs-lp-batch-item, .jhs-vlt-tag-link, .jhs-javdb-missav-cover-badge, .jhs-javdb-missav-inline-tag, .jhs-copy-carnum-btn, video, button, input';

/** 复制图标与已复制对勾 SVG（纯图标，按钮内零文字，不污染 .video-title 文本提取）。 */
const COPY_ICON_SVG =
    '<svg class="jhs-copy-icon" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"></rect>' +
    '<path d="M3.5 10.5H3a1.5 1.5 0 0 1-1.5-1.5V3A1.5 1.5 0 0 1 3 1.5h6A1.5 1.5 0 0 1 10.5 3v.5"></path>' +
    '</svg>' +
    '<svg class="jhs-copied-icon" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<polyline points="3.5 8.5 6.5 11.5 12.5 4.5"></polyline>' +
    '</svg>';

/**
 * 为列表卡片番号旁注入纯图标「复制番号」按钮（幂等；不改动 strong 内文本）。
 */
export function injectCopyCarNumButtons(rootOrItems: ParentNode | Iterable<Element> = document): void {
    const strongs: Element[] = [];
    if ('querySelectorAll' in rootOrItems && typeof rootOrItems.querySelectorAll === 'function') {
        rootOrItems
            .querySelectorAll(`${displayItemScoped(siteSelector('listTitle'))} > strong`)
            .forEach((el) => {
                strongs.push(el);
            });
    } else {
        for (const item of rootOrItems as Iterable<Element>) {
            const strong = item.querySelector(`${siteSelector('listTitle')} > strong`);
            if (strong) strongs.push(strong);
        }
    }
    for (const strong of strongs) {
        const titleEl = strong.parentElement;
        if (!titleEl || titleEl.querySelector('.jhs-copy-carnum-btn')) continue;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'jhs-copy-carnum-btn';
        btn.setAttribute('aria-label', '复制番号');
        btn.setAttribute('title', '复制番号');
        btn.innerHTML = COPY_ICON_SVG;
        const br = document.createElement('br');
        br.className = 'jhs-id-break';
        strong.after(btn, br);
    }
}

/** 根据封面图片自然比例计算小于图片本体的居中内缩热区（避免放大撑大热区与边角误触）。 */
function syncCoverHoverZoneBounds(cover: HTMLElement, img: HTMLImageElement, zone: HTMLElement): void {
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    if (!nw || !nh) return;
    const coverRect = cover.getBoundingClientRect();
    const coverRatio = coverRect.width > 0 && coverRect.height > 0 ? coverRect.width / coverRect.height : 1.48;
    const imgRatio = nw / nh;
    // 图片在 cover 框内实际占用的宽高百分比（等比 contain）
    const occupiedW = imgRatio < coverRatio ? (imgRatio / coverRatio) * 100 : 100;
    const occupiedH = imgRatio > coverRatio ? (coverRatio / imgRatio) * 100 : 100;
    // 相对图片本体再向内缩进（宽缩至 74%、高缩至 74%），降低敏感度并彻底避开四边与勾选框
    const zoneW = Math.max(28, occupiedW * 0.74);
    const zoneH = Math.max(28, occupiedH * 0.74);
    zone.style.width = `${zoneW.toFixed(2)}%`;
    zone.style.height = `${zoneH.toFixed(2)}%`;
}

/**
 * 为列表卡片封面注入独立于图片缩放的内缩悬停热区（幂等）。
 * 热区本身不随图片放大，鼠标离开内缩区即立刻触发快速缩回。
 */
export function injectCoverHoverZones(rootOrItems: ParentNode | Iterable<Element> = document): void {
    const covers: HTMLElement[] = [];
    if ('querySelectorAll' in rootOrItems && typeof rootOrItems.querySelectorAll === 'function') {
        rootOrItems
            .querySelectorAll<HTMLElement>(displayItemScoped(siteSelector('listCover')))
            .forEach((el) => covers.push(el));
    } else {
        for (const item of rootOrItems as Iterable<Element>) {
            const cover = item.querySelector<HTMLElement>('.cover');
            if (cover) covers.push(cover);
        }
    }
    for (const cover of covers) {
        if (cover.querySelector('.jhs-cover-hover-zone')) continue;
        const zone = document.createElement('span');
        zone.className = 'jhs-cover-hover-zone';
        zone.setAttribute('aria-hidden', 'true');
        cover.appendChild(zone);
        const img = cover.querySelector<HTMLImageElement>(':scope > img');
        if (!img) continue;
        const update = () => syncCoverHoverZoneBounds(cover, img, zone);
        if (img.complete && img.naturalWidth > 0) {
            update();
        } else {
            img.addEventListener('load', update, { once: true });
        }
    }
}

/** 写入文本到剪贴板（优先 Clipboard API，降级 execCommand）。 */
async function copyTextToClipboard(text: string): Promise<boolean> {
    if (!text) return false;
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {
        /* 降级执行 execCommand */
    }
    try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
    } catch {
        return false;
    }
}

/** 在后台新标签页打开链接（不切换到新标签）；GM_openInTab 不可用时回退 window.open。 */
function openInBackgroundTab(href: string): void {
    if (!href) return;
    let absUrl = href;
    try {
        absUrl = new URL(href, window.location.origin).href;
    } catch {
        /* 保持原始 href */
    }
    if (typeof GM_openInTab === 'function') {
        GM_openInTab(absUrl, { active: false, insert: true });
    } else {
        window.open(href, '_blank', 'noopener,noreferrer');
    }
}

/**
 * 修复 JavDB 网站原生缺失的 `[missing "en.more" translation]` 展开按钮文案（替换为「更多」）。
 */
export function fixMissingMoreTranslation(root: ParentNode = document): void {
    const pattern = /\[missing\s+["']en\.more["']\s+translation\]/i;
    root.querySelectorAll('a, button, span').forEach((el) => {
        if (!pattern.test(el.textContent ?? '')) return;
        for (const node of Array.from(el.childNodes)) {
            if (node.nodeType === Node.TEXT_NODE && node.textContent && pattern.test(node.textContent)) {
                node.textContent = node.textContent.replace(pattern, '更多');
            }
        }
    });
}

/**
 * 绑定列表卡片打开详情页与视频播放委托：
 * - 鼠标左键单击卡片任意非控件区域（封面、标题、评分等）：弹出 iframe 详情弹窗（按 dialogOpenDetail 设置，默认开启）；
 * - Ctrl/Meta + 左键单击 或 鼠标中键单击：在后台新标签页打开详情页但不切过去。
 */
export async function bindClick(plugin: ListPagePlugin): Promise<void> {
    // 稳定 document 委托兼容推荐骨架与卡片晚到；命名空间保证重复绑定幂等。
    $(document).off('.jhsListCard');
    const controlSelector = displayItemScoped;
    const cardLinkSelector = controlSelector('a.box');

    $(document).on('click.jhsListCard', cardLinkSelector, async (event: MouseEvent) => {
        if ($(event.target).closest(CARD_INNER_INTERACTIVE_SELECTOR).length) {
            return;
        }
        const $item = $(event.target).closest('.item');
        const { carNum, aHref } = plugin.findCarNumAndHref($item);
        if (!aHref) return;

        // Ctrl+左键 / Meta+左键：后台新标签页打开且不切过去
        if (event.ctrlKey || event.metaKey) {
            event.preventDefault();
            event.stopPropagation();
            openInBackgroundTab(aHref);
            return;
        }
        if (event.shiftKey || event.altKey) return;

        event.preventDefault();
        event.stopPropagation();
        const dialogOpenDetail = await storageManager.getSetting('dialogOpenDetail', YES);
        if (dialogOpenDetail === YES) {
            utils.openPage(aHref, carNum, true, event);
        } else {
            openInBackgroundTab(aHref);
        }
    });

    // 鼠标中键单击：后台新标签页打开且不切过去
    $(document).on('auxclick.jhsListCard', cardLinkSelector, (event: MouseEvent) => {
        if (event.button !== 1) return;
        if ($(event.target).closest(CARD_INNER_INTERACTIVE_SELECTOR).length) {
            return;
        }
        const $item = $(event.target).closest('.item');
        const { aHref } = plugin.findCarNumAndHref($item);
        if (!aHref) return;
        event.preventDefault();
        event.stopPropagation();
        openInBackgroundTab(aHref);
    });

    $(document).on('click.jhsListCard', controlSelector('.jhs-copy-carnum-btn'), async (event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        const btn = event.currentTarget as HTMLElement | null;
        const carNum = btn?.closest(siteSelector('listTitle'))?.querySelector('strong')?.textContent?.trim() ?? '';
        if (!carNum || !btn) return;
        const copied = await copyTextToClipboard(carNum);
        if (!copied) return;
        btn.classList.add('is-copied');
        const prevTimer = Number(btn.dataset.copyTimer || '0');
        if (prevTimer) window.clearTimeout(prevTimer);
        btn.dataset.copyTimer = String(
            window.setTimeout(() => {
                btn.classList.remove('is-copied');
                delete btn.dataset.copyTimer;
            }, 1200)
        );
        if (typeof show !== 'undefined' && typeof show.info === 'function') {
            show.info(`已复制番号: ${carNum}`);
        }
    });

    $(document).on('click.jhsListCard', controlSelector('video'), async (event: Event) => {
        const videoEl = event.currentTarget as HTMLVideoElement;
        if (videoEl.paused) {
            videoEl.play().catch((err: unknown) => clog.error('播放失败:', err));
        } else {
            videoEl.pause();
        }
        event.preventDefault();
        event.stopPropagation();
    });
}
