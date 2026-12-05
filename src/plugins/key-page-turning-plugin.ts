/**
 * 键盘翻页插件 KeyPageTurningPlugin —— 集成自 archetype/keyPageTurning.user.js
 * （原脚本整体 L1-60，独立油猴脚本 `Javdb 键盘翻页` v1.0）。
 *
 * 功能：为 Javdb 列表页提供上一页/下一页翻页动作。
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
    /**
     * 返回插件名，供 PluginManager 注册去重。
     *
     * @returns "KeyPageTurningPlugin"
     */
    getName(): string {
        return 'KeyPageTurningPlugin';
    }

    /** 非详情页激活（等价原 @exclude /v/*，doc/140）。 */
    get pageTypes(): PageType[] {
        return ['list', 'fc2', 'unknown'];
    }

    /**
     * 注入插件 CSS。原脚本无 CSS（无 GM_addStyle），返回空串。
     *
     * @returns 空字符串（无样式）
     */
    async initCss(): Promise<string> {
        return '';
    }

    /**
     * 主处理：不再自行监听按键。
     *
     * 翻页按键由 `ShortcutPlugin`（动作 `page-prev` / `page-next`）分发，
     * 本插件只提供 `turnPage()` 实现。
     *
     * @returns Promise<void>
     */
    async handle(): Promise<void> {
        // 按键监听已收敛到全局快捷键分发器；此处无需绑定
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
