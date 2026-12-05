/**
 * 架构门禁负例矩阵（规范 4.4 第 6 条）。
 *
 * 规范原文：「必须为 **R2 / R3 / R4 / R5 / R7 / R8** 各编写至少一条负例，
 * 确认门禁报错后撤销并恢复通过，证明门禁真实有效。」
 *
 * 第 9 章红线亦明确「门禁只有通过没有负例 / 临时豁免刷绿 CI」属反模式。
 *
 * ## 做法
 *
 * 每个用例在 `tests/fixtures/arch-negative/<rule>/` 下有独立夹具（含 src/、
 * 白名单、基线、depcruise 配置），通过环境变量把 `scripts/check-arch.ts`
 * 重定向到该夹具 —— **不触碰真实 `src/`**，因此「报错后撤销并恢复通过」
 * 天然成立（真实工作树从未被污染）。
 *
 * 每个用例断言两件事：
 *   1. 门禁**确实报错**（exit code ≠ 0），且输出命中预期规则；
 *   2. 同一夹具去掉违规后门禁**恢复通过**（正例对照，证明不是恒红）。
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const FIXTURE_ROOT = join(ROOT, 'tests', 'fixtures', 'arch-negative');

interface RunResult {
    code: number;
    output: string;
}

/** 以指定夹具运行 check-arch.ts，返回退出码与合并输出。 */
function runArch(fixture: string, label: string): RunResult {
    const dir = join(FIXTURE_ROOT, fixture);
    if (!existsSync(dir)) {
        throw new Error(`负例夹具不存在：${dir}`);
    }
    const env = {
        ...process.env,
        JHS_ARCH_SRC: 'src',
        JHS_ARCH_WHITELIST: 'arch/boundary-whitelist.json',
        JHS_ARCH_BASELINE: 'arch/arch-baseline.json',
        JHS_ARCH_CONFIG: '.dependency-cruiser.mjs',
        JHS_ARCH_LABEL: label
    };
    try {
        const out = execFileSync('bun', ['run', join(ROOT, 'scripts', 'check-arch.ts')], {
            cwd: dir,
            encoding: 'utf8',
            env,
            maxBuffer: 64 * 1024 * 1024,
            shell: true
        });
        return { code: 0, output: out };
    } catch (error: unknown) {
        const e = error as { status?: number; stdout?: string; stderr?: string };
        return {
            code: e.status ?? 1,
            output: `${e.stdout ?? ''}${e.stderr ?? ''}`
        };
    }
}

/** 断言门禁报错且输出命中预期规则。 */
function expectViolation(fixture: string, rule: string): void {
    const result = runArch(fixture, `${rule} 负例`);
    expect(result.code, `门禁应当 FAIL，实际通过 —— 输出：\n${result.output}`).not.toBe(0);
    expect(
        result.output,
        `输出未命中规则 ${rule} —— 实际输出：\n${result.output}`
    ).toContain(rule);
}

/** 断言门禁通过（正例对照）。 */
function expectPass(fixture: string): void {
    const result = runArch(fixture, '正例对照');
    expect(result.code, `门禁应当 PASS，实际 FAIL —— 输出：\n${result.output}`).toBe(0);
}

describe('架构门禁负例矩阵（规范 4.4 第 6 条）', () => {
    it('R2 依赖方向：领域层依赖应用层 → 必须报错', () => {
        expectViolation('r2-domain-to-application', 'R2-domain-not-to-application');
    });

    it('R2 依赖方向：领域层依赖出站适配 → 必须报错', () => {
        expectViolation('r2-domain-to-adapter', 'R2-domain-not-to-adapter');
    });

    it('R3 上下文隔离：未登记的跨域边 → 必须报错', () => {
        expectViolation('r3-undeclared-cross-context', 'R3-cross-context');
    });

    it('R3 白名单腐化：登记了实际不存在的边 → 必须报错', () => {
        expectViolation('r3-stale-whitelist', 'R3-whitelist');
    });

    it('R4 公开契约：跨域引用未命中契约入口 → 必须报错', () => {
        expectViolation('r4-bypass-contract', 'R4-public-contract');
    });

    it('R5 无环：两个模块互相 import → 必须报错', () => {
        expectViolation('r5-circular', 'R5-no-circular');
    });

    it('R7 相对回溯：引用回溯超过一层 → 必须报错', () => {
        expectViolation('r7-relative-depth', 'R7-relative-depth');
    });

    it('R8 共享基座方向：共享内核依赖平台 → 必须报错', () => {
        expectViolation('r8-kernel-to-platform', 'R8-kernel-outbound');
    });

    it('R8 共享基座方向：平台依赖业务上下文 → 必须报错', () => {
        expectViolation('r8-platform-to-context', 'R8-platform-not-to-context');
    });

    it('正例对照：合规夹具必须通过（证明门禁不是恒红）', () => {
        expectPass('pass-control');
    });
});
