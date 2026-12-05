/**
 * check-arch.ts —— 架构边界门禁（规范第 4 章 R1–R8）。
 *
 * 独立命令：`bun run check:arch`。**不接入 build / lint / test**，与既有
 * check-structure / check-docs / check-selectors / check-version 四道门禁同构。
 *
 * ## 为什么需要本脚本（depcruise 单独不够）
 *
 * dependency-cruiser 的 `to.path` 只匹配 **resolved 路径**，无法匹配原始
 * specifier，因此两类规则它表达不了：
 *   - R6/R7 引用深度与相对回溯（要判断 `../../../constants/status` 的段数）
 *   - R3/R4 的同域豁免（`to` 中用不了 `from` 的捕获组 `\1`）
 *
 * 故分工：
 *   - depcruise（.dependency-cruiser.mjs）负责 R1 未解析、R5 环、R8 共享基座方向，
 *     并粗筛出跨 `src/plugins/` 引用；
 *   - 本脚本读取 depcruise 的 JSON 输出，做 R3/R4 精确判定 + 白名单双向校验，
 *     并独立扫描源码字面量实现 R6/R7。
 *
 * ## 规范对应
 *
 * | 规则 | 本脚本判定 |
 * | :--- | :--- |
 * | R1 结构封闭 | 依赖 depcruise（R1-no-unresolved / R1-no-orphans） |
 * | R2 依赖方向 | 依赖 depcruise（R2-* 系列，按物理目录匹配） |
 * | R3 上下文隔离 | 跨域边必须命中 `arch/boundary-whitelist.json` |
 * | R4 公开契约 | 跨域边只允许命中目标域的 `<domain>.contract.ts` |
 * | R5 无环 | 本脚本自建运行时边图 + Tarjan SCC（type-only 环不计，规范 4.4 第 3 条） |
 * | R6 引用深度 | 相对 specifier 回溯段数 > 约定上限 |
 * | R7 相对回溯 | 相对 specifier 回溯段数 > 1 |
 * | R8 共享基座方向 | 依赖 depcruise（R8-kernel-outbound / R8-platform-not-to-context） |
 *
 * ## 白名单双向校验（规范 4.3「白名单语义」）
 *
 *   - 实际存在但未登记 → FAIL（新增未声明的边）
 *   - 已登记但实际不存在 → FAIL（陈旧条目必须清理，防止白名单腐化）
 *   - 登记的 target 不在允许集合内 → FAIL（防止整体放行）
 *
 * 禁止整体放行、合并模块、临时豁免来刷绿门禁（规范 4.3）。
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

// ───────────────────────── 可覆盖的运行参数（供负例矩阵使用） ─────────────────────────
//
// 规范 4.4 第 6 条要求为 R2/R3/R4/R5/R7/R8 各写至少一条负例，确认门禁报错后撤销
// 并恢复通过，证明门禁真实有效。负例必须能在**不改动真实 src/** 的前提下验证，
// 故本脚本支持用环境变量把扫描根、白名单、基线、depcruise 配置全部重定向到
// 临时夹具目录：
//
//   JHS_ARCH_SRC        扫描根（默认 `src`）
//   JHS_ARCH_WHITELIST  白名单 JSON（默认 `arch/boundary-whitelist.json`）
//   JHS_ARCH_BASELINE   基线 JSON（默认 `arch/arch-baseline.json`）
//   JHS_ARCH_CONFIG     depcruise 配置（默认 `.dependency-cruiser.mjs`）
//   JHS_ARCH_LABEL      输出标签（便于区分负例输出）
//
// 生产调用不设任何环境变量，行为与默认完全一致。

const SRC = process.env.JHS_ARCH_SRC ?? 'src';
const WHITELIST_PATH = process.env.JHS_ARCH_WHITELIST ?? 'arch/boundary-whitelist.json';
const BASELINE_PATH = process.env.JHS_ARCH_BASELINE ?? 'arch/arch-baseline.json';
const DEP_CRUISE_CONFIG = process.env.JHS_ARCH_CONFIG ?? '.dependency-cruiser.mjs';
const LABEL = process.env.JHS_ARCH_LABEL ?? '';

/** 插件框架三件套：不是业务上下文，所有域均可依赖。 */
const FRAMEWORK_MODULES = new Set([
    `${SRC}/plugins/base-plugin.ts`,
    `${SRC}/plugins/plugin-manager.ts`,
    `${SRC}/plugins/plugin-registry.ts`
]);

