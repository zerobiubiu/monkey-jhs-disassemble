// @vitest-environment jsdom
/**
 * 设置中心重构测试（原生 HTML/CSS 壳层）。
 *
 * 锁住四类用户可感知契约：
 * 1. `SettingDialog` 输出新壳层（shell / 搜索 + 清空钮 / 13 个带图标的 tab / 原生按钮）；
 * 2. 明暗主题类切换；
 * 3. 全局设置搜索过滤、清空按钮、密码显隐切换、未保存脏态指示、原生标签点击切换开关；
 * 4. 控件读写适配（select 数字强制字符串、checkbox / switch 兼容）。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SettingDialog } from '@components/setting/setting-dialog';
import { BasePanel } from '@components/setting-panels/base-panel';
import { ShortcutPanel } from '@components/setting-panels/shortcut-panel';
import {
    applyShellTheme,
    clearSettingsDirty,
    initSettingShell,
    setSettingsHydrating
} from '@components/setting/setting-shell';
import {
    getControlValue,
    getSwitchChecked,
    setControlValue,
    setSwitchChecked
} from '@plugins/setting/setting-control-io';
import { jsxToString } from '@platform/ui/jsx-to-string';

/** 渲染完整设置弹层 HTML。 */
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

/** 最小壳层夹具：搜索 + 清空钮 + 两组侧栏 + 两个面板 + 开关 + 密码框 + 脏态指示器。 */
function mountShell(): HTMLElement {
    document.body.innerHTML = `
        <div class="jhs-settings-shell">
            <aside class="jhs-settings-sidebar">
                <input id="jhs-setting-search" type="search" />
                <button type="button" data-jhs-search-clear="1" hidden>×</button>
                <div class="side-menu-group">
                    <button class="side-menu-item active" data-panel="base-panel">基础配置</button>
                </div>
                <div class="side-menu-group">
                    <button class="side-menu-item" data-panel="cache-panel">缓存管理</button>
                </div>
            </aside>
            <div class="jhs-settings-main">
                <div class="content-panel" id="base-panel">
                    <div class="setting-item">页面展示方式</div>
                    <input id="probePwd" type="password" value="secret" />
                    <button type="button" data-toggle-password="probePwd" aria-pressed="false">显隐</button>
                </div>
                <div class="content-panel" id="cache-panel">
                    <div class="setting-item">清理缓存条目</div>
                </div>
                <input id="probeSwitch" type="checkbox" role="switch" class="jhs-set-switch" />
                <label for="probeSwitch">模拟标签</label>
                <div id="jhs-setting-dirty-indicator" class="jhs-set-dirty"></div>
            </div>
        </div>
    `;
    return document.querySelector<HTMLElement>('.jhs-settings-shell')!;
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('SettingDialog 新壳层', () => {
    it('渲染壳层、搜索框、13 个带图标的 tab 与原生保存按钮（不含任何 sl-* 标签）', () => {
        const html = renderDialog();
        expect(html).toContain('class="jhs-settings-shell"');
        expect(html).toContain('id="jhs-setting-search"');
        expect(html).toContain('class="jhs-set-search-icon"');
        expect(html).toContain('data-jhs-search-clear="1"');
        expect(html.match(/<button[^>]*data-panel="/g)).toHaveLength(13);
        expect(html.match(/jhs-set-nav-icon/g)).toHaveLength(13);
        expect(html).toContain('<button type="button" id="saveBtn" class="jhs-set-btn jhs-set-btn--primary">');
        expect(html).toContain('id="jhs-setting-dirty-indicator"');
        expect(html).toContain('class="jhs-set-footer"');
        expect(html).not.toMatch(/<sl-[a-z-]+/i);
    });

    it('壳层不再写死列表底色内联样式', () => {
        const html = renderDialog();
        expect(html).not.toContain('#fbfcfd');
        expect(html).not.toMatch(/style="[^"]*background:#fff/);
    });
});

describe('layer 回调 jQuery 包装对象兼容', () => {
    it('success 传入 jQuery 包装对象时解包并完成壳层绑定', () => {
        const shell = mountShell();
        const layero = { 0: shell, length: 1 };
        expect(() => initSettingShell(layero, true)).not.toThrow();

        expect(shell.classList.contains('jhs-settings-shell--dark')).toBe(true);
        expect(shell.classList.contains('jhs-settings-shell--light')).toBe(false);

        const search = document.getElementById('jhs-setting-search') as HTMLInputElement;
        search.value = '缓存';
        search.dispatchEvent(new Event('input', { bubbles: true }));
        expect(document.querySelector<HTMLElement>('[data-panel="base-panel"]')!.style.display).toBe(
            'none'
        );

        document
            .getElementById('probeSwitch')!
            .dispatchEvent(new Event('change', { bubbles: true }));
        expect(
            document.getElementById('jhs-setting-dirty-indicator')!.classList.contains('is-visible')
        ).toBe(true);
    });

    it('无法解包的入参安全返回，不抛异常', () => {
        expect(() => initSettingShell({ length: 0 }, false)).not.toThrow();
        expect(() => initSettingShell(null, false)).not.toThrow();
    });
});

describe('双主题切换', () => {
    it('暗色挂 jhs-settings-shell--dark，亮色挂 jhs-settings-shell--light', () => {
        const shell = mountShell();
        applyShellTheme(shell, true);
        expect(shell.classList.contains('jhs-settings-shell--dark')).toBe(true);
        expect(shell.classList.contains('jhs-settings-shell--light')).toBe(false);

        applyShellTheme(shell, false);
        expect(shell.classList.contains('jhs-settings-shell--dark')).toBe(false);
        expect(shell.classList.contains('jhs-settings-shell--light')).toBe(true);
    });
});

describe('全局设置搜索', () => {
    it('关键词过滤侧栏、显示清空按钮并高亮命中设置行', () => {
        const shell = mountShell();
        initSettingShell(shell, false);
        const search = document.getElementById('jhs-setting-search') as HTMLInputElement;
        const clearBtn = shell.querySelector<HTMLButtonElement>('[data-jhs-search-clear]')!;
        search.value = '缓存';
        search.dispatchEvent(new Event('input', { bubbles: true }));

        expect(clearBtn.hidden).toBe(false);
        expect(document.querySelector<HTMLElement>('[data-panel="base-panel"]')!.style.display).toBe('none');
        expect(document.querySelector<HTMLElement>('[data-panel="cache-panel"]')!.style.display).toBe('');
        expect(document.querySelector('#base-panel .setting-item')!.classList).not.toContain(
            'jhs-set-row-hit'
        );
        expect(document.querySelector('#cache-panel .setting-item')!.classList).toContain(
            'jhs-set-row-hit'
        );
    });

    it('命中后把当前可见面板的首个命中行滚入视口（含切面板后）', () => {
        const shell = mountShell();
        const basePanel = document.getElementById('base-panel')!;
        const cachePanel = document.getElementById('cache-panel')!;
        cachePanel.style.display = 'none';
        document
            .querySelector<HTMLElement>('[data-panel="cache-panel"]')!
            .addEventListener('click', () => {
                basePanel.style.display = 'none';
                cachePanel.style.display = 'block';
            });
        const hit = cachePanel.querySelector<HTMLElement>('.setting-item')!;
        const scrollIntoView = vi.fn();
        (hit as HTMLElement & { scrollIntoView: (options: unknown) => void }).scrollIntoView =
            scrollIntoView;
        initSettingShell(shell, false);

        const search = document.getElementById('jhs-setting-search') as HTMLInputElement;
        search.value = '缓存';
        search.dispatchEvent(new Event('input', { bubbles: true }));

        expect(scrollIntoView).toHaveBeenCalledTimes(1);
        expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
    });

    it('点击清空按钮恢复全部侧栏项', () => {
        const shell = mountShell();
        initSettingShell(shell, false);
        const search = document.getElementById('jhs-setting-search') as HTMLInputElement;
        const clearBtn = shell.querySelector<HTMLButtonElement>('[data-jhs-search-clear]')!;
        search.value = '缓存';
        search.dispatchEvent(new Event('input', { bubbles: true }));
        clearBtn.click();

        expect(search.value).toBe('');
        expect(clearBtn.hidden).toBe(true);
        for (const tab of document.querySelectorAll<HTMLElement>('.side-menu-item')) {
            expect(tab.style.display).toBe('');
        }
        expect(
            document.querySelector('#cache-panel .setting-item')!.classList.contains(
                'jhs-set-row-hit'
            )
        ).toBe(false);
    });
});

describe('基础面板画质下拉与密码切换', () => {
    it('画质下拉带默认空值 option（默认自动最高画质）', () => {
        const html = jsxToString(
            createElement(BasePanel, {
                panelName: 'base-panel',
                qualityOptionsHtml: '<option value="720">720P</option>',
                isJavdbSite: true
            })
        );
        expect(html).toContain('id="videoQuality"');
        expect(html).toContain('<option value="">默认（自动最高画质）</option>');
        expect(html).toContain('<option value="720">720P</option>');
    });

    it('点击密码显隐按钮切换 input type 与 aria-pressed', () => {
        const shell = mountShell();
        initSettingShell(shell, false);
        const pwd = document.getElementById('probePwd') as HTMLInputElement;
        const btn = shell.querySelector<HTMLButtonElement>('[data-toggle-password="probePwd"]')!;
        expect(pwd.type).toBe('password');
        btn.click();
        expect(pwd.type).toBe('text');
        expect(btn.getAttribute('aria-pressed')).toBe('true');
        btn.click();
        expect(pwd.type).toBe('password');
        expect(btn.getAttribute('aria-pressed')).toBe('false');
    });
});

describe('脏态与原生开关联动', () => {
    it('控件编辑点亮未保存指示器，保存成功后清除', () => {
        const shell = mountShell();
        initSettingShell(shell, false);
        const indicator = document.getElementById('jhs-setting-dirty-indicator')!;
        expect(indicator.classList.contains('is-visible')).toBe(false);

        document
            .getElementById('probeSwitch')!
            .dispatchEvent(new Event('change', { bubbles: true }));
        expect(indicator.classList.contains('is-visible')).toBe(true);

        clearSettingsDirty();
        expect(indicator.classList.contains('is-visible')).toBe(false);
    });

    it('搜索框输入不点亮脏态', () => {
        const shell = mountShell();
        initSettingShell(shell, false);
        const search = document.getElementById('jhs-setting-search')!;
        search.dispatchEvent(new Event('input', { bubbles: true }));
        expect(
            document.getElementById('jhs-setting-dirty-indicator')!.classList.contains(
                'is-visible'
            )
        ).toBe(false);
    });

    it('原生 label[for] 点击切换 checkbox 开关', () => {
        const shell = mountShell();
        initSettingShell(shell, false);
        const sw = document.getElementById('probeSwitch') as HTMLInputElement;
        expect(sw.checked).toBe(false);
        document.querySelector<HTMLLabelElement>('label[for="probeSwitch"]')!.click();
        expect(sw.checked).toBe(true);
    });
});

describe('控件读写适配', () => {
    it('select 写入数字时强制转字符串并自动同步选中项', () => {
        document.body.innerHTML =
            '<select id="probeSelect"><option value="10">10</option><option value="20">20</option></select>';
        setControlValue('probeSelect', 20);
        expect(getControlValue('probeSelect')).toBe('20');
        expect((document.getElementById('probeSelect') as HTMLSelectElement).selectedIndex).toBe(1);
    });

    it('开关读写兼容原生 checkbox', () => {
        document.body.innerHTML = '<input id="probeBox" type="checkbox" role="switch" />';
        setSwitchChecked('probeBox', true);
        expect(getSwitchChecked('probeBox')).toBe(true);
        setSwitchChecked('probeBox', false);
        expect(getSwitchChecked('probeBox')).toBe(false);
    });

    it('控件缺失时安全返回空值', () => {
        expect(getControlValue('missing')).toBe('');
        expect(getSwitchChecked('missing')).toBe(false);
        expect(() => setControlValue('missing', 1)).not.toThrow();
        expect(() => setSwitchChecked('missing', true)).not.toThrow();
    });
});

/** 取样式表中某个顶层规则块的声明部分。 */
function cssRule(css: string, selector: string): string {
    const start = css.indexOf(`${selector} {`);
    expect(start, `${selector} 规则应存在`).toBeGreaterThan(-1);
    return css.slice(start, css.indexOf('}', start));
}

describe('快捷键面板', () => {
    it('总开关使用原生 role=switch checkbox', () => {
        const html = jsxToString(createElement(ShortcutPanel, { panelName: 'shortcut-panel' }));
        expect(html).toMatch(
            /<input[^>]*id="shortcutEnabled"[^>]*type="checkbox"[^>]*role="switch"/
        );
        expect(html).not.toContain('sl-switch');
    });

    it('标题栏铺满并与其他面板 720px 内容宽对齐；工具栏与键帽走语义令牌', () => {
        const css = readFileSync(path.resolve('src/styles/setting-plugin.css'), 'utf8');
        const header = cssRule(
            css,
            '.jhs-settings-shell #shortcut-panel > .jhs-set-panel-header'
        );
        expect(header).toContain('width: 100%');
        expect(header).toContain('max-width: 768px');

        const toolbar = cssRule(css, '.shortcut-toolbar');
        expect(toolbar).toContain('var(--jhs-set-surface)');
        expect(toolbar).toContain('var(--jhs-set-border)');

        const darkKeys = cssRule(css, '.jhs-settings-shell--dark .shortcut-keys kbd');
        expect(darkKeys).toContain('background: #2b3344');
        expect(darkKeys).toContain('color: #e2e8f0');
    });

    it('回填期间的 change 不点亮脏态，结束后用户编辑才点亮', () => {
        const shell = mountShell();
        initSettingShell(shell, false);
        const indicator = document.getElementById('jhs-setting-dirty-indicator')!;
        const probe = document.getElementById('probeSwitch')!;

        setSettingsHydrating(shell, true);
        expect(shell.dataset.hydrating).toBe('1');
        probe.dispatchEvent(new Event('change', { bubbles: true }));
        expect(indicator.classList.contains('is-visible')).toBe(false);

        setSettingsHydrating(shell, false);
        expect(shell.dataset.hydrating).toBeUndefined();
        expect(indicator.classList.contains('is-visible')).toBe(false);

        probe.dispatchEvent(new Event('change', { bubbles: true }));
        expect(indicator.classList.contains('is-visible')).toBe(true);
    });
});
