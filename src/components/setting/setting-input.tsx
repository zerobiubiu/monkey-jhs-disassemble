/**
 * SettingInput —— 设置项输入框（原生 `<input>`）。
 *
 * 宽度由控件类型决定（数字 112px / 文本与密码 280px），统一走 `.jhs-set-control`
 * 修饰类；密码框附带轻量的显隐切换按钮（由 `setting-shell.ts` 委托点击）。
 * id 供 jQuery 与 setting-control-io 读写绑定。
 */

import type { CSSProperties } from 'react';

/** 支持的输入类型。 */
type NativeInputType = 'email' | 'number' | 'password' | 'search' | 'tel' | 'text' | 'url';

/** SettingInput 的属性。 */
export interface SettingInputProps {
    /** 元素 id（jQuery 事件/取值绑定依赖）。 */
    id: string;
    /** input 类型，默认 text。 */
    type?: NativeInputType;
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
function widthClass(type: NativeInputType): string {
    if (type === 'number') return 'jhs-set-control--number';
    if (type === 'password') return 'jhs-set-control--secret';
    return 'jhs-set-control--text';
}

/** 渲染密码显隐切换图标（内联 SVG，无外部依赖）。 */
function EyeIcon() {
    return (
        <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            focusable="false"
        >
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" />
            <circle cx="12" cy="12" r="3" />
        </svg>
    );
}

/**
 * 渲染设置项输入框。
 * @returns 原生 `<input>` JSX（密码类型外包切换按钮容器）。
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
    const input = (
        <input
            id={id}
            className={`jhs-set-control ${widthClass(type)}${className ? ' ' + className : ''}`}
            type={type}
            placeholder={placeholder}
            readOnly={readOnly}
            min={min}
            max={max}
            step={step}
            autoComplete="off"
            style={style}
        />
    );
    if (type !== 'password') return input;
    return (
        <div className="jhs-set-password-wrap">
            {input}
            <button
                type="button"
                className="jhs-set-password-toggle"
                data-toggle-password={id}
                aria-label="显示密码"
                aria-pressed="false"
                title="显示或隐藏密码"
            >
                <EyeIcon />
            </button>
        </div>
    );
}