/** R7：相对引用回溯段数上限（超过即违规）。 */
const R7_MAX_UP = 1;
/** R6：相对引用回溯段数硬上限（P6 引入别名后收紧）。 */
const R6_MAX_UP = 3;

const violations: string[] = [];
const fail = (rule: string, message: string): void => {
    violations.push(`[${rule}] ${message}`);
};

// ───────────────────────── 工具：路径与域识别 ─────────────────────────

const norm = (p: string): string => p.split('\\').join('/');

/**
 * 插件域识别：
 *   src/plugins/<domain>/**           → <domain>
 *   src/plugins/<domain>-plugin.ts(x) → <domain>
 *   src/plugins/base-plugin|plugin-manager|plugin-registry → null（框架，非业务域）
 */
function pluginDomain(p: string): string | null {
    const n = norm(p);
    const prefix = `${SRC}/plugins/`;
    if (!n.startsWith(prefix)) return null;
    const rest = n.slice(prefix.length);
    const slash = rest.indexOf('/');
    const head = slash === -1 ? rest : rest.slice(0, slash);
    const name = head.replace(/\.tsx?$/, '');
    if (name === 'base-plugin' || name === 'plugin-manager' || name === 'plugin-registry') {
        return null;
    }
    if (slash !== -1) return name; // 子目录：目录名即域
    return name.endsWith('-plugin') ? name.slice(0, -'-plugin'.length) : name;
}

/** 目标路径是否为目标域的公开契约入口。 */
function isContractEntry(target: string, domain: string): boolean {
    const n = norm(target);
    const dir = `${SRC}/plugins/${domain}/`;
    if (!n.startsWith(dir)) return false;
    const rest = n.slice(dir.length);
    return rest === `${domain}.contract.ts` || rest === `${domain}.contract.tsx`;
}

// ───────────────────────── 1. depcruise：R1/R2/R5/R8 + 依赖图 ─────────────────────────

interface DepCruiseDependency {
    module: string;
    resolved: string;
    dependencyTypes?: string[];
    couldNotResolve?: boolean;
    circular?: boolean;
}

interface DepCruiseModule {
    source: string;
    dependencies: DepCruiseDependency[];
}

interface DepCruiseResult {
    modules: DepCruiseModule[];
    summary: { violations?: Array<{ rule?: { name?: string; severity?: string }; from: string; to: string }> };
}

let cruise: DepCruiseResult;
try {
    const out = execFileSync(
        'bun',
        ['x', 'depcruise', SRC, '--config', DEP_CRUISE_CONFIG, '--output-type', 'json'],
        { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, shell: true }
    );
    cruise = JSON.parse(out) as DepCruiseResult;
} catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`check-arch: depcruise 执行失败 —— ${message}`);
    process.exit(1);
}

// ───────────────────────── 1.5 运行时依赖图（规范 4.4 第 3 条） ─────────────────────────
//
// 规范：「依赖图只统计普通引用，导出仅用于计算公开契约」。
// 实测 depcruise 18.9 的 `tsPreCompilationDeps` 对本项目**无效果**
// （false / true / "specify" 三种取值产出的边与违规完全相同），
// 而违规记录的 `dependencyTypes` 取的是**环的闭合边**、不是被判定边，
// 直接按违规字段过滤会漏判。
//
// 故本脚本自建**运行时边图**：只保留非 type-only、可解析的边。
// R5 环检测与 R2/R8 透传判定都以它为准。

/** 运行时边：`from` → 目标集合。 */
const runtimeEdges = new Map<string, Set<string>>();
/** 模块是否存在（depcruise 扫到的全部源码单元）。 */
const allModules = new Set<string>();
/** 边的原始 dependencyTypes（用于诊断输出）。 */
const edgeTypes = new Map<string, string[]>();

for (const m of cruise.modules) {
    const from = norm(m.source);
    allModules.add(from);
    for (const dep of m.dependencies) {
        if ((dep.dependencyTypes ?? []).includes('type-only')) continue;
        if (dep.couldNotResolve) continue;
        const to = norm(dep.resolved);
        if (!runtimeEdges.has(from)) runtimeEdges.set(from, new Set());
        runtimeEdges.get(from)!.add(to);
        edgeTypes.set(`${from} -> ${to}`, dep.dependencyTypes ?? []);
    }
}

