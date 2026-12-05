/**
 * 启动序列 · 图片查看器（P2 从 `main.tsx` 提取）。
 *
 * 原实现是 `main.tsx` 里的 IIFE，把 `window.showImageViewer` 挂到全局。
 * 逻辑逐字保留（含 `resetOverflow` 的 10ms 延迟与临时容器判定），只把
 * 样式注入改为显式参数，便于组合根控制注入时机。
 */
import { jsxToString } from '@platform/ui/jsx-to-string';
import { VIEWER_CONFIG } from '@platform/ui/viewer';
import { TemporaryImageContainer } from '@components/image-preview/temporary-image-container';

/**
 * 初始化图片查看器并挂载 `window.showImageViewer`。
 *
 * @param injectViewerCss 注入查看器样式表的回调（由组合根传入，保持原注入顺序）
 */
export function setupImageViewer(injectViewerCss: () => void): void {
    /** layer 遮罩存在时锁定页面滚动（原 `resetOverflow`）。 */
    function resetOverflow(delay = 10): void {
        setTimeout(() => {
            const shadeCount = document.querySelectorAll('.layui-layer-shade').length;
            document.documentElement.style.overflow = shadeCount > 0 ? 'hidden' : '';
        }, delay);
    }

    injectViewerCss();

    window.showImageViewer = function (src: string | Element, alt: string = ''): void {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- jQuery object from untyped $
        let container: any;
        let isTemporary = false;
        if (typeof src == 'string' || src instanceof String) {
            container = $(
                jsxToString(<TemporaryImageContainer src={String(src)} alt={alt} />)
            ).appendTo('body');
            isTemporary = true;
        } else {
            container = $(src);
        }
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Viewer.js instance, untyped global
        const viewerRef: { current: any } = { current: null };
        const viewerOptions = VIEWER_CONFIG({
            container,
            isTemporary,
            resetOverflow,
            viewerRef
        });
        viewerRef.current = new Viewer(container[0], viewerOptions as unknown as Viewer.Options);
        viewerRef.current.show();
    };
}