/**
 * BasePanel —— 基础配置面板（React 函数组件，JSX）。
 *
 * 窗口数、标签位置、展示方式、演员补录、画质、评论区、高亮、批量并发、
 * 超时/重试、日志配置，基于 setting/ 原子组件构建（分区 + 统一行网格）。
 */

import { SettingColorRow } from '@components/setting/setting-color-row';
import { SettingInput } from '@components/setting/setting-input';
import { PanelHeader } from '@components/setting/panel-header';
import { SettingRow } from '@components/setting/setting-row';
import { SettingSection } from '@components/setting/setting-section';
import { SettingSelect } from '@components/setting/setting-select';
import { SettingToggle } from '@components/setting/setting-toggle';

/** BasePanel 的属性。 */
export interface BasePanelProps {
    /** 当前激活面板名，控制面板 display。 */
    panelName: string;
    /** 画质选项 HTML（预拼接 option 串），注入 videoQuality 下拉。 */
    qualityOptionsHtml: string;
    /** 是否 JavDb 站点（控制高亮演员/分类标签项的 do-hide 类）。 */
    isJavdbSite: boolean;
}

/**
 * 渲染基础配置面板的 JSX。
 * @returns base-panel JSX，经 jsxToString 转 HTML 字符串后供 SettingDialog 消费。
 */
export function BasePanel({ panelName, qualityOptionsHtml, isJavdbSite }: BasePanelProps) {
    return (
        <div
            id="base-panel"
            className="content-panel" role="tabpanel" aria-labelledby="tab-base-panel" 
            style={{
                display: panelName === 'base-panel' ? 'block' : 'none'
            }}
        >
            <PanelHeader
                title="基础配置"
                description="控制页面展示方式、播放画质、网络并发与日志行为。"
            />
            <SettingSection title="展示配置">
                <SettingRow label="打开待鉴定|已收藏 窗口数:" description="一次最多同时打开的详情页数量">
                    <SettingInput id="waitCheckCount" type="number" min="1" max="20" />
                </SettingRow>
                <SettingRow label="已鉴定标签展示位置:">
                    <SettingSelect id="tagPosition">
                        <sl-option value="rightTop">右上</sl-option>
                        <sl-option value="leftTop">左上</sl-option>
                    </SettingSelect>
                </SettingRow>
                <SettingRow
                    label="已鉴定内容展示方式"
                    description="hide 直接隐藏；visibility 透明占位以保留布局。"
                >
                    <SettingSelect id="movieShowType">
                        <sl-option value="hide">隐藏 (hide)</sl-option>
                        <sl-option value="visibility">透明占位 (visibility)</sl-option>
                    </SettingSelect>
                </SettingRow>
                <SettingToggle
                    id="enableSaveActressCarInfo"
                    label="鉴定补录演员信息"
                    description="列表页鉴定时额外解析详情页补录演员名，每次约慢 1 秒。"
                />
            </SettingSection>

            <SettingSection title="播放与评论">
                <SettingRow label="预览视频默认画质">
                    <SettingSelect
                        id="videoQuality"
                        placeholder="默认（自动最高画质）"
                        dangerouslySetInnerHTML={{
                            __html: qualityOptionsHtml
                        }}
                    />
                </SettingRow>
                <SettingRow label="评论区条数">
                    <SettingSelect id="reviewCount">
                        <sl-option value="10">10条</sl-option>
                        <sl-option value="20">20条</sl-option>
                        <sl-option value="30">30条</sl-option>
                        <sl-option value="40">40条</sl-option>
                        <sl-option value="50">50条</sl-option>
                    </SettingSelect>
                </SettingRow>
                <SettingToggle
                    id="enableFavoriteActresses"
                    label="高亮已收藏演员"
                    description="详情页对已收藏演员加边框提醒。"
                    className={isJavdbSite ? '' : 'do-hide'}
                />
                <SettingColorRow
                    numberId="highlightedTagNumber"
                    colorId="highlightedTagColor"
                    labelId="highlightedTagLabel"
                    label="分类标签|高亮演员-边框样式"
                    className={isJavdbSite ? '' : 'do-hide'}
                />
            </SettingSection>

            <SettingSection title="网络请求">
                <SettingRow label="请求超时时间（毫秒）">
                    <SettingInput id="httpTimeout" type="number" min="1000" max="10000" />
                </SettingRow>
                <SettingRow label="请求失败重试次数">
                    <SettingInput id="httpRetryCount" type="number" min="1" max="10" />
                </SettingRow>
                <SettingRow
                    label="批量操作并发视频数"
                    controlId="batchOperationConcurrency"
                    description="每部完成评价及全部所选清单后再处理下一部。"
                    tooltip="默认 2，填写正整数。"
                >
                    <SettingInput id="batchOperationConcurrency" type="number" min="1" step="1" />
                </SettingRow>
            </SettingSection>

            <SettingSection title="日志">
                <SettingRow label="启用控制台日志">
                    <SettingSelect id="enableClog">
                        <sl-option value="no">禁用</sl-option>
                        <sl-option value="yes">开启</sl-option>
                    </SettingSelect>
                </SettingRow>
                <SettingRow label="日志最大行数">
                    <SettingInput id="clogMsgCount" type="number" min="100" max="3000" />
                </SettingRow>
            </SettingSection>
        </div>
    );
}
