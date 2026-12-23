# 变更记录 · 统一跨标签通道、选择器迁移、备份补齐与薄转发规整（v2.22.6）

> **状态**：已执行（定稿，不再修改）
> **版本**：v2.22.6（承接 [`16-batch2-4-decoupling-and-bugfixes.md`](16-batch2-4-decoupling-and-bugfixes.md)）
> **影响范围**：`src/platform/runtime/`、`src/platform/site/`、`src/platform/storage/`、`src/platform/ui/`、`src/platform/util/`、`src/bootstrap/`、`src/plugins/`、`src/components/`、`src/styles/`、`src/types/`、`scripts/site-selector-baseline.json`、`tests/`

## 1. 背景

承接用户对 P3 清理清单与架构遗留项的拍板决策：

1. 将插件内硬编码的宿主 DOM 选择器迁移至 `src/platform/site/selectors.ts`，合并同义字面量；未使用的空项/保留项不删除，仅注释说明状态，以便网站改版只需修改一处。
2. 删除 JavDB 侧已废弃的独立第五栏筛选 UI（`javdb-missav-saved-filter.ts`；MissAV 站内 `.missav-saved-filter-*` 仍保留）。
3. 合并旧 `BroadcastChannel('channel-refresh')` 与新 `storageRevision`（`jhs-storage-revision`）两套跨标签通知通道，统一底层通信并修复同标签 `saveSetting` 不清本地缓存的问题。
4. 清理已确认死项（`feature-flags.ts` 4 个死开关、`wantWatchBatchImport` 旧递归路径、`window.isFc2Page`、`jhs_sortMethod` / `sortItems()`、`setCarListChangeCallback` 旧单槽 API）、合并 `style-injector.ts` 与 `util-dom.ts:insertStyle`、全量核查并补齐脚本自有数据的备份缺口（含 `jhs_external_visit`），以及规整插件类内仅自我转发的薄包装方法。
5. 核查澄清 `modal-list-disabler-plugin.ts` 的 `501` 与 `list-reading-status/lrs-storage.ts` 的原生 IndexedDB（本轮不改动其运行时行为）。

## 2. 方案与实施

### 2.1 确认死项清理与 API 统一

- **`src/platform/runtime/feature-flags.ts`**：删除 `autoPageReplaceState`、`wantWatchBatchImport`、`actressUserSelectAll`、`javDbApiAggregate`；同步清理 `src/components/actress/actress-info-detail-segment.tsx` 过期注释。
- **`src/plugins/want-and-watched-videos-plugin.tsx`**：删除旧版逐条递归 `parseMovieList` 分支与 `featureFlags.wantWatchBatchImport` 判断，保留批量路径作为唯一 `parseMovieList` 实现，并将 `storageManager.getCarList()` 查重集合跨页复用（仅首页读取一次）。
- **`window.isFc2Page`**：从 `src/bootstrap/boot.ts` 与 `src/types/globals.d.ts` 移除（保留 `page-context.ts` 内部判定字段）。
- **`jhs_sortMethod` / `sortItems()`**：删除 `src/plugins/list-page-plugin.tsx` 的 `sortItems()`、`refreshList()` 调用与无用导入；移除 `src/plugins/page-sort-plugin.ts` 的 `localStorage.removeItem('jhs_sortMethod')` 与过期注释；从 `BACKUP_LOCAL_STORAGE_KEYS` 移除该废弃键并更新测试夹具键为 `jhs_videoMuted`。
- **`setCarListChangeCallback` → `addCarListChangeListener`**：迁移 `src/plugins/car-status-sync/car-list-reader-plugin.ts`（并补 `destroy()` 退订与定时器清理）及相关单测（`car-list-chunk-store.test.ts`、`car-list-write-lock.test.ts`），删除 `storage-manager.ts` 旧单槽 API 与旧单测。
- **CSS 注入合并**：删除 `src/platform/util/util-dom.ts` 的 jQuery `insertStyle` 与 `src/platform/ui/style-block.tsx` 中仅被其使用的 `styleBlockHtml`；`src/platform/util/common-util.ts` 的 `insertStyle` 统一委托至 `@platform/ui/style-injector` 的 `injectCss`。

### 2.2 备份全量核查与缺口补齐

- **`src/platform/storage/persistent-data-store-core.ts`**：在 `LEGACY_KEY_NAMESPACES` 补入 `jhs_external_visit: 'externalVisit'`（兼容迁移前旧数据导出及历史备份导入）。
- **`src/platform/storage/backup-extra-storage.ts`**：
  - `BACKUP_LOCAL_STORAGE_KEYS` 补入：`jhs_external_visit`、`jhs_tag_expand`、`jhs_img_cdn_index`、`jhs_filter_bar_order_v1`、`jhs_filter_shell_expanded_v1`、`jhs_missav_card_group_enabled`（注明跨源限制：JavDB 页仅采集同源键），移除已废弃的 `jhs_sortMethod`。
  - `BACKUP_GM_KEYS` 补入：`jhs_filter_bar_order_v1`、`jhs_filter_shell_expanded_v1`。
  - 在「不备份」说明中补全审计确认的敏感凭据（WebDAV/Git/加密口令）、跨站派生镜像（`jhs_car_status_*`/`jhs_vlt_sync_*`/`MissAV-CarStatus`）、可再生头像索引（`GfriendsAvatarDB`）与瞬态恢复日志（`op-sync-records`/`vlt-intent`/`batch-lists/journal`）。
