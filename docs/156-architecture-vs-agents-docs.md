# 156 AGENTS.md 与 ARCHITECTURE.md 职责拆分

> **文档类型**：变更记录 / 文档治理
> **文档状态**：✅ 已执行
> **影响范围**：根目录 `AGENTS.md`、`ARCHITECTURE.md`；`docs/README.md`、`docs/architecture/README.md`、`docs/plugin-catalog.md`、`docs/modules/` 链接；脚本注释与门禁提示
> **前置文档**：[`155-module-docs-migration.md`](155-module-docs-migration.md)、[`decisions/0003-module-declarations-in-docs.md`](decisions/0003-module-declarations-in-docs.md)
> **替代文档**：无
> **生效版本**：无程序版本变更（纯文档治理）

## 1. 背景

原 `AGENTS.md`（402 行）同时承担两类内容：

- **架构地图**：项目概述、目录结构、启动序列、插件系统、设置弹窗架构、构建与测试配置；
- **agent 执行规则**：Git、版本号、文档同步、验证门禁、代码风格、大文件拆分与目录规划。

同时 `docs/architecture/README.md` 另有一份架构说明，但部分事实已过期（44 插件 / 80 platform / 批量日志 v2），且与 `AGENTS.md` 重复，形成双事实源。本次按「AGENTS.md 只写执行规则，ARCHITECTURE.md 只写架构事实」拆分。

## 2. 职责划分与实施

### 2.1 文件职责

| 文件 | 只负责 |
| :--- | :--- |
| `AGENTS.md` | agent 执行规则：文档分工与阅读顺序、开工检查、Git、版本号、文档同步、验证门禁、架构边界、独立脚本集成流程、代码风格（§9）、拆分（§10）、目录规划（§11） |
| `ARCHITECTURE.md`（根目录新增） | 当前有效架构事实：项目概述与分级、目录与分层、启动序列与插件系统、关键业务上下文架构、设置弹窗架构、依赖/一致性模型、存储缺口、构建配置、门禁说明、历史档案 |
| `docs/architecture/README.md` | 架构分类索引，指向根目录 `ARCHITECTURE.md` 与 `change-simulations.md`、`tech-debt.md` |

### 2.2 变更清单

| 文件 | 变更 |
| :--- | :--- |
| `ARCHITECTURE.md` | **新增**根目录架构主文档；合并原 `AGENTS.md` 架构章节与 `docs/architecture/README.md` 的治理约束（L3 分级、物理/逻辑边界、R1–R8、事件与一致性、存储缺口、上游档案），同步当前计数（47 插件 / kernel 9 / platform 88 / components 139）与批量日志 v3 等最新事实 |
| `AGENTS.md` | 重写为纯执行规则（402 → 216 行）；保留全部既有强制规则并重排为 §1–§11，**§9/§10/§11 编号保持不变**以维持 `src/plugins/missav-status-filter/mstf-render.ts` 对 §10.1 的引用有效；新增文档分工与阅读顺序、验证与门禁、架构边界条款 |
| `docs/architecture/README.md` | 缩为分类索引：指向根目录 `ARCHITECTURE.md`，保留 `change-simulations.md` 与 `tech-debt.md` 台账入口 |
| `docs/README.md` | 头部职责说明、§1.3 架构索引（新增根目录 `ARCHITECTURE.md` 行）、§3.1/§3.3/§4 指向改为 `AGENTS.md` §4 与 `ARCHITECTURE.md` |
| `docs/plugin-catalog.md` | 数据落点说明与链接由 `AGENTS.md` §3.3/§3.4、`architecture/README.md` §8 改为 `ARCHITECTURE.md`（§6.1） |
| `docs/modules/README.md` + 22 份域声明卡 | 「存储键与聚合归属」等链接由 `../architecture/README.md` §6 改为 `../../ARCHITECTURE.md` §4.3（`missav-card-group.md` 无此链接） |
| `README.md`、`docs/decisions/README.md` | 架构说明链接改指根目录 `ARCHITECTURE.md` |
| `scripts/check-doc-catalog.ts`、`scripts/check-version-sync.ts` | 注释与失败提示中的旧章节引用改为 `ARCHITECTURE.md` / `AGENTS.md` §4 |
| 历史文档（`docs/84`、`docs/155`、`docs/decisions/0001`） | **不回改**：保留当时路径作为历史事实；`docs/architecture/README.md` 仍存在，链接保持有效 |

### 2.3 决策说明

- 根目录 `ARCHITECTURE.md` 与 `README.md` / `PRODUCT.md` / `DESIGN.md` 同属仓库入口文件；项目文档仍在 `docs/` 下按类型归档，`docs/architecture/README.md` 保留为分类索引以满足 `check:doc-links` 的分类 README 校验。
- 不改 `src/`、不改程序版本；仅改文档与脚本注释/提示。
- 历史变更文档不回改（沿用 ADR-0003 口径）。

## 3. 执行验证记录

### 执行环境

2026-12-14，Windows，Bun 1.4.5 / TypeScript 6 / Vite 8 / Vitest 4。仅文档与脚本注释改动，未改源码行为、未安装依赖。

### 验证命令与实际输出

| 命令 | 实际输出 | 结论 |
| :--- | :--- | :--- |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 97 core files)`；`check-doc-links: OK (190 个文档链接有效; 155 个编号文档已入索引; 分类目录 README 齐备)` | 通过 |
| `bun run check:version` | `check-version-sync: OK (userscript 2.19.2 = package.json 2.19.2)` | 通过；版本未变 |
| 根目录链接核对 | `AGENTS.md`、`ARCHITECTURE.md` 内所有相对链接目标存在 | 通过 |
| `git diff --check` | 退出码 0（仅 CRLF 换行提示） | 通过 |

### 验证结论与限制

- 本次只调整文档分工与引用，不改运行时行为与程序版本。
- 历史文档中指向旧 `AGENTS.md` 章节号（§3.3/§6.1.1 等）与旧 `architecture/README.md` 的引用按历史事实保留。
- 根目录文档链接不在 `check:doc-links` 扫描范围（仅扫 `docs/`），已人工核对根目录与 `docs/` 间互链目标存在。
