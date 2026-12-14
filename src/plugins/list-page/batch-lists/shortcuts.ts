/** 批量清单窗口的快捷目标选择：名称含「等待更新」的清单集合。 */
import { DEFAULT_LIST_MERGE_PATTERN, parseListName } from '@kernel/list-merge';

import type { BatchListChoice } from '@types-app/batch-lists';
import { AUTO_FAVORITE_KEYWORD } from '@plugins/video-lists-tag/video-lists-tag.contract';

/** 内置序号规则；只用于排序实体清单，不改写用户配置。 */
const DEFAULT_PATTERN = new RegExp(DEFAULT_LIST_MERGE_PATTERN);

/**
 * 选择「加入等待更新并收藏」的目标：
 * 1. 名称精确等于「等待更新」的集合最优先（合并组或裸名实体清单）。
 * 2. 其次选择名称含该关键词的合并组，按集合成员序号由执行器顺序分配。
 * 3. 未合并时按末尾序号升序取最靠前的实体清单，与集合顺序一致。
 */
export function findPendingUpdateChoice(choices: readonly BatchListChoice[]): BatchListChoice | undefined {
    const exact = choices.find((choice) => (choice.group?.base ?? choice.name).trim() === AUTO_FAVORITE_KEYWORD);
    if (exact) return exact;
    const groups = choices.filter((choice) => choice.group?.base.includes(AUTO_FAVORITE_KEYWORD));
    if (groups.length > 0) return groups[0];
    return [...choices]
        .filter((choice) => choice.name.includes(AUTO_FAVORITE_KEYWORD))
        .sort((left, right) => {
            const leftNum = parseListName(left.name, DEFAULT_PATTERN)?.num ?? 0;
            const rightNum = parseListName(right.name, DEFAULT_PATTERN)?.num ?? 0;
            return leftNum - rightNum || left.name.localeCompare(right.name, 'zh-CN', { numeric: true });
        })[0];
}
