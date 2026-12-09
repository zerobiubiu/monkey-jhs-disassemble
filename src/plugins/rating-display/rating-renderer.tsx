/**
 * 评分标签渲染层 —— 对应 archetype/jhsRatingDisplay.user.js L395-474 `Renderer`。
 *
 * 在列表页卡片封面上注入 `.jhs-user-rating` 标签：
 *  - 占位态（is-placeholder）：绿色「已看」
 *  - 已评分态（is-rated）：金色「★ N」
 *  - 加载态（is-loading）：呼吸动画（由 net/loadAll 切换 class，不由本模块管理）
 *
 * 同时负责隐藏封面默认的评分 span（避免双显示）与移除标签时恢复原生 span。
 *
 * 原脚本用 `el.innerHTML = '<span class="jhs-rd-icon">★</span>...'` 字符串拼接，
 * 此处改为 jsxToString 生成等价 HTML，满足工程 TSX 化要求（DOM 等价）。
 */
import { jsxToString } from '@platform/ui/jsx-to-string';
import { applyWatchedScoreToBadge } from '@platform/ui/util-status-tag';

/**
 * 将已读评分融合到卡片 `.status-tag`（已观看）内部（复用平台层共用状态组件）；
 * 未知评分时仅保留纯「已观看」文案。
 * 返回 true 表示已融合到 `.status-tag`，无需额外展示独立 `.jhs-user-rating` 胶囊。
 */
function syncRatingIntoStatusTag(item: HTMLElement, rating: number | null | undefined): boolean {
    const statusTag = item.querySelector<HTMLElement>('.status-tag[data-jhs-status="watched"], .status-tag');
    if (!statusTag) return false;
    const baseLabel = statusTag.dataset.jhsStatusLabel || statusTag.textContent?.trim() || '';
    if (!baseLabel.includes('已观看')) return false;
    if (!statusTag.dataset.jhsStatusLabel) statusTag.dataset.jhsStatusLabel = baseLabel;
    applyWatchedScoreToBadge(statusTag, rating, false);
    return true;
}

/** 评分标签渲染层（保持原对象字面量风格）。 */
export const RatingRenderer = {
    /**
     * 隐藏卡片封面上默认的评分 span（避免双显示）。对应原 L399-407。
     * 隐藏条件：span 无 class 或 class 为 "score"。
     * @param cover 卡片封面元素
     */
    hideNativeBadge(cover: HTMLElement): void {
        const spans = cover.querySelectorAll(':scope > span');
        spans.forEach((s) => {
            if (s.classList.length === 0 || s.className === 'score') {
                (s as HTMLElement).style.display = 'none';
            }
        });
    },

    /**
     * 显示「已看」占位状态（未知评分）：
     * - 当卡片已有「已观看」`.status-tag` 时，直接保持纯「已观看」（不显示任何分值），移除冗余 `.jhs-user-rating`；
     * - 无 `.status-tag` 时回退保留原 `.jhs-user-rating.is-placeholder`。
     */
    showPlaceholder(item: HTMLElement): void {
        const cover = item.querySelector('.cover');
        if (!cover) return;
        this.hideNativeBadge(cover as HTMLElement);
        if (syncRatingIntoStatusTag(item, undefined)) {
            cover.querySelector('.jhs-user-rating')?.remove();
            return;
        }
        if (cover.querySelector('.jhs-user-rating')) return;

        const el = document.createElement('div');
        el.className = 'jhs-user-rating is-placeholder';
        el.textContent = '已看';
        el.title = '已看（评分未知，悬停加载）';
        cover.appendChild(el);
    },

    /**
     * 渲染已读评分（0–5 星）：
     * - 优先融合到卡片「已观看」`.status-tag` 内部（单枚融合胶囊，未知评分不显分值）；
     * - 无 `.status-tag` 时回退渲染独立 `.jhs-user-rating`。
     */
    showRating(item: HTMLElement, rating: number | null | undefined): void {
        const cover = item.querySelector('.cover');
        if (!cover) return;
        this.hideNativeBadge(cover as HTMLElement);
        if (syncRatingIntoStatusTag(item, rating)) {
            cover.querySelector('.jhs-user-rating')?.remove();
            return;
        }

        let el = cover.querySelector('.jhs-user-rating') as HTMLElement | null;
        // 缓存命中时元素尚未创建，自行创建
        if (!el) {
            this.hideNativeBadge(cover as HTMLElement);
            el = document.createElement('div');
            el.className = 'jhs-user-rating';
            cover.appendChild(el);
        }

        // 重置 className 后设置正确状态
        el.className = 'jhs-user-rating';
        el.innerHTML = '';

        if (rating === 0) {
            // 明确 0 星（网站确认已看但未评分）：显示 ★0，与 1-5 同一 is-rated 样式
            el.classList.add('is-rated');
            el.innerHTML = jsxToString(
                <>
                    <span className="jhs-rd-icon">★</span>
                    <span className="jhs-rd-num">0</span>
                </>
            );
            el.title = '已看 · 0 星';
        } else if (rating && rating >= 1 && rating <= 5) {
            el.classList.add('is-rated');
            // 原脚本: `<span class="jhs-rd-icon">★</span><span class="jhs-rd-num">${rating}</span>`
            el.innerHTML = jsxToString(
                <>
                    <span className="jhs-rd-icon">★</span>
                    <span className="jhs-rd-num">{rating}</span>
                </>
            );
            el.title = `已看 · ${rating} 星`;
        } else {
            el.classList.add('is-placeholder');
            el.textContent = '已看';
            el.title = '已看（评分未知，悬停加载）';
        }
    },

    /**
     * 移除单个卡片的评分标签，并恢复被隐藏的原生 span。对应原 L458-473。
     * @param item 列表页卡片元素；可为 null（不抛出）
     */
    removeFrom(item: HTMLElement | null): void {
        const el = item?.querySelector('.jhs-user-rating');
        if (el) el.remove();
        // 恢复被隐藏的原生 span
        const cover = item?.querySelector('.cover');
        if (cover) {
            cover.querySelectorAll(':scope > span').forEach((s) => {
                if (
                    (s as HTMLElement).style.display === 'none' &&
                    (s.classList.length === 0 || s.className === 'score')
                ) {
                    (s as HTMLElement).style.display = '';
                }
            });
        }
    }
};
