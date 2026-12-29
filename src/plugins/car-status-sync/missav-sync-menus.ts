/**
 * MissAV 跨站同步 —— GM 菜单注册（从 missav-status-tag-plugin.ts 拆分，P1-5）。
 *
 * 职责：注册三条 Tampermonkey 菜单命令
 *   1. 刷新标签
 *   2. 强制重新同步（清除水位线后重放全量/增量/归属清单）
 *   3. 诊断：转储消费侧状态（增量日志、全量快照、IDB 计数、内存水位）
 *
 * 为什么独立成模块：菜单注册是**入站适配**（Tampermonkey 命令 -> 用例），
 * 与插件的渲染/消费逻辑无关；它也把大段内联诊断代码从插件类里移出，
 * 让插件类只保留页面处理主流程。
 *
 * 依赖方向：本模块 → 插件实例（运行时调用其 consumeFull / consumeDeltaJournal / processAll / triggerManualSavedSync）；
 * 插件仅在 `handle()` 里调用本模块一次，不反向依赖实现细节。
 */
import { show } from '@platform/ui/toast';

import {
    GM_KEY_CAR_STATUS_DATA,
    GM_KEY_CAR_STATUS_DELTA,
    GM_KEY_CAR_STATUS_REVISION,
    MISSAV_DB_META_STORE,
    MISSAV_DB_SAVED_STORE,
    MISSAV_DB_STORE,
    MISSAV_SAVED_META_KEY,
    MISSAV_SYNC_META_KEY
} from '@plugins/car-status-sync/domain/car-status-config';
import { openLocalDB, clearAppliedRevision } from '@plugins/car-status-sync/car-status-db';
import {
    GM_KEY_MISSAV_SAVED_DATA,
    GM_KEY_MISSAV_SAVED_REVISION
} from '@plugins/car-status-sync/missav-saved-protocol';
import { clearMissavVltRevision } from '@plugins/car-status-sync/missav-vlt-db';
import type { CarStatusPayload } from '@plugins/car-status-sync/domain/car-status-config';
import type { MissavStatusTagPlugin } from '@plugins/car-status-sync/missav-status-tag-plugin';

/** 页面快捷按钮请求全量同步 MissAV 收藏的事件名（跨插件零耦合通信）。 */
export const MISSAV_SAVED_REQUEST_SYNC_EVENT = 'jhs-missav-saved-request-sync';
/** 全量同步状态广播事件名（detail: `{ syncing: boolean }`）。 */
export const MISSAV_SAVED_SYNC_STATE_EVENT = 'jhs-missav-saved-sync-state';

/**
 * 注册 MissAV 跨站同步相关的 GM 菜单命令与页内快捷同步事件监听。
 * @param plugin 插件实例（菜单/页内按钮回调复用其实例方法与内存水位）
 * @param signal 插件生命周期信号（abort 时解绑事件监听）
 */
