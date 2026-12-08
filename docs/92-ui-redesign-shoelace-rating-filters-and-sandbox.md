# 92 · UI 重设计：Shoelace 设置中心、评分/叠层徽标、筛选栈紧凑行与本地沙盒（v2.9.0）

> **文档类型**：变更记录
> **状态**：已执行
> **生效版本**：v2.9.0
> **影响范围**：设置中心（弹层壳层 / 侧栏 / 全部面板 / 表单控件）、列表页与推荐浮层筛选栈顺序、MissAV 状态与评分徽标、MissAV 同番号折叠控件、本地开发验证站
> **前置文档**：`docs/71-filter-interaction-and-always-on-vlt-sync.md`、`docs/72-filter-stack-layout-refinement.md`、`docs/73-filter-stack-frameless-canvas.md`、`docs/91-cross-site-missav-saved-score-and-group.md`

## 1. 背景

v2.8.0 完成 MissAV 原生收藏跨站镜像与同番号折叠后，实际界面出现三类结构性问题：

1. 设置中心仍沿用自绘表单控件（原生 input/select/checkbox 包装），焦点环、禁用态、暗色对比度与浮层层级各自实现，改一处面板要同步改多份 CSS；
2. 列表页筛选栏顺序由 `status → vlt → preload → siteTag` 平铺，MissAV 收藏栏为第五行，四行以上筛选在首屏占据过多垂直空间；推荐浮层虽然复用同一批筛选栏，但浮层内的挂载逻辑仍是独立实现，没有紧凑行；
3. MissAV 卡片右上角状态徽标同时承载状态文案与星级，标签被拉长并与站点原生徽标抢位；同番号折叠控件在网格上方有独立灰条，与「封面左上角操作」的产品意图不一致。

本轮按 Wave 0（基线冻结与组件盘点）→ Wave 1（设置中心 + 筛选栈）→ Wave 2（MissAV 徽标与叠层）→ Wave 3（跨边界收口、文档与门禁）推进，目标是在不改业务规则的前提下完成 UI 结构与组件体系升级。

## 2. 改造方案（7 项）

### 2.1 设置中心迁移 Shoelace 组件体系

- 新增 `src/platform/ui/shoelace/setup.ts`：顶层**静态副作用 import** 按需注册 8 个组件（switch / input / select / option / textarea / button / badge / tooltip）。静态引入保证 `vite-plugin-monkey` 维持 IIFE 产物，不切 SystemJS 通道。
- 官方 light/dark 主题的 `:root` / `:host` 选择器在构建期收窄到 `.jhs-settings-shell`，`--sl-*` 变量与 `color-scheme` 不泄漏到宿主页面；品牌主色 `#6c96cf` 与浮层 `z-index` 经变量覆写（必须高于 layer.js 动态层级）。
- 新增 `src/types/shoelace.d.ts` 声明自定义元素标签，避免 `any`。

### 2.2 设置弹层与面板重写

- 壳层：`setting-shell.ts` 在弹层打开后为根节点挂 `sl-theme-light` / `sl-theme-dark`；`setting-dialog.tsx` 改为 220px 图标侧栏（搜索 + 三组 12 个面板、16×16 线性图标）+ 独立滚动主区（内部限宽 720px 居中）+ 脏态指示底栏。
- 新增 `panel-header.tsx` / `panel-icon.tsx` 统一面板标题与图标；12 个 `setting-panels/*.tsx` 全部改用 `sl-switch` / `sl-input` / `sl-select` / `sl-textarea` / `sl-button` / `sl-badge`。
- 新增 `setting-control-io.ts` 统一读写 Shoelace 控件值（`sl-select` 的 `value` setter 不同步 `sl-option.selected`，程序化回填后必须走选中态同步）；`setting-form-bind.ts` / `setting-form-load.ts` 改为按新控件契约绑定与装载。
- 颜色全部走语义变量，移除面板内写死色值。

### 2.3 筛选栈顺序权威重排

- `FILTER_BAR_PRIORITY` 改为：状态（含星级）10 → 视频清单 20 → 预加载 30 → 网站标签 40 → MissAV 收藏 50。
- `placeFilterBar(container, bar, priority)` 成为主列表与命名空间范围（推荐浮层）共用的唯一插序实现；紧凑行按 `COMPACT_ROW_PRIORITY = 30` 参与栈级排序，白名单外的后续新栏（如 priority 60）自然落到紧凑行之后，绝不误入行内。

### 2.4 三栏同行紧凑行与推荐浮层同构

