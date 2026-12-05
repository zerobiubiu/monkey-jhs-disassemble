/**
 * R2 负例：领域层依赖应用层（规范 4.2 依赖矩阵 Domain → Application ✗）。
 *
 * 违规点：`domain/order.ts` 从 `../application/place-order` 导入。
 * 领域层零 IO 零框架、不知道外层存在（规范 3.3.1）。
 */
import { placeOrder } from '../application/place-order';

export const ORDER_ID = placeOrder();
