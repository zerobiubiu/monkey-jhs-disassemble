/**
 * 列表页布局约定常量（规范 3.3.5：跨上下文共享的纯数据属共享内核语义）。
 *
 * `BATCH_SIDE_CLASS` 原定义在 `plugins/list-page/lp-batch.tsx`，被
 * `auto-page/ap-scroll.ts` 与 `other-site/osp-filter-bar.ts` 跨域直引 —— 纯 CSS
 * 类名常量寄居在业务上下文内属「共享契约放错层」。下沉至此，三方共用同一定义。
 */

/** 列表页左侧常驻操作栏的 CSS 类名（选择组 / 加载全部 / 推荐入口共用）。 */
export const BATCH_SIDE_CLASS = 'jhs-lp-batch-side';
