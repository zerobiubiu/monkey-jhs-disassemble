/**
 * Fc2Plugin —— FC2 番号详情弹窗（提取自未删减版 jhs.user.js L4162-4439）。
 *
 * 项目的 archetype/jhs.user.js 为删减版，移除了 Fc2Plugin 及 MagnetHubPlugin /
 * TranslatePlugin / ScreenShotPlugin / Fc2By123AvPlugin 等
 * 插件，但 list-page-plugin / history-plugin / list-page-button-plugin 仍以
 * `getBean('Fc2Plugin')?.openFc2Dialog(...)` 调用之，导致 FC2 番号列表项点击后
 * preventDefault 阻止了 <a> 默认跳转、又无弹窗，表现为"点不开"。
 *
 * 本模块从未删减版迁移 Fc2Plugin 主体并注册到 PluginManager，恢复 FC2 详情弹窗
 * 功能。缺失的 4 个依赖插件以 `?.` 可选链静默失败（磁力搜索/翻译/截图/
 * 123av 弹窗暂不可用，其余功能正常）。
 *
 * 依赖映射（未删减版单字母 → 项目模块）：
 *   o→currentHref  V→fetchMovieDetail（移动端请求由 appGet 统一签名）
 *   d→FILTER_ACTION  h→FAVORITE_ACTION  g→HAS_DOWN_ACTION  p→HAS_WATCH_ACTION
 *   f→BLOCK_COLOR  m→BLOCK_TEXT  w→FAVORITE_COLOR  v→FAVORITE_TEXT
 *   x→HAS_DOWN_COLOR  y→HAS_DOWN_TEXT  k→WATCHED_TEXT  S→WATCHED_COLOR
 *   （颜色/文案 8 常量现由 Fc2DetailDialog 组件从 constants/status 导入消费）
 */
import { currentHref } from '@constants/site';
import {
    FILTER_ACTION,
    FAVORITE_ACTION,
    HAS_WATCH_ACTION,
    HAS_DOWN_ACTION
} from '@constants/status';
import {
    fetchMovieDetail,
    isAppAuthErrorMessage,
    clearAppAuthToken
} from '@constants/api';

import { openAppLoginDialog } from '@platform/net/app-auth';
import { appGet } from '@platform/net/javdb-app-api';
import { jsxToString } from '@platform/ui/jsx-to-string';

import { BasePlugin } from '@plugins/base-plugin';

import { Fc2AuthNotice } from '@components/fc2/fc2-auth-notice';
import { Fc2DetailDialog } from '@components/fc2/fc2-detail-dialog';
import { Fc2MagnetItem, type Fc2MagnetData } from '@components/fc2/fc2-magnet-item';
import { Fc2MovieDetail } from '@components/fc2/fc2-movie-detail';
import { MovieError } from '@components/movie/movie-error';
import { ScreenLoadingPlaceholder } from '@components/screen/screen-loading-placeholder';

import fc2PluginCssRaw from '@styles/fc2-plugin.css?raw';

/**
 * FC2 详情弹窗插件。
 *
 * 列表页/瀑布流卡片点击自 doc/83 起不再分流到本弹窗（站点已放开 FC2 详情页
 * 权限，FC2 与常规视频同走 iframe 详情弹窗）。现存调用入口：history-plugin
 * 访问记录跳转、collection_codes 页自动开弹窗（handle）。
 * 弹窗展示电影信息 / 磁力 / 评论 / 相关 / 第三方资源跳转，并支持收藏/屏蔽/已看/已下载。
 */
export class Fc2Plugin extends BasePlugin {
    getName(): string {
        return 'Fc2Plugin';
    }

    async initCss(): Promise<string> {
        return fc2PluginCssRaw;
    }

    /**
     * FC2 搜索页导航/标题修正 + collection_codes 页自动开弹窗。
     * 对应未删减版 L4169-4187。
     */
    async handle(): Promise<void> {
        // 站点现行路由是 /search_advanced（/advanced_search 已 404，doc/69）
        const fc2SearchHref = '/search_advanced?type=3&score_min=0&d=1';
        $('.navbar-item:contains("FC2")').attr('href', fc2SearchHref);
        $('.tabs a:contains("FC2")').attr('href', fc2SearchHref);
        // 参数值精确判定（`type=30` 等不应误命中，复检 r2 P3）
        if (
            window.location.pathname === '/search_advanced' &&
            new URLSearchParams(window.location.search).get('type') === '3'
        ) {
            $('h2.section-title').contents().first().replaceWith('Fc2PPV');
            $('.section .container > .box').remove();
        }
        if (currentHref.includes('collection_codes?movieId')) {
            $('section').html('');
            const params = new URLSearchParams(window.location.search);
            const movieId = params.get('movieId');
            const carNum = params.get('carNum');
            const url = params.get('url');
            if (movieId && carNum && url) {
                this.openFc2Dialog(movieId, carNum, url);
            }
        }
    }

