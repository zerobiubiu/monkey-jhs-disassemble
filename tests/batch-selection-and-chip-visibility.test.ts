/**
 * doc/30 打磨引入的两处纯逻辑测试：
 * 1. `BatchSelection.addAll / invert` —— 「全选 / 反选」的集合语义；
 * 2. `visibleScoreChips` —— 星级芯片只显示当前页实际存在的档位（与「已观看/已收藏/
 *    无状态标签」一致的展示口径）。
 */
import { describe, expect, it } from 'vitest';
import { BatchSelection } from '@plugins/list-page/lp-batch-state';
import { SCORE_VALUE_PREFIX, visibleScoreChips } from '@plugins/status-tag-filter/stf-score';

describe('BatchSelection 批量选择', () => {
    it('addAll 取并集，保留已有选择', () => {
        const selection = new BatchSelection();
        selection.toggle('X-1');
        selection.addAll(['a-1', 'B-2']);
        expect(selection.size).toBe(3);
        expect(selection.has('x-1')).toBe(true);
        expect(selection.has('A-1')).toBe(true);
        expect(selection.has('b-2')).toBe(true);
    });

    it('addAll 对已选番号幂等（不重复计数）', () => {
        const selection = new BatchSelection();
        selection.addAll(['a-1', 'A-1']);
        selection.addAll(['a-1']);
        expect(selection.size).toBe(1);
    });

    it('invert 只翻转给定集合，集合外的选择保持不动', () => {
        const selection = new BatchSelection();
        selection.addAll(['a-1', 'outside']);
        selection.invert(['a-1', 'b-2']);
        expect(selection.has('a-1')).toBe(false); // 集合内已选 → 取消
        expect(selection.has('b-2')).toBe(true); // 集合内未选 → 选中
        expect(selection.has('outside')).toBe(true); // 集合外不受影响
    });

    it('invert 两次回到原状态', () => {
        const selection = new BatchSelection();
        selection.addAll(['a-1', 'b-2']);
        selection.invert(['a-1', 'b-2']);
        expect(selection.size).toBe(0);
        selection.invert(['a-1', 'b-2']);
        expect(selection.size).toBe(2);
    });
});

describe('BatchSelection.selectAll 连点全选 = 取消再全选刷新', () => {
    it('首次全选为纯并集（不刷新），可见项全部选中', () => {
        const selection = new BatchSelection();
        expect(selection.selectAll(['a-1', 'B-2', 'c-3'])).toBe(false);
        expect(selection.size).toBe(3);
        expect(selection.has('a-1')).toBe(true);
        expect(selection.has('b-2')).toBe(true);
        expect(selection.has('c-3')).toBe(true);
    });

    it('可见项被过滤后再全选：清空残留的隐藏选中，仅保留当前可见', () => {
        const selection = new BatchSelection();
        selection.selectAll(['a-1', 'b-2', 'c-3']);
        // C 被隐藏 → 可见 [A, B]
        expect(selection.selectAll(['a-1', 'b-2'])).toBe(true);
        expect(selection.list().sort()).toEqual(['a-1', 'b-2']);
        expect(selection.has('c-3')).toBe(false);
    });

    it('切换筛选器（旧可见项全部隐藏）：上一轮即全选 → 清空后只选新可见项', () => {
        const selection = new BatchSelection();
        selection.selectAll(['a-1', 'b-2']);
        expect(selection.selectAll(['c-3', 'd-4'])).toBe(true);
        expect(selection.list().sort()).toEqual(['c-3', 'd-4']);
        expect(selection.has('a-1')).toBe(false);
        expect(selection.has('b-2')).toBe(false);
    });

    it('可见列表为空时再全选：清空残留的隐藏选中', () => {
        const selection = new BatchSelection();
        selection.selectAll(['a-1', 'b-2']);
        expect(selection.selectAll([])).toBe(true);
        expect(selection.size).toBe(0);
        // 空全选后不再处于「上一轮全选」态
        expect(selection.selectAll(['a-1'])).toBe(false);
        expect(selection.list()).toEqual(['a-1']);
    });

    it('手动勾选后首次全选只并入，再次全选才清掉隐藏的手动选中', () => {
        const selection = new BatchSelection();
        selection.toggle('x-9');
        // X 被隐藏，可见 [A, B]
        expect(selection.selectAll(['a-1', 'b-2'])).toBe(false);
        expect(selection.list().sort()).toEqual(['a-1', 'b-2', 'x-9']);
        expect(selection.selectAll(['a-1', 'b-2'])).toBe(true);
        expect(selection.list().sort()).toEqual(['a-1', 'b-2']);
    });

    it('可见项已被手动勾满（仍有隐藏选中）：一次全选即刷新', () => {
        const selection = new BatchSelection();
        selection.toggle('x-9');
        selection.toggle('a-1');
        selection.toggle('b-2');
        expect(selection.selectAll(['a-1', 'b-2'])).toBe(true);
        expect(selection.list().sort()).toEqual(['a-1', 'b-2']);
    });

    it('toggle / invert / clear 复位「上一轮全选」标记', () => {
        const selection = new BatchSelection();
        selection.selectAll(['a-1']);
        selection.toggle('a-1');
        expect(selection.selectAll(['a-1', 'b-2'])).toBe(false);
        expect(selection.list().sort()).toEqual(['a-1', 'b-2']);

        selection.invert([]);
        expect(selection.selectAll(['a-1'])).toBe(true);

        selection.clear();
        expect(selection.selectAll(['a-1'])).toBe(false);
    });
});

describe('visibleScoreChips 星级芯片可见档位', () => {
    it('只返回当前页有卡片的档位（不再铺开 0–5）', () => {
        expect(visibleScoreChips({ 3: 5, 5: 1 }, new Set())).toEqual([3, 5]);
    });

    it('全为 0 时返回空（无已读卡片 → 不生成任何星级芯片）', () => {
        expect(visibleScoreChips({}, new Set())).toEqual([]);
        expect(visibleScoreChips({ 0: 0, 1: 0 }, new Set())).toEqual([]);
    });

    it('已激活档位计数为 0 时仍保留（筛选态不无声消失）', () => {
        expect(visibleScoreChips({}, new Set([`${SCORE_VALUE_PREFIX}2`]))).toEqual([2]);
    });

    it('返回顺序按分数升序', () => {
        expect(visibleScoreChips({ 5: 1, 1: 2, 3: 1 }, new Set())).toEqual([1, 3, 5]);
    });
});
