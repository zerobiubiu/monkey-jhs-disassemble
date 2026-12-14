/** 批量清单快捷目标的纯选择规则；不触碰网站或账户。 */
import { describe, expect, it } from 'vitest';

import { findPendingUpdateChoice } from '@plugins/list-page/batch-lists/shortcuts';
import type { BatchListChoice } from '@types-app/batch-lists';

const pattern = '^(.+?)(\\d+)$';

function list(id: string, name: string, extra: Partial<BatchListChoice> = {}): BatchListChoice {
    return { id, name, url: `/lists/${id}`, ...extra };
}

function group(id: string, base: string): BatchListChoice {
    return list(id, base, {
        group: { base, pattern, excludeNames: [] },
        members: [{ id: `${id}-1`, name: `${base}1`, num: 1 }, { id: `${id}-2`, name: `${base}2`, num: 2 }]
    });
}

describe('批量清单快捷目标', () => {
    it('优先选择等待更新合并组，由执行器按集合序号分配成员', () => {
        const wait = group('group:等待更新', '等待更新');
        expect(findPendingUpdateChoice([list('7', '值得复盘'), wait])).toBe(wait);
    });

    it('精确名称优先于同关键词的相似组', () => {
        const similar = group('group:重看等待更新', '重看等待更新');
        const exact = group('group:等待更新', '等待更新');
        expect(findPendingUpdateChoice([similar, exact])).toBe(exact);
        expect(findPendingUpdateChoice([similar])).toBe(similar);
        const bare = list('8', '等待更新');
        expect(findPendingUpdateChoice([similar, bare])).toBe(bare);
    });

    it('未合并时按末尾序号升序取最靠前的实体清单', () => {
        const second = list('9', '等待更新2');
        const first = list('8', '等待更新1');
        expect(findPendingUpdateChoice([second, first])).toBe(first);
        expect(findPendingUpdateChoice([second, first, list('10', '等待更新')])?.name).toBe('等待更新');
    });

    it('没有等待更新清单时不提供快捷目标', () => {
        expect(findPendingUpdateChoice([list('7', '值得复盘'), group('group:值得复盘', '值得复盘')])).toBeUndefined();
    });
});
