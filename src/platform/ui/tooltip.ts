/**
 * Tooltip 定位与全局 hover 工具（提取自 archetype/jhs.user.js / legacy L312-441）
 *
 * 原脚本以 IIFE 注入 .js-tooltip 样式，并绑定 document mouseover/mouseout：
 * - mouseover：命中 [data-tip-*] 元素后，延迟 50ms 显示 tooltip（若仍 hover）
 * - mouseout：清理 hoverTimeout，离开目标时移除 tooltip
 *
 * positionTooltip 为原 IIFE 内的 function e（定位核心）：依触发元素 rect 与
 * 指定方向计算 fixed 定位坐标，空间不足时自动翻转方向，并做视口边界夹紧。
 *
 * 全局 $/layer/utils 由 src/types/globals.d.ts 声明为 any。
 */

import { injectCss as H } from '@platform/ui/style-injector';
import tooltipCssRaw from '@styles/tooltip.css?raw';

/** 触发 tooltip 的元素，运行时挂载 tooltipElement 与 hoverTimeout。 */
interface TooltipableElement extends HTMLElement {
    /** 当前显示的 tooltip 元素（运行时挂载）。 */
    tooltipElement?: HTMLElement | null;
    /** hover 延时句柄（运行时挂载）。 */
    hoverTimeout?: number | null;
}

/** tooltip 支持的定位方向。 */
export type TooltipDirection = 'top' | 'bottom' | 'left' | 'right';

/** data-tip* 属性名解析优先级（含方向后缀的属性先于通用 data-tip）。 */
const TOOLTIP_ATTRS: ReadonlyArray<readonly [string, TooltipDirection]> = [
    ['data-tip-bottom', 'bottom'],
    ['data-tip-left', 'left'],
    ['data-tip-right', 'right'],
    ['data-tip-top', 'top'],
    ['data-tip', 'top']
];

/** 匹配所有支持 data-tip* 属性的元素的选择器。 */
const TOOLTIP_SELECTOR =
    '[data-tip-top], [data-tip-bottom], [data-tip-left], [data-tip-right], [data-tip]';

/**
 * 创建 tooltip DOM 并挂到 body（原 IIFE 内的匿名工厂）。
 *
 * @param content tooltip 的文本内容（按纯文本渲染，不作为 HTML 解析）
 * @returns tooltip 根元素（.js-tooltip）
 */
function createTooltipElement(content: string): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.classList.add('js-tooltip');
    const inner = document.createElement('div');
    inner.textContent = content;
    wrapper.appendChild(inner);
    document.body.appendChild(wrapper);
    return wrapper;
}

/**
 * 依触发元素位置与方向，定位并显示 tooltip（原 function e）。
 *
 * 控制流（与原脚本等价）：
 * 1. 创建 tooltip，临时 display:block 量取尺寸后藏回 display:none
 * 2. 依 direction 计算首选坐标；空间不足且对侧容纳时翻转方向
 * 3. top/bottom 方向夹紧水平居中；left/right 方向夹紧垂直居中
 * 4. 写入 left/top，加 is-active，挂到 element.tooltipElement
 *
 * @param element   触发元素（运行时挂 tooltipElement）
 * @param content   tooltip 文本内容（纯文本）
 * @param direction 首选定位方向
 */
function positionTooltip(
    element: TooltipableElement,
    content: string,
    direction: TooltipDirection
): void {
    // 空文案防线：空白内容不创建 tooltip，避免页面上出现空的白色圆角块。
    if (!content.trim()) return;
    const tooltip = createTooltipElement(content);
    tooltip.style.display = 'block';
    const elementRect = element.getBoundingClientRect();
    const tooltipRect = tooltip.getBoundingClientRect();
    tooltip.style.display = 'none';
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    let left: number | undefined;
    let top: number | undefined;
    let actualDirection: TooltipDirection = direction;
    const fitsVertically = (y: number) => y >= 8 && y + tooltipRect.height <= viewportHeight - 8;
    const fitsHorizontally = (x: number) => x >= 8 && x + tooltipRect.width <= viewportWidth - 8;
    const centerX = elementRect.left + elementRect.width / 2 - tooltipRect.width / 2;
    const centerY = elementRect.top + elementRect.height / 2 - tooltipRect.height / 2;
    switch (direction) {
        case 'top':
            top = elementRect.top - tooltipRect.height - 0;
            if (top < 8 && fitsVertically(elementRect.bottom + 0)) {
                top = elementRect.bottom + 0;
                actualDirection = 'bottom';
            }
            break;
        case 'bottom':
            top = elementRect.bottom + 0;
            if (
                top + tooltipRect.height > viewportHeight - 8 &&
                fitsVertically(elementRect.top - tooltipRect.height - 0)
            ) {
                top = elementRect.top - tooltipRect.height - 0;
                actualDirection = 'top';
            }
            break;
        case 'left':
            left = elementRect.left - tooltipRect.width - 0;
            if (left < 8 && fitsHorizontally(elementRect.right + 0)) {
                left = elementRect.right + 0;
                actualDirection = 'right';
            }
            break;
        case 'right':
            left = elementRect.right + 0;
            if (
                left + tooltipRect.width > viewportWidth - 8 &&
                fitsHorizontally(elementRect.left - tooltipRect.width - 0)
            ) {
                left = elementRect.left - tooltipRect.width - 0;
                actualDirection = 'left';
            }
            break;
    }
    const isHorizontal = actualDirection === 'left' || actualDirection === 'right';
    if (actualDirection === 'top' || actualDirection === 'bottom') {
        left = centerX;
        if (left < 8) {
            left = 8;
        } else if (left + tooltipRect.width > viewportWidth - 8) {
            left = viewportWidth - tooltipRect.width - 8;
        }
    } else if (isHorizontal) {
        top = centerY;
        if (top < 8) {
            top = 8;
        } else if (top + tooltipRect.height > viewportHeight - 8) {
            top = viewportHeight - tooltipRect.height - 8;
        }
    }
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
    tooltip.classList.add('is-active');
    element.tooltipElement = tooltip;
}

