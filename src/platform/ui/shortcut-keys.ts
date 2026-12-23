/**
 * 快捷键键位解析与匹配（平台层纯函数，无 IO、无事件监听）。
 *
 * 职责：
 * - 把键盘事件规范化为稳定字符串（如 `Alt+F`、`ArrowLeft`），修饰键顺序固定；
 * - 把用户保存的键位字符串规范化，非法值返回空串；
 * - 判断一次按键是否命中某个键位。
 *
 * 规范化的作用：配置、录制、比较、冲突检测共用同一份文本表示，
 * 避免 `ctrl+f` / `Control+F` / `Ctrl+F` 被当成三个不同绑定。
 */

/** 快捷键录制态属性（全局 ESC/分发器据此让路给录制输入框）。 */
export const SHORTCUT_RECORDING_ATTR = 'data-shortcut-recording';

/** 需要让路的文本型 input type（空串等价 text；含方向键控件 range/日期时间）。 */
const TEXT_ENTRY_INPUT_TYPES: Record<string, true> = {
    '': true,
    text: true,
    search: true,
    email: true,
    url: true,
    tel: true,
    password: true,
    number: true,
    date: true,
    'datetime-local': true,
    month: true,
    week: true,
    time: true,
    range: true
};

/**
 * 判别跨 realm/iframe 的元素对象，避免 `instanceof HTMLElement` 在主世界事件上返回 false。
 */
function asElementLike(target: EventTarget | null): HTMLElement | null {
    if (!target || typeof target !== 'object') return null;
    const node = target as {
        nodeType?: unknown;
        tagName?: unknown;
        getAttribute?: unknown;
        closest?: unknown;
    };
    if (node.nodeType !== 1 || typeof node.tagName !== 'string') return null;
    if (typeof node.getAttribute !== 'function' || typeof node.closest !== 'function') return null;
    return target as HTMLElement;
}

/**
 * 解析键盘事件真实目标（穿透 Shadow DOM，取 composedPath 首项）。
 *
 * Shoelace 等组件内部 `<input>` 位于 ShadowRoot 内，`event.target` 会被重定向为
 * 宿主（如 `<sl-input>`），导致文本输入让路失效；取 `composedPath()[0]` 可命中真实控件。
 */
export function resolveEventTarget(event: {
    target: EventTarget | null;
    composedPath?: () => EventTarget[];
}): EventTarget | null {
    const path = typeof event.composedPath === 'function' ? event.composedPath() : null;
    return path && path.length > 0 ? path[0] : event.target;
}

/**
 * 事件目标是否为文本输入场景（此时快捷键应让路）。
 *
 * 关键区分：`<input type="checkbox">` 是列表勾选控件，鼠标点选后
 * `document.activeElement` 就是它；若把 INPUT 一律视为输入，勾选后
 * Ctrl+A、双击 ESC 等快捷键全部失效。因此只认文本型 input、
 * TEXTAREA、SELECT 与 contentEditable。
 * @param target 事件目标
 */
export function isTextEntryTarget(target: EventTarget | null): boolean {
    const element = asElementLike(target);
    if (!element) return false;
    const contentEditable = element.getAttribute('contenteditable');
    if (
        element.isContentEditable ||
        (contentEditable !== null && contentEditable !== 'false')
    ) {
        return true;
    }
    const tag = element.tagName.toUpperCase();
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
        return TEXT_ENTRY_INPUT_TYPES[(element as HTMLInputElement).type] === true;
    }
    return false;
}

/**
 * 快捷键分发/双击 ESC 共用的让路判断：文本输入或快捷键录制框内。
 * @param target 事件目标
 */
export function isShortcutTypingTarget(target: EventTarget | null): boolean {
    const element = asElementLike(target);
    if (!element) return false;
    if (element.closest(`[${SHORTCUT_RECORDING_ATTR}]`)) return true;
    return isTextEntryTarget(element);
}

/** 解析后的组合键结构。 */
export interface KeyChord {
    ctrl: boolean;
    alt: boolean;
    shift: boolean;
    meta: boolean;
    key: string;
}

/** 修饰键本身（单独按下不构成快捷键）。 */
const MODIFIER_KEYS: Record<string, true> = {
    Control: true,
    Alt: true,
    Shift: true,
    Meta: true,
    OS: true
};

/** 键名别名：事件键名 / 字符 → 稳定展示名。 */
const KEY_ALIASES: Record<string, string> = {
    ' ': 'Space',
    Spacebar: 'Space',
    '+': 'Plus'
};

/**
 * 规范化单个键名。
 *
 * 字母/数字优先用 `KeyboardEvent.code` 推导：macOS 上 `Option+L` 的 `key`
 * 是 `'¬'`、`Option+F` 是 `'ƒ'`，直接用 `key` 会录成符号且跨平台不一致；
 * `code` 恒为 `KeyL` / `Digit1`，与键盘布局无关。其余键保留 `key`。
 * @param key 事件 `KeyboardEvent.key` 或绑定串片段
 * @param code 事件 `KeyboardEvent.code`（可选；录制与匹配时传入）
 * @returns 规范化后的键名
 */
