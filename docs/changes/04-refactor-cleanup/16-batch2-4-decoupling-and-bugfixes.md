# 第二至四批：P1/P2 解耦、缺陷修复与轮询消除

> **文档类型**：变更记录（不可变）
> **状态**：已执行
> **生效版本**：v2.22.5
> **影响范围**：`other-site`、`missav-quick-copy`、`rating-display`、`rating-cache`、`lp-translate`、`blacklist-car-list-ops`、`setting/jhs-sync`、`lp-batch-actions`、`review`/`related`/`review-item`、`missav-auto-page`、`hit-show`、`status-tag-filter`、`auto-page/ap-cross-sort`、`dpb-list-panel`、`dpb-menu`、`setting-plugin`/`history-plugin`、`list-reading-status`、`visit-history`、`page-sort`、`list-reflow`、`missav-card-group`、`backup-crypto`、`jsx-to-string`
> **前置文档**：[`15-batch1-decoupled-dead-code-cleanup.md`](15-batch1-decoupled-dead-code-cleanup.md)

## 1. 背景

承接 Batch 1（v2.22.4）的解耦前置路线图，对 P1 全部真实缺陷/性能硬伤以及 P2 中边界清晰、无外部契约破坏的轮询、双重往返与重复实现进行「先解耦、再清理」。涉及站级选择器策略、契约面缩减或历史兼容性取舍的 P3 项保持未动，等待用户拍板。

## 2. 实施清单

### 2.1 P1：解耦与真实缺陷修复

| 模块 | 解耦/修复内容 |
| :--- | :--- |
| `src/plugins/other-site/osp-preload.tsx`、`other-site-plugin.tsx` | `doPreloadSite` / `preloadSite` 直接返回 `'success' \| 'failed'`，`inflightPreloads` 改为 `Map<string, Promise<'success' \| 'failed'>>`；断开 `enqueuePreloadTask` 对 DOM 徽标 `getItemPreloadStatus()` 的反读耦合，修复关闭徽标时成功任务被误标 `failed` |
| `src/plugins/missav-quick-copy-plugin.tsx` | 补齐缺失的 `isVideoDetailPath(location.pathname)` 守卫（非播放页不再挂常驻 `document.body` Observer）；接入 `TaskSupervisor` + `destroy()`；清理 3 处调试 `console.log` |
| `src/platform/storage/rating-cache/rating-cache.ts`、`src/plugins/rating-display/rating-display-plugin.ts` | `RatingCache.load()` 仅在 `legacyData !== null` 时执行 `_syncToIdb()`（消除每次启动全量重写）；新增 `RatingCache.delete(code)` 替代直接 `delete _data[code]`；`loadAll()` 限定 `this.watchedMap.has(code)` 避免误请求未观看影片；接入 `TaskSupervisor` + `destroy()` 托管 Observer / 5 个全局监听与 `hoverTimer`；抽出 `resetCard()` 合并三处重复重置 |
| `src/plugins/list-page/lp-translate.ts` | 缓存命中分支补传 `carNum` 排除；`writeQueue.then` 改为 `async` + `await writePersistentEntry` 使串行写入队列真正串行化 |
| `src/platform/storage/blacklist-car-list-ops.ts` | 抽出内部 `readRawBlacklistCarList()`，`batchSaveBlacklistCarList` 不再对冻结深拷贝结果做二次 `JSON.parse(JSON.stringify)` |

### 2.2 P2：去轮询、去双重往返与去重复

| 模块 | 解耦/修复内容 |
| :--- | :--- |
| `src/plugins/setting/jhs-sync/sync-engine.ts`、`fav-sync-bind.ts` | 新增只读 `hydrateSession()` 替代为回显 UI 而 `resumeSync` + 立即 `pauseSync`（不起定时器、不写 storage）；`fetchOnePage` 改用文件内已导入的 `extractVideoId` |
| `src/plugins/list-page/lp-batch-actions.ts` | 删除重复校验开关与重复规划的 `enqueueIfServerSyncEnabled` 薄包装，直接复用 `planBatchPush` 的 `payload` 调用 `enqueueBatchPush` |
| `src/components/review/review-item.tsx`、`src/plugins/review-plugin.tsx`、`related-plugin.tsx` | 在 `safeReviewNodes` 的 `TEXT_NODE` 分支内直转 `<ReviewLinkContent />`，消除 `JSX → HTML → DOMParser → ReactNode` 双重往返；`ReviewPlugin` 与 `RelatedPlugin` 失败文案从 `finally` 移入 `catch` 修复翻页闪烁 |
| `src/plugins/missav-auto-page/missav-auto-page-plugin.ts`、`map-fetch.ts` | 保存 `inFlightFetch` Promise，`loadAllPages` 直接 `await` 替代 100ms 轮询 |
| `src/plugins/hit-show-plugin.tsx` | 用一次性 `window focus` 事件替代 500ms 轮询；`readPersistentMap` 提到循环外 |
| `src/plugins/status-tag-filter/stf-collect.ts`、`stf-ui.ts` | 新增 `collectStatusFilterStats()` 单次遍历，合并原本 4 次独立全量 `queryFilterItems(scope)` 遍历 |
| `src/plugins/auto-page/ap-cross-sort.ts` | 预采集 `DatedCardEntry[]`（`{ element, date: string \| null }`）并随插入维护，消除 `O(added × existing)` 的反复 `querySelectorAll` 与日期解析 |
| `src/plugins/other-site-plugin.tsx`、`src/plugins/detail-page-button/dpb-list-panel.tsx` | 用 `jhs:other-site-box-ready` 自定义事件 + `document.documentElement.dataset.jhsOtherSiteSettled` 替换 `#otherSiteBox` 的 400ms 轮询（关闭外站按钮时瞬间挂载不再干等 15s） |
| `src/plugins/history-plugin.tsx`、`src/plugins/setting-plugin.tsx` | 用 `jhs:mini-history-ready` 自定义事件替换 `utils.loopDetector` 对 `#miniHistoryBtn` 的轮询 |
| `src/platform/net/backup-crypto.ts` | 抽出 `decryptBackupV2Envelope()`，`decodeBackup` 复用已解析对象消除 V2 大备份二次 `JSON.parse` |
| `src/platform/ui/jsx-to-string.ts` | 删除重复的 `renderChildren`，统一走 `jsxToString` |

