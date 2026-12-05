/**
 * 启动序列 · 日志控制台与全局异常捕获（P2 从 `main.tsx` 提取）。
 *
 * 原实现是 `main.tsx` 里的 async IIFE：
 *   1. 注入日志样式；
 *   2. 优先复用父窗口（iframe 场景）的 `clog`，否则新建；
 *   3. 注册 `error` / `unhandledrejection` 全局捕获（含播放失败、fc2ppvdb 1005 的
 *      已知噪音过滤）；
 *   4. `mousedown` 时按目标是否落在日志/遮罩/loading 上切换层级。
 *
 * 逻辑逐字保留；只把 `injectLoggerCss` 改为参数，避免 `bootstrap` 内部循环依赖
 * CSS 模块。
 */
import { Logger } from '@platform/ui/log/logger';
import { show } from '@platform/ui/toast';

/**
 * 初始化日志控制台并注册全局异常捕获。
 *
 * @param injectLoggerCss 注入日志样式表的回调（由组合根传入，保持原注入顺序）
 */
export async function setupLogger(injectLoggerCss: () => void): Promise<void> {
    injectLoggerCss();

    try {
        if (unsafeWindow.parent.clog && typeof unsafeWindow.parent.clog.log == 'function') {
            window.clog = unsafeWindow.parent.clog;
        } else {
            window.clog = new Logger();
        }
    } catch (err) {
        console.error('创建日志控制台出现异常', err);
        window.clog = new Logger();
    }

    (function registerGlobalErrorHandlers(): void {
        const logger = window.clog || console;
        window.addEventListener('error', function (event) {
            const filename = event.filename;
            const message = event.message;
            if (!filename.includes('javdb')) {
                logger.error(`[全局 Error 异常捕获] ${message} 来源: ${filename}`);
            }
        });
        window.addEventListener('unhandledrejection', function (event) {
            const reason = event.reason;
            const reasonMessage = (reason == null ? undefined : reason.message) ?? '';
            if (reasonMessage.includes('play()')) {
                return;
            }
            if (reasonMessage.includes('The element has no supported sources')) {
                show.error('播放失败, 请检查是否已对节点分流?');
                logger.error('播放失败, 请检查是否已对节点分流?');
                return;
            }
            if (
                reasonMessage.includes('<span>1005</span>') &&
                reasonMessage.includes('fc2ppvdb')
            ) {
                return;
            }
            const logMessage = `[全局 Promise 异常捕获] ${reason.message || reason}`;
            logger.error(logMessage, reason);
            event.preventDefault();
        });
    })();

    document.addEventListener('mousedown', (event) => {
        const clog = window.clog;
        if (!clog.isInitialized || !clog.container) {
            return;
        }
        const target = event.target as HTMLElement;
        const loggerSelectors = [
            '.console-logger-container',
            '.layui-layer-shade',
            '.loading-container'
        ].join(',');
        if (target.closest(loggerSelectors)) {
            clog.highZIndex();
        } else {
            clog.lowZIndex();
        }
    });
}