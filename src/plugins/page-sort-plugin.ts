/**
 * 内容排序插件 PageSortPlugin —— 集成自 archetype/pageSort.user.js
 * （原脚本整体 L1-190，独立油猴脚本 `Javdb 内容排序` v1.0）。
 *
 * 功能：对 Javdb 的单页内容排序（按名称升序/降序、按评分升序/降序）。
 * 在工具栏注入排序按钮组，点击切换排序方式；再次点击已选中项恢复原始顺序。
 * 排序守卫（MutationObserver）监听 DOM 顺序是否被外部修改，自动重新应用排序。
 *
 * 集成方式：作为 BasePlugin 子类注册到 PluginManager，仅在 javdb 站点注册
 * （main.tsx 的 `if (isJavdbSite)` 块）。原脚本无 GM_* API、无数据源、无网络请求，
 * 纯 DOM + jQuery 操作。原脚本 `@require jquery@4.0.0`，本项目已 ESM import
 * jquery 3.7.1 并挂全局（libs.ts），API 兼容，直接复用全局 $，无需 @require。
 *
 * 原脚本 injectSortStyles() 用 document.createElement('style') 注入 CSS，
 * 此处改走 initCss() 机制返回 CSS 字符串（项目既定模式，替代 GM_addStyle / 手动
 * createElement）。CSS 提取到 src/styles/page-sort-plugin.css。
 *
 * 原脚本 `@run-at document-end` + waitForContainer()，本项目 @run-at document-idle
 * + processPlugins() 在页面加载后执行，且保留 waitForContainer() 等待容器就绪。
 *
 * === 与 jhs 主项目排序系统的协调（doc/36 优化） ===
 * jhs 主项目的 ListPagePlugin.sortItems() 已有排序功能（default/rateCount/
 * date），且 ListPagePlugin.checkDom() 的 MutationObserver 监听 .movie-list childList
 * 会在 DOM 变更后调用 sortItems()。PageSortPlugin 若独立运行会与 jhs 排序系统冲突：
 * 1. 双重排序互相覆盖（两者都 append .item 到 .movie-list）
 * 2. 两个 MutationObserver 互相触发可能死循环
 * 3. AutoPagePlugin 瀑布流 append 新页会触发 sortGuard 重新排序打乱分页
 *
 * 协调方案（本插件单方面适配，不改 jhs 排序系统）：
 * 1. sortGuard 监听容器 childList，瀑布流 append 时自动重排（有重试上限）
 * 2. 仅 isListPage 时注入（与 jhs 排序按钮一致）
 * 3. 复用 jhs 的 data-original-index 属性（不另建 data-sort-original-index）
 * 4. 排序互斥：点击本插件按钮时清除 localStorage 的 jhs_sortMethod（让 jhs 排序
 *    不再生效）；并通过事件委托监听 #sort-toggle-btn 点击，jhs 排序时清除本插件
 *    activeSort + 选中态（让本插件排序不再生效）——同一时刻仅一个排序系统生效
 * 5. sortGuard 暂停：applySort 前临时 disconnect sortGuard，排序完成 + takeRecords
 *    后 reconnect，避免自身 append 触发守卫；jhs sortItems 触发的 childList 仍会
 *    触发 sortGuard，但因 jhs_sortMethod 已被清除（第 4 点），sortGuard 重新应用
 *    pageSort 排序是正确的（恢复 pageSort 排序结果）
 *
 * 控制流保留要点（原脚本逻辑）：
 * 1. SORT_CONFIGS 单一数据源：按钮文本 + 排序函数，新增排序方式只需追加一条
 * 2. data-original-index 标记原始位置（复用 jhs 属性），用于恢复原始顺序
 * 3. applySort 重入守卫（isApplyingSort），防止排序守卫自己触发自己
 * 4. sortGuard.takeRecords() 清空 append 产生的 mutation 记录，防止微任务触发误判
 * 5. MutationObserver 监听 childList，外部修改顺序时自动重新应用（重试上限 5 次）
 * 6. 再次点击已选中项取消选中并恢复原始顺序
 * 7. waitForContainer 用 MutationObserver 等待 body > section > div 出现
 */