- 白名单三栏（预加载 / 网站标签 / MissAV 收藏）收进 `.jhs-filter-compact-row` 同行排列；行内各栏取消整行独占与底线，相邻栏以克制竖线分隔；窄容器（≤520px）转为纵向堆叠。
- `mountScopedFilterBar` 改为委托 `placeFilterBar`，并补绑 `bindCompactRowSupport`（行内空白双击清空、行外变更事件桥），使 `.jhs-weekly-recommend-filters` 与主列表拥有完全一致的「状态 → 视频清单 → 紧凑行」结构。
- 预加载栏的计数刷新监听从 `bar.parentElement` 升级为 `bar.closest('.jhs-filter-stack, .jhs-weekly-recommend-filters') ?? bar.parentElement`：行内栏的父级是紧凑行，必须就近取到栈级容器才能收到行外（状态/清单）栏的变更事件。

### 2.5 MissAV 评分徽标与状态徽标分离

- 状态徽标固定在封面右上角 `.missav-status-tag`，`min-width: 80px` + `width: auto`，只承载状态文案。
- 已观看评分独立渲染到封面右下角 `.jhs-missav-user-rating`（叠在站点原生时长徽标正上方）：明确分值（含 0 星）显示 `★ N`，未知评分显示绿色 `已看`，与 JavDB 侧 `.jhs-user-rating` 同一展示口径；评分变化才重绘。
- MissAV 筛选状态栏据 `data-score` 提供星级芯片。

### 2.6 同番号折叠控件改为封面左上角叠层

- 删除网格上方的全局切换条，全部控件嵌入封面左上角，不撑高卡片：
  - 主卡 `.jhs-missav-group-toggle`：折叠态 `+N`、展开态 `收起`；
  - 展开成员 `.jhs-missav-group-member-pill`：静默角标 `2/3`；
  - 页面有筛选栈时，栈末尾追加无框静默开关 `.jhs-missav-group-inline-toggle`；
  - 另注册油猴菜单「合并同番号：切换开 / 关」作为全局入口。
- 折叠胶囊点击在捕获阶段 `preventDefault + stopPropagation`，不触发预览弹窗与站点 Alpine 卡片委托。
- 清理 `missav-grid-cell` 中已不再注入的 `jhs-missav-detail-javdb-badge` 豁免类名。

### 2.7 本地开发验证站、列表交互增强与沙盒实测收口

- 新增 `scripts/dev-sandbox.ts`（`bun run dev:sandbox`）：离线仿真站点，双子域 `javdb.localhost` / `missav.ws.localhost`，7 个 `@require` 库从本机 `node_modules` 提供，不改夹具文件（分页偏移与脚本注入仅在内存改写响应），GM 存储由服务端持有并经 SSE 跨子域实时广播；默认端口 4179（`SANDBOX_PORT` 覆盖）。
- JavDB 列表评分显示与详情页同步：明确 `0星` 渲染为 `★ 0`，绿底 `已看` 仅保留给本地 `score === undefined` 的未知评分记录；详情页打开时若脚本已读且无评分、网站已看并有具体分值（含 0 星），静默采纳网站分值落库，不再弹冲突确认框（脚本已有明确分值或状态大类不一致仍弹窗确认）。
- JavDB 封面左下角 MissAV 收藏胶囊：`JavdbMissavSavedPlugin` 列表/首页卡片徽标由底部独立行迁至封面左下角磨砂胶囊（`♥ MissAV` / `♥ MissAV ×N`），与右下角 `.jhs-user-rating` 对称且不增加卡片高度；同步移除 MissAV 视频详情页 h1 区的 JavDB 状态徽标，并修复 `missav-paths.ts` `isVideoDetailPath` 误将 `chinese-subtitle` / `today-hot` 等列表路径判成详情页的问题。
- JavDB 视频流全选刷新：`BatchSelection.selectAll()` 在「连续再次全选」或「当前可见项已全部处于选中态」时，执行清空再全选当前可见卡片（同时排除 `display: none` 与 `visibility: hidden` 隐藏项），按钮点击与 `batch-select-all` 快捷键共用同一路径，避免隐藏卡片滞留选中态。
- JavDB 分页栏省略号补全与横向滚轮滚动：`KeyPageTurningPlugin` 扩展至非详情页全范围（`['list', 'home', 'fc2', 'unknown']`），新增 `pagination-expand.ts` 与 `pagination-scroll.css` 展开任意两个数字页之间的 `.pagination-ellipsis`（保留原有查询参数、保留末尾未知总页数省略号、跳过 Top250）、当前页纯 `scrollLeft` 水平居中、`mask-image` 两侧溢出淡出与悬停纵向滚轮映射横向滚动；通过 `MutationObserver` 兼容 `AutoPagePlugin` 瀑布流替换分页栏后的自动重增强。
- 沙盒实测抓出的收口小修：
  - `setting-shell.ts` / `setting-plugin.tsx` 新增 `toLayerElement()` 解包 `layui-layer` 回调传入的 jQuery 包装对象，修复设置弹层初始化 `TypeError`；
  - `base-panel.tsx` 的 `videoQuality` 补 `placeholder="默认（自动最高画质）"`，`setting-shell.ts` 搜索命中后自动滚动当前面板首个命中行入视口；
  - `.jhs-filter-compact-row` 去掉换行后残留的左竖线与左内边距，改为干净 `gap` 流式换行；
  - `pagination-scroll.css` 显式加 `list-style: none; margin: 0;` 与 `position: relative`，消除无 reset 场景圆点并修正 `offsetLeft` 基准；
  - 列存导入 `columnarToFlat(data, data.schemaVersion)` 透传快照协议版本（v3 的 0 星不丢）；站点原生标签与 MissAV 收藏栏补齐 `data-missav-saved-hidden` 交集属性。

