# 模块声明卡迁入 docs 与全局规范收敛

> **文档类型**：变更记录 / 文档治理
> **文档状态**：✅ 已执行
> **影响范围**：全局结构规范 §8.1/附录 A；本项目 23 个域声明卡、文档索引与历史引用
> **前置文档**：[`01-architecture-refactor-unified-spec.md`](../07-architecture-v2/01-architecture-refactor-unified-spec.md)、[`decisions/0001-full-l3-dev-frame.md`](../../decisions/full-l3-dev-frame.md)、[`03-batch-execution-hardening.md`](../12-batch-lists/03-batch-execution-hardening.md)
> **替代文档**：无
> **生效版本**：无程序版本变更（纯文档/结构迁移）

## 1. 背景

项目自 v2.0.0 架构重构起，按全局《软件项目结构设计规范》§8.1 与附录 A，把 22 个域的声明卡放在
`src/plugins/<domain>/MODULE.md`（v2.9.4 增加 `missav-card-group` 后为 23 个）。

本次要求改为**文档统一放 `docs/`**：先修改全局规范中“模块根目录 `MODULE.md`”的要求，再把本项目
23 个声明卡迁到 `docs/modules/<domain>.md`，并修正所有引用与链接。

## 2. 全局规范修改

文件：`C:/Users/root/.omp/agent/软件项目结构设计规范.md`

- §8.1 从“贴近代码的三层文档结构”改为“文档集中在 `docs/`”：
  - `docs/architecture/`：系统分级、模块总览、依赖拓扑与阅读起点；
  - `docs/modules/<module>.md`（附录 A）：模块职责、用例入口、规则位置、数据归属、契约与允许依赖；
  - `docs/decisions/`：边界 ADR、技术债登记。
- 新增硬约束：**代码目录（含模块根目录）不新增项目文档**；除仓库根 `README.md`、`CHANGELOG.md`、
  `AGENTS.md` 等平台约定入口/代理文件外，项目文档一律放 `docs/`。
- 阶段 6、8.2 新增功能 SOP、10.1 可发现性验收、附录 A 模板路径同步改为 `docs/modules/<module>.md`。

## 3. 本项目迁移

### 3.1 文件迁移

- `src/plugins/<domain>/MODULE.md`（23 个）→ `docs/modules/<domain>.md`。
- 新增 [`modules/README.md`](../../modules/README.md)：23 个域的索引、阅读顺序、维护约定。
- `src/` 下不再有任何 `.md`。

### 3.2 链接修正

迁移前声明卡在 `src/plugins/<domain>/` 下使用 `../../../../docs/...` 与 `../../../../arch/...`；
从该目录回溯四层实际会越过仓库根，属于**既有的断链**（`check-doc-links` 不扫描 `src/`，因此未被发现）。
迁到 `docs/modules/` 后统一修正为：

- `../architecture/README.md`
- `../decisions/0001-full-l3-dev-frame.md`
- `../../arch/boundary-whitelist.json`

23 个声明卡内的链接目标已逐一核对存在。

### 3.3 项目内引用

| 文件 | 变更 |
|---|---|
| `docs/README.md` | 模块级声明路径改为 `docs/modules/<domain>.md`，索引加入 `modules/README.md` 与 0003/155 |
| `docs/architecture/change-simulations.md` | “规范 8.1 的 MODULE.md”改为 `docs/modules` 声明卡 |
| `docs/decisions/0001-full-l3-dev-frame.md` | 正文不改；末尾追加“后续修正见 0003”指针 |
| `docs/decisions/0003-module-declarations-in-docs.md` | **新增**后继 ADR，记录声明卡迁入 `docs/modules/` |
| `docs/84`、`86`、`91`、`92`、`94`、`138`、`151`、`152`、`154` | **不回改**：保留旧路径作为当时事实 |
| `CHANGELOG.md` | v2.0.0 条目保留旧路径；v2.19.2 增补本次文档迁移说明 |
| `AGENTS.md` | 无需改路径；架构文本未引用模块声明卡位置 |
| `scripts/check-doc-links.ts` | 修复既有门禁：编号正则改为 `^\d+-`（原 `^\d{2}-` 漏检 100–155）；分类目录 README 校验加入 `modules` |
| `scripts/check-structure.ts` | **新增**代码区 Markdown 禁止校验；`src/` 下出现 `.md` 直接失败 |