import { siteSelector } from '@platform/site/selectors';

import { BasePlugin } from '@plugins/base-plugin';

import pageSortCssRaw from '@styles/page-sort-plugin.css?raw';

/** 日志前缀。 */
const LOG = '[pageSort]';

/** 排序方式配置（单一数据源：按钮文本 + 排序函数）。 */
interface SortConfig {
    /** 按钮文本（同时作为排序方式标识）。 */
    label: string;
    /** 排序函数：原地排序 items 数组。 */
    sortFn: (items: HTMLElement[]) => HTMLElement[];
    /** 是否已实现（未实现时跳过，仅日志记录）。 */
    implemented: boolean;
}

/**
 * 排序比较函数（番号对比）。
 * 从 item 的 `a > div.video-title > strong` 提取文本，localeCompare 对比。
 *
 * @param $itemA jQuery 包装的 item A
 * @param $itemB jQuery 包装的 item B
 * @returns 负/零/正
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- jQuery object, used with .find()/.text()
function compareItems($itemA: any, $itemB: any): number {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- jQuery object, used with .find()/.length/.text()
    const getStrongText = ($item: any): string => {
        const $strong = $item.find('a > div.video-title > strong');
        return $strong.length ? $strong.text().trim() : '';
    };
    const textA = getStrongText($itemA);
    const textB = getStrongText($itemB);
    return textA.localeCompare(textB);
}

/**
 * 从 item 节点提取评分。
 * 解析 `a > div.score > span` 中的浮点数。
 *
 * @param $item jQuery 包装的 item
 * @returns 评分浮点数；无评分返回 0
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- jQuery object, used with .find()/.length/.text()
function getScore($item: any): number {
    const $span = $item.find('a > div.score > span');
    if (!$span.length) return 0;
    const text = $span.text().trim();
    const match = text.match(/(\d+\.\d+)/);
    if (!match) return 0;
    return parseFloat(match[1]) || 0;
}

/**
 * 从 item 节点提取发布时间戳。
 * 解析 `a > div.meta`，支持 `YYYY-MM-DD` 与可选的 `HH:mm[:ss]`；
 * 无日期/格式不匹配返回 null（排序时统一置末尾）。
 *
 * @param $item jQuery 包装的 item
 * @returns UTC 毫秒时间戳；无法解析返回 null
 */
function getTime($item: JQuery<HTMLElement>): number | null {
    const $meta = $item.children('a').children(siteSelector('listMeta'));
    if (!$meta.length) return null;
    const text = $meta.first().text().trim();
    const match = text.match(
        /(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/
    );
    if (!match) return null;
    const timestamp = Date.UTC(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3]),
        Number(match[4] || 0),
        Number(match[5] || 0),
        Number(match[6] || 0)
    );
    return Number.isNaN(timestamp) ? null : timestamp;
}

/** 按发布时间比较；无日期卡片无论升降序都排在末尾。 */
function compareTime(
    $itemA: JQuery<HTMLElement>,
    $itemB: JQuery<HTMLElement>,
    direction: 1 | -1
): number {
    const timeA = getTime($itemA);
    const timeB = getTime($itemB);
    if (timeA === null && timeB === null) return 0;
    if (timeA === null) return 1;
    if (timeB === null) return -1;
    return (timeA - timeB) * direction;
}

/**
 * 创建排序按钮 span 元素。
 *
 * @param text 按钮文本
 * @returns jQuery 包装的 span.button.is-small
 */
function newOption(text: string) {
    return $('<span>', {
        text: text,
        class: 'button is-small'
    });
}

/** 排序配置表。新增排序方式只需在此数组追加一条，按钮和排序逻辑自动同步。 */
const SORT_CONFIGS: SortConfig[] = [
    {
        label: '按照名称升序',
        sortFn: (items) => items.sort((a, b) => compareItems($(a), $(b))),
        implemented: true
    },
    {
        label: '按照名称降序',
        sortFn: (items) => items.sort((a, b) => compareItems($(b), $(a))),
        implemented: true
    },
    {
        label: '按照评分升序',
        sortFn: (items) => items.sort((a, b) => getScore($(a)) - getScore($(b))),
        implemented: true
    },
    {
        label: '按照评分降序',
        sortFn: (items) => items.sort((a, b) => getScore($(b)) - getScore($(a))),
        implemented: true
    },
    {
        label: '按照时间升序',
        sortFn: (items) => items.sort((a, b) => compareTime($(a), $(b), 1)),
        implemented: true
    },
    {
        label: '按照时间降序',
        sortFn: (items) => items.sort((a, b) => compareTime($(a), $(b), -1)),
        implemented: true
    }
];

