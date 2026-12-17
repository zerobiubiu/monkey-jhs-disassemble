# 取消全局序号：按层级独立编号与纯语义文件名

> **文档类型**：变更记录 / 文档治理
> **文档状态**：✅ 已执行
> **影响范围**：`docs/**` 文件名与标题、`docs/changes/README.md` 与各主题目录 `README.md`、`docs/decisions/**`、`scripts/check-doc-links.ts`、根目录入口文档引用、源码注释中的文档路径
> **前置文档**：[`03-docs-tree-restructure-and-qa-archive.md`](03-docs-tree-restructure-and-qa-archive.md)、[`01-module-docs-migration.md`](01-module-docs-migration.md)
> **替代文档**：无（对前一步编号策略的调整）
> **生效版本**：无程序版本变更（纯文档治理）

## 1. 背景

前一步文档树重构后，`docs/changes/` 仍保留原有的 `01`–`161` 全局序号：主题目录带 `01`–`14` 序号，内部文档又带跨所有主题目录累计的全局序号（如 `02-foundation/12-…`、`07-architecture-v2/84-…`）。

用户要求调整编号规则：

> 文档不需要再保留序号了，纯粹的名字区分就足够了；除了 `changes` 中可以保留一个序号来对应文档顺序，但是这个序号要拿捏清楚——不要嵌套后的内容加起来是一套序号，应该是一个层级自主维护一套序号。

即：

1. `changes/` 以外的文档（guides / qa / reference / architecture / decisions / modules）不使用数字序号，纯语义化文件名；
2. `changes/` 内部编号按层级拆分：`changes/` 层的主题目录维护自己的一套序号（`01`–`14`）；每个主题目录内的文档各自从 `01` 起维护一套序号，不再跨目录累计全局编号。

## 2. 方案

### 2.1 新编号规则（按层级自主维护）

| 层级 | 序号规则 | 示例 |
| :--- | :--- | :--- |
| `changes/` 层（主题目录） | `NN-主题名`，2 位序号在本层唯一、从 `01` 连续；新增取最大 + 1 | `01-stage`、`02-foundation` … `14-app-api` |
| 主题目录层（变更文档） | `NN-描述名.md`，**每个主题目录内独立从 `01` 连续**；不跨目录累计、不重排、不复用 | `02-foundation/01-indexeddb-persistent-data-migration.md`、`03-preload-batch/01-preload-request-list-panel.md` |
| 其它文档 | 一律不带数字序号，纯语义化 kebab-case 文件名 | `guides/writing-docs.md`、`qa/why-load-all-stops-short.md`、`decisions/full-l3-dev-frame.md`、`modules/list-page.md` |
| 历史 `doc/NN` | 旧全局编号保留为历史引用；不再出现在文件名中，映射表见 [`../legacy-number-index.md`](../legacy-number-index.md) | 代码注释 `doc/81` → 查映射表找到 `06-filter-stack-audit/12-uiux-implicit-bug-audit.md`（原 81） |

### 2.2 重命名与迁移

- **变更文档**：160 篇文档（原全局 01–160 中除 85 的 159 篇 + 本次前一步新增的 161）在各自主题目录内按原顺序重新编号为 `01`–`N`（重命名时 14 个目录篇数 11/14/13/14/18/13/6/8/15/23/15/3/3/4；随后新增本文件使 `13-docs-governance` 为 4 篇，全库共 161 篇编号文档）。
- **ADR（`docs/decisions/`）**：去掉 `0001-` / `0002-` / `0003-` 前缀：
  - `0001-full-l3-dev-frame.md` → `full-l3-dev-frame.md`
  - `0002-contract-and-cycle.md` → `contract-and-cycle.md`
  - `0003-module-declarations-in-docs.md` → `module-declarations-in-docs.md`
  - 旧称呼 `ADR-0001/0002/0003` 的对照保留在 [`decisions/README.md`](../../decisions/README.md)「历史编号对照」。
- **文档标题清理**：移除 109 篇变更文档 H1 行首的旧全局序号前缀（如 `# 139 清单页…` → `# 清单页…`、`# 128 · 压制…` → `# 压制…`）；5 篇阶段文档标题同步去掉 `阶段 07：` / `docs/08 —` 等前缀；ADR 标题去掉 `ADR-000X：` 前缀。正文其余文字与验证记录不改。
- **旧编号追溯**：新增 [`legacy-number-index.md`](../legacy-number-index.md)（旧全局编号 `01`–`161` → 当前文档路径，含已删除的 85）。

### 2.3 门禁升级（`scripts/check-doc-links.ts`）

校验第 5 项由「编号文档在 changes 下且全局不重复」改为「按层级自主维护」：

