# 91 · MissAV 原生收藏跨站可见与同番号卡片折叠（v2.8.0）

> **文档类型**：变更记录
> **状态**：已执行
> **生效版本**：v2.8.0
> **影响范围**：JavDB 列表/首页/详情（含 iframe 详情弹窗）徽标与第五栏筛选、MissAV 卡片徽标评分与筛选、MissAV 同番号卡片折叠、每周推荐浮层筛选、跨站同步协议
> **前置文档**：`docs/75-missav-vlt-lists-and-native-saved.md`、`docs/76-filter-live-sync-and-status-list-linkage.md`、`docs/84-architecture-refactor-unified-spec.md`

## 1. 背景

此前跨站同步只有单向可见性：JavDB 的清单与状态（含已读评分）发布到 GM 存储供 MissAV 展示，而 MissAV 原生收藏只在 MissAV 本地 `missav_saved` 仓库生效，JavDB 侧完全看不到；MissAV 卡片徽标也不展示已读评分。另一方面，MissAV 列表常出现同番号多版本（中文字幕 / 蓝标变体 / 普通版）并排，占用大量横向空间。

本次按三段推进：

- Wave 1：评分透传 + MissAV 收藏反向镜像协议与 JavDB 消费侧（徽标 + 第五栏筛选）；
- Wave 2：MissAV 同番号卡片折叠 + 站点级 `missav-grid-cell` 共享件；
- Wave 3：组合根装配、每周推荐浮层第五栏接线、契约白名单、设置说明与文档收口。

## 2. 方案

### 2.1 已读评分跨站透传（Wave 1）

- `car-status-config.ts` 新增 `CAR_STATUS_SCHEMA_VERSION = 2`：列存 `hasWatch` 桶可携带 `scores`，旧快照缺字段时按无评分处理；`normalizeCarStatusScore` / `extractWatchedScore` 统一 1..5 归一化与「仅 hasWatch 有效」口径。
- 消费侧增量载荷透传 `score`（`missav-status-consume.ts`），MissAV `missav-renderer` 徽标文案附 `★N` 并写 `data-score`，详情页顶部徽标同源渲染；评分变化才重绘。
- MissAV 筛选新增星级芯片（`mstf-collect.ts` / `mstf-render.ts`），与状态、原生收藏、清单四栏独立标记求交集。

### 2.2 MissAV 原生收藏反向镜像（Wave 1）

- 新增 `missav-saved-protocol.ts`：MissAV 侧所有收藏写入入口（全量同步 / 收藏页自动校对 / 详情页按钮）在本地落库后防抖发布全量快照，结构为「归一化番号 → 小写 slug 数组」，gzip + base64 写入独立 GM 键 `jhs_missav_saved_data` 与独立修订号分配器 `jhs_missav_saved_revision`，与正向清单同步水位线互不干扰；空快照同样发布（`count: 0, ready: true`），保证清空收藏后 JavDB 旧徽标被清除。
- 同番号多变体（中文字幕 / 蓝标变体等）各自保留，消费侧按番号反查全部变体。
- JavDB 侧新增 `javdb-saved/`：`javdb-missav-saved-plugin.ts` 只读消费 GM 键，列表/首页卡片与详情页（含 `#otherSiteBox` 晚渲染与按钮重建）渲染收藏徽标；`javdb-missav-saved-filter.ts` 挂载第五栏「MissAV 收藏」筛选（左键包含 / 右键排除 / 双击单选，零计数选中保活，与其他栏交集裁决）；`javdb-missav-saved-render.ts` 写入卡片标记并在索引更新后广播 `jhs:missav-saved-index`。

### 2.3 MissAV 同番号卡片折叠（Wave 2）