/**
 * 内容排序插件主类。
 *
 * 原脚本对应行号：L1-190（整体）。原脚本用 IIFE 闭包承载局部状态
 * （activeSort/isApplyingSort/sortGuardRetries/sortGuard/$container），此处转为类私有字段。
 *
 * 与 jhs 排序系统协调见文件头注释。
 */
export class PageSortPlugin extends BasePlugin {
    /** 视频列表容器（createSortSelector 时查询，applySort 重查询其子项）。 */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- jQuery object, used with .find()/.length
    private $container: any = null;
    /** 当前激活的排序方式（null = 原始顺序）。 */
    private activeSort: string | null = null;
    /** 守卫：防止排序守卫自己触发自己。 */
    private isApplyingSort = false;
    /** 安全计数器，防止极端情况死循环。 */
    private sortGuardRetries = 0;
    /** 守卫重试上限。 */
    private readonly MAX_GUARD_RETRIES = 5;
    /** 排序守卫：监听页面是否把顺序改了回来。 */
    private sortGuard: MutationObserver | null = null;
    /** 排序按钮组 jQuery 对象（供 jhs 排序时清除选中态）。 */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- jQuery object, used with .find()/.length
    private $buttons: any = null;

    /**
     * 返回插件名，供 PluginManager 注册去重。
     *
     * @returns "PageSortPlugin"
     */
    getName(): string {
        return 'PageSortPlugin';
    }

    /**
     * 注入排序按钮选中态样式。由 PluginManager.processCss 在 handle 之前调用。
     * 原脚本 injectSortStyles() 用 document.createElement('style')，此处走 initCss
     * 机制返回 CSS 字符串。
     *
     * @returns page-sort-plugin.css 全文
     */
    async initCss(): Promise<string> {
        return pageSortCssRaw;
    }

    /**
     * 主处理：列表页 + 非 autoPage 时等待容器出现后注入排序选择器。
     * 对应原 L178-190 + waitForContainer。
     *
     * 与 jhs 协调：
     * - 仅 isListPage 时注入（与 jhs 排序按钮 #sort-toggle-btn 一致）
     * - sortGuard 监听容器 childList，瀑布流 append 时若用户已选排序方式
     *   则自动重排（含新追加项），有 MAX_GUARD_RETRIES 上限防死循环
     *
     * @returns Promise<void>；无显式抛出
     */
    async handle(): Promise<void> {
        if (!(window as unknown as Record<string, unknown>).isListPage) return;
        this.waitForContainer();
    }

    /**
     * 等待页面容器出现后注入排序选择器。对应原 L179-190。
     * 先同步尝试 createSortSelector（document-idle 时容器通常已就绪），
     * 失败才挂 MutationObserver 等待异步渲染的容器。
     */
    private waitForContainer(): void {
        // 本项目 @run-at document-idle，body > section > div 在 handle 调用时
        // 通常已就绪。MutationObserver 不会在 observe 时立即触发回调，只在后续
        // mutation 时触发；静态页面（如 /lists/{id} 清单详情页无瀑布流 append）
        // 可能长期无 body 子树 mutation，导致 observer 永不触发、排序按钮组
        // 不注入（原脚本 @run-at document-end，依赖 mutation 等 section 出现，
        // 本项目 idle 时 section 已在，该模式失效）。故先同步尝试注入，成功则
        // 返回；失败才走 observer 等待异步渲染的容器。
        if (this.createSortSelector()) return;
        console.log(`${LOG} 页面容器未就绪，开始 MutationObserver 等待`);
        const observer = new MutationObserver(
            (_mutations: MutationRecord[], obs: MutationObserver) => {
                if (this.createSortSelector()) {
                    obs.disconnect();
                }
            }
        );
        observer.observe(document.body, { childList: true, subtree: true });
    }