export function normalizeKeyName(key: string, code?: string): string {
    if (code) {
        const letter = /^Key([A-Z])$/.exec(code);
        if (letter) return letter[1];
        const digit = /^Digit([0-9])$/.exec(code);
        if (digit) return digit[1];
    }
    const alias = KEY_ALIASES[key];
    if (alias) return alias;
    if (key.length === 1) return /[a-z]/.test(key) ? key.toUpperCase() : key;
    return key;
}

/**
 * 是否修饰键本身。
 * @param key 事件 `KeyboardEvent.key`
 */
export function isModifierKey(key: string): boolean {
    return MODIFIER_KEYS[key] === true;
}

/**
 * 检查修饰键片段对应的标志位。
 * @param segment 已小写化的修饰键片段
 * @returns 命中的标志名；未命中返回 null
 */
function modifierFlag(segment: string): 'ctrl' | 'alt' | 'shift' | 'meta' | null {
    switch (segment) {
        case 'ctrl':
        case 'control':
            return 'ctrl';
        case 'alt':
        case 'option':
            return 'alt';
        case 'shift':
            return 'shift';
        case 'meta':
        case 'cmd':
        case 'command':
        case 'win':
            return 'meta';
        default:
            return null;
    }
}

/**
 * 把键盘事件规范化为键位字符串。
 *
 * 只按修饰键时返回空串（录制态应忽略这种中间状态）。
 * @param event 键盘事件（只读取按键与修饰键字段）
 * @returns 如 `Ctrl+Shift+F`、`Alt+\``、`ArrowLeft`
 */
export function formatShortcutFromEvent(event: {
    key: string;
    code?: string;
    ctrlKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
    metaKey: boolean;
}): string {
    if (!event.key || isModifierKey(event.key)) return '';
    const parts: string[] = [];
    if (event.ctrlKey) parts.push('Ctrl');
    if (event.altKey) parts.push('Alt');
    if (event.shiftKey) parts.push('Shift');
    if (event.metaKey) parts.push('Meta');
    parts.push(normalizeKeyName(event.key, event.code));
    return parts.join('+');
}

/**
 * 规范化键位字符串。
 *
 * 修饰键大小写与顺序统一；缺少主键、含未知片段、只有修饰键均视为非法，返回空串。
 * @param raw 用户/配置来源的键位字符串
 * @returns 规范化结果；非法时为空串
 */
export function normalizeShortcutString(raw: string | null | undefined): string {
    if (!raw) return '';
    const segments = raw
        .split('+')
        .map((segment) => segment.trim())
        .filter((segment) => segment.length > 0);
    if (segments.length === 0) return '';
    const keySegment = segments.pop()!;
    if (isModifierKey(keySegment)) return '';
    const flags = new Set<'ctrl' | 'alt' | 'shift' | 'meta'>();
    for (const segment of segments) {
        const flag = modifierFlag(segment.toLowerCase());
        if (!flag) return '';
        flags.add(flag);
    }
    const parts: string[] = [];
    if (flags.has('ctrl')) parts.push('Ctrl');
    if (flags.has('alt')) parts.push('Alt');
    if (flags.has('shift')) parts.push('Shift');
    if (flags.has('meta')) parts.push('Meta');
    parts.push(normalizeKeyName(keySegment));
    return parts.join('+');
}

/**
 * 解析规范化键位字符串。
 * @param binding 键位字符串（内部会再规范化一次）
 * @returns 组合键结构；非法时返回 null
 */
export function parseShortcut(binding: string): KeyChord | null {
    const normalized = normalizeShortcutString(binding);
    if (!normalized) return null;
    const segments = normalized.split('+');
    const key = segments.pop()!;
    const chord: KeyChord = { ctrl: false, alt: false, shift: false, meta: false, key };
    for (const segment of segments) {
        if (segment === 'Ctrl') chord.ctrl = true;
        else if (segment === 'Alt') chord.alt = true;
        else if (segment === 'Shift') chord.shift = true;
        else if (segment === 'Meta') chord.meta = true;
        else return null;
    }
    return chord;
}

/**
 * 判断键盘事件是否命中键位。
 *
 * 修饰键按「完全相等」比较：绑定 `Alt+F` 时，按下 `Ctrl+Alt+F` 不会命中，
 * 避免组合键互相误触。
 * @param binding 键位字符串
 * @param event 键盘事件
 */
export function shortcutMatchesEvent(
    binding: string,
    event: {
        key: string;
        code?: string;
        ctrlKey: boolean;
        altKey: boolean;
        shiftKey: boolean;
        metaKey: boolean;
    }
): boolean {
    const chord = parseShortcut(binding);
    if (!chord) return false;
    if (
        chord.ctrl !== event.ctrlKey ||
        chord.alt !== event.altKey ||
        chord.shift !== event.shiftKey ||
        chord.meta !== event.metaKey
    ) {
        return false;
    }
    return chord.key === normalizeKeyName(event.key, event.code);
}

/**
 * 校验并复制配置中的键位表。
 *
 * 仅接受 `Record<string, string>` 形态；非字符串值丢弃，键位统一规范化。
 * 空串保留（表示该动作被显式禁用）。
 * @param raw 设置中的原始值
 * @returns 规范化后的键位表
 */
export function sanitizeShortcutBindings(raw: unknown): Record<string, string> {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const bindings: Record<string, string> = {};
    for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
        if (typeof value !== 'string') continue;
        bindings[id] = normalizeShortcutString(value);
    }
    return bindings;
}