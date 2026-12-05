/**
 * DOM 操作工具（提取自 CommonUtil）。
 * 依赖全局 $（jQuery）、clog、styleBlockHtml。
 */
import { styleBlockHtml } from '@platform/ui/style-block';

/**
 * 注入 <style> 到 head（原 insertStyle）。
 * @param css CSS 文本，不含 <style> 标签时自动包裹
 */
export function insertStyle(css: string): void {
    if (css) {
        if (css.indexOf('<style>') === -1) {
            css = styleBlockHtml(css);
        }
        $('head').append(css);
    }
}

/**
 * 动态注入 CSS/JS 资源到 documentElement（原 importResource）。
 * @param url 资源地址；含 "css" 走 link[rel=stylesheet]，否则走 script
 */
export function importResource(url: string): void {
    let el: HTMLElement;
    if (url.indexOf('css') >= 0) {
        const link = document.createElement('link');
        link.setAttribute('rel', 'stylesheet');
        link.href = url;
        el = link;
    } else {
        const script = document.createElement('script');
        script.setAttribute('type', 'text/javascript');
        script.src = url;
        el = script;
    }
    document.documentElement.appendChild(el);
}

/**
 * 平滑滚动到顶部（原 smoothScrollToTop）。
 * @param duration 动画时长，默认 500ms
 * @returns 滚动完成的 Promise
 */
export function smoothScrollToTop(duration: number = 500): Promise<void> {
    return new Promise<void>((resolve) => {
        const startTime = performance.now();
        const startY = window.pageYOffset;
        window.requestAnimationFrame(function step(now: number) {
            const elapsed = now - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const eased =
                progress < 0.5
                    ? progress * 4 * progress * progress
                    : 1 - Math.pow(progress * -2 + 2, 3) / 2;
            window.scrollTo(0, startY * (1 - eased));
            if (progress < 1) {
                window.requestAnimationFrame(step);
            } else {
                resolve();
            }
        });
    });
}

/**
 * 轮询探测器：每隔 intervalMs 检查 checkFn，命中或超时后回调（原 loopDetector）。
 * @param container       定时器句柄表（实例状态，由调用方传入）
 * @param checkFn         命中条件，返回 true 即完成
 * @param onSuccess       完成回调
 * @param intervalMs      轮询间隔，默认 20ms
 * @param timeoutMs       超时阈值，默认 10000ms
 * @param callOnTimeout   超时是否触发 onSuccess，默认 true
 */
export function loopDetector(
    container: Record<string, ReturnType<typeof setInterval>>,
    checkFn: () => boolean,
    onSuccess: () => void,
    intervalMs: number = 20,
    timeoutMs: number = 10000,
    callOnTimeout: boolean = true
): void {
    const token = String(Math.random());
    const startTime = new Date().getTime();
    const finish = (triggered: boolean) => {
        clearInterval(container[token]);
        if (triggered && onSuccess) {
            onSuccess();
        }
        delete container[token];
    };
    container[token] = setInterval(() => {
        const elapsed = new Date().getTime() - startTime;
        if (checkFn()) {
            finish(true);
        } else if (elapsed >= timeoutMs) {
            finish(callOnTimeout);
        }
    }, intervalMs);
}

/**
 * 已绑定委托的（容器 → 选择器集合）登记表。
 *
 * 同一容器 + 同一 targetSelector 的委托只允许存在一份：工具栏/弹窗每次重建都会
 * 再次调用 rightClick，若不去重，N 次打开后右键会触发 N 个处理器（doc/81 P1-09）。
 * WeakMap 不阻止容器被回收。
 */
const rightClickBound = new WeakMap<Element, Set<string>>();

/**
 * 委托式右键菜单：在 container 上监听 contextmenu，命中 targetSelector 才回调（原 rightClick）。
 * 幂等：同一容器 + 选择器重复调用只绑定一次。
 * @param container      容器选择器或 HTMLElement，无效时回退 document.body
 * @param targetSelector 命中目标选择器（必填）
 * @param handler        命中回调 (event, target)
 */
export function rightClick(
    container: string | HTMLElement,
    targetSelector: string,
    handler: (event: MouseEvent, target: Element) => void
): void {
    let el: Element | null = null;
    if (typeof container === 'string') {
        el = document.querySelector(container);
    } else if (container instanceof HTMLElement) {
        el = container;
    }
    if (!el) {
        clog.warn('rightClick(), 容器无效或未提供，将使用 document.body 进行全局委托。');
        el = document.body;
    }
    if (typeof targetSelector === 'string' && targetSelector.trim() !== '') {
        const boundSelectors = rightClickBound.get(el) ?? new Set<string>();
        if (boundSelectors.has(targetSelector)) {
            return;
        }
        boundSelectors.add(targetSelector);
        rightClickBound.set(el, boundSelectors);
        (el as HTMLElement).addEventListener('contextmenu', (event: MouseEvent) => {
            const target = (event.target as HTMLElement).closest(targetSelector);
            if (target) {
                handler(event, target);
            }
        });
    } else {
        clog.error('rightClick(), 必须提供有效的 targetSelector。');
    }
}

/**
 * 共享 DOMParser 实例：解析是无状态的，复用可省去每次调用创建解析器的开销。
 *
 * 预加载会对每张卡片解析一次整页 HTML，构造器开销虽小但次数多；
 * 惰性创建（不在模块顶层 new），避免测试环境没有 DOMParser 时导入即失败。
 */
let sharedHtmlParser: DOMParser | null = null;

/** 取得共享 DOMParser（首次调用时创建）。 */
function getHtmlParser(): DOMParser {
    sharedHtmlParser ??= new DOMParser();
    return sharedHtmlParser;
}

/**
 * 将 HTML 字符串解析为 jQuery 包装的文档（原 htmlTo$dom）。
 * @param html HTML 字符串
 * @returns $(DOMParser 解析的 Document)
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- jQuery object, $ is untyped global
export function htmlTo$dom(html: string): any {
    return $(getHtmlParser().parseFromString(html, 'text/html'));
}

/**
 * 判断元素是否隐藏（原 isHidden）：jQuery 或 DOM 元素，零尺寸或 display:none 视为隐藏。
 * @param el jQuery 对象或 HTMLElement
 * @returns 隐藏则 true
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- polymorphic: jQuery object or HTMLElement
export function isHidden(el: any): boolean {
    const node = el.jquery ? el[0] : el;
    return (
        !node ||
        (node.offsetWidth <= 0 && node.offsetHeight <= 0) ||
        window.getComputedStyle(node).display === 'none'
    );
}
