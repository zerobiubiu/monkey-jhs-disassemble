// @vitest-environment jsdom
/**
 * 编号整理 —— /users/lists 数量解析与清单页总数回归测试。
 *
 * 锁定的旧行为：fetchAllUserLists 只读 anchor 的 "(N)"，但真实 /users/lists
 * 的数量在 li > span.meta（「501 部影片, 被點擊了…」）→ count 全为 null，
 * 强制校验因此全部跳过（成功 0 / 跳过 N）。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchJavdbPageHtml } from '@platform/net/util-fetch-html';
import { enumerateListVideos, fetchAllUserLists } from '@plugins/list-reflow/lr-data';

vi.mock('@platform/net/util-fetch-html', () => ({
    fetchJavdbPageHtml: vi.fn()
}));

const mockFetch = vi.mocked(fetchJavdbPageHtml);

const USER_LISTS_HTML = `<html><body>
<div id="lists"><ul>
  <li>
    <div class="column is-10">
      <a href="/users/list_detail?id=L1"><strong class="list-name">等待更新1</strong></a>
      <span class="meta">501 部影片, 被點擊了 2003 次</span>
    </div>
  </li>
  <li>
    <div class="column is-10">
      <a href="/users/list_detail?id=L2"><strong class="list-name">清单二</strong></a>
      <span class="meta">12 部影片, 被點擊了 8 次</span>
    </div>
  </li>
  <li>
    <div class="column is-10">
      <a href="/users/list_detail?id=L3">旧格式 (7)</a>
    </div>
  </li>
</ul></div>
</body></html>`;

const LIST_PAGE_HTML = `<html><body>
  <h2 class="title"><span class="section-name">等待更新1</span> 2 部影片</h2>
  <div class="movie-list h cols-4">
    <div class="item">
      <a href="/v/aaa111"><div class="video-title"><strong>ABC-001</strong> 标题一</div></a>
    </div>
    <div class="item">
      <a href="/v/bbb222"><div class="video-title"><strong>ABC-002</strong> 标题二</div></a>
    </div>
  </div>
</body></html>`;

beforeEach(() => {
    mockFetch.mockReset();
    vi.stubGlobal('clog', {
        log: vi.fn(),
        warn: vi.fn(),
        error: vi.fn()
    });
});

describe('/users/lists 数量与名称解析', () => {
    it('从 span.meta 读取「N 部影片」，名称取 strong.list-name；保留 (N) 兜底', async () => {
        mockFetch.mockResolvedValue(USER_LISTS_HTML);

        const lists = await fetchAllUserLists();

        expect(lists).toEqual([
            { listId: 'L1', name: '等待更新1', count: 501 },
            { listId: 'L2', name: '清单二', count: 12 },
            { listId: 'L3', name: '旧格式', count: 7 }
        ]);
    });
});

describe('清单页枚举总数', () => {
    it('读取标题「N 部影片」并解析卡片 videoId/番号', async () => {
        mockFetch.mockResolvedValue(LIST_PAGE_HTML);

        const result = await enumerateListVideos('L1');

        expect(result.expectedCount).toBe(2);
        expect(result.name).toBe('等待更新1');
        expect(result.videos).toEqual([
            { videoId: 'aaa111', designation: 'ABC-001' },
            { videoId: 'bbb222', designation: 'ABC-002' }
        ]);
    });
});