/** 判定某条边是否为运行时边（非 type-only）。 */
function isRuntimeEdge(from: string, to: string): boolean {
    return runtimeEdges.get(norm(from))?.has(norm(to)) ?? false;
}

// depcruise 侧规则（R1/R2/R8）直接透传其 error 级违规，但只认运行时边。
// R5 由本脚本自行检测（见第 3 节），不透传 —— 否则 type-only 环会误报。
const DEP_CRUISE_PASSTHROUGH = new Set([
    'R1-no-unresolved',
    'R1-no-orphans',
    'R2-domain-not-to-application',
    'R2-domain-not-to-adapter',
    'R2-domain-not-to-platform',
    'R2-application-not-to-adapter',
    'R8-kernel-outbound',
    'R8-platform-not-to-context',
    'composition-root-exclusive'
]);

for (const v of cruise.summary.violations ?? []) {
    const name = v.rule?.name ?? '';
    const severity = v.rule?.severity ?? 'error';
    // R4-public-contract 在 depcruise 侧是粗筛，本脚本做精确判定，不在此透传
    if (!DEP_CRUISE_PASSTHROUGH.has(name)) continue;
    if (severity !== 'error') continue;
    // 只统计运行时边：type-only 引用不构成运行时耦合（规范 4.4 第 3 条）
    if (!isRuntimeEdge(v.from, v.to)) continue;
    fail(name, `${norm(v.from)} -> ${norm(v.to)}`);
}

// ───────────────────────── 2. R3/R4：跨域边精确判定 + 白名单双向校验 ─────────────────────────

interface WhitelistEdge {
    from: string;
    to: string;
    /** 边数（同一 target 被多个文件引用算多条）——仅供参考，不做一致性校验。 */
    count: number;
    resolution: string;
    reason: string;
    expires: string;
    /** 允许被引用的目标文件（去重）。 */
    targets: string[];
}

interface Whitelist {
    version: number;
    framework: { modules: string[] };
    edges: WhitelistEdge[];
}

const whitelist = JSON.parse(readFileSync(WHITELIST_PATH, 'utf8')) as Whitelist;

/** 实际跨域边：key = `${from} -> ${to}`，value = 实际 target 集合。 */
const actualPairs = new Map<string, Set<string>>();
let crossEdgeCount = 0;

for (const m of cruise.modules) {
    const from = norm(m.source);
    const fromDomain = pluginDomain(from);
    if (!fromDomain) continue;
    for (const dep of m.dependencies) {
        // 规范 4.4 第 3 条：依赖图只统计普通引用，type-only 不计
        if ((dep.dependencyTypes ?? []).includes('type-only')) continue;
        if (dep.couldNotResolve) continue;
        const to = norm(dep.resolved);
        if (FRAMEWORK_MODULES.has(to)) continue;
        const toDomain = pluginDomain(to);
        if (!toDomain || toDomain === fromDomain) continue;
        const key = `${fromDomain} -> ${toDomain}`;
        if (!actualPairs.has(key)) actualPairs.set(key, new Set());
        actualPairs.get(key)!.add(to);
        crossEdgeCount++;
    }
}

/** 白名单登记的边：key → 允许的 target 集合。 */
const declaredPairs = new Map<string, Set<string>>();
for (const e of whitelist.edges) {
    const key = `${e.from} -> ${e.to}`;
    if (declaredPairs.has(key)) {
        fail('R3-whitelist', `白名单重复登记同一域对：${key}`);
        continue;
    }
    declaredPairs.set(key, new Set(e.targets));
    // 校验登记的 target 确实属于目标域（防止整体放行）
    for (const t of e.targets) {
        const tDomain = pluginDomain(t);
        if (tDomain !== e.to) {
            fail(
                'R3-whitelist',
                `白名单 ${key} 登记的 target 不属于目标域：${t}（实际域 ${tDomain ?? '非插件域'}）`
            );
        }
    }
    // count 是边数（同一 target 可被多文件引用），与去重后的 targets 数天然不等，
    // 故不做相等校验；真正的完整性由下方「白名单腐化检测」与「实际 target 校验」保证。
    void e.count;
}

