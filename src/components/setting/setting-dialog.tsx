/**
 * SettingDialog —— 完整设置弹层（React 函数组件，JSX）。
 *
 * 现代桌面设置页布局：
 * - 左侧 220px 导航（搜索 + 三组共 13 个面板，16×16 线性图标）；
 * - 右侧主区：各面板独立滚动、内部限宽 720px 居中；
 * - 底部操作栏：未保存脏态指示器 + 「保存设置」。
 *
 * 壳层根节点 `.jhs-settings-shell` 由 `setting-shell.ts` 在弹层打开后挂
 * `jhs-settings-shell--dark` / `jhs-settings-shell--light`，所有颜色走语义变量，不写死色值。
 *
 * 渲染方式：返回 JSX，供 openSettingDialog 中 `jsxToString` 转 HTML 字符串后
 * 交给 `layer.open({ content })`；事件绑定仍由 openSettingDialog 持有。
 */

import { BackupPanel } from '@components/setting-panels/backup-panel';
import { BasePanel } from '@components/setting-panels/base-panel';
import { FilterPanel } from '@components/setting-panels/filter-panel';
import { DomainPanel } from '@components/setting-panels/domain-panel';
import { CachePanel } from '@components/setting-panels/cache-panel';
import { SyncPanel } from '@components/setting-panels/sync-panel';
import { ListManagerPanel } from '@components/setting-panels/list-manager-panel';
import { FavSyncPanel } from '@components/setting-panels/fav-sync-panel';
import { PreloadPanel } from '@components/setting-panels/preload-panel';
import { ShortcutPanel } from '@components/setting-panels/shortcut-panel';
import { DiagnosticsPanel } from '@components/setting-panels/diagnostics-panel';
import { OpSyncPanel } from '@components/setting-panels/op-sync-panel';
import { BatchTasksPanel } from '@components/setting-panels/batch-tasks-panel';
import { PanelIcon, type PanelIconName } from '@components/setting/panel-icon';

/** SettingDialog 的属性。 */
export interface SettingDialogProps {
    /** 当前激活面板名（默认 backup-panel），控制侧栏 active 类与各面板 display。 */
    panelName: string;
    /** 缓存管理表格中的内容行与预览行。 */
    cacheItemsHtml: string;
    /** 画质选项 HTML（预拼接 option 串），注入 videoQuality 下拉。 */
    qualityOptionsHtml: string;
    /** 是否 JavDb 站点（控制高亮演员/分类标签项的 do-hide 类）。 */
    isJavdbSite: boolean;
}

/** 侧栏分组（图标承担视觉锚点，文字承担语义）。 */
const SIDEBAR_GROUPS: ReadonlyArray<{
    title: string;
    items: ReadonlyArray<{ panel: string; label: string; icon: PanelIconName; title?: string }>;
}> = [
    {
        title: '数据与配置',
        items: [
            { panel: 'backup-panel', label: '数据备份', icon: 'backup' },
            { panel: 'base-panel', label: '基础配置', icon: 'base' },
            { panel: 'filter-panel', label: '屏蔽配置', icon: 'filter' },
            { panel: 'domain-panel', label: '外部网站', icon: 'domain', title: '第三方视频资源域名配置' }
        ]
    },
    {
        title: '内容与工具',
        items: [
            { panel: 'cache-panel', label: '缓存管理', icon: 'cache' },
            { panel: 'vlt-panel', label: '清单管理器', icon: 'list' },
            { panel: 'preload-panel', label: '预加载配置', icon: 'preload', title: '视频流外部网站预加载配置' },
            { panel: 'shortcut-panel', label: '快捷键', icon: 'shortcut', title: '快捷键管理与改键' }
        ]
    },
    {
        title: '同步与诊断',
        items: [
            { panel: 'fav-sync-panel', label: '收藏同步', icon: 'favSync', title: 'JHS ↔ JavDB 双向增量同步' },
            { panel: 'missav-panel', label: 'MissAV 同步', icon: 'missav' },
            { panel: 'op-sync-panel', label: '操作同步', icon: 'opSync', title: '视频操作在插件与网站的同步状态' },
            { panel: 'batch-tasks-panel', label: '批量任务', icon: 'batchTasks', title: '批量评价与清单任务状态' },
            { panel: 'diagnostics-panel', label: '插件诊断', icon: 'diagnostics', title: '插件执行状态诊断' }
        ]
    }
];

/**
 * 渲染完整设置弹层的 JSX。
 * @param props.panelName 当前激活面板名
 * @param props.cacheItemsHtml 缓存项预拼接 HTML
 * @param props.qualityOptionsHtml 画质选项预拼接 HTML
 * @param props.isJavdbSite 是否 JavDb 站点
 * @returns 设置弹层 JSX，经 jsxToString 转 HTML 字符串后供 layer.open 消费。
 */
