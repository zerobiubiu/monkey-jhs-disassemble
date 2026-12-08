/**
 * 设置表单加载与保存（提取自 setting-form-binder.ts）。
 *
 * loadForm：从 storageManager 加载设置并回填到设置表单各输入项。
 * saveForm：保存设置表单到 storageManager 并刷新页面/相关插件。
 * 需要插件状态的函数以 SettingPlugin 实例为首参。
 */
import { YES, NO } from '@constants/status';
import { normalizeBatchOperationConcurrency } from '@constants/batch-operations';

import {
    getCredentialId,
    DEFAULT_AUTO_BACKUP_CONFIG,
    type AutoBackupConfig,
    type AutoBackupFrequency
} from '@platform/storage/auto-backup';
import { sanitizeShortcutBindings } from '@platform/ui/shortcut-keys';
import {
    getControlValue,
    setControlValue,
    getSwitchChecked,
    setSwitchChecked
} from '@plugins/setting/setting-control-io';

import type { SettingPlugin } from '@plugins/setting-plugin';
import { DEFAULT_LIST_MERGE_PATTERN } from '@kernel/list-merge';
import {
    GM_KEY_WEBDAV_URL,
    GM_KEY_WEBDAV_USERNAME,
    GM_KEY_WEBDAV_PASSWORD,
    GM_KEY_BACKUP_PASSWORD,
    GM_KEY_GIT_API_URL,
    GM_KEY_GIT_REPO,
    GM_KEY_GIT_BRANCH,
    GM_KEY_GIT_TOKEN
} from '@plugins/setting/domain/setting-keys';
import { refreshPreloadCacheStats } from '@plugins/setting/cache-management';
import { fillShortcutInputs, readShortcutInputs } from '@plugins/setting/shortcut-recorder';

/** 绑定关键词容器的「添加」按钮与回车添加（doc/208 抽取复用）。 */
function bindKeywordContainer(plugin: SettingPlugin, containerSelector: string, noun: string): void {
    $(`${containerSelector} .add-tag-btn`).on('click', () =>
        plugin.addKeyword(containerSelector, noun)
    );
    $(`${containerSelector} .keyword-input`).on('keypress', (event: KeyboardEvent) => {
        if (event.key === 'Enter') plugin.addKeyword(containerSelector, noun);
    });
}

/** 读取关键词容器内所有标签文本（去除删除按钮的 ×，doc/208 抽取复用）。 */
function readKeywordLabels(containerSelector: string): string[] {
    const list: string[] = [];
    $(`${containerSelector} .keyword-label`)
        .toArray()
        .forEach((label: HTMLElement) => {
            const keyword = $(label)
                .text()
                .replace('×', '')
                .replace(/[\r\n]+/g, ' ')
                .replace(/\s{2,}/g, ' ')
                .trim();
            if (keyword) list.push(keyword);
        });
    return list;
}

