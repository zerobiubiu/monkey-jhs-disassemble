/**
 * MissAV 同番号卡片折叠插件 MissavCardGroupPlugin。
 *
 * 在同一 `div.grid` 内把「番号相同 + 标题兼容」的卡片折叠成一组：保留版本
 * 优先级最高的主卡可见，其余成员隐藏。全部操作控件都嵌在封面左上角，**不撑高
 * 卡片、不在网格上方塞独立灰条**：
 * - 主卡封面左上角 `.jhs-missav-group-toggle`：折叠态 `+N`、展开态 `收起`；
 * - 展开成员封面左上角 `.jhs-missav-group-member-pill`：静默角标 `2/3`；
 * - 页面存在筛选栈时，栈末尾追加无框静默开关 `.jhs-missav-group-inline-toggle`；
 * - 此外注册油猴菜单「合并同番号：切换开 / 关」作为全局入口（首页无筛选栈时用）。
 *
 * 关键约束：
 * - **绝不永久折叠**：展开态只存在于内存；销毁或重算时成员按注释锚点还位，
 *   不残留 `data-jhs-card-group-folded`。
 * - **不包 wrapper**：成员只在网格内移动位置（`insertAdjacentElement`），
 *   保持 Tailwind Grid 列流。
 * - **不抢预览**：折叠胶囊点击在捕获阶段 `preventDefault + stopPropagation`，
 *   既不被 `missav-video-preview` 拦截，也不触发站点 Alpine 的卡片委托。
 * - **筛选联动**：监听 `jhs-missav-filter-changed`，主卡被筛选隐藏后由次卡
 *   顶替；被筛选隐藏的卡片不参与折叠计数，也不被折叠属性二次隐藏。
 *
 * 收藏页（`/cn/saved` 等）不启用：自动隐藏用户收藏的多版本违背浏览意图。
 */

import type { SiteType } from '@platform/runtime/page-context';
import { TaskSupervisor } from '@platform/runtime/task-supervisor';
import {
    MSF_GROUP_FOLDED_ATTR,
    setMissavCellHidden,
    syncMissavCellDisplay
} from '@platform/site/missav-grid-cell';
import { isMissavSavedPage } from '@platform/site/missav-paths';
import {
    missavGroupInlineToggleHtml,
    missavGroupMemberPillHtml,
    missavGroupSavedBadgeHtml,
    missavGroupToggleHtml
} from '@components/missav-card-group/missav-card-group';

import { BasePlugin } from '@plugins/base-plugin';
import {
    formatGroupInlineLabel,
    formatGroupInlineSignature,
    formatGroupMemberPillLabel,
    formatGroupToggleLabel,
    formatGroupToggleTitle,
    planMissavCardGroups,
    summarizeGroupSaved
} from '@plugins/missav-card-group/missav-card-group-plan';
import type { MissavCardGroupPlan } from '@plugins/missav-card-group/missav-card-group-plan';

import missavCardGroupCssRaw from '@styles/missav-card-group/missav-card-group.css?raw';

/** 全局折叠开关的 localStorage 键（默认开启）。 */
const STORAGE_KEY = 'jhs_missav_card_group_enabled';
const TOGGLE_SEL = '.jhs-missav-group-toggle';
const MEMBER_PILL_SEL = '.jhs-missav-group-member-pill';
const INLINE_TOGGLE_SEL = '.jhs-missav-group-inline-toggle';
const GROUP_SAVED_BADGE_SEL = '.jhs-missav-group-saved-badge';
const FILTER_STACK_SEL = '.jhs-missav-filter-stack';
/** 展开态标识（`lead` / `member`），也是我们自己的 UI 归属标记。 */
const EXPANDED_ATTR = 'data-jhs-group-expanded';
const SELF_UI_SEL = `${TOGGLE_SEL}, ${MEMBER_PILL_SEL}, ${INLINE_TOGGLE_SEL}, ${GROUP_SAVED_BADGE_SEL}`;
/** 筛选栈广播的结果变化事件（零跨域 import，只按事件名协作）。 */
const FILTER_CHANGED_EVENT = 'jhs-missav-filter-changed';
/** 增量重算防抖。 */
const APPLY_DEBOUNCE_MS = 120;