### 2.3 收口修复（Batch 4）

| 模块 | 内容 |
| :--- | :--- |
| `src/plugins/other-site/domain/osp-helpers.ts`、`osp-probe.tsx`、`osp-preload.tsx` | 抽出共享 `parseSiteSearchResult()`，消除两处 22 行重复搜索页解析循环 |
| `src/plugins/detail-page-button/dpb-menu.tsx` | 磁力过滤按钮改为布尔状态 `isFilterEnabled` 驱动（不再读中文按钮文案），补 `highlightPlugin` 空守卫 |
| `src/plugins/list-reading-status/lrs-toolbar.ts`、`lrs-render.ts` | 删除 `tryBuildToolbar` 内重复的 `refreshChips`；修复 `uriLink` 更新只改 `href` 不改 `textContent`（过期日期） |
| `src/plugins/visit-history-plugin.ts` | 移除 `mouseover` 中紧跟 `showVisitTooltip` 的冗余 `refreshHistory()` |
| `src/plugins/page-sort-plugin.ts` | 将 `waitObserver` 存入字段并补 `destroy()` 断开两个 Observer |
| `src/plugins/list-reflow/lr-data.ts` | 移除 `logReflow*` 中的 `console.*` 双写，统一走 `clog.*`（符合 `AGENTS.md` §9.2） |
| `src/plugins/missav-card-group/missav-card-group-plugin.ts` | 移除前序 `removeGroupArtifacts()` 后恒不可达的 `existing` 早退/`replaceWith` 死分支 |

## 3. 仍待用户拍板的 P3 项（本批未动）

- `src/platform/site/selectors.ts` 53 个零引用选择器键（迁硬编码再删 vs 直接删废弃键）
- `javdb-missav-saved-filter.ts` 独立第五栏（涉及 `car-status-sync` / `filter-surface` 契约与测试）
- `channel-refresh` 与 `storageRevision` 双轨收口及 `saveSetting` 本页 `cacheSettingObj` 缓存语义
- `feature-flags.ts` 3 个零读取开关与 `wantWatchBatchImport` 旧递归双轨
- `60+` 薄委托门面方法、`window.isFc2Page`、`jhs_sortMethod`、`modal-list-disabler-plugin` 硬编码 `TARGET_LIST_ID = 501`、`storage-manager.setCarListChangeCallback` 旧单槽 API、`style-injector` vs `insertStyle`、`jhs_external_visit` 备份白名单、`list-reading-status` 原生 IDB。

## 4. 执行验证记录

- **执行环境**：Windows，Bun + Vitest + TypeScript 6 + ESLint 10 + Stylelint 17
- **验证命令与实际输出**：
  1. `bun run build`（v2.22.5）：`dist/monkey-jhs-disassemble.user.js 2,298.22 kB │ gzip: 565.46 kB`（`651 modules`，974ms）
  2. `bun run lint`：清除了 `osp-helpers.ts:16` 1 条多余 `eslint-disable` 后重跑确认 0 errors / 0 warnings
  3. `bun run stylelint`（`lint:css`）：退出码 0
  4. `bun run test`：`Test Files 145 passed (145)`，`Tests 1627 passed (1627)`（10.02s）
  5. `bun run check:structure`：`OK (502 files, 99 dirs within limits)`
  6. `bun run check:arch`：`OK (579 modules, 502 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)`
  7. `bun run check:alias`：`OK`
  8. `bun run check:selectors`：`OK (76 files, 226 literals; 4 file(s) below baseline)`
  9. `bun run check:version`：`OK (userscript 2.22.5 = package.json 2.22.5)`
  10. `bun run check:docs`：`OK (47 plugins [5 flagged], 101 core files; 261 个文档链接有效)`
- **已知限制**：本批未重跑隔离 Chrome 浏览器验收（含 `ReviewItem` 链接渲染、`dpb-list-panel` 关闭外站时即时挂载、`setting-plugin` 迷你入口挂载及 `missav-quick-copy` 播放页按钮）；建议在真实 Tampermonkey 页面复测上述交互点。
