# Module / Context: auto-page

> 初版由重构流程从代码事实生成（文件清单 / 契约导出 / 白名单边 / 测试）；之后随本域演进手工维护。
> 规范依据：3.3（分层）、4.3（公开契约）、8.1（MODULE.md）、附录 A。

- **合规级别**：L3（全域，见 [ADR-0001](../../../../docs/decisions/0001-full-l3-dev-frame.md)）
- **物理规模**：3 个 TS/TSX 文件
- **公开契约**：`auto-page.contract.ts`

## 1. 职责

本域是 JavDB/MissAV 增强工具箱中的一个边界模块；具体职责以目录内实现与下方文件清单为准。
「加载全部」与自动瀑布流共用的 `loadNextPage` 入口在用户按开卡片 `/v/` 预览时暂停续页
（2.5s 交互窗口，可见预览 iframe 时延长、上限 15s；并发调用只放行一个等待者），
预览稳定后自动恢复；实现与取证见 `docs/151-load-all-preview-pause-and-pagination-observer.md`。
**明确不负责**：其他域的规则、共享基座（`src/kernel`、`src/platform`）与组合根装配。

## 2. 文件与分层

### (根目录)

- `ap-cross-sort.ts`
- `ap-fetch.ts`
- `ap-scroll.ts`

## 3. 公开契约（跨域唯一入口）

本域当前没有跨域消费者，故无契约导出；契约文件保留为占位与未来入口。

## 4. 上下文关系（实际协作边）

无跨域依赖（上游与下游均为空）。

## 5. 数据归属与一致性

存储键与聚合归属见 [`docs/architecture/README.md`](../../../../docs/architecture/README.md) §6。
GM 存储无事务、无唯一约束的缺口已在该文档登记，本域不另行假设更强保证。

## 6. 相关测试

- `tests/auto-page-cross-sort.test.ts`
- `tests/auto-page-load-all.test.ts`
- `tests/missav-auto-page.test.ts`