/** 从 storageManager 加载设置并回填到设置表单各输入项。对应原 L9664-9747。 */
export async function loadForm(plugin: SettingPlugin): Promise<void> {
    const settings = await storageManager.getSetting();
    setControlValue('videoQuality', settings.videoQuality);
    setControlValue('reviewCount', settings.reviewCount || 20);
    setControlValue('tagPosition', settings.tagPosition || 'rightTop');
    setControlValue('movieShowType', settings.movieShowType || 'hide');
    setControlValue('waitCheckCount', settings.waitCheckCount || 5);
    const tagNumber = settings.highlightedTagNumber || 1;
    const tagColor = settings.highlightedTagColor || '#ce2222';
    setControlValue('highlightedTagNumber', settings.highlightedTagNumber || 1);
    setControlValue('highlightedTagColor', settings.highlightedTagColor || '#ce2222');
    $('#highlightedTagLabel').css('border', `${tagNumber}px solid ${tagColor}`);
    setControlValue('enableClog', settings.enableClog || YES);
    setControlValue('clogMsgCount', settings.clogMsgCount || 2000);
    setControlValue('httpTimeout', settings.httpTimeout || 5000);
    setControlValue('httpRetryCount', settings.httpRetryCount || 3);
    setControlValue('batchOperationConcurrency', normalizeBatchOperationConcurrency(settings.batchOperationConcurrency));
    // WebDAV 凭据：优先 GM 新格式，回退 settings 旧格式并迁移
    const webDavUrl = GM_getValue(GM_KEY_WEBDAV_URL, '') || settings.webDavUrl || '';
    const webDavUsername = GM_getValue(GM_KEY_WEBDAV_USERNAME, '') || settings.webDavUsername || '';
    const webDavPassword = GM_getValue(GM_KEY_WEBDAV_PASSWORD, '') || settings.webDavPassword || '';
    const backupPwd = GM_getValue(GM_KEY_BACKUP_PASSWORD, '') || settings.backupPassword || '';
    if (webDavUrl && !GM_getValue(GM_KEY_WEBDAV_URL, '')) GM_setValue(GM_KEY_WEBDAV_URL, webDavUrl);
    if (webDavUsername && !GM_getValue(GM_KEY_WEBDAV_USERNAME, ''))
        GM_setValue(GM_KEY_WEBDAV_USERNAME, webDavUsername);
    if (webDavPassword && !GM_getValue(GM_KEY_WEBDAV_PASSWORD, ''))
        GM_setValue(GM_KEY_WEBDAV_PASSWORD, webDavPassword);
    if (backupPwd && !GM_getValue(GM_KEY_BACKUP_PASSWORD, ''))
        GM_setValue(GM_KEY_BACKUP_PASSWORD, backupPwd);
    setControlValue('webDavUrl', webDavUrl);
    setControlValue('webDavUsername', webDavUsername);
    setControlValue('webDavPassword', webDavPassword);
    setControlValue('backupPassword', backupPwd);
    // Git 备份凭据（GM 私有存储，不进备份；doc/217）
    setControlValue('gitApiUrl', GM_getValue(GM_KEY_GIT_API_URL, ''));
    setControlValue('gitRepo', GM_getValue(GM_KEY_GIT_REPO, ''));
    setControlValue('gitBranch', GM_getValue(GM_KEY_GIT_BRANCH, ''));
    setControlValue('gitToken', GM_getValue(GM_KEY_GIT_TOKEN, ''));
    // 自动备份配置
    const autoBackupConfig: AutoBackupConfig =
        settings.autoBackupConfig || DEFAULT_AUTO_BACKUP_CONFIG;
    setSwitchChecked('enableAutoBackup', autoBackupConfig.enabled);
    setControlValue('autoBackupFrequency', autoBackupConfig.frequency);
    // 自动备份通道开关（缺省 WebDav 开、Git 关；doc/217）
    const backupChannels = (settings.backupChannels || { webdav: true, git: false }) as {
        webdav?: boolean;
        git?: boolean;
    };
    setSwitchChecked('enableWebdavChannel', backupChannels.webdav !== false);
    setSwitchChecked('enableGitChannel', backupChannels.git === true);
    // 本机凭证 ID（只读显示，不进入备份系统）
    setControlValue('credentialIdDisplay', getCredentialId());
    setSwitchChecked('enableFavoriteActresses', !settings.enableFavoriteActresses || settings.enableFavoriteActresses === YES);
    setSwitchChecked('enableSaveActressCarInfo', !!settings.enableSaveActressCarInfo && settings.enableSaveActressCarInfo === YES);
    const otherSitePlugin = plugin.getBean('OtherSitePlugin');
    const missAvUrl = await otherSitePlugin.getMissAvUrl();
    const supJavUrl = await otherSitePlugin.getSupJavUrl();
    setControlValue('missAvUrl', missAvUrl);
    setControlValue('supJavUrl', supJavUrl);
    // 预加载配置（enablePreload/enablePreloadStatus 默认开启）
    setSwitchChecked('enablePreload', !settings.enablePreload || settings.enablePreload === YES);
    setSwitchChecked('enablePreloadStatus', !settings.enablePreloadStatus || settings.enablePreloadStatus === YES);
    setControlValue('preloadDebounce', settings.preloadDebounce || 300);
    setControlValue('preloadConcurrency', settings.preloadConcurrency || 1);
    setControlValue('preloadCacheTTL', settings.preloadCacheTTL ?? 0);
    const enabledSites = otherSitePlugin.getEnabledSites();
    setSwitchChecked('preload-enable-missAvBtn', enabledSites.includes('missAvBtn'));
    setSwitchChecked('preload-enable-supJavBtn', enabledSites.includes('supJavBtn'));
    refreshPreloadCacheStats(plugin);
    // 清单收藏合并配置（默认开启）
    setSwitchChecked('listMergeEnabled', !settings.listMergeEnabled || settings.listMergeEnabled === YES);
    setSwitchChecked('listReflowEnabled', !settings.listReflowEnabled || settings.listReflowEnabled === YES);
    // 清单管理器：排序显示 + 对账延迟（doc/207）
    setControlValue('listDefaultSort', settings.listDefaultSort || 'name-desc');
    setControlValue('autoReconcileDelay', settings.autoReconcileDelay ?? 800);
    // doc/234：打开页面时自动校验同步（默认开启）
    setSwitchChecked('autoServerSync', !settings.autoServerSync || settings.autoServerSync === YES);
    setControlValue('favSyncInterval', settings.jhsSyncInterval ?? 500);
    // 压实执行（doc/204 期2）
    setControlValue('reflowInterval', settings.reflowInterval ?? 400);
    setControlValue('reflowTrialCount', settings.reflowTrialCount ?? 10);
    setControlValue('reflowBatchSize', settings.reflowBatchSize ?? 20);
    setControlValue('reflowMaxRetry', settings.reflowMaxRetry ?? 3);
    // 自动收藏联动（doc/205）
    setSwitchChecked('autoFavCleanupEnabled', !settings.autoFavCleanupEnabled || settings.autoFavCleanupEnabled === YES);
    setControlValue('listMergePattern', settings.listMergePattern || DEFAULT_LIST_MERGE_PATTERN);
    // 屏蔽关键词（原有标签容器）
    const titleFilterKeyword = await storageManager.getTitleFilterKeyword();
    if (titleFilterKeyword) {
        titleFilterKeyword.forEach((keyword: string) => {
            plugin.addLabelTag('#filterKeywordContainer', keyword);
        });
    }
    bindKeywordContainer(plugin, '#filterKeywordContainer', '屏蔽词');
    // 不参与合并的清单名（doc/208 标签化）
    const mergeExcludeNames = Array.isArray(settings.listMergeExcludeNames)
        ? (settings.listMergeExcludeNames as string[])
        : [];
    mergeExcludeNames.forEach((name: string) =>
        plugin.addLabelTag('#listMergeExcludeNamesContainer', name, '清单名')
    );
    bindKeywordContainer(plugin, '#listMergeExcludeNamesContainer', '清单名');
    // 受保护清单关键词（doc/208 标签化）
    const protectedKeywords = Array.isArray(settings.protectedListKeywords)
        ? (settings.protectedListKeywords as string[])
        : ['值得复盘'];
    protectedKeywords.forEach((kw: string) =>
        plugin.addLabelTag('#protectedListKeywordsContainer', kw, '关键词')
    );
    bindKeywordContainer(plugin, '#protectedListKeywordsContainer', '关键词');
    // 快捷键管理页：总开关 + 键位回填（未保存过时显示默认键）
    setSwitchChecked('shortcutEnabled', settings.shortcutEnabled !== NO);
    fillShortcutInputs(sanitizeShortcutBindings(settings.shortcutBindings));
}

