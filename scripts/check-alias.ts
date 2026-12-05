/**
 * check-alias.ts —— 架构路径别名一致性门禁。
 *
 * 独立命令：`bun run check:alias`。不接入 build / lint / test。
 *
 * ## 为什么需要
 *
 * 别名必须在三处保持一致，漂移会让「类型检查通过但打包失败」或
 * 「打包通过但测试失败」：
 *   - `tsconfig.app.json` 的 `compilerOptions.paths`（tsc 用）
 *   - `vite.config.ts` 的 `resolve.alias`（打包用）
 *   - `vitest.config.ts` 的 `resolve.alias`（测试用）
 *
 * vite 与 vitest 已共享 `arch/path-aliases.ts` 单一事实来源；tsc 不支持从
 * 外部模块读 paths，故必须由本校验比对。
 *
 * ## 校验内容
 *
 * 1. `arch/path-aliases.ts` 的每个别名在 `tsconfig.app.json` 中有对应 `paths`
 *    条目，且指向同一目录；
 * 2. 反向也成立（tsconfig 不得有架构别名未登记在单一事实来源里）；
 * 3. 别名目标目录真实存在（防止指向已删除/未创建的目录）。
 *
 * 另：历史上曾因 `arch/path-aliases.ts` 用 `resolve(here, 'src')` 得到
 * `arch/src` 而 vitest 解析失败、tsc 却因 paths 正确而通过 —— 本校验的
 * 「目标目录真实存在」一项专门防这类静默漂移。
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARCH_ALIASES, ARCH_ALIAS_TSCONFIG_PATHS } from '../arch/path-aliases';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const violations: string[] = [];

// ───────────── 读取 tsconfig.app.json 的 paths（容忍注释的 JSON）─────────────
//
// 不能用简单正则剥离注释：路径值形如 `"./src/kernel/*"`，其中的 `/*` 会被
// 块注释正则误判为注释起点（曾导致 JSON 解析报 Unterminated string）。
// 改为逐字符扫描，识别字符串字面量上下文，只剥离字符串之外的注释。

function stripJsonComments(input: string): string {
    let out = '';
    let i = 0;
    let inString = false;
    while (i < input.length) {
        const ch = input[i];
        const next = input[i + 1];
        if (inString) {
            out += ch;
            if (ch === '\\') {
                // 转义序列：连同下一个字符一起输出，避免误判引号
                out += next ?? '';
                i += 2;
                continue;
            }
            if (ch === '"') inString = false;
            i++;
            continue;
        }
        if (ch === '"') {
            inString = true;
            out += ch;
            i++;
            continue;
        }
        if (ch === '/' && next === '/') {
            while (i < input.length && input[i] !== '\n') i++;
            continue;
        }
        if (ch === '/' && next === '*') {
            i += 2;
            while (i < input.length && !(input[i] === '*' && input[i + 1] === '/')) i++;
            i += 2;
            continue;
        }
        out += ch;
        i++;
    }
    return out;
}

const tsconfigRaw = readFileSync(join(repoRoot, 'tsconfig.app.json'), 'utf8');
const stripped = stripJsonComments(tsconfigRaw);
let tsconfig: { compilerOptions?: { paths?: Record<string, string[]> } };
try {
    tsconfig = JSON.parse(stripped) as typeof tsconfig;
} catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`check-alias: 无法解析 tsconfig.app.json —— ${message}`);
    process.exit(1);
}
const paths = tsconfig.compilerOptions?.paths ?? {};

/** 只关注架构别名（`@` 开头），跳过 jquery / layui-layer 等第三方 shim。 */
const archPaths = Object.fromEntries(
    Object.entries(paths).filter(([key]) => key.startsWith('@'))
);

// ───────────── 1 & 2：双向一致性 ─────────────
//
// 期望的 paths 值取自 ARCH_ALIAS_TSCONFIG_PATHS（显式映射），不能用别名名推导
// 目录名 —— `@types-app` 指向 `src/types`，两者故意不同。

// 0：两个导出表的键必须一一对应（防止单一事实来源自身漂移）
const aliasKeys = Object.keys(ARCH_ALIASES).sort();
const pathKeys = Object.keys(ARCH_ALIAS_TSCONFIG_PATHS)
    .map((k) => k.replace(/\/\*$/, ''))
    .sort();
if (aliasKeys.join('|') !== pathKeys.join('|')) {
    violations.push(
        'arch/path-aliases.ts 内部不一致：ARCH_ALIASES 与 ARCH_ALIAS_TSCONFIG_PATHS 的键不匹配\n' +
            `  ARCH_ALIASES: ${aliasKeys.join(', ')}\n` +
            `  TSCONFIG_PATHS: ${pathKeys.join(', ')}`
    );
}

for (const [alias, absTarget] of Object.entries(ARCH_ALIASES)) {
    const tsKey = `${alias}/*`;
    const expected = ARCH_ALIAS_TSCONFIG_PATHS[tsKey];
    const actual = archPaths[tsKey];
    if (!expected) {
        violations.push(`arch/path-aliases.ts 的 ARCH_ALIAS_TSCONFIG_PATHS 缺少 ${tsKey}`);
        continue;
    }
    if (!actual) {
        violations.push(`tsconfig.app.json 缺少 paths 条目：${tsKey}（应为 ${JSON.stringify(expected)}）`);
        continue;
    }
    if (actual.length !== expected.length || actual.some((v, i) => v !== expected[i])) {
        violations.push(
            `tsconfig.app.json 的 ${tsKey} 与 arch/path-aliases.ts 不一致：` +
                `实际 ${JSON.stringify(actual)}，期望 ${JSON.stringify(expected)}`
        );
    }
    // 3：目标目录真实存在（防 `arch/src` 那类静默漂移）
    if (!existsSync(absTarget)) {
        violations.push(`别名 ${alias} 指向的目录不存在：${absTarget}`);
    }
}

for (const tsKey of Object.keys(archPaths)) {
    const alias = tsKey.replace(/\/\*$/, '');
    if (!(alias in ARCH_ALIASES)) {
        violations.push(
            `tsconfig.app.json 存在未在 arch/path-aliases.ts 登记的架构别名：${tsKey}`
        );
    }
}

// ───────────── 输出 ─────────────

if (violations.length > 0) {
    for (const v of violations) console.log(v);
    console.log(
        `\ncheck-alias: FAIL (${violations.length} violation${violations.length === 1 ? '' : 's'})`
    );
    process.exit(1);
}

console.log(
    `check-alias: OK (${Object.keys(ARCH_ALIASES).length} 个架构别名在 ` +
        `tsconfig.app.json / vite.config.ts / vitest.config.ts 三处一致)`
);
