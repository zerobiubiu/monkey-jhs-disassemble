/**
 * 详情页菜单按钮 —— 构建与状态刷新（从 detail-page-button-plugin.tsx 拆分，P1-5）。
 *
 * 职责：
 *   - 渲染并插入详情页顶部菜单按钮组（屏蔽 / 收藏 / 已观看 / 字幕 / 磁力过滤 / 磁力搜索）；
 *   - 绑定各按钮的点击处理（委托给插件用例方法）；
 *   - 按当前 JHS 记录状态刷新按钮文案。
 *
 * 依赖方向：本模块 → DetailPageButtonPlugin（运行时调用其用例方法）；
 * 插件仅在自己的 createMenuBtn/showStatus 里转发，不反向依赖本模块内部实现。
 */
import { featureFlags } from '@platform/runtime/feature-flags';
import { jsxToString } from '@platform/ui/jsx-to-string';
import {
    YES,
    NO,
    FILTER_ACTION,
    FAVORITE_ACTION,
    HAS_WATCH_ACTION,
    BLOCKED_TEXT,
    FAVORITED_TEXT,
    WATCHED_TEXT,
    BLOCK_TEXT,
    BLOCK_COLOR,
    FAVORITE_TEXT,
    FAVORITE_COLOR,
    WATCHED_COLOR
} from '@constants/status';
import { isJavdbSite } from '@constants/site';

import type { DetailPageButtonPlugin } from '@plugins/detail-page-button-plugin';
import { DetailMenuButtons } from '@components/dpb/detail-menu-buttons';
import { MagnetHubMountBox } from '@components/magnet-hub/magnet-hub-mount-box';


    export async function createDetailMenuButton(plugin: DetailPageButtonPlugin): Promise<void> {
        const pageInfo = plugin.getPageInfo();
        const carNum = pageInfo.carNum!;
        const menuHtml = jsxToString(
            <DetailMenuButtons
                filterText={BLOCK_TEXT}
                filterColor={BLOCK_COLOR}
                favoriteText={FAVORITE_TEXT}
                favoriteColor={FAVORITE_COLOR}
                watchedText={WATCHED_TEXT}
                watchedColor={WATCHED_COLOR}
                showMagnetSearch={featureFlags.magnetHubPlugin}
            />
        );
        if (isJavdbSite) {
            $('.tabs').after(menuHtml);
        }
        $('#favoriteBtn').on('click', () => plugin.favoriteOne());
        $('#filterBtn').on('click', (event: MouseEvent) => plugin.filterOne(event));
        $('#hasWatchBtn').on('click', async () => plugin.hasWatchOne());
        const highlightPlugin = plugin.getBean('HighlightMagnetPlugin');
        let isFilterEnabled = (await storageManager.getSetting('enableMagnetsFilter', YES)) === YES;
        const $span = $('#magnets-span');
        $span.text(isFilterEnabled ? '关闭磁力过滤' : '开启磁力过滤');
        if (isFilterEnabled && highlightPlugin) {
            highlightPlugin.doFilterMagnet();
        }
        $('#enable-magnets-filter').on('click', (_event: unknown) => {
            if (!highlightPlugin) return;
            isFilterEnabled = !isFilterEnabled;
            if (isFilterEnabled) {
                highlightPlugin.doFilterMagnet();
                $span.text('关闭磁力过滤');
                storageManager.saveSettingItem('enableMagnetsFilter', YES);
            } else {
                highlightPlugin.showAll();
                $span.text('开启磁力过滤');
                storageManager.saveSettingItem('enableMagnetsFilter', NO);
            }
        });
        $('#search-subtitle-btn').on('click', (event: MouseEvent) =>
            utils.openPage(
                `https://subtitlecat.com/index.php?search=${carNum}`,
                carNum,
                false,
                event
            )
        );
        $('#xunLeiSubtitleBtn').on('click', () => plugin.searchXunLeiSubtitle(carNum));
        // 磁力搜索按钮（#magnetSearchBtn）由 DetailMenuButtons 组件右行渲染，
        // 此处仅绑定 click 事件（MagnetHubPlugin，feature flag 控制）。
        if (featureFlags.magnetHubPlugin) {
            $('#magnetSearchBtn').on('click', () => {
                const hub = plugin.getBean('MagnetHubPlugin');
                if (!hub) return;
                layer.open({
                    type: 1,
                    title: `磁力搜索 - ${carNum}`,
                    content: jsxToString(<MagnetHubMountBox />),
                    area: utils.getResponsiveArea(['80%', '80%']),
                    success: () => {
                        $('#magnet-hub-mount').append(hub.createMagnetHub(carNum ?? ''));
                    }
                });
            });
        }
        showDetailMenuStatus(carNum).then();
    }


    export async function showDetailMenuStatus(carNum: string): Promise<void> {
        const $filterSpan = $('#filterBtn span');
        const $favoriteSpan = $('#favoriteBtn span');
        const $hasWatchSpan = $('#hasWatchBtn span');
        $filterSpan.text(BLOCK_TEXT);
        $favoriteSpan.text(FAVORITE_TEXT);
        $hasWatchSpan.text(WATCHED_TEXT);
        const carRecord = await storageManager.getCar(carNum);
        if (carRecord) {
            switch (carRecord.status) {
                case FILTER_ACTION:
                    $filterSpan.text(BLOCKED_TEXT);
                    break;
                case FAVORITE_ACTION:
                    $favoriteSpan.text(FAVORITED_TEXT);
                    break;
                case HAS_WATCH_ACTION:
                    $hasWatchSpan.text('🔍 已标记观看');
            }
        }
    }

    // ── 想看/已观看同步（dpb-want-watched.ts）──────────────────────────────

