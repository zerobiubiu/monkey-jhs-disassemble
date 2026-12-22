/**
 * 设置弹层结构测试（doc/87）。
 *
 * 锁住设置页统一设计契约：
 * - 侧栏分三组、13 个面板入口、无 emoji；
 * - 各面板根节点仍在（事件绑定依赖 id/data-panel）；
 * - 面板分区使用卡片结构（.jhs-setting-section）。
 */
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { SettingDialog } from '@components/setting/setting-dialog';
import { jsxToString } from '@platform/ui/jsx-to-string';

/** 渲染设置弹层 HTML。 */
function renderDialog(): string {
    return jsxToString(
        createElement(SettingDialog, {
            panelName: 'backup-panel',
            cacheItemsHtml: '',
            qualityOptionsHtml: '',
            isJavdbSite: true
        })
    );
}

describe('SettingDialog 统一结构', () => {
    it('侧栏分三组，包含 13 个面板入口', () => {
        const html = renderDialog();
        expect(html.match(/class="side-menu-group"/g)).toHaveLength(3);
        expect(html.match(/data-panel="/g)).toHaveLength(13);
        for (const panel of [
            'backup-panel',
            'base-panel',
            'filter-panel',
            'domain-panel',
            'cache-panel',
            'vlt-panel',
            'preload-panel',
            'shortcut-panel',
            'fav-sync-panel',
            'missav-panel',
            'op-sync-panel',
            'batch-tasks-panel',
            'diagnostics-panel'
        ]) {
            expect(html).toContain(`data-panel="${panel}"`);
            expect(html).toContain(`id="tab-${panel}"`);
        }
    });

    it('侧栏按钮不再使用 emoji 图标', () => {
        const html = renderDialog();
        const buttons = [...html.matchAll(/<button[^>]*data-panel="[^"]+"[^>]*>([\s\S]*?)<\/button>/g)]
            .map((match) => match[1]);
        expect(buttons).toHaveLength(13);
        for (const content of buttons) {
            for (const emoji of ['💾', '⚙️', '🚫', '🌐', '🧹', '📋', '🔄', '🎬', '⚡', '⌨️', '📊', '🔁']) {
                expect(content).not.toContain(emoji);
            }
        }
    });

    it('面板分区使用卡片结构，各面板根节点存在', () => {
        const html = renderDialog();
        expect(html).toContain('class="jhs-setting-section"');
        expect(html).toContain('class="jhs-setting-section-body"');
        expect(html).toContain('id="base-panel"');
        expect(html).toContain('id="shortcut-panel"');
        expect(html).toContain('id="cache-panel"');
        expect(html).toContain('id="batch-tasks-panel"');
    });
});