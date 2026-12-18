# 文档写作规范与新增流程

> **文档类型**：开发指导（当前有效规范）
> **文档状态**：✅ 当前
> **适用范围**：`docs/**` 全部文档，以及根目录入口文档对 `docs/` 的引用
> **相关入口**：[`docs/README.md`](../README.md) · 门禁 `scripts/check-doc-links.ts`（`bun run check:docs`）
> **依据**：2026-12-17 文档树重构，变更记录见 [`03-docs-tree-restructure-and-qa-archive.md`](../changes/13-docs-governance/03-docs-tree-restructure-and-qa-archive.md)

## 1. 目录职责

`docs/` 根目录**只保留 `README.md`**，其余文档按职责归入以下目录（每个目录必须有 `README.md` 索引本目录全部文件）：

| 目录 | 放什么 | 治理类型 | 何时写/改 |
| :--- | :--- | :--- | :--- |
| `docs/README.md` | `docs/` 顶层目录地图、分类目录索引、阅读顺序、顶层结构约束与门禁说明 | 当前入口 | 新增/调整分类目录时 |
| `docs/guides/` | 文档规范、流程、模板 | 当前规范 | 规范/流程变化时 |
| `docs/qa/` | 问题与回答档案（一问一篇：现象 → 结论 → 根因与证据 → 相关文档） | 追加记录 | 解决有意思的问题、排查出根因后 |
| `docs/changes/` | 历史变更档案：阶段文档 + 逐次变更记录；`changes/` 层主题目录一份序号，各主题目录内文档各自独立编号 | 不可变档案 | 每次改 `src/` 或纯文档治理变更时新增 |
| `docs/reference/` | 当前有效的参考事实：宿主站点样式/DOM、插件与共享基座清单 | 当前事实 | 站点改版、增删插件/模块时 |
| `docs/architecture/` | 架构细则与治理台账：根 `ARCHITECTURE.md` 委托的跨域流程/机制细则、变更场景模拟、技术债 | 架构细则与治理台账 | 跨域流程/机制变化、新增/还清债务时 |
| `docs/decisions/` | ADR：不可变架构决策（一次决策一份，后续新建替代） | 不可变决策 | 重要架构选型/取舍时 |
| `docs/modules/` | 23 个有内部结构插件域的声明卡（文件清单、公开契约、协作边、测试） | 当前声明 | 域文件/契约/协作边/测试变化时 |

## 2. 新文档放哪里

| 你要写的内容 | 放到 | 命名 | 必须同步 |
| :--- | :--- | :--- | :--- |
| 改了 `src/` 的功能、修复、优化、重构、插件增删 | `docs/changes/<最贴近的主题目录>/` | `<本目录下一个序号>-kebab-slug.md`（目录内独立编号） | 该主题目录 `README.md`、`docs/changes/README.md` 篇数、`CHANGELOG.md`、版本号（`AGENTS.md` §4） |
| 纯文档治理变更（搬迁、规范调整） | `docs/changes/13-docs-governance/` | 同上 | 该主题目录 `README.md`、`docs/changes/README.md` 篇数、本文件（涉及规范时）；不递增程序版本、不强制写 `CHANGELOG.md` |
| 特别大的跨版本综述/阶段总结 | `docs/changes/01-stage/` 或新的主题目录（取 changes 层下一个目录序号） | 按主题说明 | 同上 |
| 有意思的问题与回答、排障问答、经验记录 | `docs/qa/` | `why-<问题-slug>.md` | `docs/qa/README.md` 索引表 |
| 宿主站点 DOM/视觉事实 | `docs/reference/` | 固定语义名 | `docs/reference/README.md` |
| 插件/共享基座清单（机器校验） | `docs/reference/plugin-catalog.md` | 固定名 | `bun run check:docs`；`ARCHITECTURE.md` 计数 |
| 架构决策（ADR） | `docs/decisions/` | `kebab-title.md`（纯语义名、无序号） | `docs/decisions/README.md`；不修改旧 ADR 正文 |
| 插件域结构声明 | `docs/modules/` | `<domain>.md` | `docs/modules/README.md` |
| 架构治理论证、技术债 | `docs/architecture/` | 按现有命名 | `docs/architecture/README.md` |
| 文档写作/流程规范 | `docs/guides/` | 按现有命名 | `docs/guides/README.md` |

