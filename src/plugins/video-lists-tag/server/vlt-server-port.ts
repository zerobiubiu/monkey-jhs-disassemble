/**
 * 服务器 checkbox 变更端口 —— 破解 `vlt-server ⇄ vlt-checkbox` 运行时环（规范 4.3 第 4 步
 * 「需要反转依赖 → 端口 + 适配器」）。
 *
 * ## 为什么需要
 *
 * 重构前三方构成运行时环（`bun run check:arch` 的 R5 唯一存量违规）：
 *
 *   vlt-server ──(handleCheckboxChange)──► vlt-checkbox
 *        ▲                                      │
 *        └──────(enqueueServerCheckboxMutation)─┘
 *
 * `vlt-server` 在「服务器状态不确定」时回调 `handleCheckboxChange` 做本地兜底，
 * 而 `vlt-checkbox` 又需要向服务器入队变更。两个模块互为上下游，任何一方改动
 * 都必须同时理解另一方。
 *
 * ## 解法
 *
 * 把 `vlt-checkbox → vlt-server` 这一条边反转为**端口**：
 *   - 本文件只声明类型与一个可控实现槽（零依赖，不可能成环）；
 *   - `vlt-checkbox` 依赖本端口；
 *   - `vlt-server` 在模块初始化时注册真实实现（`registerServerMutationImpl`）。
 *
 * 初始化顺序安全：`vlt-server` 先 import `vlt-checkbox`（后者只依赖端口），
 * 随后自身模块体执行注册；端口的调用点全部发生在用户交互之后，远晚于注册。
 *
 * 若组合根忘记装配（实现槽为 null），调用会抛出明确错误而不是静默失败。
 */
import type { ListInfo, MovieInfo } from '@plugins/video-lists-tag/vlt-helpers';

/** 「入队一次服务器 checkbox 变更」的签名（与 vlt-server 的实现一致）。 */
export type EnqueueServerCheckboxMutation = (
    movieInfo: MovieInfo,
    listInfo: ListInfo,
    checked: boolean,
    input: HTMLInputElement | null,
    checkedBeforeMutation: boolean
) => Promise<void>;

/** 真实实现槽（由 vlt-server 在模块初始化时装配）。 */
let impl: EnqueueServerCheckboxMutation | null = null;

/**
 * 注册真实实现（只应由 `vlt-server` 调用一次）。
 * @param fn 入队实现
 */
export function registerServerMutationImpl(fn: EnqueueServerCheckboxMutation): void {
    impl = fn;
}

/**
 * 入队一次服务器 checkbox 变更。
 *
 * @throws 当实现尚未装配时抛出（组合根漏装配属编程错误，不应静默降级）
 */
export function enqueueServerCheckboxMutation(
    movieInfo: MovieInfo,
    listInfo: ListInfo,
    checked: boolean,
    input: HTMLInputElement | null,
    checkedBeforeMutation: boolean
): Promise<void> {
    if (!impl) {
        throw new Error('vlt 服务器变更端口尚未装配：vlt-server 未注册实现');
    }
    return impl(movieInfo, listInfo, checked, input, checkedBeforeMutation);
}