- 新增平台件 `src/platform/site/missav-grid-cell.ts`：占位（Alpine 骨架）判定、卡片身份提取（跳过扩展注入链接、FC2 保留完整编号）、多 owner 显隐合成（筛选 / 折叠 / 外来 `display:none` 互不擦除）。
- 新增 `MissavCardGroupPlugin`：同一网格内番号相同且标题兼容的卡片按版本优先级（可见红标 > 蓝标 > 普通版，Alpine 内联隐藏的角标不参与）保留主卡，其余折叠为「同番号 +N · 展开」；展开后成员紧随主卡并排，收起按注释锚点精确还位；全局切换条一键折叠/展开并持久化开关；收藏页不启用。
- 与筛选联动：主卡被筛选隐藏后由次卡顶替，被隐藏卡片不参与折叠计数。

### 2.4 组合根装配与推荐浮层接线（Wave 3）

- `plugin-registry.ts` / `bootstrap/plugins.ts` 注册 `JavdbMissavSavedPlugin`（JavDB）与 `MissavCardGroupPlugin`（MissAV，位于 `MissavStatusFilterPlugin` 之后）。
- `car-status-sync.contract.ts` 导出第五栏筛选门面（刷新 / 销毁 / 隐藏属性 / 更新事件 / 应用索引）；`filter-surface.contract.ts` 转发，`weekly-recommend-filters.ts` 只认识 `filter-surface`：`refresh()` 刷新第五栏，`destroy()` 销毁并清理 `data-missav-saved-hidden`，监听 `jhs:missav-saved-index` 同步刷新。
- `arch/boundary-whitelist.json` 仅登记新增只读边 `filter-surface → car-status-sync`（targets 仅契约文件）。
- 设置「MissAV 同步」面板说明补全双向同步口径，卡片与 3 个按钮不变。

### 2.5 现场缺陷修复（终审复核）

真机 DOM 取证：MissAV 首页外壳为 `div.is-home.content-without-search.pb-12`（与既有选择器中 `div.sm:container.mx-auto.px-4.content-without-search.pb-12` 同一容器），卡片为 `grid > 包装DIV > .thumbnail.group`，且页首存在 Alpine `x-show` 骨架卡片。据此修复三项现场缺陷：

1. **外来 `display:none` 不被接管**：`syncMissavCellDisplay` 原先只要任一隐藏属性置位就写 `data-mstf-display-owned="1"`，即使 cell 已被站点/Alpine 隐藏；解除筛选时会把外来 `display: none` 误清成 `''`，使骨架/推荐浮层提前显形。现仅当 `style.display !== 'none'` 时才标记所有权并隐藏；已是 `'none'` 且无所有权标记则不动，释放路径只清自己写过的标记。
2. **Alpine `x-show` 骨架识别**：骨架卡只有 `href="javascript:;"` 等无效链接，`extractMissavCardSlug` 严格拒收非番号 slug（`javascript:` / `#` / `data:` 等协议，`/search/` 路径与静态段），`isMissavPlaceholderCard` 据此把未水合骨架判为占位，不参与折叠与身份匹配，避免误配同番号。
3. **`javascript:;` slug 固化修复**：详情/列表身份提取统一改走上述严格 slug 校验（不再按路径末段兜底），骨架与扩展注入链接（`.missav-status-tag` / `.jhs-missav-vlt-tag` 等）都不再产出伪 slug。

终审追加：列存导入（`handleMissavFileChange` 的列存分支）此前把 `columnarToFlat` 的 `score` 丢弃，含 v2 `scores` 列的 JSON 导入后评分丢失；现按记录回填 `score`（旧快照无该字段时保持缺省）。

## 3. 实施（改动文件清单）

### 3.1 新增文件

