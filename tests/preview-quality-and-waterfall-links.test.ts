// @vitest-environment jsdom
/**
 * 画质选择与瀑布流 URL 解析（零测试域补测，P1-4）。
 *
 * 覆盖两个此前完全没有测试引用的域：
 *   - `preview-video`：`selectAvailableVideoQuality` 的降级优先级
 *   - `list-waterfall`：`findNextUrl` / `toAbsolute` 的链接解析
 *
 * 选这两个函数是因为它们是各域的**纯决策点**：画质选错会导致播放失败，
 * 下一页解析错会导致瀑布流无限重复或中断，且都不依赖网络。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { VIDEO_QUALITY_LIST } from '@constants/video-quality';
import { findNextUrl, toAbsolute } from '@plugins/list-waterfall/lw-fetch';
import { selectAvailableVideoQuality } from '@plugins/preview-video/domain/quality-selector';

describe('selectAvailableVideoQuality（preview-video 域）', () => {
    const qualities = VIDEO_QUALITY_LIST.map((opt) => opt.quality);

    it('期望画质可用时直接返回它', () => {
        expect(selectAvailableVideoQuality(['720', '1080'], '720')).toBe('720');
    });

    it('期望画质不可用时，按画质表降序取首个可用', () => {
        // 取画质表中最高档，确保与「降序首个可用」一致
        const best = qualities[qualities.length - 1];
        const second = qualities[qualities.length - 2];
        expect(selectAvailableVideoQuality([second, best], '不存在的档位')).toBe(best);
    });

    it('画质表里都没有匹配时回退到首个可用', () => {
        expect(selectAvailableVideoQuality(['unknown-a', 'unknown-b'], '1080')).toBe('unknown-a');
    });

    it('可用集合为空返回 null', () => {
        expect(selectAvailableVideoQuality([], '1080')).toBeNull();
    });

    it('空数组/未定义不被当作有可用画质', () => {
        expect(selectAvailableVideoQuality([], '')).toBeNull();
    });
});

describe('瀑布流链接解析（list-waterfall 域）', () => {
    beforeEach(() => {
        window.history.replaceState({}, '', '/tags?page=1');
    });

    it('findNextUrl 取下一页锚点 href，无锚点返回 null', () => {
        const withNext = document.createElement('div');
        withNext.innerHTML = '<a class="pagination-next" href="/tags?page=2">下一页</a>';
        expect(findNextUrl(withNext)).toBe('/tags?page=2');

        const withoutNext = document.createElement('div');
        withoutNext.innerHTML = '<a class="pagination-prev" href="/tags?page=0">上一页</a>';
        expect(findNextUrl(withoutNext)).toBeNull();
    });

    it('toAbsolute 把相对路径解析为当前源的绝对 URL', () => {
        expect(toAbsolute('/tags?page=2')).toBe(`${location.origin}/tags?page=2`);
        expect(toAbsolute('tags?page=2')).toBe(`${location.origin}/tags?page=2`);
    });

    it('toAbsolute 保留已是绝对的 URL', () => {
        expect(toAbsolute('https://javdb.com/tags?page=3')).toBe('https://javdb.com/tags?page=3');
    });
});