/** 把组件渲染的 HTML 字符串转为单节点。 */
function renderHtmlElement(html: string): HTMLElement {
    const template = document.createElement('template');
    template.innerHTML = html.trim();
    return template.content.firstElementChild as HTMLElement;
}

/**
 * MissAV 同番号卡片折叠插件。
 */
export class MissavCardGroupPlugin extends BasePlugin {
    /** 统一生命周期管理器：事件监听、Observer、防抖定时器。 */
    private supervisor = new TaskSupervisor();
    /** body 级增量观察器（发现新 `div.grid` 与卡片水合变化）。 */
    private observer: MutationObserver | null = null;
    /** 当前生效的分组（按 ID 索引）。 */
    private plans = new Map<string, MissavCardGroupPlan>();
    /** 已展开（用户主动查看）的分组 ID，仅内存态。 */
    private expanded = new Set<string>();
    /** 展开态成员 cell → 原始位置的注释锚点。 */
    private anchors = new Map<HTMLElement, Comment>();
    /** 防抖定时器 ID（0 = 无）。 */
    private debounceTimer = 0;
    /** 销毁后忽略延迟回调。 */
    private disposed = false;

    getName(): string {
        return 'MissavCardGroupPlugin';
    }

    get sites(): SiteType[] {
        return ['missav'];
    }

    async initCss(): Promise<string> {
        return missavCardGroupCssRaw;
    }

    async handle(): Promise<void> {
        // 收藏页保留全部版本可见，避免自动隐藏用户收藏
        if (isMissavSavedPage(location.pathname)) return;

        // 捕获阶段处理：先于站点 Alpine 委托与预览插件，彻底断掉外层点击副作用
        this.supervisor.addEventListener(document, 'click', this.onClick, { capture: true });
        this.supervisor.addEventListener(document, FILTER_CHANGED_EVENT, this.onFilterChanged);
        this.observer = this.supervisor.observe(
            document.body,
            (records) => {
                if (!this.hasRelevantMutation(records)) return;
                this.scheduleApply();
            },
            {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['data-status', 'data-score', 'data-missav-saved', 'data-meta-sig']
            }
        );
        this.registerMenu();
        this.applyNow();
    }

    destroy(): void {
        this.disposed = true;
        this.restoreMembers();
        this.removeGroupArtifacts();
        this.plans.clear();
        this.expanded.clear();
        this.supervisor.abort();
    }

    // ───────────────────────── 事件 ─────────────────────────

    /** 油猴菜单入口：首页等无筛选栈的页面也能全局切换。 */
    private registerMenu(): void {
        try {
            GM_registerMenuCommand('\u{1F500} 合并同番号：切换开 / 关', () => {
                this.toggleGlobal();
            });
        } catch {
            /* 某些环境不支持 GM_registerMenuCommand */
        }
    }

    /** 委托点击：单组展开/收起、筛选栈内联开关。 */
    private onClick = (evt: Event): void => {
        const target = evt.target as Element | null;
        if (!target) return;

        const toggle = target.closest<HTMLElement>(TOGGLE_SEL);
        if (toggle) {
            // 双保险：既不放行站点卡片委托，也不让事件冒到任何外层处理器
            evt.preventDefault();
            evt.stopPropagation();
            const id = toggle.getAttribute('data-jhs-group-id');
            if (id) this.toggleGroup(id);
            return;
        }

        if (target.closest(INLINE_TOGGLE_SEL)) {
            evt.preventDefault();
            evt.stopPropagation();
            this.toggleGlobal();
        }
    };

    /** 筛选结果变化：同步重算主卡与折叠态（主卡可能被筛选隐藏）。 */
    private onFilterChanged = (): void => {
        this.applyNow();
    };

    /** 切换单组展开态。 */
    private toggleGroup(id: string): void {
        if (this.expanded.has(id)) this.expanded.delete(id);
        else this.expanded.add(id);
        this.applyNow();
    }

