# 变更档案 · 筛选栈与全量审计

> **分类**：历史变更档案（不可变正文）
> **目录序号**：06（`changes/` 层一套序号） · **文档序号**：本目录 `01`–`13`（本目录自主维护，共 13 篇）
> **主题**：筛选栈、MissAV 专区与全量审计修复（v1.51.0–v1.53.8）
> **上级索引**：[changes/README.md](../README.md)；写作与新增流程见 [guides/writing-docs.md](../../guides/writing-docs.md)

## 文档清单

| 文档 | 类型 | 版本 / 阶段 | 内容概览 |
| :--- | :--- | :--- | :--- |
| [`01-filter-interaction-and-always-on-vlt-sync.md`](01-filter-interaction-and-always-on-vlt-sync.md) | 变更 | v1.51.0 | 移除清单筛选模式下拉与自动刷新开关；新增四栏共享三态筛选引擎（左键包含/右键排除/四栏独立双击单选/空白区双击全清）；按永久实时同步重构清单同步去重、合批刷新与 `AbortSignal` 生命周期 |
| [`02-filter-stack-layout-refinement.md`](02-filter-stack-layout-refinement.md) | ⚠️ 部分更新 | 布局原则（无框透贴 / subgrid / 暗色 / 窄屏）仍有效；「四栏各占一行」的行结构由 `92-ui-redesign-shoelace-rating-filters-and-sandbox.md` 更新为三栏同行紧凑行 | undefined |
| [`03-filter-stack-frameless-canvas.md`](03-filter-stack-frameless-canvas.md) | ⚠️ 部分更新 | 无框画布与列对齐结论仍有效；行结构变更同 `92`（紧凑行取代表达） | undefined |
| [`04-missav-filter-sync-and-nord-layout.md`](04-missav-filter-sync-and-nord-layout.md) | 变更 | v1.52.0 | MissAV 状态筛选同步 JavDB 三态交互（左键包含/右键排除/左右键双击单选/空白区双击全清/零计数保活/键盘无障碍），并按 Nord 暗色无背板风格升级布局与窄屏触控适配 |
| [`05-missav-vlt-lists-and-native-saved.md`](05-missav-vlt-lists-and-native-saved.md) | 变更 | v1.53.0 | MissAV 跨站同步并独立区展示 JavDB 归属清单（不盖封面）+ 识别同步 MissAV 原生收藏状态（支持 `/saved` 同源分页、详情页与 iframe 预览弹窗实时联动）+ 顶部三栏无框筛选栈（状态 / MissAV / 清单交集） |
| [`06-filter-live-sync-and-status-list-linkage.md`](06-filter-live-sync-and-status-list-linkage.md) | 变更 | v1.53.1 | 筛选状态在内容更新时保活（零计数选中芯片保留）、状态栏刷新触发面补全（标签移除/`data-hide`/跨页 `car_list`）、预加载计数随他栏重算、`filterMovieList` 显隐改走交集裁决；`getCar` 去整表深拷贝、已读移出清单去 3 秒空等、自动收藏事件兜底与「想看/已看」基线重取 |
| [`07-list-panel-pending-state.md`](07-list-panel-pending-state.md) | 变更 | v1.53.4 | 详情页清单面板加入/移除期间的中间态（保持操作前勾选态 + 勾选框降权 + 旋转小圈「处理中…」）与结束回执（已加入/已移除/未生效，短时显示且面板重建后保留） |
| [`08-visit-history-mirror-refresh.md`](08-visit-history-mirror-refresh.md) | 变更 | v1.53.4 | 访问记录单条写入 + 后端回读（hover/pageshow）；容器走注册表 + 事件委托；结尾斜杠等价匹配，修复「访问过却无记录」 |
| [`09-review-conflict-status-buttons.md`](09-review-conflict-status-buttons.md) | 变更 | v1.53.5 | 评价状态冲突弹窗改为直接点选状态：按钮显示状态本身 + 来源小标签 + 状态色条，移除对照行与「使用脚本记录/使用网站数据」文案；三路契约与同步行为不变 |
| [`10-fc2-mobile-api-auth.md`](10-fc2-mobile-api-auth.md) | 变更 | v1.53.6 | FC2 弹窗「账号未登录」红色提示根因（移动端 API 与网页登录两套体系）与修复：有令牌时附带 Bearer、共享登录弹窗、弹窗内登录提示原地重试；热播评分不再红窗刷屏 |
| [`11-uiux-implicit-bug-audit.md`](11-uiux-implicit-bug-audit.md) | 审计 | v1.53.6 快照 | 13 组全量深读（478 文件 / 68,310 行）：P1 25（去重 22）/ P2 172 / P3 423；含 P1 全表与代码复核、8 类系统性模式、7 个互不相交修复批次建议、13 组完整报告逐字附录 |
| [`12-audit-fix-batch-1.md`](12-audit-fix-batch-1.md) | 变更 | v1.53.7 | 按 doc/81 修复第一批：22 条 P1 全部 + 行为类 P2/P3（路由迁移、生命周期、存储/修订号、结算/编辑、跨站/瀑布流、对比度/无障碍）；含 3 组独立回归复检与 2 个 P1 回归的修复记录；剩余 P2/P3 保留清单与后续验证建议 |
| [`13-fc2-normal-video-test.md`](13-fc2-normal-video-test.md) | 变更 | v1.53.8 | FC2 常规化特殊测试版：站点已放开 FC2 详情页权限，删除列表/瀑布流卡片点击的 FC2 分流（封面走常规 iframe 详情弹窗/新标签，标题委托整体移除恢复原生导航）；Fc2Plugin 与访问记录/collection_codes 入口保留待实机验证后评估清理 |

## 替代与废弃说明

- [`02-filter-stack-layout-refinement.md`](02-filter-stack-layout-refinement.md)（部分更新）：布局原则仍有效；「四栏各占一行」由 [`../08-ui-redesign/02-ui-redesign-shoelace-rating-filters-and-sandbox.md`](../08-ui-redesign/02-ui-redesign-shoelace-rating-filters-and-sandbox.md) 更新为三栏同行紧凑行。
- [`03-filter-stack-frameless-canvas.md`](03-filter-stack-frameless-canvas.md)（部分更新）：无框画布与列对齐结论仍有效；行结构变更同 `08-ui-redesign/02`。

## 维护约定

- 本目录文档为已执行变更档案：正文不回改，后续变化新建后继文档并标注替代关系；仅修复相对链接。
- 本目录新增文档序号取本目录当前最大序号 + 1（仅本目录内连续，不跨主题目录累计编号）；同时更新本目录清单与 [`changes/README.md`](../README.md)。
- 相关问答与排障记录见 [`qa/README.md`](../../qa/README.md)。
