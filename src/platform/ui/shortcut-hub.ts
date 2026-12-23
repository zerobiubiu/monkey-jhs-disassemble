/**
 * 快捷键分发中心（平台层）。
 *
 * 职责：
 * - 登记动作、保存当前键位配置，并预编译键位索引（O(1) 查表，避免每次按键重复解析）；
 * - 在 `window`（及沙箱隔离下的 `unsafeWindow`）捕获阶段最早分发 `keydown` / `keyup`；
 * - 代理沙箱与主世界 `EventTarget.prototype.addEventListener` / `removeEventListener`：
 *   对后续注册在 `window` / `document` 上的 `keydown` / `keyup` 钩子进行透明包装，
 *   一旦某次按键事件已被本中心消费，代理直接短路，不再交给后续钩子；
 *   未命中/不可用/Escape/文本输入/录制态全部原样放行。
 *
 * 匹配语义：
 * - 修饰键完全相等才算命中（`Alt+F` 不会被 `Ctrl+Alt+F` 触发）；
 * - 忽略长按重复（`event.repeat`）与输入法组合中的按键；
 * - 焦点在文本型 input/textarea/select/contentEditable 或快捷键录制输入框内时不响应；
 * - 穿透 Shadow DOM 取真实目标（`event.composedPath()[0]`）；
 * - 同一键位绑定多个动作时，按注册顺序取第一个当前可用的动作；
 * - 已消费 `keydown` 的对应 `keyup`（非 Escape）同步拦截，防止对端 `keyup` 钩子二次触发。
 *
 * 边界：
 * - 浏览器进程级快捷键（如 `Ctrl+W`/`Ctrl+T`/`Ctrl+N`、扩展 `chrome.commands`、
 *   OS 全局热键）不进入页面事件流，网页无法拦截；
 * - 本脚本注入前已注册且未暴露引用的匿名监听器无法枚举移除，配合 `document-start`
 *   尽早抢占注册顺序与钩子代理即可压制绝大多数页面及第三方脚本。
 */

import {
    formatShortcutFromEvent,
    isShortcutTypingTarget,
    normalizeShortcutString,
    resolveEventTarget,
    sanitizeShortcutBindings
} from '@platform/ui/shortcut-keys';

/** 一个可绑定快捷键的动作。 */
export interface ShortcutAction {
    /** 稳定动作 id。 */
    id: string;
    /** 展示名（执行失败日志用）。 */
    label: string;
    /** 默认键位。 */
    defaultKeys: string;
    /** 当前页面是否可执行；缺省恒可执行。 */
    available?: () => boolean;
    /** 动作实现。 */
    run: () => void | Promise<void>;
}

/** 当前键位配置。 */
export interface ShortcutConfig {
    /** 总开关。 */
    enabled: boolean;
    /** 动作 id → 键位；空串表示该动作被显式禁用，未出现的 id 使用默认键位。 */
    bindings: Record<string, string>;
}

/** 代理需要拦截的事件类型（只介入键盘按下/抬起，其余 0 开销透传）。 */
const HOOKED_KEY_EVENTS: ReadonlySet<string> = new Set(['keydown', 'keyup']);

type NativeAddEventListener = EventTarget['addEventListener'];
type NativeRemoveEventListener = EventTarget['removeEventListener'];

interface PatchedPrototypeRecord {
    proto: EventTarget;
    originalAdd: NativeAddEventListener;
    originalRemove: NativeRemoveEventListener;
    wrappedAdd: NativeAddEventListener;
    wrappedRemove: NativeRemoveEventListener;
}

/** 读取主世界 window（Tampermonkey 沙箱下为 `unsafeWindow`，否则等同 `window`）。 */
function getMainWorldWindow(): (Window & typeof globalThis) | null {
    try {
        if (typeof unsafeWindow !== 'undefined' && unsafeWindow) {
            return unsafeWindow as unknown as Window & typeof globalThis;
        }
    } catch {
        // 严格沙箱下访问 unsafeWindow 失败时忽略
    }
    return null;
}

