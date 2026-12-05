/**
 * 快捷键分发中心（平台层）。
 *
 * 只做三件事：登记动作、保存当前键位配置、在全局 keydown 中匹配并执行命中的动作。
 * 动作的可用条件由业务侧闭包提供（`available`），本模块不感知站点或页面类型，
 * 因此不会把业务上下文带进平台层。
 *
 * 匹配语义：
 * - 修饰键完全相等才算命中（`Alt+F` 不会被 `Ctrl+Alt+F` 触发）；
 * - 忽略长按重复（`event.repeat`）与输入法组合中的按键；
 * - 焦点在 input/textarea/select/contentEditable 或快捷键录制输入框内时不响应；
 * - 同一键位绑定多个动作时，按注册顺序取第一个当前可用的动作。
 *
 * 优先级：监听挂在 `window` 捕获阶段（事件传播的最早网页节点），命中时
 * `stopImmediatePropagation` + `preventDefault`，优先于 document 级内容脚本、
 * 站点自身键盘处理与浏览器默认行为；未命中不干预任何按键。
 * 浏览器级扩展命令（chrome.commands 等）在浏览器进程处理、不进入页面事件流，
 * 页面无法拦截；可在扩展设置中改键规避。
 */

import {
    isShortcutTypingTarget,
    normalizeShortcutString,
    sanitizeShortcutBindings,
    shortcutMatchesEvent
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

/** 快捷键分发中心（单例）。 */
class ShortcutHub {
    /** 已登记动作（Map 保留注册顺序，决定冲突时的优先方）。 */
    private actions = new Map<string, ShortcutAction>();
    /** 当前配置。 */
    private config: ShortcutConfig = { enabled: true, bindings: {} };
    /** 是否已挂载全局监听。 */
    private mounted = false;

    /** 全局 keydown 处理（捕获阶段，先于站点自身的冒泡处理）。 */
    private readonly onKeydown = (event: KeyboardEvent): void => this.dispatch(event);

    /**
     * 登记动作；同 id 覆盖（便于插件刷新时重注册）。
     * @param action 动作定义
     */
    register(action: ShortcutAction): void {
        this.actions.set(action.id, action);
    }

    /**
     * 更新配置。键位表先经规范化，非法值丢弃。
     * @param config 新配置
     */
    configure(config: ShortcutConfig): void {
        this.config = {
            enabled: config.enabled,
            bindings: sanitizeShortcutBindings(config.bindings)
        };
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

    /** 挂载全局监听（幂等）。 */
    mount(): void {
        if (this.mounted) return;
        window.addEventListener('keydown', this.onKeydown, true);
        this.mounted = true;
    }

    /** 卸载全局监听（幂等）。 */
    unmount(): void {
        if (!this.mounted) return;
        window.removeEventListener('keydown', this.onKeydown, true);
        this.mounted = false;
    }

    /**
     * 分发一次按键：找到首个命中且可用的动作并执行。
     * @param event 键盘事件
     */
    private dispatch(event: KeyboardEvent): void {
        // ESC 保留给弹层逐级关闭 / 图片查看器等全局契约，不参与可配置快捷键。
        // 即使配置被手工写入 Esc，也绝不能在 window 捕获阶段吞掉它。
        if (event.key === 'Escape' || event.key === 'Esc') return;
        if (!this.config.enabled) return;
        if (event.repeat || event.isComposing) return;
        if (isShortcutTypingTarget(event.target)) return;
        for (const action of this.actions.values()) {
            const keys = this.effectiveKeys(action.id);
            if (!keys || !shortcutMatchesEvent(keys, event)) continue;
            if (action.available && !action.available()) continue;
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