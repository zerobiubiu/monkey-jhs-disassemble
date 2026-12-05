/**
 * 快捷键管理页结构测试（doc/86，方案 B）。
 *
 * 用 `createElement` + `jsxToString` 渲染真实组件，锁住 E2E 与录制依赖的
 * DOM 契约：
 * - 仍保留 20 个 `.shortcut-input` 与 `#shortcut-detail-fav`；
 * - 顶部工具栏（开关/摘要/筛选/全部恢复默认）与四个分组存在；
 * - 评分合并为矩阵，旧行内范围药丸已移除；
 * - 面板内不出现 emoji 图标。
 */
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { SHORTCUT_DEFINITIONS } from '@constants/shortcuts';
import { ShortcutPanel } from '@components/setting-panels/shortcut-panel';
import { jsxToString } from '@platform/ui/jsx-to-string';

/** 渲染面板 HTML。 */
function renderPanel(): string {
    return jsxToString(
        createElement(ShortcutPanel, { panelName: 'shortcut-panel' })
    );
}

describe('ShortcutPanel 结构', () => {
    it('保留 20 个录制输入框与详情页收藏输入框（E2E/录制契约）', () => {
        const html = renderPanel();
        expect(html.match(/class="shortcut-input"/g)).toHaveLength(
            SHORTCUT_DEFINITIONS.length
        );
        expect(html).toContain('id="shortcut-detail-fav"');
        expect(html).toContain('data-shortcut-id="rate-5"');
    });

    it('顶部工具栏包含开关、摘要、四档筛选与全部恢复默认', () => {
        const html = renderPanel();
        expect(html).toContain('id="shortcutEnabled"');
        expect(html).toContain('id="shortcut-status-summary"');
        for (const filter of ['all', 'global', 'list', 'detail']) {
            expect(html).toContain(`data-shortcut-filter="${filter}"`);
        }
        expect(html).toContain('id="shortcut-reset-all"');
    });

    it('四个分组与评分矩阵存在，旧范围药丸已移除', () => {
        const html = renderPanel();
        for (const group of ['global', 'list', 'detail-batch', 'detail']) {
            expect(html).toContain(`data-shortcut-group="${group}"`);
        }
        expect(html).toContain('shortcut-rating-grid');
        expect(html.match(/class="shortcut-rating-cell"/g)).toHaveLength(5);
        expect(html).not.toContain('class="shortcut-scope');
    });

    it('面板内不使用 emoji 图标', () => {
        expect(renderPanel()).not.toContain('⌨️');
    });
});