/** 按 DOM 规范提取捕获标志。 */
function isCaptureOption(options?: boolean | AddEventListenerOptions): boolean {
    return typeof options === 'boolean' ? options : Boolean(options?.capture);
}

/** 生成监听器代理缓存键（同一对象按 事件名 + 捕获阶段 区分，匹配 DOM 规范去重）。 */
function listenerSlotKey(type: string, capture: boolean): string {
    return `${type}:${capture ? 1 : 0}`;
}

/** 统一调用函数型或 `EventListenerObject` 监听器。 */
function invokeListener(
    listener: EventListenerOrEventListenerObject,
    thisArg: unknown,
    event: Event
): void {
    if (typeof listener === 'function') {
        listener.call(thisArg, event);
    } else if (typeof listener.handleEvent === 'function') {
        listener.handleEvent(event);
    }
}

/** 判别是否属于 Escape 按键（永不拦截，保障弹层/查看器/录制取消契约）。 */
function isEscapeEvent(event: KeyboardEvent): boolean {
    return event.key === 'Escape' || event.key === 'Esc';
}

/** 生成 `keydown` / `keyup` 配对键（优先物理键位 `code`，避免松键先后不同导致漏配）。 */
function consumedKeyToken(event: KeyboardEvent): string {
    return event.code || event.key;
}

/** 收集允许挂载代理的全局事件目标（`window`/`document` 及其主世界对应实例）。 */
function collectGlobalTargets(): Set<EventTarget> {
    const targets = new Set<EventTarget>();
    if (typeof window !== 'undefined') targets.add(window);
    if (typeof document !== 'undefined') targets.add(document);
    const mainWin = getMainWorldWindow();
    if (mainWin) {
        targets.add(mainWin);
        try {
            if (mainWin.document) targets.add(mainWin.document);
        } catch {
            // 跨域或受限文档忽略
        }
    }
    return targets;
}

/** 收集需挂载早期捕获监听的窗口目标（隔离世界与主世界同源时去重为 1 个）。 */
function collectWindowTargets(): Window[] {
    const windows: Window[] = [];
    if (typeof window !== 'undefined') windows.push(window);
    const mainWin = getMainWorldWindow();
    if (mainWin && mainWin !== window) windows.push(mainWin);
    return windows;
}

/** 收集需代理的 `EventTarget.prototype`（沙箱与主世界不同引用时各代理一份）。 */
function collectEventTargetPrototypes(): EventTarget[] {
    const protos: EventTarget[] = [];
    if (typeof EventTarget !== 'undefined' && EventTarget.prototype) {
        protos.push(EventTarget.prototype);
    }
    const mainWin = getMainWorldWindow();
    try {
        const mainProto = mainWin?.EventTarget?.prototype;
        if (mainProto && !protos.includes(mainProto)) {
            protos.push(mainProto);
        }
    } catch {
        // 严格隔离或 Xray 访问受限时仅代理当前世界
    }
    return protos;
}

/** 快捷键分发中心（单例）。 */
class ShortcutHub {
    /** 已登记动作（Map 保留注册顺序，决定冲突时的优先方）。 */
    private actions = new Map<string, ShortcutAction>();
    /** 预编译索引：规范化键位串 → 按注册顺序排列的候选动作列表（O(1) 匹配）。 */
    private compiledIndex = new Map<string, ShortcutAction[]>();
    /** 当前配置。 */
    private config: ShortcutConfig = { enabled: true, bindings: {} };
    /** 已挂载捕获监听的窗口列表（用于幂等挂载与完整卸载）。 */
    private mountedWindows: Window[] = [];
    /** 是否已挂载失焦/可见性清理监听。 */
    private blurCleanupMounted = false;
    /** 已安装的 `EventTarget.prototype` 代理记录（支持完整还原）。 */
    private patchedPrototypes: PatchedPrototypeRecord[] = [];
    /** 已安装代理的原型集合（防止重复包装递归）。 */
    private patchedProtoSet = new WeakSet<EventTarget>();
    /** 已被本中心消费的键盘事件对象集合（供钩子代理在任意顺序下短路）。 */
    private consumedEvents = new WeakSet<Event>();
    /** 已被消费 `keydown`、等待对应 `keyup` 一并拦截的按键标识。 */
    private consumedKeyCodes = new Set<string>();
    /** 原始监听器 → (目标 → 槽位 → 代理包装)，确保 `removeEventListener` 与去重语义完全透明。 */
    private proxyCache = new WeakMap<
        EventListenerOrEventListenerObject,
        WeakMap<EventTarget, Map<string, EventListener>>
    >();

