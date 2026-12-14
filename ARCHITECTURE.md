# JavDB Power Tools 架构地图

> 本文档描述 `monkey-jhs-disassemble`（对外名称 **JavDB Power Tools**）**当前有效**的系统架构：项目定位、目录与分层、运行时核心机制、关键业务上下文、依赖与一致性模型、构建配置与验证方式。
> 随系统演进持续更新；历史背景与变更过程见 [`docs/README.md`](docs/README.md) 索引的 `docs/NN-*.md`，不可变决策见 [`docs/decisions/`](docs/decisions/README.md)，技术债见 [`docs/architecture/tech-debt.md`](docs/architecture/tech-debt.md)。
> **文档分工**：本文件只写架构事实；agent 执行规则（Git、版本、验证、文档同步、代码风格、结构门禁）见 [`AGENTS.md`](AGENTS.md)；文档索引、规范与要求见 [`docs/README.md`](docs/README.md)；产品定位与视觉约束见 [`PRODUCT.md`](PRODUCT.md)、[`DESIGN.md`](DESIGN.md)。

## 1. 项目概述与治理分级

### 1.1 项目定位与技术栈

将原始单文件混淆用户脚本（11605 行，已归档于 git 历史）拆分重构为基于 `vite-plugin-monkey` + React + TypeScript + SWC 的工程化项目。要求打包产物在功能逻辑与执行效果上与原始脚本零偏差。后续集成了多个独立油猴脚本，形成 JavDB / MissAV 双站增强工具箱。

- **构建**：Vite 8 + vite-plugin-monkey 8；`bun run build` = `tsc -b && vite build`
- **语言**：TypeScript 6（strict，全量去 `@ts-nocheck`）
- **UI**：React 19（仅用 `jsxToString` 渲染 HTML 字符串，不依赖 `react-dom`）
- **CSS**：lightningcss（`errorRecovery` 容错 IE hack）；**包管理**：Bun
- **部署形态**：单文件用户脚本（Modular Monolith），运行于 Tampermonkey（浏览器扩展沙箱 + 页面 DOM），服务 JavDB / MissAV 双站
- **存储**：三套异构——IndexedDB（localforage，有事务）、GM 存储（无事务）、Web Locks（锁），见 §4.3

### 1.2 架构分级与边界单元

| 维度 | 取值 | 依据 |
| :--- | :--- | :--- |
| 规范级别 | **L3（全域）** | 用户明确决策；与规范「只在核心域投入完整战术 DDD」的偏离、理由与重审条件见 [ADR-0001](docs/decisions/0001-full-l3-dev-frame.md) |
| 边界单元 | 插件域（47 个）+ 共享基座（kernel / platform） | 见 §2、§3.3 |
| 边界协作边 | 由 `arch/boundary-whitelist.json` 唯一登记，全部 `keep-contract` | 禁止新增未登记边 |

## 2. 目录结构与分层映射

### 2.1 仓库目录总览

```text
monkey-jhs-disassemble/
├── src/                    # 源码（tsconfig include）
│   ├── main.tsx            # 组合根（约 71 行）：只按序调用 bootstrap，不含业务逻辑
│   ├── bootstrap/          # 启动装配（css / globals / viewer / logger / plugins / boot）
│   ├── kernel/             # 共享内核（9 个）：领域原语与纯规则，项目内出边为空
│   ├── platform/           # 平台（88 个）：storage / net / sync / runtime / ui / site / util
│   ├── plugins/            # 47 个功能插件（23 个有内部结构的域 + 24 个单文件插件）
│   ├── components/         # React 函数组件（139 个，jsxToString 转 HTML 字符串，按插件域分子目录）
│   ├── constants/          # 站点与领域常量；top250.ts 榜单路径、list-page.ts 布局约定
│   ├── resources/          # 资源（icons SVG）
│   ├── styles/             # CSS 文件（?raw import via initCss，含 list-reflow/ 等子目录）
│   └── types/              # 类型声明（globals.d.ts）
├── arch/                   # 架构契约：path-aliases.ts（别名单一来源）、boundary-whitelist.json、arch-baseline.json
├── docs/                   # 文档中心（索引、规范与要求见 docs/README.md）
├── tests/                  # Vitest 单元/接线测试；browser/ 隔离 Chrome 验收；e2e/ 仿真站点冒烟
├── dist/                   # 构建产物（vite build 清空重建）
├── AGENTS.md               # agent 执行规则
├── ARCHITECTURE.md         # 本文档（架构地图）
├── CHANGELOG.md            # 更新日志
├── PRODUCT.md              # 产品定位、品牌个性与界面设计原则
├── DESIGN.md               # 视觉设计系统
└── vite.config.ts / tsconfig*.json / package.json / bun.lock
```

### 2.2 物理结构与逻辑边界映射

