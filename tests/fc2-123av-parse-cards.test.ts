// @vitest-environment jsdom
/**
 * 123Av FC2 卡片解析（零测试域补测，P1-4）。
 *
 * `parseCards` 把 123Av 的列表 DOM 归一成站内 `RankingMovie`：
 *   - 番号：优先 `strong` 文本，否则从标题提取 `FC2-PPV-<数字>`，再否则取标题首词；
 *   - 番号统一补 `FC2-` 前缀（站点内格式）；
 *   - 封面优先 `data-src`（懒加载）再退回 `src`；
 *   - id 取 href 末段，无 href 时退回番号。
 *
 * 这些规则决定后续「打开详情 / 判断是否已看过」的键，错一位就会全站失配。
 */
import $ from 'jquery';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { parseCards } from '@plugins/fc2-123av/fc2-browse';

beforeAll(() => {
    (globalThis as unknown as Record<string, unknown>).$ = $;
    (globalThis as unknown as Record<string, unknown>).clog = {
        log: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
        debug: vi.fn()
    };
});

/** 用 HTML 构造 jQuery 容器（模拟 123Av 列表容器）。 */
function container(html: string): JQuery {
    return $(`<div>${html}</div>`);
}

describe('parseCards（fc2-123av 域）', () => {
    it('从 strong 取番号并保留 FC2 前缀，采集 href/封面/日期', () => {
        const $dom = container(`
            <div class="movie-list">
                <div class="item">
                    <a href="/fc2/1234567" title="标题一">
                        <img data-src="https://img.example/cover.jpg" src="placeholder.png">
                    </a>
                    <strong>FC2-1234567</strong>
                    <div class="meta">2026-01-01</div>
                </div>
            </div>
        `);
        const cards = parseCards({} as never, $dom);
        expect(cards).toHaveLength(1);
        expect(cards[0].number).toBe('FC2-1234567');
        expect(cards[0].id).toBe('1234567');
        expect(cards[0].origin_title).toBe('标题一');
        expect(cards[0].cover_url).toBe('https://img.example/cover.jpg');
        expect(cards[0].release_date).toBe('2026-01-01');
        expect(cards[0]._href).toBe('/fc2/1234567');
    });

    it('无 strong 时从标题提取 FC2-PPV 数字并归一为 FC2-<数字>', () => {
        const $dom = container(`
            <div class="movie-list">
                <div class="item">
                    <a href="/fc2/7654321">
                        <img src="https://img.example/plain.jpg">
                    </a>
                    <h3>FC2-PPV-7654321 某标题</h3>
                </div>
            </div>
        `);
        const cards = parseCards({} as never, $dom);
        expect(cards[0].number).toBe('FC2-7654321');
        expect(cards[0].cover_url).toBe('https://img.example/plain.jpg');
    });

    it('标题无 FC2 特征时取首词并补前缀', () => {
        const $dom = container(`
            <div class="movie-list">
                <div class="item">
                    <a href="/fc2/999">
                        <h3>1234567 其他标题</h3>
                    </a>
                </div>
            </div>
        `);
        const cards = parseCards({} as never, $dom);
        expect(cards[0].number).toBe('FC2-1234567');
    });

    it('既无番号也无 href 的节点被跳过', () => {
        const $dom = container('<div class="movie-list"><div class="item"><span>只有文字</span></div></div>');
        expect(parseCards({} as never, $dom)).toHaveLength(0);
    });

    it('多卡片按 DOM 顺序返回', () => {
        const $dom = container(`
            <div class="movie-list">
                <div class="item"><a href="/fc2/1"><strong>FC2-1</strong></a></div>
                <div class="item"><a href="/fc2/2"><strong>FC2-2</strong></a></div>
            </div>
        `);
        expect(parseCards({} as never, $dom).map((c) => c.number)).toEqual(['FC2-1', 'FC2-2']);
    });
});