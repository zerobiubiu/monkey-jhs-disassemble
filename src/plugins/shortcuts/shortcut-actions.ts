/**
 * 快捷键动作实现（业务侧）。
 *
 * 动作目录（id/名称/默认键）在 `@constants/shortcuts`；本文件只负责把每个
 * 动作映射到真实可执行的 DOM 操作或插件方法，并给出页面可用条件。
 *
 * 触发原则：优先复用页面上已经存在的按钮/链接（`.click()`），不另写一套
 * 业务逻辑；因此快捷键与鼠标点击走同一条代码路径，状态、忙碌锁与错误提示一致。
 */

import { SHORTCUT_DEFINITIONS } from '@constants/shortcuts';

import { pageContext } from '@platform/runtime/page-context';
import { siteSelector } from '@platform/site/selectors';
import type { ShortcutAction } from '@platform/ui/shortcut-hub';

import type { ShortcutPlugin } from '@plugins/shortcuts/shortcut-plugin';

/**
 * 从目录读取动作元数据，避免名称/默认键在两处漂移。
 * @param id 动作 id
 * @param run 动作实现
 * @param available 可用条件
 * @returns 分发给中心使用的动作定义
 */
function actionFromDefinition(
    id: string,
    run: () => void | Promise<void>,
    available?: () => boolean
): ShortcutAction {
    const definition = SHORTCUT_DEFINITIONS.find((item) => item.id === id);
    if (!definition) throw new Error(`快捷键动作缺少目录定义: ${id}`);
    return {
        id: definition.id,
        label: definition.label,
        defaultKeys: definition.defaultKeys,
        available,
        run
    };
}

/**
 * 创建当前插件实例对应的全部快捷键动作。
 *
 * 详情页动作统一走 DOM 点击：评分条会被 Rails ajax 替换重建，动作执行时
 * 现查元素才能命中最新节点。
 * @param plugin 快捷键插件（用于 getBean 与其他插件协作）
 * @returns 动作列表（注册顺序即冲突优先级）
 */
