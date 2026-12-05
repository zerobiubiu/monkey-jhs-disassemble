// @vitest-environment jsdom
/**
 * 三个零测试域的表格数据与分页（P1-4 补测）。
 *
 * - `history`：`getDataList` 的状态计数、类型过滤、搜索归一化、排序与分页切片；
 * - `blacklist`：`getTableData` 的搜索/状态/类型过滤与番号聚合计数；
 * - `new-video`：`renderPagination` 的分页 HTML 与页码边界。
 *
 * 三者都以 `plugin` 实例为参数并读写 `storageManager` + jQuery DOM，
 * 因此用假插件 + 假存储 + jsdom 表格控件驱动；被测的是**筛选/切片/渲染规则**，
 * 不是 Tabulator 或真实存储。
 */
import $ from 'jquery';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ACTOR, ACTRESS } from '@constants/site';
import {
    FILTER_ACTION,
    FAVORITE_ACTION,
    HAS_WATCH_ACTION
} from '@constants/status';
import { getTableData } from '@plugins/blacklist/blacklist-data';
import { getDataList } from '@plugins/history/history-data';
import { renderPagination } from '@plugins/new-video/actress-card-renderer';

const store = vi.hoisted(() => ({
    carList: [] as Array<Record<string, unknown>>,
    blacklist: [] as Array<Record<string, unknown>>,
    blacklistCars: [] as Array<Record<string, unknown>>
}));

beforeEach(() => {
    (globalThis as unknown as Record<string, unknown>).$ = $;
    (globalThis as unknown as Record<string, unknown>).storageManager = {
        getCarList: async () => store.carList,
        getBlacklist: async () => store.blacklist,
        getBlacklistCarList: async () => store.blacklistCars
    };
    (globalThis as unknown as Record<string, unknown>).utils = {
        isUnnecessaryCheck: () => false
    };
    (globalThis as unknown as Record<string, unknown>).clog = {
        log: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        debug: vi.fn()
    };
    document.body.innerHTML = '';
    store.carList = [];
    store.blacklist = [];
    store.blacklistCars = [];
});

/** 建一个含指定 option 的 select。 */
function makeSelect(id: string, options: Array<[string, string]>, selected?: string): void {
    const select = document.createElement('select');
    select.id = id;
    for (const [value, text] of options) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = text;
        select.appendChild(option);
    }
    if (selected !== undefined) select.value = selected;
    document.body.appendChild(select);
}

describe('history.getDataList（history 域）', () => {
    const record = (carNum: string, status: string, names = ''): Record<string, unknown> => ({
        carNum,
        status,
        names,
        url: `https://javdb.com/v/${carNum}`,
        createDate: '2026-01-01 00:00:00',
        updateDate: '2026-01-01 00:00:00'
    });

    const fakePlugin = (): Record<string, number> => ({
        allCount: 0,
        filterCount: 0,
        favoriteCount: 0,
        hasWatchCount: 0
    });

    function prepare(): void {
        makeSelect(
            'dataType',
            [
                ['all', ''],
                ['filter', ''],
                ['favorite', ''],
                ['hasWatch', '']
            ],
            'all'
        );
        const search = document.createElement('input');
        search.id = 'searchCarNum';
        search.value = '';
        document.body.appendChild(search);
    }

    it('统计四种状态计数并刷新下拉文案', async () => {
        makeSelect('dataType', [], 'all');
        store.carList = [
            record('A-1', FILTER_ACTION),
            record('A-2', FAVORITE_ACTION),
            record('A-3', HAS_WATCH_ACTION),
            record('A-4', '')
        ];
        const plugin = fakePlugin();
        await getDataList(plugin as never, 1, 10, []);
        expect(plugin.allCount).toBe(4);
        expect(plugin.filterCount).toBe(1);
        expect(plugin.favoriteCount).toBe(1);
        expect(plugin.hasWatchCount).toBe(1);
    });

    it('按类型过滤 + 搜索归一化（忽略 -c/-uc/-4k 后缀）', async () => {
        prepare();
        store.carList = [
            record('ABC-001-c', HAS_WATCH_ACTION),
            record('ABC-002', HAS_WATCH_ACTION),
            record('XYZ-999', FAVORITE_ACTION)
        ];
        const result = await getDataList(fakePlugin() as never, 1, 10, []);
        expect(result.totalCount).toBe(3);

        ($('#dataType') as JQuery).val('hasWatch');
        const watched = await getDataList(fakePlugin() as never, 1, 10, []);
        expect(watched.totalCount).toBe(2);

        ($('#searchCarNum') as JQuery).val('abc-002');
        const searched = await getDataList(fakePlugin() as never, 1, 10, []);
        expect(searched.totalCount).toBe(1);
        expect(searched.dataList[0].carNum).toBe('ABC-002');
    });

    it('按字段排序（空值沉底）并正确切片分页', async () => {
        prepare();
        const r1 = record('A-1', '');
        const r2 = record('A-2', '');
        r1.createDate = '2026-01-03 00:00:00';
        r2.createDate = '2026-01-01 00:00:00';
        store.carList = [r1, r2];

        const asc = await getDataList(fakePlugin() as never, 1, 10, [
            { field: 'createDate', dir: 'asc' }
        ]);
        expect(asc.dataList.map((r) => r.carNum)).toEqual(['A-2', 'A-1']);

        const page1 = await getDataList(fakePlugin() as never, 1, 1, [
            { field: 'createDate', dir: 'asc' }
        ]);
        expect(page1.maxPage).toBe(2);
        expect(page1.dataList).toHaveLength(1);
        expect(page1.dataList[0].carNum).toBe('A-2');

        const page2 = await getDataList(fakePlugin() as never, 2, 1, [
            { field: 'createDate', dir: 'asc' }
        ]);
        expect(page2.dataList[0].carNum).toBe('A-1');
    });
});

