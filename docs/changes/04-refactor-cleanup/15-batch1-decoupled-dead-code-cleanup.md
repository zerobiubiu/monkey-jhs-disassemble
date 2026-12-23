# 第一批零耦合死代码与冗余中间过程清理（含后续解耦路线图）

> **文档类型**：变更记录（不可变）
> **状态**：已执行
> **生效版本**：v2.22.4
> **影响范围**：平台/启动层（12 文件）、核心插件域（11 文件）、其余插件/组件/样式（23 文件），删除 2 个零引用文件（`diagnostics-wrapper.tsx`、`movie-list-wrapper.tsx`）
> **前置文档**：[`06-leftover-deadcode-adjudication.md`](06-leftover-deadcode-adjudication.md)（本变更部分替代其 `Beyond60` 死分支保留裁决）

## 1. 背景

全树只读审计（覆盖 `src/main.tsx`、`src/bootstrap/`、`src/kernel/`、`src/platform/`、`src/constants/`、`src/plugins/`、`src/components/`、`src/styles/`）检出大量死代码、冗余中间过程、重复实现与隐藏缺陷。按「**先解清耦合再清理，绝不误动盘根错节的逻辑**」原则，本批仅处理经全仓（`src/` + `tests/` + `scripts/`）交叉检索确认为**零耦合、低风险、语义不变或修复明确 Bug** 的第一批项；其余存在跨模块耦合、状态协议或契约依赖的项统一留待下节解耦路线图分批处理。

## 2. 方案与实施（Batch 1）

### 2.1 平台与启动层

| 文件 | 改动 |
| :--- | :--- |
| `src/bootstrap/logger.ts`、`src/main.tsx` | 移除无 `await` 的 `async` 与不可达 `\|\| console`；`:62` 改用已判空的 `reasonMessage \|\| reason` 修复 `reason == null` 时 `TypeError` |
| `src/platform/site/filter-shell-state.ts`、`filter-shell.ts` | 删除零读取 `ActiveFilterItem` / `activeChips` / `readChipDisplayLabel`（消除每次微任务冗余分配）并修正过期注释编号 |
| `src/platform/net/gfriends.ts` | 删除零读取 `cachedFiletreeRaw`（释放整份 `Filetree.json` 内存副本） |
| `src/platform/net/gm-http.ts` | 删除串行循环中空转的 `promises` / `Promise.all` 与 `(1).toFixed(2)` |
| `src/platform/net/javdb-sync-api.ts` | 抽出 `postSiteForm` 合并 3 处 CSRF POST 模板，删除 `requestSite()` 之后的 4 处不可达 `if (!res.ok)` |
| `src/platform/storage/storage-manager.ts` | 删除 `saveSettingItem` 重复的 `window.clean_cacheSettingObj()` 调用（`saveSetting` 内已发一次） |
| `src/platform/sync/op-sync-records.ts` | `persist()` 仅在严格持久化模式才计算 `JSON.stringify(records)`，避免常规落盘重复序列化整账本 |
| `src/platform/runtime/task-supervisor.ts` | 移除 `AbortSignal` 已覆盖的冗余 `entries.push({ type: 'listener' })` |
| `src/platform/ui/log/logger.tsx` | 删除恒为 no-op 的 `resolvedType` 二次判断 |
| `src/platform/ui/shortcut-hub.ts` | 删除未读取的 `ListenerCacheEntry.once`，代理缓存直接存 `EventListener` |
| `src/platform/ui/tooltip.ts` | 清理 8 处 `- 0`/`+ 0` 运算与冗余 `else if (isHorizontal)` |
| `src/platform/ui/diagnostics/plugin-diagnostics.tsx`（删除 `diagnostics-wrapper.tsx`） | 消除 `jsxToString → dangerouslySetInnerHTML → jsxToString` 双重渲染 |

