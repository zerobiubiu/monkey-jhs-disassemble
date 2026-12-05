/**
 * 设置域 —— 自动备份执行（从 setting-plugin.tsx 拆分，P1-5）。
 *
 * 职责：读取自动备份配置与通道开关，按 WebDAV / Git 两个通道上传，
 * 成功后记录「今日已备份」水位。通道失败各自吞掉并 console.warn（不影响另一通道）。
 *
 * 依赖方向：本模块 → host 接口（插件提供 folderName 与 payload 构造）；
 * 插件类在 `autoBackup()` 里转发，启动序列的调用点与语义不变。
 */
import {
    DEFAULT_AUTO_BACKUP_CONFIG,
    shouldAutoBackup,
    getAutoBackupFileName,
    markAutoBackupDone,
    type AutoBackupConfig
} from '@platform/storage/auto-backup';
import { getWebDavCredentialsFromGm } from '@plugins/setting/webdav-operations';
import { getGitCredentialsFromGm, buildGitClient } from '@plugins/setting/git-operations';

/** 自动备份所需的插件能力。 */
export interface AutoBackupHost {
    /** 备份目录名（云端文件夹）。 */
    folderName: string;
    /** 构造备份 payload（IndexedDB 全量 + 元信息 + GM/localStorage 清单）。 */
    buildBackupPayload(settings: Record<string, unknown>): Promise<Record<string, unknown>>;
}

    export async function runAutoBackup(plugin: AutoBackupHost): Promise<void> {
        const settings = await storageManager.getSetting();
        const config: AutoBackupConfig = settings.autoBackupConfig || DEFAULT_AUTO_BACKUP_CONFIG;
        if (!shouldAutoBackup(config)) return;
        const channels = (settings.backupChannels || { webdav: true, git: false }) as {
            webdav?: boolean;
            git?: boolean;
        };
        const webdavCreds = channels.webdav !== false ? getWebDavCredentialsFromGm() : null;
        const gitCreds = channels.git === true ? getGitCredentialsFromGm() : null;
        if (!webdavCreds && !gitCreds) return; // 无可用通道，静默跳过
        const exportText = JSON.stringify(await plugin.buildBackupPayload(settings));
        const fileName = getAutoBackupFileName();
        let succeeded = false;
        // WebDav 通道
        if (webdavCreds) {
            try {
                const webdavClient = new window.WebDavClient(
                    webdavCreds.url,
                    webdavCreds.username,
                    webdavCreds.password
                );
                await webdavClient.backup(plugin.folderName, fileName, exportText);
                succeeded = true;
                console.log('[JHS 自动备份] WebDav 通道完成');
            } catch (err: unknown) {
                console.warn(
                    '[JHS 自动备份] WebDav 通道失败:',
                    err instanceof Error ? err.message : String(err)
                );
            }
        }
        // Git 通道（GitHub 兼容族）
        if (gitCreds) {
            try {
                const gitClient = buildGitClient(gitCreds);
                await gitClient.backup(plugin.folderName, fileName, exportText);
                succeeded = true;
                console.log('[JHS 自动备份] Git 通道完成');
            } catch (err: unknown) {
                console.warn(
                    '[JHS 自动备份] Git 通道失败:',
                    err instanceof Error ? err.message : String(err)
                );
            }
        }
        if (succeeded) markAutoBackupDone();
    }
