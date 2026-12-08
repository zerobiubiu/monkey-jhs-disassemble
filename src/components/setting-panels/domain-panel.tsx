/**
 * DomainPanel —— 外部网站域名配置面板（React 函数组件，JSX）。
 *
 * MissAv / SupJav 域名输入，基于 setting/ 原子组件构建。
 */

import { PanelHeader } from '@components/setting/panel-header';
import { SettingInput } from '@components/setting/setting-input';
import { SettingRow } from '@components/setting/setting-row';
import { SettingSection } from '@components/setting/setting-section';

/** DomainPanel 的属性。 */
export interface DomainPanelProps {
    /** 当前激活面板名，控制面板 display。 */
    panelName: string;
}

/**
 * 渲染域名配置面板的 JSX。
 * @returns domain-panel JSX，经 jsxToString 转 HTML 字符串后供 SettingDialog 消费。
 */
export function DomainPanel({ panelName }: DomainPanelProps) {
    return (
        <div
            id="domain-panel"
            className="content-panel" role="tabpanel" aria-labelledby="tab-domain-panel" 
            style={{
                display: panelName === 'domain-panel' ? 'block' : 'none'
            }}
        >
            <PanelHeader
                title="外部网站"
                description="配置第三方视频资源的站点域名，用于预加载与资源跳转。"
            />
            <SettingSection title="第三方视频资源域名">
                <SettingRow label="域名 - MissAv" description="例如 https://missav.ws">
                    <SettingInput id="missAvUrl" />
                </SettingRow>
                <SettingRow label="域名 - SupJav" description="例如 https://supjav.com">
                    <SettingInput id="supJavUrl" />
                </SettingRow>
            </SettingSection>
        </div>
    );
}