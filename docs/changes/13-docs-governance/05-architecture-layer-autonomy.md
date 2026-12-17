# 确立层级自治原则并下沉 ARCHITECTURE 明细

> **文档类型**：变更记录 / 文档治理 · 架构治理
> **文档状态**：✅ 已执行
> **影响范围**：`ARCHITECTURE.md`、`docs/architecture/**`、`docs/README.md`、`docs/guides/writing-docs.md`、`docs/modules/README.md`、`AGENTS.md` §7
> **前置文档**：[`04-local-numbering-and-pure-filenames.md`](04-local-numbering-and-pure-filenames.md)
> **替代文档**：无
> **生效版本**：无程序版本变更（文档与架构地图治理）

## 1. 背景

用户要求把文档层的「本级只管本级内容」推广为整个项目的架构思想：

> 整个项目的架构思想都应该如此，本级只直观本级的内容，把约定规则定好即可，子级是子级管理的。

原 `ARCHITECTURE.md`（379 行）把子级细节直接堆在根级：`§3.4.1–3.4.3` 展开每周推荐/筛选、批量恢复、MissAV 跨站的大段流程实现；`§3.8` 展开设置弹窗面板结构与快捷键页细节；`§2.1/§2.2` 展开 `docs/` 与 `src/` 的深层目录树。根级文档越权承担了域级与细则级内容。

## 2. 方案

### 2.1 层级划分（写入 `ARCHITECTURE.md` §1.3）

| 层级 | 载体 | 负责内容 |
| :--- | :--- | :--- |
| 根级 | `ARCHITECTURE.md` | 顶层目录、分层职责、边界规则（R1–R8）、一致性模型、构建与门禁；不展开域内实现 |
| 域/模块级 | `docs/modules/<domain>.md`、`docs/reference/plugin-catalog.md`、`docs/reference/javdb-site-*.md` | 域职责、文件清单、公开契约、协作边；站点与模块清单事实 |
| 细则级 | `docs/architecture/README.md` | 根文档委托的跨域流程/专项机制细则、变更场景模拟、技术债 |
| 文档体系 | `docs/README.md` 及各目录 `README.md` | 每层只索引本级直接内容与子目录入口，下级自管 |

规则：父级只定约定与入口，子级细节留在子级，不得向上堆积；新增内容必须放到对应层级。

### 2.2 下沉动作

- 新增 4 篇架构细则（正文迁移，内容不丢）：
  - `docs/architecture/list-and-filter-flow.md`（原 `§3.4.1`）
  - `docs/architecture/batch-lists-flow.md`（原 `§3.4.2`）
  - `docs/architecture/missav-cross-site-flow.md`（原 `§3.4.3`）
  - `docs/architecture/setting-dialog.md`（原 `§3.8` + `§3.5` Shoelace 基线）
- `ARCHITECTURE.md`：
  - 新增 `§1.3 层级自治原则`；
  - `§2.1` 只列仓库顶层条目；`§2.2` 只列 `src/` 直接子层与边界约定，细节指向 `docs/modules/` 与 `docs/reference/plugin-catalog.md`；
  - `§3.4` 改为委托入口表（保留 `§3.4.1–3.4.3` 锚点指向细则文档）；`§3.5` 去掉 Shoelace 细节段；`§3.8` 改为指针（保留锚点，供 `AGENTS.md` §7 引用）；
  - `§6.2` 入口改为各分类 `README.md` 入口，避免父级直指子级文件。
- `docs/architecture/README.md` 重写为「架构细则与治理台账」索引（列出 6 篇并更新阅读顺序）；`docs/README.md`、`docs/guides/writing-docs.md` 目录表同步描述。
- 规范固化：`docs/guides/writing-docs.md` §5 新增第 9 条「层级自治」；`AGENTS.md` §7 新增架构事实按层级维护约束；`docs/modules/README.md` 标注本目录为域级细节自管层。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `ARCHITECTURE.md` | 379 行 → 293 行；新增 §1.3 层级自治；§2.1/2.2 去深层展开；§3.4/3.5/3.8 改委托入口；§6.2 改目录入口 |
| `docs/architecture/list-and-filter-flow.md` | **新增**（迁移原 §3.4.1） |
| `docs/architecture/batch-lists-flow.md` | **新增**（迁移原 §3.4.2） |
| `docs/architecture/missav-cross-site-flow.md` | **新增**（迁移原 §3.4.3） |
| `docs/architecture/setting-dialog.md` | **新增**（迁移原 §3.8 + §3.5 Shoelace 技术基线） |
| `docs/architecture/README.md` | 重写：6 篇文档索引、阅读顺序与相关入口 |
| `docs/guides/writing-docs.md` | 目录表更新 `docs/architecture/` 定位；§5 新增「层级自治」规则 |
| `AGENTS.md` §7 | 新增「架构事实按层级维护」约束 |
| `docs/README.md`、`docs/modules/README.md` | 同步分类描述与域级自管定位 |
| `docs/changes/13-docs-governance/README.md`、`docs/changes/README.md` | 收录本变更（目录 13 篇数 5，序号范围 01–05） |

## 4. 执行验证记录

### 执行环境

2026-12-17，Windows，Bun 1.4.5；纯文档/架构地图治理，不改运行时代码，不递增程序版本。

### 验证命令与结果

| 命令 | 实际输出 | 结论 |
| :--- | :--- | :--- |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 98 core files)`；`check-doc-links: OK (232 个文档链接有效; 22 个目录 README 齐备; 14 个主题目录 / 162 个编号文档按层级编号并已入索引)` | 通过 |
| `bun run check:structure` | `check-structure: OK (493 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| `bun run check:version` | `check-version-sync: OK (userscript 2.19.6 = package.json 2.19.6)` | 通过（纯文档，版本未变） |
| 根目录链接核对 | `README.md`、`AGENTS.md`、`ARCHITECTURE.md`、`PRODUCT.md`、`DESIGN.md`、`CHANGELOG.md` 共 58 条相对链接全部有效 | 通过 |
| `git diff --check` | 退出码 0（仅既有 CRLF 换行提示） | 通过 |
| 文档体量 | `ARCHITECTURE.md` 379 行 / 35.7KB → 293 行 / 23.1KB；4 篇细则文档共 102 行 | 子级细节已下沉 |

### 验证结论与已知限制

- 迁移为正文搬运：原 `§3.4.1–3.4.3`、`§3.8`、`§3.5` Shoelace 段内容在对应 `docs/architecture/*.md` 完整保留；`ARCHITECTURE.md` 只保留摘要与入口。
- 未改运行时代码与门禁规则，`AGENTS.md` §7 的 `ARCHITECTURE.md` §3.8 引用仍有效（保留标题锚点）。
- 未运行产品测试套件：仅文档与架构地图治理，无运行时代码改动。

## 5. 后续验证建议

1. 新增跨域流程/专项机制细节写入 `docs/architecture/` 并在其 README 登记，不同步塞回 `ARCHITECTURE.md`。
2. 域内实现细节写入对应 `docs/modules/<domain>.md`（或 `docs/reference/` 清单）。
3. 每次文档改动后运行 `bun run check:docs`。
