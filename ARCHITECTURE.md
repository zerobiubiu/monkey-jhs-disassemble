# JavDB Power Tools 架构地图

> 本文档描述 `monkey-jhs-disassemble`（对外名称 **JavDB Power Tools**）**当前有效**的系统架构：项目定位、目录与分层、运行时核心机制、关键业务上下文、依赖与一致性模型、构建配置与验证方式。
> 随系统演进持续更新；文档地图与分类索引见 [`docs/README.md`](docs/README.md)，历史背景与变更过程见其索引的 `docs/changes/**/NN-*.md`，不可变决策见 [`docs/decisions/`](docs/decisions/README.md)，技术债见 [`docs/architecture/tech-debt.md`](docs/architecture/tech-debt.md)。
> **文档分工**：本文件是仓库级架构地图，只写顶层结构、分层与跨域约定；子级细节由对应子文档自管（域级见 [`docs/modules/README.md`](docs/modules/README.md)，跨域流程/机制细则见 [`docs/architecture/README.md`](docs/architecture/README.md)，清单见 [`docs/reference/README.md`](docs/reference/README.md)）。agent 执行规则见 [`AGENTS.md`](AGENTS.md)；文档体系见 [`docs/README.md`](docs/README.md)；产品与视觉见 [`PRODUCT.md`](PRODUCT.md)、[`DESIGN.md`](DESIGN.md)。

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
| 规范级别 | **L3（全域）** | 用户明确决策；与规范「只在核心域投入完整战术 DDD」的偏离、理由与重审条件见 [全域 L3 分级与本项目的一致性缺口](docs/decisions/full-l3-dev-frame.md) |
| 边界单元 | 插件域（47 个）+ 共享基座（kernel / platform） | 见 §2、§3.3 |
| 边界协作边 | 由 `arch/boundary-whitelist.json` 唯一登记，全部 `keep-contract` | 禁止新增未登记边 |

### 1.3 层级自治原则

本项目架构与文档统一按**层级自治**组织：每一级只直接呈现/管理本级内容与对子级的约定，子级内容由子级自行维护；父级不复制子级清单、规则与细则。

| 层级 | 载体 | 负责内容 |
| :--- | :--- | :--- |
| 根级 | `ARCHITECTURE.md`（本文） | 顶层目录、分层职责、边界规则（R1–R8）、一致性模型、构建与门禁；不展开域内实现 |
| 域/模块级 | `docs/modules/<domain>.md`、`docs/reference/plugin-catalog.md`、`docs/reference/javdb-site-*.md` | 域的职责、文件清单、公开契约、协作边；站点与模块清单事实 |
| 细则级 | `docs/architecture/README.md` | 根文档委托的跨域流程与专项机制细则、变更场景模拟、技术债 |
| 文档体系 | `docs/README.md` 及各级 `README.md` | 每层目录只索引本级直接内容与子目录入口；下级索引/规则由子级 README 维护 |

新增或调整内容时必须放到对应层级：父级只补约定与入口链接，子级细节留在子级；不得向上堆积。

## 2. 目录结构与分层映射

### 2.1 仓库目录总览

```text
monkey-jhs-disassemble/
├── src/                    # 源码（tsconfig include；分层见 §2.2）
├── arch/                   # 架构契约：path-aliases.ts、boundary-whitelist.json、arch-baseline.json
├── docs/                   # 文档中心（顶层索引与分类见 docs/README.md）
├── tests/                  # Vitest 单元/接线测试；browser/ 隔离 Chrome 验收；e2e/ 仿真站点冒烟
├── dist/                   # 构建产物（vite build 清空重建）
├── AGENTS.md               # agent 执行规则
├── ARCHITECTURE.md         # 本文档（仓库级架构地图）
├── CHANGELOG.md            # 更新日志
├── PRODUCT.md              # 产品定位、品牌个性与界面设计原则
├── DESIGN.md               # 视觉设计系统
└── vite.config.ts / tsconfig*.json / package.json / bun.lock
```

### 2.2 `src/` 分层与边界约定

```text
src/
├── main.tsx          # 组合根（约 71 行）：只按序调用 bootstrap，不含业务逻辑
├── bootstrap/        # 启动装配（css / globals / viewer / logger / plugins / boot）
├── kernel/           # 共享内核（9 个）：领域原语与纯规则，项目内出边为空
├── platform/         # 平台（92 个）：纯技术能力，不得依赖业务上下文（明细见 docs/reference/README.md）
├── plugins/          # 业务上下文：47 个插件（23 个有内部结构域 + 24 个单文件插件）；跨域只经 <domain>.contract.ts
├── components/       # React 函数组件（141 个，jsxToString → HTML，按插件域分子目录）
├── constants/        # 纯常量（站点与领域常量）
├── types/            # 全局类型声明
├── resources/        # SVG 图标等静态资源
└── styles/           # CSS（?raw 导入，经 injectCss 注入）
```