```text
src/
├── main.tsx                 # 组合根（71 行）：只按序调用 bootstrap，不含业务逻辑
├── bootstrap/               # 启动装配（规范 3.3.6）
│   ├── css.ts               #   全局样式注入（占位符填充 / 滚条生成）
│   ├── globals.ts           #   运行时全局挂载（utils / gmHttp / storageManager / …）
│   ├── viewer.tsx           #   图片查看器
│   ├── logger.ts            #   日志控制台 + 全局异常捕获
│   ├── plugins.ts           #   插件注册（按站点拆分）
│   └── boot.ts              #   启动序列（页面判定 → CSS → 迁移 → 插件执行 → 销毁钩子）
├── kernel/                  # 共享内核（9 个）：领域原语与纯规则，**项目内出边为空**
├── platform/                # 平台（88 个）：纯技术能力，**不得依赖业务上下文**
│   ├── storage/             #   持久化（含 rating-cache 子目录）
│   ├── net/                 #   HTTP / WebDAV / 备份加解密 / 同步 API
│   ├── sync/                #   Web Locks、键控队列、意图日志、操作账本、事件 ID
│   ├── runtime/             #   生命周期、特性开关、页面上下文、第三方库
│   ├── ui/                  #   JSX→HTML、样式注入、toast、loading、layer、日志、诊断
│   ├── site/                #   站点选择器注册表、挂载点、CSRF、筛选芯片
│   └── util/                #   DOM / URL / 剪贴板 / 广播等通用工具
├── plugins/<domain>/        # 业务上下文（限界上下文 / 边界模块）；有内部结构时按职责拆分子目录
│   ├── <domain>.contract.ts #   公开契约入口（存在跨域依赖的域；跨域引用只允许命中契约）
│   ├── domain/              #   领域层（仅真实存在时创建：词汇、类型、纯规则）
│   ├── ui/ sync/ server/ …  #   按职责聚合的内部子目录
│   └── <domain>-plugin.tsx  #   插件入口（注册到 PluginManager）
├── components/<domain>/     # 业务视图组件（jsxToString → HTML 字符串）
├── constants/               # 纯常量（共享内核语义）
├── types/                   # 全局类型声明
├── resources/               # SVG 图标等静态资源
└── styles/                  # CSS（?raw 导入，经 injectCss 注入）
```

- 模块声明卡：23 个有内部结构的域见 [`docs/modules/`](docs/modules/README.md)，24 个单文件插件与共享基座清单见 [`docs/plugin-catalog.md`](docs/plugin-catalog.md)。
- **路径别名**（单一事实来源 `arch/path-aliases.ts`，三处同步由 `check:alias` 校验）：`@kernel` `@platform` `@plugins` `@components` `@constants` `@types-app` `@resources` `@styles`。

## 3. 运行时核心架构

### 3.1 入口 `src/main.tsx`（组合根）

**职责**：只做装配（规范 3.3.6），不含业务逻辑。当前约 71 行，按序调用：

1. `import '@platform/runtime/libs'` — 第三方库 CDN @require 注入，挂全局（$/layer/Tabulator/Toastify/localforage/Viewer/md5）
2. `injectGlobalCss()` — 全局样式（javdb-site/a-normal-buttons/common-toolbar/accessibility/design-tokens/filter-chip-base）
3. `mountCoreGlobals()` — utils/gmHttp/storageManager/loadGfriends/filetreeDb/WebDavClient
4. `mountRefreshChannel()` — BroadcastChannel('channel-refresh')
5. `injectLoadingCss()` + `mountUiGlobals()` — loading/show
6. `setupImageViewer(injectViewerCss)` — 图片查看器
7. `setupLogger(injectLoggerCss)` — clog 日志控制台 + 全局异常捕获
8. `setupTooltip()` / `mountCredentialHelpers()` / `setupLayerWrapper()`
9. `createPluginManager()` — 按 `if (isJavdbSite/isMissavSite)` 注册插件（清单见 §3.3）
10. `runBootSequence(pluginManager)` — 页面判定 → `processCss()` → 存储迁移 → 修订号 → `processPlugins()` → 自动备份 → 诊断菜单 → `beforeunload` 销毁

各步骤的实现与顺序依据见 `src/bootstrap/*.ts` 的注释（**顺序不可调整**，均有历史缺陷依据）。

**关键点**：页面判定先于 `processCss()`；`window.isDetailPage` 等直接访问（无 `(window as any)`）；14 个插件声明 `pageTypes`（不匹配不注入 CSS/不执行 handle）；12 个资源密集型插件用 TaskSupervisor 管理定时器/Observer/事件（含推荐卡片晚填监听所在的 VideoListsTagPlugin）；版本化迁移 6 步→版本 0→6；StorageRevision 16 个写入方法递增修订号 + BroadcastChannel 广播。

