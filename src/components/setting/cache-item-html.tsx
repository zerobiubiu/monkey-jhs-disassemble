/** 缓存列表的一组数据行和可展开的预览。统计就绪前不允许操作。 */
export interface CacheItemHtmlProps {
    text: string;
    cacheKey: string;
    title: string;
}

export function CacheItemHtml({ text, cacheKey, title }: CacheItemHtmlProps) {
    const detailId = `jhs-cache-detail-${cacheKey}`;
    return (
        <>
            <tr className="cache-item" data-cache-key={cacheKey}>
                <th scope="row" title={title}>{text}</th>
                <td className="cache-count" />
                <td>
                    <div className="jhs-cache-usage">
                        <span className="jhs-cache-track" aria-hidden="true">
                            <span className="jhs-cache-fill" />
                        </span>
                        <span className="cache-size" />
                    </div>
                </td>
                <td>
                    <div className="jhs-cache-actions" role="group" aria-label={text}>
                        <button type="button" className="view-btn" data-key={cacheKey}
                            aria-controls={detailId} aria-expanded="false" disabled>
                            预览
                        </button>
                        <button type="button" className="export-btn" data-key={cacheKey}
                            title="导出为 JSON 文件" disabled>
                            导出
                        </button>
                        <button type="button" className="clean-btn" data-key={cacheKey} disabled>
                            清理
                        </button>
                    </div>
                </td>
            </tr>
            <tr id={detailId} className="jhs-cache-detail" hidden>
                <td colSpan={4}>
                    <p className="jhs-cache-preview-note" />
                    <pre className="jhs-scrollbar" tabIndex={0} aria-label={`${text}内容`} />
                </td>
            </tr>
        </>
    );
}
