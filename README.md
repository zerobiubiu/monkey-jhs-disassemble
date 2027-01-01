# JavDB Power Tools

> JavDB / MissAV 双站增强用户脚本 —— 收藏管理、屏蔽过滤、跨站同步、榜单、云备份一站式工具箱。
>
> 基于 Vite + React + TypeScript 工程化构建，由原单文件混淆脚本 `jhs.user.js`（11000+ 行）
> 拆分重构而来，并集成了多个独立油猴脚本，功能逻辑与原脚本零偏差。
>
> 🛠️ **功能使用说明与详细描述见 [`GREASYFORK.md`](./GREASYFORK.md)**（脚本页附加信息同源，含逐面板设置教程与 FAQ）。

## ✨ 功能总览

脚本在 **JavDB** 与 **MissAV** 两个站点运行，覆盖列表页、详情页、演员页、清单页等场景，
完整插件清单与文档入口见 [`docs/README.md`](./docs/README.md)。

| 分类 | 核心能力 |
|------|----------|
| 📋 列表页 | 状态标签（已收藏/已观看/已屏蔽及双站已读 7 种子状态融合）、五栏无框三态筛选栈（归属清单 / 状态与星级 / 外站预加载 / 站点原生标签 / MissAV 原生收藏，支持垂直拖放排序、左键包含、右键排除、单栏双击单选、空白双击全清、方案 A 双层工具条与维度 Popover）、视频流卡片方案 B 重构（悬浮顶层封面与标签折叠优先级 `MissAV > 中文 > 含磁链 > 其它`）、独立申报制左侧常驻操作栏、首页每周推荐浮层、标题关键词过滤、演员屏蔽、名称/评分/发布时间排序、瀑布流自动翻页与按页反馈「加载全部」、封面高清、分类折叠、个人评分显示、外站预加载（含请求列表浮层） |
| 📄 详情页 | 顶部按钮组（屏蔽/收藏/已观看/字幕搜索/评分/清单面板）、MissAV 原生收藏状态行、快捷评价与跨标签并发池同步保护、磁链过滤与多引擎聚合、DMM 预告片、第三方站点跳转、演员信息（维基百科）、收藏演员、评论/相关清单加载、标题翻译、截图墙、以图识图、FC2 支持 |
| 🏆 榜单 | 热播榜改写（日/周/月 + 评分）与 Top250 排行榜（分类/年份/字幕切换 + 登录） |
| 📚 清单管理 | 清单 checkbox 本地 IDB 同步与永久跨标签页合批实时刷新（服务端权威对账）、视频流批量评价与清单（逐视频并发、自动路由、「加入等待更新集合并同时收藏」快捷操作、跨标签恢复/手动停止继续/修复评价未确认/最小化进度提醒）、清单瀑布流、阅读进度 + 星级、模态框禁用、RESTful 链接改写、编号清单序号合并与压实整理 |
| 🔄 跨站同步 | JavDB → MissAV 收藏/屏蔽/观看状态与归属清单实时跨站同步（零网络请求，GM 存储跨域传递）、增量 journal + 修订号门控 + 对账回滚 + 崩溃恢复；MissAV 卡片底部独立展示 JavDB 归属清单与 MissAV 自身收藏状态（含 `/saved` 分页同步与详情页/iframe 预览弹窗实时联动）、MissAV 顶部三栏 Nord 无框筛选栈（状态 / MissAV / 清单）、同番号卡片折叠/展开、一键复制番号与诊断菜单；JavDB 全站顶栏「MissAV 收藏」本地虚拟瀑布流清单页（`/about?handleMissavSaved=1`，永久缓存、限流补查、全量 6 项排序与离屏筛选池、查询进度表） |
| ⌨️ 快捷键 | 全局可配置快捷键（`run-at: document-start` 早注抢占、冲突检测与自动推荐、列表页双击 `ESC` 清空选择、设置页分组筛选与录制改键） |
| 💾 数据管理 | WebDav 云备份（AES-GCM 加密 + 自动备份）、Git 备份、本地导入导出、鉴定记录、新作品检测、访问记录、缓存管理（对齐列表、有界截断预览、带后果确认弹窗）、操作同步、批量任务与插件诊断 |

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
2. 打开 GitHub Releases 最新构建产物直链：[`javdb-power-tools.user.js`](https://github.com/zerobiubiu/monkey-jhs-disassemble/releases/latest/download/javdb-power-tools.user.js)，
   Tampermonkey 会自动弹出安装确认页 → 点击安装
3. 或从 [Releases 页面](https://github.com/zerobiubiu/monkey-jhs-disassemble/releases/latest) 下载安装

> 当前产物头部未声明 `@updateURL` / `@downloadURL`，更新请重新打开上面的 latest 直链覆盖安装。
> Sleazy Fork 镜像（[`586120`](https://sleazyfork.org/scripts/586120-javdb-power-tools)）已于 `v2.25.25` 恢复 Webhook 自动同步（脚本内全部 CSS 已外置为 `@resource`）；如遇镜像同步延迟，也可直接使用上方 GitHub Releases 直链。

### 方式二：从源码构建

```bash
# 克隆仓库
git clone https://github.com/zerobiubiu/monkey-jhs-disassemble.git
cd monkey-jhs-disassemble

# 安装依赖（需 Bun）
bun install

# 构建
bun run build    # = tsc -b && vite build

# 产物在 dist/monkey-jhs-disassemble.user.js（发布版约 1.78 MB / gzip 约 431 KB，60 条 jsDelivr @resource）
# 与 dist/monkey-jhs-disassemble.local.user.js（本地自包含内联 CSS 版，约 2.20 MB / gzip 约 550 KB）
```

## ⚙️ 配置

安装后在 JavDB 页面点击导航栏的设置按钮打开设置面板（原生 HTML/CSS 双主题设置中心，三组共 **13 个面板**）：

- **数据与配置**
  - **💾 数据备份**：WebDav 地址/用户名/密码 + Git 备份 + 备份/恢复 + 自动备份策略
  - **⚙️ 基础配置**：状态标签位置、显示开关、瀑布流加载模式、批量并发与 feature flag
  - **🚫 屏蔽配置**：标题关键词、评论关键词
  - **🌐 外部网站**：MissAv / SupJav 等第三方站点域名与启用开关
- **内容与工具**
  - **🧹 缓存管理**：对齐列表查看/有界截断预览/导出各缓存，清理前带范围与后果确认
  - **📋 清单管理器**：序号合并、排序显示、编号整理、对账校准与数据管理
  - **⚡ 预加载配置**：列表页预加载策略、站点开关与并发数
  - **⌨️ 快捷键**：分组筛选、录制改键、冲突检测与自动推荐
- **同步与诊断**
  - **🔁 收藏同步**：JHS ↔ JavDB 双向增量同步
  - **🎬 MissAV 同步**：立即同步 / 导入 / 导出
  - **🧭 操作同步**：视频操作在插件与网站的同步状态
  - **📦 批量任务**：查看、继续、放弃未完成任务及「修复评价未确认」
  - **📊 插件诊断**：所有插件注册/CSS/handle 执行状态与耗时

每个面板的使用说明见 [`GREASYFORK.md`](./GREASYFORK.md#设置面板使用说明)。

## 🌐 支持站点

| 站点 | 域名 | 插件数 |
|------|------|--------|
| JavDB | `javdb.com` | 41 个 |
| MissAV | `missav.ws` / `missav.live` / `missav.ai` | 6 个（状态与清单/原生收藏标签、快速复制、瀑布流、三栏多维筛选栈、同番号卡片折叠、iframe 视频预览） |

## 🔧 技术架构

技术栈、目录分层、插件系统、跨站同步与共享基础设施的完整说明见 [`ARCHITECTURE.md`](./ARCHITECTURE.md)；各插件域职责、文件清单与契约见 [`docs/README.md`](./docs/README.md) 索引的分类目录。本文件只保留使用说明与功能概览。

## 📝 开发

### 目录结构

仓库与 `src/` 分层目录见 [`ARCHITECTURE.md`](./ARCHITECTURE.md) §2。

### 测试

```bash
bun run test             # 运行 Vitest 套件
```

### 文档

开发文档入口：[`docs/README.md`](./docs/README.md)（按分类目录树组织，各分类与子目录由本目录 `README.md` 管理；写作规范、流程与门禁按该入口指引）。架构现状见 [`ARCHITECTURE.md`](./ARCHITECTURE.md)。已执行变更文档不可回改。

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

本项目集成了以下独立油猴脚本（均来自 zerobiubiu，原始 MIT 协议；13 份原始脚本集成后对应 12 个插件，`listsOptionSync` 与 `videoListsTag` 合并为 `VideoListsTagPlugin`）：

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