### 3.2 插件系统

**`src/plugins/base-plugin.ts`** — BasePlugin 基类：
- `getName()` 插件名（注册去重）；`async initCss()` 返回 CSS 字符串；`async handle()` 主逻辑
- `getBean<K>(name): PluginMap[K]` 按名获取其他插件实例（泛型，已知名称返回精确类型）
- `get sites()/get pageTypes()` 适用站点/页面（空 = 所有）；`destroy()` 销毁钩子（TaskSupervisor.abort）
- `getPageInfo()/getActressPageInfo()/getSelector()/getBoxCarInfo()` 等列表页/详情页辅助

**`src/plugins/plugin-manager.ts`** — PluginManager：
- `register(pluginClass)` 实例化 + 注入 pluginManager + 按 getName() 去重
- `getBean<K>(name)` 按名获取插件实例；`processCss()/processPlugins()` 并发执行（按 pageTypes 过滤）
- `getDiagnostics()` 插件诊断（注册数 + CSS/handle 执行结果 + 耗时）；`destroyAll()` 销毁全部

**`src/plugins/plugin-registry.ts`** — PluginMap 类型映射：47 个插件名 → 具体类 `import type` 映射，零运行时开销；新增插件时添加一行。

### 3.3 插件清单与共享基座

共 **47 个功能插件**（JavDB 41 + MissAV 6）：主脚本拆分 21 + 独立脚本集成 12 + 升级新插件 5（feature flag 可关）+ 新增功能插件 9。完整清单（含职责/来源脚本/flag）见 [`docs/plugin-catalog.md`](docs/plugin-catalog.md)。

- **`src/kernel/`（9 个）**：跨上下文共享的领域原语与纯规则（番号身份、分页状态、任务队列、键控队列、清单合并规则、排序/日期/重试/异步工具）。零 IO、零框架、零 DOM，**项目内出边为空**（R8 门禁强制）。
- **`src/platform/`（88 个）**：纯技术能力，按子目录聚合 —— `storage/`（含 `rating-cache/`）、`net/`、`sync/`、`runtime/`、`ui/`（含 `log/`、`diagnostics/`、`shoelace/`）、`site/`、`util/`。可依赖 kernel，**严禁依赖任何业务上下文**（R8 门禁强制）。
- `constants/` 与 `types/` 是纯数据/类型层。`bun run check:docs` 校验 catalog 与实际注册、共享基座文件数、文档链接与索引完整性。

### 3.4 关键业务上下文架构

#### 3.4.1 首页「每周推荐」与列表筛选

首页「每周推荐」由 `ListPagePlugin` 在首个异步操作前初始化 `list-page/weekly-recommend.tsx`：
原生标题到 `#recommend-container` 的连续兄弟节点移入默认收起的非模态浮层；入口仅在首页显示，
停靠于 `.jhs-lp-batch-side` 最上方，与加载全部及选择操作用间距和细线分隔，按钮控制开关，
销毁时按注释锚点还原。推荐复用普通卡片的状态、评分、清单标签、翻译和点击处理，主列表排序、
翻页、批量选择和筛选统计仍保持独立；推荐预加载仅在浮层打开时调度，同番号任务与徽标共享。
推荐卡片身份或原生番号/链接变化触发增量处理，标签与徽标更新不反复触发；标题只展示推荐名称与更新周期。
浮层复用清单、状态/星级、预加载及站点原生标签四套筛选组件，以 `FilterScope` 分别维护挂载点、卡片范围、计数和选中状态；
默认主页面查询排除局部范围控件，主列表与浮层均通过 `filter-scope` 隐藏标记组成多栏交集，并通过 `filter-chips` 共享左键包含/右键排除/四栏独立双击单选与栈容器空白双击清空；清单标签跨标签页实时同步永久开启并按番号合批刷新。原生「收起到下次更新」链接在浮层标题内隐藏。
状态/星级筛选以 `car_list` 索引为权威：跨标签页或详情弹窗写入后按远程修订号重建索引并按索引补齐/清理卡片状态标签（维持单标签不变式：无记录时只清收藏/已观看/已屏蔽三类，有记录需重写时清空该卡全部 `.status-tag` 再注入优先级标签）；已包含/已排除的芯片在计数归零后保活，未选中的零计数仍清理；其他栏变化会重算预加载栏计数；`filterMovieList` 的 hide 模式显隐统一走 `reconcileFilterVisibility` 交集裁决，不得用 `show()/hide()` 覆盖筛选标记。

列表页筛选栈默认顺序由 `FILTER_BAR_PRIORITY` 单点权威决定：状态（含星级）→ 视频清单 → 预加载 → 网站标签 → MissAV 收藏，主列表、推荐浮层与 MissAV 三栏统一接入 `platform/site/filter-shell` 方案 A 壳层（默认收起为单行紧凑工具条 + 维度 Popover + 已选摘要条 + 命中计数 + 一键重置 + 点击排除模式，可一键「展开全部」切回 `subgrid` 全览面板并支持芯片搜索与五栏拖放排序持久化）。