- 各层/各域的文件清单、导出、协作边：域内见 [`docs/modules/README.md`](docs/modules/README.md)，共享基座与单文件插件见 [`docs/reference/plugin-catalog.md`](docs/reference/plugin-catalog.md)；本文不展开。
- 插件域内部约定：存在跨域依赖的域以 `<domain>.contract.ts` 为公开契约入口（跨域引用只允许命中契约）；内部按职责拆分子目录，插件入口注册到 `PluginManager`。
- **路径别名**（单一事实来源 `arch/path-aliases.ts`，三处同步由 `check:alias` 校验）：`@kernel` `@platform` `@plugins` `@components` `@constants` `@types-app` `@resources` `@styles`。

## 3. 运行时核心架构

### 3.1 入口 `src/main.tsx`（组合根）

**职责**：只做装配（规范 3.3.6），不含业务逻辑。当前约 76 行，按序调用：

0. `import './bootstrap/early-shortcuts'` — `document-start` 零 DOM 抢占快捷键捕获权（`window`/`unsafeWindow` 捕获监听 + `EventTarget.prototype.addEventListener` 代理，仅 JavDB）
1. `import '@platform/runtime/libs'` — 第三方库 CDN @require 注入，挂全局（$/layer/Tabulator/Toastify/localforage/Viewer/md5）
2. DOM 就绪后执行 `startApp()`（`readyState === 'loading'` 时等待 `DOMContentLoaded`，否则立即同步执行）：`injectGlobalCss()` → `mountCoreGlobals()` → `mountRefreshChannel()` → `injectLoadingCss()` + `mountUiGlobals()` → `setupImageViewer(injectViewerCss)` → `setupLogger(injectLoggerCss)` → `setupTooltip()` / `mountCredentialHelpers()` / `setupLayerWrapper()` → `createPluginManager()` → `runBootSequence(pluginManager)`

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

共 **47 个功能插件**（JavDB 41 + MissAV 6）：主脚本拆分 21 + 独立脚本集成 12 + 升级新插件 5（feature flag 可关）+ 新增功能插件 9。完整清单（含职责/来源脚本/flag）见 [`docs/reference/plugin-catalog.md`](docs/reference/plugin-catalog.md)。

- **`src/kernel/`（9 个）**：共享内核（领域原语与纯规则）；零 IO/框架/DOM，**项目内出边为空**（R8 门禁强制）。
- **`src/platform/`（92 个）**：纯技术能力；可依赖 kernel，**严禁依赖任何业务上下文**（R8 门禁强制）。
- `constants/` 与 `types/` 是纯数据/类型层。模块明细见 [`docs/reference/plugin-catalog.md`](docs/reference/plugin-catalog.md)；`bun run check:docs` 校验 catalog 与实际注册、共享基座文件数、文档链接与索引完整性。

### 3.4 关键业务上下文架构（委托明细）

跨域业务流程细化在 `docs/architecture/` 自管，本文只保留入口；各域职责、文件清单、公开契约与协作边见 [`docs/modules/README.md`](docs/modules/README.md)。

- §3.4.1 首页「每周推荐」与列表筛选 → [`docs/architecture/list-and-filter-flow.md`](docs/architecture/list-and-filter-flow.md)
- §3.4.2 列表批量操作与恢复 → [`docs/architecture/batch-lists-flow.md`](docs/architecture/batch-lists-flow.md)
- §3.4.3 MissAV 跨站与原生状态扩展 → [`docs/architecture/missav-cross-site-flow.md`](docs/architecture/missav-cross-site-flow.md)

### 3.5 组件体系 `src/components/`

所有组件都是 **React 函数组件**，返回 JSX，经 `jsxToString()` 转 HTML 字符串后供插件 `.append()` / `.html()` / `layer.open content` 消费；不使用 react-dom/server。设置中心 Shoelace 组件与技术基线见 [`docs/architecture/setting-dialog.md`](docs/architecture/setting-dialog.md)。

### 3.6 样式体系 `src/styles/`