### 2.2 核心插件域

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/auto-page/ap-fetch.ts` | 删除从未注册的 `Beyond60Plugin` 死路径与未使用导入 |
| `src/plugins/auto-page/ap-scroll.ts` | 删除 `while` 循环内每页白跑的 `readHeaderMovieCount`/`countDomListItems`；`previewInteractionListenerInstalled` 改 `WeakSet<AutoPagePlugin>` 随实例生命周期回收 |
| `src/plugins/auto-page-plugin.ts` | 删除零调用 `updatePageUrl_old` / `updatePageUrl` 空实现 |
| `src/plugins/list-page-plugin.tsx` | 删除零调用 `parseActressName` 及未使用导入 |
| `src/plugins/list-page/lp-dom.ts` | 合并两次 `$item.find('date').map(...).get()` |
| `src/plugins/list-page/lp-publish-date.ts` | 启动时只调度下次午夜定时器（`bindList` 已完成首轮更新；保留测试锁定的 `badge.dataset.jhsCountdown`） |
| `src/plugins/car-status-sync/car-status-columnar.ts` | 删除零引用 `emptyStore()` 与未使用导入 |
| `src/plugins/car-status-sync/missav-sync-menus.ts` | 删除硬编码测试番号 `'MGT-140'` 查询与 `clearAppliedRevisionLocal` 薄包装 |
| `src/plugins/other-site/osp-probe.tsx`、`other-site-plugin.tsx`、`osp-preload.tsx`、`domain/osp-types.ts` | 删除零使用的 `noHandle`、`condition`/`sourceCarNum` 与一次性 `new AsyncTaskQueue().addTask(...)` |
| `src/plugins/setting-plugin.tsx`、`setting/setting-form-binder.ts` | 静态 `horizontalImgCssRaw` 并入 `initCss()`，移除每次拖滑块重复删插的 `applyImageMode()` 与未用 `StyleBlock` 导入；修正 `jhs_screenShot` 过期注释（保留活跃键） |
| `src/plugins/setting/setting-form-load.ts` | 复用 `tagNumber`/`tagColor` 与 4 份 WebDAV `GM_getValue` 局部变量 |

### 2.3 其余插件、组件与样式

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/blacklist/blacklist-scraper.tsx`、`blacklist-plugin.tsx`、`blacklist-tabulator.tsx`（删除 `src/components/movie/movie-list-wrapper.tsx`） | 删除 `Beyond60Plugin` 死分支、唯一消费者 `MovieListWrapper`、零调用 `filterAllVideo`/`getCurrentStarUrl`/`parseUrlId` 与 `.keyword-btn` 死监听 |
| `src/plugins/fc2-plugin.tsx` | 删除零调用 `openFc2Page` 与多余第 2 参 `carNum` |
| `src/plugins/new-video/actress-card-renderer.tsx` | 删除 `actress.newVideoList.join('，')` 纯 no-op |
| `src/plugins/history-plugin.tsx`、`history/history-batch-ops.ts` | 删除空 `tableBuilt` 回调；`JSON.parse(JSON.stringify(...))` 改浅拷贝 `.map(item => ({ ...item, actionType }))` |
| `src/plugins/favorite-actresses-plugin.tsx` | 修复 `:196` `if (!actressNames)` 恒真守卫为 `if (actressNames.length === 0)` |
| `src/plugins/preview-video/dmm-resolver.tsx` | 删除被前分支包含的 `/^n\d+$/` |
| `src/plugins/list-reflow/list-reflow-plugin.ts`、`lr-panel.tsx` | 删除只写不读的 `_reflowConfig`（含未使用类型导入）与已守卫的 `if (planElement)` |
| `src/plugins/new-video/edit-actress.tsx` | 将 `layer.close(cdnLayerIndex)` 提到 `if/else` 外 |
| `src/plugins/rating-display/rating-renderer.tsx` | 删除重复 `hideNativeBadge(cover)`，合并 0–5 星分支 |
| `src/plugins/page-sort-plugin.ts` | 删除全为 `true` 的 `SortConfig.implemented` 字段与死分支 |
| `src/plugins/fc2-123av/fc2-browse.tsx` | 提取 `fc2Match` 局部避免同一正则执行两次 |
| `src/styles/`（8 文件） | 清理零引用死规则：`fc2-plugin.css`（`.movie-trailer`/`.movie-not-found`/`.icon-warning`/`.icon-error` + 合并 3 份 `.movie-error`）、`setting-plugin.css`（5 个 `.jhs-btn--*`）、`list-reflow.css`（2 个 move 规则）、`new-video-plugin.css`（`.btn-check-actress`）、`preload-queue-panel.css`（`.preload-filter-queue-btn`）、`lp-batch.css`（`.jhs-rating-stars`/`.jhs-lp-batch-lists-btn`）、`common-toolbar.css`（`.menu-box`）、`setting-image-mode-horizontal.css`（`.masonry .movie-box img`） |

同步文档计数：`ARCHITECTURE.md`（`platform/` 93→92，`components/` 142→141）、`docs/reference/plugin-catalog.md`（共享基座 102→101、`platform/` 93→92、`ui/` 28→27、`diagnostics/` 3→2）。

