# 15 · 本地「MissAV 收藏清单」虚拟列表页

> **状态**：已执行
> **生效版本**：v2.23.0
> **影响范围**：`page-context`、`boot`、`selectors`、`car-status-sync`（`missav-saved-*` 与 `javdb-saved/*`）、`components/car-status-sync/missav-saved-list.tsx`、`styles/car-status-sync/javdb-missav-saved.css`

## 背景

用户希望基于 MissAV 已收藏影片的番号，在 JavDB 侧组成原生卡片流并直接点击打开 `/v/<id>` 视频详情页，且**完全本地运行、不向 JavDB 服务端创建或写入任何清单数据**（规避 `vlt_inventory` 自动补推与 501 条上限）。

## 接口探测与选型

2026-12-30 实测：

- App API（`https://jdforrepam.com`，X-JD v2）：
  - `POST /api/v2/devices` → HTTP 200（`success: 1`）
  - `GET /api/v2/search`、`GET /api/v2/movies/search` → HTTP 200，`{ success: 0, action: 'JWTVerificationError', message: '请登录帐号' }`（端点存在，但无登录态 JWT 无法核实响应体字段）
  - `/api/v1/search`、`/api/v1/movies/search`、`/api/v2/movies`、`/api/v1/movies`、`/api/v3/search`、`/api/v1/search/movies` → HTTP 404
- JavDB 网页同源搜索：
  - `GET https://javdb.com/search?q=SSIS-001&f=all` → HTTP 200，免 App 登录直接返回标准 `.movie-list` 卡片 HTML（含 `/v/ZY5eq`、封面、番号标题、星级、日期、可播放角标与磁链标签）
  - `GET https://javdb.com/search?q=FC2-PPV-4567890&f=all`、`SSIS-999999` → HTTP 200，返回 `.empty-message`
- 宿主路由：`GET https://javdb.com/search_advanced?handleMissavSaved=1` 未登录时返回 HTTP 401（与 `Top250Plugin` / `HitShowPlugin` 同路由族，需 JavDB 登录态）。

据此一期采用**同源网页搜索**（`fetchJavdbPageHtml`），不猜测未实测的 App API JSON 字段。

## 方案

1. **透传真实分页顺序（不依赖 `savedAt`）**：`upsertMissavSaved` / `replaceMissavSaved` 批量覆盖同一时间戳，故在 `missav-saved-sync.ts` 改为按页码收集后升序展平并赋连续 `order`（0 起），写入 `missav_saved` 并作为可选 `order: string[]` 随 `jhs_missav_saved_data` 发布；兼容旧版无 `order` 快照（按字典序兜底并提示重同步）。
2. **精确放行路由与同步建容器**：`src/platform/runtime/page-context.ts` 新增 `isMissavSavedListPath()`，仅精确放行 `/search_advanced?handleMissavSaved=1` 为 `list` 语境（不放宽其他 `/search_advanced` 参数）；`src/bootstrap/boot.ts` 在 `processPlugins()` 前同步挂载空影片列表容器，使现有列表插件在异步填卡前即挂上监听。
3. **独立派生缓存与限速熔断**：新建独立 IndexedDB `JAV-JHS-MissavSavedCache`（不进 `vlt_inventory`，不进 `JAV-JHS-PersistentData` 自动备份），命中 TTL 30 天、未命中退避 24 小时。每页 40 条，仅查未缓存/过期项，并发上限 2、发包间隔 600ms；遇 403/429/503/Cloudflare/登录页立即熔断暂停并提示。
4. **精确番号匹配、搜索页结构校验与隔离占位卡**：`parseJavdbSearchPage()` 校验结果页至少存在列表容器或空状态节点（防止把 HTTP 200 的维护/跳转/软风控页误缓存为 `miss`），`normalizeCarNum(item.carNum, 'upper') === targetUpper` 精确匹配（多版本命中优先中字磁链/中字可播放），拒绝非 `/v/<id>` 链接与危险协议；占位卡使用独立 `.jhs-msl-placeholder` 类（不含 `.item`、封面、标题 `strong` 或 `a.box`），防止 `ListPagePlugin` 对占位卡弹「提取番号信息失败」toast 或误计入统计；槽位替换改为遍历 `children` 比对 `dataset.jhsMslCar`，避免无全局 `CSS` 环境报错。
5. **全站顶栏入口**：`JavdbMissavSavedPlugin` 调整 `pageTypes = []`，在顶栏 `#navbar-menu-hero .navbar-start` 幂等挂载「MissAV 收藏」入口，其余页面逻辑仍按各自语境门控。

## 实施（改动文件清单）

- `src/platform/runtime/page-context.ts`
- `src/platform/site/selectors.ts`（新增 `listScoreStars`）
- `src/bootstrap/boot.ts`
- `src/plugins/car-status-sync/missav-saved-db.ts`
- `src/plugins/car-status-sync/missav-saved-sync.ts`
- `src/plugins/car-status-sync/missav-saved-protocol.ts`
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-search.ts`（新增）
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-cache.ts`（新增）
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`（新增）
- `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin.ts`
- `src/components/car-status-sync/missav-saved-list.tsx`（新增）
- `src/styles/car-status-sync/javdb-missav-saved.css`
- `tests/missav-saved-list.test.ts`（新增）
- `tests/missav-saved-bridge.test.ts`
- `tests/missav-vlt-and-saved.test.ts`
- `tests/javdb-missav-saved.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/reference/plugin-catalog.md`、`docs/changes/README.md`、`docs/changes/08-ui-redesign/README.md`

## 执行验证记录

- **执行环境**：Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1`
- **验证命令与实际输出**：见最终回复与提交前门禁输出（覆盖定向单测、`build`、`lint`、`lint:css`、`check:structure`、`check:arch`、`check:selectors`、`check:docs`、`check:version`）。
- **已知限制**：
  1. 未获得登录态 JavDB / MissAV 浏览器会话，尚未在真实登录态浏览器中对 `/search_advanced?handleMissavSaved=1` 做端到端视觉截图验收（`dev-sandbox` 也未预置该宿主路由夹具）；
  2. 旧版 `jhs_missav_saved_data` 快照不含 `order`，升级后需在 MissAV 执行一次全量同步才会按收藏页顺序排列；
  3. `/api/v2/search` 与 `/api/v2/movies/search` 因需 App JWT，暂未接入。

## 后续验证建议

1. 登录 MissAV 执行一次「同步 MissAV 自身收藏」，确认 `jhs_missav_saved_data` 已生成 `order` 字段；
2. 登录 JavDB 打开顶栏「MissAV 收藏」，检查第 1 页卡片顺序、状态/清单标签叠加、预览弹窗/详情跳转、429 熔断与「继续查询」「重试未命中」「刷新本页」「清空缓存」按钮表现（含明暗双主题）；
3. 如后续希望走 App API JSON，在已登录态抓取一次 `/api/v2/search` 或 `/api/v2/movies/search` 实际响应体后增补可选通道。
