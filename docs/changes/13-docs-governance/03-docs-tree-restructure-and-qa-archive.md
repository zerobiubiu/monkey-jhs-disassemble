# 文档树重构与问题回答档案（docs 分类目录化）

> **文档类型**：变更记录 / 文档治理
> **文档状态**：✅ 已执行
> **影响范围**：`docs/**` 目录结构、`docs/README.md`、`scripts/check-doc-links.ts`、`scripts/check-doc-catalog.ts`、根目录入口文档引用、源码注释中的文档路径
> **前置文档**：[`01-module-docs-migration.md`](01-module-docs-migration.md)、[`02-architecture-vs-agents-docs.md`](02-architecture-vs-agents-docs.md)
> **替代文档**：无
> **生效版本**：无程序版本变更（纯文档治理）
> **后续调整**：编号策略已改为按层级独立维护（取消全局序号、`changes/` 外纯语义文件名），见 [`04-local-numbering-and-pure-filenames.md`](04-local-numbering-and-pure-filenames.md)。

## 1. 背景

用户反馈：`docs/` 下方 150+ 个文档全部平铺在根目录，不利于查找，要求整理成有层级的树状结构、便于查找定位，并让后续文档也遵循该规范；同时「多写文档，多留记录，把有意思问题和回答写下来」。

重构前现状：

- `docs/` 直接子文件：159 个编号文档（`01`–`160`，缺 85）+ `plugin-catalog.md`、`javdb-site-style.md`、`javdb-site-structure.md` + `README.md`；
- 索引集中在 72KB 的 `docs/README.md`，按版本顺序罗列全部文档；
- 已有 `architecture/`、`decisions/`、`modules/` 子目录，但没有「问答/经验记录」与「文档写作规范」分类；
- `scripts/check-doc-links.ts` 只校验链接有效、编号文档出现在 `docs/README.md`、固定三个目录有 README，不阻止继续向根目录平铺新文件。

## 2. 方案

### 2.1 目录树（8 个顶层分类）

```text
docs/
├── README.md           总入口：文档地图、分类索引、按任务查找、规范摘要
├── guides/             文档写作规范、新增流程与模板
├── qa/                 问题与回答档案（一问一篇）
├── changes/            历史变更档案（按 14 个主题目录分桶）
├── reference/          当前有效的参考事实（宿主站点样式/结构、插件清单）
├── architecture/       架构治理台账（变更场景模拟、技术债）
├── decisions/          ADR（不可变架构决策）
└── modules/            23 个插件域声明卡
```

`docs/` 根目录只保留 `README.md`；其余文档全部归入分类目录，每个目录都有一份 `README.md` 索引本目录全部文件。

### 2.2 `changes/` 主题分桶（编号保留不重排）

编号 `01`–`161` 在 `docs/changes/**` 内保持全局连续（代码与测试有约 580 处 `doc/NN` 引用，不可重排），仅移动文件位置：

| 目录 | 编号 | 主题 |
| :--- | :--- | :--- |
| `01-stage/` | 01–11 | 阶段综述（上游 doc/01–242 融合） |
| `02-foundation/` | 12–25 | 存储迁移、站点选择器与筛选基础 |
| `03-preload-batch/` | 26–38 | 预加载、列表批量操作与操作同步记录 |
| `04-refactor-cleanup/` | 39–52 | 缓存失效、诊断探针、死代码清理与挂载/筛选顺序 |
| `05-audit-backup-recommend/` | 53–70 | 设计审计、备份恢复、每周推荐、批量清单与 Top250 |
| `06-filter-stack-audit/` | 71–83 | 筛选栈、MissAV 专区与全量审计修复 |
| `07-architecture-v2/` | 84–90 | v2.0 架构重构、快捷键、设置页与运行时性能 |
| `08-ui-redesign/` | 91–98 | 跨站收藏、Shoelace 设置中心与筛选栈视觉 |
| `09-filter-shell/` | 99–113 | 筛选壳层重设计与双站同步 |
| `10-card-redesign/` | 114–136 | 视频流卡片重设计与悬停交互 |
| `11-load-all-perf/` | 137–151 | 预加载热路径与「加载全部」性能治理 |
| `12-batch-lists/` | 152–154 | 批量「评价与清单」窗口与执行加固 |
| `13-docs-governance/` | 155–156、161 | 文档治理与规范演进 |
| `14-app-api/` | 157–160 | JavDB App API X-JD v2 与 Top250/热播修复 |

### 2.3 新增问答档案与写作规范

- 新增 `docs/qa/`：10 篇 `why-*.md` 问答（覆盖模块文档迁移历史、App API 失效、加载全部卡顿/截断、视频弹窗等待、封面悬停双放大、筛选栏挂载错位、云备份导入假成功、批量按钮阻塞、docs 树重构），`qa/README.md` 索引结论与关联文档。
- 新增 `docs/guides/writing-docs.md`：目录职责、新文档放哪张表、命名与编号、变更/问答/ADR 模板、索引与链接强制规则、不可变档案规则、门禁说明与常见错误。
- `docs/changes/README.md` 承接原 `docs/README.md` 的完整变更索引（主题总览、主题速查、替代与废弃关系、归并说明），主题目录 `README.md` 各承接本主题文档表。

### 2.4 门禁升级（`scripts/check-doc-links.ts`）

