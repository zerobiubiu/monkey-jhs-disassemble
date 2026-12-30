/**
 * 列表页过滤与状态标签功能模块。
 * 从 list-page-plugin.tsx 提取，逻辑与原实现一致。
 *
 * 含 filterMovieList（依 IndexedDB 收藏/屏蔽/已观看/关键词/演员黑名单数据
 * 对 .item 卡片做显隐过滤并注入 status-tag，末尾经 PageCountTable 汇总日志）
 * 与 renderItemStatusTag（单卡片 status-tag 增量刷新）。
 * 当前页计数（currentPage*）为插件实例字段，经 plugin 透传读写。
 */
import { isJavdbSite, isSearchOrUserPage, ACTOR } from '@constants/site';
import {
    FILTER_ACTION,
    FAVORITE_ACTION,
    HAS_WATCH_ACTION,
    NO,
    YES
} from '@constants/status';

import { featureFlags } from '@platform/runtime/feature-flags';
import { jsxToString } from '@platform/ui/jsx-to-string';
import { hasPrimaryFilterDatasetProvider, reconcileFilterVisibility } from '@platform/site/filter-scope';
import { siteSelector } from '@platform/site/selectors';
import {
    STATUS_TAG_CONFIG,
    getStatusTagPositionStyle,
    buildStatusTagHtml,
    injectStatusTag,
    normalizeWatchedScore
} from '@platform/ui/util-status-tag';
import type { StatusTagConfig } from '@platform/ui/util-status-tag';
import { yieldToMain } from '@platform/util/util-misc';

import type { ListPagePlugin } from '@plugins/list-page-plugin';

import { PageCountTable } from '@components/misc/page-count-table';

/** 每片启动的过滤任务数：先启动再让出，最后统一 await，保留 500 卡并发。 */
const FILTER_CHUNK_SIZE = 16;

/**
 * 增量刷新某个视频卡片的 JHS status-tag。
 * 用于跨 iframe / 跨标签页"想看 / 观看"同步后立刻反映到 series 列表上。
 * 走与 filterMovieList 同源数据（IndexedDB），保证状态真实。
 * @param item jQuery 化的 .item 元素
 * @param carNum 番号
 */
export async function renderItemStatusTag(item: HTMLElement, carNum: string): Promise<void> {
    try {
        const carInfo = await storageManager.getCar(carNum);
        const status = carInfo ? carInfo.status : '';
        let tagConfig: StatusTagConfig | null = null;
        if (status === FAVORITE_ACTION) {
            tagConfig = STATUS_TAG_CONFIG.IS_FAVORITE;
        } else if (status === HAS_WATCH_ACTION) {
            tagConfig = STATUS_TAG_CONFIG.IS_HAS_WATCH;
        } else if (status === FILTER_ACTION) {
            tagConfig = STATUS_TAG_CONFIG.IS_FILTERED;
        }
        const $item = $(item);
        if (!tagConfig || !tagConfig.text) {
            $item.find('.status-tag').remove();
            return;
        }
        // 读完设置后再一次性替换标签：避免「已移除旧标签、新标签尚未注入」的空档
        // 被状态筛选 observer 捕获（计数抖动/标签重复）。
        const setting = await storageManager.getSetting();
        const positionStyle = getStatusTagPositionStyle(setting?.tagPosition || 'rightTop');
        const watchedScore =
            status === HAS_WATCH_ACTION ? normalizeWatchedScore(carInfo?.score) : undefined;
        const html = buildStatusTagHtml(
            'render',
            tagConfig.text,
            tagConfig.color,
            tagConfig.reasonType,
            positionStyle,
            watchedScore
        );
        // 标签内容未变时跳过「移除 + 重建」：checkDom 每次容器变动都会全量过滤，
        // 无条件重建会让每张卡每轮产生 2 条 childList mutation 并扇出到
        // document.body 级别的观察者（与预加载徽标同类浪费）。
        const existing = $item.find('.status-tag').get(0) as HTMLElement | undefined;
        if (
            existing &&
            existing.outerHTML.replace(/\s+/g, '') === html.replace(/\s+/g, '')
        ) {
            return;
        }
        $item.find('.status-tag').remove();
        injectStatusTag($item, html);
    } catch (err) {
        clog.error('[JHS-想看/观看] renderItemStatusTag 失败', err);
    }
}

