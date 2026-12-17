# 架构决策记录（ADR）索引

> 本目录收录**不可变**架构决策：一次决策一份文件，定稿后不重写；后续变化新建后继 ADR 并标注替代关系。
> 类型：🧭 架构决策；状态：已采纳 / 已废弃（替代文档见「后续修正」）。
> **命名**：本目录文档不使用数字序号，文件名即语义化纯名称（如 `contract-and-cycle.md`）。

## 文档清单

| 文档 | 标题 | 状态 | 影响范围 | 关联 |
| :--- | :--- | :--- | :--- | :--- |
| [`full-l3-dev-frame.md`](full-l3-dev-frame.md) | 全域 L3 分级与本项目的一致性缺口 | 已采纳（2026-12-05） | 全仓库分级、原子化要求、文档与门禁 | [架构现状](../../ARCHITECTURE.md) |
| [`contract-and-cycle.md`](contract-and-cycle.md) | 跨域契约化与运行时环破解 | 已采纳（2026-12-05） | `src/plugins/**`、`src/kernel`、`src/platform`、边界白名单 | [技术债](../architecture/tech-debt.md) |
| [`module-declarations-in-docs.md`](module-declarations-in-docs.md) | 模块声明卡统一放 docs/modules | 已采纳（2026-12-14） | `docs/modules/**`、`src/plugins/**` 文档位置 | [模块索引](../modules/README.md) |

### 历史编号对照（旧引用定位用）

早期文档曾用 `ADR-0001` / `ADR-0002` / `ADR-0003` 指代三份决策；去掉序号后的对应关系：

| 旧称呼 | 当前文档 |
| :--- | :--- |
| `ADR-0001` / `0001-full-l3-dev-frame.md` | [`full-l3-dev-frame.md`](full-l3-dev-frame.md) |
| `ADR-0002` / `0002-contract-and-cycle.md` | [`contract-and-cycle.md`](contract-and-cycle.md) |
| `ADR-0003` / `0003-module-declarations-in-docs.md` | [`module-declarations-in-docs.md`](module-declarations-in-docs.md) |

## 阅读顺序

1. `full-l3-dev-frame.md`：为什么整体按 L3 治理、哪些一致性缺口不可消除（GM 无事务、无唯一约束、站点写不可回滚）。
2. `contract-and-cycle.md`：跨域契约入口、共享件下沉、vlt 端口反转的决策过程与度量变化（§5 含 P1 遗留收敛）。
3. `module-declarations-in-docs.md`：模块声明卡迁入 `docs/modules/`，替代 `full-l3-dev-frame.md` 中“MODULE.md 放模块根目录”的文档位置约定。

## 相关代码 / 配置

- 边界白名单：[`arch/boundary-whitelist.json`](../../arch/boundary-whitelist.json)
- 门禁实现：[`scripts/check-arch.ts`](../../scripts/check-arch.ts)、[`.dependency-cruiser.mjs`](../../.dependency-cruiser.mjs)
- 负例矩阵：[`tests/arch-gate-negative.test.ts`](../../tests/arch-gate-negative.test.ts)

## 写法约定

- 文件名使用纯语义化 kebab-case 名称，**不使用数字序号**；由标题区分（索引在本文件列出全部文档）。
- 必备章节：背景、决策、后果（含代价与缺口）、备选方案与否决理由、关联。
- 不修改既有 ADR 的决策正文；补充信息以「后续收敛 / 修正」小节追加，或新建后继文档（在旧文档末尾追加指向后继的指针）。
