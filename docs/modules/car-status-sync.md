# Module / Context: car-status-sync

> 初版由重构流程从代码事实生成（文件清单 / 契约导出 / 白名单边 / 测试）；之后随本域演进手工维护。
> 规范依据：3.3（分层）、4.3（公开契约）、8.1（模块声明卡）、附录 A。

- **合规级别**：L3（全域，见 [全域 L3 分级决策](../decisions/full-l3-dev-frame.md)）
- **物理规模**：30 个 TS/TSX 文件
- **公开契约**：`car-status-sync.contract.ts`

## 1. 职责

本域是 JavDB/MissAV 增强工具箱中的一个边界模块；具体职责以目录内实现与下方文件清单为准。
**明确不负责**：其他域的规则、共享基座（`src/kernel`、`src/platform`）与组合根装配。

## 2. 文件与分层

### (根目录)

- `car-list-reader-plugin.ts`
- `car-status-columnar.ts`
- `car-status-db.ts`
- `car-status-db-io.ts`
- `car-status-journal.ts`
- `car-status-logger.ts`
- `car-status-publish.ts`
- `car-status-sync.contract.ts`
- `missav-card-meta.ts`
- `missav-renderer.ts`
- `missav-saved-db.ts`
- `missav-saved-parse.ts`
- `missav-saved-protocol.ts`
- `missav-saved-sync.ts`
- `missav-status-consume.ts`
- `missav-status-tag-plugin.ts`
- `missav-sync-menus.ts`
- `missav-vlt-db.ts`
- `vlt-sync-protocol.ts`

### domain/

- `domain/car-status-config.ts`

### javdb-saved/

JavDB 侧消费 MissAV 原生收藏镜像（只读）：列表/首页卡片心形角标、内联标签与筛选，以及详情页 `.movie-panel-info` 收藏状态行（单/多变体直达链接，独立于 `#otherSiteBox`）。

- `javdb-saved/javdb-missav-saved-plugin.ts`
- `javdb-saved/javdb-missav-saved-render.ts`
- `javdb-saved/missav-saved-list-cache.ts`
- `javdb-saved/missav-saved-list-filter-index.ts`
- `javdb-saved/missav-saved-list-page.ts`
- `javdb-saved/missav-saved-list-progress.ts`
- `javdb-saved/missav-saved-list-queue.ts`
- `javdb-saved/missav-saved-list-rate-limit.ts`
- `javdb-saved/missav-saved-list-search.ts`
- `javdb-saved/missav-saved-list-window.ts`

## 3. 公开契约（跨域唯一入口）

跨上下文只能通过这些导出通信（R4 门禁强制）：

- `@plugins/car-status-sync/car-status-columnar`：`buildJavdbUrl`、`columnarToFlat`
- `@plugins/car-status-sync/car-status-db-io`：`exportLocalDB`、`importLocalDB`
- `@plugins/car-status-sync/car-status-publish`：`publishFullSnapshot`
- `@plugins/car-status-sync/car-status-publish`：`PublishFailureReason`
- `@plugins/car-status-sync/domain/car-status-config`：`STATUS_CONFIG`
- `@plugins/car-status-sync/javdb-saved/javdb-missav-saved-render`：`MISSAV_SAVED_INDEX_EVENT`、`applyMissavSavedIndex`
- `@plugins/car-status-sync/missav-renderer`：`isVideoPage`
- `@plugins/car-status-sync/missav-saved-sync`：`syncAllMissavSavedPages`
- `@plugins/car-status-sync/vlt-sync-protocol`：`publishVltSnapshot`

## 4. 上下文关系（实际协作边）

**出边（本域依赖）**：

- → `video-lists-tag`（1 条，处置：`keep-contract`）

**入边（依赖本域）**：

- ← `missav-status-filter`（2 条，处置：`keep-contract`）
- ← `missav-auto-page`（1 条，处置：`keep-contract`）
- ← `setting`（1 条，处置：`keep-contract`）
- ← `filter-surface`（1 条，处置：`keep-contract`；只读转接第五栏筛选）

权威登记：[`arch/boundary-whitelist.json`](../../arch/boundary-whitelist.json)。

## 5. 数据归属与一致性

存储键与聚合归属见 [`ARCHITECTURE.md`](../../ARCHITECTURE.md) §4.3。
GM 存储无事务、无唯一约束的缺口已在该文档登记，本域不另行假设更强保证。

## 6. 相关测试

- `tests/javdb-missav-saved.test.ts`
- `tests/batch-concurrency-and-bridge.test.ts`
- `tests/missav-saved-bridge.test.ts`
- `tests/missav-saved-list.test.ts`
- `tests/missav-vlt-and-saved.test.ts`