    /** 全局 keydown 处理（捕获阶段，最先命中）。 */
    private readonly onKeydown = (event: Event): void => {
        this.dispatch(event as KeyboardEvent);
    };

    /** 全局 keyup 处理（捕获阶段，拦截已消费快捷键的抬起事件，绝不触碰 Escape）。 */
    private readonly onKeyup = (event: Event): void => {
        const keyEvent = event as KeyboardEvent;
        if (isEscapeEvent(keyEvent)) return;
        const token = consumedKeyToken(keyEvent);
        if (!token || !this.consumedKeyCodes.delete(token)) return;
        this.consumedEvents.add(keyEvent);
        keyEvent.preventDefault();
        keyEvent.stopImmediatePropagation();
    };

    /** 失焦或切后台时清空挂起的 keyup 令牌，避免回来后误吞一次松键。 */
    private readonly clearConsumedKeys = (): void => {
        this.consumedKeyCodes.clear();
    };

    /** 判断事件是否已被本中心拦截（供外部监听器代理与测试使用）。 */
    isInterceptedEvent(event: Event): boolean {
        return this.consumedEvents.has(event);
    }

    /**
     * 登记动作；同 id 覆盖（便于插件刷新时重注册），并立即重建预编译索引。
     * @param action 动作定义
     */
    register(action: ShortcutAction): void {
        this.actions.set(action.id, action);
        this.rebuildIndex();
    }

    /**
     * 更新配置。键位表先经规范化，非法值丢弃，并立即重建预编译索引。
     * @param config 新配置
     */
    configure(config: ShortcutConfig): void {
        this.config = {
            enabled: config.enabled,
            bindings: sanitizeShortcutBindings(config.bindings)
        };
        this.rebuildIndex();
    }

    /**
     * 读取某动作当前生效的键位。
     * @param id 动作 id
     * @returns 规范化键位；空串表示不响应
     */
    effectiveKeys(id: string): string {
        const action = this.actions.get(id);
        if (!action) return '';
        const stored = this.config.bindings[id];
        if (stored === '') return '';
        if (stored === undefined) return normalizeShortcutString(action.defaultKeys);
        return stored;
    }

