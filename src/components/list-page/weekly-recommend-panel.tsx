/** 首页推荐非模态浮层；入口按钮由 `side-bar-registry` 申报，推荐内容由控制器移动原生节点填入。 */
export function WeeklyRecommendPanel() {
    return (
        <div id="jhs-weekly-recommend-panel" className="jhs-weekly-recommend-panel"
            role="dialog" aria-modal="false" aria-labelledby="jhs-weekly-recommend-title" hidden>
            <header className="jhs-weekly-recommend-header">
                <div id="jhs-weekly-recommend-title" />
                <button type="button" className="button jhs-weekly-recommend-close"
                    aria-label="关闭每周推荐">关闭</button>
            </header>
            <div className="jhs-weekly-recommend-content jhs-scrollbar">
                <div className="jhs-weekly-recommend-filters" />
            </div>
        </div>
    );
}
