/**
 * R2 负例：领域层依赖出站适配（规范 3.3.1「零 IO 零框架」、4.2 Domain → Outbound ✗）。
 *
 * 违规点：`domain/order.ts` 从 `../outbound/order-repo` 导入。
 * 仓储**接口**属于领域层，**实现**属于出站适配，方向必须反转。
 */
import { saveOrder } from '../outbound/order-repo';

export function createOrder(id: string): void {
    saveOrder(id);
}