    /**
     * 安装 `EventTarget.prototype.addEventListener` 键盘钩子代理（幂等）。
     *
     * 只代理全局目标（`window`/`document` 及其主世界对应实例）的 `keydown`/`keyup`：
     * - 命中本中心已消费事件时直接短路，阻断后续钩子；
     * - 未命中/Escape/文本输入/录制态全部透传给原监听器；
     * - 保持 `removeEventListener`、`once`、`signal`、`passive` 与 `EventListenerObject` 语义不变。
     */
    installHooks(): void {
        const globalTargets = collectGlobalTargets();
        for (const proto of collectEventTargetPrototypes()) {
            if (this.patchedProtoSet.has(proto)) continue;
            const originalAdd = proto.addEventListener;
            const originalRemove = proto.removeEventListener;
            if (typeof originalAdd !== 'function' || typeof originalRemove !== 'function') continue;
            // eslint-disable-next-line @typescript-eslint/no-this-alias -- 代理函数需同时引用 hub 实例与动态 this
            const hub = this;

            const wrappedAdd: NativeAddEventListener = function (
                this: EventTarget,
                type: string,
                listener: EventListenerOrEventListenerObject | null,
                options?: boolean | AddEventListenerOptions
            ): void {
                if (
                    !listener ||
                    !HOOKED_KEY_EVENTS.has(type) ||
                    listener === hub.onKeydown ||
                    listener === hub.onKeyup ||
                    !globalTargets.has(this)
                ) {
                    return originalAdd.call(this, type, listener, options);
                }
                const capture = isCaptureOption(options);
                const once = typeof options === 'object' && options !== null && Boolean(options.once);
                const wrapped = hub.getOrCreateProxy(this, type, capture, once, listener);
                return originalAdd.call(this, type, wrapped, options);
            };

            const wrappedRemove: NativeRemoveEventListener = function (
                this: EventTarget,
                type: string,
                listener: EventListenerOrEventListenerObject | null,
                options?: boolean | EventListenerOptions
            ): void {
                if (
                    listener &&
                    HOOKED_KEY_EVENTS.has(type) &&
                    listener !== hub.onKeydown &&
                    listener !== hub.onKeyup
                ) {
                    const wrapped = hub.consumeProxy(this, type, isCaptureOption(options), listener);
                    if (wrapped) {
                        return originalRemove.call(this, type, wrapped, options);
                    }
                }
                return originalRemove.call(this, type, listener, options);
            };

            try {
                Object.defineProperty(proto, 'addEventListener', {
                    value: wrappedAdd,
                    configurable: true,
                    writable: true
                });
                Object.defineProperty(proto, 'removeEventListener', {
                    value: wrappedRemove,
                    configurable: true,
                    writable: true
                });
                this.patchedProtoSet.add(proto);
                this.patchedPrototypes.push({
                    proto,
                    originalAdd,
                    originalRemove,
                    wrappedAdd,
                    wrappedRemove
                });
            } catch {
                // 只读原型或严格沙箱不允许覆写时降级为纯捕获监听
            }
        }
    }

    /** 还原所有由本中心安装的 `EventTarget.prototype` 代理（幂等）。 */
    uninstallHooks(): void {
        for (const record of this.patchedPrototypes) {
            try {
                if (record.proto.addEventListener === record.wrappedAdd) {
                    Object.defineProperty(record.proto, 'addEventListener', {
                        value: record.originalAdd,
                        configurable: true,
                        writable: true
                    });
                }
                if (record.proto.removeEventListener === record.wrappedRemove) {
                    Object.defineProperty(record.proto, 'removeEventListener', {
                        value: record.originalRemove,
                        configurable: true,
                        writable: true
                    });
                }
            } catch {
                // 还原失败不阻塞页面卸载
            }
            this.patchedProtoSet.delete(record.proto);
        }
        this.patchedPrototypes = [];
    }

    /**
     * 挂载全局捕获监听并安装钩子代理（幂等，保持最早注册位不重排）。
     */
    mount(): void {
        this.installHooks();
        for (const win of collectWindowTargets()) {
            if (this.mountedWindows.includes(win)) continue;
            // 直接调用目标自身方法（避免跨 Proxy/WebIDL 的 brand check 报错）；
            // wrappedAdd/wrappedRemove 会识别 hub.onKeydown/onKeyup 并直通原生实现。
            win.addEventListener('keydown', this.onKeydown, { capture: true, passive: false });
            win.addEventListener('keyup', this.onKeyup, { capture: true, passive: false });
            this.mountedWindows.push(win);
        }
        if (!this.blurCleanupMounted && typeof window !== 'undefined') {
            window.addEventListener('blur', this.clearConsumedKeys);
            if (typeof document !== 'undefined') {
                document.addEventListener('visibilitychange', this.clearConsumedKeys);
            }
            this.blurCleanupMounted = true;
        }
    }

