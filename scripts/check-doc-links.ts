/**
 * check-doc-links.ts —— 文档链接与索引完整性门禁。
 *
 * 独立命令：`bun run check:docs`（与 `check-doc-catalog.ts` 串联）。不接入 build/lint/test。
 *
 * 校验三件事（任一不符即 FAIL）：
 * 1. **相对链接有效**：`docs/**` 中所有 `](xxx.md)` 指向的文件必须存在
 *    （跳过 http/https、纯锚点、代码块内的示例）。
 * 2. **编号文档已入索引**：`docs/<编号>-*.md` 必须出现在 `docs/README.md` 中
 *    （链接或反引号均可），防止新增文档忘记补索引。
 * 3. **分类目录有 README**：`docs/architecture/`、`docs/decisions/`、`docs/modules/` 必须各有 `README.md`
 *    （规范 §2.1「每个独立文档分类目录应包含 README」）。
 *
 * 历史背景：v2.0.1 整理时发现 `docs/architecture/README.md` 有 2 条相对路径写错
 * （从 `docs/` 视角而非 `docs/architecture/` 视角），此前没有任何门禁能发现。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const DOCS = 'docs';
const INDEX = join(DOCS, 'README.md');
const violations: string[] = [];

/** 递归列出 markdown 文件。 */
function walk(dir: string, out: string[] = []): string[] {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) walk(full, out);
        else if (entry.name.endsWith('.md')) out.push(full);
    }
    return out;
}

const files = walk(DOCS);

// ───────── 1. 相对链接有效性 ─────────

/** 提取一行中的 markdown 链接目标（忽略图片与锚点）。 */
const LINK_RE = /\[[^\]]*\]\(([^)]+)\)/g;

for (const file of files) {
    const relFile = relative('.', file).split('\\').join('/');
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
            if (/^https?:|^mailto:|^#/.test(target)) continue;
            // 去掉标题与锚点
            target = target.split('#')[0];
            if (!target.endsWith('.md')) continue;
            const abs = resolve(dirname(file), target);
            if (!existsSync(abs) || !statSync(abs).isFile()) {
                violations.push(
                    `${relFile}:${i + 1} 链接指向不存在的文件：${target}（解析为 ${relative('.', abs).split('\\').join('/')}）`
                );
            }
        }
    }
}

// ───────── 2. 编号文档已入索引 ─────────

const indexText = readFileSync(INDEX, 'utf8');
const numbered = readdirSync(DOCS)
    .filter((name) => /^\d+-.*\.md$/.test(name))
    .sort();

for (const name of numbered) {
    if (!indexText.includes(name)) {
        violations.push(`${INDEX} 缺少编号文档索引：docs/${name}`);
    }
}

// ───────── 3. 分类目录 README ─────────

for (const dir of ['architecture', 'decisions', 'modules']) {
    const p = join(DOCS, dir, 'README.md');
    if (!existsSync(p)) {
        violations.push(`分类目录缺少 README：${relative('.', p).split('\\').join('/')}`);
    }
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
    `check-doc-links: OK (${files.length} 个文档链接有效; ${numbered.length} 个编号文档已入索引; ` +
        `分类目录 README 齐备)`
);