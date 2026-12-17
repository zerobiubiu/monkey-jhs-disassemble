/**
 * check-doc-links.ts —— 文档目录树、链接与索引完整性门禁。
 *
 * 独立命令：`bun run check:docs`（与 `check-doc-catalog.ts` 串联）。不接入 build/lint/test。
 * 规范见 `docs/guides/writing-docs.md`。
 *
 * 校验五件事（任一不符即 FAIL）：
 * 1. **相对链接有效**：`docs/**` 中所有 `](xxx.md)` 指向的文件必须存在
 *    （跳过 http/https/mailto、纯锚点、file:、代码块内的示例）。
 * 2. **根目录不扁平**：`docs/` 直接子 `.md` 只允许 `README.md`，其余文档必须进入分类目录。
 * 3. **目录 README 齐备**：`docs/` 下每个目录（含嵌套）必须有 `README.md`。
 * 4. **索引完整**：
 *    - 每个非 README 文档的文件名必须出现在本目录 `README.md` 中；
 *    - 每个子目录 `README.md` 必须在其父目录 `README.md` 中被提及（`<子目录>/README.md`）。
 * 5. **编号按层级自主维护**：
 *    - `docs/changes/` 下一级主题目录必须命名 `NN-主题名` 形态的目录（2 位序号 + kebab-case），
 *      目录序号在本层唯一且从 01 连续（changes 层的一套序号）；
 *    - 编号文档 `NN-*.md` 只允许直接位于 `docs/changes/<主题目录>/` 下（不得再嵌套），
 *      序号在每个主题目录内唯一且从 01 连续（每个主题目录各自一套序号）；
 *    - `docs/changes/**` 之外的文档不得带数字序号前缀（纯语义化文件名）。
 *
 * 历史背景：v2.0.1 整理时发现 `docs/architecture/README.md` 有 2 条相对路径写错
 * （从 `docs/` 视角而非 `docs/architecture/` 视角）；2026-12-17 文档树重构后扩展到目录结构约束，
 * 防止 `docs/` 根目录重新平铺、防止新增文档漏写目录索引；同日二次调整后编号改为按层级独立维护。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const DOCS = 'docs';
const INDEX = join(DOCS, 'README.md');
const violations: string[] = [];

/** 递归列出目录下的 markdown 文件。 */
function walk(dir: string, out: string[] = []): string[] {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) walk(full, out);
        else if (entry.name.endsWith('.md')) out.push(full);
    }
    return out;
}

/** 递归列出目录（含自身）。 */
function walkDirs(dir: string, out: string[] = []): string[] {
    out.push(dir);
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) walkDirs(join(dir, entry.name), out);
    }
    return out;
}

const files = walk(DOCS);
const dirs = walkDirs(DOCS);

// ───────── 1. 相对链接有效性 ─────────

/** 提取一行中的 markdown 链接目标（忽略图片与锚点）。 */
const LINK_RE = /\[[^\]]*\]\(([^)]+)\)/g;