#### 3.4.2 列表批量操作与恢复

列表批量操作由 `list-page/lp-batch.tsx` 管理选择与委托，`lp-batch-actions.ts` 负责评价写入。列表页有选择时双击 ESC（≤400ms）清空选择；弹层/查看器打开时 ESC 优先关闭、不清空。
`list-page/batch-lists/` 按网站适配、GM 持久日志、执行器、恢复调度与模态交互分层；
`service.ts` 完整预写多选清单与评价，`executor.ts` 按视频调度 worker，每部依次结算评价及所有所选清单后才释放槽位。
并发设置键 `batchOperationConcurrency` 位于基础配置，默认 2；设置与执行共用 `constants/batch-operations.ts` 的正整数归一化。
`journal.ts` 以 v3 分片（索引 / 任务元数据 / 视频分片 / 暂停映射）保存，旧 v2 单键快照作为迁移与失败回退；
每视频分别保存评价完成状态和各清单的状态、错误及具体路由；热路径只写当前视频分片与元数据并写后回读。
清单先回查网站并提交本地关联才标成功，进度以评价与所有关联均完成的视频计数，部分成功恢复时不重放。
`execution-state.ts` 以同源 Web Locks 为运行权威，GM 发布 token、任务身份与进度；不按心跳超时接管活页面。
自动恢复必须先原子取得 `ifAvailable` 执行锁再检查到期任务并开窗；执行结算即释放锁，结果窗等待关闭不占锁；
`window-claim.ts` 用 GM 心跳/TTL 维持恢复结果窗的跨标签页单例，自动恢复遇到占位时跳过。
原生 `dialog` 在运行中锁定焦点；手动停止即时持久化 `paused/pauseRevision`，已发请求确认后停止后续工作。
独立恢复进度窗口可最小化为悬浮按钮，退出模态层并放行页面 Escape，但保留任务、离页提示及窗口单例；
结束时悬浮按钮闪烁提醒，展开后清除提醒，失败/待确认不标成功。主动设置窗口（含其继续/重试）不提供最小化。
手动暂停不自动恢复；较早排队的继续不能清除较新停止；结果窗的重试/继续按当前 `jobIds` 限定，
无 jobIds 时只显示通知；自动恢复在发布意图前先播报 due jobIds。选择窗「继续未完成操作」明确为全部未完成记录；
结果窗另提供「暂停自动恢复」，先暂停再关闭才不再自动弹窗。
每视频 `drainBatchRatings([item])` 只接管其未完成评价，其他视频独立后台同步；评价和清单分别回查网站状态。
`setting/jhs-sync/rating-locks.ts` 统一详情快捷、自动对账、后台与补同步的按 videoId 网络锁，以及只覆盖本地准备/GM账本的短锁；自动对账拿锁后重读两端，跳过过期或已完成判断。
原生与批量清单共用 `server/vlt-intent.ts` 的关联意图权威与 videoId 关联锁；旧恢复、自动补推和快照回写不能覆盖后续操作。
聚合清单复用详情页 `buildMergeConfig/groupEntries`，按序号与容量分配，全满续建；组锁保护容量和创建，移出覆盖组内关联。
具体路由和创建尝试先保存日志；`ratings.ts` 保留稳定评价身份及本地准备阶段，恢复不生成新意图覆盖后续评分。
本地 `car_list` 读改写共用短锁，组合评价条件提交；评价回执交接任务日志后才释放，未完成日志不按容量淘汰。
原快捷评价按钮保持独立后台操作；组合窗口结束刷新卡片状态和星级索引并保留勾选。
组合窗口另提供「加入等待更新并收藏」快捷目标：`shortcuts.ts` 选择名称含该关键词的合并组（无合并组时按末尾序号取实体清单），复用同一任务预写与执行，固定以收藏评价开始，不使用当前表单选择。

#### 3.4.3 MissAV 跨站与原生状态扩展