## 3. 后续有耦合项的解耦前置路线图（本批刻意未动）

| 优先级 | 模块群 | 耦合点 | 解耦前置条件（完成后再清理） |
| :--- | :--- | :--- | :--- |
| P1 | `osp-preload.tsx:221-226` | 预加载任务状态靠回读 DOM 徽标 class 决定成败 | 先让 `doPreloadSite` 直接返回 `'success' \| 'failed'`，再断掉任务 registry 对徽标 DOM 的读取 |
| P1 | `missav-quick-copy-plugin.tsx` / `rating-display-plugin.ts` | 缺失页面守卫、`destroy()`、全量加载误请求未观看卡片 | 补 `TaskSupervisor`、`isVideoDetailPath` 守卫、`RatingCache.delete(code)` 与 `watchedMap` 过滤 |
| P1 | `rating-cache.ts:131-143`、`lp-translate.ts`、`blacklist-car-list-ops.ts` | 缓存迁移/加载混在一起、双拷贝、写队列漏 `return` | 拆分「迁移」与「稳态读取」并补单测断言不再触发启动全量写 |
| P2 | `dpb-list-panel.tsx`、`dpb-rating.tsx`、`dpb-want-watched.ts`、`vlt-reconcile.ts`、`vlt-create-list-ui.tsx`、`setting-plugin.tsx:220` | 多处跨插件 DOM 轮询（`#otherSiteBox`/`#miniHistoryBtn`/`.review-buttons`/`#modal-save-list`/`.jhs-list-panel`） | 先建立轻量就绪事件或单点共享 `MutationObserver`，验证开关关闭与慢加载场景后移除轮询 |
| P2 | `review-plugin.tsx` / `related-plugin.tsx` / `review-item.tsx` | 同构分页骨架与 `JSX → HTML → DOMParser → ReactNode → HTML` 往返 | 先抽出 `mountCollapsibleSection()` 与纯文本链接替换单测，再同时替换两插件 |
| P2 | `channel-refresh` 与 `storageRevision` 双通道 + `saveSetting` 本页缓存语义 | 跨标签页广播与本页缓存失效路径双轨 | 核实所有 `storageRevision` 与 `channel-refresh` 监听方后再收口冗余消息与修复本页缓存一致性 |
| P3 | `javdb-missav-saved-filter.ts` + `car-status-sync.contract.ts` + `filter-surface.contract.ts` | 第五栏已合入「标签:」行，但仍保留契约 re-export 与测试 | 确认每周推荐与测试不再需要独立第五栏导出后拆出极小数据模块 |
| P3 | `selectors.ts` 53 个零引用键、`feature-flags.ts` 双轨、`60+` 薄委托门面、`isFc2Page`、`jhs_sortMethod` | 涉及迁移规划、控制台/测试契约与历史兼容性 | 需逐项确认保留策略后再做分域收拢 |

## 4. 执行验证记录

- **执行环境**：Windows，Bun + Vitest + TypeScript 6 + ESLint 10 + Stylelint 17
- **验证命令与实际输出**（v2.22.4 最终跑前为 2.22.3 全量门禁，递增版本后仅执行构建 + `check:version` + `check:docs`）：
  1. `bun run build`（v2.22.3）：`dist/monkey-jhs-disassemble.user.js 2,297.91 kB │ gzip: 565.02 kB`（`651 modules`，较前版 `2,312.09 kB / 653 modules` 减少 `14.18 kB / 2 modules`）
  2. `bun run lint` / `bun run lint:css`：退出码 0，0 errors / 0 warnings
  3. `bun run test`：`Test Files 145 passed (145)`，`Tests 1627 passed (1627)`（11.21s）
  4. `bun run check:structure`：`OK (502 files, 99 dirs within limits)`
  5. `bun run check:arch`：`OK (579 modules, 502 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)`
  6. `bun run check:alias`：`OK (8 个架构别名在三处一致)`
  7. `bun run check:selectors`：`OK (76 files, 227 literals; 3 file(s) below baseline)`
  8. `bun run check:docs`：`check-doc-catalog: OK (47 plugins [5 flagged], 101 core files)`、`check-doc-links: OK`
- **已知限制**：本批未重跑真实浏览器 e2e（改动限于零耦合死代码/死 CSS 与内部冗余路径，未改变 UI 结构或交互契约）；涉及 CSS 死规则与 `setting-plugin.tsx` 静态 `horizontalImgCssRaw` 合并建议在真实 JavDB 页面顺手目视复核。
