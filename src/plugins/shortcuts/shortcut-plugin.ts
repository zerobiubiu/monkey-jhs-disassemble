/**
 * 快捷键插件 ShortcutPlugin。
 *
 * 职责边界：
 * - 从设置读取总开关与键位表，交给 `shortcutHub`；
 * - 在本插件域内注册动作实现（`shortcut-actions.ts`）；
 * - 挂载唯一的全局 keydown 分发器，并在设置保存/跨标签页设置变更时刷新配置。
 *
 * 为什么需要这个插件：此前方向键翻页由 `KeyPageTurningPlugin` 自行监听，
 * 其他快捷键不存在。现在所有键位统一由本插件管理，翻页插件只保留动作实现，
 * 避免同一按键被两套监听重复处理。
 */

import { NO } from '@constants/status';

import type { PageType } from '@platform/runtime/page-context';
import type { SiteType } from '@platform/runtime/page-context';
import { storageRevision } from '@platform/storage/storage-revision';
import { shortcutHub } from '@platform/ui/shortcut-hub';
import { sanitizeShortcutBindings } from '@platform/ui/shortcut-keys';

import { BasePlugin } from '@plugins/base-plugin';
import { createShortcutActions } from '@plugins/shortcuts/shortcut-actions';

/** 快捷键插件主类。 */
export class ShortcutPlugin extends BasePlugin {
    /**
     * 插件名（注册去重键）。
     * @returns "ShortcutPlugin"
     */
    getName(): string {
        return 'ShortcutPlugin';
    }

    /** 动作全部基于 JavDB 页面结构，仅 javdb 站点注册。 */
    get sites(): SiteType[] {
        return ['javdb'];
    }

    /** 所有页面类型都挂载（具体动作再由 available 判定页面）。 */
    get pageTypes(): PageType[] {
        return [];
    }

    /** 无插件级样式（管理页样式随设置弹层注入）。 */
    async initCss(): Promise<string> {
        return '';
    }

    /**
     * 注册动作、挂载分发器并读取配置。
     *
     * @returns Promise<void>
     */
    async handle(): Promise<void> {
        createShortcutActions(this).forEach((action) => shortcutHub.register(action));
        shortcutHub.mount();
        await this.refreshConfig();
        // 其他标签页修改设置后同步键位（本页保存的设置由 saveForm 主动刷新）
        storageRevision.onSettingsChange(() => {
            void this.refreshConfig();
        });
    }

    /**
     * 从设置重新读取快捷键配置。
     *
     * 设置弹层保存后由 `saveForm` 调用，也可由跨标签页设置变更触发。
     * @returns Promise<void>
     */
    async refreshConfig(): Promise<void> {
        const settings = await storageManager.getSetting();
        shortcutHub.configure({
            enabled: settings.shortcutEnabled !== NO,
            bindings: sanitizeShortcutBindings(settings.shortcutBindings)
        });
    }

    /** 页面销毁时移除全局监听。 */
    destroy(): void {
        shortcutHub.unmount();
    }
}