    /** 切换全局折叠开关并持久化。 */
    private toggleGlobal(): void {
        const next = localStorage.getItem(STORAGE_KEY) === '0';
        localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
        this.applyNow();
    }

    /** 防抖重算：瀑布流追加与卡片水合时使用。 */
    private scheduleApply(): void {
        clearTimeout(this.debounceTimer);
        this.debounceTimer = this.supervisor.setTimeout(() => {
            this.debounceTimer = 0;
            this.applyNow();
        }, APPLY_DEBOUNCE_MS);
    }

    /** 过滤自身 UI 与注释锚点产生的变更，避免自触发死循环。 */
    private hasRelevantMutation(records: MutationRecord[]): boolean {
        for (const record of records) {
            const target = record.target as Element | null;
            if (target?.closest?.(SELF_UI_SEL)) continue;
            if (record.type === 'attributes') return true;
            const nodes = [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)];
            for (const node of nodes) {
                if (node.nodeType !== Node.ELEMENT_NODE) continue;
                if ((node as Element).closest(SELF_UI_SEL)) continue;
                return true;
            }
        }
        return false;
    }

    // ───────────────────────── 主流程 ─────────────────────────

    /** 全量重算：还位 → 清残留 → 重新分组 → 折叠/展开 → 同步内联开关。 */
    private applyNow(): void {
        if (this.disposed) return;
        this.restoreMembers();
        this.removeGroupArtifacts();

        const enabled = localStorage.getItem(STORAGE_KEY) !== '0';
        const plans = planMissavCardGroups(document);
        this.plans = new Map(plans.map((plan) => [plan.id, plan]));
        this.expanded = new Set([...this.expanded].filter((id) => this.plans.has(id)));

        for (const plan of plans) {
            if (!enabled) continue;
            const expanded = this.expanded.has(plan.id);
            this.renderToggle(plan, expanded);
            if (expanded) this.expandPlan(plan);
            else this.foldPlan(plan);
        }

        this.syncInlineToggle(plans, enabled);
        // 丢弃本次写入产生的 mutation 记录（DOM 迁移/属性写入不该再触发重算）
        this.observer?.takeRecords();
    }

    /** 把展开态成员还位到注释锚点并清除折叠标记。 */
    private restoreMembers(): void {
        for (const [cell, anchor] of this.anchors) {
            if (anchor.parentElement) anchor.parentElement.insertBefore(cell, anchor);
            anchor.remove();
            setMissavCellHidden(cell, MSF_GROUP_FOLDED_ATTR, false);
            syncMissavCellDisplay(cell);
        }
        this.anchors.clear();

        // 兜底：清除任何来源的折叠标记（含上次会话残留）
        document.querySelectorAll<HTMLElement>(`[${MSF_GROUP_FOLDED_ATTR}]`).forEach((cell) => {
            setMissavCellHidden(cell, MSF_GROUP_FOLDED_ATTR, false);
            syncMissavCellDisplay(cell);
        });
    }

    /** 移除本插件的按钮、角标、收藏聚合徽标与展开态属性。 */
    private removeGroupArtifacts(): void {
        document.querySelectorAll<HTMLElement>(TOGGLE_SEL).forEach((el) => el.remove());
        document.querySelectorAll<HTMLElement>(MEMBER_PILL_SEL).forEach((el) => el.remove());
        document.querySelectorAll<HTMLElement>(INLINE_TOGGLE_SEL).forEach((el) => el.remove());
        document.querySelectorAll<HTMLElement>(GROUP_SAVED_BADGE_SEL).forEach((el) => el.remove());
        document
            .querySelectorAll<HTMLElement>(`[${EXPANDED_ATTR}]`)
            .forEach((el) => el.removeAttribute(EXPANDED_ATTR));
    }

    /** 折叠：隐藏全部成员（筛选已隐藏的卡片不参与），并在主卡同步组级收藏态。 */
    private foldPlan(plan: MissavCardGroupPlan): void {
        for (const member of plan.members) {
            setMissavCellHidden(member.cell, MSF_GROUP_FOLDED_ATTR, true);
            syncMissavCellDisplay(member.cell);
        }
        this.renderGroupSavedBadge(plan);
    }

    /** 在折叠态主卡底部信息区注入组级 MissAV 收藏聚合徽标（`×N` 计数 / 虚线态）。 */
    private renderGroupSavedBadge(plan: MissavCardGroupPlan): void {
        const metaRow = plan.lead.card.querySelector<HTMLElement>(':scope > .jhs-missav-card-meta');
        if (!metaRow) return;
        const summary = summarizeGroupSaved(plan);
        if (!summary.shouldRenderBadge) return;
        metaRow.prepend(
            renderHtmlElement(
                missavGroupSavedBadgeHtml({
                    dashed: summary.dashed,
                    countLabel: summary.countLabel,
                    title: summary.title,
                    ariaLabel: summary.ariaLabel
                })
            )
        );
    }

    /** 展开：成员紧随主卡并排展示，并打展开标识与静默角标。 */
    private expandPlan(plan: MissavCardGroupPlan): void {
        const lead = plan.lead.cell;
        // 展开态标识写在卡片本体（恒为 .thumbnail.group）：描边样式按
        // `.thumbnail.group[data-jhs-group-expanded] > .relative` 匹配封面容器
        plan.lead.card.setAttribute(EXPANDED_ATTR, 'lead');
        let cursor: Element = lead;
        const total = plan.members.length + 1;

        plan.members.forEach((member, index) => {
            const parent = member.cell.parentElement ?? plan.grid;
            const anchor = document.createComment(`jhs-missav-group-anchor:${member.slug}`);
            parent.insertBefore(anchor, member.cell);
            this.anchors.set(member.cell, anchor);

            setMissavCellHidden(member.cell, MSF_GROUP_FOLDED_ATTR, false);
            syncMissavCellDisplay(member.cell);

            cursor.insertAdjacentElement('afterend', member.cell);
            cursor = member.cell;

            member.card.setAttribute(EXPANDED_ATTR, 'member');
            // 角标挂在成员封面左上角：绝不撑高卡片、也不压住标题区
            member.card.querySelector<HTMLElement>('div.relative')?.append(
                renderHtmlElement(
                    missavGroupMemberPillHtml({
                        label: formatGroupMemberPillLabel(index + 2, total),
                        title: member.label
                    })
                )
            );
        });
    }

    /** 在**主卡封面左上角**渲染展开/收起胶囊（零卡片高度影响）。 */
    private renderToggle(plan: MissavCardGroupPlan, expanded: boolean): void {
        const cover = plan.lead.card.querySelector<HTMLElement>('div.relative');
        if (!cover) return;
        cover.append(
            renderHtmlElement(
                missavGroupToggleHtml({
                    groupId: plan.id,
                    label: formatGroupToggleLabel(plan.members.length, expanded),
                    count: plan.members.length,
                    title: formatGroupToggleTitle(plan.members),
                    expanded
                })
            )
        );
    }

    /**
     * 页面存在筛选栈且当前页有可合并组时，在栈末尾维护无框静默开关。
     *
     * 无筛选栈（如首页）不强行插入独立灰条：用封面 `+N` 或油猴菜单操作即可。
     */
    private syncInlineToggle(plans: readonly MissavCardGroupPlan[], enabled: boolean): void {
        const stack = document.querySelector<HTMLElement>(FILTER_STACK_SEL);
        const existing = stack?.querySelector<HTMLElement>(INLINE_TOGGLE_SEL) ?? null;
        if (!stack || plans.length === 0) {
            existing?.remove();
            return;
        }

        const signature = formatGroupInlineSignature(enabled, plans.length);
        if (existing?.dataset.signature === signature) return;

        const node = renderHtmlElement(
            missavGroupInlineToggleHtml({
                label: formatGroupInlineLabel(enabled, plans.length),
                collapsed: enabled,
                signature
            })
        );
        if (existing) existing.replaceWith(node);
        else stack.append(node);
    }
}