/**
 * 磁链高亮过滤插件 HighlightMagnetPlugin —— 对应原脚本 archetype/jhs.user.js L3927-4015。
 *
 * 在影片详情页对磁链列表做“高画质优先”过滤：识别名称中含 4k/-c/-u/-uc 的条目，
 * 标红 4k 行、为高画质行加 high-quality 类，并在存在高画质行时隐藏其余行；
 * 无高画质行时给过滤开关加 do-hide 类。
 *
 * 单字母局部变量（原 e/t/n/i/s/o/r/l/a）已语义化：
 *   nameEls / highQualityMarkers / hasHighQuality / nameEl / nameText / isHighQuality。
 * 站点标志 r 改由 ../constants/site 引入（isJavdbSite）。
 * 运行时挂载到 window 的 isDetailPage，以此处 window.isDetailPage 访问，
 * 保持原逻辑并满足 strict 类型检查。
 * $ / utils 已由 ../types/globals.d.ts 声明为 any；jQuery .each 回调按本仓库既有
 * 约定改写为 (_index, element) 箭头形式，规避 noImplicitThis。
 */
import { isJavdbSite } from '@constants/site';

import type { PageType } from '@platform/runtime/page-context';
import { siteSelector } from '@platform/site/selectors';

import { BasePlugin } from '@plugins/base-plugin';

export class HighlightMagnetPlugin extends BasePlugin {
    /** 返回插件名，供 PluginManager 注册去重。对应原 L3928-3930。 */
    getName(): string {
        return 'HighlightMagnetPlugin';
    }

    /** 仅在详情页激活（doc/140）。 */
    get pageTypes(): PageType[] {
        return ['detail'];
    }

    /**
     * 磁链过滤入口：执行 JavDb 磁链高亮过滤分支。
     * 对应原 L3931-3934。无参数，无返回值，不会抛出异常（内部分支自行短路）。
     */
    doFilterMagnet(): void {
        this.handleDb();
    }

    /**
     * JavDb 磁链高亮过滤：扫描 #magnets-content .name，标红 4k、标记高画质行，
     * 存在高画质行时隐藏其余，否则给过滤开关加 do-hide。
     * 对应原 L3935-3963。
     * 仅当 isJavdbSite 为真且存在 .name 元素时执行；无参数，无返回值。
     */
    handleDb(): void {
        if (!isJavdbSite) {
            return;
        }
        const nameEls = $(siteSelector('magnetsName'));
        if (nameEls.length === 0) {
            return;
        }
        const highQualityMarkers: string[] = ['4k', '-c', '-u', '-uc'];
        let hasHighQuality = false;
        nameEls.each((_index: number, element: HTMLElement) => {
            const nameEl = $(element);
            const nameText: string = nameEl.text().toLowerCase();
            const isHighQuality: boolean = highQualityMarkers.some((marker) =>
                nameText.includes(marker)
            );
            nameEl.parent().parent().parent().addClass('magnet-row');
            if (nameText.includes('4k')) {
                // 4K 行标红：用 DESIGN.md 的 Danger-On-Light 色阶（白底 4.83:1），
                // 原脚本的 #f40 在白底仅 3.45:1（doc/54 P2 / doc/55）
                nameEl.css('color', '#dc2626');
            }
            if (isHighQuality) {
                hasHighQuality = true;
                nameEl.parent().parent().parent().addClass('high-quality');
            }
        });
        if (hasHighQuality) {
            $(siteSelector('magnetsRow')).not('.high-quality').hide();
        } else {
            $('#enable-magnets-filter').addClass('do-hide');
        }
    }

    /**
     * 显示全部磁链行：撤销 handleDb 的隐藏，恢复 JavDb .item 的显示。
     * 对应原 L4003-4014。无参数，无返回值，不会抛出异常。
     */
    showAll(): void {
        if (isJavdbSite) {
            $(siteSelector('magnetsItem'))
                .toArray()
                .forEach((element: HTMLElement) => $(element).show());
        }
    }
}