## 3. 与 doc/72、doc/73 的关系（演进说明）

- `docs/72-filter-stack-layout-refinement.md` 与 `docs/73-filter-stack-frameless-canvas.md` 确立的「无底无外框、subgrid 列对齐、暗色/窄屏自适应」结论**继续有效**，本轮未回退。
- 本轮更新的是**行结构与顺序**：72/73 描述的「四栏各占一行」在 v2.9.0 变为「状态 → 视频清单 → 紧凑行（预加载 / 网站标签 / MissAV 收藏 三栏同行）」；紧凑行仍沿用 72/73 的列对齐与无框透贴原则，仅在行内改为 flex 流式排列并保留窄容器纵向堆叠。以此文作为对 72/73 布局结论的**补充更新**（不改写原文档）。

## 4. 改动文件清单

### 4.1 设置中心

- 新增：`src/platform/ui/shoelace/setup.ts`、`src/types/shoelace.d.ts`、`src/components/setting/panel-header.tsx`、`src/components/setting/panel-icon.tsx`、`src/components/setting/setting-shell.ts`、`src/plugins/setting/setting-control-io.ts`
- 修改：`src/components/setting/setting-dialog.tsx`、`setting-button.tsx`、`setting-color-row.tsx`、`setting-input.tsx`、`setting-row.tsx`、`setting-section.tsx`、`setting-select.tsx`、`setting-toggle.tsx`、`video-quality-option.tsx`
- 修改：`src/components/setting-panels/*.tsx`（12 个面板）、`src/plugins/setting-plugin.tsx`、`src/plugins/setting/setting-form-bind.ts`、`src/plugins/setting/setting-form-load.ts`、`src/styles/setting-plugin.css`

### 4.2 筛选栈

- 修改：`src/platform/site/list-mount.ts`（优先级/紧凑行/`placeFilterBar`/事件桥）、`src/platform/site/filter-scope.ts`（作用域挂载委托）、`src/plugins/other-site/osp-filter-bar.ts`（栈级监听）、`src/plugins/list-page/weekly-recommend-filters.ts`、`src/styles/filter-chip-base.css`、`src/styles/car-status-sync/javdb-missav-saved.css`
- 测试：`tests/list-mount.test.ts`、`tests/filter-chip-interactions.test.ts`、`tests/site-tag-filter.test.ts`、`tests/weekly-recommend-filter-integration.test.ts`（`tests/filter-live-sync.test.ts` 作为预加载联动回归保持通过）

### 4.3 MissAV 徽标与折叠

- 修改：`src/plugins/car-status-sync/missav-renderer.ts`、`missav-status-tag-plugin.ts`、`missav-card-meta.ts`、`src/plugins/missav-status-filter/missav-status-filter-plugin.ts`、`mstf-apply.ts`、`mstf-collect.ts`、新增 `mstf-render.ts`、`src/platform/site/missav-grid-cell.ts`、`src/styles/missav-status-filter/missav-status-filter.css`、`src/styles/car-status-sync/missav-card-meta.css`
- 新增/修改：`src/components/missav-card-group/missav-card-group.tsx`、`src/plugins/missav-card-group/missav-card-group-plugin.ts`、`missav-card-group-plan.ts`、`src/styles/missav-card-group/missav-card-group.css`
- 测试：`tests/missav-score-badge.test.ts`、`tests/missav-status-filter.test.ts`、`tests/missav-status-filter-ui.test.ts`、`tests/missav-card-group.test.ts`

