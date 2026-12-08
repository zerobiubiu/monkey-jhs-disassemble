/**
 * SettingInput —— 设置项输入框（Shoelace `<sl-input>`）。
 *
 * 宽度由控件类型决定（数字 112px / 文本 280px），统一走 `.jhs-set-control`
 * 修饰类；密码框启用 Shoelace 原生 `password-toggle` 眼睛按钮。
 * id 供 jQuery 与 setting-control-io 读写绑定。
 */

import type { CSSProperties } from 'react';

/** Shoelace 支持的输入类型。 */
type SlInputType = 'email' | 'number' | 'password' | 'search' | 'tel' | 'text' | 'url';

/** SettingInput 的属性。 */
export interface SettingInputProps {
    /** 元素 id（jQuery 事件/取值绑定依赖）。 */
    id: string;
    /** input 类型，默认 text。 */
    type?: SlInputType;
    /** 占位文案。 */
    placeholder?: string;
    /** 是否只读（配合 readonly 样式）。 */
    readOnly?: boolean;
    /** min/max/step 等数值约束。 */
    min?: string;
    max?: string;
    step?: string;
    /** 额外类名（如 `input--flex` 占满宽度）。 */
    className?: string;
    /** 内联样式覆盖（仅动态值）。 */
    style?: CSSProperties;
}

/** 按类型决定控件宽度档位。 */
function widthClass(type: SlInputType): string {
    if (type === 'number') return 'jhs-set-control--number';
    if (type === 'password') return 'jhs-set-control--secret';
    return 'jhs-set-control--text';
}

/**
 * 渲染设置项输入框。
 * @returns `<sl-input>` JSX。
 */
export function SettingInput({
    id,
    type = 'text',
    placeholder,
    readOnly,
    min,
    max,
    step,
    className,
    style
}: SettingInputProps) {
    return (
        <sl-input
            id={id}
            className={`jhs-set-control ${widthClass(type)}${className ? ' ' + className : ''}`}
            type={type}
            size="small"
            placeholder={placeholder}
            readonly={readOnly}
            min={min}
            max={max}
            step={step}
            password-toggle={type === 'password'}
            autocomplete="off"
            style={style}
        />
    );
}