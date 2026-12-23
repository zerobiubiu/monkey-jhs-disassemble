/**
 * StorageRevision — 统一跨标签页通知与存储修订号总线（Storage V2 基础设施）。
 *
 * 合并原 `BroadcastChannel('channel-refresh')` 与 `jhs-storage-revision` 双通道，
 * 以**单一底层通道**承载全部跨标签页信号，杜绝重复广播与漏清缓存：
 * - `kind: 'revision'`：数据修订号（`revision`）与设置修订号（`settingsRevision`）
 *   独立单调递增，按写入类型分流失效对应缓存（doc/39）；
 * - `kind: 'refresh'`：显式跨标签刷新信号（由 `window.refresh()` 发出，列表页等订阅刷新）。
 *
 * 设计原则：
 * - 修订号采用「时间戳下限 + 自增」的单调值，跨会话/跨标签页天然可比（doc/81 P1-02）。
 * - 同一标签页内 `saveSetting` / 黑名单写路径直接更新或清空自身缓存，
 *   不再依赖不会回送自身的 BroadcastChannel。
 * - 幂等：多次 init 安全，destroy 后不再广播或回调。
 */

/** 统一跨标签页通知通道名。 */
const REVISION_CHANNEL = 'jhs-storage-revision';

/** 统一跨标签页消息格式。 */
type CrossTabMessage =
    | {
          kind: 'revision';
          /** 数据修订号（car_list / 清单等写入）。 */
          revision: number;
          /**
           * 设置修订号（仅设置写入递增）。
           *
           * doc/39：设置与数据必须分开计数 —— 否则任何一次写库都会连带失效设置缓存，
           * 使下次设置读取落到 IndexedDB 并排在写事务之后（详情弹窗打开被旧操作拖住）。
           */
          settingsRevision: number;
          /** 发送方标签页 ID（排除自身广播）。 */
          senderId: string;
      }
    | {
          kind: 'refresh';
          /** 发送方标签页 ID（排除自身广播）。 */
          senderId: string;
      };

export class StorageRevision {
    private revision = 0;
    private settingsRevision = 0;
    private channel: BroadcastChannel | null = null;
    private readonly senderId = Math.random().toString(36).slice(2, 10);
    private callbacks: Array<(newRevision: number) => void> = [];
    private settingsCallbacks: Array<(newSettingsRevision: number) => void> = [];
    private refreshCallbacks: Array<() => void> = [];

    /** 当前修订号。 */
    get current(): number {
        return this.revision;
    }

    /**
     * 初始化：创建 BroadcastChannel 并监听远程通知。
     * 幂等：多次调用安全。
     */
    init(): void {
        if (this.channel) return;
        try {
            this.channel = new BroadcastChannel(REVISION_CHANNEL);
            this.channel.addEventListener('message', (event: MessageEvent) => {
                const msg = event.data as CrossTabMessage | null;
                if (!msg || msg.senderId === this.senderId) return;
                if (msg.kind === 'refresh') {
                    this.fireRefreshCallbacks();
                    return;
                }
                if (msg.kind !== 'revision') return;
                // 数据修订号：car_list / 清单等写入（**不**连带失效设置缓存，doc/39）
                if (typeof msg.revision === 'number' && msg.revision > this.revision) {
                    this.revision = msg.revision;
                    this.fireCallbacks(this.callbacks, msg.revision);
                }
                // 设置修订号：仅设置写入递增，独立失效设置缓存
                if (
                    typeof msg.settingsRevision === 'number' &&
                    msg.settingsRevision > this.settingsRevision
                ) {
                    this.settingsRevision = msg.settingsRevision;
                    this.fireCallbacks(this.settingsCallbacks, msg.settingsRevision);
                }
            });
        } catch {
            /* BroadcastChannel 不可用时静默降级 */
        }
    }

