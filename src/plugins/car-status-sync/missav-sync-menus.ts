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
import {
    GM_KEY_CAR_STATUS_DATA,
    GM_KEY_CAR_STATUS_DELTA,
    GM_KEY_CAR_STATUS_REVISION,
    MISSAV_DB_META_STORE,
    MISSAV_DB_STORE,
    MISSAV_SYNC_META_KEY
} from '@plugins/car-status-sync/domain/car-status-config';
import { openLocalDB, clearAppliedRevision } from '@plugins/car-status-sync/car-status-db';
import { clearMissavVltRevision } from '@plugins/car-status-sync/missav-vlt-db';
import type { CarStatusPayload } from '@plugins/car-status-sync/domain/car-status-config';
import type { MissavStatusTagPlugin } from '@plugins/car-status-sync/missav-status-tag-plugin';
import { show } from '@platform/ui/toast';

/** 清除本地水位线（修订号 + 跨站清单修订号）。 */
async function clearAppliedRevisionLocal(): Promise<void> {
    await clearAppliedRevision();
}

/**
 * 注册 MissAV 跨站同步相关的 GM 菜单命令。
 * @param plugin 插件实例（菜单回调复用其实例方法与内存水位）
 */
export function registerMissavSyncMenus(plugin: MissavStatusTagPlugin): void {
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
                    await Promise.all([clearAppliedRevisionLocal(), clearMissavVltRevision()]);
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

    // 3) 手动同步 MissAV 自身收藏菜单（仅在 top frame 注册，避免 iframe 重复注册）
    if (window.self === window.top) {
        try {
            GM_registerMenuCommand('❤️ 同步 MissAV 自身收藏', () => {
                void plugin.triggerManualSavedSync();
            });
        } catch {
            /* 某些环境不支持 GM_registerMenuCommand */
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
                const journal: unknown[] = Array.isArray(delta) ? delta : delta ? [delta] : [];
                let syncMeta: unknown = null;
                let carCount = -1;
                let mgt140: unknown = null;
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
                        mgt140 = await new Promise((resolve) => {
                            const tx = db.transaction(MISSAV_DB_STORE, 'readonly');
                            const req = tx.objectStore(MISSAV_DB_STORE).get('MGT-140');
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
                    idb: { syncMeta, carCount, MGT140: mgt140 },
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