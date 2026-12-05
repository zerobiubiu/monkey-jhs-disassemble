# Module / Context: filter-surface

> 只读筛选门面（P1-3a 引入）。手工维护。
> 规范依据：4.3（公开契约 / 只读投影独立上下文）、8.1（MODULE.md）。

- **合规级别**：L3（全域，见 [ADR-0001](../../../../docs/decisions/0001-full-l3-dev-frame.md)）
- **物理规模**：1 个 TS 文件（契约）
- **公开契约**：`filter-surface.contract.ts`

## 1. 职责

为**只读消费方**（目前是列表页「每周推荐」浮层）提供筛选栏的构建与刷新门面：
转接状态/星级筛选、站点原生标签筛选、外站预加载筛选三套能力。

**明确不负责**：不持有存储、不写任何筛选域状态、不定义筛选规则本身。

## 2. 文件与分层

### (根目录)

- `filter-surface.contract.ts`

## 3. 公开契约（跨域唯一入口）

- `applyStatusFilter` / `buildStatusFilterBar`（状态与星级）
- `SITE_TAG_HIDDEN_ATTR` / `refreshSiteTagFilterBar`（站点原生标签）
- `buildPreloadFilterBar` / `refreshScopedPreloadFilter`（外站预加载）
- 类型 `OtherSitePlugin`

## 4. 上下文关系（实际协作边）

- **出边**：→ `status-tag-filter`、`site-tag-filter`、`other-site`（各 1 条，keep-contract）
- **入边**：← `list-page`（1 条，keep-contract）

权威登记：[arch/boundary-whitelist.json](../../../../arch/boundary-whitelist.json)。

## 5. 数据归属与一致性

无自有数据；只读取筛选域在 DOM 上呈现的状态。存储缺口见
[docs/architecture/README.md](../../../../docs/architecture/README.md) §6。

## 6. 相关测试

- `tests/list-mount.test.ts`（筛选栏挂载顺序与作用域）
- `tests/filter-live-sync.test.ts`、`tests/filter-chip-interactions.test.ts`
