/**
 * 详情页清单合并 —— DOM 读取与原生 checkbox 操作（从 dpb-list-merge-ui.ts 拆分，P1-5）。
 *
 * 职责边界：
 *   - **读**：从展示条目/原生容器解析成员引用、计数、当前影片信息；
 *   - **写**：设置原生 checkbox、渲染成员明细、标记组忙碌、取消单条本地关联。
 *
 * 不做路由决策（加入/移出组、序号容量、全满续建由 `dpb-list-merge-ui` 负责）。
 * 依赖方向：本模块 ← dpb-list-merge-ui（单向），不反向引用，避免成环。
 */
import { VltDb, enqueueServerCheckboxMutation } from '@plugins/video-lists-tag/video-lists-tag.contract';
import { getListInfo, getMovieInfo } from '@plugins/video-lists-tag/video-lists-tag.contract';
import type { ListInfo, MovieInfo } from '@plugins/video-lists-tag/video-lists-tag.contract';

import { isMemberFull, sortMembersByNum } from '@kernel/list-merge';
import { sleep } from '@platform/util/util-misc';
import type { ListMember } from '@kernel/list-merge';

/** 原生清单容器选择器（JavDB 隐藏 modal 内的权威 checkbox 容器）。 */
const NATIVE_LIST_CONTAINER = '#modal-save-list [data-list-target="listContainer"]';

/** 合并行 dataset.listMembers 存储的成员引用（仅含路由/展示所需的稳定字段）。 */
/** 批量移除/整理时，相邻两次原生 change 之间的间隔（ms），让 JavDB 串行处理。 */
export const SERIAL_CHANGE_GAP_MS = 220;

export interface GroupMemberRef {
    id: string;
    num: number;
    name: string;
}

