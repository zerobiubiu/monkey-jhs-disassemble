/**
 * R8 负例：共享内核依赖平台（规范 3.3.5「共享内核对项目内任何上层出边为空」、
 * 4.2 依赖矩阵 Kernel → Platform ✗）。
 *
 * 违规点：kernel 引用 platform。共享内核只放跨上下文共享的领域原语
 * （ID / 金额 / 时间范围 / 状态 / 错误）与纯规则，不含 IO。
 */
import { queryDb } from '../platform/db';

export function loadOrderId(): string {
    return queryDb();
}
