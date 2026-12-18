# 架构文档（docs/architecture）

> 根级架构地图 [`ARCHITECTURE.md`](../../ARCHITECTURE.md) 只写顶层结构、分层与跨域约定；本目录承载它委托的**跨域流程/专项机制细则**，以及架构治理台账（变更场景模拟、技术债）。各文档自管细节，根文档不复制。
> 上级入口：[`../README.md`](../README.md)（docs 文档中心）
> 相关入口：域级细节见 [`../modules/README.md`](../modules/README.md)、[`../reference/README.md`](../reference/README.md)；执行规则见 [`../../AGENTS.md`](../../AGENTS.md)；文档写作规范见 [`../guides/README.md`](../guides/README.md)。

## 1. 文档清单

| 文档 | 类型 | 内容概览 |
| :--- | :--- | :--- |
| [`list-and-filter-flow.md`](list-and-filter-flow.md) | 架构细则（跨域流程） | 首页每周推荐浮层、四栏筛选协同、状态标签索引与 `FILTER_BAR_PRIORITY` / `filter-shell` |
| [`batch-lists-flow.md`](batch-lists-flow.md) | 架构细则（跨域流程） | 列表批量选择、清单/评价预写执行、恢复与窗口单例、网络锁与意图保护 |
| [`missav-cross-site-flow.md`](missav-cross-site-flow.md) | 架构细则（跨域流程） | 清单快照跨站发布、MissAV 原生收藏镜像与卡片元数据、同番号折叠与状态徽标 |
| [`setting-dialog.md`](setting-dialog.md) | 架构细则（专项机制） | 设置弹窗布局与侧栏面板、快捷键页、打开/切换/新增面板约定与 Shoelace 基线 |
| [`change-simulations.md`](change-simulations.md) | 架构（验证） | 规范 7.1 六类变更场景模拟（规则/用例/技术/数据结构/UI/新功能）与必要变更占比 |
| [`tech-debt.md`](tech-debt.md) | 架构（债务） | 技术债登记：位置、风险、移除条件与负责人（唯一登记处） |
| [`storage-io-optimization-plan.md`](storage-io-optimization-plan.md) | 架构（规划 · 已执行） | 存储 IO 与启动性能优化分阶段方案及 v2.20.0 实施结果：PersistentData 懒加载、translate 按需、car_list 分桶、VLT/GM 残余与测量 |

## 2. 阅读顺序

1. 先读 [`ARCHITECTURE.md`](../../ARCHITECTURE.md) 了解顶层结构、分层、依赖规则、一致性模型与验证方式。
2. 按需读取本目录的跨域流程/专项机制细则。
3. 需要域内文件清单、公开契约与协作边时查 [`../modules/README.md`](../modules/README.md)；不可变决策见 [`../decisions/README.md`](../decisions/README.md)。

## 3. 相关入口

- 插件与共享基座清单：[`../reference/README.md`](../reference/README.md)
- 架构决策记录：[`../decisions/README.md`](../decisions/README.md)
- 模块声明卡：[`../modules/README.md`](../modules/README.md)
- Agent 执行规则：[`../../AGENTS.md`](../../AGENTS.md)