| 文件 | 职责 |
|---|---|
| `src/plugins/car-status-sync/missav-saved-protocol.ts` | 反向镜像快照构建/编解码/校验/修订号分配 |
| `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin.ts` | JavDB 侧插件：徽标渲染与生命周期 |
| `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-render.ts` | 卡片/详情徽标渲染与索引应用/广播 |
| `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-filter.ts` | 第五栏筛选（含 `FilterScope` 复用接口） |
| `src/plugins/missav-card-group/missav-card-group-plugin.ts` | 同番号折叠插件 |
| `src/plugins/missav-card-group/missav-card-group-plan.ts` | 纯计划：优先级/标题兼容/分组/标签格式化 |
| `src/plugins/missav-status-filter/mstf-render.ts` | 筛选芯片渲染（从插件拆分） |
| `src/platform/site/missav-grid-cell.ts` | cell 显隐合成与身份提取共享件 |
| `src/components/car-status-sync/javdb-missav-saved.tsx` | 第五栏组件 |
| `src/components/missav-card-group/missav-card-group.tsx` | 折叠按钮/成员标签/切换条组件 |
| `src/styles/car-status-sync/javdb-missav-saved.css` | 第五栏与徽标样式 |
| `src/styles/missav-card-group/missav-card-group.css` | 折叠与切换条样式 |
| `tests/javdb-missav-saved.test.ts` / `tests/missav-card-group.test.ts` / `tests/missav-saved-bridge.test.ts` / `tests/missav-score-badge.test.ts` | 对应回归 |

### 3.2 修改文件

| 文件 | 改动 |
|---|---|
| `src/plugins/car-status-sync/car-status-sync.contract.ts` | 导出第五栏筛选门面与 `applyMissavSavedIndex` |
| `src/plugins/car-status-sync/domain/car-status-config.ts` | 协议 v2 与评分归一化 |
| `src/plugins/car-status-sync/{car-status-columnar,car-status-db,car-status-db-io,car-status-journal,car-status-publish,car-list-reader-plugin}.ts` | 评分字段与快照版本接线 |
| `src/plugins/setting/data-import-export.ts` | 列存导入分支保留 v2 `score` |
| `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin.ts` | 初始化改为「先订阅后读取 + 修订号门控」 |
| `src/plugins/car-status-sync/{missav-renderer,missav-card-meta,missav-saved-db,missav-saved-sync,missav-status-consume,missav-status-tag-plugin,missav-sync-menus}.ts` | 评分徽标、反向发布、占位卡片与共享身份提取 |
| `src/plugins/missav-status-filter/*`（插件、`mstf-apply`、`mstf-collect`、CSS、MODULE.md） | 星级芯片与四栏协同、渲染拆分 |
| `src/plugins/missav-auto-page/missav-auto-page-plugin.ts`、`src/plugins/missav-video-preview/missav-video-preview-plugin.ts`、`src/plugins/other-site/osp-filter-bar.ts` | 占位卡片与折叠控件放行 |
| `src/platform/site/{filter-scope,list-mount,missav-paths}.ts` | 第五栏范围/挂载优先级/路径判定 |
| `src/plugins/filter-surface/filter-surface.contract.ts` | 转发 MissAV 收藏筛选栏接口 |
| `src/plugins/list-page/weekly-recommend-filters.ts` | 第五栏刷新/销毁/事件监听 |
| `src/plugins/plugin-registry.ts`、`src/bootstrap/plugins.ts` | 两个插件注册与计数注释 |
| `src/components/setting/setting-dialog.tsx` | 双向同步说明 |
| `arch/boundary-whitelist.json` | 新增 `filter-surface → car-status-sync` 只读边 |
| `vite.config.ts`、`package.json` | 版本 2.8.0 |
| `AGENTS.md`、`docs/plugin-catalog.md`、`docs/README.md`、`CHANGELOG.md` | 计数、清单、索引与日志 |
| `src/plugins/car-status-sync/MODULE.md`、`src/plugins/missav-card-group/MODULE.md`、`src/plugins/missav-status-filter/MODULE.md` | 模块声明 |
| 既有测试 7 个（`car-status-consume` / `car-status-publish` / `missav-auto-page` / `missav-status-filter` / `missav-status-filter-ui` / `missav-vlt-and-saved` / `weekly-recommend-filter-integration`） | 契约与渲染面适配 |