/**
 * 读取数据并依收藏/屏蔽/已观看/关键词/演员黑名单过滤列表项并注入 status-tag。
 * 对应原 L8484-8633。
 * @param plugin ListPagePlugin 实例（读写当前页计数 + 番号提取 + 翻译）
 * @param itemEls .item 元素数组（jQuery .toArray() 结果）
 */
export async function filterMovieList(plugin: ListPagePlugin, itemEls: HTMLElement[], trackCounts = true): Promise<void> {
    if (trackCounts) {
        utils.time('累计耗费时间');
        utils.time('读取数据耗时');
    }
    const [carList, titleFilterKeywords, blacklist, blacklistCarList, setting] =
        await Promise.all([
            storageManager.getCarList(),
            storageManager.getTitleFilterKeyword(),
            storageManager.getBlacklist(),
            storageManager.getBlacklistCarList(),
            storageManager.getSetting()
        ]);
    const readDataTime = trackCounts ? utils.time('读取数据耗时') : undefined;
    const useLower = featureFlags.caseInsensitiveCarNum;
    const watchedScoreMap = new Map<string, number>();
    const statusCarSets: Record<string, Set<string>> = carList.reduce(
        (acc: Record<string, Set<string>>, car) => {
            const status = car.status ?? '';
            const key = useLower ? car.carNum.toLowerCase() : car.carNum;
            if (Object.prototype.hasOwnProperty.call(acc, status)) {
                acc[status].add(key);
            }
            if (status === HAS_WATCH_ACTION) {
                const score = normalizeWatchedScore(car.score);
                if (score !== undefined) watchedScoreMap.set(key, score);
            }
            return acc;
        },
        {
            [FILTER_ACTION]: new Set<string>(),
            [FAVORITE_ACTION]: new Set<string>(),
            [HAS_WATCH_ACTION]: new Set<string>()
        }
    );
    if (trackCounts) utils.time('组装数据耗时');
    const blacklistRoleMap = new Map(
        blacklist.map((item) => [item.starId, item.role])
    );
    const { actorCarNumToNameMap, actressCarNumToNameMap } = blacklistCarList.reduce(
        (
            acc: {
                actorCarNumToNameMap: Map<string, string | undefined>;
                actressCarNumToNameMap: Map<string, string | undefined>;
            },
            item
        ) => {
            const role = blacklistRoleMap.get(item.starId);
            // 演员表缺失（如历史迁移已清空 blacklist）时按既有非男演员分支降级归类，
            // 保证黑名单过滤与标签继续生效，不再逐条 console.error 刷屏。
            const targetMap =
                role === ACTOR ? acc.actorCarNumToNameMap : acc.actressCarNumToNameMap;
            if (!role) {
                clog.debug('黑名单演员信息缺失，已降级为非男演员黑名单过滤', item);
            }
            if (!targetMap.has(item.carNum)) {
                targetMap.set(item.carNum, item.names);
            }
            return acc;
        },
        {
            actorCarNumToNameMap: new Map<string, string | undefined>(),
            actressCarNumToNameMap: new Map<string, string | undefined>()
        }
    );
    const assembleDataTime = trackCounts ? utils.time('组装数据耗时') : undefined;
    const showFilterItem = setting?.showFilterItem ?? NO;
    const showFilterActorItem = setting?.showFilterActorItem ?? NO;
    const showFilterKeywordItem = setting?.showFilterKeywordItem ?? NO;
    const showFavoriteItem = setting?.showFavoriteItem ?? YES;
    const showHasWatchItem = setting?.showHasWatchItem ?? YES;
    const showAllItem = setting?.showAllItem ?? NO;
    const tagPosition = setting?.tagPosition || 'rightTop';
    const movieShowType =
        featureFlags.movieShowTypeVisibility
            ? setting?.movieShowType || 'hide'
            : 'hide';
    if (trackCounts) {
        plugin.currentPageFilterCount = 0;
        plugin.currentPageFavoriteCount = 0;
        plugin.currentPageHasWatchCount = 0;
        plugin.currentPageKeywordFilterCount = 0;
        plugin.currentPageActorFilterCount = 0;
        plugin.currentPageWaitCheckCount = 0;
        plugin.currentPageTotalCount = 0;
        utils.time('处理页面耗时');
    }
    const processItem = async (itemEl: HTMLElement): Promise<void> => {
        // 已被其它插件移除的旧快照卡片（如增强 Top250 重构页面）不再处理：
        // findCarNumAndHref 对失效卡片会逐张弹错误 toast，且旧卡片不应计入当前页统计。
        if (!itemEl.isConnected) return;
        const $item = $(itemEl);
        const { carNum, title } = plugin.findCarNumAndHref($item);
        const {
            filter: filterSet,
            favorite: favoriteSet,
            hasWatch: hasWatchSet
        } = statusCarSets;
        const lookupCarNum = useLower ? carNum.toLowerCase() : carNum;
        const lowerTitle = useLower ? (title || '').toLowerCase() : title || '';
        const isFavorite = favoriteSet.has(lookupCarNum);
        const isHasWatch = hasWatchSet.has(lookupCarNum);
        const isFiltered = filterSet.has(lookupCarNum);
        const isActorBlacklist = actorCarNumToNameMap.has(carNum);
        const isActressBlacklist = actressCarNumToNameMap.has(carNum);
        const isBlacklistActor = isActorBlacklist || isActressBlacklist;
        const matchedKeyword = titleFilterKeywords.find((keyword: string) => {
            if (useLower) {
                return (
                    lowerTitle.includes(keyword.toLowerCase()) ||
                    lookupCarNum.startsWith(keyword.toLowerCase())
                );
            }
            return title.includes(keyword) || carNum.startsWith(keyword);
        });
        const hasKeywordMatch = !!matchedKeyword;
        // 虚拟瀑布流下显隐与网格序列由离屏全量筛选池统一裁决，禁止对已挂载视口卡片写 display:none 挖空格洞
        if (!isSearchOrUserPage && !hasPrimaryFilterDatasetProvider()) {
            let shouldHide =
                (showFavoriteItem === NO && isFavorite) ||
                (showHasWatchItem === NO && isHasWatch) ||
                (showFilterItem === NO && isFiltered && !isFavorite && !isHasWatch) ||
                (showFilterActorItem === NO && isBlacklistActor) ||
                (showFilterKeywordItem === NO && hasKeywordMatch);
            if ($item.attr('data-movieShowType') !== movieShowType) {
                $item.css('border', '');
                $item.children().css('visibility', '');
                $item.removeAttr('data-hide');
                // hide 模式统一交给多栏交集裁决：不能直接 show()，
                // 否则会把状态/清单/原生标签/预加载筛选栏设置的隐藏标记冲掉。
                if (movieShowType === 'hide') {
                    reconcileFilterVisibility(itemEl);
                } else {
                    $item.show();
                }
            }
            const isHidden = $item.attr('data-hide') === YES;
            if (showAllItem === YES) {
                shouldHide = false;
            }
            if (shouldHide !== isHidden) {
                if (shouldHide) {
                    $item.attr('data-hide', YES);
                } else {
                    $item.removeAttr('data-hide');
                }
                if (movieShowType === 'hide') {
                    reconcileFilterVisibility(itemEl);
                } else if (movieShowType === 'visibility') {
                    const borderStyle = shouldHide
                        ? '1px solid rgb(192 176 176)'
                        : 'none';
                    const visibilityValue = shouldHide ? 'hidden' : 'visible';
                    $item.css('border', borderStyle);
                    $item.children().css('visibility', visibilityValue);
                } else {
                    throw new Error('movieShowType值有误:' + movieShowType);
                }
                if ($item.attr('data-movieShowType') !== movieShowType) {
                    $item.attr('data-movieShowType', movieShowType);
                }
            }
        }
        let tagConfig: StatusTagConfig = STATUS_TAG_CONFIG.IS_WAIT_CHECK;
        let reasonText: string | null = null;
        if (isFiltered) {
            tagConfig = STATUS_TAG_CONFIG.IS_FILTERED;
        } else if (isFavorite) {
            tagConfig = STATUS_TAG_CONFIG.IS_FAVORITE;
        } else if (isHasWatch) {
            tagConfig = STATUS_TAG_CONFIG.IS_HAS_WATCH;
        } else if (hasKeywordMatch) {
            tagConfig = STATUS_TAG_CONFIG.IS_KEYWORD_FILTER;
            reasonText = matchedKeyword || '未知';
        } else if (isActorBlacklist) {
            tagConfig = STATUS_TAG_CONFIG.IS_ACTOR_FILTER;
            reasonText = actorCarNumToNameMap.get(carNum) || '';
        } else if (isActressBlacklist) {
            tagConfig = STATUS_TAG_CONFIG.IS_ACTRESS_FILTER;
            reasonText = actressCarNumToNameMap.get(carNum) || '';
        }
        reasonText ||= tagConfig.reasonType;
        if (trackCounts && itemEl.matches(siteSelector('listItem')) && tagConfig.isCounted) {
            (plugin as unknown as Record<string, number>)[tagConfig.countKey]++;
        }
        if (trackCounts && itemEl.matches(siteSelector('listItem'))) plugin.currentPageTotalCount++;
        const positionStyle = getStatusTagPositionStyle(tagPosition);
        const existingTag = $item.find('.status-tag').get(0) as HTMLElement | undefined;
        const existingScoreRaw = existingTag?.dataset?.score;
        const existingScore =
            existingScoreRaw !== undefined ? normalizeWatchedScore(Number(existingScoreRaw)) : undefined;
        const watchedScore =
            tagConfig === STATUS_TAG_CONFIG.IS_HAS_WATCH
                ? (watchedScoreMap.get(lookupCarNum) ?? existingScore)
                : undefined;
        const tagHtml = tagConfig.text
            ? buildStatusTagHtml(
                  'filter',
                  tagConfig.text,
                  tagConfig.color,
                  reasonText as string,
                  positionStyle,
                  watchedScore
              )
            : '';
        // 内容未变时保留现有节点：每个容器 mutation 都会全量过滤，
        // 无条件「移除 + 重建」会让每张卡每轮产生 2 条 childList mutation，
        // 并触发页面级观察者重扫（与预加载徽标同类浪费）。
        const sameTag =
            !!existingTag &&
            !!tagHtml &&
            existingTag.outerHTML.replace(/\s+/g, '') === tagHtml.replace(/\s+/g, '');
        if (!sameTag) {
            if (existingTag) $item.find('.status-tag').remove();
            if (tagHtml && isJavdbSite) {
                injectStatusTag($item, tagHtml);
            }
        }
        await plugin.translate($item);
    };

    const tasks: Promise<void>[] = [];
    for (let index = 0; index < itemEls.length; index += FILTER_CHUNK_SIZE) {
        for (const itemEl of itemEls.slice(index, index + FILTER_CHUNK_SIZE)) {
            tasks.push(processItem(itemEl));
        }
        if (index + FILTER_CHUNK_SIZE < itemEls.length) await yieldToMain();
    }
    await Promise.all(tasks);
    if (!trackCounts) return;
    const processPageTime = utils.time('处理页面耗时');
    const totalTime = utils.time('累计耗费时间');
    $('#waitDownBtn span').text(`打开已收藏 (${statusCarSets.favorite.size})`);
    clog.log(
        jsxToString(
            <PageCountTable
                readDataTime={readDataTime ?? ''}
                assembleDataTime={assembleDataTime ?? ''}
                processPageTime={processPageTime ?? ''}
                totalTime={totalTime ?? ''}
                filterCount={plugin.currentPageFilterCount}
                favoriteCount={plugin.currentPageFavoriteCount}
                actorFilterCount={plugin.currentPageActorFilterCount}
                keywordFilterCount={plugin.currentPageKeywordFilterCount}
                hasWatchCount={plugin.currentPageHasWatchCount}
                waitCheckCount={plugin.currentPageWaitCheckCount}
                totalCount={plugin.currentPageTotalCount}
            />
        )
    );
}