/**
 * 解析触发元素的 tooltip 内容与方向；无有效内容返回 null。
 *
 * 按 `data-tip-bottom/left/right/top/data-tip` 优先级取第一个非空白属性值：
 * `data-tip=""` 或纯空白不再被视为有效提示（否则会生成空的白块）。
 *
 * @param target 触发元素
 * @returns 内容（原样，含首尾空白）与方向；无有效内容时 `null`
 */
export function resolveTooltip(
    target: TooltipableElement
): { content: string; direction: TooltipDirection } | null {
    for (const [attr, direction] of TOOLTIP_ATTRS) {
        const raw = target.getAttribute(attr);
        if (raw !== null && raw.trim().length > 0) return { content: raw, direction };
    }
    return null;
}

/** 移除触发元素上的 tooltip 与待显示定时器。 */
function hideTooltipFor(target: TooltipableElement): void {
    if (target.hoverTimeout) {
        clearTimeout(target.hoverTimeout);
        target.hoverTimeout = null;
    }
    if (target.tooltipElement) {
        target.tooltipElement.remove();
        target.tooltipElement = null;
    }
}

/** 清理 body 上所有游离 tooltip（触发元素被移除 / 页面滚动等场景）。 */
function removeOrphanTooltips(): void {
    document.querySelectorAll('.js-tooltip').forEach((el) => el.remove());
}

/**
 * 注入 tooltip 样式并绑定全局 hover/焦点显示与隐藏事件（原外层 IIFE）。
 *
 * doc/81 P2-5/P2-6：除鼠标悬停外同时支持键盘焦点（focusin/focusout），
 * 并在滚动或指针按下时清理游离 tooltip，避免触发元素被移除后提示永久驻留。
 *
 * 幂等性未保证：重复调用会重复注入样式与事件监听。legacy 启动序列调用一次即可。
 */
export function setupTooltip(): void {
    // tooltipCssRaw 为纯 CSS（无 <style> 包裹），由 injectCss 创建 <style> 元素注入
    H(tooltipCssRaw);
    document.addEventListener('mouseover', (event) => {
        const target = (event.target as HTMLElement).closest(
            TOOLTIP_SELECTOR
        ) as TooltipableElement | null;
        if (!target || target.tooltipElement) return;
        const resolved = resolveTooltip(target);
        if (!resolved) return;
        target.hoverTimeout = window.setTimeout(() => {
            if (target.matches(':hover') && !target.tooltipElement) {
                positionTooltip(target, resolved.content, resolved.direction);
            }
        }, 50);
    });
    document.addEventListener('mouseout', (event) => {
        const target = (event.target as HTMLElement).closest(
            TOOLTIP_SELECTOR
        ) as TooltipableElement | null;
        if (!target) return;
        if (!target.contains(event.relatedTarget as Node)) {
            hideTooltipFor(target);
        }
    });
    // 键盘可达：聚焦即显示（无需 50ms 悬停判定）
    document.addEventListener('focusin', (event) => {
        const target = (event.target as HTMLElement).closest(
            TOOLTIP_SELECTOR
        ) as TooltipableElement | null;
        if (!target || target.tooltipElement) return;
        const resolved = resolveTooltip(target);
        if (resolved) {
            positionTooltip(target, resolved.content, resolved.direction);
        }
    });
    document.addEventListener('focusout', (event) => {
        const target = (event.target as HTMLElement).closest(
            TOOLTIP_SELECTOR
        ) as TooltipableElement | null;
        if (target) hideTooltipFor(target);
    });
    // 滚动后触发元素位置已变，直接清理避免提示错位/驻留
    window.addEventListener('scroll', removeOrphanTooltips, { passive: true });
}