**主题目录选择**：`docs/changes/` 下现有 15 个主题目录（`01-stage` … `15-storage-io-perf`，见 [`docs/changes/README.md`](../changes/README.md) §1）。优先放入最贴近的主题目录；确实都不合适时，在 `docs/changes/` 下新建 `NN-主题名/`（取当前最大目录序号 + 1），同时建 `README.md` 并更新 `docs/changes/README.md` §1 与本文件 §1。

## 3. 命名与编号（按层级自主维护）

- **`changes/` 目录层一套序号**：主题目录命名 `NN-主题名`（`01-stage` … `14-app-api`），2 位目录序号在 `changes/` 层唯一、从 `01` 连续；新增主题目录取当前最大目录序号 + 1。
- **主题目录内各自一套文档序号**：`docs/changes/<主题目录>/<本目录下一个序号>-kebab-slug.md`，每个主题目录内从 `01` 独立连续递增，**不跨主题目录累计、不重排、不复用**（例如 `02-foundation/01-…` 与 `03-preload-batch/01-…` 各自从 01 开始）。
- **其它目录一律不加序号**：`guides/`、`qa/`、`reference/`、`architecture/`、`decisions/`、`modules/` 以及 `changes/README.md`、`changes/legacy-number-index.md` 均使用纯语义化 kebab-case 文件名（如 `full-l3-dev-frame.md`、`why-load-all-stops-short.md`）。
- **历史 `doc/NN` 引用**：重组前文件名曾使用 `01`–`161` 全局编号；历史文档、源码注释、测试与 `CHANGELOG.md` 里的 `doc/NN` 保留为历史引用，定位对照见 [`docs/changes/legacy-number-index.md`](../changes/legacy-number-index.md)。新文档不再产生新的全局编号。
- 问答记录 `docs/qa/why-<slug>.md`，文件名直接表达问题；若后续追加新结论，新建新问答并在原条挂链接，不改旧结论。

## 4. 必备结构与模板

### 4.1 元数据块

编号文档/现状文档头部按需写必要元数据（类型由目录体现时不必重复「分类」）：

```markdown
> **文档类型**：变更记录 / 修复（或 开发指导 / 参考 / ADR）
> **文档状态**：✅ 已执行 / 📄 参考 / ⚠️ 已过期 / 🚫 已废弃
> **影响范围**：涉及的模块、文件、界面
> **前置文档**：相关文档相对链接
> **替代文档**：无（或被替代关系）
> **生效版本**：vX.Y.Z（纯文档变更写「无程序版本变更」）
```

### 4.2 变更文档模板（`docs/changes/<主题>/NN-描述.md`）

```markdown
# 标题（一句话说清做了什么；行首不写编号）

> **文档类型**：变更记录 / 修复
> **文档状态**：✅ 已执行
> **影响范围**：……
> **前置文档**：……
> **替代文档**：无
> **生效版本**：vX.Y.Z

## 1. 背景
（现象、用户反馈、问题定位；合并了哪些小变更也在这里说明）

## 2. 方案
（为什么这样改；备选方案与否决理由）

## 3. 实施
| 文件 | 改动 |
| :--- | :--- |

## 4. 执行验证记录
### 执行环境
### 验证命令
### 实际输出
### 验证结论与已知限制

## 5. 后续验证建议（可选）
```

验证记录必须包含实际命令与真实输出；无法执行的写明原因、替代验证与残余风险。涉及 UI 的改动须有真实界面验证（真实浏览器或仿真站点）或说明限制。

### 4.3 问答记录模板（`docs/qa/why-描述.md`）

```markdown
# 为什么……

> **记录日期**：YYYY-MM-DD
> **来源**：用户反馈 / 实测排查 / 代码审计
> **关联变更文档**：[`NN-标题.md`](../changes/<主题>/NN-标题.md)
> **状态**：✅ 已有结论 / ⚠️ 待确认

## 问题
（原始问题或用户原话）

## 简短回答
（一两句可直接复用的结论）

## 根因与证据
（分层根因、实测数字、代码/命令证据）

## 结论与后续
（现状、仍未解决的部分、相关文档）
```

### 4.4 ADR 模板

见 [`docs/decisions/README.md`](../decisions/README.md)「写法约定」：背景、决策、后果（含代价与缺口）、备选方案与否决理由、关联；定稿后不改正文，后续变化新建后继 ADR。

## 5. 索引与链接要求（门禁强制）