/** 保存设置表单到 storageManager 并刷新页面/相关插件。对应原 L10132-10207。 */
export async function saveForm(plugin: SettingPlugin): Promise<void> {
    // 等待表单完成既有值填充，避免「打开弹层立即保存」用空值覆盖全部设置
    await plugin.formReady;
    const settings = await storageManager.getSetting();
    settings.videoQuality = getControlValue('videoQuality');
    settings.reviewCount = getControlValue('reviewCount');
    settings.tagPosition = getControlValue('tagPosition');
    settings.movieShowType = getControlValue('movieShowType');
    settings.waitCheckCount = getControlValue('waitCheckCount');
    settings.highlightedTagNumber = getControlValue('highlightedTagNumber');
    settings.highlightedTagColor = getControlValue('highlightedTagColor');
    settings.httpTimeout = getControlValue('httpTimeout');
    settings.httpRetryCount = getControlValue('httpRetryCount');
    settings.batchOperationConcurrency = normalizeBatchOperationConcurrency(getControlValue('batchOperationConcurrency'));
    settings.enableClog = getControlValue('enableClog');
    if (settings.enableClog === YES) {
        clog.show();
    } else {
        clog.hide();
    }
    settings.clogMsgCount = getControlValue('clogMsgCount');
    // WebDAV 凭据写入 GM 私有存储（不再存入 settings）
    GM_setValue(GM_KEY_WEBDAV_URL, getControlValue('webDavUrl') || '');
    GM_setValue(GM_KEY_WEBDAV_USERNAME, getControlValue('webDavUsername') || '');
    GM_setValue(GM_KEY_WEBDAV_PASSWORD, getControlValue('webDavPassword') || '');
    GM_setValue(GM_KEY_BACKUP_PASSWORD, getControlValue('backupPassword') || '');
    // Git 备份凭据写入 GM 私有存储（不进备份；doc/217）
    GM_setValue(GM_KEY_GIT_API_URL, getControlValue('gitApiUrl') || '');
    GM_setValue(GM_KEY_GIT_REPO, getControlValue('gitRepo') || '');
    GM_setValue(GM_KEY_GIT_BRANCH, getControlValue('gitBranch') || '');
    GM_setValue(GM_KEY_GIT_TOKEN, getControlValue('gitToken') || '');
    // 清除旧凭据字段（一次性迁移）
    delete settings.webDavUrl;
    delete settings.webDavUsername;
    delete settings.webDavPassword;
    // 旧版明文备份口令：已迁移到 GM 私有存储，必须从 settings 中移除（避免随备份外发）
    delete settings.backupPassword;
    // 自动备份配置（随备份文件保存）
    settings.autoBackupConfig = {
        enabled: getSwitchChecked('enableAutoBackup'),
        frequency: getControlValue('autoBackupFrequency') as AutoBackupFrequency
    };
    // 自动备份通道开关（doc/217）
    settings.backupChannels = {
        webdav: getSwitchChecked('enableWebdavChannel'),
        git: getSwitchChecked('enableGitChannel')
    };
    settings.missAvUrl = String(getControlValue('missAvUrl') ?? '').replace(/\/$/, '');
    settings.supJavUrl = String(getControlValue('supJavUrl') ?? '').replace(/\/$/, '');
    // 预加载配置
    settings.enablePreload = getSwitchChecked('enablePreload') ? YES : NO;
    settings.enablePreloadStatus = getSwitchChecked('enablePreloadStatus') ? YES : NO;
    settings.preloadDebounce = getControlValue('preloadDebounce');
    settings.preloadConcurrency = getControlValue('preloadConcurrency');
    settings.preloadCacheTTL = getControlValue('preloadCacheTTL');
    // 站点启用写入 jhs_enabled_sites（localStorage，非 settings 对象）
    const otherSitePluginForSave = plugin.getBean('OtherSitePlugin');
    const enabledSiteIds: string[] = [];
    if (getSwitchChecked('preload-enable-missAvBtn')) enabledSiteIds.push('missAvBtn');
    if (getSwitchChecked('preload-enable-supJavBtn')) enabledSiteIds.push('supJavBtn');
    otherSitePluginForSave.saveEnabledSites(enabledSiteIds);
    settings.enableFavoriteActresses = getSwitchChecked('enableFavoriteActresses') ? YES : NO;
    settings.enableSaveActressCarInfo = getSwitchChecked('enableSaveActressCarInfo') ? YES : NO;
    // 清单收藏合并配置
    settings.listMergeEnabled = getSwitchChecked('listMergeEnabled') ? YES : NO;
    settings.listReflowEnabled = getSwitchChecked('listReflowEnabled') ? YES : NO;
    // 清单管理器：排序显示 + 对账延迟（doc/207）
    settings.listDefaultSort = getControlValue('listDefaultSort');
    settings.autoReconcileDelay = Number(getControlValue('autoReconcileDelay')) || 800;
    settings.jhsSyncInterval = Number(getControlValue('favSyncInterval')) || 500;
    // 压实执行（doc/204 期2）
    settings.reflowInterval = Number(getControlValue('reflowInterval')) || 400;
    settings.reflowTrialCount = Number(getControlValue('reflowTrialCount')) || 10;
    settings.reflowBatchSize = Number(getControlValue('reflowBatchSize')) || 20;
    settings.reflowMaxRetry = Number(getControlValue('reflowMaxRetry')) || 3;
    // 自动收藏联动（doc/205）
    settings.autoFavCleanupEnabled = getSwitchChecked('autoFavCleanupEnabled') ? YES : NO;
    // doc/234：打开页面时自动校验同步（默认开启）
    settings.autoServerSync = getSwitchChecked('autoServerSync') ? YES : NO;
    settings.listMergePattern = String(getControlValue('listMergePattern') ?? '').trim();
    // 快捷键：总开关 + 每个动作的键位（空串表示禁用该动作）
    settings.shortcutEnabled = getSwitchChecked('shortcutEnabled') ? YES : NO;
    settings.shortcutBindings = readShortcutInputs();
    // doc/208：标签容器读取（不参与合并清单名 / 受保护关键词）
    settings.listMergeExcludeNames = readKeywordLabels('#listMergeExcludeNamesContainer');
    settings.protectedListKeywords = readKeywordLabels('#protectedListKeywordsContainer');
    await storageManager.saveSetting(settings);
    // 保存后立即让全局分发器使用新键位，不必刷新页面。
    // 非 JavDB 场景/测试替身可能没有该插件，缺失时跳过（下次页面加载会重新读取）。
    const shortcutPlugin = plugin.getBean('ShortcutPlugin');
    if (shortcutPlugin) void shortcutPlugin.refreshConfig();
    const titleFilterKeywordList = readKeywordLabels('#filterKeywordContainer');
    await storageManager.saveTitleFilterKeyword(titleFilterKeywordList);
    show.ok('保存成功');
    refresh();
    const newVideoPlugin = plugin.getBean('NewVideoPlugin');
    if (newVideoPlugin) {
        newVideoPlugin.resetBtnTip();
    }
    plugin.getBean('BlacklistPlugin').resetBtnTip();
    plugin.getBean('BlacklistPlugin').reloadTable();
}
