# JavDB Power Tools 文档中心

> `docs/` 总入口：只负责本目录（`docs/` 顶层）的结构与分类目录索引；每个分类目录的文档清单、下级结构与规范由该目录自己的 `README.md` 负责。
> 根目录入口：[`../AGENTS.md`](../AGENTS.md)（执行规则）、[`../ARCHITECTURE.md`](../ARCHITECTURE.md)（架构现状）、[`../PRODUCT.md`](../PRODUCT.md) / [`../DESIGN.md`](../DESIGN.md)（产品与视觉）、[`../CHANGELOG.md`](../CHANGELOG.md)（更新日志）。
> 门禁：`bun run check:docs`。

## 1. 目录地图（docs/ 本级）

`docs/` 根目录只保留本 README 与下列分类目录；各目录内部结构见其 `README.md`。

```text
docs/
├── README.md        # 本文件：docs/ 顶层目录索引与结构约束
├── guides/          # 文档写作规范、流程与模板
├── qa/              # 问题与回答档案（一问一篇）
├── changes/         # 历史变更档案（阶段文档与逐次变更记录）
├── reference/       # 当前参考事实（宿主站点样式/结构、插件清单等）
├── architecture/    # 架构治理台账（变更场景模拟、技术债等）
├── decisions/       # 不可变架构决策（ADR）
└── modules/         # 插件域声明卡
```

## 2. 分类目录索引

| 目录 | 入口 | 职责 | 维护方式 |
| :--- | :--- | :--- | :--- |
| `guides/` | [`guides/README.md`](guides/README.md) | 文档写作规范、流程与模板 | 当前规范，随流程更新 |
| `qa/` | [`qa/README.md`](qa/README.md) | 问题与回答档案（排障、根因、经验） | 持续追加 |
| `changes/` | [`changes/README.md`](changes/README.md) | 历史变更档案（不可变正文，按主题与目录序号归档） | 新增变更时追加 |
| `reference/` | [`reference/README.md`](reference/README.md) | 当前有效的参考事实（站点事实、插件与模块清单） | 随代码/站点更新 |
| `architecture/` | [`architecture/README.md`](architecture/README.md) | 架构细则与治理台账（跨域流程、专项机制、变更模拟、技术债） | 随架构与治理更新 |
| `decisions/` | [`decisions/README.md`](decisions/README.md) | 不可变架构决策（ADR） | 新决策追加，旧决策不改 |
| `modules/` | [`modules/README.md`](modules/README.md) | 有内部结构插件域的声明卡 | 随域结构更新 |

## 3. 阅读顺序

1. [`../AGENTS.md`](../AGENTS.md)（执行规则）→ [`../ARCHITECTURE.md`](../ARCHITECTURE.md)（架构现状）→ 本文件。
2. 写/改文档前：先读 [`guides/README.md`](guides/README.md)。
3. 按 §2 进入任务相关目录的 `README.md`，再按该目录索引打开具体文档。

## 4. 文档规范与同步要求

- **完整规范**（新文档放哪、命名与编号、模板、索引与链接、变更/问答/ADR 留档、不可变档案规则、门禁项）见 [`guides/README.md`](guides/README.md) 所索引的写作规范；本文件不重复。
- **顶层结构**：`docs/` 根目录只允许 `README.md` 与分类目录（不扁平）；新增分类目录必须建立自己的 `README.md` 并同步更新本文件 §1、§2。
- **层级自治**：各分类目录自行维护本目录 `README.md` 与下级内容；本文件不展开子目录内容。
- **强制同步**（细则见写作规范）：修改 `src/` 必须同步写变更文档并更新索引；增删插件/模块须同步清单与计数；历史档案正文不回改。违反视为未完成。

## 5. 验证与门禁

```bash
bun run check:docs    # check-doc-catalog + check-doc-links
```

- `check-doc-links`：`docs/**` 相对链接有效；`docs/` 根不扁平；每个目录有 `README.md`，目录内文件在其 README 中被提及、子目录 README 在父 README 中被提及；编号按层级自主维护（`changes/` 主题目录 `NN-主题名` 在 `changes/` 层唯一连续；编号文档只位于 `docs/changes/<主题目录>/` 内且目录内唯一连续；`changes/` 外无数字序号）。
- `check-doc-catalog`：校验插件与共享基座清单同代码事实一致（清单入口见 [`reference/README.md`](reference/README.md)）。

## 6. 相关入口

- 根目录说明：[`../README.md`](../README.md) · 更新日志：[`../CHANGELOG.md`](../CHANGELOG.md)
- 文档写作规范与模板：[`guides/README.md`](guides/README.md)
- 历史变更档案：[`changes/README.md`](changes/README.md)
- 问题与回答档案：[`qa/README.md`](qa/README.md)
- Agent 执行规则：[`../AGENTS.md`](../AGENTS.md) · 架构现状：[`../ARCHITECTURE.md`](../ARCHITECTURE.md)
