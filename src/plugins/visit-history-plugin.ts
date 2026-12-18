/**
 * 访问记录插件 VisitHistoryPlugin —— 记录所有打开过的 javdb 页面，并在影片
 * 详情页的元数据面板（番號/導演/片商/系列/類別/演員 等可跳转链接）上悬浮显示
 * 「最近打开时间」，且悬浮期间**实时跳动**（秒级刷新）。
 *
 * - 记录：每次页面加载 + pageshow(bfcache 恢复) 以**单条写入**记录当前页 path → 时间戳到
 *   持久数据 `jhs_visit_history`（不整表替换，避免用过期镜像抹掉其他页写入），不设条目上限。
 * - 同步：hover / pageshow 时从持久后端回读该 namespace，修正跨标签页与 bfcache
 *   场景下本页内存镜像的滞后。
 * - 显示：详情页元数据面板以事件委托处理 hover（后加的链接同样生效）；每次 hover 先回读
 *   持久数据再取最新 ts；有记录按时间分级配色（近=安全→远=危险）；
 *   无记录显示白底「无访问记录」。查询时精确匹配（pathname+search）优先，
 *   未命中回退同 pathname 任意 search 的最新记录（覆盖翻页/筛选参数不一致）。
 * - 相对时间：<1 分秒前 / <1 时分钟前 / <1 天小时前 / <1 周天前 / 更久日期。
 *
 * 存储：独立持久数据 IndexedDB（内存镜像同步读，后端异步写）。备份：经 SettingPlugin.buildBackupPayload 的
 * `__persistentData.visitHistory` 随 WebDav/本地 JSON 导出；旧版 `__localStorage.jhs_visit_history` 仍兼容导入。
 */
import { isJavdbSite } from '@constants/site';

import { TaskSupervisor } from '@platform/runtime/task-supervisor';
import {
    isPersistentNamespaceLoaded,
    persistentDataStore,
    readPersistentMap,
    writePersistentEntry
} from '@platform/storage/persistent-data-store';
import { siteSelector } from '@platform/site/selectors';

import { BasePlugin } from '@plugins/base-plugin';

import visitHistoryCssRaw from '@styles/visit-history-tooltip.css?raw';

/** localStorage 键：path(pathname+search) → 访问时间戳(ms)。随 WebDav/JSON 备份。 */
export const VISIT_HISTORY_STORAGE_KEY = 'jhs_visit_history';
/** 悬浮文案刷新间隔（ms），秒级相对时间需 ≤1000。 */
const TICK_MS = 500;
/** 同一 namespace 的最小回读间隔（ms）：hover 连刷时避免反复全量回读。 */
const HISTORY_REFRESH_MIN_MS = 1500;

/**
 * 查询某 path 的访问时间：精确匹配（pathname+search 完全一致）优先；
 * 未命中时回退取同 pathname 任意 search 的最新记录——详情页元数据链接的
 * href 往往不带 query（如 `/actors/xxx`），而实际访问的是带翻页/筛选参数的
 * URL（如 `/actors/xxx?page=2`），仅做精确匹配会误报「无访问记录」。
 */
export function lookupVisitTime(history: Record<string, number>, path: string): number | undefined {
    const exact = history[path];
    if (exact !== undefined) return exact;

    // 站点链接与 location.pathname 可能仅差一个结尾斜杠（/series/x 与 /series/x/），
    // 两者视为同一路径；否则会出现「明明访问过却无记录」。
    const forms = [path];
    if (path.length > 1) {
        forms.push(path.endsWith('/') ? path.slice(0, -1) : `${path}/`);
    }

    let best: number | undefined;
    const consider = (value: number | undefined): void => {
        if (value !== undefined && (best === undefined || value > best)) best = value;
    };
    for (const form of forms) {
        consider(history[form]);
        // pathname 边界：base 后必须紧跟 '?' 或结尾，避免 `/actors/a` 误匹配 `/actors/ab`
        const qIndex = form.indexOf('?');
        const base = qIndex === -1 ? form : form.slice(0, qIndex);
        for (const key in history) {
            if (!key.startsWith(base)) continue;
            if (key.length !== base.length && key.charAt(base.length) !== '?') continue;
            consider(history[key]);
        }
    }
    return best;
}

