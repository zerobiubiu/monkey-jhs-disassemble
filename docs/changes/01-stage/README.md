# 变更档案 · 阶段综述

> **分类**：历史变更档案（不可变正文）
> **目录序号**：01（`changes/` 层一套序号） · **文档序号**：本目录 `01`–`11`（本目录自主维护，共 11 篇）
> **主题**：上游 doc/01–242 融合的阶段文档
> **上级索引**：[changes/README.md](../README.md)；写作与新增流程见 [guides/writing-docs.md](../../guides/writing-docs.md)

## 文档清单

| 文档 | 类型 | 阶段 / 编号 | 内容概览 |
| :--- | :--- | :--- | :--- |
| [`01-refactor-and-components.md`](01-refactor-and-components.md) | 阶段 | 重构与组件化（doc/01–24） | 重构总计划、CSS 提取、插件外置、HTML→组件、jsxToString/TSX 迁移、库 ESM 迁移 |
| [`02-script-integration-and-cleanup.md`](02-script-integration-and-cleanup.md) | 阶段 | 独立脚本集成与清理（doc/25–48） | 13 个独立油猴脚本集成模式、死代码清理、FC2 恢复、terser、大型合并集成（VLT/跨站同步） |
| [`03-features-and-fixes.md`](03-features-and-fixes.md) | 阶段 | 功能迭代与修复（doc/49–75） | MissAV 快速复制、发布准备、自动收藏三连、新增清单五连修、清单同步重写、自动备份、评分缓存、UI 美化 |
| [`04-upgrade-and-cleanup.md`](04-upgrade-and-cleanup.md) | 阶段 | 升级对照与功能清理（doc/76–98） | 3.3.6.027 升级（批次 A–D）、CoverButton 删撤链、ESC 六次迭代、功能移除与恢复 |
| [`05-list-preload-and-history.md`](05-list-preload-and-history.md) | 阶段 | 列表增强与预加载（doc/99–117） | 「加载全部」按钮、排序丢失连环修复、预加载徽标/筛选栏/面板、访问记录插件、缓存备份 |
| [`06-waterfall-and-list-sync.md`](06-waterfall-and-list-sync.md) | 阶段 | 瀑布流与清单同步（doc/118–129） | 瀑布流加载模式演进、快捷设置、等待更新联动、服务端/本地关联分叉根治、列表面板改版 |
| [`07-architecture-and-tooling.md`](07-architecture-and-tooling.md) | 阶段 | 架构审计与工具链（doc/130–148） | 六维度审计、PluginMap 注册表、类型安全、数据迁移版本化、安全加固、Runtime V2、ESLint/Stylelint |
| [`08-consistency-and-atomization.md`](08-consistency-and-atomization.md) | 阶段 | 一致性治理与原子化（doc/149–179） | 工程约定固化（§9/§10/§11 由来）、测试基建、HTML→TSX 提取、大文件拆分、Wave1–4、收敛验证 |
| [`09-reuse-and-cross-site-sync.md`](09-reuse-and-cross-site-sync.md) | 阶段 | 复用收敛与跨站同步（doc/180–199） | CSS 复用、pageTypes 门控修复、XSS 加固、跨站同步协议演进（187→195）、共享基础设施 |
| [`10-list-management.md`](10-list-management.md) | 阶段 | 清单功能深化（doc/200–217） | 清单序号合并、编号整理压实（期0–期2）、清单管理器、收藏双向同步、Git 备份通道 |
| [`11-missav-and-finale.md`](11-missav-and-finale.md) | 阶段 | MissAV 专区与收尾（doc/218–242） | MissAV 专区功能（瀑布流/筛选/预览弹窗）、评价状态自动校验、CDN @require 反转、依赖升级 |

## 维护约定

- 本目录文档为已执行变更档案：正文不回改，后续变化新建后继文档并标注替代关系；仅修复相对链接。
- 本目录新增文档序号取本目录当前最大序号 + 1（仅本目录内连续，不跨主题目录累计编号）；同时更新本目录清单与 [`changes/README.md`](../README.md)。
- 相关问答与排障记录见 [`qa/README.md`](../../qa/README.md)。
