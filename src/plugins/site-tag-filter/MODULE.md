# Module / Context: site-tag-filter

> 初版由重构流程从代码事实生成（文件清单 / 契约导出 / 白名单边 / 测试）；之后随本域演进手工维护。
> 规范依据：3.3（分层）、4.3（公开契约）、8.1（MODULE.md）、附录 A。

- **合规级别**：L3（全域，见 [ADR-0001](../../../../docs/decisions/0001-full-l3-dev-frame.md)）
- **物理规模**：5 个 TS/TSX 文件
- **公开契约**：`site-tag-filter.contract.ts`

## 1. 职责

本域是 JavDB/MissAV 增强工具箱中的一个边界模块；具体职责以目录内实现与下方文件清单为准。
**明确不负责**：其他域的规则、共享基座（`src/kernel`、`src/platform`）与组合根装配。

## 2. 文件与分层

### (根目录)

- `site-tag-filter-plugin.ts`
- `site-tag-filter.contract.ts`
- `stgf-apply.ts`
- `stgf-collect.ts`
- `stgf-ui.ts`

## 3. 公开契约（跨域唯一入口）

跨上下文只能通过这些导出通信（R4 门禁强制）：

- `@plugins/site-tag-filter/stgf-collect`：`SITE_TAG_HIDDEN_ATTR`
- `@plugins/site-tag-filter/stgf-ui`：`refreshSiteTagFilterBar`

## 4. 上下文关系（实际协作边）

**入边（依赖本域）**：

- ← `list-page`（1 条，处置：`extract-readonly`）

权威登记：[`arch/boundary-whitelist.json`](../../../../arch/boundary-whitelist.json)。

## 5. 数据归属与一致性

存储键与聚合归属见 [`docs/architecture/README.md`](../../../../docs/architecture/README.md) §6。
GM 存储无事务、无唯一约束的缺口已在该文档登记，本域不另行假设更强保证。

## 6. 相关测试

- `tests/site-tag-filter.test.ts`