1. **根目录不扁平**：`docs/` 直接子文件只允许 `README.md`；所有文档进入分类目录。
2. **目录必有 README**：`docs/` 下每个目录（含嵌套）都必须有 `README.md`。
3. **本目录全索引**：本目录除 `README.md` 外的每个 `.md` 文件，文件名必须出现在本目录 `README.md` 中（链接或反引号均可）。
4. **子目录上索引**：每个子目录的 `README.md` 必须在父目录 `README.md` 中被提及（如父 README 中出现 `changes/README.md` 或 `stage/README.md` 字样，通常写成 Markdown 链接）。
5. **链接有效**：`docs/**` 中所有相对 `.md` 链接指向的文件必须存在；移动文件后按新位置重算相对路径。
6. **编号按层级自主维护**：`docs/changes/` 的主题目录 `NN-主题名` 序号在 changes 层唯一且从 `01` 连续；编号文档 `NN-*.md` 只允许直接位于 `docs/changes/<主题目录>/` 下，且在每个主题目录内从 `01` 连续、不重复；`changes/` 之外禁止任何数字序号前缀（纯语义文件名）。
7. **反向同步**：新增/改名/移动文档时，同步其所在目录 `README.md`；新增分类目录时同步 `docs/README.md` §1/§2 与 `docs/changes/README.md` §1。
8. **根目录入口引用**：`AGENTS.md`、`ARCHITECTURE.md`、`PRODUCT.md`、`DESIGN.md`、`README.md`、`CHANGELOG.md` 引用的 `docs/` 路径变化时同步更新（当前有效文档改路径；历史 `CHANGELOG.md` 仅改 markdown 链接目标）。
9. **层级自治**：每一级目录 `README.md` 或架构文档只写**本级直接内容**与对子级的约定/入口，不展开或复制子级清单、规则与细则；子级内容由子级 `README.md`、域声明卡（`docs/modules/`）或架构细则文档（`docs/architecture/`）自行维护。新增内容放到对应层级，父级只补约定与链接，不得向上堆积。

## 6. 不可变档案规则

- `docs/changes/` 已执行文档与 `docs/decisions/` 已采纳 ADR：**正文不回改**，保留当时的路径、计数、失败与状态语境。
- 后续变化新建后继文档并在两份文档头部标注「替代文档 / 替代关系」；旧文档可追加「后继说明」指针但不重写原结论。
- 目录迁移只修相对链接（链接目标）、目录/文件名与标题行首旧编号前缀，不因搬运回改历史正文中的裸路径、代码块或事实结论。
- 根目录 `README.md`、`CHANGELOG.md`、`AGENTS.md`、`PRODUCT.md`、`DESIGN.md`、`GREASYFORK.md` 与 `dev-sandbox/README.md` 属于仓库入口/平台约定文件，保留在根目录（见变更文档 [`01-module-docs-migration.md`](../changes/13-docs-governance/01-module-docs-migration.md) 的范围例外）。

## 7. 验证

写完/迁移文档后运行：

```bash
bun run check:docs    # check-doc-catalog + check-doc-links
```

- 纯文档改动不递增 `userscript.version`（`AGENTS.md` §4）。
- 涉及 `src/` 时另按 `AGENTS.md` §4/§5 与 §6 验证门禁执行。
- 可用 `git diff --check` 检查空白错误。

## 8. 常见错误

| 错误 | 后果 | 正确做法 |
| :--- | :--- | :--- |
| 在 `docs/` 根直接新增 `NN-xxx.md` | 门禁失败；扁平化回退 | 放入 `docs/changes/<主题>/` |
| 跨主题目录继续累计全局编号 | 违反「每层自主维护一套序号」，门禁失败（编号不连续/变化） | 每个主题目录各自从 `01` 起独立编号 |
| 在非 changes 目录给文件加数字前缀 | 违反无序号规则，门禁失败 | 使用纯语义化文件名 |
| 新增文档没写进目录 `README.md` | 门禁失败；找不到 | 更新本目录 `README.md` 表格 |
| 新建主题目录没建 `README.md` 或没在父 README 引用 | 门禁失败 | 建 README 并在 `changes/README.md` §1 加行 |
| 移动文件只改文件名/位置没重算链接 | 门禁失败 | 修正相对链接（`check:docs` 会查） |
| 直接改写旧变更文档结论 | 历史失真 | 新建后继文档并标注替代关系 |
| 问答只留在对话里不落盘 | 经验丢失 | 写入 `docs/qa/why-*.md` 并在 `qa/README.md` 索引 |
