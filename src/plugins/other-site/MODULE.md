# Module / Context: other-site

> 初版由重构流程从代码事实生成（文件清单 / 契约导出 / 白名单边 / 测试）；之后随本域演进手工维护。
> 规范依据：3.3（分层）、4.3（公开契约）、8.1（MODULE.md）、附录 A。

- **合规级别**：L3（全域，见 [ADR-0001](../../../../docs/decisions/0001-full-l3-dev-frame.md)）
- **物理规模**：13 个 TS/TSX 文件
- **公开契约**：`other-site.contract.ts`

## 1. 职责

本域是 JavDB/MissAV 增强工具箱中的一个边界模块；具体职责以目录内实现与下方文件清单为准。
**明确不负责**：其他域的规则、共享基座（`src/kernel`、`src/platform`）与组合根装配。

## 2. 文件与分层

### (根目录)

- `osp-enabled-sites.ts`
- `osp-filter-bar.ts`
- `osp-preload-items.ts`
- `osp-preload-observer.ts`
- `osp-preload-panel.tsx`
- `osp-preload-tasks.ts`
- `osp-preload.tsx`
- `osp-probe.tsx`
- `osp-visit-count.ts`
- `other-site.contract.ts`

### domain/

- `domain/osp-helpers.ts`
- `domain/osp-preload-order.ts`
- `domain/osp-types.ts`

## 3. 公开契约（跨域唯一入口）

跨上下文只能通过这些导出通信（R4 门禁强制）：

- `@plugins/other-site-plugin`：`OtherSitePlugin`
- `@plugins/other-site/osp-filter-bar`：`buildFilterBar`、`refreshScopedPreloadFilter`

## 4. 上下文关系（实际协作边）

**出边（本域依赖）**：

- → `list-page`（1 条，处置：`keep-contract`）

**入边（依赖本域）**：

- ← `list-page`（1 条，处置：`extract-readonly`）

权威登记：[`arch/boundary-whitelist.json`](../../../../arch/boundary-whitelist.json)。

## 5. 数据归属与一致性

存储键与聚合归属见 [`docs/architecture/README.md`](../../../../docs/architecture/README.md) §6。
GM 存储无事务、无唯一约束的缺口已在该文档登记，本域不另行假设更强保证。

## 6. 相关测试

无命名匹配的专项测试（覆盖率以 `bun run test` 全量结果为准）。
