// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { q } from '@platform/ui/util-popup';
import { CacheItemHtml } from '@components/setting/cache-item-html';
import { CachePanel } from '@components/setting-panels/cache-panel';
import { jsxToString } from '@platform/ui/jsx-to-string';
import { SettingPlugin } from '@plugins/setting-plugin';
import {
    buildCachePreview,
    handleCleanAllCache,
    handleCleanCache,
    handleViewCache,
    refreshAllCacheStats
} from '@plugins/setting/cache-management';
import { createStorage } from '../helpers/storage-stub';

const notify = { ok: vi.fn(), error: vi.fn() };
const confirm = vi.fn();
const preview = 'jhs_dmm_video';
const links = 'jhs_other_site_dmm';
const translation = 'jhs_translate';
let plugin: SettingPlugin;
const control = (key: string, action = 'clean') =>
    document.querySelector<HTMLButtonElement>(`.${action}-btn[data-key="${key}"]`)!;

beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('localStorage', createStorage());
    vi.stubGlobal('layer', { confirm, close: vi.fn() });
    vi.stubGlobal('clog', { error: vi.fn() });
    vi.stubGlobal('show', notify);
    localStorage.setItem(preview, '{"a":1}');
    localStorage.setItem(links, '{"b":2,"c":3}');
    localStorage.setItem(translation, '{"d":"<img>"}');
    localStorage.setItem('jhs_actress_info', '{}');
    localStorage.setItem('car_list', '[1]');
    plugin = new SettingPlugin();
    const cacheItemsHtml = plugin.cacheItems.map(({ key, text, title }) =>
        jsxToString(createElement(CacheItemHtml, { cacheKey: key, text, title }))
    ).join('');
    document.body.innerHTML = jsxToString(createElement(CachePanel, { panelName: 'cache-panel', cacheItemsHtml }));
    document.querySelectorAll('button.clean-btn').forEach((button) =>
        button.addEventListener('click', (event) => handleCleanCache(plugin, event)));
    document.querySelectorAll('button.view-btn').forEach((button) => button.addEventListener('click', handleViewCache));
    document.getElementById('clean-all')!.addEventListener('click', () => handleCleanAllCache(plugin));
    refreshAllCacheStats(plugin);
});

afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('缓存管理', () => {
    it('同一条 DMM 数据只统计一次，取消或关闭全部清理不会删除记录', () => {
        const total = document.getElementById('cache-total-size')!;
        expect(total.textContent).toContain('4 条记录');
        expect(control('jhs_actress_info').disabled).toBe(true);
        document.getElementById('clean-all')!.click();
        const [content, options, , cancel] = confirm.mock.calls[0];
        expect(options.title).toContain('全部缓存');
        expect(content).toContain('<b>4</b> 条记录');
        expect(content).toContain('无法撤销');
        expect(content).toContain('访问历史');
        expect(content).toContain('JavDB');
        cancel();
        options.end();
        expect(localStorage.getItem(preview)).toBe('{"a":1}');
        expect(localStorage.getItem(links)).toBe('{"b":2,"c":3}');
        expect(localStorage.getItem(translation)).toBe('{"d":"<img>"}');
        expect(notify.ok).not.toHaveBeenCalled();
    });

    it('单项确认前说明联动范围，确认后只移除两项预览数据并更新总计', async () => {
        control(preview).click();
        const [content, options, accept] = confirm.mock.calls[0];
        expect(options.title).toContain('预览视频缓存');
        expect(content).toContain('DMM 预览伴生缓存');
        expect(content).toContain('<b>3</b> 条记录');
        expect(localStorage.getItem(links)).not.toBeNull();
        accept();
        await vi.waitFor(() => expect(control(preview).disabled && control(links).disabled).toBe(true));
        await vi.waitFor(() => expect(notify.ok).toHaveBeenCalledOnce());
        expect(localStorage.getItem(preview)).toBeNull();
        expect(localStorage.getItem(links)).toBeNull();
        expect(control(translation).disabled).toBe(false);
        expect(document.getElementById('cache-total-size')!.textContent).toContain('1 条记录');
    });

    it('全部清理不重复删除伴生项，不删除清单外的用户记录', async () => {
        const remove = vi.spyOn(localStorage, 'removeItem');
        document.getElementById('clean-all')!.click();
        confirm.mock.calls[0][2]();
        await vi.waitFor(() => expect(notify.ok).toHaveBeenCalledOnce());
        expect(remove.mock.calls.filter(([key]) => key === links)).toHaveLength(1);
        expect(localStorage.getItem('car_list')).toBe('[1]');
        expect(document.getElementById('cache-total-size')!.textContent).toContain('0 B · 0 条记录');
        expect(document.querySelector<HTMLButtonElement>('#clean-all')!.disabled).toBe(true);
    });

    it('查看内容按文本输出，切换项目或收起时释放旧预览', () => {
        document.querySelectorAll('.jhs-cache-detail').forEach((element) => { element.scrollIntoView = vi.fn(); });
        const view = control(translation, 'view');
        expect(view.textContent).toBe('预览');
        view.click();
        const detail = document.getElementById(view.getAttribute('aria-controls')!)!;
        expect(view.textContent).toBe('收起');
        expect(detail.hidden).toBe(false);
        expect(detail.textContent).toContain('<img>');
        expect(detail.querySelector('img')).toBeNull();
        expect(detail.querySelector('.jhs-cache-preview-note')!.textContent).toBe('');
        control(links, 'view').click();
        expect(detail.hidden).toBe(true);
        expect(detail.textContent).toBe('');
        expect(view.textContent).toBe('预览');
        control(links, 'view').click();
        expect(document.querySelector('.jhs-cache-detail:not([hidden])')).toBeNull();
        expect(localStorage.getItem(translation)).toBe('{"d":"<img>"}');
    });

    it('存储拒绝删除时不给出成功提示，并允许重新操作', async () => {
        vi.spyOn(localStorage, 'removeItem').mockImplementation(() => { throw new Error('拒绝访问'); });
        control(translation).click();
        confirm.mock.calls[0][2]();
        await vi.waitFor(() => expect(notify.error).toHaveBeenCalledOnce());
        expect(notify.ok).not.toHaveBeenCalled();
        expect(control(translation).disabled).toBe(false);
        expect(localStorage.getItem(translation)).not.toBeNull();
    });

    it('大缓存查看只渲染有界预览并提示导出完整内容', () => {
        const big: Record<string, string> = {};
        for (let i = 0; i < 4000; i++) {
            big[`BIG-${String(i).padStart(4, '0')}`] = '内容'.repeat(100);
        }
        localStorage.setItem(translation, JSON.stringify(big));
        refreshAllCacheStats(plugin);
        document.querySelectorAll('.jhs-cache-detail').forEach((element) => {
            element.scrollIntoView = vi.fn();
        });

        const previewResult = buildCachePreview(big);
        expect(previewResult).toMatchObject({ total: 4000, shown: 40, truncated: true });
        expect(previewResult.text.length).toBeLessThan(20_000);

        const view = control(translation, 'view');
        view.click();
        const detail = document.getElementById(view.getAttribute('aria-controls')!)!;
        const pre = detail.querySelector('pre')!;
        expect(pre.textContent).toContain('BIG-0000');
        expect(pre.textContent).not.toContain('BIG-3999');
        expect(pre.textContent.length).toBeLessThan(20_000);
        const note = detail.querySelector('.jhs-cache-preview-note')!.textContent;
        expect(note).toContain('显示前 40 项');
        expect(note).toContain('共 4,000 项');
        expect(note).toContain('导出');
        expect(localStorage.getItem(translation)).toContain('BIG-3999');

        view.click();
        expect(detail.querySelector('.jhs-cache-preview-note')!.textContent).toBe('');
        expect(pre.textContent).toBe('');
    });

    it('设置弹层使用视口上限约束而不压过拖拽写入的内联尺寸', () => {
        const css = readFileSync('src/styles/setting-plugin.css', 'utf8');
        const start = css.indexOf('.layui-layer.jhs-settings-layer {');
        const rule = css.slice(start, css.indexOf('}', start));
        expect(rule).toContain('max-width: min(960px, 92vw)');
        expect(rule).toContain('max-height: min(700px, 86dvh)');
        expect(rule).not.toMatch(/\n\s*width\s*:/);
        expect(rule).not.toMatch(/\n\s*height\s*:/);
    });

    it('无指针位置的确认框采用实际尺寸居中，鼠标旁提示使用带单位偏移', () => {
        q(null, {
            title: '清理缓存？',
            html: '<p>不可撤销</p>',
            confirmText: '确认清理',
            skin: 'jhs-cache-confirm'
        });
        expect(confirm.mock.calls[0][1]).toMatchObject({
            offset: 'auto',
            fixed: true,
            shade: 0.35,
            shadeClose: false,
            move: false,
            resize: false,
            btn: ['确认清理', '取消']
        });
        q(new MouseEvent('click', { clientX: 0, clientY: 0 }), '普通确认');
        expect(confirm.mock.calls[1][1].offset).toEqual(['8px', '8px']);
    });
});
