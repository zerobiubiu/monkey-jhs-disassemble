// @vitest-environment jsdom
/**
 * TaskSupervisor 定时器条目回收（doc/81 P1-06）。
 *
 * 修复前 removeEntry 用 cleanup.toString().includes(id) 匹配，数字 ID 几乎
 * 永不命中：自然完成的 timer 条目永久滞留，abort 时还会对已触发 ID 重复 clear。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TaskSupervisor } from '@platform/runtime/task-supervisor';

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('TaskSupervisor 定时器生命周期', () => {
    it('自然完成的 timer 从注册表移除，abort 不再重复清理', () => {
        vi.useFakeTimers();
        const supervisor = new TaskSupervisor();
        const done = vi.fn();
        supervisor.setTimeout(done, 10);
        vi.advanceTimersByTime(10);
        expect(done).toHaveBeenCalledTimes(1);

        const clearSpy = vi.spyOn(window, 'clearTimeout');
        supervisor.abort();
        expect(clearSpy).not.toHaveBeenCalled();
    });

    it('未完成的 timer 在 abort 时被清理', () => {
        vi.useFakeTimers();
        const supervisor = new TaskSupervisor();
        const pending = vi.fn();
        supervisor.setTimeout(pending, 10_000);

        const clearSpy = vi.spyOn(window, 'clearTimeout');
        supervisor.abort();
        vi.advanceTimersByTime(10_000);

        expect(clearSpy).toHaveBeenCalledTimes(1);
        expect(pending).not.toHaveBeenCalled();
    });

    it('abort 后注册的 timer 返回 -1 且不执行', () => {
        vi.useFakeTimers();
        const supervisor = new TaskSupervisor();
        supervisor.abort();
        const late = vi.fn();
        expect(supervisor.setTimeout(late, 10)).toBe(-1);
        vi.advanceTimersByTime(10);
        expect(late).not.toHaveBeenCalled();
    });
});
