/**
 * SettingColorRow —— 数值 + 颜色组合设置行。
 *
 * 用于「分类标签|高亮演员-边框样式」：边框宽度（Shoelace 数字框）+ 原生颜色
 * 选择器 + 实时预览标签（jQuery 依 highlightedTagNumber/Color 更新其 border）。
 * 颜色选择器保留原生 `<input type="color">`：不需要额外 Shoelace 组件，且系统
 * 取色器体验更直接。
 */

import { SettingInput } from '@components/setting/setting-input';
import { SettingRow } from '@components/setting/setting-row';

/** SettingColorRow 的属性。 */
export interface SettingColorRowProps {
    /** 数值输入框 id（边框宽度）。 */
    numberId: string;
    /** 颜色选择器 id（边框颜色）。 */
    colorId: string;
    /** 预览标签 id（jQuery 动态更新 border）。 */
    labelId: string;
    /** 行标签文案。 */
    label: string;
    /** 附加在 .setting-item 上的类（如 do-hide）。 */
    className?: string;
}

/**
 * 渲染数值 + 颜色组合设置行。
 * @returns SettingRow 包裹的 flex 组合控件 JSX。
 */
export function SettingColorRow({ numberId, colorId, labelId, label, className }: SettingColorRowProps) {
    return (
        <SettingRow label={label} className={className}>
            <div className="jhs-set-color-row">
                <SettingInput id={numberId} type="number" />
                <input id={colorId} type="color" className="jhs-set-color-picker" />
                <span id={labelId} className="jhs-set-color-preview">
                    示例标签
                </span>
            </div>
        </SettingRow>
    );
}