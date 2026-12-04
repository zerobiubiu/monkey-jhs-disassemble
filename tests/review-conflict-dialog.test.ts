// @vitest-environment jsdom
/**
 * 评价状态冲突选择弹窗渲染契约（doc/79）。
 *
 * 选项按钮直接展示状态本身（主文案）与来源（小字标签），用户无需回看对照行；
 * 这里断言弹窗对外承诺的结构：data-conflict-choice 三路契约不变、状态文案落在
 * 对应按钮内、左侧色条按状态色调内联注入。
 * 用 `React.createElement` 构造节点（测试文件本身不写 JSX）。
 */
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { jsxToString } from '../src/core/jsx-to-string';
import {
    ReviewConflictDialog,
    type ReviewConflictChoice
} from '../src/components/dpb/review-conflict-dialog';
import { BLOCK_COLOR, FAVORITE_COLOR, WATCHED_COLOR } from '../src/constants/status';

/** 渲染弹窗并解析为 DOM。 */
function renderDialog(local: ReviewConflictChoice, server: ReviewConflictChoice): HTMLElement {
    const html = jsxToString(
        createElement(ReviewConflictDialog, { carNum: 'MIDV-700', local, server })
    );
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return doc.body;
}

describe('ReviewConflictDialog 渲染契约', () => {
    it('选项按钮直接展示状态与来源，不再使用「使用脚本记录/使用网站数据」文案', () => {
        const body = renderDialog(
            { desc: '🔍 已看 2 星', tone: 'watched' },
            { desc: '🔍 已看 4 星', tone: 'watched' }
        );
        const localBtn = body.querySelector('[data-conflict-choice="local"]') as HTMLElement;
        const serverBtn = body.querySelector('[data-conflict-choice="server"]') as HTMLElement;
        expect(localBtn.textContent).toContain('脚本记录');
        expect(localBtn.textContent).toContain('🔍 已看 2 星');
        expect(serverBtn.textContent).toContain('网站数据');
        expect(serverBtn.textContent).toContain('🔍 已看 4 星');
        expect(body.textContent).not.toContain('使用脚本记录');
        expect(body.textContent).not.toContain('使用网站数据');
    });

    it('保留 data-conflict-choice 三路契约（local/server/cancel）', () => {
        const body = renderDialog(
            { desc: '⭐ 已收藏（想看）', tone: 'favorite' },
            { desc: '🔍 已看', tone: 'watched' }
        );
        expect(body.querySelectorAll('[data-conflict-choice="local"]')).toHaveLength(1);
        expect(body.querySelectorAll('[data-conflict-choice="server"]')).toHaveLength(1);
        const cancelBtn = body.querySelector('[data-conflict-choice="cancel"]') as HTMLElement;
        expect(cancelBtn.textContent).toBe('取消');
    });

    it('左侧色条按状态色调内联注入（与卡片状态标签同色系）', () => {
        const body = renderDialog(
            { desc: '⭐ 已收藏（想看）', tone: 'favorite' },
            { desc: '🚫 已拉黑', tone: 'blocked' }
        );
        const localBtn = body.querySelector('[data-conflict-choice="local"]') as HTMLElement;
        const serverBtn = body.querySelector('[data-conflict-choice="server"]') as HTMLElement;
        expect(localBtn.getAttribute('style')).toContain(`border-left-color:${FAVORITE_COLOR}`);
        expect(serverBtn.getAttribute('style')).toContain(`border-left-color:${BLOCK_COLOR}`);
    });

    it('已看与未知色调分别用金色与中性边框色', () => {
        const body = renderDialog(
            { desc: '🔍 已看 5 星', tone: 'watched' },
            { desc: '无评价', tone: 'none' }
        );
        const localBtn = body.querySelector('[data-conflict-choice="local"]') as HTMLElement;
        const serverBtn = body.querySelector('[data-conflict-choice="server"]') as HTMLElement;
        expect(localBtn.getAttribute('style')).toContain(`border-left-color:${WATCHED_COLOR}`);
        expect(serverBtn.getAttribute('style')).toContain('border-left-color:var(--jhs-color-border)');
    });

    it('引言含番号，页脚保留同步说明', () => {
        const body = renderDialog(
            { desc: '⭐ 已收藏（想看）', tone: 'favorite' },
            { desc: '⭐ 想看', tone: 'favorite' }
        );
        const intro = body.querySelector('.jhs-review-conflict__intro') as HTMLElement;
        expect(intro.textContent).toContain('MIDV-700');
        const note = body.querySelector('.jhs-review-conflict__note') as HTMLElement;
        expect(note.textContent).toContain('选择后立即同步');
    });
});