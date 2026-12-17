# 层级自治全量文档审计与根 README 去重

> **文档类型**：变更记录 / 文档治理
> **文档状态**：✅ 已执行
> **影响范围**：`README.md`、`ARCHITECTURE.md`、`docs/changes/README.md` 与 5 个主题目录 README、`docs/architecture/README.md`、`docs/modules/README.md`、`docs/reference/README.md`
> **前置文档**：[`05-architecture-layer-autonomy.md`](05-architecture-layer-autonomy.md)
> **替代文档**：无
> **生效版本**：无程序版本变更（纯文档治理）

## 1. 背景

用户要求排查所有文档是否都遵循上一轮确立的「层级自治」原则（本级只直观/管理本级内容，父级定约定，子级自管），并修正不符合项。

## 2. 排查结论

| 位置 | 违反点 | 处理 |
| :--- | :--- | :--- |
| 根 `README.md` | `🔧 技术架构` 大段重复 `ARCHITECTURE.md`（插件系统 API、跨站同步 ASCII 数据流、共享基础设施）；`目录结构` 展开 `src/` 子目录；`文档` 展开 `docs/` 各子目录及编号规则 | 技术架构/目录/文档改一句话入口指向 `ARCHITECTURE.md` / `docs/README.md`；跨站同步图迁入 `docs/architecture/missav-cross-site-flow.md`；同步修正支持站点的插件计数（JavDB 41 / MissAV 6） |
| `docs/changes/README.md` | §2「按主题快速定位」列举子级代表文档；§3「替代与废弃关系」用深链表格列出各主题目录内的单个文档 | 删除两表；§2 改为「按 §1 主题进入各目录 README」的指引；替代/废弃说明下沉到所涉主题目录 README；后续章节重排为 §3/§4 |
| 主题目录 `README.md`（03/05/06/08/11） | 原先替代/废弃关系集中在父级，子级 README 未自管 | 各目录新增 `## 替代与废弃说明` 小节，记录本目录被替代/部分更新文档 |
| `ARCHITECTURE.md` | §2.2 platform 行与 §3.3 仍罗列子级子目录/模块清单摘要 | 删去枚举，改为层级职责 + 指向 `docs/reference/README.md` / `plugin-catalog.md` |
| `docs/architecture/README.md` | 相关入口直连相邻分类的叶子文件（`plugin-catalog.md`、`writing-docs.md`） | 改为相邻分类 `README.md` 入口 |
| `docs/modules/README.md`、`docs/reference/README.md` | 头部/相关入口/阅读顺序存在跨分类深链；`changes/13-docs-governance/...`、两篇 changes 叶子文档 | 改为指向对应分类 `README.md` 并注明子项 |
| 各 README 的同级文档表 / 历史变更文档 | 同级清单、历史记录、`legacy-number-index.md` 映射目录等 | **保留**：属于本级/职责本身，符合层级自治 |

审查范围：根目录入口文档（README/ARCHITECTURE/AGENTS/PRODUCT/DESIGN）、`docs/README.md`、全部 21 个分类/主题 README、`docs/architecture/*`、`docs/reference/*`、`docs/guides/*`、`docs/qa/README.md`、`docs/decisions/README.md`、`docs/modules/README.md`。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `README.md` | 删除技术架构明细/目录树/文档分类展开，改为入口指针；支持站点计数 39/5 → 41/6 |
| `ARCHITECTURE.md` | §2.2 platform 行、§3.3 kernel/platform 去子级枚举 |
| `docs/architecture/missav-cross-site-flow.md` | 新增「跨站状态同步数据流」ASCII 图（自根 README 迁入） |
| `docs/changes/README.md` | 删除 §2 主题速查与 §3 深链替代表；§2 改为查找指引；§3/§4 顺延；示例序号去硬编码 |
| `docs/changes/{03-preload-batch,05-audit-backup-recommend,06-filter-stack-audit,08-ui-redesign,11-load-all-perf}/README.md` | 新增「替代与废弃说明」 |
| `docs/architecture/README.md` | 相邻分类入口改为目录 README |
| `docs/modules/README.md`、`docs/reference/README.md` | 跨分类/跨级深链改为目录级入口（保留子项名称说明） |
| `docs/changes/13-docs-governance/README.md`、`docs/changes/README.md` | 收录本记录（13 目录 6 篇，序号 01–06） |

## 4. 执行验证记录

### 执行环境

2026-12-17，Windows，Bun 1.4.5；纯文档治理，无运行时代码改动，不递增版本。

### 验证命令与结果

| 命令 | 实际输出 | 结论 |
| :--- | :--- | :--- |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 98 core files)`；`check-doc-links: OK (233 个文档链接有效; 22 个目录 README 齐备; 14 个主题目录 / 163 个编号文档按层级编号并已入索引)` | 通过 |
| `bun run check:structure` | `check-structure: OK (493 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| `bun run check:version` | `check-version-sync: OK (userscript 2.19.6 = package.json 2.19.6)` | 通过（纯文档，版本未变） |
| 根目录链接核对 | 6 个根目录入口文档共 59 条相对链接全部有效 | 通过 |
| `git diff --check` | 退出码 0（仅既有 CRLF 换行提示） | 通过 |
| 体量变化 | 根 `README.md` 213 行 / 13.1KB → 152 行 / 9.3KB；`docs/changes/README.md` 79 行 → 54 行 | 父级去重完成 |

### 验证结论与已知限制

- 迁移保持信息不丢：根 README 的跨站同步数据流图迁入 `docs/architecture/missav-cross-site-flow.md`；替代/废弃说明完整迁入对应主题目录 README。
- 保留的跨级链接为「具体参考指针」（如规则文档、历史迁移记录、代码配置），不作为父子目录索引使用。
- 未运行产品测试：仅文档改动；已用 check:docs、根目录链接核对与结构/版本门禁覆盖。

## 5. 后续验证建议

1. 新增文档/READY 时保持「本级只列本级直接内容 + 子目录入口」，细则放子级 README/文档。
2. 每次文档改动后运行 `bun run check:docs`。