export function SettingDialog({
    panelName,
    cacheItemsHtml,
    qualityOptionsHtml,
    isJavdbSite
}: SettingDialogProps) {
    /**
     * 计算 `aria-selected` 值。
     *
     * 必须返回字符串（而非布尔）：`aria-selected` 不是 HTML 布尔属性，
     * 裸属性等价于空串、`false` 被省略则属性缺失，二者都不是合法 ARIA。
     */
    const ariaSelected = (id: string): 'true' | 'false' =>
        panelName === id ? 'true' : 'false';
    return (
        <div className="jhs-settings-shell">
            <aside className="jhs-settings-sidebar">
                <div className="jhs-set-search">
                    <div className="jhs-set-search-wrap">
                        <span className="jhs-set-search-icon" aria-hidden="true">
                            <svg
                                width="14"
                                height="14"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.75"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                aria-hidden="true"
                                focusable="false"
                            >
                                <circle cx="11" cy="11" r="7" />
                                <path d="m20 20-3.2-3.2" />
                            </svg>
                        </span>
                        <input
                            id="jhs-setting-search"
                            type="search"
                            className="jhs-set-search-input"
                            placeholder="搜索设置项..."
                            aria-label="搜索设置项"
                            autoComplete="off"
                        />
                        <button
                            type="button"
                            className="jhs-set-search-clear"
                            data-jhs-search-clear="1"
                            aria-label="清空搜索"
                            hidden
                        >
                            ×
                        </button>
                    </div>
                </div>
                <div
                    className="jhs-set-nav"
                    role="tablist"
                    aria-orientation="vertical"
                    aria-label="设置面板"
                >
                    {SIDEBAR_GROUPS.map((group) => (
                        <div className="side-menu-group" role="presentation" key={group.title}>
                            <div className="side-menu-group-title" role="presentation">
                                {group.title}
                            </div>
                            {group.items.map((item) => (
                                <button
                                    key={item.panel}
                                    type="button"
                                    role="tab"
                                    aria-selected={ariaSelected(item.panel)}
                                    tabIndex={panelName === item.panel ? 0 : -1}
                                    className={`side-menu-item ${panelName === item.panel ? 'active' : ''}`}
                                    id={`tab-${item.panel}`}
                                    data-panel={item.panel}
                                    title={item.title}
                                >
                                    <PanelIcon name={item.icon} />
                                    <span className="side-menu-item-label">{item.label}</span>
                                </button>
                            ))}
                        </div>
                    ))}
                </div>
            </aside>
            <div className="jhs-settings-main">
                <div className="jhs-settings-content">
                    <BackupPanel panelName={panelName} />
                    <BasePanel panelName={panelName} qualityOptionsHtml={qualityOptionsHtml} isJavdbSite={isJavdbSite} />
                    <FilterPanel panelName={panelName} />
                    <DomainPanel panelName={panelName} />
                    <CachePanel panelName={panelName} cacheItemsHtml={cacheItemsHtml} />
                    <ListManagerPanel panelName={panelName} />
                    <FavSyncPanel panelName={panelName} />
                    <SyncPanel
                        panelId="missav-panel"
                        panelName={panelName}
                        title="MissAV 状态标签同步"
                        description={
                            <>
                                在 MissAV 站点显示 JHS 鉴定状态标签（已收藏/已观看/已屏蔽/已下载）与
                                JavDB 归属清单标签。
                                <br />
                                数据通过油猴 GM 存储跨域同步，无需后端服务器。
                                <br />
                                <strong>JavDB → MissAV</strong>：状态与已读评分同步为 MissAV 卡片/详情页徽标与星级筛选。
                                <br />
                                <strong>MissAV → JavDB</strong>：原生收藏同步为 JavDB 卡片/详情页徽标与第五栏筛选。
                                <br />
                                <strong>立即同步</strong>：读取当前 car_list 与归属清单并推送到 GM 存储。
                                <br />
                                <strong>导入</strong>：从后端服务器导出的 JSON 导入历史数据。
                                <br />
                                <strong>导出</strong>：将 MissAV 本地 IndexedDB 数据导出为 JSON（可走
                                WebDav 备份）。
                            </>
                        }
                        buttons={[
                            { id: 'missav-sync-btn', text: '立即同步', color: 'primary' },
                            { id: 'missav-import-btn', text: '导入数据', color: 'primary' },
                            { id: 'missav-export-btn', text: '导出数据', color: 'success' }
                        ]}
                        statusId="missav-status"
                        fileInputId="missav-file-input"
                    />
                    <PreloadPanel panelName={panelName} />
                    <ShortcutPanel panelName={panelName} />
                    <DiagnosticsPanel panelName={panelName} />
                    <OpSyncPanel panelName={panelName} />
                    <BatchTasksPanel panelName={panelName} />
                </div>
                <div className="jhs-set-footer">
                    <div
                        id="jhs-setting-dirty-indicator"
                        className="jhs-set-dirty"
                        role="status"
                        aria-live="polite"
                    >
                        <span className="jhs-set-dirty-dot" aria-hidden="true" />
                        有未保存的更改
                    </div>
                    <button type="button" id="saveBtn" className="jhs-set-btn jhs-set-btn--primary">
                        保存设置
                    </button>
                </div>
            </div>
        </div>
    );
}