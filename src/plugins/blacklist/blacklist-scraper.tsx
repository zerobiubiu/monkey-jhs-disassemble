/**
 * 演员黑名单递归抓取（提取自 blacklist-plugin.tsx）。
 *
 * filterActorVideo + parseAndSaveFilterInfo：递归遍历演员/分类
 * 作品列表页，将番号写入黑名单番号列表。
 *
 * 无循环值导入：本模块仅以 `import type` 依赖 BlacklistPlugin（运行期擦除）。
 */
import { JAVDB } from '@constants/site';
import { FILTER_ACTION } from '@constants/status';

import type { CarSaveInput } from '@platform/storage/storage-manager';

import type { BlacklistPlugin } from '@plugins/blacklist-plugin';

/**
 * 递归抓取演员番号并批量写入黑名单番号列表（用于 addBlacklist 后的屏蔽）。
 * 对应原 L7866-7893。
 *
 * @param plugin BlacklistPlugin 实例（读写 nextPageLink/lastPageLink、getBean）
 * @param name 演员名
 * @param starId 演员 starId
 * @param $dom 可选的已解析页 DOM；缺省时从当前页选择器取
 */
export async function filterActorVideo(
    plugin: BlacklistPlugin,
    name: string,
    starId: string | null,
    $dom?: JQuery
): Promise<void> {
    // 仅在顶层入口重置分页链接：本函数会递归处理下一页，若每层都重置，
    // 多页抓取完成后 lastPageLink 会被清空（复检 r2 回归）。
    if (!$dom) {
        plugin.lastPageLink = undefined;
        plugin.nextPageLink = undefined;
    }
    const { nextPageLink } = await parseAndSaveFilterInfo(plugin, $dom, name, starId);
    plugin.nextPageLink = nextPageLink;
    if (nextPageLink) {
        plugin.lastPageLink = nextPageLink;
        show.info('请不要关闭窗口, 正在解析下一页:' + nextPageLink);
        clog.log('正在请求下一页内容:', nextPageLink);
        const pageHtml = await gmHttp.get(nextPageLink);
        const nextDom = utils.htmlTo$dom(String(pageHtml));
        await filterActorVideo(plugin, name, starId, nextDom);
    } else {
        show.ok('执行结束!');
        refresh();
    }
}

/**
 * 解析一页 DOM 中的番号列表并批量保存到黑名单番号列表，返回下一页链接与
 * 首条发行时间。对应原 L7894-7950。
 *
 * @param plugin BlacklistPlugin 实例（取选择器、getBean ListPagePlugin）
 * @param $dom 已解析页 DOM；缺省时从当前页选择器取
 * @param names 演员名（写入 carList.names）
 * @param starId 演员 starId（写入 carList.starId）
 * @returns nextPageLink 下一页 href（无则为 undefined）；lastPublishTime 首条发行时间
 */
export async function parseAndSaveFilterInfo(
    plugin: BlacklistPlugin,
    $dom: JQuery | undefined,
    names: string,
    starId: string | null
): Promise<{ nextPageLink: string | undefined; lastPublishTime: string | null }> {
    let items: JQuery;
    let nextPageHref: string | undefined;
    if ($dom) {
        const siteType = JAVDB;
        items = $dom.find(plugin.getSelector(siteType).requestDomItemSelector);
        nextPageHref = $dom.find(plugin.getSelector(siteType).nextPageSelector).attr('href');
    } else {
        items = $(plugin.getSelector().itemSelector);
        nextPageHref = $(plugin.getSelector().nextPageSelector).attr('href');
    }
    if (nextPageHref && items.length === 0) {
        // 有下一页链接却解析 0 条：说明本页解析失败（选择器/结构变化），
        // 静默返回会让后续所有番页被漏抓且最终报成功（doc/81 G10 P2）。
        throw new Error('当前页存在下一页链接但解析到 0 条影片，已中止以避免漏抓');
    }
    const carList: CarSaveInput[] = [];
    let lastPublishTime: string | null = null;
    for (const itemEl of items) {
        const $item = $(itemEl);
        const { carNum, url, publishTime } =
            plugin.getBean('ListPagePlugin').findCarNumAndHref($item);
        lastPublishTime ||= publishTime;
        if (url && carNum) {
            carList.push({
                carNum,
                url,
                names,
                actionType: FILTER_ACTION,
                starId: starId ?? undefined,
                publishTime
            });
        }
    }
    try {
        await storageManager.batchSaveBlacklistCarList(carList);
    } catch (error: unknown) {
        clog.error('保存失败:', error);
    }
    return {
        nextPageLink: nextPageHref,
        lastPublishTime
    };
}