**范围例外**：根目录 `README.md`、`CHANGELOG.md`、`AGENTS.md`、`PRODUCT.md`、`DESIGN.md`、`GREASYFORK.md`
与 `dev-sandbox/README.md` 属于仓库入口、代理规则或平台/工具约定文件（`README`/`CHANGELOG`/`AGENTS` 为仓库入口与代理规则，`PRODUCT`/`DESIGN` 为工具约定，`GREASYFORK` 为发布说明），未迁入 `docs/`；新规范保留此类根目录入口例外。
如需把这些也迁入 `docs/`，应另立迁移记录并同步平台/发布引用。

## 4. 执行验证记录

### 执行环境

2026-12-14，Windows，仓库现有 Bun 1.4.5 / TypeScript 6 / Vite 8 / Vitest 4 / ESLint / Stylelint。
未安装依赖，未访问真实网站。

### 命令与实际输出

| 命令 | 实际输出或关键摘录 | 结论 |
|---|---|---|
| `find src -name '*.md'` | 输出为空（0 个） | 代码区无 Markdown |
| `find docs/modules -maxdepth 1 -name '*.md'` | 24 个（23 声明卡 + `README.md`） | 迁移完整 |
| 声明卡链接核对 | 23 个文件的链接目标均存在：`docs/architecture/README.md`、`docs/decisions/0001-full-l3-dev-frame.md`、`arch/boundary-whitelist.json` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 97 core files)`；`check-doc-links: OK (189 个文档链接有效; 154 个编号文档已入索引; 分类目录 README 齐备)` | 通过；编号正则与 `modules` 分类 README 校验均已修复 |
| 分类 README 负例 | 临时移走 `docs/modules/README.md` 后报 `分类目录缺少 README：docs/modules/README.md`，`check-doc-links: FAIL (6 violations)`；恢复后通过 | 门禁生效 |
| `bun run check:structure` | `OK (492 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过；源码 TS 文件数不变，代码区无 Markdown |
| `bun run check:arch` | `OK (568 modules, 492 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)` | 通过 |
| `bun run check:alias` / `check:version` | `OK (8 个别名一致)`；`OK (userscript 2.19.2 = package.json 2.19.2)` | 通过 |
| `bunx tsc -b --pretty false` / `bun run build` | 构建成功；`2,186.38 kB / gzip 539.95 kB`；`@version 2.19.2` | 通过 |
| `bun run test` | `Test Files 137 passed`；`Tests 1494 passed` | 通过 |
| `bun run check:selectors` | 仅 `list-mount.ts`（2）、`lp-batch.tsx`（1）、`lp-dom.ts`（6 > 2） | 既有失败；与本次文档迁移无关 |
| `git diff --check` | 退出码 0 | 通过 |

### 验证结论与限制

- 本次只迁移文档与引用，不改源码行为；程序版本不变。
- 历史变更文档与 ADR-0001 正文未改写：旧路径保留为当时事实；当前位置由后继 ADR-0003 与 `docs/modules/README.md` 声明。
- 根目录平台文件未迁移（见 §3.3）；如要求“所有 .md 都在 docs”，需另行处理平台约定文件。
- `check:selectors` 仍为既有失败（3 个未修改的 `.ts` 文件），与本次文档迁移无关。

## 5. 后续验证建议

1. 新增/修改域时只更新 `docs/modules/<domain>.md`，不再在 `src/plugins/<domain>/` 创建 `.md`。
2. 评审时检查 `docs/modules/README.md` 的索引与实际目录一致。
3. 若未来迁移根目录平台文件，先同步 `AGENTS.md`、`PRODUCT.md`/`DESIGN.md` 的引用与发布脚本。
