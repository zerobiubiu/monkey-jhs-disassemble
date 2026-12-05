/** R5 负例：与 a.ts 互相 import 构成环（规范 4.1 R5 / 7.3「依赖环必须立即修复」）。 */
import { fromA } from './a';

export function fromB(): string {
    return `b+${fromA()}`;
}