    /**
     * 打开 FC2 详情弹窗。对应未删减版 L4188-4300。
     *
     * @param movieId 影片 ID（URL 末段）
     * @param carNum  番号（如 FC2-4802496）
     * @param url     详情页 URL
     */
    openFc2Dialog(movieId: string | number, carNum: string, url: string): void {
        const carNumWithoutPrefix = carNum.replace('FC2-', '');
        // 123av 来源委托给 Fc2By123AvPlugin（项目删减版未迁移，缺失时回退普通弹窗）
        if (url.includes('123av')) {
            const fc2By123Av = this.getBean('Fc2By123AvPlugin');
            if (fc2By123Av) {
                fc2By123Av.open123AvFc2Dialog(carNum, url);
                return;
            }
        }
        const dialogHtml = jsxToString(<Fc2DetailDialog />);
        layer.open({
            type: 1,
            title: carNum,
            content: dialogHtml,
            area: utils.getResponsiveArea(['70%', '90%']),
            skin: 'movie-detail-layer',
            scrollbar: false,
            success: (_layerEl: unknown, layerIndex: number) => {
                this.loadData(movieId, carNum);
                $('#favoriteBtn').on('click', async () => {
                    const names = $('#data-actress').text();
                    const publishTime = $('#data-releaseDate').text();
                    await storageManager.saveCar({
                        carNum,
                        url,
                        names,
                        actionType: FAVORITE_ACTION,
                        publishTime
                    });
                    window.refresh();
                    layer.closeAll();
                });
                $('#filterBtn').on('click', (event: Event) => {
                    utils.q(event as MouseEvent, `是否屏蔽${carNum}?`, async () => {
                        const names = $('#data-actress').text();
                        const publishTime = $('#data-releaseDate').text();
                        await storageManager.saveCar({
                            carNum,
                            url,
                            names,
                            actionType: FILTER_ACTION,
                            publishTime
                        });
                        window.refresh();
                        layer.closeAll();
                        if (window.location.href.includes('collection_codes?movieId')) {
                            utils.closePage();
                        }
                    });
                });
                $('#hasDownBtn').on('click', async () => {
                    const names = $('#data-actress').text();
                    const publishTime = $('#data-releaseDate').text();
                    await storageManager.saveCar({
                        carNum,
                        url,
                        names,
                        actionType: HAS_DOWN_ACTION,
                        publishTime
                    });
                    window.refresh();
                    layer.closeAll();
                });
                $('#hasWatchBtn').on('click', async () => {
                    const names = $('#data-actress').text();
                    const publishTime = $('#data-releaseDate').text();
                    await storageManager.saveCar({
                        carNum,
                        url,
                        names,
                        actionType: HAS_WATCH_ACTION,
                        publishTime
                    });
                    window.refresh();
                    layer.closeAll();
                });
                $('#search-subtitle-btn').on('click', (event: Event) =>
                    utils.openPage(
                        `https://subtitlecat.com/index.php?search=${carNum}`,
                        carNum,
                        false,
                        event as MouseEvent
                    )
                );
                $('#xunLeiSubtitleBtn').on('click', () =>
                    this.getBean('DetailPageButtonPlugin')?.searchXunLeiSubtitle(carNum)
                );
                $('#magnetSearchBtn').on('click', () => {
                    // MagnetHubPlugin 项目未迁移，缺失时静默失败
                    const magnetHub = this.getBean('MagnetHubPlugin');
                    if (!magnetHub) return;
                    const magnetHubHtml = magnetHub.createMagnetHub(carNum);
                    layer.open({
                        type: 1,
                        title: '磁力搜索',
                        content: jsxToString(<div id="magnetHubBox" />),
                        area: utils.getResponsiveArea(['60%', '80%']),
                        scrollbar: false,
                        success: () => {
                            $('#magnetHubBox').append(magnetHubHtml);
                        }
                    });
                });
                this.getBean('OtherSitePlugin')?.loadOtherSite(carNumWithoutPrefix, carNum).then();
                utils.setupEscClose(layerIndex);
            },
            end() {
                if (window.location.href.includes('collection_codes?movieId')) {
                    utils.closePage();
                }
            }
        });
    }

    /**
     * 加载电影详情/长图/磁力/评论/相关。对应未删减版 L4301-4312。
     */
    loadData(movieId: string | number, carNum: string): void {
        const carNumWithoutPrefix = carNum.replace('FC2-', '');
        this.handleMovieDetail(movieId, carNum);
        this.handleLongImg(carNumWithoutPrefix);
        this.handleMagnets(movieId);
        this.getBean('ReviewPlugin')?.showReview(String(movieId), $('#reviews-content')).then();
        this.getBean('RelatedPlugin')?.showRelated($('#related-content'), String(movieId)).then();
    }

