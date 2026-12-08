/**
 * 键盘翻页插件 KeyPageTurningPlugin —— 集成自 archetype/keyPageTurning.user.js
 * （原脚本整体 L1-60，独立油猴脚本 `Javdb 键盘翻页` v1.0）。
 *
 * 功能：为 Javdb 列表页提供上一页/下一页翻页动作，并增强分页栏
 * （省略号补全、横向滚动、滚轮横向滑动）。
 *
 * 集成方式：作为 BasePlugin 子类注册到 PluginManager，仅在 javdb 站点注册
 * （main.tsx 的 `if (isJavdbSite)` 块）。
 *
 * 与其他快捷键的关系（v2.1.0 起）：按键监听统一交给 `ShortcutPlugin` 的
 * 全局分发器（默认 `ArrowLeft` / `ArrowRight`，可在设置「快捷键」页改绑）。
 * 本插件只保留动作实现 `turnPage()`，不再自行注册 keydown——两套监听会导致
 * 一次按键翻两页。原脚本的防连发（lock）由分发器的 `event.repeat` 忽略接管，
 * 输入框守卫由分发器统一处理。
 *
 * 控制流保留要点：
 * 1. safeClick() 优先原生 click()，兜底派发 MouseEvent（isTrusted 无法伪造）
 * 2. 仅非详情页可用（等价原 @exclude /v/*）
 */
import type { PageType } from '@platform/runtime/page-context';
import { siteSelector } from '@platform/site/selectors';
import { BasePlugin } from '@plugins/base-plugin';
import { observeJavdbPagination } from '@plugins/key-page-turning/pagination-expand';

import paginationScrollCssRaw from '@styles/key-page-turning/pagination-scroll.css?raw';

/** 上一页链接选择器（原脚本顶层 SELECTOR_LEFT）。 */
const SELECTOR_LEFT = siteSelector('paginationPrevPath');
/** 下一页链接选择器（原脚本顶层 SELECTOR_RIGHT）。 */
const SELECTOR_RIGHT = siteSelector('paginationNextPath');

/** 翻页方向。 */
export type PageTurnDirection = 'prev' | 'next';

/**
 * 键盘翻页插件主类。
 *
 * 原脚本对应行号：L1-60（整体）。
 */
export class KeyPageTurningPlugin extends BasePlugin {
    /** 分页栏增强的清理函数（destroy 时解绑滚轮/滚动/缩放监听）。 */
    private cleanupPagination: (() => void) | null = null;

    /**
     * 返回插件名，供 PluginManager 注册去重。
     *
     * @returns "KeyPageTurningPlugin"
     */
    getName(): string {
        return 'KeyPageTurningPlugin';
    }

    /** 非详情页激活（覆盖首页、全部列表页、FC2 与兜底页的分页栏）。 */
    get pageTypes(): PageType[] {
        return ['list', 'home', 'fc2', 'unknown'];
    }

    /**
     * 注入插件 CSS：分页栏横向滚动与溢出提示。
     *
     * @returns 分页栏样式表原文
     */
    async initCss(): Promise<string> {
        return paginationScrollCssRaw;
    }

    /**
     * 主处理：持续增强分页栏（省略号补全、横向滚动、滚轮横向滑动）。
     *
     * 瀑布流自动加载会整块替换分页栏 DOM，故用观察器重入增强，直到 destroy。
     * 翻页按键仍由 `ShortcutPlugin`（动作 `page-prev` / `page-next`）分发，
     * 本插件只提供 `turnPage()` 实现。
     *
     * @returns Promise<void>
     */
    async handle(): Promise<void> {
        this.cleanupPagination = observeJavdbPagination();
    }

    /** 销毁插件：解绑分页栏监听。 */
    destroy(): void {
        this.cleanupPagination?.();
        this.cleanupPagination = null;
    }

    /**
     * 按方向点击分页链接（供快捷键动作调用）。
     * @param direction 翻页方向
     * @returns true 表示找到并点击了链接；false 表示当前页无该方向链接
     */
    turnPage(direction: PageTurnDirection): boolean {
        const selector = direction === 'prev' ? SELECTOR_LEFT : SELECTOR_RIGHT;
        return this.safeClick(document.querySelector<HTMLAnchorElement>(selector));
    }

    /**
     * 安全点击：优先原生 click()，兜底派发 MouseEvent。对应原 L17-25。
     * 注：isTrusted 无法伪造，兜底事件不被部分监听器视为可信交互。
     *
     * @param a 目标锚点元素
     * @returns true 表示已触发点击；false 表示入参为空
     */
    private safeClick(a: HTMLAnchorElement | null): boolean {
        if (!a) return false;
        if (typeof a.click === 'function') {
            a.click();
            return true;
        }
        const evt = new MouseEvent('click', { bubbles: true, cancelable: true });
        return a.dispatchEvent(evt);
    }
}
