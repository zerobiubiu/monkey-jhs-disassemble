/**
 * 启动序列 · 运行时全局挂载（P2 从 `main.tsx` 提取）。
 *
 * 规范 3.3.6：组合根负责「创建适配器、仓储实现、事件总线、事务管理器」并装配；
 * 本模块就是装配动作的落点。`main.tsx` 只调用，不再自己 `new`。
 *
 * ## 为什么仍然挂 `window`
 *
 * 这是**零偏差约束**下的有意保留：原脚本（`archetype/jhs.user.js`）把
 * `utils` / `gmHttp` / `storageManager` / `clog` / `show` 等挂到 `window`，
 * 插件与第三方库（layer / Tabulator）通过全局访问它们。规范 1.1 要求
 * 「无隐式全局单例」，但直接移除会改变所有调用方的解析路径。
 *
 * 处理策略（P7 收敛）：
 *   1. 全局**只在此处挂载一次**（单一写入点，不再散落 `window.x = ...`）；
 *   2. `src/types/globals.d.ts` 提供精确类型，调用方有类型保障；
 *   3. 新增代码优先从模块 import，不再新增全局依赖。
 */
import { CommonUtil } from '@platform/util/common-util';
import { GmHttp } from '@platform/net/gm-http';
import { StorageManager } from '@platform/storage/storage-manager';
import { loadGfriends, filetreeDb } from '@platform/net/gfriends';
import { WebDavClient } from '@platform/net/webdav';
import { createLoading } from '@platform/ui/loading';
import { show } from '@platform/ui/toast';
import { encryptCredential, decryptCredential } from '@platform/net/webdav-crypto';

/** 跨标签页刷新/清缓存频道名（原 `G` → `refreshChannel`）。 */
const REFRESH_CHANNEL = 'channel-refresh';

/** 挂载存储与网络基础设施（`utils` / `gmHttp` / `storageManager` / GFriends / WebDAV）。 */
export function mountCoreGlobals(): void {
    window.utils = new CommonUtil();
    window.gmHttp = new GmHttp();
    window.storageManager = new StorageManager();
    window.loadGfriends = loadGfriends;
    window.filetreeDb = filetreeDb;
    window.WebDavClient = WebDavClient;
}

/** 挂载跨标签页刷新频道（`refresh` / 两个 clean 钩子）。 */
export function mountRefreshChannel(): void {
    const refreshChannel = new BroadcastChannel(REFRESH_CHANNEL);
    window.refresh = function () {
        refreshChannel.postMessage({ type: 'refresh' });
    };
    window.cleanCache_filter_actor_actress_car_list = function () {
        refreshChannel.postMessage({ type: 'cleanCache_filter_actor_actress_car_list' });
    };
    window.clean_cacheSettingObj = function () {
        refreshChannel.postMessage({ type: 'clean_cacheSettingObj' });
    };
}

/** 挂载 loading 与 toast（`window.loading` / `window.show`）。 */
export function mountUiGlobals(): void {
    window.loading = createLoading;
    window.show = show;
}

/** 挂载 WebDAV 加解密辅助（供 setting-plugin 通过 `window.encryptCredential` 访问）。 */
export function mountCredentialHelpers(): void {
    window.encryptCredential = encryptCredential;
    window.decryptCredential = decryptCredential;
}