CSS 文件通过 `?raw` import 为字符串，由 `initCss()` 返回 → `processCss()` → `utils.insertStyle()` 注入。
顶层 CSS 由 `main.tsx` 的 `injectCss()` 直接注入（最先 `design-tokens.css` 设计令牌 →
`accessibility.css` 无障碍样式 → `filter-chip-base.css` 筛选芯片共享基础）。
独立平台服务可自带样式按需幂等懒注入（如 `platform/site/side-bar-registry.ts` 注入
`src/styles/site/side-bar-registry.css`，确保跨页面左侧按钮栏外观不受各业务 CSS 干扰）。
所有 CSS 已清理 `transition: all` 反模式，使用具体过渡属性。

### 3.7 全局类型 `src/types/`

`src/types/globals.d.ts` 声明 Tampermonkey Grant API（`GMXmlHttpRequestDetails` 接口 + 精确函数签名）
和运行时全局（$/layer/Tabulator/utils/gmHttp/storageManager/clog/show 等）。
GM API 已类型化，应用全局仍为 `any`（后续逐步消除）。
`src/types/backup-restore.ts` 声明备份恢复所需的最小存储契约。

### 3.8 设置弹窗架构（SettingPlugin）

设置弹窗结构、侧栏面板、快捷键页、打开/切换/新增面板约定与 Shoelace 基线见 [`docs/architecture/setting-dialog.md`](docs/architecture/setting-dialog.md)；本文件不展开。

## 4. 架构约束与一致性模型

### 4.1 上下文地图与依赖规则（R1–R8）

上下文按协作关系分三类（完整职责/文件清单见 [`docs/reference/plugin-catalog.md`](docs/reference/plugin-catalog.md)）：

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

- `entry: 'src/main.tsx'`；`userscript`：name/namespace/version/match/include/grant/connect/run-at（`document-start`，早注抢占快捷键捕获权，DOM 启动延迟至 `DOMContentLoaded`）
- 版本权威：`vite.config.ts` 的 `userscript.version` 是唯一版本来源，`package.json` 的 `version` 仅作镜像；`bun run check:version` 校验两者一致（递增规则见 `AGENTS.md` §4）
- `grant`：GM_xmlhttpRequest/GM_openInTab/GM_setValue/GM_getValue/GM_getResourceText/GM_deleteValue/GM_addValueChangeListener/GM_registerMenuCommand/GM_info/unsafeWindow
- `@require`：7 库 CDN 引入（build.externalGlobals 自动生成，URL 与原始脚本一致）；parallel_GM_xmlhttpRequest URL 失效不引入
- `@resource`：4 份第三方库 CSS（jsDelivr npm 固定版本：layer / toastify / viewer / tabulator）+ 56 份自有 `src/styles/**/*.css`（`arch/external-styles-plugin.ts` 生成 jsDelivr gh `@v<version>` `text/css` `@resource`，运行时经 `platform/runtime/style-resources.ts` 同步读取；`check:version` 校验 `collectStyleResources` 版本与 `userscript.version` 一致），保证未压缩 `.user.js` 低于 Greasy Fork / Sleazy Fork 的 2,097,152 字符上限；`bun run build` 同时执行 `vite build --mode standalone` 生成自包含内联 CSS 的 `dist/monkey-jhs-disassemble.local.user.js`（未压缩、无 `@resource` / `GM_getResourceText`），供本地 `@require file:///...` 调试使用
- `css.lightningcss.errorRecovery: true`（历史 CSS 容错）；`build.minify` 未显式设置：vite-plugin-monkey 会把 Vite 默认值覆盖为 `false`（产物保持未压缩），需要压缩时必须显式设 `minify: true`/`'oxc'`（terser 可选已回退）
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
| `bun run check:docs` | ① catalog ↔ 注册数、`src/kernel` + `src/platform` 文件数、计数陈述；② 文档相对链接有效、目录树/索引完整、编号按层级归位（changes 主题目录 01–14 与各目录内文档序号唯一连续，其它目录纯语义名） |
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

- 文档总入口：[`docs/README.md`](docs/README.md)
- 架构细则与治理台账：[`docs/architecture/README.md`](docs/architecture/README.md)
- 插件与共享基座清单：[`docs/reference/README.md`](docs/reference/README.md)
- 有内部结构的插件域声明卡：[`docs/modules/README.md`](docs/modules/README.md)
- 架构决策记录：[`docs/decisions/README.md`](docs/decisions/README.md)
- 产品设计上下文：[`PRODUCT.md`](PRODUCT.md)、[`DESIGN.md`](DESIGN.md)
