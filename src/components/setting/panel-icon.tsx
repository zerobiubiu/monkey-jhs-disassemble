/**
 * PanelIcon —— 设置侧栏 16×16 极简线性图标。
 *
 * 全部为内联单色 SVG（`stroke="currentColor"`，不依赖 `<sl-icon>` 与任何外网
 * 图标包），随按钮文字颜色继承当前态。13 个面板各一枚。
 */

/** 图标名（与面板 id 去 `-panel` 后缀一一对应）。 */
export type PanelIconName =
    | 'backup'
    | 'base'
    | 'filter'
    | 'domain'
    | 'cache'
    | 'list'
    | 'preload'
    | 'shortcut'
    | 'favSync'
    | 'missav'
    | 'opSync'
    | 'batchTasks'
    | 'diagnostics';

/** 每个图标的路径定义（24×24 坐标系，统一 stroke 风格）。 */
const ICON_PATHS: Record<PanelIconName, ReadonlyArray<string>> = {
    backup: ['M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Z', 'M4 7v10c0 1.7 3.6 3 8 3s8-1.3 8-3V7'],
    base: ['M4 7h16', 'M4 12h16', 'M4 17h16', 'M9 7a2 2 0 1 0 0 .01', 'M14 12a2 2 0 1 0 0 .01', 'M8 17a2 2 0 1 0 0 .01'],
    filter: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z', 'm5.6 5.6 12.8 12.8'],
    domain: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z', 'M3 12h18', 'M12 3c2.4 2.6 3.6 5.6 3.6 9s-1.2 6.4-3.6 9c-2.4-2.6-3.6-5.6-3.6-9S9.6 5.6 12 3Z'],
    cache: ['m12 3 9 5-9 5-9-5 9-5Z', 'm3 13 9 5 9-5'],
    list: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4 6h.01', 'M4 12h.01', 'M4 18h.01'],
    preload: ['M13 2 4 14h6l-1 8 9-12h-6l1-8Z'],
    shortcut: ['M3 6h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z', 'M7 10h.01', 'M11 10h.01', 'M15 10h.01', 'M7 14h10'],
    favSync: ['M20 12a8 8 0 1 1-2.3-5.7', 'M20 4v4h-4'],
    missav: ['M3 5h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z', 'M8 21h8', 'M12 17v4'],
    opSync: ['M3 12h4l3 8 4-16 3 8h4'],
    batchTasks: ['M5 4h14a1 1 0 0 1 1 1v4H4V5a1 1 0 0 1 1-1Z', 'M4 11h16v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8Z', 'M8 7h.01', 'M8 15h8'],
    diagnostics: ['M4 19V5', 'M4 19h16', 'm7 15 4-4 3 3 5-6']
};

/** PanelIcon 的属性。 */
export interface PanelIconProps {
    /** 图标名。 */
    name: PanelIconName;
}

/**
 * 渲染侧栏图标。
 * @param props.name 图标名
 * @returns 16×16 内联 SVG（装饰性，读屏由按钮文字承担）
 */
export function PanelIcon({ name }: PanelIconProps) {
    return (
        <svg
            className="jhs-set-nav-icon"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            focusable="false"
            dangerouslySetInnerHTML={{
                __html: ICON_PATHS[name].map((d) => `<path d="${d}"/>`).join('')
            }}
        />
    );
}