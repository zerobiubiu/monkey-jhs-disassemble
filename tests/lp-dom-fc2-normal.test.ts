// @vitest-environment jsdom
/**
 * FC2 常规化点击回归（doc/83）：列表页/瀑布流卡片点击不再分流 Fc2Plugin 弹窗，
 * FC2 与常规视频同走 utils.openPage（iframe 详情弹窗）/ window.open（新标签）；
 * 标题点击委托已移除，FC2 标题点击恢复原生 <a> 导航（不再 preventDefault）。
 */
import $ from 'jquery';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NO, YES } from '@constants/status';
import type { ListPagePlugin } from '@plugins/list-page-plugin';
import { bindClick, findCarNumAndHref } from '@plugins/list-page/lp-dom';

vi.mock('@constants/site', () => ({ isJavdbSite: true, isSearchOrUserPage: false, ACTOR: 'actor' }));

let settings: Record<string, string>;
let plugin: ListPagePlugin;
let openPage: ReturnType<typeof vi.fn>;
let openFc2Dialog: ReturnType<typeof vi.fn>;
let getBean: ReturnType<typeof vi.fn>;
let windowOpen: ReturnType<typeof vi.spyOn>;

/** 与现有 JavDB 列表卡片契约相同（.item > a.box > .cover / .video-title / .meta）。 */
function card(carNum: string): HTMLElement {
    const item = document.createElement('div');
    item.className = 'item';
    item.innerHTML = `<a class="box" href="/v/${carNum}" title="影片标题">
        <div class="cover"><img src="https://example.test/cover.jpg" /></div>
        <div class="video-title"><strong>${carNum}</strong> 影片标题</div><div class="meta">2026-12-04</div>
    </a>`;
    return item;
}

function clickEl(el: Element): MouseEvent {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    el.dispatchEvent(event);
    return event;
}

async function flushClick(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
}

beforeEach(() => {
    document.body.innerHTML = '<div class="movie-list"></div>';
    settings = { dialogOpenDetail: YES };
    openPage = vi.fn();
    openFc2Dialog = vi.fn();
    getBean = vi.fn(() => ({ openFc2Dialog }));
    windowOpen = vi.spyOn(window, 'open').mockImplementation(() => null);
    vi.stubGlobal('$', $);
    vi.stubGlobal('utils', { openPage });
    vi.stubGlobal('clog', { error: vi.fn() });
    vi.stubGlobal('storageManager', {
        getSetting: vi.fn(async (key?: string, fallback?: unknown) => key ? settings[key] ?? fallback : settings),
    });
    plugin = {
        findCarNumAndHref,
        getBean,
        parseMovieId: vi.fn(() => 'movie-id'),
    } as unknown as ListPagePlugin;
});

afterEach(() => {
    $(document).off('.jhsListCard');
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('FC2 卡片与常规视频同路径（doc/83）', () => {
    it('FC2 封面点击走 iframe 详情弹窗，不再调用 Fc2Plugin', async () => {
        const item = card('FC2-PPV-1234567');
        document.querySelector('.movie-list')!.append(item);
        await bindClick(plugin);
        clickEl(item.querySelector('.cover')!);
        await flushClick();
        expect(openPage).toHaveBeenCalledOnce();
        expect(openPage).toHaveBeenLastCalledWith('/v/FC2-PPV-1234567', 'FC2-PPV-1234567', true, expect.anything());
        expect(getBean).not.toHaveBeenCalled();
        expect(openFc2Dialog).not.toHaveBeenCalled();
    });

    it('dialogOpenDetail 关闭时 FC2 封面点击走新标签', async () => {
        settings.dialogOpenDetail = NO;
        const item = card('FC2-PPV-7654321');
        document.querySelector('.movie-list')!.append(item);
        await bindClick(plugin);
        clickEl(item.querySelector('.cover')!);
        await flushClick();
        expect(openPage).not.toHaveBeenCalled();
        expect(windowOpen).toHaveBeenCalledWith('/v/FC2-PPV-7654321', '_blank', 'noopener,noreferrer');
        expect(openFc2Dialog).not.toHaveBeenCalled();
    });

    it('FC2 标题点击统一走 iframe 详情弹窗，不再调用 Fc2Plugin', async () => {
        const item = card('FC2-PPV-1234567');
        document.querySelector('.movie-list')!.append(item);
        await bindClick(plugin);
        const event = clickEl(item.querySelector('.video-title')!);
        await flushClick();
        expect(event.defaultPrevented).toBe(true);
        expect(openPage).toHaveBeenCalledOnce();
        expect(getBean).not.toHaveBeenCalled();
        expect(openFc2Dialog).not.toHaveBeenCalled();
    });

    it('常规视频封面点击路径不变', async () => {
        const item = card('ABC-123');
        document.querySelector('.movie-list')!.append(item);
        await bindClick(plugin);
        clickEl(item.querySelector('.cover')!);
        await flushClick();
        expect(openPage).toHaveBeenLastCalledWith('/v/ABC-123', 'ABC-123', true, expect.anything());
        expect(openFc2Dialog).not.toHaveBeenCalled();
    });
});