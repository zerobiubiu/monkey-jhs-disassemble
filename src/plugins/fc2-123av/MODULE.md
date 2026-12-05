# Module / Context: fc2-123av

> 初版由重构流程从代码事实生成（文件清单 / 契约导出 / 白名单边 / 测试）；之后随本域演进手工维护。
> 规范依据：3.3（分层）、4.3（公开契约）、8.1（MODULE.md）、附录 A。

- **合规级别**：L3（全域，见 [ADR-0001](../../../../docs/decisions/0001-full-l3-dev-frame.md)）
- **物理规模**：3 个 TS/TSX 文件
- **公开契约**：无（本域无跨域消费者；同域内直接引用实现文件）

## 1. 职责

本域是 JavDB/MissAV 增强工具箱中的一个边界模块；具体职责以目录内实现与下方文件清单为准。
**明确不负责**：其他域的规则、共享基座（`src/kernel`、`src/platform`）与组合根装配。

## 2. 文件与分层

### (根目录)

- `fc2-browse.tsx`
- `fc2-detail.tsx`

## 3. 公开契约（跨域唯一入口）

本域当前没有跨域消费者，因此**不设契约文件**：同域内的 `fc2-by-123av-plugin` 直接引用
`fc2-browse` / `fc2-detail`。若未来被其他上下文消费，再按规范 4.3 建立
`fc2-123av.contract.ts` 并登记白名单。

## 4. 上下文关系（实际协作边）

**入边（依赖本域）**：

- ← `fc2-by-123av`（1 条，处置：`lift-composition`）

权威登记：[`arch/boundary-whitelist.json`](../../../../arch/boundary-whitelist.json)。

## 5. 数据归属与一致性

存储键与聚合归属见 [`docs/architecture/README.md`](../../../../docs/architecture/README.md) §6。
GM 存储无事务、无唯一约束的缺口已在该文档登记，本域不另行假设更强保证。

## 6. 相关测试

无命名匹配的专项测试（覆盖率以 `bun run test` 全量结果为准）。
