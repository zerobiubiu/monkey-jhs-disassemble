// @vitest-environment jsdom
/**
 * 收藏同步面板二次打开重绑回归（doc/81 P1-14）。
 *
 * 设置弹窗由 layer 每次打开重建 DOM。旧实现用模块级 guard 把「订阅引擎」与
 * 「绑定按钮」一起只执行一次，第二次打开后新 DOM 上的四个按钮全部没有
 * handler（进度条仍会刷新，造成按钮可用的错觉）。
 *
 * 本用例模拟：首次打开绑定 → 整体替换 body（同构新节点）→ 再次打开绑定
 * → 点击新的「开始同步」按钮。锁住两条不变量：
 * 1. DOM 绑定每次打开都重绑（点击新按钮 startSync 恰好 1 次）。
 * 2. 引擎订阅不累积（onSyncChange 只订阅 1 次）。
 */
import $ from 'jquery';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { bindFavSyncPanel } from '@plugins/setting/jhs-sync/fav-sync-bind';

const engine = vi.hoisted(() => ({
    onSyncChange: vi.fn(),
    getSession: vi.fn(() => ({ phase: 'idle', synced: 0, failed: [], skipped: 0, conflicts: [] })),
    getProgress: vi.fn(() => 0),
    getPhaseLabel: vi.fn(() => ''),
    isRunning: vi.fn(() => false),
    hasResumableSession: vi.fn(() => false),
    startSync: vi.fn(),
    resumeSync: vi.fn(() => true),
    pauseSync: vi.fn(),
    resetSync: vi.fn()
}));

vi.mock('@plugins/setting/jhs-sync/sync-engine', () => engine);
// 站点常量在模块加载时按 location 求值；jsdom 默认 localhost 会落进「请在 JavDB 站点」分支。
vi.mock('@constants/site', () => ({ isJavdbSite: true }));

/** 设置弹窗中收藏同步面板的同构 DOM（第二次打开时整体替换成这份）。 */
function panelHtml(): string {
    return `
        <div id="fav-sync-panel">
            <button id="fav-sync-start-btn">开始</button>
            <button id="fav-sync-resume-btn">继续</button>
            <button id="fav-sync-pause-btn">暂停</button>
            <button id="fav-sync-reset-btn">重置</button>
            <input id="favSyncInterval" value="500" />
            <div id="fav-sync-progress-bar"></div>
            <div id="fav-sync-phase"></div>
            <div id="fav-sync-report"></div>
            <span id="fav-sync-stat-synced"></span>
            <span id="fav-sync-stat-failed"></span>
            <span id="fav-sync-stat-skipped"></span>
            <span id="fav-sync-stat-conflicts"></span>
        </div>`;
}

beforeEach(() => {
    document.body.innerHTML = panelHtml();
    vi.stubGlobal('$', $);
    vi.stubGlobal('show', { ok: vi.fn(), error: vi.fn() });
    // utils.q 立即执行确认回调（面板确认框的替身）。
    vi.stubGlobal('utils', {
        q: vi.fn((_title: unknown, _content: unknown, confirm: () => void) => confirm()),
        closePage: vi.fn()
    });
    vi.clearAllMocks();
});

describe('收藏同步面板二次打开重绑（P1-14）', () => {
    it('弹窗重建 DOM 后新按钮仍绑定，且引擎只订阅一次', () => {
        bindFavSyncPanel();
        expect(engine.onSyncChange).toHaveBeenCalledTimes(1);

        // layer 重新渲染设置弹窗：旧节点整体丢弃，换成同构新节点。
        document.body.innerHTML = panelHtml();
        bindFavSyncPanel();

        $('#fav-sync-start-btn').trigger('click');

        expect(engine.startSync).toHaveBeenCalledTimes(1);
        expect(engine.startSync).toHaveBeenCalledWith(500);
        // 订阅保护仍然有效，不随每次打开累积监听器。
        expect(engine.onSyncChange).toHaveBeenCalledTimes(1);
    });
});