export function registerMissavSyncMenus(plugin: MissavStatusTagPlugin, signal?: AbortSignal): void {
    // 1) 刷新标签
    try {
        GM_registerMenuCommand('🔄 MissAV 刷新标签', () => {
            plugin.processAll();
        });
    } catch {
        /* 某些环境不支持 GM_registerMenuCommand */
    }

    // 2) 强制重新同步：清除水位线后重新消费全量 + 增量 + 归属清单（恢复手段）
    try {
        GM_registerMenuCommand('🔄 强制重新同步（清除水位线）', () => {
            void (async () => {
                try {
                    show.ok('正在清除同步水位线...');
                    await Promise.all([clearAppliedRevision(), clearMissavVltRevision()]);
                    plugin.resetAppliedWatermarks();
                    show.ok('水位线已清除，开始重新消费...');
                    await plugin.consumeFull(undefined);
                    await plugin.consumeDeltaJournal(GM_getValue(GM_KEY_CAR_STATUS_DELTA));
                    await plugin.consumeVltLists(undefined);
                    await plugin.processAll();
                    show.ok('强制重新同步完成');
                } catch (err: unknown) {
                    show.error('强制重新同步失败: ' + (err instanceof Error ? err.message : String(err)));
                }
            })();
        });
    } catch {
        /* 某些环境不支持 GM_registerMenuCommand */
    }

    // 3) 手动同步 MissAV 自身收藏菜单与页内快捷按钮事件（仅在 top frame 注册，避免 iframe 重复注册）
    if (window.self === window.top) {
        let manualSyncInFlight = false;
        const dispatchSyncState = (syncing: boolean): void => {
            document.dispatchEvent(
                new CustomEvent(MISSAV_SAVED_SYNC_STATE_EVENT, { detail: { syncing } })
            );
        };
        const runManualSavedSync = async (): Promise<void> => {
            if (manualSyncInFlight) return;
            manualSyncInFlight = true;
            dispatchSyncState(true);
            try {
                await plugin.triggerManualSavedSync();
            } finally {
                manualSyncInFlight = false;
                dispatchSyncState(false);
            }
        };

        try {
            GM_registerMenuCommand('❤️ 同步 MissAV 自身收藏', () => {
                void runManualSavedSync();
            });
        } catch {
            /* 某些环境不支持 GM_registerMenuCommand */
        }
        if (!signal?.aborted) {
            document.addEventListener(
                MISSAV_SAVED_REQUEST_SYNC_EVENT,
                () => {
                    void runManualSavedSync();
                },
                { signal }
            );
        }
    }

    // 4) 诊断菜单：转储跨站同步消费侧状态（doc/191）
    try {
        GM_registerMenuCommand('🔍 诊断：跨站同步消费侧', () => {
            void (async () => {
                const delta = GM_getValue(GM_KEY_CAR_STATUS_DELTA);
                const data = GM_getValue(GM_KEY_CAR_STATUS_DATA) as
                    | Record<string, unknown>
                    | undefined;
                const savedGm = GM_getValue(GM_KEY_MISSAV_SAVED_DATA) as
                    | Record<string, unknown>
                    | undefined;
                const journal: unknown[] = Array.isArray(delta) ? delta : delta ? [delta] : [];
                let syncMeta: unknown = null;
                let carCount = -1;
                let savedCount = -1;
                let savedMeta: unknown = null;
                try {
                    const db = await openLocalDB();
                    try {
                        syncMeta = await new Promise((resolve) => {
                            const tx = db.transaction(MISSAV_DB_META_STORE, 'readonly');
                            const req = tx.objectStore(MISSAV_DB_META_STORE).get(MISSAV_SYNC_META_KEY);
                            req.onsuccess = () => resolve(req.result ?? null);
                            req.onerror = () => resolve(null);
                        });
                        carCount = await new Promise<number>((resolve) => {
                            const tx = db.transaction(MISSAV_DB_STORE, 'readonly');
                            const req = tx.objectStore(MISSAV_DB_STORE).count();
                            req.onsuccess = () => resolve(req.result);
                            req.onerror = () => resolve(-1);
                        });
                        savedCount = await new Promise<number>((resolve) => {
                            const tx = db.transaction(MISSAV_DB_SAVED_STORE, 'readonly');
                            const req = tx.objectStore(MISSAV_DB_SAVED_STORE).count();
                            req.onsuccess = () => resolve(req.result);
                            req.onerror = () => resolve(-1);
                        });
                        savedMeta = await new Promise((resolve) => {
                            const tx = db.transaction(MISSAV_DB_META_STORE, 'readonly');
                            const req = tx.objectStore(MISSAV_DB_META_STORE).get(MISSAV_SAVED_META_KEY);
                            req.onsuccess = () => resolve(req.result ?? null);
                            req.onerror = () => resolve(null);
                        });
                    } finally {
                        db.close();
                    }
                } catch {
                    /* IDB open may fail */
                }
                const info = {
                    site: 'missav',
                    origin: window.location.origin,
                    version: GM_info.script.version,
                    gmRevision: GM_getValue(GM_KEY_CAR_STATUS_REVISION, 0),
                    journal: {
                        length: journal.length,
                        lastEntries: journal.slice(-3).map((e: unknown) => {
                            const entry = e as Record<string, unknown>;
                            return {
                                action: entry?.action,
                                revision: entry?.revision ?? entry?.ts,
                                carNums: Array.isArray(entry?.items)
                                    ? (entry.items as Array<Record<string, unknown>>).map(
                                          (i) => i?.carNum
                                      )
                                    : undefined
                            };
                        })
                    },
                    fullSnapshot: data
                        ? {
                              revision: data.revision ?? data.ts,
                              count: data.count,
                              ready: data.ready
                          }
                        : null,
                    missavSaved: {
                        idb: { savedCount, savedMeta },
                        gmRevision: GM_getValue(GM_KEY_MISSAV_SAVED_REVISION, 0),
                        gmSnapshot: savedGm
                            ? {
                                  revision: savedGm.revision,
                                  count: savedGm.count,
                                  carCount: savedGm.carCount,
                                  ts: savedGm.ts,
                                  ready: savedGm.ready,
                                  sourceOrigin: savedGm.sourceOrigin ?? null
                              }
                            : null
                    },
                    idb: { syncMeta, carCount },
                    inMemory: plugin.getAppliedWatermarks()
                };
                const text = JSON.stringify(info, null, 2);
                console.log('[MissAV 诊断-消费侧]', text);
                try {
                    await navigator.clipboard.writeText(text);
                } catch {
                    /* clipboard may fail */
                }
                show.ok('诊断信息已输出到控制台并复制到剪贴板');
            });
        });
    } catch {
        /* ignore */
    }
}

/** 全量快照载荷类型（供调用方复用，避免重复 import 路径）。 */
export type { CarStatusPayload };