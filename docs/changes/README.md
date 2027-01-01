# 历史变更档案（docs/changes）

> **分类**：不可变变更档案（阶段文档 + 逐次变更记录）
> **编号规则（按层级自主维护）**：
> - **`changes/` 层**：15 个主题目录命名 `01-stage` … `15-storage-io-perf`，目录序号在本层唯一、从 `01` 连续递增（`changes/` 自己的一套序号）。
> - **主题目录层**：每个主题目录内的文档各自独立编号 `01-`、`02-`…，从 `01` 连续递增，**各目录互不相干、不跨目录累计**；编号不重排、不复用。
> - **`changes/` 之外**：所有文档不使用数字序号，纯语义化文件名（如 `writing-docs.md`、`why-cards-freeze-after-load-all.md`）。
> - 历史文档、源码注释、测试与 `CHANGELOG.md` 中的 `doc/NN`（原 `01`–`161` 全局编号）仍可作为历史引用，对照表见 [`legacy-number-index.md`](legacy-number-index.md)。
> **上级入口**：[`docs/README.md`](../README.md) · 写作规范：[`guides/writing-docs.md`](../guides/writing-docs.md)
> **治理口径**：已执行文档正文保留当时事实，不回改；后续变化新建后继文档并标注替代关系；目录迁移只修复相对链接。

## 1. 主题目录总览

| 目录 | 目录序号 | 本目录文档序号 | 篇数 | 主题 | 覆盖版本 |
| :--- | :--- | :--- | ---: | :--- | :--- |
| [`01-stage/README.md`](01-stage/README.md) | 01 | 01–11 | 11 | 阶段综述（上游 doc/01–242 融合） | 上游整合期 |
| [`02-foundation/README.md`](02-foundation/README.md) | 02 | 01–16 | 16 | 存储迁移、站点选择器与筛选基础 | v1.46.3–v1.46.17；v2.19.7、v2.19.9 |
| [`03-preload-batch/README.md`](03-preload-batch/README.md) | 03 | 01–13 | 13 | 预加载、列表批量操作与操作同步记录 | v1.46.18–v1.47.0 |
| [`04-refactor-cleanup/README.md`](04-refactor-cleanup/README.md) | 04 | 01–18 | 18 | 缓存失效、诊断探针、死代码清理与挂载/筛选顺序 | v1.47.1–v1.48.5；v2.22.4–v2.22.7 |
| [`05-audit-backup-recommend/README.md`](05-audit-backup-recommend/README.md) | 05 | 01–18 | 18 | 设计审计、备份恢复、每周推荐、批量清单与 Top250 | v1.48.5–v1.50.0 |
| [`06-filter-stack-audit/README.md`](06-filter-stack-audit/README.md) | 06 | 01–13 | 13 | 筛选栈、MissAV 专区与全量审计修复 | v1.51.0–v1.53.8 |
| [`07-architecture-v2/README.md`](07-architecture-v2/README.md) | 07 | 01–07 | 7 | v2.0 架构重构、快捷键、设置页与运行时性能 | v2.0.0–v2.7.4；v2.22.3 |
| [`08-ui-redesign/README.md`](08-ui-redesign/README.md) | 08 | 01–49 | 49 | 跨站收藏、Shoelace 设置中心与筛选栈视觉 | v2.8.0–v2.9.6；v2.22.10–v2.25.28 |
| [`09-filter-shell/README.md`](09-filter-shell/README.md) | 09 | 01–15 | 15 | 筛选壳层重设计与双站同步 | v2.10.0–v2.10.14 |
| [`10-card-redesign/README.md`](10-card-redesign/README.md) | 10 | 01–35 | 35 | 视频流卡片重设计与悬停交互 | v2.11.0–v2.13.15；v2.20.4–v2.20.11；v2.22.1–v2.22.2；v2.22.8–v2.22.9 |
| [`11-load-all-perf/README.md`](11-load-all-perf/README.md) | 11 | 01–16 | 16 | 预加载热路径与「加载全部」性能治理 | v2.13.16–v2.20.3 |
| [`12-batch-lists/README.md`](12-batch-lists/README.md) | 12 | 01–10 | 10 | 批量「评价与清单」窗口与执行加固 | v2.19.0–v2.19.2；v2.20.12–v2.22.0 |
| [`13-docs-governance/README.md`](13-docs-governance/README.md) | 13 | 01–06 | 6 | 文档治理与规范演进 | 无程序版本变更 |
| [`14-app-api/README.md`](14-app-api/README.md) | 14 | 01–04 | 4 | JavDB App API X-JD v2 与 Top250/热播修复 | v2.19.3–v2.19.6 |
| [`15-storage-io-perf/README.md`](15-storage-io-perf/README.md) | 15 | 01–04 | 4 | 存储 IO 与跨站同步性能优化 | v2.19.8、v2.20.0、v2.20.1、v2.20.2 |

本目录其它文档：

| 文档 | 说明 |
| :--- | :--- |
| [`legacy-number-index.md`](legacy-number-index.md) | 历史全局编号 `doc/NN`（原 `01`–`161` 文件名前缀）→ 当前文档位置对照表 |

## 2. 如何查找文档

按 §1 的「主题」列选择对应主题目录，进入该目录 `README.md` 查看本目录文档清单、替代/废弃说明与阅读顺序；目录内文档的替代/废弃关系由所属主题目录 `README.md` 或文档头部维护，本文件不展开。历史全局编号 `doc/NN` 对照见 [`legacy-number-index.md`](legacy-number-index.md)。

## 3. 归并与保留说明

- 采用「**保留原文件 + 主题目录索引 + 替代关系标注**」替代删除式归并，避免代码与测试中的 `doc/NN` 历史引用无法追溯（旧编号对照见 [`legacy-number-index.md`](legacy-number-index.md)）。
- 历史阶段文档位于 `01-stage/`，承载上游 242 份档案的融合综述；其余 13 个主题目录承载逐次变更记录。
- 阶段性可新增主题目录承载跨版本综述；主题目录序号在 `changes/` 层递增，文档序号只在各目录内递增。
- 新增变更文档必须同步更新所在主题目录 `README.md`、本文件 §1 的篇数与文档序号范围；`bun run check:docs` 会校验目录序号/文档序号唯一且连续、链接有效、目录 README 与索引覆盖。

## 4. 新增变更文档

1. 先读 [`guides/writing-docs.md`](../guides/writing-docs.md)。
2. 确定最贴近的主题目录（见 §1）；找不到合适主题则在 `docs/changes/` 下新建 `NN-主题名/`（取当前最大目录序号 + 1）并建立 `README.md`、加入本文件 §1。
3. 文件名：`<本目录当前最大序号 + 1>-kebab-slug.md`（**不跨目录累计编号**）。
4. 写完后更新：本主题目录 `README.md` 文档表与序号范围、本文件 §1 篇数、`CHANGELOG.md`；如涉及 `src/` 按 `AGENTS.md` §4 递增版本。
5. 运行 `bun run check:docs`。