    /**
     * 创建排序选择器：查找工具栏/列表容器、标记原始位置、构建按钮组、注册事件。
     * 对应原 L48-176。
     */
    private createSortSelector(): boolean {
        const $toolbar = $('body > section > div > div.toolbar');
        if (!$toolbar.length) {
            console.warn(`${LOG} 未找到工具栏 .toolbar，跳过排序选择器注入`);
            return false;
        }
        const $container = $(siteSelector('listHome'));
        if (!$container.length) {
            console.warn(`${LOG} 未找到视频列表容器 .movie-list，跳过排序选择器注入`);
            return false;
        }
        this.$container = $container;

        const $items = $container.children('.item');
        if ($items.length === 0) {
            console.warn(`${LOG} 视频列表为空，跳过排序选择器注入`);
            return false;
        }

        // 复用 jhs 的 data-original-index 属性标记原始位置（jhs sortItems 也用此属性）
        // 仅当 item 未标记时才打标，避免覆盖 jhs 已标记的索引
        $items.each(function (this: HTMLElement, i: number) {
            if (!this.hasAttribute('data-original-index')) {
                this.setAttribute('data-original-index', String(i));
            }
        });

        // 排序守卫：监听页面是否把顺序改了回来
        const sortGuard = new MutationObserver(() => {
            // 批量加载期间逐页 append 会触发守卫；每页全量重排是 O(卡片数)，
            // 且会耗尽重试次数。加载结束后由 refreshAfterBulkLoad 统一重排一次。
            if (this.isBulkLoading()) return;
            if (this.activeSort && !this.isApplyingSort) {
                if (this.sortGuardRetries >= this.MAX_GUARD_RETRIES) {
                    console.warn(
                        `${LOG} 排序守卫重试已达上限 (${this.MAX_GUARD_RETRIES})，放弃自动恢复`
                    );
                    return;
                }
                this.sortGuardRetries++;
                console.log(
                    `${LOG} 检测到 DOM 顺序被外部修改，重新应用排序 (${this.sortGuardRetries}/${this.MAX_GUARD_RETRIES})`
                );
                this.applySort(this.activeSort);
            }
        });
        this.sortGuard = sortGuard;
        sortGuard.observe($container[0], { childList: true });

        // 构建排序按钮组
        const $buttonGroup = $('<div>', {
            css: {
                display: 'inline-block',
                marginBottom: '.1rem',
                lineHeight: '2.2rem',
                marginRight: '.4rem',
                marginLeft: 'auto'
            }
        });
        const $buttons = $('<div>', {
            class: 'buttons has-addons'
        });
        this.$buttons = $buttons;
        $buttonGroup.append($buttons);
        $toolbar.append($buttonGroup);

        // 从配置表遍历创建排序选项按钮
        SORT_CONFIGS.forEach((config: SortConfig) => {
            $buttons.append(newOption(config.label));
        });

        // 事件委托：处理排序按钮点击（用箭头函数保留 this 为类实例）
        $buttons.on('click', '.button.is-small', (e: Event) => {
            e.preventDefault();
            e.stopPropagation();

            const $this = $(e.currentTarget);
            const isActive = $this.hasClass('selected-method');

            // 用户手动操作，重置守卫重试计数器
            this.sortGuardRetries = 0;

            // 排序互斥：清除 jhs 的排序方式（让 jhs sortItems 不再生效）
            localStorage.removeItem('jhs_sortMethod');

            if (isActive) {
                // 再次点击已选中项：取消选中并恢复原始顺序
                $this.removeClass('selected-method');
                this.activeSort = null;
                this.applySort(null);
            } else {
                // 移除其他按钮的选中状态
                $this.siblings('.selected-method').removeClass('selected-method');
                // 设置当前按钮为选中态
                $this.addClass('selected-method');
                const method = $this.text();
                this.activeSort = method;
                this.applySort(method);
            }
        });

        // 监听 jhs 排序按钮点击：jhs 排序时清除本插件 activeSort + 选中态
        // 这样同一时刻仅一个排序系统生效，避免互相覆盖
        $('#sort-toggle-btn').on('click', () => {
            this.activeSort = null;
            this.sortGuardRetries = 0;
            if (this.$buttons) {
                this.$buttons.find('.selected-method').removeClass('selected-method');
            }
        });

        console.log(`${LOG} 排序选择器已注入，共 ${$items.length} 个影片`);
        return true;
    }

