# 变更档案 · 基础与存储迁移

> **分类**：历史变更档案（不可变正文）
> **目录序号**：02（`changes/` 层一套序号） · **文档序号**：本目录 `01`–`16`（本目录自主维护，共 16 篇）
> **主题**：存储迁移、站点选择器与筛选基础（v1.46.3–v1.46.17、v2.19.7、v2.19.9）
> **上级索引**：[changes/README.md](../README.md)；写作与新增流程见 [guides/writing-docs.md](../../guides/writing-docs.md)

## 文档清单

| 文档 | 类型 | 版本 / 阶段 | 内容概览 |
| :--- | :--- | :--- | :--- |
| [`01-indexeddb-persistent-data-migration.md`](01-indexeddb-persistent-data-migration.md) | 变更 | v1.46.3–1.46.4 | JavDB 大型 localStorage 缓存与恢复日志迁移；保留现有 JavDB/MissAV IndexedDB 和 GM 跨站同步 |
| [`02-merged-row-uncheck-silent-failure.md`](02-merged-row-uncheck-silent-failure.md) | 变更（已废弃） | 已被 [`03-merged-row-uncheck-fix.md`](../04-refactor-cleanup/03-merged-row-uncheck-fix.md) 修复 | 详情页合并行「取消」动作端与展示端共用同一原生 checkbox 查找器导致的静默失败；保留现场取证、代码定位与候选修法记录 |
| [`03-visit-history-no-limit-and-fallback-lookup.md`](03-visit-history-no-limit-and-fallback-lookup.md) | 变更 | v1.46.5 | 访问记录取消 5000 条上限；新增 `lookupVisitTime` 回退匹配（同 pathname 最新记录），修复翻页/筛选参数不一致时误报「无访问记录」 |
| [`04-other-site-preload-cache-remove-limit.md`](04-other-site-preload-cache-remove-limit.md) | 变更 | v1.46.6 | 外站预加载缓存取消 5000 条上限（删除 `PRELOAD_CACHE_MAX`/`evictStaleCache` LRU 淘汰）；有效期仍由 `preloadCacheTTL` 控制 |
| [`05-design-system-context-and-detector-exceptions.md`](05-design-system-context-and-detector-exceptions.md) | 变更 | v1.46.7 | 建立 `DESIGN.md` 视觉设计系统快照（按实际渲染值重建，区分意图斜坡与存量普查阶）；记录 7 个样式表的零偏差契约；检测器 warning 14 → 0（3 项真实修复 + 8 条带理由的例外登记） |
| [`06-setting-surface-distill-and-harden.md`](06-setting-surface-distill-and-harden.md) | 变更 | v1.46.8 | 设置界面收敛（评审 25/40 的后续执行）：三套按钮 + 两套开关 distill 为单一 `.jhs-btn`/`.jhs-toggle`；`#clean-all` 加确认框；侧栏 10 面板改 `role=tab` 按钮并支持方向键；移除两处装饰性渐变；危险按钮隔离与图标去重 |
| [`07-setting-cache-action-relocation.md`](07-setting-cache-action-relocation.md) | 变更 | v1.46.9 | 「清理全部缓存」从底栏移回缓存管理面板内部（它原与「保存设置」共用底栏栅位，开缓存管理时两者互换）；底栏恒为「保存设置」、位置不再变化 |
| [`08-aria-serialization-and-tabpanel-fix.md`](08-aria-serialization-and-tabpanel-fix.md) | 变更 | v1.46.10 | 修 `jsxToString` 把 `aria-*` 当 HTML 布尔属性序列化的缺陷（`aria-selected` 渲染为空串/属性缺失）；补齐 10 个面板的 `role=tabpanel` + `aria-labelledby` 关联；新增 4 条 ARIA 回归用例。由 chrome-devtools MCP 接入真实浏览器实测发现 |
| [`09-cache-button-hierarchy-and-stylelint-cleanup.md`](09-cache-button-hierarchy-and-stylelint-cleanup.md) | 变更 | v1.46.11 | 缓存卡片三按钮由「三个同级实心彩块」收敛为「一个主操作 + 两个描边次级」（新增 `.jhs-btn--danger-ghost` 变体）；`fold-category-plugin.css` 的运行时占位符加 `stylelint-disable` 说明，`lint:css` 首次全库零告警 |
| [`10-javdb-selector-audit.md`](10-javdb-selector-audit.md) | 变更 | v1.46.12 | JavDB 选择器核验与女演员新旧兼容修复；实测详情/列表/演员/标签/高级搜索/榜单/用户清单等 80+ 项；已装构建端到端复测确认 `.highlighted` 11/11 生效；actress-info 与存储/迁移未动 |
| [`11-site-selector-registry.md`](11-site-selector-registry.md) | 变更 | v1.46.13 | 站点选择器收敛为单一注册表 `src/core/util/site/selectors.ts`（站点原生选择器事实表 + 新旧兼容查询 API）；新增 `bun run check:selectors` 棘轮门禁（禁新增裸站点字面量，两个失败分支已负向验证）；实测站点依赖面 284 处 / 90 文件 |
| [`12-locale-zh-cn-adaptation.md`](12-locale-zh-cn-adaptation.md) | 变更 | v1.46.14 | JavDB 简体中文（`?locale=zh-CN`）适配：`a[title="複製番號"]` 在简体/英文下失效（致命，carNum 断链），改走语言无关的 `.panel-block.first-block a[data-clipboard-text]`；注册表新增 `SITE_TEXT_VARIANTS` 多语言变体 + `textMatchesAny`/`queryActorMetaNameRows`/`isMaleActorPage`/`queryPublishTimeText`；三语言 fetch 实测取证 |
| [`13-read-status-score-filter.md`](13-read-status-score-filter.md) | 变更 | v1.46.15–1.46.16 | 已读星级筛选（第 1 项增量）：`stf-score.ts`（car_list → `carNum→{status,score}` 索引，0–5 归一化）+ 筛选栏 6 个星级芯片（`0星`…`5星`）+ `stf-apply` 星级匹配；**判定不依赖 DOM 是否渲染「已读」标签**。增量二：`stf-render.ts` 从缓存**补渲染**缺失的状态标签（注入点三级回退）。共新增 13 用例 |
| [`14-preload-priority-deprioritize-stated.md`](14-preload-priority-deprioritize-stated.md) | 变更 | v1.46.17 | 预加载优先级（第 2 项上半）：新增纯函数 `osp-preload-order.ts` 的 `orderItemsByPreloadPriority`，把带状态标签（已读/已收藏）的卡片稳定重排到队列末尾；判定以 car_list 为准（不依赖 DOM 标签）；新增 5 用例 |
| [`15-blacklist-migration-names-and-orphan-fallback.md`](15-blacklist-migration-names-and-orphan-fallback.md) | 修复 | v2.19.7 | `clean_no_url_blacklist` 只认 `actress` 误清空 `names` 格式数据的 `blacklist`；兼容 `names`、`merge_blacklist` 回填兼容双字段、孤儿黑名单记录降级过滤且不再 console.error |
| [`16-upgrade-auto-migration-legacy-data.md`](16-upgrade-auto-migration-legacy-data.md) | 修复 / 迁移 | v2.19.9 | schema v7 `repair_orphan_blacklist` 自动补建孤儿黑名单演员并回填 `starId`；旧版 GM 快照整包自动迁移到 schema/修订号/时间戳小键（旧键保留不删除） |

## 维护约定

- 本目录文档为已执行变更档案：正文不回改，后续变化新建后继文档并标注替代关系；仅修复相对链接。
- 本目录新增文档序号取本目录当前最大序号 + 1（仅本目录内连续，不跨主题目录累计编号）；同时更新本目录清单与 [`changes/README.md`](../README.md)。
- 相关问答与排障记录见 [`qa/README.md`](../../qa/README.md)。
