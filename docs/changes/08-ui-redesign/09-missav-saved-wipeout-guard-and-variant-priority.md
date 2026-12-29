# MissAV 收藏防误清库加固、跨域名镜像保护与折叠组主卡纠偏

> **文档类型**：变更记录 / 修复
> **文档状态**：✅ 已执行
> **影响范围**：`src/plugins/car-status-sync/`、`src/plugins/missav-card-group/`、`tests/`
> **前置文档**：[`01-cross-site-missav-saved-score-and-group.md`](01-cross-site-missav-saved-score-and-group.md)、[`04-missav-sync-speed-badge-tooltip-and-filter-dnd.md`](04-missav-sync-speed-badge-tooltip-and-filter-dnd.md)
> **替代文档**：无
> **生效版本**：v2.22.10

## 1. 背景

用户反馈 MissAV 收藏状态持久保留不住，且页面上所有视频都显示「中文字幕」。经实测诊断 JSON（`https://missav.ws/cn/search/JUQ-963`）与全链路源码核查确认：

1. **「所有视频都是中文字幕」系 MissAV 站方渲染/数据 bug**：三张 `JUQ-963` 卡片（`juq-963`、`juq-963-uncensored-leak`、`juq-963-chinese-subtitle`）均由站方直接输出红底 `bg-red-800` + `中文字幕`，且 `xShow: null`、`inlineDisplay: ""`、`matchingDisplayRules: []`、`injectedStyleHits: []`。但 `missav-card-group-plan.ts` 优先信任 DOM 角标，导致三张卡全部拿到 `priority: 2`，把普通版 `juq-963` 误选为主卡。
2. **本地收藏缓存曾在 `2026-12-21T09:09:27.674Z` 发生全量替换，之后 8 天靠增量攒回 181 条**：`savedMeta.lastFullSyncISO` 为 `2026-12-21T09:09:27.674Z`，但库中最老记录 `minISO` 为 `2026-12-21T09:09:31.723Z`（晚 4.049 秒），说明当时 `replaceMissavSaved()` 写入的批次 0 条留存。`reconcileCurrentSavedPage()` 仅依赖 `findSavedNextPageUrl()`（忽略 `extractSavedMaxPage()`）且对空卡片收藏页放行，一旦分页改版、缺失 `rel="next"` 或水合未完成就会误清库或裁成第 1 页。
3. **跨域名覆盖、防抖死角与静默吞错**：`missav_saved` 按 origin 隔离，另一镜像域名或未全量同步站点单条写入会用更少条数覆盖共享 GM 快照；`onlyIfMissingOrStale` 在 `records.length === 0` 时恒跳过，导致删空最后一条且 50ms 防抖前关页后 JavDB 永久残留；`writeGmValue`、`commitState` 与 `reconcileCurrentSavedPage` 吞错或缺乏诊断字段。

## 2. 方案

1. **拆出 `missav-saved-parse.ts` 并加固解析与同步防误清库**（`missav-saved-sync.ts` 由 709 行降至 656 行，剩余为异步并发池与页面观察逻辑，均低于 800 行硬上限；后续暂不继续拆分以避免过度碎片化）：
   - `extractSavedItemsFromDoc` 复用 `extractMissavCardSlug` 与 `missavSlugToCarNum`（防非 slug 首 `a[alt]` 漏采并保留完整 `FC2-PPV-xxxx` 番号）。
   - `extractSavedMaxPage` / `findSavedNextPageUrl` 归一化 `/dmNNN` 前缀（仍严格校验同源同语言收藏路径），并支持 `aria-label` 与 `page = current + 1`（SVG 箭头兜底）。
   - `reconcileCurrentSavedPage()` 被动浏览收藏页改为**仅增量 `upsertMissavSaved`**（永不自动调用 `replaceMissavSaved`），内部捕获错误并告警；权威替换仅保留在手动全量同步中。
   - `syncAllMissavSavedPages()` 新增三道防线：① 本地非空但第 1 页 0 张卡片 → 中止不清空；② 并发抓取非末页（`pageNum < maxPage`）返回 0 张卡片 → 立即中止；③ 串行 `rel=next` 链中间空页（仍带下一页链接）→ 立即中止。
