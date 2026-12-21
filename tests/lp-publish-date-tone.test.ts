// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TaskSupervisor } from '@platform/runtime/task-supervisor';
import {
    applyPublishDateTone,
    initPublishDates,
    refreshPublishDateTones
} from '@plugins/list-page/lp-publish-date';

const NOW = new Date(2026, 11, 21, 23, 59, 59);

function card(date: string): HTMLElement {
    const item = document.createElement('div');
    item.className = 'item';
    item.innerHTML = '<a class="box"><div class="meta"></div></a>';
    item.querySelector('.meta')!.textContent = date;
    return item;
}

afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
});

describe('视频流发布日期', () => {
    it.each([
        ['2026-12-21', '0', '今天'],
        ['2026-12-22', '1', '+1天'],
        ['2026-12-23', '2', '+2天'],
        ['2026-12-24', '3', '+3天'],
        ['2026-12-25', '4', '+4天'],
        ['2026-12-26', '5', '+5天'],
        ['2026-12-27', '6', '+6天'],
        ['2026-12-28', '7', '+7天'],
        ['2026-12-29', '8', '+8天'],
        ['2026-12-30', '8', '+9天'],
        ['2027-01-20', '8', '+30天'],
        ['2026-12-21 12:34', '0', '今天'],
        ['2026-12-22T12:34:56', '1', '+1天']
    ])('%s：第 8 天后只固定色阶，不截断倒计时', (date, tone, countdown) => {
        const item = card(`\n  ${date}\n`);
        applyPublishDateTone([item], NOW);
        const meta = item.querySelector<HTMLElement>('.meta')!;
        const badge = meta.querySelector<HTMLElement>('.jhs-publish-date')!;
        expect(meta.dataset.jhsPublishTone).toBe(tone);
        expect(badge.dataset.jhsCountdown).toBe(countdown);
        expect(badge.querySelector<HTMLElement>('.jhs-publish-date__countdown')!.dataset.jhsCountdown).toBe(countdown);
        expect(badge.querySelector('.jhs-publish-date__date')!.textContent).toBe(`\n  ${date}\n`);
        expect(meta.textContent).toBe(`\n  ${date}\n`);
    });

    it.each(['2026-12-20', '2027-02-29', '2027-02-30', '待定', ''])('过去或无效日期「%s」保留原节点', (text) => {
        const item = card(text);
        const meta = item.querySelector('.meta')!;
        const original = meta.firstChild;
        applyPublishDateTone([item], NOW);
        expect(meta.firstChild).toBe(original);
        expect(meta.textContent).toBe(text);
        expect(meta.hasAttribute('data-jhs-publish-tone')).toBe(false);
        expect(meta.querySelector('.jhs-publish-date')).toBeNull();
    });

    it('重新处理和跨年只更新同一枚胶囊，到期后原样还原日期节点', () => {
        const item = card('2027-01-01');
        const meta = item.querySelector('.meta')!;
        const original = meta.firstChild;
        applyPublishDateTone([item], NOW);
        const badge = meta.querySelector<HTMLElement>('.jhs-publish-date')!;
        expect(badge.dataset.jhsCountdown).toBe('+11天');
        applyPublishDateTone([item], NOW);
        applyPublishDateTone([item], new Date(2026, 11, 23));
        expect(meta.querySelectorAll('.jhs-publish-date')).toHaveLength(1);
        expect(meta.querySelector('.jhs-publish-date .jhs-publish-date')).toBeNull();
        expect(meta.querySelectorAll('.jhs-publish-date__date')).toHaveLength(1);
        expect(meta.firstElementChild).toBe(badge);
        expect(badge.dataset.jhsCountdown).toBe('+9天');
        applyPublishDateTone([item], new Date(2026, 11, 31, 23, 59));
        expect(badge.dataset.jhsCountdown).toBe('+1天');
        applyPublishDateTone([item], new Date(2027, 0, 2));
        expect(meta.firstChild).toBe(original);
        expect(meta.hasAttribute('data-jhs-publish-tone')).toBe(false);
        expect(meta.children).toHaveLength(0);
    });

    it('去掉评分文本首尾 NBSP/空白，保持星级与分值左对齐', () => {
        const item = card('2026-12-21');
        item.querySelector('a')!.insertAdjacentHTML(
            'afterbegin',
            '<div class="score"><span class="value"><span class="score-stars">★</span>&nbsp; 4.6分, 由120人評價 &nbsp;</span></div>'
        );
        applyPublishDateTone([item], NOW);
        const value = item.querySelector<HTMLElement>('.score .value')!;
        expect(value.querySelector('.score-stars')!.textContent).toBe('★');
        expect([...value.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join('')).toBe(
            '4.6分, 由120人評價'
        );
        applyPublishDateTone([item], NOW);
        expect(value.textContent).toBe('★4.6分, 由120人評價');
    });

    it('兼容旧版单行徽标并避免多层嵌套', () => {
        const item = card('');
        const meta = item.querySelector<HTMLElement>('.meta')!;
        meta.innerHTML = '<span class="jhs-publish-date" data-jhs-countdown="旧">2026-12-24</span>';
        applyPublishDateTone([item], NOW);
        expect(meta.querySelectorAll('.jhs-publish-date')).toHaveLength(1);
        expect(meta.querySelector('.jhs-publish-date .jhs-publish-date')).toBeNull();
        expect(meta.querySelector('.jhs-publish-date__date')!.textContent).toBe('2026-12-24');
        expect(meta.querySelector('.jhs-publish-date__countdown')!.getAttribute('data-jhs-countdown')).toBe('+3天');
        expect(meta.textContent).toBe('2026-12-24');
    });

    it('站点复用卡片替换日期时清掉旧状态，跳过非直系日期', () => {
        const item = card('2026-12-23');
        const meta = item.querySelector('.meta')!;
        meta.insertAdjacentHTML('afterend', '<section><div class="meta">2026-12-22</div></section>');
        applyPublishDateTone([item], NOW);
        expect(meta.querySelector('[data-jhs-countdown]')?.getAttribute('data-jhs-countdown')).toBe('+2天');
        meta.textContent = '2026-12-20';
        applyPublishDateTone([item], NOW);
        expect(item.querySelector('[data-jhs-publish-tone], .jhs-publish-date')).toBeNull();
    });

    it('仅处理主列表及推荐，闰年二月末按本地日历计数', () => {
        document.body.innerHTML = '<div class="movie-list"></div><div id="recommend-container"></div>';
        const [main, recommendation, other] = [card('2028-02-29'), card('2028-03-01'), card('2028-02-28')];
        document.querySelector('.movie-list')!.append(main);
        document.getElementById('recommend-container')!.append(recommendation);
        document.body.append(other);
        refreshPublishDateTones(new Date(2028, 1, 28, 23, 59));
        expect(main.querySelector('[data-jhs-countdown]')?.getAttribute('data-jhs-countdown')).toBe('+1天');
        expect(recommendation.querySelector('[data-jhs-countdown]')?.getAttribute('data-jhs-countdown')).toBe('+2天');
        expect(other.querySelector('.jhs-publish-date')).toBeNull();
    });

    it('无列表时等待晚到容器：处理首批卡片并继续监听新增，销毁后停止', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(NOW);
        const supervisor = new TaskSupervisor();
        document.body.innerHTML = '<section><div class="container"></div></section>';
        try {
            initPublishDates(supervisor);
            const list = document.createElement('div');
            list.className = 'movie-list h cols-4 vcols-8';
            const today = card('2026-12-21');
            const fourth = card('2026-12-25');
            list.append(today, fourth);
            document.querySelector('.container')!.append(list);
            await Promise.resolve();
            expect(today.querySelector('[data-jhs-countdown="今天"]')?.textContent).toBe('2026-12-21');
            expect(fourth.querySelector('[data-jhs-countdown="+4天"]')?.textContent).toBe('2026-12-25');
            const ninth = card('2026-12-29');
            list.append(ninth);
            await Promise.resolve();
            expect(ninth.querySelector('[data-jhs-countdown="+8天"]')?.textContent).toBe('2026-12-29');
            expect(list.querySelectorAll('.jhs-publish-date')).toHaveLength(3);
        } finally {
            supervisor.abort();
        }
        const late = card('2026-12-22');
        document.querySelector('.movie-list')!.append(late);
        await Promise.resolve();
        expect(late.querySelector('.jhs-publish-date')).toBeNull();
    });

    it('晚到列表位于新增包裹容器内时也会绑定', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(NOW);
        const supervisor = new TaskSupervisor();
        document.body.innerHTML = '<section><div class="container"></div></section>';
        try {
            initPublishDates(supervisor);
            const wrapper = document.createElement('div');
            const list = document.createElement('div');
            list.className = 'movie-list';
            const cardEl = card('2026-12-24');
            list.append(cardEl);
            wrapper.append(list);
            document.querySelector('.container')!.append(wrapper);
            await Promise.resolve();
            expect(cardEl.querySelector('[data-jhs-countdown="+3天"]')?.textContent).toBe('2026-12-24');
        } finally {
            supervisor.abort();
        }
    });

    it('翻页追加和重排不会套娃；本地零点更新，销毁后停止处理', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(NOW);
        const supervisor = new TaskSupervisor();
        document.body.innerHTML = '<div class="movie-list h cols-4 vcols-8"></div><div class="movie-list"></div>';
        const [first, second] = document.querySelectorAll('.movie-list');
        const today = card('2026-12-21');
        first.append(today);
        try {
            initPublishDates(supervisor);
            const tomorrow = card('2026-12-22');
            const far = card('2026-12-31');
            first.append(tomorrow, today);
            second.append(far);
            await Promise.resolve();
            expect(today.querySelectorAll('.jhs-publish-date')).toHaveLength(1);
            expect(first.querySelector('[data-jhs-countdown="+1天"]')?.textContent).toBe('2026-12-22');
            expect(second.querySelector('[data-jhs-countdown="+10天"]')?.textContent).toBe('2026-12-31');
            await vi.advanceTimersByTimeAsync(1000);
            expect(today.querySelector('.jhs-publish-date')).toBeNull();
            expect(tomorrow.querySelector('[data-jhs-countdown="今天"]')?.textContent).toBe('2026-12-22');
            expect(far.querySelector('[data-jhs-countdown="+9天"]')?.textContent).toBe('2026-12-31');
        } finally {
            supervisor.abort();
        }
        const late = card('2026-12-28');
        first.append(late);
        await Promise.resolve();
        expect(late.querySelector('.jhs-publish-date')).toBeNull();
    });
});
