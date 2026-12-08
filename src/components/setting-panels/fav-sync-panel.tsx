/**
 * FavSyncPanel —— 独立「收藏同步」设置面板（doc/214）。
 *
 * 从清单管理器中拆出，作为独立侧栏页。支持：
 * - 双向增量同步（JHS↔JavDB 想看/已看）
 * - 5 万+ 条目级别：分页抓取 + 断点续接 + 后台处理
 * - 进度条 + 阶段描述 + 结果报告（冲突/失败/跳过）
 */
import { PanelHeader } from '@components/setting/panel-header';
import { SettingButton } from '@components/setting/setting-button';
import { SettingInput } from '@components/setting/setting-input';
import { SettingRow } from '@components/setting/setting-row';
import { SettingSection } from '@components/setting/setting-section';

/** FavSyncPanel 的属性。 */
export interface FavSyncPanelProps {
    /** 当前激活面板名，控制面板 display。 */
    panelName: string;
}

/**
 * 渲染收藏同步面板 JSX。
 * @returns 面板 JSX，经 jsxToString 转 HTML 字符串后供 SettingDialog 消费。
 */
export function FavSyncPanel({ panelName }: FavSyncPanelProps) {
    return (
        <div
            id="fav-sync-panel"
            className="content-panel" role="tabpanel" aria-labelledby="tab-fav-sync-panel" 
            style={{ display: panelName === 'fav-sync-panel' ? 'block' : 'none' }}
        >
            <PanelHeader
                title="收藏同步"
                description="JHS 与 JavDB 之间的「想看 / 已看」双向增量同步。"
            />
            <SettingSection title="双向增量同步">
                <p className="jhs-set-note">
                    脚本有/网站无 → 补到网站；网站有/脚本无 → 补到脚本。冲突（双方状态不一致）仅报告番号，不自动处理。
                    <br />
                    支持 5 万+ 条目：分页抓取、断点续接、后台处理。关闭弹窗不中断同步，重新打开自动恢复进度。
                    <br />
                    <span className="jhs-set-note-danger">建议先备份数据。</span>
                </p>
                <SettingRow
                    label="同步请求间隔（毫秒）"
                    description="逐个操作时的请求间隔，建议 300–1000。"
                >
                    <SettingInput id="favSyncInterval" type="number" min="100" max="5000" />
                </SettingRow>
                <div className="jhs-set-button-row jhs-set-button-row--wrap">
                    <SettingButton id="fav-sync-start-btn" color="primary">
                        开始同步
                    </SettingButton>
                    <SettingButton id="fav-sync-resume-btn" color="mint">
                        继续同步
                    </SettingButton>
                    <SettingButton id="fav-sync-pause-btn" color="pink">
                        暂停
                    </SettingButton>
                    <SettingButton id="fav-sync-reset-btn" color="danger">
                        重置
                    </SettingButton>
                </div>
            </SettingSection>

            <SettingSection title="同步进度">
                <div className="jhs-set-progress">
                    <div className="jhs-set-progress-track">
                        <div id="fav-sync-progress-bar" className="jhs-set-progress-bar" />
                    </div>
                    <div id="fav-sync-phase" className="jhs-set-status">
                        就绪
                    </div>
                </div>
                <div id="fav-sync-stats" className="jhs-set-stats">
                    <div className="jhs-set-stat jhs-set-stat--ok">
                        <div id="fav-sync-stat-synced" className="jhs-set-stat-value">0</div>
                        <div className="jhs-set-stat-label">成功</div>
                    </div>
                    <div className="jhs-set-stat jhs-set-stat--fail">
                        <div id="fav-sync-stat-failed" className="jhs-set-stat-value">0</div>
                        <div className="jhs-set-stat-label">失败</div>
                    </div>
                    <div className="jhs-set-stat">
                        <div id="fav-sync-stat-skipped" className="jhs-set-stat-value">0</div>
                        <div className="jhs-set-stat-label">跳过</div>
                    </div>
                    <div className="jhs-set-stat jhs-set-stat--warn">
                        <div id="fav-sync-stat-conflicts" className="jhs-set-stat-value">0</div>
                        <div className="jhs-set-stat-label">冲突</div>
                    </div>
                </div>
                <div id="fav-sync-report" className="jhs-set-report" />
            </SettingSection>
        </div>
    );
}