/**
 * 状态动作与展示文本/颜色常量
 *
 * 对应原脚本 archetype/jhs.user.js 顶层的 d/h/p/m/u/f/v/b/w/k/S/C/_。
 * legacy 通过别名引入，保持内部引用不变。
 */

// 动作类型
/** 原 d */
export const FILTER_ACTION = 'filter';
/** 原 h */
export const FAVORITE_ACTION = 'favorite';
/** 原 p */
export const HAS_WATCH_ACTION = 'hasWatch';
/** 评价本地准备与共享 GM 账本的短锁；网络锁另按网站影片 ID 派生。 */
export const BATCH_RATING_SYNC_LOCK = 'jhs:batch-ratings';
/** 原 g（未删减版 Fc2Plugin 使用，删减版已移除但 Fc2Plugin 依赖） */
export const HAS_DOWN_ACTION = 'hasDown';

// 屏蔽
/** 原 m */
export const BLOCK_TEXT = '🚫 屏蔽';
/** 原 u */
export const BLOCKED_TEXT = '🚫 已屏蔽';
/** 原 f */
export const BLOCK_COLOR = '#de3333';

// 收藏
/** 原 v */
export const FAVORITE_TEXT = '⭐ 收藏';
/** 原 b */
export const FAVORITED_TEXT = '⭐ 已收藏';
/** 原 w */
export const FAVORITE_COLOR = '#25b1dc';

// 已观看
/** 原 k */
export const WATCHED_TEXT = '🔍 已观看';
/** 原 S */
export const WATCHED_COLOR = '#d7a80c';

// 已下载（未删减版 Fc2Plugin 使用，删减版已移除）
/** 原 y */
export const HAS_DOWN_TEXT = '📥️ 已下载';
/** 原 x */
export const HAS_DOWN_COLOR = '#7bc73b';

// 布尔标识
/** 原 C */
export const NO = 'no';
/** 原 _ */
export const YES = 'yes';

// 详情页快捷操作事件
/**
 * 清单自动收藏的兜底入口：评分条尚未注入（`.jhs-fav-btn` 不存在）时，
 * 由 vlt-checkbox 派发该事件，DetailPageButtonPlugin 直接执行「转为收藏」。
 */
export const DETAIL_CONVERT_TO_FAV_EVENT = 'jhs:convert-to-fav';
