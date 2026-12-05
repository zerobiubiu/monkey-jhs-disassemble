/**
 * 诊断表格渲染测试（doc/88）。
 *
 * 锁住状态徽章契约：按 status 一次生成整段文本，
 * skipped 只渲染「跳过」，不得出现「跳过 跳过」。
 */
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { DiagnosticsTable } from '@platform/ui/diagnostics/diagnostics-table';
import { jsxToString } from '@platform/ui/jsx-to-string';
import type { PluginDiagnostic } from '@plugins/plugin-manager';

/** 构造诊断条目（仅覆盖本测试关心的字段）。 */
function diagnostic(overrides: Partial<PluginDiagnostic>): PluginDiagnostic {
    return {
        name: '插件',
        cssStatus: 'fulfilled',
        handleStatus: 'fulfilled',
        cssDurationMs: null,
        handleDurationMs: null,
        totalDurationMs: null,
        cssError: null,
        handleError: null,
        pageTypes: [],
        sites: [],
        isFeatureFlagged: false,
        featureFlagName: null,
        ...overrides
    };
}

describe('DiagnosticsTable 状态徽章', () => {
    it('skipped 只输出一次「跳过」，不重复', () => {
        const html = jsxToString(
            createElement(DiagnosticsTable, {
                data: [
                    diagnostic({
                        name: '跳过插件',
                        cssStatus: 'skipped',
                        handleStatus: 'skipped'
                    })
                ]
            })
        );

        expect(html).not.toContain('跳过 跳过');
        // 两个阶段列各一个徽章，文本恰好是「跳过」
        expect((html.match(/>跳过<\/span>/g) || []).length).toBe(2);
    });

    it('成功徽章带阶段耗时', () => {
        const html = jsxToString(
            createElement(DiagnosticsTable, {
                data: [diagnostic({ name: '成功插件', cssStatus: 'fulfilled', cssDurationMs: 12 })]
            })
        );

        expect(html).toContain('完成 12ms');
    });
});