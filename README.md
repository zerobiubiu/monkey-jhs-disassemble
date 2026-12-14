# JavDB Power Tools

> JavDB / MissAV 双站增强用户脚本 —— 收藏管理、屏蔽过滤、跨站同步、榜单、云备份一站式工具箱。
>
> 基于 Vite + React + TypeScript 工程化构建，由原单文件混淆脚本 `jhs.user.js`（11000+ 行）
> 拆分重构而来，并集成了多个独立油猴脚本，功能逻辑与原脚本零偏差。
>
> 🛠️ **功能使用说明与详细描述见 [`GREASYFORK.md`](./GREASYFORK.md)**（脚本页附加信息同源，含逐面板设置教程与 FAQ）。

## ✨ 功能总览

脚本在 **JavDB** 与 **MissAV** 两个站点运行，覆盖列表页、详情页、演员页、清单页等场景，
完整插件清单以[可校验的目录](./docs/plugin-catalog.md)为准。

| 分类 | 核心能力 |
|------|----------|
| 📋 列表页 | 状态标签（已收藏/已观看/已屏蔽）、四栏无框三态筛选栈（归属清单 / 状态与星级 / 外站预加载 / 站点原生标签，支持左键包含、右键排除、单栏双击单选与空白双击全清）、首页每周推荐浮层、标题关键词过滤、演员屏蔽、三种排序、瀑布流自动翻页、封面高清、分类折叠、个人评分显示、外站预加载 |
| 📄 详情页 | 顶部按钮组（屏蔽/收藏/已观看/字幕搜索/评分/清单面板）、磁链过滤与多引擎聚合、DMM 预告片、第三方站点跳转、演员信息（维基百科）、收藏演员、评论/相关清单加载、标题翻译、截图墙、以图识图、FC2 支持 |
| 🏆 榜单 | 热播榜改写（日/周/月 + 评分）与 Top250 排行榜（分类/年份/字幕切换 + 登录） |
| 📚 清单管理 | 清单 checkbox 本地 IDB 同步与永久跨标签页合批实时刷新（服务端权威对账）、视频流批量加入/移出清单（中断恢复进度可最小化）、清单瀑布流、阅读进度 + 星级、模态框禁用、RESTful 链接改写、编号清单序号合并与压实整理 |
| 🔄 跨站同步 | JavDB → MissAV 收藏/屏蔽/观看状态与归属清单实时跨站同步（零网络请求，GM 存储跨域传递）、增量 journal + 修订号门控 + 对账回滚 + 崩溃恢复；MissAV 卡片底部独立展示 JavDB 归属清单与 MissAV 自身收藏状态（含 `/saved` 分页同步与详情页/iframe 预览弹窗实时联动）、MissAV 顶部三栏 Nord 无框筛选栈（状态 / MissAV / 清单）、一键复制番号与诊断菜单 |
| 💾 数据管理 | WebDav 云备份（AES-GCM 加密 + 自动备份）、本地导入导出、鉴定记录、新作品检测、访问记录、缓存管理与插件诊断 |

