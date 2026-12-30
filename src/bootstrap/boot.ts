/**
 * 启动序列 · 启动流程（P2 从 `main.tsx` 提取）。
 *
 * 规范 3.3.6：组合根不承载业务逻辑。原 `main.tsx` 末尾的 async IIFE 是完整的
 * 启动编排（页面判定 → CSS → 存储迁移 → 修订号 → 插件执行 → 自动备份 →
 * 诊断菜单 → 卸载销毁），抽到此处后 `main.tsx` 只剩装配调用。
 *
 * 顺序约束（**不可调整**，均有历史缺陷依据）：
 *   1. `initPageContext()` 必须**先于** `processCss()`（doc/139 Runtime V2：
 *      PluginManager 按 pageType 过滤，判定晚于 CSS 会导致不匹配插件注入样式）；
 *   2. 存储迁移失败**不能**拖垮启动序列，否则所有插件都不执行（doc/81 P2-7）；
 *   3. `storageRevision.onRemoteChange` 只清**数据**缓存、`onSettingsChange`
 *      只清**设置**缓存（doc/39：连带清理会造成详情页 iframe 写库后父页
 *      设置读取落到 IndexedDB，表现为「打开新视频弹窗要等旧操作落库」）；
 *   4. `autoBackup()` 在 `processPlugins()` 之后（需要插件已就绪）；
 *   5. `registerDiagnosticsMenu()` 在最后（诊断需要完整注册表）；
 *   6. `beforeunload` 销毁全部插件资源（doc/139：TaskSupervisor.abort）。
 */
import { invalidateCachesFor } from '@platform/storage/cache-invalidation';
import { storageRevision } from '@platform/storage/storage-revision';
import {
    LAZY_PERSISTENT_NAMESPACES,
    persistentDataStore
} from '@platform/storage/persistent-data-store';
import { migratePersistentData } from '@platform/storage/persistent-data-migration';
import { initPageContext, isMissavSavedListPath } from '@platform/runtime/page-context';
import { registerDiagnosticsMenu } from '@platform/ui/diagnostics/plugin-diagnostics';
import { show } from '@platform/ui/toast';
import { isJavdbSite } from '@constants/site';
import { ensureMissavSavedListShell } from '@plugins/car-status-sync/javdb-saved/missav-saved-list-page';
import type { PluginManager } from '@plugins/plugin-manager';

/**
 * 执行启动序列。
 *
 * @param pluginManager 已注册插件的管理器（由组合根创建）
 */
export async function runBootSequence(pluginManager: PluginManager): Promise<void> {
    try {
        // 页面判定先于 processCss（doc/139 Runtime V2：PluginManager 按 pageType 过滤）
        const ctx = initPageContext();
        window.isDetailPage = ctx.isDetailPage;
        window.isListPage = ctx.isListPage;
        // 虚拟「MissAV 收藏清单」页须在并发启动列表插件前同步建好影片列表容器
        if (isJavdbSite && isMissavSavedListPath()) {
            ensureMissavSavedListShell();
        }
        await pluginManager.processCss();

        // 版本化数据迁移（doc/135）：首次升级执行全部迁移，后续启动仅读版本号（~1ms）。
        if (isJavdbSite) {
            try {
                await storageManager.runMigrations();
            } catch (error: unknown) {
                window.clog.error('存储迁移失败，继续启动其余插件', error);
            }
            try {
                await persistentDataStore.initialize({
                    lazyNamespaces: LAZY_PERSISTENT_NAMESPACES
                });
                await migratePersistentData(persistentDataStore);
            } catch (error: unknown) {
                let migrationPhase: string | undefined;
                try {
                    migrationPhase = (
                        await persistentDataStore.getMeta<{ key: string; phase?: string }>(
                            'persistent-data-v1'
                        )
                    )?.phase;
                } catch {
                    migrationPhase = undefined;
                }
                if (
                    migrationPhase === 'verified' ||
                    migrationPhase === 'cleanup-pending' ||
                    migrationPhase === 'complete'
                ) {
                    persistentDataStore.activate();
                } else {
                    persistentDataStore.deactivate();
                }
                window.clog.error('大型持久数据迁移失败，将保留可用的持久数据路径', error);
            }
        }

        // 存储修订号追踪（doc/144 Storage V2：跨标签页缓存失效）
        storageRevision.init();
        storageRevision.onRemoteChange(() => {
            // doc/39：数据写入只清数据缓存，不连带清设置缓存
            invalidateCachesFor('data', storageManager);
        });
        storageRevision.onSettingsChange(() => {
            invalidateCachesFor('settings', storageManager);
        });

        if (isJavdbSite && /(^|;)\s*locale\s*=\s*en\s*($|;)/i.test(document.cookie)) {
            show.error('请切换到中文语言下才可正常使用本脚本', { duration: -1 });
        }

        await pluginManager.processPlugins();

        // 自动备份：插件执行后触发（每天第一次打开 / 每次打开，由设置控制）
        if (isJavdbSite) {
            const settingPlugin = pluginManager.getBean('SettingPlugin');
            if (settingPlugin) {
                settingPlugin
                    .autoBackup()
                    .catch((err: unknown) => window.clog.error('自动备份失败', err));
            }
        }

        // 插件诊断菜单（doc/133）
        registerDiagnosticsMenu(pluginManager);

        // 页面卸载时销毁所有插件资源（doc/139 Runtime V2）
        window.addEventListener('beforeunload', () => pluginManager.destroyAll());
    } catch (error: unknown) {
        // 启动序列总兜底：任何未预期异常都记录而非静默中断（doc/81 P2-7）
        window.clog.error('启动序列未预期失败', error);
    }
}