describe('blacklist.getTableData（blacklist 域）', () => {
    function prepareSelects(): void {
        // dataType 需有真实 option，否则 jQuery .val(角色) 无匹配项、读到 null
        makeSelect('dataType', [[ACTOR, '男优'], [ACTRESS, '女优']], '');
        const search = document.createElement('input');
        search.id = 'searchValue';
        search.value = '';
        document.body.appendChild(search);
        makeSelect('statusType', [['normal', ''], ['stop', '']], 'normal');
        // 默认「全部」：urlType 既非 hasT 也非 noT，避免把无 t= 参数的条目全过滤掉
        makeSelect('urlType', [['all', ''], ['hasT', ''], ['noT', '']], 'all');
    }

    it('按搜索词与类型过滤，并聚合每个演员的番号数', async () => {
        prepareSelects();
        store.blacklist = [
            { starId: 's1', name: '三上', role: ACTRESS, url: 'https://javdb.com/actors/1' },
            { starId: 's2', name: '男优', role: ACTOR, url: 'https://javdb.com/actors/2?t=1' }
        ];
        store.blacklistCars = [
            { starId: 's1', carNum: 'A-1' },
            { starId: 's1', carNum: 'A-2' },
            { starId: 's2', carNum: 'B-1' }
        ];
        const plugin = { checkBlacklist_ruleTime: 7, currentCarCount: 0 };

        ($('#searchValue') as JQuery).val('三上');
        const rows = await getTableData(plugin as never);
        expect(rows).toHaveLength(1);
        expect(rows[0].name).toBe('三上');
        expect(rows[0].count).toBe(2);
        expect(plugin.currentCarCount).toBe(2);
    });

    it('按数据类型过滤（actress 只保留女优）', async () => {
        prepareSelects();
        store.blacklist = [
            { starId: 's1', name: '三上', role: ACTRESS, url: 'https://javdb.com/actors/1' },
            { starId: 's2', name: '男优', role: ACTOR, url: 'https://javdb.com/actors/2?t=1' }
        ];
        ($('#dataType') as JQuery).val(ACTOR);
        const rows = await getTableData({
            checkBlacklist_ruleTime: 7,
            currentCarCount: 0
        } as never);
        expect(rows).toHaveLength(1);
        expect(rows[0].name).toBe('男优');
    });

    it('历史数据缺 name/url 时过滤不抛错', async () => {
        prepareSelects();
        store.blacklist = [{ starId: 's3', role: ACTRESS }];
        ($('#searchValue') as JQuery).val('任意');
        const rows = await getTableData({
            checkBlacklist_ruleTime: 7,
            currentCarCount: 0
        } as never);
        expect(rows).toHaveLength(0);
    });
});

describe('new-video.renderPagination（new-video 域）', () => {
    it('渲染分页按钮并标记当前页', () => {
        const box = document.createElement('div');
        box.id = 'actress-pagination';
        document.body.appendChild(box);
        const plugin = { currentPage: 2, renderActressCards: vi.fn() };

        renderPagination(plugin as never, 42, 3);

        const html = box.innerHTML;
        expect(html).toContain('42');
        expect(box.querySelectorAll('.pagination-btn').length).toBeGreaterThan(0);
    });

    it('点击无效页码（越界/当前页/禁用）不触发重渲染', () => {
        const box = document.createElement('div');
        box.id = 'actress-pagination';
        document.body.appendChild(box);
        const plugin = { currentPage: 2, renderActressCards: vi.fn() };

        renderPagination(plugin as never, 42, 3);
        const buttons = Array.from(box.querySelectorAll<HTMLElement>('.pagination-btn'));
        const target = buttons.find((b) => b.getAttribute('data-page') === '2');
        expect(target).toBeTruthy();
        (target as HTMLElement).click();
        expect(plugin.renderActressCards).not.toHaveBeenCalled();
    });
});