# 为什么 `docs/` 现在是分层的目录树，不再是 160 个文件平铺？

> **记录日期**：2026-12-17
> **来源**：用户要求整理文档：「不要这么扁平的铺开，不利于查找，整理成有层级的文档，利于查找定位的树状结构，并且让后续文档也遵循此规范书写。多写文档，多留记录将有意思问题和回答都可以写下来。」
> **关联变更文档**：[`03-docs-tree-restructure-and-qa-archive.md`](../changes/13-docs-governance/03-docs-tree-restructure-and-qa-archive.md)、[`04-local-numbering-and-pure-filenames.md`](../changes/13-docs-governance/04-local-numbering-and-pure-filenames.md)
> **状态**：✅ 已执行（2026-12-17）

## 问题

原来 `docs/` 根目录平铺约 160 个编号文件 + 固定文档，找东西只能靠一份 72KB 的大 README；想按主题或按问题查找很困难，后续新文档也继续往根目录堆。

## 简短回答

2026-12-17 把 `docs/` 改为**按职责分目录 + 内部再有主题子目录**的树状结构：

- **顶层 7 个分类目录**：`guides/`（规范）、`qa/`（问题与回答）、`changes/`（历史变更档案）、`reference/`（现状参考事实）、`architecture/`（治理台账）、`decisions/`（ADR）、`modules/`（域声明卡）。`docs/` 根目录只保留 `README.md`。
- **`changes/` 内再分 14 个主题目录**（`01-stage` … `14-app-api`），每个目录有 `README.md` 列出本目录全部文档；`changes/README.md` 提供主题导航、主题速查与替代关系。
- **编号按层级独立维护（同日二次调整）**：最初迁移时曾保留 `01`–`161` 全局序号；随后按反馈改为「`changes/` 层主题目录 01–14 一套序号 + 每个主题目录内文档各自从 01 连续编号」；其它目录（guides/qa/reference/architecture/decisions/modules）一律纯语义化文件名、不加序号。旧全局 `doc/NN` 对照见 [`changes/legacy-number-index.md`](../changes/legacy-number-index.md)。
- **新增 `qa/` 问答档案**：把有意思的问题与回答按「一问一篇」落盘（本目录），并在 `docs/qa/README.md` 索引。
- **规范与门禁同步**：写入 [`guides/writing-docs.md`](../guides/writing-docs.md)（放哪、命名、模板、不可变规则），`scripts/check-doc-links.ts` 升级为强制「根目录不扁平、每目录有 README、全文件入索引、子目录 README 入父索引、编号文档必须在 changes 下、链接有效」。

## 根因与证据

- 旧结构：`docs/` 直接子文件 145+ 个（141 个编号文档 + `plugin-catalog.md`、`javdb-site-*` 等 + `README.md`），与 `AGENTS.md` §11.1「单目录直接子文件 ≤20」的工程习惯不一致；`README.md` 约 72KB，索引本身成为查找负担。
- 迁移范围：159 个编号文档移入 `changes/01-stage` … `14-app-api`；3 个固定文档移入 `reference/`；新增 `guides/`、`qa/` 与各自 README。
- 链接修复：只重写文档中的相对链接目标（含指向 `src/`、`arch/`、`tests/` 等非 md 目标），不修改历史正文事实；共更新 294 处相对链接（43 个文件）。
- 验证：`bun run check:docs` 通过（详情见 [`03-docs-tree-restructure-and-qa-archive.md`](../changes/13-docs-governance/03-docs-tree-restructure-and-qa-archive.md) 与 [`04-local-numbering-and-pure-filenames.md`](../changes/13-docs-governance/04-local-numbering-and-pure-filenames.md) 的执行验证记录）。

## 结论与后续

- 查找路径：先看 [`docs/README.md`](../README.md) 的分类目录索引 → 进入对应分类/主题 README → 打开具体文档；按问题找直接看 [`qa/README.md`](README.md)。
- 后续新文档必须遵循 [`guides/writing-docs.md`](../guides/writing-docs.md)；位置选错或忘写目录索引会被 `bun run check:docs` 拦下。
