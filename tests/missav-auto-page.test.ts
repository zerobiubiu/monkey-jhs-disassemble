// @vitest-environment jsdom
/**
 * MissAV 列表页瀑布流纯函数模块（map-selectors.ts）回归测试。
 *
 * 覆盖（Task 1 简报）：
 * 1. findNextUrl：中文站 HTML（分页链接文本"下一页"）→ 返回该链接 href
 * 2. findNextUrl：英文站 HTML（文本"Next"）→ 返回 href
 * 3. findNextUrl：无分页链接 → null
 * 4. findNextUrl：有 ?page= 链接但文本不是 下一页/Next（如数字"2"）→ null
 * 5. extractThumbs：含 3 个 .thumbnail.group 的 HTML → 返回 3 个元素
 * 6. extractThumbs：无缩略图 → 空数组
 * 7. collectCarNums：a[alt="hmn-095-uncensored-leak"] → HMN-095（normalizeCarNum 归一化）
 * 8. collectCarNums：a[alt="fc2-ppv-4955762"] → FC2-PPV-4955762
 * 9. collectCarNums：无 alt 链接的缩略图被过滤（空字符串过滤）
 * 10. MAP_SEL.grid 常量值正确性
 *
 * 输入用 HTML 字符串片段 + new DOMParser().parseFromString(html, 'text/html') 构造。
 * environment: jsdom（文件级 pragma）——被测函数依赖 querySelectorAll / DOMParser。
 */
import { describe, expect, it } from 'vitest';
import {
    findNextUrl,
    extractThumbs,
    collectCarNums,
    liftDataSrcToSrc,
    MAP_SEL
} from '@plugins/missav-auto-page/map-selectors';
import { MissavAutoPagePlugin } from '@plugins/missav-auto-page/missav-auto-page-plugin';

const parse = (html: string): Document => new DOMParser().parseFromString(html, 'text/html');

/** 列表页最小 DOM：真实 grid class（含 Tailwind 冒号类）。 */
const LIST_PAGE_HTML = `
    <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5">
        <div class="thumbnail group"><a alt="hmn-095" href="/cn/hmn-095"></a></div>
    </div>`;
const NEXT_LINK_HTML = '<a href="https://missav.ws/?page=2" rel="next">下一页</a>';

describe('MissavAutoPagePlugin.handle（loader 注入条件）', () => {
    it('首页 .is-home 即使有下一页链接也不注入 loader / 加载全部按钮', async () => {
        document.body.innerHTML = `<div class="is-home">${LIST_PAGE_HTML}</div>${NEXT_LINK_HTML}`;
        const plugin = new MissavAutoPagePlugin();
        try {
            await plugin.handle();
            expect(document.querySelector('.jhs-map-loader')).toBeNull();
            expect(document.querySelector('.jhs-map-load-all-btn')).toBeNull();
            expect(plugin.loader).toBeNull();
        } finally {
            plugin.destroy();
            document.body.innerHTML = '';
        }
    });

    it('列表页无分页/下一页链接 → 不注入 loader，也不显示「已经到底了」', async () => {
        document.body.innerHTML = LIST_PAGE_HTML;
        const plugin = new MissavAutoPagePlugin();
        try {
            await plugin.handle();
            expect(document.querySelector('.jhs-map-loader')).toBeNull();
            expect(document.querySelector('.jhs-map-load-all-btn')).toBeNull();
            expect(plugin.nextUrl).toBeNull();
            expect(plugin.pagination.hasMore).toBe(false);
        } finally {
            plugin.destroy();
            document.body.innerHTML = '';
        }
    });

    it('列表页存在下一页链接 → 照常注入 loader 与加载全部按钮', async () => {
        document.body.innerHTML = `${LIST_PAGE_HTML}${NEXT_LINK_HTML}`;
        const plugin = new MissavAutoPagePlugin();
        try {
            await plugin.handle();
            const loader = document.querySelector('.jhs-map-loader');
            expect(loader).not.toBeNull();
            expect(plugin.loader).toBe(loader);
            expect(plugin.nextUrl).toBe('https://missav.ws/?page=2');
            expect(plugin.pagination.hasMore).toBe(true);
            expect(document.querySelector('.jhs-map-load-all-btn')).not.toBeNull();
            expect(loader!.classList.contains('jhs-map-no-more')).toBe(false);
        } finally {
            plugin.destroy();
            document.body.innerHTML = '';
        }
    });
});