/** 转义 listId 用于属性选择器，避免特殊字符破坏查询。 */
function cssEscape(value: string): string {
    return typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(value) : value.replace(/"/g, '\\"');
}

/** 定位原生权威 checkbox。 */
function findNativeInput(listId: string): HTMLInputElement | null {
    const container = document.querySelector(NATIVE_LIST_CONTAINER);
    if (!container) return null;
    return container.querySelector<HTMLInputElement>(
        `input[type="checkbox"][data-list-id="${cssEscape(listId)}"]`
    );
}

/** 从原生 checkbox 的 label span 读取清单影片总数。 */
function readNativeCount(input: HTMLInputElement): number | null {
    const label = input.closest('label');
    const span = label?.querySelector('span');
    const matched = span?.textContent?.match(/\d+/);
    return matched ? Number(matched[0]) : null;
}

/**
 * 从已构建的展示条目读取归组所需元数据。
 * @param element createListPanelEntry 产出的 .jhs-list-item 元素
 * @returns 元数据；缺少 listId 时返回 null
 */
export function readItemMeta(element: HTMLElement): {
    name: string;
    listId: string;
    count: number | null;
    checked: boolean;
    disabled: boolean;
} | null {
    const input = element.querySelector<HTMLInputElement>('input[type="checkbox"]');
    const listId = element.dataset.listId || input?.dataset.listId || '';
    if (!listId) return null;
    const countText = element.querySelector('.jhs-list-item__count')?.textContent || '';
    const matched = countText.match(/\d+/);
    return {
        name: element.dataset.listName || '',
        listId,
        count: matched ? Number(matched[0]) : null,
        checked: Boolean(input?.checked),
        disabled: Boolean(input?.disabled)
    };
}

/** 解析合并行 dataset.listMembers 中的成员引用。 */
export function parseMemberRefs(groupElement: HTMLElement): GroupMemberRef[] {
    try {
        const parsed = JSON.parse(groupElement.dataset.listMembers || '[]');
        return Array.isArray(parsed) ? (parsed as GroupMemberRef[]) : [];
    } catch {
        return [];
    }
}

/**
 * 依据原生容器实时状态构建组成员列表（用于路由与展示刷新）。
 * 原生 checkbox 查不到的成员（容器重建中/未载入分页）不静默丢弃，单列返回，
 * 供展示端区分「未含片」与「状态未知」（doc/13 修复）。
 */
export function liveMembers(groupElement: HTMLElement): {
    members: ListMember[];
    unresolved: GroupMemberRef[];
} {
    const members: ListMember[] = [];
    const unresolved: GroupMemberRef[] = [];
    for (const ref of parseMemberRefs(groupElement)) {
        const input = findNativeInput(ref.id);
        if (!input) {
            unresolved.push(ref);
            continue;
        }
        members.push({
            listId: ref.id,
            name: ref.name,
            num: ref.num,
            count: readNativeCount(input),
            checked: input.checked,
            disabled: input.disabled
        });
    }
    return { members, unresolved };
}

/**
 * 设置原生权威 checkbox 并派发 change，交由 JavDB 原生逻辑完成服务端读写。
 * @param listId 目标清单 ID
 * @param checked 目标勾选态
 * @returns 是否成功派发（加入时若目标被禁用则返回 false）
 */
export function setNativeCheckbox(listId: string, checked: boolean): boolean {
    const input = findNativeInput(listId);
    if (!input) return false;
    if (checked && input.disabled) return false;
    input.checked = checked;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
}

/** 渲染合并行明细列表（各成员序号/名称/数量/已含/已满标记）。 */
export function renderMemberDetail(groupElement: HTMLElement, members: ListMember[]): void {
    const detail = groupElement.querySelector('.jhs-list-group__detail');
    if (!detail) return;
    detail.replaceChildren();
    for (const member of sortMembersByNum(members)) {
        const li = document.createElement('li');
        li.className = 'jhs-list-group__member';
        li.dataset.listId = member.listId;

        const num = document.createElement('span');
        num.className = 'jhs-list-group__member-num';
        num.textContent = member.num === 0 ? '★' : String(member.num);
        num.title = member.num === 0 ? '裸名清单（最优先）' : `序号 ${member.num}`;

        const name = document.createElement('span');
        name.className = 'jhs-list-group__member-name';
        name.textContent = member.name;
        name.title = member.name;

        const count = document.createElement('span');
        count.className = 'jhs-list-group__member-count';
        count.textContent = member.count === null ? '—' : String(member.count);

        li.append(num, name, count);
        if (member.checked) {
            const flag = document.createElement('span');
            flag.className = 'jhs-list-group__member-flag is-checked';
            flag.textContent = '已含';
            li.append(flag);
        }
        if (isMemberFull(member)) {
            const flag = document.createElement('span');
            flag.className = 'jhs-list-group__member-flag is-full';
            flag.textContent = '已满';
            li.append(flag);
        }
        detail.append(li);
    }
}

/** 将合并行置为忙碌态（禁用 checkbox + 状态区提示）。 */
export function setGroupBusy(groupElement: HTMLElement, busy: boolean): void {
    const checkbox = groupElement.querySelector<HTMLInputElement>(
        '.jhs-list-item__label input[type="checkbox"]'
    );
    const status = groupElement.querySelector<HTMLElement>('.jhs-list-item__status');
    if (checkbox) checkbox.disabled = busy;
    if (busy && status) {
        status.hidden = false;
        status.dataset.state = 'busy';
        status.textContent = '处理中…';
    }
}

/** 读取当前详情页影片信息（供原生 checkbox 不可用时的服务端兜底使用）。 */
function getCurrentMovieInfo(): MovieInfo | null {
    const videoId = window.location.pathname.match(/\/v\/([^/?#]+)/)?.[1];
    if (!videoId) return null;
    return getMovieInfo(videoId);
}

/** 查询当前影片在本地的清单关联；非详情页或查询失败时返回 null。 */
export async function queryLocalMemberships(): Promise<Array<{ name: string; url: string | null }> | null> {
    const movieInfo = getCurrentMovieInfo();
    if (!movieInfo) return null;
    try {
        const map = await VltDb.queryMoviesLists([movieInfo.designation]);
        return map[movieInfo.designation] || [];
    } catch (error) {
        clog.warn('[JHS] 本地清单关联查询失败，按原生状态继续', error);
        return null;
    }
}

/**
 * 取消单个成员在当前影片上的勾选：原生 checkbox → 重试一次 → VLT 服务端管线直连兜底。
 * 兜底路径绕过原生 DOM（容器重建/成员未载入分页时原生查找会失败），
 * 由服务端管线完成「先服务端、后本地镜像」的移除（doc/13 修法 1）。
 * @returns 是否已实际送达（原生已派发或服务端管线成功执行）
 */
export async function cancelMemberAssociation(listId: string, name: string): Promise<boolean> {
    if (setNativeCheckbox(listId, false)) return true;
    await sleep(SERIAL_CHANGE_GAP_MS);
    if (setNativeCheckbox(listId, false)) return true;
    const movieInfo = getCurrentMovieInfo();
    if (!movieInfo) {
        clog.warn('[JHS] 清单移除兜底失败：无法读取当前影片信息', listId);
        return false;
    }
    const listInfo: ListInfo = getListInfo(listId);
    if (!listInfo.info.name) listInfo.info.name = name;
    try {
        await enqueueServerCheckboxMutation(movieInfo, listInfo, false, null, true);
        return true;
    } catch (error) {
        clog.error('[JHS] 清单移除兜底失败', listId, error);
        return false;
    }
}
