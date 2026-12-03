# 78. 详情页元数据链接访问记录缺失修复

> **文档类型**：🧾 变更记录
> **文档状态**：✅ 已执行
> **影响范围**：`VisitHistoryPlugin`（访问记录写入与悬浮显示）、`PersistentDataStore`（新增 namespace 回读）、详情页元数据面板容器选择
> **前置文档**：`14-visit-history-no-limit-and-fallback-lookup.md`
> **替代文档**：无
> **生效版本**：v1.53.4

## 1. 背景

详情页元数据面板（`body > section > … > nav`）中的番號/導演/片商/系列/類別/演員等链接，悬浮时有时显示「无访问记录」，即使用户确实访问过。

排查后确认是三个叠加原因：

1. **本页内存镜像滞后**：访问记录存于持久数据 IndexedDB，插件读取的是本页内存镜像。详情页链接被 `DetailPagePlugin` 加上 `target="_blank"`，访问发生在新标签页；或从其他标签页访问、经浏览器后退从 bfcache 恢复 —— 这些路径下本页镜像都不会自动收到对方写入，hover 读到的是旧快照。
2. **整表替换会丢记录**：`recordVisit()` 原本「读镜像 → 加当前路径 → `replacePersistentMap` 整体替换」。镜像滞后时，整体替换会把**其他页面刚写入的访问记录抹掉**，造成此后长期「无记录」。
3. **绑定面偏窄**：容器用硬编码 `div:nth-child(2)` 选择器，链接用注入时的静态快照逐个绑 `mouseenter`；站点结构微调或链接晚渲染时不会挂上 tooltip。另：链接与 `location.pathname` 可能只差结尾斜杠，原查询不归一化。

## 2. 方案与设计决策

- **记录改为单条写入**：`writePersistentEntry('visitHistory', path, Date.now())`，只写当前条目，不用镜像整体覆盖，根除「抹掉他人记录」。
- **按需回读后端**：`PersistentDataStore.refreshNamespace(namespace)` 先 flush 本页待写队列，再通过 `namespace` 索引（`loadNamespaceRecords`）只读目标 namespace 并替换镜像；hover/pageshow/软导航时调用，带 in-flight 去重 + 同 namespace 1.5s 节流；回读完成后**立即回调重绘**，不等 500ms tick。
- **覆盖 Turbo 软导航**：JavDB 采用 Turbo 时软导航不重跑 `handle`，额外监听 `turbo:load` 与 `popstate` 补记访问、回读并重挂 tooltip（容器已挂过则跳过）。
- **容器走注册表 + 事件委托**：容器优先 `siteSelector('detailReviewNav')`（即用户定位的 `nav`），回退 `detailVideoMetaPanel`、`.movie-panel-info`；在容器上用 `mouseover/mouseout` 委托匹配 `.panel-block .value a[href]`，后加的链接同样生效，bfcache 无需重绑。
- **时间分级拉大且按严重度配色**：`describeVisitAge` 纯函数统一产出文案与等级 —— <1 天安全（safe）、<3 天警告（warn1）、<7 天更深（warn2）、<30 天更深（warn3）、≥30 天最严重（danger，显示具体日期）；对应 `jhs-visit-tooltip--safe/warn1/warn2/warn3/danger`。背景逐档加压（amber-100 → orange-100 → orange-200 → red-100），并对所有非安全档统一加「⚠」前置符号提供非颜色线索；文本对比度 6.37:1–7.29:1（无记录 4.76:1）。
- **路径归一化**：`lookupVisitTime` 同时尝试原路径与「加/去结尾斜杠」变体（保留原精确优先与同 pathname 前缀回退、边界校验）。
- **旧存储路径不变**：持久数据未激活时仍走 localStorage 兼容读写（其本身跨标签同步，无需回读）。

## 3. 实施清单