## 4. 执行验证记录

### 执行环境

- Windows 10.0.26300 x64，Bun + Vitest 4 / Vite 8 / TypeScript 6；工作区 `D:/monkey-jhs-disassemble`（本地未提交改动，未执行任何 Git 写操作）。

### 验证命令与实际输出

| 命令 | 实际输出 |
|---|---|
| `bun run test` | **106 个测试文件 / 1231 用例全部通过**（Duration 10.75s） |
| `bun run build` | 通过：526 modules，`dist/monkey-jhs-disassemble.user.js` **1,664.39 kB（gzip 425.95 kB）**，产物头部 `@version 2.8.0` |
| `bun run lint` | 通过（eslint 无输出，0 errors / 0 warnings） |
| `bun run lint:css` | 通过（stylelint 无输出，0 errors / 0 warnings） |
| `bun run check:structure` | OK（477 files / 95 dirs within limits；0 file-ceilings，3 dir-ceilings in ratchet） |
| `bun run check:arch` | OK（540 modules / 477 source files；跨域边 24 条 / 15 对全部登记；存量违规 0 条均在基线内） |
| `bun run check:alias` | OK（8 个架构别名在 tsconfig.app.json / vite.config.ts / vitest.config.ts 三处一致） |
| `bun run check:selectors` | OK（80 files / 237 literals；0 file(s) below baseline） |
| `bun run check:docs` | OK（47 plugins [5 flagged]；93 core files；100 个文档链接有效；90 个编号文档已入索引） |
| `bun run check:version` | OK（userscript 2.8.0 = package.json 2.8.0） |
| `bun run verify:userscript:e2e` | **PASS（8 个页面 / 89 项断言）**（前次记录；本轮未重跑，改动均在既有单测覆盖范围） |

### 前端或调用方验证

- 每周推荐浮层第五栏：`WeeklyRecommendFilters` 在无收藏镜像时降级为空操作（既有三栏断言不变）；有镜像时随 `jhs:missav-saved-index` 刷新，单测覆盖刷新/销毁与隐藏标记清理路径。
- 组合根装配：`check:docs` 的插件集合与站点拆分双向校验通过（JavDB 41 + MissAV 6 = 47），证明注册与 catalog 一致。

### 验证结论

全部 10 项门禁与构建、测试通过；本轮新增 3 条回归（列存导入保留 `score`、外来 `display:none` 不被接管、初始化订阅/读取竞态），产物版本号正确。未执行 Git 提交/推送（按要求）。

### 已知限制

- 未接入真实 JavDB/MissAV 登录态做像素级与真实收藏写入验收；e2e 为仿真站点冒烟（8 页面 / 89 项），覆盖启动无异常与既有交互，不覆盖第五栏对真实 GM 镜像的端到端显示。
- 第五栏与折叠的视觉细节（间距、暗色对比度）仅经 jsdom 断言与构建产物验证，需真机目视确认。

## 5. 后续真机验证建议

1. MissAV 收藏若干同番号多版本 → JavDB 列表/首页卡片出现收藏徽标，第五栏计数与包含/排除/双击单选行为正确；推荐浮层同栏同步。
2. MissAV 取消收藏 → JavDB 徽标在 GM 快照更新后消失；清空全部收藏时第五栏整体卸载且不残留隐藏标记。
3. JavDB 已读并评分 → MissAV 卡片徽标显示 `★N`、详情顶部徽标同步，星级筛选计数正确；改评分后原位更新。
4. MissAV 同番号多版本折叠：主卡优先级（可见红标 > 蓝标 > 普通版）、展开还位、筛选隐藏主卡后次卡顶替、收藏页不折叠。
5. 窄屏与暗色主题下第五栏芯片、折叠按钮与切换条的对比度与触控尺寸。