- **`tests/setting/backup-extra-restore.test.ts`**：新增 `jhs_external_visit` 路由至 `externalVisit` namespace 及新增偏好键在 GM/localStorage 白名单中的断言。

### 2.3 删除 JavDB 独立第五栏筛选 UI

- 将仍在使用的 `CARD_SAVED_ATTR` 与 `MISSAV_SAVED_INDEX_EVENT` 迁入 `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-render.ts`，删除 `javdb-missav-saved-filter.ts`。
- 更新 `car-status-sync.contract.ts`、`filter-surface.contract.ts`、`weekly-recommend-filters.ts`、`filter-scope.ts`、`osp-filter-bar.ts`，移除已废弃的 `MISSAV_SAVED_HIDDEN_ATTR` / `data-missav-saved-hidden`、`destroyMissavSavedFilterScope`、`refreshMissavSavedFilterBar`。
- 从 `src/components/car-status-sync/javdb-missav-saved.tsx`、`src/styles/car-status-sync/javdb-missav-saved.css`、`src/styles/filter-chip-base.css`、`src/styles/filter-shell/filter-shell.css` 清理 `.jhs-missav-saved-filter-*`（保留 MissAV 侧仍在使用的 `.missav-saved-filter-*`）。
- 更新 `tests/javdb-missav-saved.test.ts`、`tests/weekly-recommend-filter-integration.test.ts` 与 `tests/list-mount.test.ts`。

### 2.4 统一跨标签通知总线

- 升级 `src/platform/storage/storage-revision.ts` 为单一跨标签总线（通道 `jhs-storage-revision`），以判别联合 `CrossTabMessage`（`kind: 'revision' | 'refresh'`）承载数据修订号、设置修订号与显式刷新信号；新增 `notifyRefresh()`、`onRefresh()`，并令 `onRemoteChange()`/`onSettingsChange()`/`onRefresh()` 均返回退订函数。
- 移除 `src/bootstrap/globals.ts` 的独立 `BroadcastChannel('channel-refresh')` 及 `window.cleanCache_filter_actor_actress_car_list`、`window.clean_cacheSettingObj`（同步清理 `src/types/globals.d.ts`）；`window.refresh` 改为转发 `storageRevision.notifyRefresh()`。
- `src/platform/storage/blacklist-car-list-ops.ts` 移除重复的 `window.cleanCache_filter_actor_actress_car_list()`。
- `src/platform/storage/storage-manager.ts` 的 `saveSetting()` 改为调用 `this.clearSettingCache()`，修复同标签页写入后缓存未失效的隐患（远程标签由 `incrementSettings()` 广播）。
- `src/plugins/list-page-plugin.tsx` 改用 `storageRevision.onRefresh()` 并在 `destroy()` 退订。
- 更新 `tests/blacklist-car-list-cache.test.ts`、`tests/storage-migration.test.ts`，在 `tests/storage-revision.test.ts` 补齐统一总线隔离与退订测试。

### 2.5 宿主 DOM 选择器迁移至注册表总表

- 在 `src/platform/site/selectors.ts` 补充缺失的原生选择器（`searchKeyword`、`searchType`、`searchTypeSelected`、`magnetsContent`、`magnetsRow`、`magnetsItem`、`magnetsName`、`reviewsContent`）；将 3 组重复字面量（`sectionRoot`/`sectionList`、`sectionChild`/`sectionListInner`、`listCardTitle`/`listTitleStrong`）提取为共享常量，**保留全部旧键名**；对当前未直接引用及已废弃键全部标注 `[保留/当前未直接引用]` / `[保留/别名]` / `[已废弃/保留]`，不删除任何键。
- 迁移 30+ 个插件与平台文件（`page-context.ts`、`nav-bar-plugin.tsx`、`setting-plugin.tsx`、`setting-form-binder.ts`、`sync-engine.ts`、`history-plugin.tsx`、`actress-info-plugin.tsx`（顺带接入跨语言 `queryActorMetaNameRows()`）、`favorite-actresses-plugin.tsx`、`fold-category-plugin.tsx`、`visit-history-plugin.ts`、`other-site-plugin.tsx`、`preview-video-plugin.tsx`、`screenshot-plugin.tsx`、`translate-plugin.tsx`、`detail-page-plugin.ts`、`list-page-plugin.tsx`、`lp-jump-page.tsx`、`lp-translate.ts`、`page-sort-plugin.ts`、`top250-plugin.tsx`、`hit-show-plugin.tsx`、`want-and-watched-videos-plugin.tsx`、`list-reading-status-plugin.ts`、`lrs-filter.ts`、`lrs-render.ts`、`lrs-sort.ts`、`lrs-toolbar.ts`、`lw-fetch.ts`、`lr-data.ts`、`lr-panel.tsx`、`mod-my-list-open-way-plugin.ts`、`dpb-rating.tsx`、`dpb-rating-api.tsx`、`dpb-review-sync.tsx`、`dpb-want-watched.ts`、`fc2-by-123av-plugin.tsx`、`fc2-detail.tsx`、`fc2-plugin.tsx`、`related-plugin.tsx`、`review-plugin.tsx`、`base-plugin.ts`、`highlight-magnet-plugin.ts`、`vlt-reconcile-snapshot.ts`、`vlt-tag-renderer.ts`、`vlt-tags.ts`、`vlt-helpers.ts`、`vlt-list-mgmt.ts`）。
- 棘轮收紧 `scripts/site-selector-baseline.json`：**76 文件 / 226 字面量 → 46 文件 / 113 字面量**（剩余多为注释、日志、项目自有 UI 类及组件 JSX `className`）。