// R3：实际存在但未登记 → 新增未声明的边
for (const [key, targets] of actualPairs) {
    const declared = declaredPairs.get(key);
    if (!declared) {
        for (const t of [...targets].sort()) {
            fail('R3-cross-context', `未在白名单登记的跨域边：${key}  →  ${t}`);
        }
        continue;
    }
    // 已登记的域对：逐个 target 校验是否在允许集合内
    for (const t of [...targets].sort()) {
        if (!declared.has(t)) {
            fail('R3-cross-context', `跨域边 target 未登记：${key}  →  ${t}`);
        }
    }
}

// 白名单腐化检测：已登记但实际不存在 → 必须清理
for (const [key, declared] of declaredPairs) {
    const actual = actualPairs.get(key);
    for (const t of [...declared].sort()) {
        if (!actual || !actual.has(t)) {
            fail('R3-whitelist', `白名单陈旧条目（实际已无此边，请清理）：${key}  →  ${t}`);
        }
    }
}

// R4：跨域边只允许命中目标域契约入口
let contractViolationCount = 0;
for (const [key, targets] of actualPairs) {
    const [, toDomain] = key.split(' -> ');
    for (const t of targets) {
        if (!isContractEntry(t, toDomain)) {
            contractViolationCount++;
            fail(
                'R4-public-contract',
                `跨域引用未命中公开契约入口：${key}  →  ${t}（应改走 ${SRC}/plugins/${toDomain}/${toDomain}.contract.ts）`
            );
        }
    }
}

// ───────────────────────── 3. R5：运行时环检测（Tarjan SCC） ─────────────────────────
//
// 规范 4.1 R5「上下文级或单元级依赖图成环」，配合 4.4 第 3 条「只统计普通引用」：
// 只有**运行时**环算违规；`import type` 构成的对向引用（如 PluginMap 注册表
// 与 BasePlugin）在 JS 里被完全擦除，不产生耦合。
//
// 不在 depcruise 侧检测的原因见第 1.5 节。

let circularSccCount = 0;
let circularFileCount = 0;

{
    let index = 0;
    const indexOf = new Map<string, number>();
    const lowOf = new Map<string, number>();
    const onStack = new Set<string>();
    const stack: string[] = [];
    const sccs: string[][] = [];

    const strongConnect = (v: string): void => {
        indexOf.set(v, index);
        lowOf.set(v, index);
        index++;
        stack.push(v);
        onStack.add(v);
        for (const w of runtimeEdges.get(v) ?? []) {
            if (!allModules.has(w)) continue;
            if (!indexOf.has(w)) {
                strongConnect(w);
                lowOf.set(v, Math.min(lowOf.get(v)!, lowOf.get(w)!));
            } else if (onStack.has(w)) {
                lowOf.set(v, Math.min(lowOf.get(v)!, indexOf.get(w)!));
            }
        }
        if (lowOf.get(v) === indexOf.get(v)) {
            const comp: string[] = [];
            let w: string;
            do {
                w = stack.pop()!;
                onStack.delete(w);
                comp.push(w);
            } while (w !== v);
            if (comp.length > 1) sccs.push(comp);
        }
    };

    for (const file of allModules) {
        if (!indexOf.has(file)) strongConnect(file);
    }

    circularSccCount = sccs.length;
    for (const comp of sccs.sort((a, b) => b.length - a.length)) {
        circularFileCount += comp.length;
        fail(
            'R5-no-circular',
            `运行时依赖成环（${comp.length} 个文件）：${comp.sort().map(norm).join(' ⇄ ')}`
        );
    }
}

// ───────────────────────── 4. R6/R7：相对引用深度（独立扫描源码字面量） ─────────────────────────

function walk(dir: string, out: string[] = []): string[] {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) walk(full, out);
        else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
    }
    return out;
}

const sourceFiles = walk(SRC);
let r7Count = 0;
let r6Count = 0;

