# 架构文档（分类索引）

> 当前有效的系统架构主文档见根目录 [`ARCHITECTURE.md`](../../ARCHITECTURE.md)（项目概述、目录与分层、运行时核心机制、关键业务上下文、依赖与一致性模型、构建配置与门禁）。
> 本目录只保留架构治理的验证与债务台账，不重复维护架构正文。
> agent 执行规则（Git、版本、验证、文档同步、代码风格、结构门禁）见 [`AGENTS.md`](../../AGENTS.md)；文档索引、规范与要求见 [`docs/README.md`](../README.md)。

## 1. 文档清单

| 文档 | 类型 | 内容概览 |
| :--- | :--- | :--- |
| [`change-simulations.md`](change-simulations.md) | 架构（验证） | 规范 7.1 六类变更场景模拟（规则/用例/技术/数据结构/UI/新功能）与必要变更占比 |
| [`tech-debt.md`](tech-debt.md) | 架构（债务） | 技术债登记：位置、风险、移除条件与负责人（唯一登记处） |

## 2. 阅读顺序

1. 先读 [`ARCHITECTURE.md`](../../ARCHITECTURE.md) 了解分级、物理结构、上下文、依赖规则、一致性模型与验证方式。
2. 按需阅读本目录的变更场景模拟与技术债台账。
3. 不可变架构决策见 [`../decisions/README.md`](../decisions/README.md)；模块声明卡见 [`../modules/README.md`](../modules/README.md)。

## 3. 相关入口

- 插件与共享基座清单：[`../plugin-catalog.md`](../plugin-catalog.md)
- 架构决策记录：[`../decisions/README.md`](../decisions/README.md)
- 模块声明卡：[`../modules/README.md`](../modules/README.md)
- Agent 执行规则：[`../../AGENTS.md`](../../AGENTS.md)
