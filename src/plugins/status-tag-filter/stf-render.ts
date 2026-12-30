/**
 * 状态标签与 `car_list` 的双向同步渲染 —— 以索引为准修正卡片上的状态标签。
 *
 * 背景：
 * - 补渲染（doc/24 Q2a）：卡片有 car_list 记录、但页面未渲染标签（`.tags` 容器缺失、
 *   番号解析失败、渲染时序）时补出标签。
 * - 反向清理：跨标签页 / 详情弹窗 iframe 取消收藏或已读后，本页卡片可能仍留着旧标签，
 *   只补不删会让状态筛选计数与列表显示长期不一致。
 *
 * **只处理本脚本由 car_list 派生的三类标签**（已收藏 / 已观看 / 已屏蔽），
 * 关键词/演员屏蔽等由黑名单派生的标签不动。**纯补充渲染**：不写 car_list。
 */

import { FAVORITE_ACTION, FILTER_ACTION, HAS_WATCH_ACTION } from '@constants/status';
import {
    STATUS_TAG_CONFIG,
    buildStatusTagHtml,
    getStatusTagPositionStyle,
    injectStatusTag
} from '@platform/ui/util-status-tag';
import type { StatusTagConfig } from '@platform/ui/util-status-tag';
import { queryFilterItems } from '@platform/site/filter-scope';

import { JHS_HIDE_ATTR, getStatusTagLabel } from '@plugins/status-tag-filter/stf-collect';
import { collectMissingStatusTags, getItemCarNum, getScore, getStatus } from '@plugins/status-tag-filter/stf-score';

/** 状态 → 对应的渲染配置；无配置表示该状态不渲染标签。 */
function tagConfigForStatus(status: string | null): StatusTagConfig | null {
    if (status === FAVORITE_ACTION) return STATUS_TAG_CONFIG.IS_FAVORITE;
    if (status === HAS_WATCH_ACTION) return STATUS_TAG_CONFIG.IS_HAS_WATCH;
    if (status === FILTER_ACTION) return STATUS_TAG_CONFIG.IS_FILTERED;
    return null;
}

/** 由 car_list 派生、允许本模块清理的状态标签文案。 */
const MANAGED_TEXTS = new Set(
    [STATUS_TAG_CONFIG.IS_FAVORITE.text, STATUS_TAG_CONFIG.IS_HAS_WATCH.text, STATUS_TAG_CONFIG.IS_FILTERED.text].filter(
        (text): text is string => Boolean(text)
    )
);

/** 读取标签定位样式；读取失败回退默认。 */
async function readPositionStyle(): Promise<string> {
    try {
        const setting = await storageManager.getSetting();
        return getStatusTagPositionStyle(setting?.tagPosition || 'rightTop');
    } catch (error: unknown) {
        clog.error('读取标签位置设置失败: ' + (error instanceof Error ? error.message : String(error)));
        return getStatusTagPositionStyle('rightTop');
    }
}

/**
 * 以当前 car_list 索引为准，补齐缺失标签并清理过期标签。
 *
 * @returns 实际发生变更的卡片数
 */
export async function syncStatusTagsWithCarList(): Promise<number> {
    const positionStyle = await readPositionStyle();
    const changedItems = new Set<Element>();

    // 反向清理：car_list 无对应状态的卡片只移除本模块管理的过期标签
    // （关键词/演员等黑名单派生标签保留，由 filterMovieList 按优先级整体重算）
    for (const item of Array.from(queryFilterItems())) {
        // 离屏虚拟筛选节点不进入 DOM，跳过状态标签补写；被基础屏蔽的卡片也不参与。
        if (!item.isConnected || item.hasAttribute(JHS_HIDE_ATTR)) continue;
        if (tagConfigForStatus(getStatus(getItemCarNum(item)))?.text) continue;
        item.querySelectorAll('.status-tag').forEach((tagEl) => {
            const text = tagEl.textContent?.trim() ?? '';
            if (MANAGED_TEXTS.has(text)) {
                tagEl.remove();
                changedItems.add(item);
            }
        });
    }

    // 单标签不变式：与 filterMovieList / renderItemStatusTag 一致，优先级标签独占。
    // 只有「恰好是期望标签」视为已对齐；其余（缺失、过期、混入黑名单标签）整体重写。
    const missing = collectMissingStatusTags((item, status) => {
        const config = tagConfigForStatus(status);
        // 无可渲染配置 → 视为无需补渲染（跳过）
        if (!config || !config.text) return true;
        const texts = Array.from(
            item.querySelectorAll('.status-tag'),
            (tagEl) => getStatusTagLabel(tagEl)
        );
        return texts.length === 1 && texts[0] === config.text;
    });
    for (const { item, carNum, status } of missing) {
        const config = tagConfigForStatus(status);
        if (!config || !config.text) continue;
        item.querySelectorAll('.status-tag').forEach((tagEl) => tagEl.remove());
        const score = status === HAS_WATCH_ACTION ? (getScore(carNum) ?? undefined) : undefined;
        injectStatusTag(
            $(item),
            buildStatusTagHtml('render', config.text, config.color, config.reasonType, positionStyle, score)
        );
        changedItems.add(item);
    }

    const changed = changedItems.size;
    if (changed > 0) {
        clog.log(`[状态标签筛选] 按 car_list 校准 ${changed} 张卡片的状态标签`);
    }
    return changed;
}