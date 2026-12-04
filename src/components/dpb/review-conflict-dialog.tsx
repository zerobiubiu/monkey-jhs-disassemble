/**
 * ReviewConflictDialog —— 评价状态冲突选择弹窗（React 函数组件，JSX，doc/235 → doc/79）。
 *
 * 打开影片详情页自动校验同步时，若脚本记录与 JavDB 服务器状态均有数据但不一致
 * （如脚本已看 2 星 vs 服务器已看 4 星、脚本收藏 vs 服务器已看），弹出本弹窗让
 * 用户直接点选要保留的状态：
 * - 选项按钮直接展示状态本身（主文案）与来源（小字标签），无需回看对照行
 * - data-conflict-choice="local"：按脚本记录推送/覆盖 JavDB
 * - data-conflict-choice="server"：按服务器状态覆盖脚本本地记录
 * - data-conflict-choice="cancel"：本次不处理
 *
 * 按钮事件由 dpb-review-sync.tsx 的 confirmReviewConflict 在 layer.open success
 * 回调中绑定（data-conflict-choice 契约），本组件只产出 DOM 结构与文案。
 * 视觉样式由 styles/detail-page-button/review-conflict.css 提供；左侧色条按状态
 * 内联注入，与卡片状态标签同色系（收藏青 / 已看金 / 拉黑红）。
 */
import { BLOCK_COLOR, FAVORITE_COLOR, WATCHED_COLOR } from '../../constants/status';

/** 选项状态色调（决定按钮左侧色条，与卡片状态标签同色系）。 */
export type ReviewConflictTone = 'favorite' | 'watched' | 'blocked' | 'none';

/** 一侧的冲突选项：状态描述 + 色调。 */
export interface ReviewConflictChoice {
    /** 状态描述（如 "🔍 已看 2 星"）。 */
    desc: string;
    /** 状态色调。 */
    tone: ReviewConflictTone;
}

/** ReviewConflictDialog 的属性。 */
export interface ReviewConflictDialogProps {
    /** 番号（如 "MIDV-700"）。 */
    carNum: string;
    /** 脚本记录选项。 */
    local: ReviewConflictChoice;
    /** 服务器状态选项。 */
    server: ReviewConflictChoice;
}

/** 色调 → 色条颜色（none 用中性边框色）。 */
const TONE_COLOR: Record<ReviewConflictTone, string> = {
    favorite: FAVORITE_COLOR,
    watched: WATCHED_COLOR,
    blocked: BLOCK_COLOR,
    none: 'var(--jhs-color-border)'
};

/**
 * 渲染冲突选择弹窗 JSX。
 * @param props.carNum 番号
 * @param props.local 脚本记录选项（描述 + 色调）
 * @param props.server 服务器状态选项（描述 + 色调）
 * @returns 弹窗 JSX，经 jsxToString 转 HTML 字符串后供 layer.open type:1 消费。
 */
export function ReviewConflictDialog({ carNum, local, server }: ReviewConflictDialogProps) {
    return (
        <div className="jhs-review-conflict">
            <p className="jhs-review-conflict__intro">
                「{carNum}」的脚本记录与 JavDB 状态不一致，点选要保留的状态：
            </p>
            <div className="jhs-review-conflict__choices">
                <button
                    type="button"
                    data-conflict-choice="local"
                    className="jhs-review-conflict__choice"
                    style={{ borderLeftColor: TONE_COLOR[local.tone] }}
                >
                    <span className="jhs-review-conflict__source">脚本记录</span>
                    <strong className="jhs-review-conflict__status">{local.desc}</strong>
                </button>
                <button
                    type="button"
                    data-conflict-choice="server"
                    className="jhs-review-conflict__choice"
                    style={{ borderLeftColor: TONE_COLOR[server.tone] }}
                >
                    <span className="jhs-review-conflict__source">网站数据</span>
                    <strong className="jhs-review-conflict__status">{server.desc}</strong>
                </button>
            </div>
            <div className="jhs-review-conflict__footer">
                <p className="jhs-review-conflict__note">
                    选择后立即同步；冲突未处理前不会自动覆盖任一侧数据。
                </p>
                <button
                    type="button"
                    data-conflict-choice="cancel"
                    className="jhs-review-conflict__cancel"
                >
                    取消
                </button>
            </div>
        </div>
    );
}