- `src/core/storage/persistent-data-backend.ts`：新增可选 `loadNamespaceRecords(namespace)`（IndexedDB 走 `index('namespace').getAll`）；未实现时回退全量读取。
- `src/core/storage/persistent-data-store.ts`：新增 `refreshNamespace<T>(namespace)`（flush → 按 namespace 读取 → 仅替换目标 namespace 镜像）。
- `src/plugins/visit-history-plugin.ts`
  - `recordVisit` 改为 `writePersistentEntry` 单条写入；
  - 新增 `refreshHistory(onRefreshed?)`（`isActive` 时回读；进行中去重 + 1.5s 节流；完成后立即执行等待中的重绘回调）；
  - 新增 `bindSoftNavigation`（`turbo:load` / `popstate`）补记访问、回读与重挂；
  - `pageshow` 恢复时记录 + 回读；hover 时先回读并在完成回调里重绘（不必等 tick）；
  - `injectMetaLinkTooltips` 改为容器事件委托，容器选择走注册表与回退链；
  - `lookupVisitTime` 增加结尾斜杠等价；
  - 新增导出的纯函数 `describeVisitAge(visitedAt, now?)`（分级阈值 1/3/7/30 天，未来时间按 0 差钳制），tooltip 文案与等级统一由它产出。
- `src/styles/visit-history-tooltip.css`：按 `safe/warn1/warn2/warn3/danger` 重做配色与边框。
- 测试：新增 `tests/persistent-namespace-refresh.test.ts`（5 项）、`tests/visit-history-tiers.test.ts`（6 项：分级边界 + 非颜色线索）；`tests/visit-history-lookup.test.ts` 增 4 项斜杠等价用例；`tests/vlt-watch-removal.test.ts` 断言改为「中间态保持原勾选」。

## 4. 后续验证建议

1. 详情页把「演員」链接在新标签页打开并访问后，回到原详情页 hover：应显示刚访问时间（此前会「无访问记录」）。
2. 浏览器后退从 bfcache 返回详情页，hover 刚才访问过的链接：应显示时间。
3. 两个标签页交替访问不同演员页，回到任一详情页 hover 两者：都应显示各自记录（验证互不覆盖）。
4. 站点结构改版（nav 层级变化）时确认 tooltip 仍挂载（注册表容器 + 委托）。

## 5. 执行验证记录

### 执行环境
Windows x64、Bun 1.4.5、Vite 8.2.1、Vitest 4.1.10、ESLint 10.8.1、Stylelint 17.14.1、TypeScript 6。未安装新依赖。

### 验证命令
1. `bunx tsc -b`
2. `bun run lint && bun run lint:css`
3. `bunx vitest run tests/persistent-namespace-refresh.test.ts tests/visit-history-lookup.test.ts tests/visit-history-tiers.test.ts tests/list-panel-pending-state.test.ts tests/vlt-server-pending-state.test.ts tests/vlt-list-intent.test.ts tests/vlt-reconcile-intent.test.ts`
4. `bun run build`
5. `bun run check:version && bun run check:docs && bun run check:structure && bun run check:selectors`
6. 定向回归后跑全量 `bun run test`

### 实际输出
- `tsc -b`：通过（无输出）。
- `lint` / `lint:css`：通过，0 errors / 0 warnings。
- 定向测试：7 个文件 / 66 项通过（persistent-namespace-refresh 5 项、visit-history-tiers 6 项、visit-history-lookup 新增 4 项斜杠等价，其余为既有用例）。
- 全量测试：87 文件 / 1012 项中 1010 项通过；仅 `tests/setting/backup-extra-restore.test.ts` 2 项失败，为 doc/70、doc/71 已记录的 Node v26 `localStorage` spy 差异（与本轮无关）。
- `build`：通过，产物头部 `@version 1.53.4`。
- `check:version`：OK（1.53.4 = 1.53.4）；`check:docs` / `check:structure` / `check:selectors`：OK（选择器字面量 240）。

### 前端或调用方验证
- 视觉核对：用真实 `visit-history-tooltip.css` 生成独立预览页（Chrome devtools MCP 截图），六种状态按 green → amber → orange → deep orange → red 递增呈现，四档非安全状态均带「⚠」且肉眼可区分；文本对比度 6.37:1–7.29:1（无记录 4.76:1）均 ≥4.5:1。

### 验证结论
写入不再整表覆盖、hover/pageshow 可回读后端、容器与链接绑定面扩大、斜杠变体归一；单元测试覆盖回读与查询口径。

### 已知限制
1. 未在真实登录态站点做多标签页/bfcache/Turbo 软导航手工链路验收；以单测覆盖回读与匹配逻辑。
2. 1.5s 节流与回读完成后的即时重绘属时序行为，未做定时器级单测；hover 连刷时以「最多滞后 1.5s + 500ms tick 自愈」兜底。