1. 相对 `.md` 链接有效（保留）；
2. `docs/` 根目录不得平铺 `.md` 文档（除 `README.md`）；
3. 每个目录（含嵌套）必须有 `README.md`；
4. 每个非 README 的 `.md` 必须出现在本目录 `README.md`；每个子目录 `README.md` 必须在父目录 `README.md` 中被提及；
5. 编号文档（`^\d+-.*\.md$`）必须全部位于 `docs/changes/**` 且编号无重复；
6. 保留「分类目录有 README」校验并由上述通用规则覆盖。

`scripts/check-doc-catalog.ts` 的 `CATALOG` 路径改为 `docs/reference/plugin-catalog.md`。

### 2.5 迁移方式

- 用脚本按编号范围移入 14 个主题目录（159 个编号文件）+ 3 个固定文档移入 `reference/`；
- 全仓库 markdown 相对链接按「旧路径 → 新路径」映射重算（只改链接目标，不改正文事实）：文档内指向被移动文件、以及从更深目录指向 `src/`、`arch/`、`tests/` 等非 md 目标的链接一并重算；
- 根目录入口文档（`AGENTS.md`、`ARCHITECTURE.md`、`README.md`、`PRODUCT.md`、`DESIGN.md`）与源码注释中的显式旧路径同步更新；`CHANGELOG.md` 仅更新 markdown 链接目标，历史正文保留。

## 3. 实施

| 范围 | 改动 |
| :--- | :--- |
| 目录迁移 | 159 个编号文档 → `docs/changes/01-stage/` … `14-app-api/`；`plugin-catalog.md`、`javdb-site-style.md`、`javdb-site-structure.md` → `docs/reference/` |
| 新增 | `docs/guides/README.md`、`docs/guides/writing-docs.md`、`docs/qa/README.md` + 10 篇 `why-*.md`、`docs/reference/README.md`、`docs/changes/README.md`、14 个主题 `README.md`、本文件 `161-…md` |
| 重写 | `docs/README.md` 改为总入口（文档地图、分类索引、按任务查找、规范摘要、门禁说明） |
| 链接 | 约 294 处相对链接目标重算（43 个文件）；`docs/architecture/README.md`、`docs/modules/README.md` 等链接路径随映射更新 |
| 门禁 | `scripts/check-doc-links.ts` 升级为 5 项结构校验；`scripts/check-doc-catalog.ts` 路径改为 `docs/reference/plugin-catalog.md` |
| 根目录与源码注释 | `AGENTS.md`、`ARCHITECTURE.md`、`README.md`、`PRODUCT.md`、`DESIGN.md`、`src/bootstrap/plugins.ts`、`src/constants/shortcuts.ts`、`src/platform/site/selectors.ts`、`src/styles/car-status-sync/javdb-missav-saved.css`、`src/styles/filter-chip-base.css`、`scripts/check-doc-catalog.ts` 显式旧路径改新路径 |

## 4. 执行验证记录

### 执行环境

2026-12-17，Windows，Bun 1.4.5；纯文档与门禁脚本改动，不改 `src/` 运行逻辑、不递增程序版本、未安装依赖、未访问真实网站。

### 验证命令与结果

| 命令 | 实际输出 | 结论 |
| :--- | :--- | :--- |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 98 core files)`；`check-doc-links: OK (224 个文档链接有效; 22 个目录 README 齐备; 160 个编号文档归位于 docs/changes 且已入索引)` | 通过 |
| `bun run check:structure` | `check-structure: OK (493 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| `bun run check:version` | `check-version-sync: OK (userscript 2.19.6 = package.json 2.19.6)` | 通过（纯文档，版本未变） |
| `git diff --check` | 退出码 0（仅既有 CRLF 换行提示） | 通过 |
| 历史正文保护核对 | 162 个被移动文档与 `HEAD` 逐文件比对：仅相对链接目标随目录重算，正文文字未改（唯一差异为代码块内正则字面量被比对脚本误判，实际文件字节一致） | 通过 |
| 门禁负例（临时文件后已清理） | ①根目录平铺 `docs/999-temp-flat.md` → FAIL 3 条（根目录平铺/未入索引/编号不在 changes）；②主题目录新增未入索引 `162-temp-unindexed.md` → FAIL 1 条；③同目录重复编号 `155-temp-dup.md` → FAIL 2 条（含「编号重复：155」）；④新增无 README 空目录 → FAIL 3 条；清理后恢复 OK | 门禁有效 |

### 验证结论与已知限制

- 历史变更文档正文未改写，仅相对链接目标随目录迁移更新；其中旧路径文字（如 `MODULE.md`、`docs/plugin-catalog.md`）作为当时事实保留；`CHANGELOG.md` 仅更新 markdown 链接目标以保持链接有效。
- 根目录入口文档不在 `check-doc-links` 扫描范围（仅扫 `docs/`），根目录链接已人工核对并纳入本次修改清单。
- 查询旧文档位置：按编号到 `docs/changes/README.md` 主题总览查找，或直接按编号搜索 `docs/changes/**/NN-*.md`。
- 纯文档治理变更，无程序版本变更；未运行产品测试套件（未改运行时代码，仅同步源码注释中的文档路径）。

## 5. 后续验证建议

1. 新增任何文档后运行 `bun run check:docs`，确认索引与链接通过。
2. 站点改版时同步 `docs/reference/` 并保留历史审计文档；新的排障结论写 `docs/qa/why-*.md`。
3. 若未来新增 `docs/` 一级分类目录，同步更新 `docs/README.md` §1/§2、`docs/changes/README.md` 与本规范。
