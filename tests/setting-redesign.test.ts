// @vitest-environment jsdom
/**
 * 设置中心重构测试（Shoelace 壳层）。
 *
 * 锁住四类用户可感知契约：
 * 1. `SettingDialog` 输出新壳层（shell / 搜索 / 12 个带图标的 tab / sl-button）；
 * 2. 明暗主题类切换；
 * 3. 全局设置搜索过滤、未保存脏态指示、标签点击切换 sl-switch；
 * 4. 控件读写适配（sl-select 数字强制字符串、sl-switch / checkbox 双兼容）。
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

/** 最小壳层夹具：搜索 + 两组侧栏 + 两个面板 + 开关 + 脏态指示器。 */
function mountShell(): HTMLElement {
    document.body.innerHTML = `
        <div class="jhs-settings-shell">
            <aside class="jhs-settings-sidebar">
                <sl-input id="jhs-setting-search"></sl-input>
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
                </div>
                <div class="content-panel" id="cache-panel">
                    <div class="setting-item">清理缓存条目</div>
                </div>
                <sl-switch id="probeSwitch"></sl-switch>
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
    it('渲染壳层、搜索框、12 个带图标的 tab 与 sl-button 保存按钮', () => {
        const html = renderDialog();
        expect(html).toContain('class="jhs-settings-shell"');
        expect(html).toContain('id="jhs-setting-search"');
        expect(html).toContain('slot="prefix"');
        expect(html.match(/<button[^>]*data-panel="/g)).toHaveLength(12);
        expect(html.match(/jhs-set-nav-icon/g)).toHaveLength(12);
        expect(html).toContain('<sl-button id="saveBtn" variant="primary" size="small">');
        expect(html).toContain('id="jhs-setting-dirty-indicator"');
        expect(html).toContain('class="jhs-set-footer"');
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
        shell.insertAdjacentHTML(
            'beforeend',
            '<div class="setting-item"><span class="setting-label">' +
                '<label for="probeInput">请求超时</label></span><sl-input id="probeInput"></sl-input></div>'
        );
        // layui 的 success(layero) 首参是 jQuery 包装对象，真实节点在 [0]
        const layero = { 0: shell, length: 1 };
        expect(() => initSettingShell(layero, true)).not.toThrow();

        expect(shell.classList.contains('sl-theme-dark')).toBe(true);
        expect(document.getElementById('probeInput')!.getAttribute('label')).toBe('请求超时');

        const search = document.getElementById('jhs-setting-search') as HTMLElement & {
            value: string;
        };
        search.value = '缓存';
        search.dispatchEvent(new Event('input', { bubbles: true }));
        expect(document.querySelector<HTMLElement>('[data-panel="base-panel"]')!.style.display).toBe(
            'none'
        );

        document
            .getElementById('probeSwitch')!
            .dispatchEvent(new Event('sl-change', { bubbles: true }));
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
    it('暗色挂 sl-theme-dark，亮色只挂 sl-theme-light', () => {
        const shell = mountShell();
        applyShellTheme(shell, true);
        expect(shell.classList.contains('sl-theme-dark')).toBe(true);
        expect(shell.classList.contains('jhs-settings-shell--dark')).toBe(true);
        expect(shell.classList.contains('sl-theme-light')).toBe(false);

        applyShellTheme(shell, false);
        expect(shell.classList.contains('sl-theme-dark')).toBe(false);
        expect(shell.classList.contains('sl-theme-light')).toBe(true);
    });
});

describe('全局设置搜索', () => {
    it('关键词过滤侧栏并高亮命中设置行', () => {
        const shell = mountShell();
        initSettingShell(shell, false);
        const search = document.getElementById('jhs-setting-search') as HTMLElement & {
            value: string;
        };
        search.value = '缓存';
        search.dispatchEvent(new Event('input', { bubbles: true }));

        const baseTab = document.querySelector<HTMLElement>('[data-panel="base-panel"]')!;
        const cacheTab = document.querySelector<HTMLElement>('[data-panel="cache-panel"]')!;
        expect(baseTab.style.display).toBe('none');
        expect(cacheTab.style.display).toBe('');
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
        // 模拟真实 tab 点击：同步切换 content-panel 显隐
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

        const search = document.getElementById('jhs-setting-search') as HTMLElement & {
            value: string;
        };
        search.value = '缓存';
        search.dispatchEvent(new Event('input', { bubbles: true }));

        expect(scrollIntoView).toHaveBeenCalledTimes(1);
        expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
    });

    it('清空关键词恢复全部侧栏项', () => {
        const shell = mountShell();
        initSettingShell(shell, false);
        const search = document.getElementById('jhs-setting-search') as HTMLElement & {
            value: string;
        };
        search.value = '缓存';
        search.dispatchEvent(new Event('input', { bubbles: true }));
        search.value = '';
        search.dispatchEvent(new Event('sl-clear', { bubbles: true }));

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

describe('基础面板画质下拉', () => {
    it('画质下拉带空值占位提示（空串时展示默认自动最高画质）', () => {
        const html = jsxToString(
            createElement(BasePanel, {
                panelName: 'base-panel',
                qualityOptionsHtml: '',
                isJavdbSite: true
            })
        );
        expect(html).toContain('id="videoQuality"');
        expect(html).toContain('placeholder="默认（自动最高画质）"');
    });
});

describe('脏态与标签联动', () => {
    it('控件编辑点亮未保存指示器，保存成功后清除', () => {
        const shell = mountShell();
        initSettingShell(shell, false);
        const indicator = document.getElementById('jhs-setting-dirty-indicator')!;
        expect(indicator.classList.contains('is-visible')).toBe(false);

        document
            .getElementById('probeSwitch')!
            .dispatchEvent(new Event('sl-change', { bubbles: true }));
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

    it('点标签切换 sl-switch', () => {
        const shell = mountShell();
        initSettingShell(shell, false);
        const sw = document.getElementById('probeSwitch') as HTMLElement & {
            checked: boolean;
        };
        sw.checked = false;
        document.querySelector('label[for="probeSwitch"]')!.dispatchEvent(
            new MouseEvent('click', { bubbles: true })
        );
        expect(sw.checked).toBe(true);
    });

    it('把行标签文案写入 Shoelace label 属性（跨 shadow 可访问名称）', () => {
        document.body.innerHTML = `
            <div class="jhs-settings-shell">
                <div class="content-panel" id="base-panel">
                    <div class="setting-item">
                        <div class="setting-meta">
                            <span class="setting-label"><label for="probeInput">请求超时</label></span>
                        </div>
                        <div class="form-content">
                            <sl-input id="probeInput"></sl-input>
                        </div>
                    </div>
                    <sl-switch id="probeSwitch"></sl-switch>
                </div>
            </div>
        `;
        const shell = document.querySelector<HTMLElement>('.jhs-settings-shell')!;
        initSettingShell(shell, false);
        expect(document.getElementById('probeInput')!.getAttribute('label')).toBe('请求超时');
        // 无对应标签的控件不注入空 label
        expect(document.getElementById('probeSwitch')!.hasAttribute('label')).toBe(false);
    });
});

describe('控件读写适配', () => {
    it('sl-select 写入数字时强制转字符串', () => {
        document.body.innerHTML =
            '<sl-select id="probeSelect"><sl-option value="20">20</sl-option></sl-select>';
        setControlValue('probeSelect', 20);
        expect(getControlValue('probeSelect')).toBe('20');
        expect(typeof getControlValue('probeSelect')).toBe('string');
    });

    it('sl-select 写入时同步 option 的可视选中态', () => {
        document.body.innerHTML =
            '<sl-select id="probeSelect">' +
            '<sl-option value="10">10</sl-option>' +
            '<sl-option value="20">20</sl-option>' +
            '</sl-select>';
        const select = document.getElementById('probeSelect') as HTMLElement & {
            setSelectedOptions?: (options: HTMLElement[]) => void;
        };
        const options = [...document.querySelectorAll<HTMLElement>('sl-option')];
        for (const option of options) {
            (option as HTMLElement & { value: string }).value =
                option.getAttribute('value') ?? '';
        }
        let received: HTMLElement[] = [];
        select.setSelectedOptions = (selected) => {
            received = selected;
        };
        setControlValue('probeSelect', 20);
        expect(received).toHaveLength(1);
        expect((received[0] as HTMLElement & { value: string }).value).toBe('20');
    });

    it('开关读写兼容 sl-switch 与原生 checkbox', () => {
        document.body.innerHTML =
            '<sl-switch id="probeSwitch"></sl-switch><input id="probeBox" type="checkbox" />';
        setSwitchChecked('probeSwitch', true);
        expect(getSwitchChecked('probeSwitch')).toBe(true);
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
    it('总开关使用 sl-switch，不再渲染 input.jhs-toggle', () => {
        const html = jsxToString(createElement(ShortcutPanel, { panelName: 'shortcut-panel' }));
        expect(html).toMatch(
            /<sl-switch[^>]*id="shortcutEnabled"[^>]*class="shortcut-switch"[^>]*size="small"/
        );
        expect(html).not.toContain('jhs-toggle');
        expect(html).not.toContain('type="checkbox"');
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

    it('回填期间的 sl-change 不点亮脏态，结束后用户编辑才点亮', () => {
        const shell = mountShell();
        initSettingShell(shell, false);
        const indicator = document.getElementById('jhs-setting-dirty-indicator')!;
        const probe = document.getElementById('probeSwitch')!;

        setSettingsHydrating(shell, true);
        expect(shell.dataset.hydrating).toBe('1');
        probe.dispatchEvent(new Event('sl-change', { bubbles: true }));
        expect(indicator.classList.contains('is-visible')).toBe(false);

        setSettingsHydrating(shell, false);
        expect(shell.dataset.hydrating).toBeUndefined();
        expect(indicator.classList.contains('is-visible')).toBe(false);

        probe.dispatchEvent(new Event('sl-change', { bubbles: true }));
        expect(indicator.classList.contains('is-visible')).toBe(true);
    });
});