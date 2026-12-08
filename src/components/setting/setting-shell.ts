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
    shell.classList.toggle('sl-theme-dark', isDark);
    shell.classList.toggle('jhs-settings-shell--dark', isDark);
    shell.classList.toggle('sl-theme-light', !isDark);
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
 * 标记设置壳层正在回填初始值。
 *
 * 回填期间 Shoelace 控件初始化会异步发出 `sl-change`，这些事件不代表用户
 * 编辑；`markSettingsDirty` 与壳层脏态监听据此跳过。结束回填时顺带清除
 * 指示器，保证打开弹层不会一进来就显示「有未保存的更改」。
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
    const searchInput = root.querySelector<HTMLElement>(`#${SEARCH_INPUT_ID}`);
    const rawTerm = (searchInput as { value?: unknown } | null)?.value;
    const term = (typeof rawTerm === 'string' ? rawTerm : '').trim().toLowerCase();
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

    const search = shell.querySelector<HTMLElement>(`#${SEARCH_INPUT_ID}`);
    if (search) {
        for (const eventName of ['sl-input', 'input', 'sl-clear', 'change']) {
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

    // 点标签切换 sl-switch（跨 shadow DOM 的 label[for] 不会原生联动）。
    shell.addEventListener('click', (event: Event) => {
        const target = event.target as HTMLElement | null;
        const label = target?.closest<HTMLLabelElement>('label[for]');
        if (!label) return;
        const control = document.getElementById(label.htmlFor);
        if (!control) return;
        if (control.tagName === 'SL-SWITCH') {
            const switchControl = control as HTMLElement & { checked: boolean };
            switchControl.checked = !switchControl.checked;
            shell.querySelector(`#${DIRTY_INDICATOR_ID}`)?.classList.add('is-visible');
            return;
        }
        // 自定义元素的宿主不可聚焦；调用其 focus() 转交内部 shadow 控件。
        if (control.tagName.startsWith('SL-')) {
            (control as HTMLElement & { focus?: () => void }).focus?.();
        }
    });

    // 可访问名称：`<label for>` 对自定义元素宿主无效（非 labelable），
    // 把文案写入 Shoelace 的 `label` 属性，由内部表单控件获得名称；
    // 内部 label 元素在 CSS 中视觉隐藏，不产生重复文案。
    for (const label of shell.querySelectorAll<HTMLLabelElement>('.setting-label > label[for]')) {
        const control = document.getElementById(label.htmlFor);
        if (!control || !control.tagName.startsWith('SL-') || control.hasAttribute('label')) {
            continue;
        }
        const text = (label.textContent ?? '').trim();
        if (text) control.setAttribute('label', text);
    }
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