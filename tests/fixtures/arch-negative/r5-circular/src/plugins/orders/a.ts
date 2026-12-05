/** R5 负例：与 b.ts 互相 import 构成环。 */
import { fromB } from './b';

export function fromA(): string {
    return `a+${fromB()}`;
}