    /**
     * 拉取并渲染电影详情。对应未删减版 L4313-4355。
     *
     * 数据来自移动端 API（与网页登录两套体系）。登录态失效时不再弹红色 toast，
     * 改为在信息区渲染可操作的登录提示（doc/80），登录成功后原地重试。
     *
     * @param movieId 影片 ID
     * @param carNum 番号（登录成功后重试加载用）
     */
    handleMovieDetail(movieId: string | number, carNum: string): void {
        fetchMovieDetail(movieId)
            .then((detail) => {
                const actors = detail.actors || [];
                const imgList = detail.imgList || [];
                let actressNames = '';
                for (let i = 0; i < actors.length; i++) {
                    const actor = actors[i];
                    if (actor.gender === 0) {
                        actressNames += actor.name + ' ';
                    }
                }
                if (actressNames) {
                    $('#data-actress').text(actressNames);
                }
                $('.movie-info-container').html(
                    jsxToString(
                        <Fc2MovieDetail detail={detail} actors={actors} imgList={imgList} />
                    )
                );
                // TranslatePlugin 项目未迁移，缺失时静默失败
                this.getBean('TranslatePlugin')?.translate(detail.carNum, false)?.then();
            })
            .catch((err: unknown) => {
                clog.error(err);
                const message = err instanceof Error ? err.message : String(err);
                if (isAppAuthErrorMessage(message)) {
                    // 两套账号体系：网页已登录不代表移动端接口已登录。
                    // 清掉可能已过期的令牌，弹窗内给出可操作登录入口，登录成功后原地重试。
                    clearAppAuthToken();
                    $('.movie-info-container').html(
                        jsxToString(<Fc2AuthNotice message={message} />)
                    );
                    // 命名空间解绑：多个 FC2 弹窗共存时同名按钮不得叠加登录绑定（复检 r3 P3）
                    $('#fc2-auth-login-btn').off('click.jhsFc2Auth').on('click.jhsFc2Auth', () => {
                        openAppLoginDialog({ onSuccess: () => this.loadData(movieId, carNum) });
                    });
                    return;
                }
                $('.movie-info-container').html(
                    jsxToString(<MovieError message={message} />)
                );
            });
    }

    /**
     * 加载长图缩略图。对应未删减版 L4356-4370。
     * ScreenShotPlugin 项目未迁移，缺失时静默失败。
     */
    handleLongImg(carNumWithoutPrefix: string): void {
        utils.loopDetector(
            () => $('.movie-gallery .image-list').length > 0,
            async () => {
                const $placeholder = $(
                    jsxToString(<ScreenLoadingPlaceholder maxHeight="150px" />)
                );
                $('.movie-gallery .image-list').prepend($placeholder);
                const screenShot = this.getBean('ScreenShotPlugin');
                if (!screenShot) {
                    // 截图插件缺失时必须撤掉占位，否则「正在加载缩略图」永久残留（doc/81 G11 P2）
                    $placeholder.remove();
                    return;
                }
                try {
                    const screenshotUrl = await screenShot.getScreenshot(carNumWithoutPrefix);
                    if (screenshotUrl) {
                        // addImg 的写入目标就是该占位容器（.screen-container）：
                        // 成功后绝不能移除，否则缩略图被一并删除（复检 r3 P1）
                        await screenShot.addImg('缩略图', screenshotUrl);
                    }
                    // 返回 null 时 getScreenshot 已把失败回退卡写入同一容器，保留
                } catch (error: unknown) {
                    // 抛错路径没有回退卡：移除占位，避免永久「正在加载」
                    clog.warn('[JHS] 长图截图失败，已移除加载占位', error);
                    $placeholder.remove();
                }
            }
        );
    }

    /**
     * 拉取并渲染磁力列表。对应未删减版 L4371-4431。
     */
    handleMagnets(movieId: string | number): void {
        (async () => {
            // 磁力接口同属移动端 API：与详情/评论共用 X-JD v2 签名与 app 令牌
            const response = await appGet<{ magnets: Fc2MagnetData[] }>(
                `/api/v1/movies/${movieId}/magnets`
            );
            if (!response.data) {
                throw new Error(response.message || '获取磁力信息失败');
            }
            return response.data.magnets;
        })()
            .then((magnets: Fc2MagnetData[]) => {
                let magnetsHtml = '';
                if (magnets.length > 0) {
                    for (let i = 0; i < magnets.length; i++) {
                        const magnet = magnets[i];
                        let rowClass = '';
                        if (i % 2 === 0) {
                            rowClass = 'odd';
                        }
                        magnetsHtml += jsxToString(
                            <Fc2MagnetItem magnet={magnet} rowClass={rowClass} />
                        );
                    }
                } else {
                    magnetsHtml = jsxToString(<span className="no-data">暂无磁力信息</span>);
                }
                $('#magnets-content').html(magnetsHtml);
            })
            .catch((err: unknown) => {
                clog.error(err);
                $('#magnets-content').html(
                    jsxToString(<MovieError message={err instanceof Error ? err.message : String(err)} />)
                );
            });
    }

    /**
     * 在新标签打开 collection_codes 页面（供跨标签触发 openFc2Dialog）。
     * 对应未删减版 L4432-4438。
     */
    async openFc2Page(movieId: string | number, carNum: string, url: string): Promise<void> {
        const otherSite = this.getBean('OtherSitePlugin');
        const javdbUrl = await otherSite?.getJavDbUrl();
        window.open(
            `${javdbUrl}/users/collection_codes?movieId=${encodeURIComponent(movieId)}&carNum=${encodeURIComponent(carNum)}&url=${encodeURIComponent(url)}`,
            '_blank',
            'noopener,noreferrer'
        );
    }
}
