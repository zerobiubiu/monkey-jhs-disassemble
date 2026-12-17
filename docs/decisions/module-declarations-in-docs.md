# 模块声明卡统一放 docs/modules

- **日期**：2026-12-14
- **状态**：已采纳
- **关联**：[全域 L3 分级与本项目的一致性缺口](full-l3-dev-frame.md)（原 ADR-0001）；本 ADR 只修正模块声明卡的存放位置，不改变 L3 分级与一致性结论

## 1. 背景

v2.0.0 架构重构按当时《软件项目结构设计规范》§8.1/附录 A，把 22 个域的声明卡放在
`src/plugins/<domain>/MODULE.md`（v2.9.4 增至 23 个）。该位置把文档与代码同目录，理由是“贴近代码导航”。

后续确认两个问题：

1. 全局规范已调整为**项目文档统一放 `docs/`**，代码目录（含模块根目录）不再新增项目文档；
2. 原目录下的相对链接使用 `../../../../docs/...` 与 `../../../../arch/...`，实际越过仓库根，属于断链
   （`check-doc-links` 不扫描 `src/`，所以长期未暴露）。

## 2. 决策

- 模块声明卡统一放 `docs/modules/<domain>.md`；本项目 23 个域全部迁移。
- `src/` 下不再保留任何 `.md`；代码目录不得新增项目文档。
- 声明卡内的链接从 `docs/modules/` 出发：`../architecture/`、`../decisions/`、`../../arch/`。
- 新增 `docs/modules/README.md` 作为索引；`docs/README.md` 的模块声明说明改为指向该索引。
- 根目录 `README.md`、`CHANGELOG.md`、`AGENTS.md`、`PRODUCT.md`、`DESIGN.md`、`GREASYFORK.md` 与
  `dev-sandbox/README.md` 属仓库入口/代理/平台约定文件，不在此次迁移范围；全局规范的例外条款已覆盖。
- **历史变更文档不回改**：`docs/84`、`86`、`91`、`92`、`94`、`138`、`151`、`152`、`154` 与
  `CHANGELOG.md` 的 v2.0.0 条目保留旧路径，作为当时事实；当前路径以本 ADR 与 `docs/modules/README.md` 为准。
  [全域 L3 分级与本项目的一致性缺口](full-l3-dev-frame.md) 正文不改，只在末尾追加指向本 ADR 的后续修正指针。

## 3. 后果与技术债

- 代码区不再出现文档，`find src -name '*.md'` 为空；文档集中后可被 `check-doc-links` 扫描。
- 模块声明卡不再随代码目录“就近”，导航需经 `docs/modules/README.md`；这是集中化治理的代价。
- 迁移是一次性结构变更，不改变运行时行为、版本号或既有决策正文。
- 若未来再把根目录平台文件迁入 `docs/`，需另立迁移记录并同步平台/发布引用。

## 4. 备选方案与否决理由

| 方案 | 否决理由 |
| :--- | :--- |
| 保留 `src/plugins/<domain>/MODULE.md` | 与新的全局规范冲突；旧链接断链；代码区长期混放文档 |
| 两处各放一份 | 双事实源，必然漂移 |
| 删除声明卡 | 失去模块职责/契约/边界的导航入口，且违反全局规范 | 

## 5. 关联

- 全局规范：`~/.omp/agent/软件项目结构设计规范.md` §8.1 / 附录 A
- 模块索引：[`../modules/README.md`](../modules/README.md)
- 迁移记录：[`../155-module-docs-migration.md`](../changes/13-docs-governance/01-module-docs-migration.md)
- 前序 ADR：[`full-l3-dev-frame.md`](full-l3-dev-frame.md)
