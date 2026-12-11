/**
 * 加载全部路径的性能标记。
 *
 * 同时写两层：
 * - `performance.mark('jhs-load-all:<phase>')`：DevTools Performance 可见；
 * - `unsafeWindow.__JHS_LOADALL_MARKS__`：Tampermonkey 沙箱的 Performance
 *   Timeline 与页面上下文可能隔离，click probe 通过这个数组仍能读到阶段时间。
 *
 * 只记录时间，不改变 DOM/网络/排序行为。
 */

interface LoadAllMark {
    /** 阶段名，如 `page-5:append-start`。 */
    name: string;
    /** 页面 Performance Timeline 的绝对时间（ms）。 */
    t: number;
}

type MarkWindow = Window & { __JHS_LOADALL_MARKS__?: LoadAllMark[] };

/** 当前页面 window；沙箱中优先 unsafeWindow。 */
function pageWindow(): MarkWindow {
    return (typeof unsafeWindow !== 'undefined' ? unsafeWindow : window) as MarkWindow;
}

/**
 * 写一个 load-all 阶段 mark。
 * @param phase 阶段名；建议包含页码，如 `page-5:append-start`
 */
export function markLoadAll(phase: string): void {
    const name = `jhs-load-all:${phase}`;
    try {
        if (typeof performance !== 'undefined' && typeof performance.mark === 'function') {
            performance.mark(name);
        }
    } catch {
        /* 隐私模式/测试环境不支持 Performance API 时忽略 */
    }
    try {
        const target = pageWindow();
        const marks = (target.__JHS_LOADALL_MARKS__ ||= []);
        marks.push({
            name: phase,
            t: target.performance.now()
        });
        if (marks.length > 5000) {
            marks.splice(0, marks.length - 5000);
        }
    } catch {
        /* 页面被关闭/权限受限时忽略；performance.mark 仍可能可用 */
    }
}