由 `car-status-sync/` 与 `missav-status-filter/` 协同完成：
`CarListReaderPlugin` 挂接 `VltDb.setChangeCallback`（含 JavDB iframe）经 `jhs_vlt_lists_data` 发布紧凑清单快照；
`MissAV-CarStatus` IndexedDB（v3）新增 `vlt_cars` 与按规范小写 `slug` 主键存储的 `missav_saved`；
`MissavStatusTagPlugin` 在 `.thumbnail.group` 底部独立渲染 `.jhs-missav-card-meta`（左侧 MissAV 原生心形徽标 + 右侧 JavDB 归属清单滚轮横向条，不覆盖封面，`MissavVideoPreviewPlugin` 放行点击），并在详情页与 iframe 预览弹窗内监听 `@click.prevent="toggleSave"` 按钮状态经同源 `BroadcastChannel` 实时刷新父页，同时支持同源 `fetch` 分页同步 `/{lang}/saved` 与浏览收藏页自动校对；
`MissavStatusFilterPlugin` 以 `.jhs-missav-filter-stack`（`状态:` / `MissAV:` / `清单:` 三栏无框 Nord `subgrid` 交集）统一接入 `filter-chips`；收藏同步入口只在油猴菜单，筛选栏内不摆按钮。

JavDB 侧由 `JavdbMissavSavedPlugin` 只读消费同一原生收藏镜像：仅在列表/首页卡片封面左下角渲染低亮度半透明心形角标（点击直达 MissAV 视频页，详情页不展示），并挂载第五栏「MissAV 收藏」筛选（`car-status-sync/javdb-saved/`），快照更新后广播给每周推荐浮层的独立筛选范围；MissAV 侧 `MissavCardGroupPlugin` 在同一网格内按番号与标题兼容性折叠多版本卡片，控件全部嵌在封面左上角叠层胶囊（主卡 `+N`/`收起`、成员 `2/3` 静默角标）并在筛选栈末尾追加无框内联开关，另提供油猴菜单入口；与状态/收藏/清单筛选共享 `platform/site/missav-grid-cell` 的 cell 级显隐裁决，收藏页不启用。状态徽标固定在封面右上角、只承载状态文案；已观看评分独立渲染在封面右下角 `.jhs-missav-user-rating`（明确分值含 0 显 `★ N`，未知评分显 `已看`），与 JavDB 侧 `.jhs-user-rating` 同一展示口径。

### 3.5 组件体系 `src/components/`

所有组件都是 **React 函数组件**，返回 JSX，经 `jsxToString()` 转 HTML 字符串后
供插件 `.append()` / `.html()` / `layer.open content` 消费。不使用 react-dom/server。

设置中心采用 Shoelace 组件体系：`platform/ui/shoelace/setup.ts` 以顶层静态 import 按需注册 8 个组件（switch / input / select / option / textarea / button / badge / tooltip），
官方亮/暗主题的 `:root` / `:host` 选择器在构建期收窄到 `.jhs-settings-shell`，品牌主色与浮层层级经变量覆写；
设置弹层为 220px 图标侧栏 + 独立滚动主区 + 脏态指示底栏，颜色全部走语义变量。

### 3.6 样式体系 `src/styles/`

CSS 文件通过 `?raw` import 为字符串，由 `initCss()` 返回 → `processCss()` → `utils.insertStyle()` 注入。
顶层 CSS 由 `main.tsx` 的 `injectCss()` 直接注入（最先 `design-tokens.css` 设计令牌 →
`accessibility.css` 无障碍样式 → `filter-chip-base.css` 筛选芯片共享基础）。
所有 CSS 已清理 `transition: all` 反模式，使用具体过渡属性。

### 3.7 全局类型 `src/types/`

`src/types/globals.d.ts` 声明 Tampermonkey Grant API（`GMXmlHttpRequestDetails` 接口 + 精确函数签名）
和运行时全局（$/layer/Tabulator/utils/gmHttp/storageManager/clog/show 等）。
GM API 已类型化，应用全局仍为 `any`（后续逐步消除）。
`src/types/backup-restore.ts` 声明备份恢复所需的最小存储契约。

### 3.8 设置弹窗架构（SettingPlugin）

**修改设置面板前必须理解**：

`SettingDialog`（`src/components/setting/setting-dialog.tsx`）返回完整设置弹窗 HTML：外层 flex 容器 =
固定 196px 分组侧栏（`.side-menu-item[data-panel=...]`）+ 内容区（`.content-panel`）。现有侧栏项：

侧栏按三组排列（无 emoji 卡片式按钮）：
- **数据与配置**：backup-panel（数据备份）· base-panel（基础配置）· filter-panel（屏蔽配置）· domain-panel（外部网站）
- **内容与工具**：cache-panel（缓存管理）· vlt-panel（清单管理器）· preload-panel（预加载配置）· shortcut-panel（快捷键）
- **同步与诊断**：fav-sync-panel（收藏同步）· missav-panel（MissAV 同步）· op-sync-panel（操作同步）· diagnostics-panel（插件诊断）

面板统一视觉标准（与快捷键页一致）：分区为白底卡片（1px 边框 + 6px 圆角），表单行左文右控（`minmax(130px,180px) + 1fr`），内容区经命名容器 `setting-content` 在宽度 ≤560px 时切单列；控件 34px 高、6px 圆角；面板独立滚动。