/**
 * 时间分级：一天内=安全（safe），三天内=警告（warn1），一周内=更深警告（warn2），
 * 一个月内=更深（warn3），更久=最严重（danger）；none 表示无访问记录。
 */
export type VisitTier = 'none' | 'safe' | 'warn1' | 'warn2' | 'warn3' | 'danger';

const TIER_CLASS: Record<VisitTier, string> = {
    none: 'jhs-visit-tooltip--none',
    safe: 'jhs-visit-tooltip--safe',
    warn1: 'jhs-visit-tooltip--warn1',
    warn2: 'jhs-visit-tooltip--warn2',
    warn3: 'jhs-visit-tooltip--warn3',
    danger: 'jhs-visit-tooltip--danger'
};

const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/**
 * 按「距今多久」给出访问记录文案与告警等级（纯函数，便于边界测试）。
 *
 * - <1 天：safe（秒/分钟/小时前）
 * - <3 天：warn1
 * - <7 天：warn2
 * - <30 天：warn3
 * - ≥30 天：danger（显示具体日期）
 *
 * @param visitedAt 访问时间戳（ms）
 * @param now 当前时间戳（ms，默认 Date.now，便于测试注入）
 */
export function describeVisitAge(
    visitedAt: number,
    now: number = Date.now()
): { text: string; tier: Exclude<VisitTier, 'none'> } {
    const diff = Math.max(0, now - visitedAt);
    if (diff < DAY_MS) {
        if (diff < MINUTE_MS) {
            return { text: `${Math.max(1, Math.floor(diff / 1000))}秒前打开过`, tier: 'safe' };
        }
        if (diff < HOUR_MS) {
            return { text: `${Math.floor(diff / MINUTE_MS)}分钟前打开过`, tier: 'safe' };
        }
        return { text: `${Math.floor(diff / HOUR_MS)}小时前打开过`, tier: 'safe' };
    }
    const days = Math.floor(diff / DAY_MS);
    // 非安全档统一加「⚠」前置符号：颜色变深之外再给一条非颜色线索。
    if (diff < 3 * DAY_MS) return { text: `⚠ ${days}天前打开过`, tier: 'warn1' };
    if (diff < 7 * DAY_MS) return { text: `⚠ ${days}天前打开过`, tier: 'warn2' };
    if (diff < 30 * DAY_MS) return { text: `⚠ ${days}天前打开过`, tier: 'warn3' };
    const d = new Date(visitedAt);
    const p = (n: number): string => String(n).padStart(2, '0');
    return {
        text: `⚠ ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} 打开过`,
        tier: 'danger'
    };
}

const ALL_TIER_CLASSES = Object.values(TIER_CLASS).join(' ');

export class VisitHistoryPlugin extends BasePlugin {
    private supervisor = new TaskSupervisor();
    private tooltipEl: HTMLElement | null = null;
    private tooltipTimer: number | undefined = undefined;
    /** 当前悬浮的 path（定时器内重读 history 用）。 */
    private activePath: string | null = null;
    private dismissListenerBound = false;
    /** pageshow（bfcache 恢复）监听是否已安装。 */
    private pageshowBound = false;
    /** 是否正在从持久后端刷新访问记录（避免 hover 期间重复回读）。 */
    private historyRefreshing = false;
    /** 上次成功发起回读的时间戳（节流用）。 */
    private lastHistoryRefreshAt = 0;
    /** 等待回读完成后立即重绘的 hover 回调。 */
    private historyRefreshWaiters: Array<() => void> = [];
    /** Turbo 软导航监听是否已安装。 */
    private softNavigationBound = false;

    getName(): string {
        return 'VisitHistoryPlugin';
    }

    async initCss(): Promise<string> {
        return visitHistoryCssRaw;
    }

    async handle(): Promise<void> {
        if (!isJavdbSite) return;
        this.recordVisit();
        this.bindPageshow();
        this.bindSoftNavigation();
        if (window.isDetailPage) {
            this.injectMetaLinkTooltips();
        }
    }