describe('MissAV 分类页路径回归（详情页误判修复）', () => {
    /** 分类页正文：真实网格 + 下一页链接（站点分页结构）。 */
    const mountCategoryPage = (path: string): void => {
        window.history.replaceState({}, '', path);
        document.body.innerHTML = `${LIST_PAGE_HTML}${NEXT_LINK_HTML}`;
    };

    it.each(['/dm278/cn/chinese-subtitle', '/dm301/cn/today-hot'])(
        '分类页 %s 照常注入 loader 与「加载全部」按钮',
        async (path) => {
            mountCategoryPage(path);
            const plugin = new MissavAutoPagePlugin();
            try {
                await plugin.handle();
                expect(document.querySelector('.jhs-map-loader')).not.toBeNull();
                expect(plugin.nextUrl).toBe('https://missav.ws/?page=2');
                expect(document.querySelector('.jhs-map-load-all-btn')).not.toBeNull();
            } finally {
                plugin.destroy();
                document.body.innerHTML = '';
                window.history.replaceState({}, '', '/');
            }
        }
    );

    it.each(['/cn/ipzz-931', '/dm26/cn/fcp-097'])('视频详情页 %s 仍不注入 loader', async (path) => {
        mountCategoryPage(path);
        const plugin = new MissavAutoPagePlugin();
        try {
            await plugin.handle();
            expect(document.querySelector('.jhs-map-loader')).toBeNull();
            expect(plugin.nextUrl).toBeNull();
        } finally {
            plugin.destroy();
            document.body.innerHTML = '';
            window.history.replaceState({}, '', '/');
        }
    });
});

describe('findNextUrl', () => {
    it('中文站：分页链接文本为"下一页"时返回其 href', () => {
        const doc = parse(
            '<div>' +
                '<a href="https://missav.ws/?page=2" rel="next">下一页</a>' +
                '</div>'
        );
        expect(findNextUrl(doc)).toBe('https://missav.ws/?page=2');
    });

    it('英文站：分页链接文本为"Next"时返回其 href', () => {
        const doc = parse(
            '<div>' +
                '<a href="https://missav.ws/?page=2" rel="next">Next</a>' +
                '</div>'
        );
        expect(findNextUrl(doc)).toBe('https://missav.ws/?page=2');
    });

    it('无分页链接时返回 null', () => {
        const doc = parse('<div><a href="https://missav.ws/">首页</a></div>');
        expect(findNextUrl(doc)).toBeNull();
    });

    it('有 ?page= 链接但文本不是 下一页/Next（如数字"2"）时返回 null', () => {
        const doc = parse(
            '<div>' +
                '<a href="https://missav.ws/?page=1">1</a>' +
                '<a href="https://missav.ws/?page=2">2</a>' +
                '<a href="https://missav.ws/?page=3">3</a>' +
                '</div>'
        );
        expect(findNextUrl(doc)).toBeNull();
    });
});

describe('extractThumbs', () => {
    it('含 3 个 .thumbnail.group 时返回 3 个元素', () => {
        const doc = parse(
            '<div class="grid">' +
                '<div class="thumbnail group"><a alt="hmn-095-uncensored-leak"></a></div>' +
                '<div class="thumbnail group"><a alt="ebod-857"></a></div>' +
                '<div class="thumbnail group"><a alt="fc2-ppv-4955762"></a></div>' +
                '</div>'
        );
        const thumbs = extractThumbs(doc.body);
        expect(thumbs).toHaveLength(3);
        expect(thumbs.every((el) => el.classList.contains('group'))).toBe(true);
    });

    it('无缩略图时返回空数组', () => {
        const doc = parse('<div class="grid"><div class="video-item"></div></div>');
        expect(extractThumbs(doc.body)).toEqual([]);
    });
});

