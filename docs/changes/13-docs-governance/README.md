# 变更档案 · 文档治理

> **分类**：历史变更档案（不可变正文）
> **目录序号**：13（`changes/` 层一套序号） · **文档序号**：本目录 `01`–`06`（本目录自主维护，共 6 篇）
> **主题**：文档治理与规范演进
> **上级索引**：[changes/README.md](../README.md)；写作与新增流程见 [guides/writing-docs.md](../../guides/writing-docs.md)

## 文档清单

| 文档 | 类型 | 版本 / 阶段 | 内容概览 |
| :--- | :--- | :--- | :--- |
| [`01-module-docs-migration.md`](01-module-docs-migration.md) | 变更 / 文档治理 | 无程序版本变更 | 全局规范改为文档集中 docs；23 个域声明卡从 `src/plugins/<domain>/MODULE.md` 迁入 `docs/modules/`；修正断链与索引，历史文档保留旧路径，后继 ADR-0003 |
| [`02-architecture-vs-agents-docs.md`](02-architecture-vs-agents-docs.md) | 变更 / 文档治理 | 无程序版本变更 | 拆分根目录 `AGENTS.md` 与 `ARCHITECTURE.md` 职责：前者只留 agent 执行规则，后者承载架构事实；`docs/architecture/README.md` 缩为分类索引，同步当前引用与计数 |
| [`03-docs-tree-restructure-and-qa-archive.md`](03-docs-tree-restructure-and-qa-archive.md) | 变更 / 文档治理 | 无程序版本变更 | `docs/` 由平铺改为分层目录树（7 个顶层分类 + changes 14 个主题目录）；新增 guides/qa 分类与写作规范、编号保留不重排、check-doc-links 升级为结构门禁 |
| [`04-local-numbering-and-pure-filenames.md`](04-local-numbering-and-pure-filenames.md) | 变更 / 文档治理 | 无程序版本变更 | 取消全局序号：changes 层主题目录 01–14 与各目录内文档独立序号按层级维护；其它目录纯语义文件名；ADR 去序号、旧 doc/NN 映射与门禁升级 |
| [`05-architecture-layer-autonomy.md`](05-architecture-layer-autonomy.md) | 变更 / 文档治理 | 无程序版本变更 | 确立项目级「层级自治」原则：ARCHITECTURE.md 只保留顶层/跨域约定，域内细节归 modules，跨域流程与设置弹窗细则下沉 docs/architecture/；父级不复制子级内容 |
| [`06-hierarchy-audit-and-root-readme-slim.md`](06-hierarchy-audit-and-root-readme-slim.md) | 变更 / 文档治理 | 无程序版本变更 | 全量文档层级审计：root README 去掉技术架构/目录/文档子级细节改委托入口；changes/README 移除子级文档深表并迁移替代关系到各主题 README；ARCHITECTURE 去子级清单枚举；README 交叉入口统一到目录级 |

## 维护约定

- 本目录文档为已执行变更档案：正文不回改，后续变化新建后继文档并标注替代关系；仅修复相对链接。
- 本目录新增文档序号取本目录当前最大序号 + 1（仅本目录内连续，不跨主题目录累计编号）；同时更新本目录清单与 [`changes/README.md`](../README.md)。
- 相关问答与排障记录见 [`qa/README.md`](../../qa/README.md)。
