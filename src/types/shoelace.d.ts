/**
 * Shoelace 自定义元素（Web Components）的 JSX 类型声明。
 *
 * 仅声明本工程按需引用的 8 个组件（switch/input/select/option/textarea/
 * button/badge/tooltip），属性按 Shoelace 2.20 的公开 API 精确收窄，零 `any`。
 *
 * 这些标签由 `src/platform/ui/shoelace-setup.ts` 在运行时注册为自定义元素；
 * 类型层面挂到 `react` 模块的 `JSX.IntrinsicElements`（React 19 的 JSX 命名空间
 * 位于 React 命名空间内），与官方 `@shoelace-style/react` 的声明方式同构。
 */
import type { CSSProperties, ReactNode } from 'react';

/** 全部 sl-* 组件共有的基础属性（DOM 属性 + 样式 + 子节点）。 */
interface SlBaseAttributes {
    /** 元素 id（jQuery 事件绑定与表单读写依赖）。 */
    id?: string;
    /** 表单字段名。 */
    name?: string;
    /** 尺寸档位。 */
    size?: 'small' | 'medium' | 'large';
    /** 是否禁用。 */
    disabled?: boolean;
    /** 是否必填。 */
    required?: boolean;
    /** 元素类名（jsxToString 会转成 class）。 */
    className?: string;
    /** 内联样式（仅动态值使用，静态布局一律走 CSS 类）。 */
    style?: CSSProperties;
    /** 子节点。 */
    children?: ReactNode;
    /** 可访问名称。 */
    'aria-label'?: string;
    /** 可访问名称引用。 */
    'aria-labelledby'?: string;
    /** 值变化时触发 `sl-change`（默认已开启）。 */
    'aria-describedby'?: string;
    /** 制表符顺序。 */
    tabIndex?: number;
}

/** `<sl-switch>` 属性。 */
interface SlSwitchAttributes extends SlBaseAttributes {
    /** 是否选中。 */
    checked?: boolean;
    /** 开关打开时的辅助文本。 */
    'help-text'?: string;
}

/** `<sl-input>` 属性。 */
interface SlInputAttributes extends SlBaseAttributes {
    /** 输入类型。 */
    type?: 'email' | 'number' | 'password' | 'search' | 'tel' | 'text' | 'url';
    /** 当前值。 */
    value?: string;
    /** 占位提示。 */
    placeholder?: string;
    /** 是否只读。 */
    readonly?: boolean;
    /** 数值下限（number 类型）。 */
    min?: string | number;
    /** 数值上限（number 类型）。 */
    max?: string | number;
    /** 数值步长（number 类型）。 */
    step?: string | number;
    /** 清空按钮。 */
    clearable?: boolean;
    /** 密码显隐切换按钮。 */
    'password-toggle'?: boolean;
    /** 浏览器自动填充策略。 */
    autocomplete?: string;
    /** 前置插槽。 */
    'aria-invalid'?: 'true' | 'false';
}

/** `<sl-select>` 属性。 */
interface SlSelectAttributes extends SlBaseAttributes {
    /** 当前值（始终为字符串）。 */
    value?: string;
    /** 未选中时的占位提示。 */
    placeholder?: string;
    /** 下拉面板使用 fixed 定位，避免被滚动容器裁剪。 */
    hoist?: boolean;
    /** 清空按钮。 */
    clearable?: boolean;
    /** 预拼接 option HTML（jsxToString 原样注入）。 */
    dangerouslySetInnerHTML?: { __html: string };
}

/** `<sl-option>` 属性。 */
interface SlOptionAttributes {
    /** 选项值（Shoelace 强制为字符串）。 */
    value?: string;
    /** 是否禁用。 */
    disabled?: boolean;
    /** 子节点。 */
    children?: ReactNode;
}

/** `<sl-textarea>` 属性。 */
interface SlTextareaAttributes extends SlBaseAttributes {
    /** 当前值。 */
    value?: string;
    /** 占位提示。 */
    placeholder?: string;
    /** 是否只读。 */
    readonly?: boolean;
    /** 行数。 */
    rows?: number;
    /** 尺寸调整方式。 */
    resize?: 'none' | 'vertical' | 'auto';
}

/** `<sl-button>` 属性。 */
interface SlButtonAttributes extends SlBaseAttributes {
    /** 视觉变体。 */
    variant?: 'default' | 'primary' | 'success' | 'neutral' | 'warning' | 'danger' | 'text';
    /** 外框样式。 */
    outline?: boolean;
    /** 胶囊样式。 */
    pill?: boolean;
    /** 原生按钮类型。 */
    type?: 'button' | 'submit' | 'reset';
    /** 链接按钮地址。 */
    href?: string;
    /** 加载态。 */
    loading?: boolean;
}

/** `<sl-badge>` 属性。 */
interface SlBadgeAttributes extends SlBaseAttributes {
    /** 语义变体。 */
    variant?: 'primary' | 'success' | 'neutral' | 'warning' | 'danger';
    /** 胶囊样式。 */
    pill?: boolean;
}

/** `<sl-tooltip>` 属性。 */
interface SlTooltipAttributes {
    /** 提示文案。 */
    content?: string;
    /** 弹出位置。 */
    placement?: 'top' | 'top-start' | 'top-end' | 'bottom' | 'bottom-start' | 'bottom-end' | 'left' | 'left-start' | 'left-end' | 'right' | 'right-start' | 'right-end';
    /** 使用 fixed 定位，避免被滚动容器裁剪。 */
    hoist?: boolean;
    /** 与目标的距离。 */
    distance?: number;
    /** 是否禁用。 */
    disabled?: boolean;
    /** 子节点（被包裹的目标元素）。 */
    children?: ReactNode;
    /** 元素类名。 */
    className?: string;
}

declare module 'react' {
    namespace JSX {
        interface IntrinsicElements {
            /** 开关。 */
            'sl-switch': SlSwitchAttributes;
            /** 单行输入。 */
            'sl-input': SlInputAttributes;
            /** 下拉选择。 */
            'sl-select': SlSelectAttributes;
            /** 下拉选项。 */
            'sl-option': SlOptionAttributes;
            /** 多行输入。 */
            'sl-textarea': SlTextareaAttributes;
            /** 按钮。 */
            'sl-button': SlButtonAttributes;
            /** 徽标。 */
            'sl-badge': SlBadgeAttributes;
            /** 悬浮提示。 */
            'sl-tooltip': SlTooltipAttributes;
        }
    }
}