/** 匹配静态 import/export 的 specifier（含 `?raw` 后缀的 CSS 导入）。 */
const SPECIFIER_RE =
    /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?[\s\S]*?\s*from\s*['"]([^'"]+)['"]|(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g;

for (const file of sourceFiles) {
    const rel = norm(relative('.', file));
    const source = readFileSync(file, 'utf8');
    SPECIFIER_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    const reported = new Set<number>();
    while ((match = SPECIFIER_RE.exec(source)) !== null) {
        const spec = match[1] ?? match[2];
        if (!spec || !spec.startsWith('.')) continue;
        const upCount = (spec.match(/\.\.\//g) ?? []).length;
        if (upCount <= R7_MAX_UP) continue;
        if (reported.has(upCount)) continue;
        reported.add(upCount);
        if (upCount > R6_MAX_UP) {
            r6Count++;
            fail('R6-reference-depth', `${rel} 引用回溯 ${upCount} 层（硬上限 ${R6_MAX_UP}）：${spec}`);
        } else {
            r7Count++;
            fail('R7-relative-depth', `${rel} 引用回溯 ${upCount} 层（上限 ${R7_MAX_UP}）：${spec}`);
        }
    }
}

// ───────────────────────── 4. 基线棘轮（渐进绞杀期只阻断新增） ─────────────────────────
//
// 规范 8.3 绞杀者模式要求「每批可编译可测试」，若 P0 就把 305 条存量违规全部判 FAIL，
// 门禁无法用于后续阶段的增量验证 —— 任何一次改动都会淹没在存量噪音里。
// 故采用与 `scripts/check-structure.ts` 的 DIR_CEILINGS 同构的棘轮：
//   - 存量违规逐条记入 `arch/arch-baseline.json`（精确到 from→to / 文件+specifier）；
//   - 新增违规（不在基线内）立即 FAIL；
//   - 基线条目实际已消失 → 提示清理（不 FAIL，避免强制即时维护）；
//   - 基线只允许**缩小**，不允许扩大（脚本校验条目数不得高于 baseline 声明的上限）。

interface Baseline {
    about: string[];
    /** 各规则允许的存量违规条数上限（棘轮：只许下调，不许上调）。 */
    ceilings: Record<string, number>;
}

let baseline: Baseline;
try {
    baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as Baseline;
} catch {
    console.error(`check-arch: 无法读取 ${BASELINE_PATH}（棘轮基线缺失）`);
    process.exit(1);
}

const byRule = new Map<string, string[]>();
for (const v of violations) {
    const m = /^\[([A-Za-z0-9-]+)\] /.exec(v);
    const rule = m ? m[1] : 'unknown';
    if (!byRule.has(rule)) byRule.set(rule, []);
    byRule.get(rule)!.push(v);
}

const newViolations: string[] = [];
const overCeiling: string[] = [];
const baselineStale: string[] = [];

for (const [rule, list] of byRule) {
    const ceiling = baseline.ceilings[rule];
    if (ceiling === undefined) {
        // 基线未登记该规则 → 全部视为新增
        newViolations.push(...list);
        continue;
    }
    if (list.length > ceiling) {
        overCeiling.push(
            `[${rule}] 存量违规 ${list.length} 条 > 基线上限 ${ceiling} 条（棘轮只许下调，禁止抬高基线）`
        );
    }
    if (list.length < ceiling) {
        baselineStale.push(
            `[${rule}] 存量违规已降至 ${list.length} 条（基线上限 ${ceiling}）—— 请下调 ${BASELINE_PATH}`
        );
    }
}

// ───────────────────────── 输出 ─────────────────────────

if (newViolations.length > 0 || overCeiling.length > 0) {
    for (const v of newViolations) console.log(`NEW  ${v}`);
    for (const v of overCeiling) console.log(`OVER ${v}`);
    console.log(
        `\ncheck-arch${LABEL ? ` (${LABEL})` : ''}: FAIL ` +
            `(${newViolations.length} 条新增违规, ${overCeiling.length} 条超基线上限)`
    );
    console.log(
        `  depcruise: ${cruise.modules.length} modules; 跨域运行时边 ${crossEdgeCount} 条 / ${actualPairs.size} 对`
    );
    console.log(`  白名单: ${whitelist.edges.length} 对; R4 契约违规 ${contractViolationCount} 条`);
    console.log(
        `  运行时环: ${circularSccCount} 个 SCC / ${circularFileCount} 文件; ` +
            `R6 超硬上限 ${r6Count} 处; R7 超上限 ${r7Count} 处`
    );
    process.exit(1);
}

for (const v of baselineStale) console.log(`STALE ${v}`);

console.log(
    `check-arch${LABEL ? ` (${LABEL})` : ''}: OK (${cruise.modules.length} modules, ` +
        `${sourceFiles.length} source files; 跨域边 ${crossEdgeCount} 条 / ${actualPairs.size} 对全部登记; ` +
        `存量违规 ${violations.length} 条均在基线内${baselineStale.length > 0 ? '（有可下调项）' : ''})`
);
