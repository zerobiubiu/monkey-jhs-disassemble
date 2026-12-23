# Module / Context: missav-card-group

> 初版由重构流程从代码事实生成（文件清单 / 契约导出 / 白名单边 / 测试）；之后随本域演进手工维护。
> 规范依据：3.3（分层）、4.3（公开契约）、8.1（模块声明卡）、附录 A。

- **合规级别**：L3（全域，见 [全域 L3 分级决策](../decisions/full-l3-dev-frame.md)）
- **物理规模**：2 个 TS/TSX 文件
- **公开契约**：无（无跨域消费者）

## 1. 职责

MissAV 列表页同番号卡片折叠：同一 `div.grid` 内「番号相同 + 标题兼容」的卡片
按版本优先级保留主卡可见，其余成员折叠为「同番号 +N · 展开」，展开后紧随主卡并排对比。

全部操作控件都嵌在封面左上角，不撑高卡片、不在网格上方塞独立灰条：
- 主卡封面左上角叠层胶囊 `.jhs-missav-group-toggle`（折叠态 `+N`、展开态 `收起`）；
- 展开成员封面左上角静默角标 `.jhs-missav-group-member-pill`（`2/3`）；
- 页面存在筛选栈时，栈末尾追加无框静默开关 `.jhs-missav-group-inline-toggle`；
- 另注册油猴菜单「合并同番号：切换开 / 关」作为全局入口（首页无筛选栈时用）。
- 折叠态主卡底部信息区聚合显示组内 MissAV 收藏状态（`.jhs-missav-group-saved-badge`）：多收藏显示 `×N`，不含暴露主卡时切换虚线模式（`.is-dashed`）；展开后移除聚合节点并还原各卡片原生状态，不改写 `data-missav-saved`。

收藏页不启用，陈列顺序与筛选可见性优先。

**明确不负责**：其他域的规则、共享基座（`src/kernel`、`src/platform`）与组合根装配。

## 2. 文件与分层

### (根目录)

- `missav-card-group-plan.ts`（纯计划：变体优先级、标题兼容、分组与标签格式化）
- `missav-card-group-plugin.ts`（DOM 折叠/还位、筛选联动、生命周期）

## 3. 公开契约（跨域唯一入口）

本域当前没有跨域消费者，故无契约导出。

## 4. 上下文关系（实际协作边）

**出边（本域依赖）**：无跨域边（仅依赖 `src/platform/`、`src/components/` 与 `src/styles/`）。

权威登记：[`arch/boundary-whitelist.json`](../../arch/boundary-whitelist.json)。

## 5. 数据归属与一致性

无自有持久数据；折叠状态只存在于内存，销毁或重算按注释锚点还位。

## 6. 相关测试

- `tests/missav-card-group.test.ts`