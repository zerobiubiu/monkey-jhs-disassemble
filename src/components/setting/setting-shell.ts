/**
 * 设置壳层 DOM 控制：双主题类、全局设置搜索、未保存脏态指示。
 *
 * 与 React 组件解耦（壳层由 `jsxToString` 生成 HTML 后注入 layer），
 * 只在弹层打开后由 `SettingPlugin.openSettingDialog` 调用一次。
 */

import { CONTROL_EVENT_NAMES } from '@plugins/setting/setting-control-io';

/**
 * layer 弹层回调首参形态：原生元素，或 jQuery 包装对象（真实节点在 `[0]`）。
 * layui 的 `layer.open({ success: (layero) => … })` 传的是后者。
 */
export type LayerElementLike = Element | { 0?: unknown; length?: number } | null | undefined;

/** 脏态指示器 id。 */
const DIRTY_INDICATOR_ID = 'jhs-setting-dirty-indicator';
/** 搜索框 id。 */
const SEARCH_INPUT_ID = 'jhs-setting-search';
/** 搜索命中行的标记类。 */
const ROW_HIT_CLASS = 'jhs-set-row-hit';

/**
 * 给壳层挂载明暗主题类。
 * @param shell 设置壳层根元素
 * @param isDark 是否暗色（JavDB dataset.theme=dark 或 MissAV 原生 Nord）
 */
export function applyShellTheme(shell: HTMLElement, isDark: boolean): void {
    shell.classList.toggle('jhs-settings-shell--dark', isDark);
    shell.classList.toggle('jhs-settings-shell--light', !isDark);
}



/** 点亮脏态指示器；回填（hydrating）期间跳过，避免打开即误亮。 */
export function markSettingsDirty(): void {
    const shell = document.querySelector<HTMLElement>('.jhs-settings-shell');
    if (shell?.dataset.hydrating === '1') return;
    document
        .querySelector(`#${DIRTY_INDICATOR_ID}`)
        ?.classList.add('is-visible');
}

/** 清除脏态指示器（保存成功后调用）。 */
export function clearSettingsDirty(): void {
    document
        .querySelector(`#${DIRTY_INDICATOR_ID}`)
        ?.classList.remove('is-visible');
}

/**
 * 标记设置壳层正在回填初始值，避免异步 `loadForm()` 期间触发脏态误亮。
 * 结束回填时顺带清除指示器。
 * @param layerEl 壳层根元素，或包含它的 layer 根元素，或两者的 jQuery 包装对象
 * @param hydrating 是否处于回填中
 */
export function setSettingsHydrating(layerEl: LayerElementLike, hydrating: boolean): void {
    const root = toLayerElement(layerEl);
    if (!root) return;
    const shell = root.classList.contains('jhs-settings-shell')
        ? root
        : root.querySelector<HTMLElement>('.jhs-settings-shell');
    if (!shell) return;
    if (hydrating) {
        shell.dataset.hydrating = '1';
        return;
    }
    delete shell.dataset.hydrating;
    clearSettingsDirty();
}



/**
 * 过滤侧栏与高亮设置行。
 *
 * - 无关键词：恢复全部 tab；
 * - 有关键词：按「面板名 + 面板内文本」过滤侧栏项，并给命中的
 *   `.setting-item` 加高亮类；
 * - 当前面板无命中时自动切到第一个有命中的面板。
 * @param root 设置壳层根元素
 */
