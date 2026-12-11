/**
 * 编号清单整理计划预览（doc/202，期1 只读）。
 *
 * 驱动组内各清单影片枚举（带进度），调用纯规划器 planCompaction，
 * 将目标分布 / 搬运明细 / 重复审计 / 溢出渲染为只读预览。不写 JavDB；
 * 枚举阶段会按服务端成员校准本地清单镜像（只写 IndexedDB）。
 */
import {
    enumerateListVideos,
    logReflow,
    logReflowError,
    logReflowWarn
} from '@plugins/list-reflow/lr-data';
import { planCompaction } from '@plugins/list-reflow/lr-planner';
import { loadJournal } from '@plugins/list-reflow/lr-journal';
import { reconcileListFromServerEntries } from '@plugins/video-lists-tag/video-lists-tag.contract';

import type { CompactionPlan, PlannerListInput, ReflowGroup } from '@plugins/list-reflow/domain/lr-types';

/** 搬运明细预览条数上限（超出折叠为「…及其他 N 条」）。 */
const MOVE_PREVIEW_CAP = 100;

/** 重复/溢出影片预览条数上限。 */
const ID_PREVIEW_CAP = 50;

/** 创建带类名的 div。 */
function div(className: string, text?: string): HTMLDivElement {
    const element = document.createElement('div');
    element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

/** 截取 ID 列表预览（超限追加省略）。 */
function previewIds(ids: string[], cap: number): string {
    const head = ids.slice(0, cap).join('、');
    return ids.length > cap ? `${head}…` : head;
}

/**
 * 渲染压实计划预览到 [data-reflow-plan] 容器。
 * @param planElement 计划容器
 * @param plan 规划结果
 */
export function renderPlan(planElement: HTMLElement, plan: CompactionPlan): void {
    planElement.replaceChildren();

    planElement.appendChild(
        div(
            'jhs-reflow-plan__summary',
            `组内共 ${plan.totalUnique} 部（去重后）· 重复 ${plan.duplicateCount} 部 · ` +
                `需搬运 ${plan.moves.length} 部（加入 ${plan.addCount} 次 / 移除 ${plan.removeCount} 次）`
        )
    );

    planElement.appendChild(
        div(
            'jhs-reflow-plan__targets',
            '目标分布：' +
                plan.targets.map((t) => `${t.name} ${t.current}→${t.target}`).join(' ｜ ')
        )
    );

    if (plan.overflow.length > 0) {
        planElement.appendChild(
            div(
                'jhs-reflow-plan__overflow',
                `⚠ 组总容量不足，${plan.overflow.length} 部无法安置（期2 可自动新建清单消化）：` +
                    previewIds(plan.overflow, ID_PREVIEW_CAP)
            )
        );
    }

    if (plan.duplicates.length > 0) {
        planElement.appendChild(
            div(
                'jhs-reflow-plan__dups',
                `⚠ 收藏错误审计——${plan.duplicateCount} 部在组内多个清单重复：` +
                    previewIds(plan.duplicates, ID_PREVIEW_CAP)
            )
        );
    }

    const nameOf = new Map(plan.targets.map((t) => [t.listId, t.name]));
    const movesList = document.createElement('ul');
    movesList.className = 'jhs-reflow-plan__moves';
    for (const move of plan.moves.slice(0, MOVE_PREVIEW_CAP)) {
        const li = document.createElement('li');
        li.className = 'jhs-reflow-plan__move';
        const parts: string[] = [];
        if (move.removeFrom.length > 0) {
            parts.push(`移出 ${move.removeFrom.map((id) => nameOf.get(id) ?? id).join('、')}`);
        }
        if (move.addTo !== null) {
            parts.push(`移入 ${nameOf.get(move.addTo) ?? move.addTo}`);
        }
        li.textContent = `${move.videoId}：${parts.join('，')}`;
        movesList.appendChild(li);
    }
    if (plan.moves.length > MOVE_PREVIEW_CAP) {
        const more = document.createElement('li');
        more.className = 'jhs-reflow-plan__more';
        more.textContent = `…及其他 ${plan.moves.length - MOVE_PREVIEW_CAP} 条`;
        movesList.appendChild(more);
    }
    planElement.appendChild(movesList);

    planElement.appendChild(
        div(
            'jhs-reflow-plan__note',
            '生成计划不写 JavDB；枚举到的服务端清单会同时校准本地清单镜像。'
        )
    );
}

/** 本地镜像强制校准结果。 */
export interface LocalMirrorCalibrationResult {
    /** 成功按服务器状态校准的清单数。 */
    calibrated: number;
    /** 数量不符/数据不完整/并发冲突而跳过的清单数。 */
    skipped: number;
    /** 读取或写入异常失败的清单数。 */
    failed: number;
    /** 另一标签页正在执行整理，整轮跳过。 */
    executingElsewhere: boolean;
    /** 跳过/失败的逐清单原因（供面板报告与控制台对照）。 */
    reasons: string[];
    /** 基于同一轮服务端枚举生成的压实计划（含组内重复审计）；无法枚举时为 null。 */
    plan: CompactionPlan | null;
}

/** 枚举组内全部清单的影片（供计划预览与本地校准复用）。 */
async function enumerateGroupInputs(
    group: ReflowGroup,
    setStatus: (message: string, stateClass?: string) => void
): Promise<PlannerListInput[]> {
    const inputs: PlannerListInput[] = [];
    for (let i = 0; i < group.members.length; i++) {
        const member = group.members[i];
        setStatus(`正在枚举 ${member.name}（${i + 1}/${group.members.length}）…`);
        const enumerated = await enumerateListVideos(member.listId);
        if (enumerated.name && enumerated.name !== member.name) {
            logReflowWarn(
                `[编号整理][枚举] 清单名不一致：/users/lists=「${member.name}」` +
                    `清单页=「${enumerated.name}」（以 /users/lists 为分组依据）`
            );
        }
        inputs.push({
            listId: member.listId,
            num: member.num,
            name: member.name,
            expectedCount: enumerated.expectedCount,
            videos: enumerated.videos
        });
    }
    return inputs;
}

/**
 * 用枚举到的服务端成员校准组内清单的本地镜像。
 *
 * 只写 IndexedDB，不写 JavDB。数量与 /users/lists 不符、数据不完整或并发冲突时
 * 跳过该清单；另一标签页正在执行整理时整轮跳过，避免覆盖执行中的镜像。
 *
 * @param group 编号组
 * @param inputs 已枚举的组内清单
 * @param enumerationStartedAt 枚举开始时间（用于限制旧意图改写范围）
 * @param setStatus 进度回调
 * @returns 校准统计
 */
async function calibrateGroupInputs(
    group: ReflowGroup,
    inputs: PlannerListInput[],
    enumerationStartedAt: number,
    setStatus: (message: string, stateClass?: string) => void
): Promise<LocalMirrorCalibrationResult> {
    const result: LocalMirrorCalibrationResult = {
        calibrated: 0,
        skipped: 0,
        failed: 0,
        executingElsewhere: false,
        reasons: [],
        plan: null
    };

    // 另一标签页正在执行整理时，服务端枚举可能落后于其已提交的搬运；
    // 此时回写本地会覆盖执行中的镜像，跳过校准（暂停中的会话不阻止校准）。
    // 执行中每批都会刷新 updatedAt；超过 60s 未更新视为崩溃遗留，不再阻塞校准。
    const journal = loadJournal();
    const executingElsewhere =
        journal?.status === 'running' && Date.now() - journal.updatedAt < 60_000;
    if (executingElsewhere) {
        logReflowWarn('[编号整理] 检测到整理正在执行，本次跳过本地镜像校准');
        result.skipped = inputs.length;
        result.executingElsewhere = true;
        result.reasons.push('另一标签页正在执行整理，本轮已整轮跳过');
        return result;
    }

    const authoritativeVideoIds = new Set<string>();
    for (const input of inputs) {
        for (const video of input.videos) authoritativeVideoIds.add(video.videoId);
    }
    logReflow(
        `[编号整理][校准] 组内 ${inputs.length} 个清单，去重影片 ${authoritativeVideoIds.size} 部`
    );
    for (let i = 0; i < inputs.length; i++) {
        const input = inputs[i];
        const member = group.members[i];
        setStatus(`正在校准本地镜像 ${member.name}（${i + 1}/${inputs.length}）…`);
        // 优先以清单页标题「N 部影片」为准；/users/lists 的数量可能滞后。
        const expectedCount = input.expectedCount ?? member.count;
        logReflow(
            `[编号整理][校准] 「${member.name}」/users/lists=${member.count ?? '未知'}` +
                ` 清单页总数=${input.expectedCount ?? '未知'} 枚举=${input.videos.length}`
        );
        if (
            member.count !== null &&
            input.expectedCount !== null &&
            member.count !== input.expectedCount
        ) {
            logReflowWarn(
                `[编号整理][校准] 「${member.name}」/users/lists=${member.count} 与清单页总数=` +
                    `${input.expectedCount} 不一致，以清单页为准`
            );
        }
        if (expectedCount === null || input.videos.length !== expectedCount) {
            const reason =
                expectedCount === null
                    ? '无法读取服务端总数'
                    : `数量不一致（服务端 ${expectedCount}，实际枚举 ${input.videos.length}）`;
            logReflowWarn(`[编号整理][校准] 跳过「${member.name}」：${reason}`);
            result.reasons.push(`「${member.name}」：${reason}`);
            result.skipped++;
            continue;
        }
        try {
            const calibrated = await reconcileListFromServerEntries(
                member.listId,
                member.name,
                input.videos,
                authoritativeVideoIds,
                enumerationStartedAt
            );
            if (calibrated === null) {
                logReflowWarn(`[编号整理][校准] 未完成「${member.name}」：数据不完整或并发冲突`);
                result.reasons.push(`「${member.name}」：数据不完整或连续并发冲突（详见控制台）`);
                result.skipped++;
            } else {
                logReflow(
                    `[编号整理][校准] 完成「${member.name}」：新增 ${calibrated.added}，` +
                        `移除 ${calibrated.removed}，总数 ${calibrated.count}`
                );
                result.calibrated++;
            }
        } catch (error) {
            logReflowError(`[编号整理][校准] 失败「${member.name}」`, error);
            result.failed++;
            result.reasons.push(
                `「${member.name}」：${error instanceof Error ? error.message : String(error)}`
            );
        }
    }
    return result;
}

/**
 * 强制校验同步：枚举编号组全部清单，按 JavDB 服务端成员重建本地镜像。
 *
 * 用于修复历史整理只改服务器、本地仍保留旧归属的数据。不修改 JavDB；
 * 仅组内清单会被校准，组外清单与其他分类归属保持不变。
 *
 * @param group 编号组
 * @param setStatus 进度回调
 * @returns 校准统计
 */
export async function calibrateGroupLocalMirror(
    group: ReflowGroup,
    setStatus: (message: string, stateClass?: string) => void
): Promise<LocalMirrorCalibrationResult> {
    logReflow(
        `[编号整理][强制校验] 开始：组「${group.base}」成员 ${group.members.length} 个`
    );
    const enumerationStartedAt = Date.now();
    const inputs = await enumerateGroupInputs(group, setStatus);
    const result = await calibrateGroupInputs(group, inputs, enumerationStartedAt, setStatus);
    // 同一轮枚举直接生成计划：强制校验后立即能看到组内重复/待搬运，
    // 无需再次枚举即可执行去重。
    const plan = planCompaction(group.base, inputs);
    result.plan = plan;
    logReflow(
        `[编号整理][强制校验] 结束：成功 ${result.calibrated}，跳过 ${result.skipped}，` +
            `失败 ${result.failed}；组内重复 ${plan.duplicateCount} 部，` +
            `待搬运 ${plan.moves.length} 部`
    );
    return result;
}
export async function runPlanPreview(
    panel: HTMLElement,
    group: ReflowGroup,
    setStatus: (message: string, stateClass?: string) => void
): Promise<CompactionPlan | null> {
    const planElement = panel.querySelector<HTMLElement>('[data-reflow-plan]');
    if (!planElement) return null;
    planElement.hidden = false;
    planElement.replaceChildren(div('jhs-reflow-plan__summary', '正在枚举组内影片…'));

    const enumerationStartedAt = Date.now();
    const inputs = await enumerateGroupInputs(group, setStatus);
    await calibrateGroupInputs(group, inputs, enumerationStartedAt, setStatus);

    const plan = planCompaction(group.base, inputs);
    renderPlan(planElement, plan);
    setStatus(`计划已生成：需搬运 ${plan.moves.length} 部`, 'is-ok');
    return plan;
}