1. `docs/changes/` 下一级主题目录必须命名 `NN-主题名`（2 位序号 + kebab-case），序号在 changes 层唯一且从 `01` 连续；
2. 编号文档 `NN-*.md` 只允许直接位于 `docs/changes/<主题目录>/` 下（不得再嵌套），且在每个主题目录内序号唯一、从 `01` 连续；
3. `docs/changes/**` 之外的文档不得带数字序号前缀（ADR 等一律纯语义文件名）。

## 3. 实施

| 范围 | 改动 |
| :--- | :--- |
| 变更文档重命名 | 160 篇（159 篇既有 + `03-docs-tree-restructure-and-qa-archive.md`）按主题目录内顺序重命名为本地序号；新增本文件为 `13-docs-governance/04-local-numbering-and-pure-filenames.md` |
| 文档标题 | 109 篇变更文档 H1 去旧编号前缀；5 篇阶段文档标题去阶段编号前缀；3 篇 ADR 标题去 `ADR-000X` 前缀 |
| ADR 重命名 | `decisions/full-l3-dev-frame.md`、`decisions/contract-and-cycle.md`、`decisions/module-declarations-in-docs.md` |
| 新增文档 | `docs/changes/legacy-number-index.md`（旧全局编号对照）、本文件、`docs/qa/why-numbering-is-per-level.md` |
| 索引重写 | `docs/changes/README.md`（层级编号规则、主题目录总览、主题速查、替代关系）；14 个主题目录 `README.md`（目录序号 + 本目录文档序号 + 新文件名）；`docs/README.md`、`docs/guides/writing-docs.md`、`docs/decisions/README.md` |
| 链接与路径同步 | 全仓库 markdown 相对链接目标与文件名式链接文本按映射重算（含 `CHANGELOG.md` 链接目标）；根目录 `README.md`、`AGENTS.md`、`ARCHITECTURE.md`、`DESIGN.md`；`src/constants/shortcuts.ts`、`src/platform/site/selectors.ts`、`arch/boundary-whitelist.json`、`docs/modules/*.md` 的 ADR 链接文字 |
| 门禁 | `scripts/check-doc-links.ts` 第 5 项改为层级编号校验与「changes 外禁止数字前缀」 |

## 4. 执行验证记录

### 执行环境

2026-12-17，Windows，Bun 1.4.5；纯文档治理 + 门禁脚本改动，不改运行时代码逻辑、不递增程序版本、未安装依赖、未访问真实网站。

### 验证命令与结果

| 命令 | 实际输出 | 结论 |
| :--- | :--- | :--- |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 98 core files)`；`check-doc-links: OK (227 个文档链接有效; 22 个目录 README 齐备; 14 个主题目录 / 161 个编号文档按层级编号并已入索引)` | 通过 |
| `bun run check:structure` | `check-structure: OK (493 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| `bun run check:version` | `check-version-sync: OK (userscript 2.19.6 = package.json 2.19.6)` | 通过（纯文档，版本未变） |
| `git diff --check` | 退出码 0（仅既有 CRLF 换行提示） | 通过 |
| 编号与标题核对 | 161 篇变更文档 H1 均无数字前缀；`docs/decisions/` 3 篇纯语义名且无数字前缀；`docs/` 内全部编号文档均位于 `docs/changes/` 下；14 个主题目录篇数 11/14/13/14/18/13/6/8/15/23/15/3/4/4 | 通过 |
| 门禁负例（临时文件后已清理） | ①`docs/qa/01-temp.md` 带序号 → FAIL 2 条（changes 外禁止编号 + 未入索引）；②同目录重复 `04-temp-dup.md` → FAIL 2 条（含「目录内编号重复 04」）；③把 04 改成 05 造成缺口 → FAIL（含「目录内编号不连续，期望 04，实际 05」+ 断链）；④新建 `changes/temp-theme` → FAIL 3 条（命名不合规/缺 README/未在父 README 引用）；清理后恢复 OK | 门禁有效 |
| 旧全局编号映射 | `docs/changes/legacy-number-index.md` 共 161 行映射（旧 01–161，含已删除 85 的说明） | 通过 |

### 验证结论与已知限制

- 纯文档治理变更，不递增 `userscript.version`。
- 历史文档正文（除 H1 移除旧编号前缀与相对链接/路径文字更新外）未改写；历史正文中的 `doc/NN` 旧编号与旧文件名式链接文字保留为历史引用，按 [`../legacy-number-index.md`](../legacy-number-index.md) 定位。
- `CHANGELOG.md` 仅更新 markdown 链接目标保持链接有效；历史正文中的旧编号文字保留。
- 未运行产品测试套件：未改运行时代码逻辑，仅同步了源码注释与配置说明中的文档路径。

## 5. 后续验证建议

1. 新变更文档放入对应主题目录，序号只在本目录内递增；新增主题目录取 changes 层下一个目录序号。
2. 非 changes 文档一律使用纯语义文件名；ADR 通过 `docs/decisions/README.md` 索引查找。
3. 每次文档改动后运行 `bun run check:docs`。