- **快捷键页**：由 `@constants/shortcuts` 动作目录驱动。布局为顶部固定工具栏（总开关 + 实时摘要 + 范围筛选 + 全部恢复默认）+ 独立滚动主体（全局 / 列表页 / 详情页与批量浮条 / 详情页专属四组，评分 1–5 星合并为矩阵）；状态纯逻辑在 `platform/ui/shortcut-panel-state.ts`，DOM 同步与键帽渲染在 `plugins/setting/shortcut-panel-dom.ts`，录制与面板事件在 `plugins/setting/shortcut-recorder.ts`。键位槽是「视觉键帽层 + 透明覆盖 `.shortcut-input`」，真实值与 `data-shortcut-recording`（esc-layer 依赖）保持不变；保存写入 `setting.shortcutEnabled` / `setting.shortcutBindings`，保存后立即 `ShortcutPlugin.refreshConfig()`。工具栏「修复冲突」按目录顺序保留每组第一个动作，其余分配避开已用键与浏览器保留键的 `Alt+Shift+*` 推荐键，修复只改面板值、保存后生效。分发器监听在 `window` 捕获阶段并在命中时 `stopImmediatePropagation`，页面内优先于 document 级内容脚本；浏览器级扩展命令（chrome.commands）不进入页面事件流，无法被页面拦截。

- **打开**：`SettingPlugin.openSettingDialog(panel, cb)` → `layer.open({ content: jsxToString(<SettingDialog/>) })` → success 回调中 `loadForm()` + `bindClick()`
- **面板切换**：`bindClick()` 绑定 `.side-menu-item` click：切 active、显隐 `.content-panel`；cache-panel 隐藏 saveBtn 显示 clean-all；vlt-panel 与 diagnostics-panel 均隐藏 saveBtn + 隐藏 clean-all；其他面板显示 saveBtn + 隐藏 clean-all
- **新增面板**：① `SettingDialog` 加侧栏项 + 面板内容 ② `bindClick()` 处理特殊按钮显隐 ③ 绑定新面板内按钮事件 ④ **不要**用 MutationObserver 监听弹窗出现再 DOM 注入（绕路）

## 4. 架构约束与一致性模型

### 4.1 上下文地图与依赖规则（R1–R8）

上下文按协作关系分三类（完整职责/文件清单见 [`plugin-catalog.md`](docs/plugin-catalog.md)）：

| 类别 | 域 | 说明 |
| :--- | :--- | :--- |
| **核心域（清单/评价/同步）** | `video-lists-tag`、`list-page`、`detail-page-button`、`setting`、`car-status-sync` | 规则密集、状态机复杂、跨上下文最终一致 |
| **支撑域（列表增强）** | `list-reflow`、`list-reading-status`、`status-tag-filter`、`site-tag-filter`、`other-site`、`rating-display`、`auto-page`、`list-waterfall` 等 | 有业务规则但模型简单，保留边界与契约 |
| **通用/展示域** | `fc2`、`preview-video`、`review`、`related`、`top250`、`new-video`、`history`、`blacklist`、`magnet-hub`、`missav-*` 等 | 以 DOM 适配为主 |

| 规则 | 判定 | 落地 |
| :--- | :--- | :--- |
| R1 结构封闭 | 未解析引用 / 孤立模块 | `.dependency-cruiser.mjs` → `R1-*` |
| R2 依赖方向 | 领域层 → 应用/适配/平台；应用层 → 适配 | `.dependency-cruiser.mjs` → `R2-*` |
| R3 上下文隔离 | 跨域边必须在白名单 | `scripts/check-arch.ts`（双向校验） |
| R4 公开契约 | 跨域引用只允许命中 `<domain>.contract.ts` | `scripts/check-arch.ts` |
| R5 无环 | **运行时**依赖成环（type-only 不计） | `scripts/check-arch.ts`（自建运行时边图 + Tarjan SCC） |
| R6 引用深度 | 相对回溯 > 3 层 | `scripts/check-arch.ts` |
| R7 相对回溯 | 相对回溯 > 1 层 | `scripts/check-arch.ts` |
| R8 共享基座方向 | kernel 出边为空；platform 不依赖业务上下文 | `.dependency-cruiser.mjs` → `R8-*` |
| 组合根唯一 | 仅组合根可 import 出站适配实现 | `.dependency-cruiser.mjs` → `composition-root-exclusive` |

**当前状态**：存量违规 **0**（`arch/arch-baseline.json` 的 `ceilings` 为空）。任何新增违规立即 FAIL。
**CI**：`.github/workflows/quality.yml` 在 push/PR 上执行类型检查、构建、ESLint、Stylelint、全量测试与各道门禁，任一失败阻断合并。
**负例矩阵**：`tests/arch-gate-negative.test.ts` 为 R2/R3/R4/R5/R7/R8 各构造违规夹具并含正例对照，证明门禁真实有效。

