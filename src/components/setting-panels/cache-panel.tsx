/**
 * CachePanel —— 缓存管理面板（React 函数组件，JSX）。
 *
 * 缓存统计、清理网格（cacheItemsHtml 注入）、数据展示区，基于 setting/
 * 原子组件构建（分区容器包裹动态内容）。
 */

import { PanelHeader } from '@components/setting/panel-header';
import { SettingSection } from '@components/setting/setting-section';

/** CachePanel 的属性。 */
export interface CachePanelProps {
    /** 当前激活面板名，控制面板 display。 */
    panelName: string;
    /** 缓存项 HTML（预拼接，含清理/查看按钮），注入 cache-panel 网格。 */
    cacheItemsHtml: string;
}

/**
 * 渲染缓存管理面板的 JSX。
 * @returns cache-panel JSX，经 jsxToString 转 HTML 字符串后供 SettingDialog 消费。
 */
export function CachePanel({ panelName, cacheItemsHtml }: CachePanelProps) {
    return (
        <div
            id="cache-panel"
            className="content-panel" role="tabpanel" aria-labelledby="tab-cache-panel" 
            style={{
                display: panelName === 'cache-panel' ? 'block' : 'none'
            }}
        >
            <PanelHeader
                title="缓存管理"
                description="查看各类本地缓存占用，并按需安全清理。"
            />
            <SettingSection title="缓存管理">
                <div className="jhs-set-cache-head">
                    <span id="cache-total-size" className="jhs-set-cache-total" />
                    {/* 批量清理属于本面板的动作，放在本面板内——不放底栏，
                        以免与全局的「保存设置」抢同一个栅位（doc/249）。 */}
                    <sl-button id="clean-all" variant="danger" size="small">
                        清理全部缓存
                    </sl-button>
                </div>
                <p className="jhs-set-note">以下操作不会对核心数据造成影响，可安全清理</p>
                <div
                    className="cache-grid"
                    dangerouslySetInnerHTML={{
                        __html: cacheItemsHtml
                    }}
                />
                <div id="cache-data-display" className="jhs-set-cache-display">
                    <pre />
                </div>
            </SettingSection>
        </div>
    );
}