/**
 * 正例对照：orders 域经清单域的**公开契约入口**消费其能力（合规）。
 *
 * 与 `r4-bypass-contract` 夹具的差异仅在于引用目标：契约入口 vs 内部实现。
 * 本夹具必须 PASS —— 证明门禁不是恒红。
 */
import { readList } from '../lists/lists.contract';

export function showOrderLists(): string[] {
    return readList();
}