    /**
     * 批量加载结束后按当前激活排序统一重排一次。
     * 加载期间 sortGuard 会跳过硬加载页，避免每页全量排序耗尽重试。
     */
    refreshAfterBulkLoad(): void {
        if (!this.activeSort) return;
        this.sortGuardRetries = 0;
        this.applySort(this.activeSort);
    }

    /**
     * 执行排序（统一的排序入口）。对应原 L97-135。
     * 重查询当前 DOM 中的节点（防止节点被替换后引用失效），按 sortMethod 排序后
     * append 回容器；临时 disconnect sortGuard 防止自身 append 触发守卫，排序完成
     * + takeRecords 后 reconnect。
     *
     * @param sortMethod 排序方式（SORT_CONFIGS 中的 label），null 表示恢复原始顺序
     */
    private applySort(sortMethod: string | null): void {
        if (this.isApplyingSort) return;
        this.isApplyingSort = true;

        // 临时 disconnect sortGuard，避免自身 append 触发守卫
        this.sortGuard?.disconnect();

        try {
            // 重新查询当前 DOM 中的节点（防止节点被替换后引用失效）
            const currentItems: HTMLElement[] = this.$container.children('.item').get();
            if (currentItems.length === 0) {
                return;
            }

            if (sortMethod === null) {
                // 恢复原始顺序（无需查配置表）。
                // 瀑布流新加载的卡片没有 data-original-index（jhs 的 sortItems 在
                // jhs_sortMethod 键缺失时提前 return）：不能按缺省 0 参与排序，
                // 否则整页新卡会跳到列表最前（doc/81 P1-18）。新卡保持 DOM 顺序
                // 追加在已标记项之后，并补打递增索引供后续恢复稳定。
                const marked: HTMLElement[] = [];
                const unmarked: HTMLElement[] = [];
                for (const item of currentItems) {
                    if (item.hasAttribute('data-original-index')) marked.push(item);
                    else unmarked.push(item);
                }
                marked.sort((a: HTMLElement, b: HTMLElement) => {
                    const ai = parseInt(a.getAttribute('data-original-index') || '0', 10) || 0;
                    const bi = parseInt(b.getAttribute('data-original-index') || '0', 10) || 0;
                    return ai - bi;
                });
                let nextIndex =
                    marked.length > 0
                        ? Math.max(
                              ...marked.map(
                                  (el) =>
                                      parseInt(el.getAttribute('data-original-index') || '0', 10) || 0
                              )
                          ) + 1
                        : 0;
                for (const item of unmarked) {
                    item.setAttribute('data-original-index', String(nextIndex++));
                }
                this.$container.append([...marked, ...unmarked]);
                console.log(`${LOG} 已恢复原始顺序`);
            } else {
                // 从配置表查找对应的排序函数
                const config = SORT_CONFIGS.find((c: SortConfig) => c.label === sortMethod);
                if (!config) {
                    console.warn(`${LOG} 未识别的排序选项: ${sortMethod}`);
                    return;
                }
                if (!config.implemented || !config.sortFn) {
                    console.log(`${LOG} ${sortMethod} - 待实现`);
                    return;
                }
                config.sortFn(currentItems);
                this.$container.append(currentItems);
                console.log(`${LOG} 已${sortMethod}排列 ${currentItems.length} 个影片`);
            }

            // 清空 append 产生的 mutation 记录，防止 reconnect 后微任务触发误判
            this.sortGuard?.takeRecords();
        } finally {
            // reconnect sortGuard 继续监听外部修改
            if (this.$container && this.sortGuard) {
                this.sortGuard.observe(this.$container[0], { childList: true });
            }
            this.isApplyingSort = false;
        }
    }
}
