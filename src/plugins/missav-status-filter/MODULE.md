# Module / Context: missav-status-filter

> 初版由重构流程从代码事实生成（文件清单 / 契约导出 / 白名单边 / 测试）；之后随本域演进手工维护。
> 规范依据：3.3（分层）、4.3（公开契约）、8.1（MODULE.md）、附录 A。

- **合规级别**：L3（全域，见 [ADR-0001](../../../../docs/decisions/0001-full-l3-dev-frame.md)）
- **物理规模**：4 个 TS/TSX 文件
- **公开契约**：`missav-status-filter.contract.ts`

## 1. 职责

本域在 MissAV 列表页注入三栏筛选栈（状态 / MissAV 原生收藏 / JavDB 归属清单），复用共享三态筛选引擎并在 cell 级与其他筛选取交集；状态栏额外按封面右下角 `.jhs-missav-user-rating[data-score]` 筛选已观看星级。收藏同步入口只在油猴脚本菜单，筛选栏内不摆放「同步收藏」按钮。
**明确不负责**：其他域的规则、共享基座（`src/kernel`、`src/platform`）与组合根装配。

## 2. 文件与分层

### (根目录)

- `missav-status-filter-plugin.ts`
- `mstf-apply.ts`
- `mstf-collect.ts`
- `mstf-render.ts`

## 3. 公开契约（跨域唯一入口）

本域当前没有跨域消费者，故无契约导出；契约文件保留为占位与未来入口。

## 4. 上下文关系（实际协作边）

**出边（本域依赖）**：

- → `car-status-sync`（2 条，处置：`keep-contract`）

权威登记：[`arch/boundary-whitelist.json`](../../../../arch/boundary-whitelist.json)。

## 5. 数据归属与一致性

存储键与聚合归属见 [`docs/architecture/README.md`](../../../../docs/architecture/README.md) §6。
GM 存储无事务、无唯一约束的缺口已在该文档登记，本域不另行假设更强保证。

## 6. 相关测试

- `tests/missav-status-filter-ui.test.ts`
- `tests/missav-status-filter.test.ts`
