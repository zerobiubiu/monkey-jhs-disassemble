// @vitest-environment jsdom
/**
 * 左侧常驻操作栏注册中心（side-bar-registry）单元测试。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    SIDE_BAR_ORDER,
    getSideBarButton,
    registerSideBarButton,
    resetSideBarRegistryForTest
} from '@platform/site/side-bar-registry';

afterEach(() => {
    resetSideBarRegistryForTest();
    document.body.innerHTML = '';
});

describe('side-bar-registry', () => {
    it('按 SIDE_BAR_ORDER 确定性排序，与申报先后无关，且始终只有一个容器', () => {
        registerSideBarButton({ id: 'clear', order: SIDE_BAR_ORDER.clear, act: 'clear', label: '清空' });
        registerSideBarButton({ id: 'select-all', order: SIDE_BAR_ORDER.selectAll, act: 'select-all', label: '全选' });
        registerSideBarButton({ id: 'load-all', order: SIDE_BAR_ORDER.loadAll, label: '加载全部' });
        registerSideBarButton({
            id: 'weekly-recommend',
            order: SIDE_BAR_ORDER.weeklyRecommend,
            label: '每周推荐'
        });

        const sides = document.querySelectorAll('.jhs-lp-batch-side');
        expect(sides).toHaveLength(1);
        expect(Array.from(sides[0].querySelectorAll('button')).map((b) => b.dataset.jhsSideId)).toEqual([
            'weekly-recommend',
            'load-all',
            'select-all',
            'clear'
        ]);
    });

    it('同 ID 重复申报复用同一 DOM 节点并更新文案/回调', () => {
        const firstClick = vi.fn();
        const secondClick = vi.fn();
        const h1 = registerSideBarButton({
            id: 'request-list',
            order: SIDE_BAR_ORDER.requestList,
            act: 'request-list',
            label: '请求列表',
            onClick: firstClick
        });
        const h2 = registerSideBarButton({
            id: 'request-list',
            order: SIDE_BAR_ORDER.requestList,
            act: 'request-list',
            label: '请求列表(2)',
            onClick: secondClick
        });

        expect(h2.element).toBe(h1.element);
        expect(document.querySelectorAll('[data-act="request-list"]')).toHaveLength(1);
        expect(h1.element.textContent).toBe('请求列表(2)');
        h1.element.click();
        expect(firstClick).not.toHaveBeenCalled();
        expect(secondClick).toHaveBeenCalledOnce();
    });

    it('支持局部 update、禁用阻止回调、dispose 注销与空容器自动清理', () => {
        const onClick = vi.fn();
        const handle = registerSideBarButton({
            id: 'load-all',
            order: SIDE_BAR_ORDER.loadAll,
            label: '加载全部',
            attrs: { 'data-state': 'idle', 'aria-busy': 'false' },
            onClick
        });

        expect(getSideBarButton('load-all')).toBe(handle.element);
        handle.update({
            label: '加载第 2 页',
            disabled: true,
            attrs: { 'data-state': 'loading', 'aria-busy': 'true' }
        });
        expect(handle.element.textContent).toBe('加载第 2 页');
        expect(handle.element.disabled).toBe(true);
        expect(handle.element.getAttribute('data-state')).toBe('loading');
        handle.element.click();
        expect(onClick).not.toHaveBeenCalled();

        handle.dispose();
        expect(getSideBarButton('load-all')).toBeNull();
        expect(document.querySelector('.jhs-lp-batch-side')).toBeNull();
    });

    it('首次申报自动独立注入唯一统一样式表，且样式源文件唯一定义宽度与间距', () => {
        const h1 = registerSideBarButton({ id: 'a', order: 10, label: 'A' });
        const h2 = registerSideBarButton({ id: 'b', order: 20, label: 'B' });
        const styles = document.head.querySelectorAll('style[data-jhs-style="side-bar-registry"]');
        expect(styles).toHaveLength(1);
        h1.dispose();
        h2.dispose();
        registerSideBarButton({ id: 'c', order: 30, label: 'C' });
        expect(document.head.querySelectorAll('style[data-jhs-style="side-bar-registry"]')).toHaveLength(1);

        const css = readFileSync(resolve('src/styles/site/side-bar-registry.css'), 'utf8');
        expect(css).toContain('.jhs-lp-batch-side');
        expect(css).toContain('min-width: 100px');
        expect(css).toContain('width: 100%');
        expect(css).toContain('.jhs-lp-batch-side-btn.is-active');
        expect(css).toContain('.jhs-lp-batch-side-btn.jhs-load-all-btn');
    });
});