describe('collectCarNums', () => {
    it('a[alt="hmn-095-uncensored-leak"] 归一化为 HMN-095', () => {
        const doc = parse(
            '<div class="thumbnail group"><a alt="hmn-095-uncensored-leak"></a></div>'
        );
        expect(collectCarNums(extractThumbs(doc.body))).toEqual(['HMN-095']);
    });

    it('a[alt="fc2-ppv-4955762"] 归一化为 FC2-PPV-4955762', () => {
        const doc = parse(
            '<div class="thumbnail group"><a alt="fc2-ppv-4955762"></a></div>'
        );
        expect(collectCarNums(extractThumbs(doc.body))).toEqual(['FC2-PPV-4955762']);
    });

    it('无 alt 链接的缩略图被过滤（空字符串过滤）', () => {
        const doc = parse(
            '<div class="grid">' +
                '<div class="thumbnail group"><a alt="ebod-857"></a></div>' +
                '<div class="thumbnail group"><a href="https://missav.ws/dm/xxx"></a></div>' +
                '<div class="thumbnail group"><a alt=""></a></div>' +
                '</div>'
        );
        expect(collectCarNums(extractThumbs(doc.body))).toEqual(['EBOD-857']);
    });
});

describe('MAP_SEL', () => {
    it('grid 常量值正确（CSS 转义冒号）', () => {
        // 源码中 \: 是 CSS 选择器转义，字符串值应为 \: 字面量
        expect(MAP_SEL.grid).toBe('div.grid.grid-cols-2.md\\:grid-cols-3.xl\\:grid-cols-4.gap-5');
    });

    it('thumb / nextLink 常量值正确', () => {
        expect(MAP_SEL.thumb).toBe('.thumbnail.group');
        expect(MAP_SEL.nextLink).toBe("a[href*='page=']");
    });
});

describe('liftDataSrcToSrc', () => {
    it('有 data-src 的 img：提升到 src', () => {
        const doc = parse(
            '<div class="thumbnail group"><img src="data:image/png;base64,xxx" data-src="https://fourhoi.com/abc-123/cover-t.jpg"></div>'
        );
        const lifted = liftDataSrcToSrc(doc);
        const img = doc.querySelector('img')!;
        expect(lifted).toBe(1);
        expect(img.getAttribute('src')).toBe('https://fourhoi.com/abc-123/cover-t.jpg');
    });

    it('无 data-src 的 img：不改动 src', () => {
        const doc = parse('<div class="thumbnail group"><img src="https://fourhoi.com/abc-123/cover-t.jpg"></div>');
        const lifted = liftDataSrcToSrc(doc);
        const img = doc.querySelector('img')!;
        expect(lifted).toBe(0);
        expect(img.getAttribute('src')).toBe('https://fourhoi.com/abc-123/cover-t.jpg');
    });

    it('混合：只提升有 data-src 的，返回提升数量', () => {
        const doc = parse(
            '<div class="thumbnail group"><img src="a" data-src="https://fourhoi.com/x/cover-t.jpg"></div>' +
                '<div class="thumbnail group"><img src="b"></div>' +
                '<div class="thumbnail group"><img src="c" data-src="https://fourhoi.com/y/cover-t.jpg"></div>'
        );
        const lifted = liftDataSrcToSrc(doc);
        const imgs = doc.querySelectorAll('img');
        expect(lifted).toBe(2);
        expect(imgs[0].getAttribute('src')).toBe('https://fourhoi.com/x/cover-t.jpg');
        expect(imgs[1].getAttribute('src')).toBe('b');
        expect(imgs[2].getAttribute('src')).toBe('https://fourhoi.com/y/cover-t.jpg');
    });
});