2. **跨域名镜像保护、卸载冲刷与诊断补齐**：
   - `MissavSavedSyncPayload` / `MissavSavedIndex` 新增可选 `sourceOrigin`（向后兼容旧载荷）。
   - `publishMissavSavedFromLocalDB()` 跳过「另一 `sourceOrigin`」或「无 `sourceOrigin` 且本地从未全量同步」的更少条数覆盖；同时保留并修复本源删空最后一条收藏（`ownedByCurrent && current.count > 0 && updatedAt > current.ts`）时的空快照补发。
   - 新增 `flushScheduledMissavSavedPublish()` 并在 `observeDetailSaveButton` 的 `supervisor.signal` 中止时冲刷；按钮断连时自动重绑；`writeGmValue` 与 `commitState` 错误改为告警日志。
   - `missav-sync-menus.ts` 诊断输出补充 `origin`、`missavSaved.idb`（`savedCount`/`savedMeta`）与 `missavSaved.gmSnapshot`。
3. **折叠组主卡纠偏**：
   - `planGridGroups` 在同组含 `-chinese-subtitle` slug 且非中字 slug 也声称 `priority=2`、或全组无 `-chinese-subtitle` 却全部 `priority=2` 时，切换为按精确 `slug` 后缀排序与展示文案，防止站方全量错标「中文字幕」时普通版抢占主卡；有区分度的 DOM 角标行为保持不变。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/car-status-sync/missav-saved-parse.ts` | 新增：拆出收藏页 DOM 解析纯函数，复用 `extractMissavCardSlug` / `missavSlugToCarNum`，兼容 `/dmNNN` 与 SVG 分页 |
| `src/plugins/car-status-sync/missav-saved-sync.ts` | 复用并重导出解析模块；被动校对改为仅 `upsert` 且捕获异常；全量同步增加空第 1 页与中间空页中止保护；详情监听异常告警、断连重绑与卸载冲刷 |
| `src/plugins/car-status-sync/missav-saved-protocol.ts` | 新增 `sourceOrigin`、`flushScheduledMissavSavedPublish`、跨域名/未全量同步局部覆盖保护、本源删空最后一条补发修复及 `writeGmValue` 告警 |
| `src/plugins/car-status-sync/missav-sync-menus.ts` | 诊断菜单补充 `origin`、`missav_saved` 计数/元数据与 GM 快照摘要 |
| `src/plugins/missav-card-group/missav-card-group-plan.ts` | 拆出 `detectSlugVariantPriority`；站方全量错标「中文字幕」时按 slug 后缀排序并纠正标签 |
| `tests/missav-vlt-and-saved.test.ts` | 新增 7 条回归测试（空第 1 页/中间空页保护、非 slug 首 `a[alt]` 与 FC2、`/dmNNN` 与 SVG 分页、被动校对不调用 `replaceMissavSaved`、写库告警与卸载冲刷） |
| `tests/missav-saved-bridge.test.ts` | 新增 5 条回归测试（跨域名防覆盖、旧快照未全量防覆盖、`onlyIfMissingOrStale` 空库补发死角、冲刷去重、`GM_setValue` 告警） |
| `tests/missav-card-group.test.ts` | 新增 3 条回归测试（`JUQ-963` 全标中文字幕纠偏、无中字后缀全错标优先蓝标、有区分度时保留 DOM 优先） |
| `docs/modules/car-status-sync.md` | 同步 `missav-saved-parse.ts`、移除已删除的 `javdb-missav-saved-filter.ts` 陈旧条目并补列 `tests/missav-vlt-and-saved.test.ts` |

## 4. 执行验证记录

### 执行环境
- OS：Windows x64；Vitest 4.1.10 / Vite 8.2.1 / TypeScript 6.0.3 / ESLint 10.8.1

### 验证命令与实际输出
- 定向回归测试（`tests/missav-vlt-and-saved.test.ts`、`tests/missav-saved-bridge.test.ts`、`tests/missav-card-group.test.ts`、`tests/javdb-missav-saved.test.ts`、`tests/missav-status-filter.test.ts`、`tests/missav-status-filter-ui.test.ts`）：6 文件 / 169 用例全部通过（新增 15 条回归用例）。
- 构建与静态门禁（版本号递增后重跑产物校验）：见最终提交前命令输出。

### 验证结论与已知限制
- 未修改 MissAV 页面原站角标渲染；站方全量标红「中文字幕」问题仅在同番号折叠选主卡侧做纠偏。
- 未直接连接用户已登录浏览器执行端到端同步，待用户安装 v2.22.10 后手动执行一次「❤️ 同步 MissAV 自身收藏」补齐历史数据。
