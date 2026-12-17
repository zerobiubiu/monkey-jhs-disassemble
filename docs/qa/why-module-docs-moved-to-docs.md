# 为什么模块声明卡最早在 `src/plugins/<domain>/MODULE.md`，后来又迁到 `docs/modules/`？

> **记录日期**：2026-12-17
> **来源**：历史问题回溯（用户问「为什么一开始把这些文档放在这里了？查一下在哪个版本开始的」）+ git 记录核实
> **关联变更文档**：[`01-module-docs-migration.md`](../changes/13-docs-governance/01-module-docs-migration.md)、[`01-architecture-refactor-unified-spec.md`](../changes/07-architecture-v2/01-architecture-refactor-unified-spec.md)、[`module-declarations-in-docs.md`](../decisions/module-declarations-in-docs.md)
> **状态**：✅ 已有结论

## 问题

`MODULE.md` 最初为什么放在每个插件域自己的目录里？从哪个版本开始？后来为什么又全部搬到 `docs/modules/`？

## 简短回答

- 起源是 **v2.0.0 架构重构的 P8 治理阶段**，随 v2.0.1 发布提交落入仓库：`cb49e95`（2026-12-05，`docs: 整合架构/ADR/模块文档并记录 v2.0.0–v2.0.1`）一次性新增 **22 个** `src/plugins/<domain>/MODULE.md`。
- 第 **23 个** `missav-card-group/MODULE.md` 由 v2.8.0–v2.9.4 发布提交 `471ae22`（2026-12-08）加入。
- **v2.19.2** 时按全局规范「文档集中到 `docs/`」迁移：`a2a479f`（2026-12-14）对应变更记录 **doc/155**（现 [`01-module-docs-migration.md`](../changes/13-docs-governance/01-module-docs-migration.md)），23 份声明卡改为 `docs/modules/<domain>.md`，新增决策 [`module-declarations-in-docs.md`](../decisions/module-declarations-in-docs.md)（原 ADR-0003）；历史变更文档中出现的旧路径保留为当时事实。

## 根因与证据

| 时间 | 版本 / 提交 | 事实 |
| :--- | :--- | :--- |
| 2026-12-05 | `cb49e95`（v2.0.0 重构，`package.json` 记为 v2.0.1） | 新增 22 个 `src/plugins/<domain>/MODULE.md`、`docs/architecture/`、`docs/decisions/0001–0002` 等（见 `git show --stat cb49e95`） |
| 2026-12-08 | `471ae22`（v2.8.0–v2.9.4 发布） | 新增 `src/plugins/missav-card-group/MODULE.md`（第 23 份） |
| 2026-12-14 | `a2a479f` / doc/155 | 全局《软件项目结构设计规范》§8.1 从「贴近代码的三层文档结构（模块根目录 MODULE.md）」改为「文档集中在 `docs/`」；23 份声明卡迁入 `docs/modules/`，`src/` 下不再有 `.md` |
| 2026-12-14 | [module-declarations-in-docs.md](../decisions/module-declarations-in-docs.md)（原 ADR-0003） | 记录迁移决策：声明卡统一放 `docs/modules/`；旧路径仅作为历史事实保留 |

**为什么当初放在模块根目录**：v2.0.0 按当时的全局结构设计规范 §8.1 与附录 A，要求模块职责、用例入口、规则位置、数据归属与允许依赖写在模块根目录的 `MODULE.md`，强调「贴近代码」。后来的全局规范改口「代码目录不新增项目文档、文档统一放 `docs/`」，于是有了 doc/155 的迁移。

## 结论与后续

- 当前规则：新增/修改域声明卡只更新 `docs/modules/<domain>.md`，代码目录（含 `src/plugins/<domain>/`）不得新增 `.md`（`bun run check:structure` 强制）。
- 旧文档（如 doc/84、86、91、92、94、138、151、152、154）中保留 `MODULE.md` 旧路径，属于当时事实，不回改；当前路径以 [`docs/modules/README.md`](../modules/README.md) 为准。