export function createShortcutActions(plugin: ShortcutPlugin): ShortcutAction[] {
    /** 弹层（设置/批量/恢复窗口等）打开时不响应页面动作，避免误操作背景页面。 */
    const isOverlayOpen = () => document.querySelector('.layui-layer') !== null;
    const isDetail = () => pageContext.isDetailPage && !isOverlayOpen();
    const isList = () =>
        !isOverlayOpen() &&
        (pageContext.pageType === 'list' ||
            pageContext.pageType === 'fc2' ||
            pageContext.pageType === 'unknown');
    /** 防止连续按键叠开多个设置弹层。 */
    let openingSettings = false;

    /** 左侧批量选择栏按钮（按 data-act 定位，容器由 lp-batch 挂到 body）。 */
    const batchSideButton = (act: string): HTMLButtonElement | null =>
        document.querySelector<HTMLButtonElement>(`.jhs-lp-batch-side [data-act="${act}"]`);

    /**
     * 批量栏动作可用条件：无弹层 + 按钮存在且未禁用。
     *
     * 刻意不复用 `isList()`：`ListPagePlugin.pageTypes` 含 `home`，首页列表容器
     * 迟于 document-idle 时 `pageType` 会停在 `home`，此时侧栏已经建好；
     * 若按 `isList` 门控会出现「看得见面板、按 Ctrl+A 没反应」。
     * 按钮缺失或禁用（如无选择时的「清空」）时返回 false，分发器不拦截按键，
     * `Ctrl+A` 保留浏览器默认的全选文本行为。
     */
    const batchAvailable = (act: string) => (): boolean => {
        if (isOverlayOpen()) return false;
        const button = batchSideButton(act);
        return button !== null && !button.disabled;
    };

    /**
     * 点击左侧批量选择栏按钮。
     *
     * 复用 `lp-batch` 的 document 点击委托（`[data-act]` + 白名单），
     * 与鼠标点击走同一条路径，不复制全选/反选/清空逻辑。
     */
    const clickBatchSideButton = (act: string): void => {
        const button = batchSideButton(act);
        if (!button || button.disabled) return;
        button.click();
    };

    /**
     * 批量浮条（选中 > 0 时出现，`body > .jhs-lp-batch-layer`）内按钮。
     *
     * 浮条按钮与详情页共用同一套类名（`.jhs-fav-btn` / `.jhs-read-btn` /
     * `.jhs-block-btn`），因此详情页动作无需复制执行逻辑，直接命中当前页面的按钮。
     */
    const batchLayerButton = (act: string): HTMLButtonElement | null =>
        document.querySelector<HTMLButtonElement>(`.jhs-lp-batch-layer [data-act="${act}"]`);

    /**
     * 批量浮条动作可用条件：无弹层 + 浮条按钮存在且未禁用。
     *
     * 浮条随选中数出现/移除，因此这些快捷键只在面板存在时响应；
     * 未选中时返回 false，分发器不拦截按键。
     */
    const batchLayerAvailable = (act: string) => (): boolean => {
        if (isOverlayOpen()) return false;
        const button = batchLayerButton(act);
        return button !== null && !button.disabled;
    };

    /** 详情页按钮或批量浮条按钮任一可用。 */
    const detailOrBatch = (act: string) => (): boolean =>
        isDetail() || batchLayerAvailable(act)();

    /**
     * 翻页可用条件：列表语境 + 对应分页链接存在。
     *
     * 与旧 `KeyPageTurningPlugin` 一致：找不到链接时不拦截按键，
     * 第一页按左键不会空吞（旧实现只在链接存在时 preventDefault）。
     */
    const paginationAvailable =
        (key: 'paginationPrevPath' | 'paginationNextPath') => (): boolean =>
            isList() && document.querySelector(siteSelector(key)) !== null;

    /**
     * 当前页面的 N 星按钮。
     *
     * 详情页评分条与批量浮条都渲染 `.jhs-star[data-score]`（同一套类名），
     * 两者不会同时存在，因此一个选择器即可复用。
     */
    const starButton = (score: number): (HTMLElement & { disabled?: boolean }) | null =>
        document.querySelector<HTMLElement & { disabled?: boolean }>(
            `.jhs-star[data-score="${score}"]`
        );

    /**
     * N 星可用条件：详情页或批量浮条上下文成立，且该星存在、未禁用。
     *
     * 详情页评分条在忙碌时加 `.jhs-rating-bar.is-busy`（鼠标被 pointer-events 挡住），
     * 快捷键同样让路，避免与进行中的评分写入竞争。
     */
    const starAvailable = (score: number) => (): boolean => {
        if (!isDetail() && !batchLayerAvailable('watched')()) return false;
        if (document.querySelector('.jhs-rating-bar.is-busy')) return false;
        const star = starButton(score);
        return star !== null && star.disabled !== true;
    };

    /** 点击 N 星；与鼠标点击走同一条路径。 */
    const clickStar = (score: number): void => {
        const star = starButton(score);
        if (!star || star.disabled === true) return;
        star.click();
    };

    /** 点击详情页按钮；元素未就绪时给出明确提示，不假装成功。 */
    const clickDetailButton = (selector: string, label: string): (() => void) => () => {
        const button = document.querySelector<HTMLElement>(selector);
        if (!button) {
            show.info(`快捷键：当前页面未找到${label}`);
            return;
        }
        button.click();
    };

    return [
        actionFromDefinition('open-settings', async () => {
            if (openingSettings || document.querySelector('#shortcut-panel')) return;
            openingSettings = true;
            try {
                await plugin.getBean('SettingPlugin').openSettingDialog();
            } finally {
                openingSettings = false;
            }
        }),
        actionFromDefinition('toggle-log', () => {
            if (clog.isInitialized && clog.container.style.display !== 'none') clog.hide();
            else clog.show();
        }),
        actionFromDefinition('page-top', () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }),
        actionFromDefinition(
            'page-prev',
            () => {
                plugin.getBean('KeyPageTurningPlugin').turnPage('prev');
            },
            paginationAvailable('paginationPrevPath')
        ),
        actionFromDefinition(
            'page-next',
            () => {
                plugin.getBean('KeyPageTurningPlugin').turnPage('next');
            },
            paginationAvailable('paginationNextPath')
        ),
        actionFromDefinition(
            'batch-request-list',
            () => clickBatchSideButton('request-list'),
            batchAvailable('request-list')
        ),
        actionFromDefinition(
            'batch-select-all',
            () => clickBatchSideButton('select-all'),
            batchAvailable('select-all')
        ),
        actionFromDefinition(
            'batch-invert',
            () => clickBatchSideButton('invert'),
            batchAvailable('invert')
        ),
        actionFromDefinition(
            'batch-clear',
            () => clickBatchSideButton('clear'),
            batchAvailable('clear')
        ),
        actionFromDefinition(
            'batch-lists',
            () => {
                const button = batchLayerButton('lists');
                if (button && !button.disabled) button.click();
            },
            batchLayerAvailable('lists')
        ),
        actionFromDefinition(
            'detail-fav',
            clickDetailButton('.jhs-fav-btn', '收藏按钮'),
            detailOrBatch('favorite')
        ),
        actionFromDefinition(
            'detail-watched',
            clickDetailButton('.jhs-read-btn', '已读按钮'),
            detailOrBatch('watched')
        ),
        actionFromDefinition(
            'detail-block',
            clickDetailButton('.jhs-block-btn', '屏蔽按钮'),
            detailOrBatch('filter')
        ),
        actionFromDefinition('rate-1', () => clickStar(1), starAvailable(1)),
        actionFromDefinition('rate-2', () => clickStar(2), starAvailable(2)),
        actionFromDefinition('rate-3', () => clickStar(3), starAvailable(3)),
        actionFromDefinition('rate-4', () => clickStar(4), starAvailable(4)),
        actionFromDefinition('rate-5', () => clickStar(5), starAvailable(5)),
        actionFromDefinition(
            'detail-list',
            () => {
                const panel = document.querySelector<HTMLElement>('.jhs-list-panel');
                if (!panel) {
                    show.info('快捷键：清单面板尚未加载');
                    return;
                }
                panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
                panel.querySelector<HTMLInputElement>('.jhs-list-panel__search')?.focus();
            },
            isDetail
        ),
        actionFromDefinition(
            'detail-preview',
            clickDetailButton('.preview-video-container', '预告片入口'),
            isDetail
        )
    ];
}