    /**
     * bfcache 前进/后退恢复时脚本不重跑 handle，需补记访问并确保详情页 tooltip 仍可用。
     */
    private bindPageshow(): void {
        if (this.pageshowBound) return;
        this.pageshowBound = true;
        this.supervisor.addEventListener(window, 'pageshow', (event: Event) => {
            if (!isJavdbSite) return;
            this.recordVisit();
            // bfcache 恢复的旧文档镜像可能落后于后端（期间在其他页/标签访问过）
            this.refreshHistory();
            if ((event as PageTransitionEvent).persisted && window.isDetailPage) {
                this.injectMetaLinkTooltips();
            }
        });
    }

    /**
     * JavDB 使用 Turbo 软导航：不重跑 handle，需要补记访问并重挂 tooltip。
     * 非详情页时注入函数因找不到容器而自然跳过。
     */
    private bindSoftNavigation(): void {
        if (this.softNavigationBound) return;
        this.softNavigationBound = true;
        const onSoftNavigate = (): void => {
            if (!isJavdbSite) return;
            this.recordVisit();
            this.refreshHistory();
            this.injectMetaLinkTooltips();
        };
        this.supervisor.addEventListener(document, 'turbo:load', onSoftNavigate);
        this.supervisor.addEventListener(window, 'popstate', onSoftNavigate);
    }

    private recordVisit(): void {
        const path = location.pathname + location.search;
        // 单条写入而非整表替换：bfcache/多标签页下本页镜像可能过期，
        // 用镜像整体覆盖会把其他页面刚写入的访问记录抹掉。
        writePersistentEntry<number>('visitHistory', VISIT_HISTORY_STORAGE_KEY, path, Date.now());
    }

    /**
     * 从持久后端回读访问记录，刷新本页内存镜像。
     *
     * 典型场景：详情页链接默认在新标签页打开、或从其他标签页访问过同一目标，
     * 本页镜像不会自动收到对方写入；hover 时按需刷新即可正确显示访问时间。
     */
    private refreshHistory(onRefreshed?: () => void): void {
        if (onRefreshed) this.historyRefreshWaiters.push(onRefreshed);
        if (!persistentDataStore.isActive) {
            // 旧 localStorage 路径本身跨标签同步，无需回读
            this.flushHistoryWaiters();
            return;
        }
        if (Date.now() - this.lastHistoryRefreshAt < HISTORY_REFRESH_MIN_MS) {
            this.flushHistoryWaiters();
            return;
        }
        if (this.historyRefreshing) return;
        this.historyRefreshing = true;
        this.lastHistoryRefreshAt = Date.now();
        void persistentDataStore
            .refreshNamespace<number>('visitHistory')
            .then(() => undefined)
            .catch((error: unknown) => {
                clog.warn(
                    '访问记录同步失败: ' + (error instanceof Error ? error.message : String(error))
                );
            })
            .finally(() => {
                this.historyRefreshing = false;
                this.flushHistoryWaiters();
            });
    }

    /** 回读完成（或跳过回读）后立即触发等待中的重绘。 */
    private flushHistoryWaiters(): void {
        if (this.historyRefreshWaiters.length === 0) return;
        const waiters = this.historyRefreshWaiters;
        this.historyRefreshWaiters = [];
        for (const waiter of waiters) waiter();
    }

    private readHistory(): Record<string, number> {
        // 懒加载：首次 hover 前 namespace 可能尚未回读，由 refreshHistory 负责加载并回调重绘。
        if (!isPersistentNamespaceLoaded('visitHistory')) return {};
        return readPersistentMap<number>('visitHistory', VISIT_HISTORY_STORAGE_KEY);
    }

    /**
     * 在元数据面板上以事件委托处理悬浮：后续网站新增/替换的链接也能命中，
     * 不依赖注入时的静态链接快照；hover 时先向后端回读一次访问记录。
     */
    private injectMetaLinkTooltips(): void {
        const container = this.findMetaContainer();
        if (!container) return;
        const host = container as HTMLElement & { __jhsVisitDelegated?: boolean };
        if (host.__jhsVisitDelegated) return;
        host.__jhsVisitDelegated = true;

        const findLink = (target: EventTarget | null): HTMLAnchorElement | null => {
            if (!(target instanceof Element)) return null;
            const link = target.closest<HTMLAnchorElement>('.panel-block .value a[href]');
            return link && host.contains(link) ? link : null;
        };

        this.supervisor.addEventListener(host, 'mouseover', (event: Event) => {
            const link = findLink(event.target);
            if (!link) return;
            const path = this.normalizePath(link.getAttribute('href') || '');
            if (!path) return;
            this.activePath = path;
            this.refreshHistory();
            this.showVisitTooltip(link);
        });
        this.supervisor.addEventListener(host, 'mouseout', (event: Event) => {
            const link = findLink(event.target);
            if (!link) return;
            const related = (event as MouseEvent).relatedTarget;
            if (related instanceof Node && link.contains(related)) return;
            this.hideVisitTooltip();
        });
    }

