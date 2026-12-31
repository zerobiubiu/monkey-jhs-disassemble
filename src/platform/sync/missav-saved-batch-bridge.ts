/**
 * 本地「MissAV 收藏清单」与列表页批量操作之间的桥接端口。
 *
 * 通过 `platform/sync` 反转依赖，避免 `list-page` 直接 import `car-status-sync`：
 * - `MissavSavedListPageController` 启动时注册实现，销毁时注销；
 * - 列表页批量操作（`lp-batch.tsx`）在执行期间暂停后台自动补查、按需顺手补查未加载番号，
 *   全部完成后自动恢复后台补查。
 */

/** 补查未加载番号成功后返回的可写入卡片定位信息。 */
export interface ResolvedBatchMovie {
    carNum: string;
    url: string;
    publishTime?: string;
}

/** 虚拟清单页向批量操作暴露的控制端口。 */
export interface MissavSavedBatchBridge {
    /** 暂停后台自动补查（支持嵌套引用计数，不清除既有异常状态）。 */
    pauseBackgroundLookup(): void;
    /** 解除一次暂停；引用计数归零且此前处于运行态时自动恢复补查。 */
    resumeBackgroundLookup(): void;
    /** 按限流策略单条查询未加载番号（命中会同步写缓存与更新卡片 DOM）。 */
    resolveCarNum(carNum: string): Promise<ResolvedBatchMovie | null>;
}

let activeBridge: MissavSavedBatchBridge | null = null;

/** 注册或注销当前活跃虚拟清单页的批量桥接实现。 */
export function registerMissavSavedBatchBridge(bridge: MissavSavedBatchBridge | null): void {
    activeBridge = bridge;
}

/** 读取当前活跃的虚拟清单页桥接实现（非虚拟清单页返回 null）。 */
export function getMissavSavedBatchBridge(): MissavSavedBatchBridge | null {
    return activeBridge;
}