完整功能列表与逐项说明见 [`GREASYFORK.md`](./GREASYFORK.md#功能详解)。

视频流勾选多部视频后，点击操作条的「评价与清单」，按详情页同样的聚合方式多选逻辑清单及加入/移出。
可同时选择收藏或已读星级，一次「开始执行」完成评价与清单；默认「不修改评价」仅改清单，单独评价继续使用操作条的快捷按钮。
编号成员自动路由：加入最靠前未满清单，全满按规则续建；移出清除组内含片成员，不需要展开选择具体编号。
脚本先保存全部恢复记录，按视频并发执行：每部依次处理评价和所有选中清单，再处理下一部；其他视频的独立评价继续后台同步。评价与清单均完成才计入视频成功，清单须经网站确认并提交本地关联。
组合窗口明确选择的评价会同步网站；原快捷评价仍按设置后台异步。执行中可点击「停止执行」，等待已发出的请求确认后关闭；手动停止的任务保留记录，点击「继续执行」或重新打开窗口的「继续未完成操作」才恢复。
意外关页、断网和未确认项目会保留日志，在再次打开同源列表页或恢复联网后校验续做，也可在结果窗立即重试；其他标签页仍持有执行权时不会弹出恢复窗口或重复执行。
恢复进度窗口可「最小化」为悬浮按钮，当前页面仍可操作，任务继续执行；本轮结束后按钮闪烁，点击可展开查看成功、待完成或停止结果。主动打开的批量设置窗口（包括其中的继续/重试）不提供最小化。最小化期间仍需保持页面打开；系统开启减少动态效果时使用静态提醒。
并发默认 2，可在「设置 → 基础配置 → 网络请求 → 批量操作并发视频数」修改为正整数；保存后对下次开始或继续执行生效。
此功能要求登录网站、支持 Web Locks 和原生模态对话框的浏览器；关闭浏览器期间不会执行请求。

## 🚀 安装

### 前置要求

- 浏览器扩展 [Tampermonkey](https://www.tampermonkey.net/) v5.x+
- 浏览器：Chrome / Edge / Firefox

### 方式一：直接安装（推荐）

1. 安装 Tampermonkey 浏览器扩展
2. 打开 GitHub 上最新的构建产物 [`dist/monkey-jhs-disassemble.user.js`](./dist/monkey-jhs-disassemble.user.js)，
   Tampermonkey 会自动弹出安装确认页 → 点击安装
3. 或在 Tampermonkey 中新建脚本，粘贴内容并保存

> 脚本头部含 `@updateURL` / `@downloadURL`，Tampermonkey 会自动检查更新。

### 方式二：从源码构建

```bash
# 克隆仓库
git clone https://github.com/zerobiubiu/monkey-jhs-disassemble.git
cd monkey-jhs-disassemble

# 安装依赖（需 Bun）
bun install

# 构建
bun run build    # = tsc -b && vite build

# 产物在 dist/monkey-jhs-disassemble.user.js（约 1.17 MB / gzip 约 300 KB）
```

## ⚙️ 配置

安装后在 JavDB 页面点击导航栏的设置按钮打开设置面板（9 个面板）：

- **💾 数据备份**：WebDav 地址/用户名/密码 + 备份/恢复 + 自动备份策略
- **⚙️ 基础配置**：状态标签位置、显示开关、瀑布流加载模式等
- **🚫 屏蔽配置**：标题关键词、评论关键词
- **🌐 外部网站**：MissAv / SupJav 等第三方站点域名与启用开关
- **🧹 清理缓存**：查看/清理/导出各缓存
- **📋 清单管理器**：序号合并、排序显示、编号整理、对账校准与数据管理
- **🎬 MissAV 同步**：立即同步 / 导入 / 导出
- **⚡ 预加载配置**：列表页预加载策略与并发数
- **📊 插件诊断**：所有插件注册/CSS/handle 执行状态与耗时

每个面板的使用说明见 [`GREASYFORK.md`](./GREASYFORK.md#设置面板使用说明)。

## 🌐 支持站点

| 站点 | 域名 | 插件数 |
|------|------|--------|
| JavDB | `javdb.com` | 39 个 |
| MissAV | `missav.ws` / `missav.live` / `missav.ai` | 5 个（状态与清单/原生收藏标签、快速复制、瀑布流、三栏多维筛选栈、iframe 视频预览） |

## 🔧 技术架构

- **构建工具**：Vite 8 + vite-plugin-monkey 8
- **语言**：TypeScript 6（strict 模式，全量去 `@ts-nocheck`）
- **UI 框架**：React 19（jsxToString 渲染 HTML 字符串，不依赖 react-dom）
- **CSS 处理**：lightningcss（errorRecovery 容错 IE hack）
- **包管理**：Bun
- **代码质量**：ESLint、Stylelint、Vitest；测试数与结果以本次 `bun run test` 输出为准。
- **第三方库**：jQuery / Tabulator / layer.js / Toastify / localforage / Viewer.js / blueimp-md5 —— 7 库 CDN `@require` 外部引入（`externalGlobals` 自动生成，URL 与原始脚本一致），库 CSS 仍打包

### 插件系统

所有功能以 `BasePlugin` 子类形式注册到 `PluginManager`，统一调度：

- `initCss()` — 返回 CSS 字符串，构建时注入
- `handle()` — 主逻辑，页面加载后并发执行（按 `pageTypes` 过滤）
- `getBean(name)` — 跨插件类型安全调用（`PluginMap` 映射）
- `destroy()` — 销毁钩子（`TaskSupervisor` 统一定时器/Observer/事件监听器生命周期）

### 跨站同步架构

```
javdb 端                              GM 存储                     missav 端
─────────                             ────────                    ─────────
saveCar → callback                    jhs_car_status_delta        GM_addValueChangeListener
  → pushDelta                         = journal 数组               → consumeDeltaJournal
  → nextRevision (Web Lock)           [{action,items,ts,rev}]       → applyDelta
  → appendDeltaJournal                                             → withSyncRevision (门控+回滚)
                                                                   → upsertLocalCars → IDB
页面加载 needsSync                     jhs_car_status_data          页面加载
  → syncFullCarStatus                 = 列存+gzip 快照              → consumeFull
  → publishSnapshot (修订号保护)       {data,count,revision,        → replaceLocalCars (对账)
  → journal 裁剪                       mode,ready}                  → processAll → renderBadges
```

### 共享基础设施

`src/platform/sync/` 提供跨站同步与清单同步共用的并发控制原语：

- `withExclusiveLock` — Web Locks 统一包装（降级直接执行）
- `KeyedQueue` — 键控串行队列（同 key 串行，异 key 并发，自清理防泄漏）
- `sync-intent-journal` — 意图日志（崩溃恢复）

## 📝 开发

### 目录结构

```
src/
├── main.tsx              # 组合根：只按序调用 bootstrap（约 70 行）
├── bootstrap/            # 启动装配（CSS / 全局挂载 / 查看器 / 日志 / 插件注册 / 启动序列）
├── kernel/               # 共享内核：领域原语与纯规则（出边为空）
├── platform/             # 平台：storage / net / sync / runtime / ui / site / util
├── plugins/              # 业务上下文；每个有跨域消费者的域有 <domain>.contract.ts
├── components/           # 按插件域组织的 React 函数组件
├── constants/            # 常量
├── resources/            # 资源（icons SVG）
├── styles/               # 插件样式与设计令牌
└── types/                # 类型声明
```

架构说明与依赖规则见 [`ARCHITECTURE.md`](./ARCHITECTURE.md)。

插件与核心模块完整清单见 [`docs/plugin-catalog.md`](./docs/plugin-catalog.md)。

### 测试

```bash
bun run test             # 运行 Vitest 套件
```

### 文档

开发文档见 [`docs/`](./docs/)（文档中心），索引、规范与要求见 [`docs/README.md`](./docs/README.md)。
文档体系：01–11 为上游 242 份档案的阶段文档；12–84 为逐次变更记录（编号不可重排，索引按版本分段）；架构现状见根目录 `ARCHITECTURE.md`，ADR 与架构治理台账分列 `docs/decisions/` 与 `docs/architecture/`。已执行文档不可回改。

## 📝 更新日志

详见 [`CHANGELOG.md`](./CHANGELOG.md)。

## 📄 License & Attribution

本项目基于 **MIT 协议** 发布，详见 [`LICENSE`](./LICENSE)。

### 衍生关系声明

本项目（JavDB Power Tools）是基于 GreasyFork 脚本 [**JAV-JHS**](https://greasyfork.org/zh-CN/scripts/558525-jav-jhs)（脚本 ID: 558525）**3.3.6 版本**的二次开发。

- 原始脚本由 **zerobiubiu** 以 MIT 协议发布
- 3.3.6 之后的后续版本转为私密付费，不再公开
- 本项目基于 MIT 协议下发布的 3.3.6 版本进行拆分重构与功能扩展，行使 MIT 协议授予的修改与再发布权利
- MIT 协议为永久授权，不因后续版本改协议而失效

### 集成脚本致谢

本项目集成了以下独立油猴脚本（均来自 zerobiubiu，原始 MIT 协议）：

| 脚本 | 功能 |
|------|------|
| `jhsRatingDisplay.user.js` | 评分显示 |
| `keyPageTurning.user.js` | 快捷键翻页 |
| `modMyListOpenWay.user.js` | 清单链接改写 |
| `pageSort.user.js` | 列表页排序 |
| `statusTagFilter.user.js` | 状态标签筛选 |
| `listWaterfall.user.js` | 清单瀑布流 |
| `listReadingStatus.user.js` | 清单阅读进度 |
| `modalListDisabler.user.js` | 模态框禁用 |
| `videoListsTag.user.js` | 清单标签 |
| `listsOptionSync.user.js` | 清单选项同步 |
| `jhsCarListReader.user.js` | 状态同步器 |
| `missavStatusTag.user.js` | MissAV 状态标签 |
| `MissAV Quick Copy & Javdb Search.user.js` | MissAV 快速复制 |

原始脚本与上述集成脚本的源码已从工作树移除，归档于 git 历史（`git log --diff-filter=D -- archetype` 可定位删除提交，`git show <commit>^:archetype/jhs.user.js` 可取回）。

## 👤 Author

zerobiubiu（[GitHub](https://github.com/zerobiubiu)）