for (const file of files) {
    const relFile = relative('.', file).replaceAll('\\', '/');
    const lines = readFileSync(file, 'utf8').split('\n');
    let inFence = false;
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (/^\s*(```|~~~)/.test(line)) {
            inFence = !inFence;
            continue;
        }
        if (inFence) continue;
        LINK_RE.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = LINK_RE.exec(line)) !== null) {
            let target = m[1].trim();
            if (/^https?:|^mailto:|^file:|^#/.test(target)) continue;
            // 去掉标题与锚点
            target = target.split('#')[0];
            if (!target.endsWith('.md')) continue;
            const abs = resolve(dirname(file), target);
            if (!existsSync(abs) || !statSync(abs).isFile()) {
                violations.push(
                    `${relFile}:${i + 1} 链接指向不存在的文件：${target}（解析为 ${relative('.', abs).replaceAll('\\', '/')}）`
                );
            }
        }
    }
}

// ───────── 2. 根目录不扁平 ─────────

for (const entry of readdirSync(DOCS, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.md') && entry.name !== 'README.md') {
        violations.push(
            `docs/${entry.name}: docs 根目录禁止平铺文档，请移入分类目录（如 guides/qa/changes/reference/architecture/decisions/modules）并更新索引`
        );
    }
}

// ───────── 3. 每个目录有 README ─────────

for (const dir of dirs) {
    const readme = join(dir, 'README.md');
    if (!existsSync(readme)) {
        violations.push(`目录缺少 README：${relative('.', readme).replaceAll('\\', '/')}`);
    }
}

// ───────── 4. 索引完整 ─────────

for (const dir of dirs) {
    const readme = join(dir, 'README.md');
    if (!existsSync(readme)) continue;
    const text = readFileSync(readme, 'utf8');

    // 4a. 本目录非 README 文档必须入本目录 README
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.endsWith('.md') || entry.name === 'README.md') continue;
        if (!text.includes(entry.name)) {
            violations.push(
                `${relative('.', readme).replaceAll('\\', '/')} 缺少本目录文档索引：${entry.name}`
            );
        }
    }

    // 4b. 每个子目录的 README 必须在本目录 README 中被提及
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const mention = `${entry.name}/README.md`;
        if (!text.includes(mention)) {
            violations.push(
                `${relative('.', readme).replaceAll('\\', '/')} 缺少子目录 README 引用：${mention}`
            );
        }
    }
}

// ───────── 5. 编号按层级自主维护 ─────────

const CHANGES = join(DOCS, 'changes');
const numberedInChanges: string[] = [];
const numberedByDir = new Map<string, Array<{ num: number; name: string }>>();
const themeDirs = readdirSync(CHANGES, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

// 5a. changes 下一级目录：NN-kebab 唯一且编号连续
const themeNums = new Map<number, string>();
for (const dirName of themeDirs) {
    const m = dirName.match(/^(\d{2})-([a-z0-9-]+)$/);
    if (!m) {
        violations.push(`docs/changes/${dirName}: 主题目录必须命名为 NN-主题名（2 位序号 + kebab-case）`);
        continue;
    }
    const num = parseInt(m[1], 10);
    const prevDir = themeNums.get(num);
    if (prevDir) violations.push(`docs/changes 目录序号重复：${m[1]}（${prevDir} 与 ${dirName}）`);
    else themeNums.set(num, dirName);
}
const sortedThemeNums = [...themeNums.keys()].sort((a, b) => a - b);
sortedThemeNums.forEach((num, index) => {
    if (num !== index + 1) {
        violations.push(
            `docs/changes 主题目录序号不连续：期望 ${String(index + 1).padStart(2, '0')}，实际 ${String(num).padStart(2, '0')}`
        );
    }
});

// 5b. 文档编号：只在 docs/changes/<主题目录>/ 内，且每目录独立从 01 连续
for (const file of files) {
    const name = file.split(/[\\/]/).pop() ?? '';
    const m = name.match(/^(\d{1,3})-[^/]+\.md$/);
    if (!m) continue;
    const relFile = relative('.', file).replaceAll('\\', '/');
    if (!relFile.startsWith('docs/changes/')) {
        violations.push(`${relFile}: 编号文档只允许位于 docs/changes/<主题目录>/ 下（changes 外使用纯语义文件名）`);
        continue;
    }
    const parts = relFile.split('/');
    if (parts.length !== 4) {
        violations.push(`${relFile}: 编号文档必须直接位于 docs/changes/<主题目录>/ 下，不得再嵌套`);
        continue;
    }
    numberedInChanges.push(name);
    const dirKey = parts.slice(0, 3).join('/');
    const list = numberedByDir.get(dirKey) ?? [];
    const num = parseInt(m[1], 10);
    const dup = list.find((item) => item.num === num);
    if (dup) {
        violations.push(`${dirKey}: 目录内编号重复 ${m[1]}（${dup.name} 与 ${name}）`);
    } else {
        list.push({ num, name });
    }
    numberedByDir.set(dirKey, list);
}
for (const [dirKey, list] of numberedByDir) {
    const nums = list.map((item) => item.num).sort((a, b) => a - b);
    nums.forEach((num, index) => {
        if (num !== index + 1) {
            violations.push(
                `${dirKey}: 目录内编号不连续，期望 ${String(index + 1).padStart(2, '0')}，实际 ${String(num).padStart(2, '0')}`
            );
        }
    });
}

// 确保入口 README 存在并列出一级分类 README
if (existsSync(INDEX)) {
    const indexText = readFileSync(INDEX, 'utf8');
    for (const entry of readdirSync(DOCS, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const mention = `${entry.name}/README.md`;
        if (!indexText.includes(mention)) {
            violations.push(`docs/README.md 缺少一级分类 README 引用：${mention}`);
        }
    }
} else {
    violations.push(`缺少总入口：${INDEX}`);
}

// ───────── 输出 ─────────

if (violations.length > 0) {
    for (const v of violations) console.log(v);
    console.log(
        `\ncheck-doc-links: FAIL (${violations.length} violation${violations.length === 1 ? '' : 's'})`
    );
    process.exit(1);
}

console.log(
    `check-doc-links: OK (${files.length} 个文档链接有效; ${dirs.length} 个目录 README 齐备; ` +
        `${themeDirs.length} 个主题目录 / ${numberedInChanges.length} 个编号文档按层级编号并已入索引)`
);