### 2.6 插件内薄转发包装方法规整

- 移除无外部调用方且仅在类/同目录内自我反弹的薄转发方法共 33 个，并改为直接调用对应模块函数（保留所有外部 `getBean`/跨插件/测试接缝，零循环依赖）：
  - `list-reading-status-plugin.ts`（7 个）+ `lrs-render.ts`
  - `auto-page-plugin.ts`（3 个）+ `ap-scroll.ts`
  - `new-video-plugin.tsx`（2 个）+ `actress-card-renderer.tsx` / `edit-actress.tsx`
  - `blacklist-plugin.tsx`（1 个 `filterActorVideo`）+ `blacklist-add.tsx`（同步更新 `tests/blacklist-add-single-page.test.ts`）
  - `fc2-by-123av-plugin.tsx`（3 个：`parseCards`、`saveAction`、`getImgList`）
  - `detail-page-button-plugin.tsx`（17 个）+ `dpb-rating.tsx` / `dpb-want-watched.ts` / `dpb-subtitle.tsx`

## 3. 执行验证记录

- **执行环境**：Windows / PowerShell (`pwsh`) / Bun / Vite 8.2.1 / Vitest 4.1.10
- **验证命令与实际输出**：
  - `bun run build`（v2.22.6）：通过（`649 modules transformed`，`dist/monkey-jhs-disassemble.user.js 2,285.85 kB │ gzip: 562.96 kB`；较 v2.22.5 的 `2,298.22 kB` 净降 `12.37 kB`，较 v2.22.3 累计净降 `26.24 kB`）。
  - `bun run lint`：通过（0 errors / 0 warnings）。
  - `bun run lint:css`：通过（0 errors）。
  - `bun run test`：首轮 143/145 文件（1620/1623 用例）通过；修复 `tests/blacklist-add-single-page.test.ts` mock 与 `tests/list-mount.test.ts` 过期 `subgrid` 断言后定向重跑 `2 passed (2), 24 passed (24)`，总计 **145 文件 / 1623 用例全绿**。
  - `bun run check:structure`：`OK (501 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)`。
  - `bun run check:arch`：`OK (578 modules, 501 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)`。
  - `bun run check:alias`：`OK (8 个架构别名在 tsconfig.app.json / vite.config.ts / vitest.config.ts 三处一致)`。
  - `bun run check:selectors`：`OK (46 files, 113 literals; 0 file(s) below baseline)`。
  - `bun run check:version`：`OK (userscript 2.22.6 = package.json 2.22.6)`。
  - `bun run check:docs`：见文末提交前复核命令结果。
- **已知限制**：
  - 本轮未在真实登录态浏览器下执行 `verify:userscript:e2e`（此前已知 4 条设置对话框 Shoelace 断言属既有无关差异）；跨站 `localStorage` 偏好 `jhs_missav_card_group_enabled` 受浏览器同源策略限制，在 JavDB 页导出备份时仅能采集当前域数据。
  - `modal-list-disabler-plugin.ts` 的 `TARGET_LIST_ID` 命名与正则匹配尾部边界未改行为（已向用户解释 501 为 JavDB 单清单容量硬上限）。
  - `list-reading-status/lrs-storage.ts` 原生 IDB 暂保持现状（已向用户解释为 GM 主源之下的寄生备份副本，存在轻微版本协调风险）。

## 4. 后续验证建议

- 在真实浏览器加载 `dist/monkey-jhs-disassemble.user.js` 抽检：详情页 `MissAV:` 行与评价/清单面板、列表页筛选栈四栏拖拽与标签融合、演员页信息卡多语言提取、跨标签 `window.refresh()` 与设置保存即刻生效、本地导出/导入 JSON 备份。
- 如用户需要，后续可单独修复 `modal-list-disabler-plugin.ts` 常量命名与尾部 `(\d+)` 正则锚定（防清单名含 `(2024)` 误匹配）。
