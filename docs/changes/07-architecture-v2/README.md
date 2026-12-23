# 变更档案 · v2.0 架构与运行时

> **分类**：历史变更档案（不可变正文）
> **目录序号**：07（`changes/` 层一套序号） · **文档序号**：本目录 `01`–`07`（本目录自主维护，共 7 篇）
> **主题**：v2.0 架构重构、快捷键、设置页与运行时性能（v2.0.0–v2.7.4；v2.22.3）
> **上级索引**：[changes/README.md](../README.md)；写作与新增流程见 [guides/writing-docs.md](../../guides/writing-docs.md)

## 文档清单

| 文档 | 类型 | 版本 / 阶段 | 内容概览 |
| :--- | :--- | :--- | :--- |
| [`01-architecture-refactor-unified-spec.md`](01-architecture-refactor-unified-spec.md) | 变更 | v2.0.0–2.0.1 | 按统一规范重构（P0–P8）：kernel/platform 二分、8 个别名改写 1393 处 import、main.tsx 443→71、9 域契约化、vlt 环端口反转、R4/R5/R7/R8 清零、门禁与负例矩阵、仿真站点端到端冒烟、96 文件/1073 用例；§7 为 v2.0.1 遗留收敛 |
| — | 🚫 已删除 | 原 85 | 已并入 [`01-architecture-refactor-unified-spec.md`](01-architecture-refactor-unified-spec.md) §7（原文件仅在 git 历史），见 [`changes/README.md`](../README.md) §3 |
| [`02-shortcut-settings-panel.md`](02-shortcut-settings-panel.md) | 变更 | v2.1.0–2.7.1 | 新增可配置快捷键系统：平台层键位规范化 + 单一全局分发器、动作目录、设置「快捷键」管理页（录制改键/清除/恢复默认/冲突提示）；详情页收藏/已看/屏蔽/清单搜索/预告片、列表页翻页与回顶、批量选择栏请求列表/全选（Ctrl+A）/反选（Ctrl+I）/清空、选中后浮条收藏（Alt+Q）/已看/屏蔽（复用详情页键）、评分 1–5 星（Alt+1…Alt+5）与评价清单（Tab）、设置与日志开关；方向键翻页收敛到统一分发（KeyPageTurningPlugin 只保留动作实现）；管理页为顶部工具栏（摘要/筛选/全部默认）+ 四分组 + 评分矩阵与六态反馈；端到端 76 项（快捷键相关）通过 |
| [`03-settings-page-redesign.md`](03-settings-page-redesign.md) | 变更 | v2.6.0–2.6.3 | 按快捷键页标准统一设置页：196px 三组无 emoji 侧栏、卡片分区、左文右控表单行、`setting-content` 容器查询（≤560px 单列）、控件 34px；默认键收藏 `Alt+Q`、评分 `Alt+1…Alt+5`；新增结构测试 3 例与默认跟随单测 3 例（101 文件 / 1108 用例），端到端 8 页面 / 82 项（侧栏分组、无 emoji、卡片、单列/两列、无溢出） |
| [`04-settings-icon-cache-cleanup.md`](04-settings-icon-cache-cleanup.md) | 变更 | v2.7.2 | 设置页可见 emoji 清理（按钮/缓存项/诊断/操作同步）、`SettingSection.icon` 字段删除、缓存卡 1px/6px 统一与 `.cache-grid` 窄容器单列；e2e 新增 4 项（89） |
| [`05-performance-runtime-hotspots.md`](05-performance-runtime-hotspots.md) | 变更 | v2.7.3 | 真实站点全量性能取证后的四处治理：AutoPage 滚动改 rAF 合并 + IntersectionObserver（120 帧 119 次强制 rect → 0）、预加载失败不重试（20s → 2s）、缓存单条增量写与徽标 characterData 更新（追加记录 1075 → 795）、`getCarList` 深拷贝改数组浅拷贝（2 万条冷读 10.7 → 5.6ms、heap 59.1 → 25.5MB）；含已证伪假设与限制（清单详情页 O(n²) 未验证） |
| [`06-batch-rating-nonblocking.md`](06-batch-rating-nonblocking.md) | 变更 | v2.7.4 | 批量已读/收藏改为本地优先：本地 car_list 写入后立即 toast，账本登记后台化，不再 await 跨标签页评价锁；op-sync 新增 `withOpSyncBatch` 批内合并落盘（账本写 40+ → 2 次），修复批内回读覆盖；实测 40 项收藏 toast 26ms；含持久化窗口与未改入口说明 |
| [`07-shortcut-hook-priority-and-load-all-mount.md`](07-shortcut-hook-priority-and-load-all-mount.md) | 变更 | v2.22.3 | 快捷键改 `run-at: document-start` + `early-shortcuts.ts` 早注抢占、代理沙箱与主世界 `EventTarget.prototype.addEventListener` 拦截已消费 `keydown`/`keyup`、O(1) 预编译索引与 Shadow DOM `composedPath` 目标判断；「加载全部」改为经 `ensureSideBarContainer` 原生挂载进左侧栏，删除左下角浮层/轮询停靠/`.is-docked` 与错误 `order: -1` |

## 维护约定

- 本目录文档为已执行变更档案：正文不回改，后续变化新建后继文档并标注替代关系；仅修复相对链接。
- 本目录新增文档序号取本目录当前最大序号 + 1（仅本目录内连续，不跨主题目录累计编号）；同时更新本目录清单与 [`changes/README.md`](../README.md)。
- 相关问答与排障记录见 [`qa/README.md`](../../qa/README.md)。