### 4.2 事件与一致性模型

| 通道 | 范围 | 传递 | 可靠性 | 实现 |
| :--- | :--- | :--- | :--- | :--- |
| **领域事件** | 进程内 | `StorageManager.emitCarListChange` 写入提交后同步分发 | best-effort（监听器异常隔离） | `platform/storage/storage-manager.ts` |
| **跨标签页通知** | 同源多标签 | `BroadcastChannel` + 存储修订号 | best-effort | `platform/storage/storage-revision.ts`、`platform/util/broadcast.ts` |
| **集成事件 / Outbox** | 跨上下文 / 跨站 | 意图日志 / 操作账本，恢复时消费 | at-least-once + 去重 | 见下 |

双通道语义在本项目中的对应物：

- **领域事件**：`car_list` 变更（`eventId` / `occurredAt` / `revision` 齐备，监听器可去重、可判过期）。
- **集成事件**：`sync-intent-journal.ts`（清单意图日志）、`op-sync-records.ts`（网站操作账本）、`batch-lists/journal.ts`（批量任务 v3 分片日志）、`car-status-journal.ts`（跨站快照账本）。

### 4.3 存储与原子化缺口

| 存储 | 事务能力 | 本项目用法 | 判定 |
| :--- | :--- | :--- | :--- |
| **IndexedDB**（`JAV-JHS` / `JAV-JHS-PersistentData` / `MissAV-CarStatus` / `vlt`） | ✅ 单库事务 | 聚合写入与账本写在同库 | 可满足「聚合与 Outbox 同事务」 |
| **GM 存储**（`GM_setValue`） | ❌ 无事务、无多键原子写 | 单键 JSON 整体覆盖 + 修订号 | **不能**满足同事务；只能「单键合并写入」 |
| **Web Locks** | 不是事务 | 跨标签页读改写串行化 | 仅提供互斥，不提供回滚 |

**聚合边界**：`car_list` 是**单个文档聚合**（整数组一次 `setItem`），因此
「一次事务只修改一个聚合」在本项目中等价于「一次写入只改一个键」。
`withExclusiveLock(CAR_LIST_WRITE_LOCK)` 保证跨标签页读改写不丢更新，
`storageRevision.increment()` 提供单调版本号（乐观判断的基础）。

**明确的缺口**（不可消除，必须登记在 [`tech-debt.md`](docs/architecture/tech-debt.md)）：

1. **GM 域无法同事务写 Outbox** —— 采用「单键合并写入 + 意图日志补偿」；提交后若进程崩溃，恢复由意图日志承担（`at-least-once`，消费者幂等）。
2. **无数据库唯一约束** —— 幂等键靠「单写者锁 + 账本内 ID 去重 + 修订号」实现；并发窗口由 Web Locks 收窄，但跨浏览器实例（不同 profile）不保证。
3. **站点侧写操作不可回滚** —— 网络结果不确定时保留意图日志，下次加载以服务端权威状态校准（`vlt-server-recover` 的 `commitAuthoritativeState`）。

### 4.4 技术债

技术债统一登记在 [`docs/architecture/tech-debt.md`](docs/architecture/tech-debt.md)（唯一登记处，含位置、风险、移除条件与负责人）；本文不重复债务条目。

## 5. 构建配置与工程工具链

### 5.1 vite.config.ts

- `entry: 'src/main.tsx'`；`userscript`：name/namespace/version/match/include/grant/connect/run-at
- 版本权威：`vite.config.ts` 的 `userscript.version` 是唯一版本来源，`package.json` 的 `version` 仅作镜像；`bun run check:version` 校验两者一致（递增规则见 `AGENTS.md` §4）
- `grant`：GM_xmlhttpRequest/GM_openInTab/GM_setValue/GM_getValue/GM_addValueChangeListener/GM_registerMenuCommand/GM_info/unsafeWindow
- `@require`：7 库 CDN 引入（build.externalGlobals 自动生成，URL 与原始脚本一致）；parallel_GM_xmlhttpRequest URL 失效不引入
- `css.lightningcss.errorRecovery: true`（layer.css IE hack 容错）；`build.minify` 未显式设置：vite-plugin-monkey 会把 Vite 默认值覆盖为 `false`（产物保持未压缩），需要压缩时必须显式设 `minify: true`/`'oxc'`（terser 可选已回退）
- 路径别名与 `arch/path-aliases.ts` 共享，保证 vite/vitest/tsconfig 三处一致

### 5.2 tsconfig.app.json

`strict` + `noUnusedLocals/Parameters` + `noFallthroughCasesInSwitch`；`jsx: react-jsx`；
`moduleResolution: bundler`；`target/lib: ES2020`（`Array.prototype.at` 需 ES2022，用 `[length-1]` 替代）；`include: ["src"]`。

