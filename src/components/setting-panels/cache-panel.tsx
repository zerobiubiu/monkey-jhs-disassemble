import { SettingSection } from '@components/setting/setting-section';

export interface CachePanelProps {
    panelName: string;
    /** 由 CacheItemHtml 渲染的缓存行。 */
    cacheItemsHtml: string;
}

/** 按名称、条数和占用对照各项缓存。全量清理始终留在本面板，不复用保存设置的按钮位。 */
export function CachePanel({ panelName, cacheItemsHtml }: CachePanelProps) {
    return (
        <div
            id="cache-panel"
            className="content-panel jhs-scrollbar"
            role="tabpanel"
            aria-labelledby="tab-cache-panel"
            style={{ display: panelName === 'cache-panel' ? 'block' : 'none' }}
        >
            <div className="jhs-set-panel-header jhs-cache-head">
                <div>
                    <h2 className="jhs-set-panel-title">缓存管理</h2>
                    <p id="cache-total-size" role="status" tabIndex={-1}>正在统计…</p>
                </div>
                <button id="clean-all" type="button" disabled>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                        stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M3 6h18M9 6V3h6v3M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14M10 10v7m4-7v7" />
                    </svg>
                    清理全部缓存
                </button>
            </div>
            <SettingSection>
                <table className="jhs-cache-table" aria-label="各项缓存占用">
                    <thead>
                        <tr>
                            <th scope="col">缓存项目</th>
                            <th scope="col">记录数</th>
                            <th scope="col">占用空间</th>
                            <th scope="col">操作</th>
                        </tr>
                    </thead>
                    <tbody dangerouslySetInnerHTML={{ __html: cacheItemsHtml }} />
                </table>
            </SettingSection>
            <p className="jhs-cache-note">清理前会列出影响范围。清理后无法撤销，请先导出需要保留的数据。</p>
        </div>
    );
}