function filterSettings(root: HTMLElement): void {
    const searchInput = root.querySelector<HTMLInputElement>(`#${SEARCH_INPUT_ID}`);
    const term = (searchInput?.value ?? '').trim().toLowerCase();
    const clearBtn = root.querySelector<HTMLButtonElement>('[data-jhs-search-clear]');
    if (clearBtn) clearBtn.hidden = term === '';
    const tabs = [...root.querySelectorAll<HTMLElement>('.side-menu-item')];
    let firstVisible: HTMLElement | null = null;
    let activeVisible = false;
    const activeTab = tabs.find((tab) => tab.classList.contains('active'));

    for (const tab of tabs) {
        const panelId = tab.dataset.panel ?? '';
        const panel = document.getElementById(panelId);
        const haystack = `${tab.textContent ?? ''} ${panel?.textContent ?? ''}`.toLowerCase();
        const visible = term === '' || haystack.includes(term);
        tab.style.display = visible ? '' : 'none';
        if (visible) {
            firstVisible ??= tab;
            if (tab === activeTab) activeVisible = true;
        }
    }

    for (const group of root.querySelectorAll<HTMLElement>('.side-menu-group')) {
        const anyVisible = [...group.querySelectorAll<HTMLElement>('.side-menu-item')].some(
            (tab) => tab.style.display !== 'none'
        );
        group.style.display = anyVisible ? '' : 'none';
    }

    for (const row of document.querySelectorAll<HTMLElement>('.content-panel .setting-item')) {
        const hit = term !== '' && (row.textContent ?? '').toLowerCase().includes(term);
        row.classList.toggle(ROW_HIT_CLASS, hit);
    }

    if (term !== '' && !activeVisible && firstVisible) {
        firstVisible.click();
    }

    if (term === '') return;
    // 切面板之后再取：命中行可能落在刚刚切换出来的面板里。
    const visiblePanel = [...root.querySelectorAll<HTMLElement>('.content-panel')].find(
        (panel) => panel.style.display !== 'none'
    );
    const firstHit = visiblePanel?.querySelector<HTMLElement>(`.setting-item.${ROW_HIT_CLASS}`);
    if (firstHit && typeof firstHit.scrollIntoView === 'function') {
        firstHit.scrollIntoView({ block: 'nearest' });
    }
}

/**
 * 绑定全局设置搜索与脏态指示（幂等：同一壳层只绑定一次）。
 * @param shell 设置壳层根元素
 */
function bindShellEvents(shell: HTMLElement): void {
    if (shell.dataset.shellBound === '1') return;
    shell.dataset.shellBound = '1';

    const search = shell.querySelector<HTMLInputElement>(`#${SEARCH_INPUT_ID}`);
    if (search) {
        for (const eventName of ['input', 'search', 'change']) {
            search.addEventListener(eventName, () => filterSettings(shell));
        }
    }

    // 任意表单控件编辑 → 点亮未保存指示；搜索框自身不参与。
    for (const eventName of CONTROL_EVENT_NAMES) {
        shell.addEventListener(
            eventName,
            (event: Event) => {
                const target = event.target as HTMLElement | null;
                if (!target || target.closest('.jhs-settings-sidebar')) return;
                if (shell.dataset.hydrating === '1') return;
                shell.querySelector(`#${DIRTY_INDICATOR_ID}`)?.classList.add('is-visible');
            },
            true
        );
    }

    // 搜索清空钮与密码显隐切换（原生 `<label for>` 与开关点击已由浏览器直接处理）。
    shell.addEventListener('click', (event: Event) => {
        const target = event.target as HTMLElement | null;
        if (!target) return;

        const clearBtn = target.closest<HTMLButtonElement>('[data-jhs-search-clear]');
        if (clearBtn && search) {
            search.value = '';
            filterSettings(shell);
            search.focus();
            return;
        }

        const pwdBtn = target.closest<HTMLButtonElement>('[data-toggle-password]');
        if (pwdBtn) {
            const inputId = pwdBtn.dataset.togglePassword ?? '';
            const input = inputId ? document.getElementById(inputId) : null;
            if (input instanceof HTMLInputElement) {
                const reveal = input.type === 'password';
                input.type = reveal ? 'text' : 'password';
                pwdBtn.setAttribute('aria-pressed', reveal ? 'true' : 'false');
                pwdBtn.setAttribute('aria-label', reveal ? '隐藏密码' : '显示密码');
                pwdBtn.classList.toggle('is-revealed', reveal);
            }
        }
    });
}

/**
 * 把 layer 回调首参解包为原生元素；无法解包返回 null（不抛异常）。
 * @param layerEl 原生元素或 jQuery 包装对象
 */
export function toLayerElement(layerEl: LayerElementLike): HTMLElement | null {
    if (layerEl instanceof HTMLElement) return layerEl;
    if (layerEl === null || typeof layerEl !== 'object' || layerEl instanceof Element) return null;
    const first: unknown = layerEl[0];
    return first instanceof HTMLElement ? first : null;
}

/**
 * 初始化设置壳层：主题类 + 搜索 + 脏态指示。
 * @param layerEl 壳层根元素，或包含它的 layer 根元素，或两者的 jQuery 包装对象
 * @param isDark 是否暗色宿主主题
 */
export function initSettingShell(layerEl: LayerElementLike, isDark: boolean): void {
    const root = toLayerElement(layerEl);
    if (!root) return;
    const shell = root.classList.contains('jhs-settings-shell')
        ? root
        : root.querySelector<HTMLElement>('.jhs-settings-shell');
    if (!shell) return;
    applyShellTheme(shell, isDark);
    bindShellEvents(shell);
}