/**
 * R8 负例：平台依赖业务上下文（规范 3.3.5「平台严禁依赖任何业务上下文」、
 * 4.2 依赖矩阵 Platform → Domain/Application ✗）。
 *
 * 违规点：platform 引用 plugins。平台是纯技术能力，可以依赖共享内核与
 * 第三方基础库，但不得认识任何业务概念。
 */
import { orderTotal } from '../plugins/orders/order';

export function reportTotal(): number {
    return orderTotal();
}