### 4.4 导入、沙盒与列表/分页交互增强

- 修改：`src/plugins/setting/data-import-export.ts`、`src/plugins/list-page/lp-batch-state.ts`、`src/plugins/list-page/lp-batch.tsx`、`src/constants/shortcuts.ts`、`src/plugins/key-page-turning-plugin.ts`、`src/plugins/rating-display/*`、`src/plugins/detail-page-button/dpb-review-sync.tsx`、`src/platform/site/missav-paths.ts`
- 新增：`scripts/dev-sandbox.ts`、`dev-sandbox/README.md`、`dev-sandbox/fixtures/*.html`（10 个夹具：javdb 5 + missav 5）、`src/plugins/key-page-turning/pagination-expand.ts`、`src/styles/key-page-turning/pagination-scroll.css`、`tests/setting/missav-import-columnar.test.ts`、`tests/javdb-pagination-expand.test.ts`、`tests/setting-redesign.test.ts`
- 版本/脚本：`package.json`（`dev:sandbox`、`version 2.9.0`）、`vite.config.ts`（`userscript.version 2.9.0`）

### 4.5 文档与目录计数

- 更新 `AGENTS.md`、`docs/plugin-catalog.md`、`docs/README.md`、`CHANGELOG.md`；`src/plugins/missav-status-filter/MODULE.md`、`src/plugins/missav-card-group/MODULE.md`

## 5. 执行验证记录

执行环境：Windows 10.0.26300 x64，Bun + Node 运行时；工作区 `D:/monkey-jhs-disassemble`（master，未提交改动保留）。

| # | 命令 | 实际输出 | 结论 |
|---|------|----------|------|
| 1 | `bun run test` | `Test Files 110 passed (110)` / `Tests 1322 passed (1322)` | 全绿 |
| 2 | `bun run build` | `dist/monkey-jhs-disassemble.user.js 2,000.13 kB │ gzip: 497.09 kB`；头部 `@version 2.9.0` | 通过 |
| 3 | `bun run lint` | `eslint src/` 无输出（0 errors / 0 warnings） | 通过 |
| 4 | `bun run lint:css` | `stylelint "src/styles/**/*.css"` 无输出（0 errors / 0 warnings） | 通过 |
| 5 | `bun run check:structure` | `OK (484 files, 98 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| 6 | `bun run check:arch` | `OK (558 modules, 484 source files; 跨域边 24 条 / 15 对全部登记; 存量违规 0 条均在基线内)` | 通过 |
| 7 | `bun run check:alias` | `OK (8 个架构别名在 tsconfig.app.json / vite.config.ts / vitest.config.ts 三处一致)` | 通过 |
| 8 | `bun run check:selectors` | `OK (80 files, 237 literals; 0 file(s) below baseline — 可下调基线)` | 通过 |
| 9 | `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 94 core files)`；`check-doc-links: OK (101 个文档链接有效; 91 个编号文档已入索引; 分类目录 README 齐备)` | 通过 |
| 10 | `bun run check:version` | `OK (userscript 2.9.0 = package.json 2.9.0)` | 通过 |
| 11 | Chrome MCP 沙盒实测 | 覆盖 JavDB 列表明/暗主题、设置弹窗明/暗主题与搜索定位、全选二次刷新、分页 28 页展开与滚轮横滑、MissAV `/dm278/cn/chinese-subtitle`、MissAV 首页与详情页 | 通过 |

补充：构建期 `lightningcss` 对 `layer.css` 中 `*display` / `*zoom` 旧 hack 打印 `Unexpected token Semicolon` 提示，属三方样式既有告警（非本轮引入），产物正常生成。

## 6. 已知限制与后续验证建议

- 沙盒站（`bun run dev:sandbox`）需先 `bun run build` 生成最新 `dist` 产物；夹具仅覆盖首页/列表/详情/演员/收藏/今日热门等 10 个页面，跨站 GM 广播依赖同源 SSE，不等价于真实 Tampermonkey 沙箱。
- Shoelace 主题作用域依赖官方主题 CSS 的首个选择器形态；升级 Shoelace 大版本时需复核 `scopeTheme()` 的正则匹配是否仍命中。
- 筛选栈紧凑行白名单是显式静态集合（30/40/50）；后续新增第四栏必须单独成行，不得动态推导。