    /**
     * 生成单调递增的修订号：至少比当前大 1，且不小于当前毫秒时间戳。
     *
     * 时间戳下限保证新打开的标签页（本地计数从 0 开始）发出的修订号远大于
     * 旧实现的会话内计数（1/2/3…）；`current + 1` 保证同一毫秒内连续写入也严格递增。
     * 边界：若长寿命页面在同一毫秒内连续写入超过墙钟推进，其值会短暂超前于
     * 新页面的 Date.now()；正常写入频率下不触发，不为此引入持久化计数。
     * @param current 当前修订号
     * @returns 下一个修订号
     */
    private nextRevision(current: number): number {
        return Math.max(current + 1, Date.now());
    }

    /**
     * 递增修订号并广播到其他标签页。
     * @returns 新修订号
     */
    increment(): number {
        this.revision = this.nextRevision(this.revision);
        this.postMessage({
            kind: 'revision',
            revision: this.revision,
            settingsRevision: this.settingsRevision,
            senderId: this.senderId
        });
        return this.revision;
    }

    /**
     * 递增**设置**修订号并广播（仅设置写入调用，doc/39）。
     *
     * 与 `increment()` 分开：数据写入不得连带失效设置缓存。
     *
     * @returns 新的设置修订号
     */
    incrementSettings(): number {
        this.settingsRevision = this.nextRevision(this.settingsRevision);
        this.postMessage({
            kind: 'revision',
            revision: this.revision,
            settingsRevision: this.settingsRevision,
            senderId: this.senderId
        });
        return this.settingsRevision;
    }

    /** 广播显式跨标签刷新信号（原 `BroadcastChannel('channel-refresh')` 的 `refresh`）。 */
    notifyRefresh(): void {
        this.postMessage({
            kind: 'refresh',
            senderId: this.senderId
        });
    }

    /** 统一发送出口（通道不可用时静默降级）。 */
    private postMessage(message: CrossTabMessage): void {
        try {
            this.channel?.postMessage(message);
        } catch {
            /* 广播失败不影响本地状态 */
        }
    }

    /** 当前设置修订号。 */
    get currentSettings(): number {
        return this.settingsRevision;
    }

    /**
     * 注册远程**设置**变更回调（其他标签页写入设置时触发）。
     *
     * @param callback 回调接收新的设置修订号
     * @returns 退订函数
     */
    onSettingsChange(callback: (newSettingsRevision: number) => void): () => void {
        this.settingsCallbacks.push(callback);
        return () => {
            this.settingsCallbacks = this.settingsCallbacks.filter((cb) => cb !== callback);
        };
    }

    /**
     * 注册显式远程刷新回调（其他标签页调用 `window.refresh()` 时触发）。
     *
     * @param callback 刷新回调
     * @returns 退订函数
     */
    onRefresh(callback: () => void): () => void {
        this.refreshCallbacks.push(callback);
        return () => {
            this.refreshCallbacks = this.refreshCallbacks.filter((cb) => cb !== callback);
        };
    }

    /**
     * 逐个回调执行（单个回调报错不影响其余）。
     *
     * @param list 回调列表
     * @param value 传入回调的值
     */
    private fireCallbacks(list: Array<(value: number) => void>, value: number): void {
        for (const cb of [...list]) {
            try {
                cb(value);
            } catch (err) {
                console.error('[StorageRevision] 回调执行失败', err);
            }
        }
    }

    /** 逐个执行刷新回调（单个回调报错不影响其余）。 */
    private fireRefreshCallbacks(): void {
        for (const cb of [...this.refreshCallbacks]) {
            try {
                cb();
            } catch (err) {
                console.error('[StorageRevision] 刷新回调执行失败', err);
            }
        }
    }

    /**
     * 注册远程修订号变更回调（其他标签页写入时触发）。
     * 回调接收新修订号，用于失效本地缓存。
     * @returns 退订函数
     */
    onRemoteChange(callback: (newRevision: number) => void): () => void {
        this.callbacks.push(callback);
        return () => {
            this.callbacks = this.callbacks.filter((cb) => cb !== callback);
        };
    }

    /** 清理资源。幂等。 */
    destroy(): void {
        this.channel?.close();
        this.channel = null;
        this.callbacks.length = 0;
        this.settingsCallbacks.length = 0;
        this.refreshCallbacks.length = 0;
    }
}

/** 全局单例（main.tsx 启动时 init）。 */
export const storageRevision = new StorageRevision();
