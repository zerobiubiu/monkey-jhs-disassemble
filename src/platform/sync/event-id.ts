/**
 * 事件标识生成 —— 领域事件 / 集成事件的唯一 ID（规范 5.7）。
 *
 * 规范要求集成事件「必须带唯一 ID、发生时间、聚合 ID、版本」，消费者据此幂等。
 * 进程内领域事件同样需要可去重标识（同一事实可能因重放/恢复被再次投递）。
 *
 * ## 为什么不用 `crypto.randomUUID()` 直接调用
 *
 * 用户脚本运行在旧版 Chromium / 非安全上下文中，`crypto.randomUUID` 可能缺失
 * （`crypto` 存在但无该方法）。此处做能力探测并回退到「时间戳 + 计数器 + 随机数」，
 * 保证任意环境都能生成**进程内唯一且跨标签页低碰撞**的 ID。
 *
 * 说明：这不是加密安全的 ID，仅用于去重与追踪；不要用于安全令牌。
 */

let counter = 0;

/**
 * 生成事件唯一 ID。
 * @param prefix 可选前缀（便于日志辨识，如 `car_list`）
 */
export function generateEventId(prefix = 'evt'): string {
    const cryptoObj = typeof crypto === 'undefined' ? undefined : (crypto as Crypto & {
        randomUUID?: () => string;
    });
    if (typeof cryptoObj?.randomUUID === 'function') {
        return `${prefix}:${cryptoObj.randomUUID()}`;
    }
    counter = (counter + 1) % 1_000_000;
    const random = Math.random().toString(36).slice(2, 10);
    return `${prefix}:${Date.now().toString(36)}-${counter.toString(36)}-${random}`;
}