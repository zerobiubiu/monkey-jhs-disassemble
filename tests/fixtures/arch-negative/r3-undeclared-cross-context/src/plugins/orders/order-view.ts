/**
 * R3 负例：未在白名单登记的跨域边（规范 4.1 R3 / 4.3「上下文间默认严格隔离」）。
 *
 * 违规点：orders 域直接引用 lists 域的内部实现，且该域对未出现在
 * `arch/boundary-whitelist.json` 中。
 */
import { readList } from '../lists/vlt-internal';

export function showOrderLists(): string[] {
    return readList();
}