### 5.3 测试运行器（Vitest）

- 命令：`bun run test` = `vitest run`。配置 `vitest.config.ts` 与 `vite.config.ts` 分离（不引入 react/monkey 插件），`environment: 'node'`，`include: ['tests/**/*.test.ts']`
- `tests/` 在 `src/` 之外——`tsc -b`/`eslint src/`/`vite build` 均不覆盖，测试代码不影响构建门禁与产物字节
- 被测模块以纯函数为主（`react.createElement` 构造节点，无需 JSX 转换或 DOM）；需要 DOM 时按文件启用 jsdom
- seam：`StorageManager` 构造函数 `constructor(forageInstance?: unknown)` 可注入替身 + `static __resetForTesting()`；参数用 `unknown`（遵守「触及文件时消除新增 any」）
- devDependencies：`vitest` + `jsdom`
- 仅改测试（`tests/`、`vitest.config.ts`、`package.json` 的 scripts/deps/version）不递增 `userscript.version`（版本规则见 `AGENTS.md` §4）

### 5.4 门禁与验证命令

**基础校验与本地联调命令**（各自独立运行，不互相串联）：

| 命令 | 作用 |
| :--- | :--- |
| `bun run build` | `tsc -b && vite build` |
| `bun run lint` | ESLint（TypeScript recommended + prefer-const/no-useless-escape error 门禁，no-explicit-any warn，基线 0 errors / 0 warnings） |
| `bun run lint:css` | Stylelint（`.stylelintrc.json`，CSS 一致性检查） |
| `bun run test` | Vitest 全量测试 |
| `bun run dev:sandbox` | 离线仿真站点（双子域 javdb.localhost / missav.ws.localhost、7 个 `@require` 库取自 `node_modules`、GM 存储经 SSE 跨子域实时广播） |

**独立门禁 / 验收命令**（**均不接入** build / lint / test，需单独运行）：

| 命令 | 作用 |
| :--- | :--- |
| `bun run check:structure` | §10/§11 文件行数与目录扁平度棘轮（`scripts/check-structure.ts`） |
| `bun run check:arch` | R1–R8 + 跨域白名单双向校验 + 运行时环检测 + 引用深度（`scripts/check-arch.ts` + `.dependency-cruiser.mjs`） |
| `bun run check:alias` | `arch/path-aliases.ts` ↔ `tsconfig.app.json` 双向校验 + 目标目录存在性 |
| `bun run check:docs` | ① catalog ↔ 注册数、`src/kernel` + `src/platform` 文件数、计数陈述；② 文档相对链接有效、编号文档已入索引、分类目录有 README |
| `bun run check:selectors` | 裸站点选择器棘轮（基线 `scripts/site-selector-baseline.json`） |
| `bun run check:version` | `package.json` version 与 `vite.config.ts` `userscript.version` 漂移即 FAIL |
| `bun run verify:restore:browser` | 真实恢复验收（已有 Chrome/Chromium，可用 `JHS_TEST_BROWSER` 指定路径，独立临时配置） |
| `bun run verify:userscript:e2e` | 仿真 JavDB/MissAV 站点 + 隔离 Chrome + CDP Fetch 拦截的端到端冒烟（全程离线） |

验证执行策略（按影响范围选最低充分级别、失败时说明残余风险）见 `AGENTS.md` §6。

## 6. 扩展参考与历史档案

### 6.1 上游档案（archetype）去向

原始单文件脚本与 16 个集成来源脚本**已从工作树移除**，仅保留在 git 历史中：

```bash
git log --diff-filter=D -- archetype                 # 定位删除提交
git show <删除提交>^:archetype/jhs.user.js           # 取回原始主脚本
git show <删除提交>^:archetype/videoListsTag.user.js # 取回某个集成脚本
```

源码中形如「原 `archetype/jhs.user.js` L5144」的注释属**历史溯源坐标**，
路径已不存在，按上述方式从 git 历史取回对照物。MIT 归属声明见根 `README.md`
与 `LICENSE`。

### 6.2 模块与文档入口

- 插件与共享基座完整清单：[`docs/plugin-catalog.md`](docs/plugin-catalog.md)
- 有内部结构的插件域声明卡：[`docs/modules/README.md`](docs/modules/README.md)
- 架构决策记录：[`docs/decisions/README.md`](docs/decisions/README.md)
- 变更场景模拟：[`docs/architecture/change-simulations.md`](docs/architecture/change-simulations.md)
- 宿主站点参考：[`docs/javdb-site-style.md`](docs/javdb-site-style.md)、[`docs/javdb-site-structure.md`](docs/javdb-site-structure.md)
- 产品设计上下文：[`PRODUCT.md`](PRODUCT.md)、[`DESIGN.md`](DESIGN.md)