    /** 卸载全局监听并清理挂起状态（幂等）。 */
    unmount(): void {
        for (const win of this.mountedWindows) {
            win.removeEventListener('keydown', this.onKeydown, { capture: true });
            win.removeEventListener('keyup', this.onKeyup, { capture: true });
        }
        this.mountedWindows = [];
        if (this.blurCleanupMounted && typeof window !== 'undefined') {
            window.removeEventListener('blur', this.clearConsumedKeys);
            if (typeof document !== 'undefined') {
                document.removeEventListener('visibilitychange', this.clearConsumedKeys);
            }
            this.blurCleanupMounted = false;
        }
        this.consumedKeyCodes.clear();
        this.uninstallHooks();
    }

    /** 重建键位 → 动作数组预编译索引（保留动作注册顺序）。 */
    private rebuildIndex(): void {
        this.compiledIndex.clear();
        for (const action of this.actions.values()) {
            const keys = this.effectiveKeys(action.id);
            if (!keys) continue;
            const list = this.compiledIndex.get(keys);
            if (list) list.push(action);
            else this.compiledIndex.set(keys, [action]);
        }
    }

    /** 为目标监听器创建或复用拦截代理。 */
    private getOrCreateProxy(
        target: EventTarget,
        type: string,
        capture: boolean,
        once: boolean,
        listener: EventListenerOrEventListenerObject
    ): EventListener {
        let byTarget = this.proxyCache.get(listener);
        if (!byTarget) {
            byTarget = new WeakMap();
            this.proxyCache.set(listener, byTarget);
        }
        let bySlot = byTarget.get(target);
        if (!bySlot) {
            bySlot = new Map();
            byTarget.set(target, bySlot);
        }
        const slot = listenerSlotKey(type, capture);
        const existing = bySlot.get(slot);
        if (existing) return existing;

        // eslint-disable-next-line @typescript-eslint/no-this-alias -- 回调内读取 hub 状态
        const hub = this;
        const wrapped: EventListener = function (this: unknown, event: Event): void {
            if (once) {
                bySlot?.delete(slot);
            }
            if (hub.consumedEvents.has(event)) return;
            invokeListener(listener, this, event);
        };
        bySlot.set(slot, wrapped);
        return wrapped;
    }

    /** 取出并移除对应的代理包装（供 `removeEventListener` 使用）。 */
    private consumeProxy(
        target: EventTarget,
        type: string,
        capture: boolean,
        listener: EventListenerOrEventListenerObject
    ): EventListener | null {
        const bySlot = this.proxyCache.get(listener)?.get(target);
        if (!bySlot) return null;
        const slot = listenerSlotKey(type, capture);
        const wrapped = bySlot.get(slot);
        if (!wrapped) return null;
        bySlot.delete(slot);
        return wrapped;
    }

    /**
     * 分发一次按键：O(1) 查表找到首个命中且可用的动作并执行。
     * @param event 键盘事件
     */
    private dispatch(event: KeyboardEvent): void {
        // ESC 保留给弹层逐级关闭 / 图片查看器等全局契约，不参与可配置快捷键。
        // 即使配置被手工写入 Esc，也绝不能在 window 捕获阶段吞掉它。
        if (isEscapeEvent(event)) return;
        if (!this.config.enabled) return;
        if (event.repeat || event.isComposing) return;
        if (this.compiledIndex.size === 0) return;
        if (isShortcutTypingTarget(resolveEventTarget(event))) return;
        const chord = formatShortcutFromEvent(event);
        if (!chord) return;
        const candidates = this.compiledIndex.get(chord);
        if (!candidates) return;
        for (const action of candidates) {
            if (action.available && !action.available()) continue;
            this.consumedEvents.add(event);
            const token = consumedKeyToken(event);
            if (token) this.consumedKeyCodes.add(token);
            event.preventDefault();
            event.stopImmediatePropagation();
            try {
                const result = action.run();
                if (result instanceof Promise) {
                    result.catch((error: unknown) => {
                        console.error(`[快捷键] ${action.label} 执行失败`, error);
                    });
                }
            } catch (error) {
                console.error(`[快捷键] ${action.label} 执行失败`, error);
            }
            return;
        }
    }
}

/** 全局单例：插件登记动作、设置保存后更新配置。 */
export const shortcutHub = new ShortcutHub();
