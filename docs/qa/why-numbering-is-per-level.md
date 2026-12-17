# 为什么 `changes/` 的序号改成「每层一套」，其它文档完全不用序号？

> **记录日期**：2026-12-17
> **来源**：用户反馈（「文档不需要再保留序号了，纯粹的名字区分就足够了，除了 changes 中可以保留一个序号来对应文档顺序，但是这个序号你也要拿捏清楚，不要嵌套后的内容加起来是一套序号，应该是一个层级自主维护一套序号」）
> **关联变更文档**：[`04-local-numbering-and-pure-filenames.md`](../changes/13-docs-governance/04-local-numbering-and-pure-filenames.md)、[`why-docs-is-a-tree.md`](why-docs-is-a-tree.md)
> **状态**：✅ 已执行（2026-12-17）

## 问题

文档树里各目录已经按职责分了层，为什么还要保留全局连续序号 `01`–`161`？嵌套层级之间序号应该怎么设计才不混乱？

## 简短回答

**只有 `changes/` 保留数字序号，而且按层级各管一套**：

- **`changes/` 层**：主题目录 `01-stage` … `14-app-api`，2 位目录序号在 `changes/` 层唯一、从 `01` 连续。
- **主题目录内**：每个目录的文档从 `01` 各自独立编号（如 `02-foundation/01-…` 与 `03-preload-batch/01-…` 互不相干），**不跨目录累计**、不重排、不复用。
- **其它所有目录**（`guides/`、`qa/`、`reference/`、`architecture/`、`decisions/`、`modules/`）：纯语义化 kebab-case 文件名，不加任何序号；ADR 也从 `0001-full-l3-dev-frame.md` 改为 `full-l3-dev-frame.md`。
- **旧全局编号 `doc/NN`**：不再是文件名，保留为历史引用；旧编号 → 当前路径的对照表为 [`changes/legacy-number-index.md`](../changes/legacy-number-index.md)。

## 根因与证据

- 调整前：`docs/changes/` 的主题目录有 `01`–`14` 序号，内部文档又带跨全部主题目录累计的 `01`–`161` 全局序号，形成「嵌套后加起来一套序号」；其它目录（如 `decisions/0001-…`）也带数字前缀，文件名不够语义化。
- 调整后编号示例：
  - `docs/changes/02-foundation/12-indexeddb…` → `docs/changes/02-foundation/01-indexeddb-persistent-data-migration.md`
  - `docs/changes/07-architecture-v2/86-shortcut-settings-panel.md` → `docs/changes/07-architecture-v2/02-shortcut-settings-panel.md`
  - `docs/decisions/0001-full-l3-dev-frame.md` → `docs/decisions/full-l3-dev-frame.md`
- 标题同步去掉旧编号前缀（109 篇变更文档 H1、5 篇阶段文档前缀、3 篇 ADR 的 `ADR-000X`），正文事实不改。
- 门禁 `scripts/check-doc-links.ts` 强制：主题目录 `NN-主题名` 在 changes 层唯一且连续；编号文档只在 `docs/changes/<主题目录>/` 内且目录内从 `01` 连续；`changes/` 外出现数字前缀即失败。

## 结论与后续

- 查文档优先看 [`changes/README.md`](../changes/README.md) 主题速查与各主题目录 `README.md`；只有旧注释/历史文档里的 `doc/NN` 才需要查 [`legacy-number-index.md`](../changes/legacy-number-index.md)。
- 新文档规则与模板见 [`guides/writing-docs.md`](../guides/writing-docs.md) §3。
