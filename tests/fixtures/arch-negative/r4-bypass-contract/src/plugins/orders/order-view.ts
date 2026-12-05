/**
 * R4 负例：跨域引用未命中公开契约入口（规范 4.3「跨上下文引用只允许命中契约入口」）。
 *
 * 违规点：orders 域引用 `lists/vlt-internal.ts`（内部实现），
 * 而非 `lists/lists.contract.ts`（唯一公开契约）。
 *
 * 注意：白名单里**已登记**该域对，故 R3 不报；本用例专门验证 R4 的契约入口判定。
 */
import { readList } from '../lists/vlt-internal';

export function showOrderLists(): string[] {
    return readList();
}