    /** 元数据面板容器：注册表导航区 → 元数据面板 → 旧版 movie-panel-info。 */
    private findMetaContainer(): HTMLElement | null {
        return (
            document.querySelector<HTMLElement>(siteSelector('detailReviewNav')) ??
            document.querySelector<HTMLElement>(siteSelector('detailVideoMetaPanel')) ??
            document.querySelector<HTMLElement>('.movie-panel-info')
        );
    }

    private normalizePath(href: string): string | null {
        if (!href || href.startsWith('javascript:')) return null;
        try {
            const url = new URL(href, location.origin);
            if (url.origin !== location.origin) return null;
            return url.pathname + url.search;
        } catch {
            return null;
        }
    }

    private ensureTooltipEl(): HTMLElement {
        if (!this.tooltipEl || !this.tooltipEl.isConnected) {
            const el = document.createElement('div');
            el.className = 'jhs-visit-tooltip';
            document.body.appendChild(el);
            this.tooltipEl = el;
        }
        if (!this.dismissListenerBound) {
            this.dismissListenerBound = true;
            this.supervisor.addEventListener(window, 'scroll', () => this.hideVisitTooltip(), { capture: true });
            this.supervisor.addEventListener(window, 'resize', () => this.hideVisitTooltip(), { capture: true });
        }
        return this.tooltipEl;
    }

    private applyTier(el: HTMLElement, tier: VisitTier): void {
        el.classList.remove(...ALL_TIER_CLASSES.split(' '));
        el.classList.add(TIER_CLASS[tier]);
    }

    /**
     * 显示 tooltip 并每 TICK_MS 刷新：
     * 1) 重读 localStorage 该 path 的 ts（跨标签访问后立即反映）
     * 2) 重算相对时间文案 + 分级配色；无记录则「无访问记录」白底
     */
    private showVisitTooltip(link: HTMLElement): void {
        const el = this.ensureTooltipEl();
        const expectedPath = this.activePath;
        /** 重算文案、配色与位置；回读完成后立即调用，不必等 tick。 */
        const update = (): void => {
            let ts: number | undefined;
            if (expectedPath) {
                ts = lookupVisitTime(this.readHistory(), expectedPath);
            }
            if (!ts) {
                this.applyTier(el, 'none');
                el.textContent = '无访问记录';
            } else {
                const { text, tier } = describeVisitAge(ts);
                this.applyTier(el, tier);
                el.textContent = text;
            }
            const rect = link.getBoundingClientRect();
            const tw = el.offsetWidth;
            let left = rect.left + rect.width / 2 - tw / 2;
            if (left < 8) left = 8;
            if (left + tw > window.innerWidth - 8) left = window.innerWidth - tw - 8;
            el.style.left = `${Math.round(left)}px`;
            const th = el.offsetHeight;
            let top = rect.top - th - 6;
            if (top < 8) top = rect.bottom + 6;
            el.style.top = `${Math.round(top)}px`;
        };
        el.style.display = 'block';
        update();
        // 后端回读完成后重绘一次：避免先闪现「无访问记录」再等 500ms tick 纠正
        this.refreshHistory(() => {
            if (this.activePath === expectedPath) update();
        });
        clearInterval(this.tooltipTimer);
        this.tooltipTimer = this.supervisor.setInterval(update, TICK_MS);
    }

    private hideVisitTooltip(): void {
        this.activePath = null;
        clearInterval(this.tooltipTimer);
        this.tooltipTimer = undefined;
        if (this.tooltipEl) {
            this.tooltipEl.style.display = 'none';
            this.tooltipEl.textContent = '';
            this.tooltipEl.classList.remove(...ALL_TIER_CLASSES.split(' '));
        }
    }

    destroy(): void {
        this.supervisor.abort();
    }
}
