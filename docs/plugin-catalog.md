# 插件与核心模块清单

> **文档类型**：📄 参考说明（当前状态文档）
> **文档状态**：📄 参考
> **说明**：本文件是 `AGENTS.md` §3.3/§3.4 的目录数据落点——全部插件清单与 `src/core/` 模块清单。
> 架构关系与规则见 [`AGENTS.md`](../AGENTS.md)；文档索引、规范与要求见 [`README.md`](README.md)。
> **新增/删除插件、核心模块或存储域文件时，必须同步更新本文件与 `AGENTS.md` 的插件/模块计数；`bun run check:docs` 会校验插件集合、插件计数、站点拆分（JavDB/MissAV）与 `src/core/` 文件数，不符即 FAIL。**
> 本文件是可机器校验的**当前状态文档**：§1 插件表必须与 `src/main.tsx` 的 `manager.register(...)` 一一对应；§2 核心模块表必须覆盖 `src/core/` 全部 `.ts`/`.tsx`（`storage/`、`sync/`、`util/` 三个子目录允许用汇总行，行内数量须与目录实际文件数一致）。

## 1. 插件清单

共 44 个功能插件（JavDB 39 + MissAV 5）。多模块插件的子目录拆分见各插件源码目录（`src/plugins/<name>/`）。

### 1.1 主脚本拆分插件（21 个）

来自 `archetype/jhs.user.js`

| 插件 | 职责 |
|------|------|
| ListPagePlugin | 列表页过滤/状态标签/翻译/点击；推荐浮层独立筛选；评价与多选聚合清单逐视频并发（默认2可设置）、自动路由、预写/回查/进度及原子跨页恢复、手动停止与继续；仅恢复进度可最小化并在结束时提醒 |
| AutoPagePlugin | 瀑布流自动翻页 |
| FoldCategoryPlugin | 折叠分类 |
| HistoryPlugin | 鉴定记录 |
| SettingPlugin | 设置弹窗（侧栏+面板）+ WebDav/Git 备份 + 缓存清理 |
| NavBarPlugin | 导航栏 |
| HitShowPlugin | 热播 |
| Top250Plugin | 保留原站 Top250 分页；从榜单外的导航入口打开增强榜单，按分类、年份、字幕和页码展示 |
| DetailPagePlugin | 详情页主插件 |
| ReviewPlugin | 评论 |
| DetailPageButtonPlugin | 详情页想看/观看/评分/清单/字幕/清单序号合并/自动校验；快捷评价与列表同步共享按视频网络锁、短账本锁及 revision 回执保护 |
| HighlightMagnetPlugin | 高亮磁链 |
| PreviewVideoPlugin | 预览视频 |
| ActressInfoPlugin | 演员信息 |
| OtherSitePlugin | 第三方站点（含列表页预加载、推荐打开时按需预加载与同番号任务/徽标同步） |
| WantAndWatchedVideosPlugin | 想看/已观看 |
| RelatedPlugin | 相关清单 |
| BlacklistPlugin | 黑名单 |
| FavoriteActressesPlugin | 收藏演员 |
| NewVideoPlugin | 新作品检测 |
| Fc2Plugin | FC2 |

### 1.2 独立脚本集成插件（12 个）

来自 `archetype/*.user.js`

| 插件 | 来源脚本 |
|------|----------|
| RatingDisplayPlugin | jhsRatingDisplay.user.js |
| KeyPageTurningPlugin | keyPageTurning.user.js |
| ModMyListOpenWayPlugin | modMyListOpenWay.user.js |
| PageSortPlugin | pageSort.user.js |
| StatusTagFilterPlugin | statusTagFilter.user.js |
| ListWaterfallPlugin | listWaterfall.user.js |
| ListReadingStatusPlugin | listReadingStatus.user.js |
| ModalListDisablerPlugin | modalListDisabler.user.js |
| VideoListsTagPlugin | listsOptionSync + videoListsTag；原生与批量清单共用最新意图及 videoId 关联锁，恢复、自动补推和快照回写拒绝旧意图；列表页永久实时同步并合批精准刷新，筛选栏支持左键包含/右键排除/双击单选 |
| CarListReaderPlugin | jhsCarListReader.user.js；同步负责 JavDB `car_list` 与 `VltDb` 归属清单跨站发布（含 iframe 实时推送） |
| MissavStatusTagPlugin | missavStatusTag.user.js；渲染封面 JavDB 状态徽标与卡片底部独立区（MissAV 原生收藏徽标 + JavDB 归属清单），含详情/iframe 收藏按钮实时联动与 `/saved` 同源分页同步 |
| MissavQuickCopyPlugin | MissAV Quick Copy & Javdb Search.user.js |

### 1.3 升级新插件（5 个，feature flag 可关）

对照 `jhs.3.3.6.027`（CoverButtonPlugin 已删除）

| 插件 | flag | 职责 |
|------|------|------|
| TranslatePlugin | translatePlugin | 详情页标题翻译 |
| ScreenShotPlugin | screenShotPlugin | javstore 截图墙 |
| MagnetHubPlugin | magnetHubPlugin | 多引擎磁链 |
| ImageRecognitionPlugin | imageRecognitionPlugin | 以图识图 |
| Fc2By123AvPlugin | fc2By123AvPlugin | 123Av FC2 浏览 |

### 1.4 新增功能插件（6 个）

本项目自创（非 archetype 拆分/集成/升级）

| 插件 | 职责 |
|------|------|
| VisitHistoryPlugin | 访问记录：详情页元数据链接悬浮「最近打开时间」 |
| ListReflowPlugin | 清单页编号整理：压实计划预览（期1）+ 压实执行引擎（期2） |
| SiteTagFilterPlugin | 站点原生卡片标签筛选：实时采集卡片 `div.tags.has-addons` 内原生 `span`（排除 `.status-tag`），不预设名单动态渲染芯片，支持左键包含/右键排除/双击单选、无标签/瀑布流增量刷新与推荐浮层交集协同 |
| MissavAutoPagePlugin | MissAV 列表页瀑布流：点击加载下一页 + 加载全部 + 回到顶部；修复懒加载封面（data-src→src）；视频页守卫 |
| MissavStatusFilterPlugin | MissAV 多栏筛选栈（状态 / MissAV 原生收藏 / JavDB 归属清单）：复用共享三态引擎（左键包含/右键排除/各栏独立双击单选/栈空白区双击全清，三栏独立标记求交集）；Nord 暗色无背板 subgrid 透贴样式与窄屏自适应；cell 级显隐 + 一键同步收藏按钮 |
| MissavVideoPreviewPlugin | MissAV 视频流 iframe 详情弹窗：捕获阶段拦截 + 修饰键保留原生新标签 + 放行状态徽标与卡片底部独立信息区 + 可嵌套弹窗 |

## 2. 核心模块 `src/core/`

共 **71 个文件**：顶层 26 + `domain/`（领域层共享内核）1 + `storage/` 12 + `sync/` 4 + `util/` 27 + `auth/` 1。`domain/`、`storage/`、`sync/`、`util/`、`auth/` 五个子目录按职责聚合，逐个文件的职责见下表；子目录内其余文件按同名模式归类。

| 文件 | 职责 |
|------|------|
| feature-flags.ts | 升级特性开关（localStorage 可覆盖） |
| libs.ts | 第三方库 CDN @require（externalGlobals）+ 挂全局（$/layer/Tabulator/Toastify/localforage/Viewer/md5），库 CSS 仍打包 |
| _jquery-global.ts | jquery 副作用模块（先于 layer 挂 window.jQuery） |
| storage-manager.ts | IndexedDB 存储管理（JAV-JHS/appData，localforage 实例；运行时缓存清理；CRUD 已按域委托至 `storage/`） |
| domain/car-num.ts | 番号（影片身份）领域规则单点权威：三套归一化策略（upper 存储键 / rating 评分键 / path MissAV 页面形态）、匹配键与等价判定、西方番号格式化；纯函数、零基础设施依赖（doc/46） |
| storage/blacklist-ops.ts | 黑名单演员/关键词读写 |
| storage/blacklist-car-list-ops.ts | 黑名单番号清单读写（缓存 + 修订号） |
| storage/cache-invalidation.ts | 按写入类型（data/settings）分流远程缓存失效（doc/39） |
| storage/backup-restore.ts | 备份全键写入、JSON 值深比较、持久化回读与失败补偿（不清空无关键） |
| storage/car-list-ops.ts | 番号清单 car_list 增删改查与共享短写锁；条件批量提交保护组合评价；变更回调与修订号 |
| storage/favorite-actress-ops.ts | 收藏演员清单读写 |
| storage/keyword-ops.ts | 标题/评论过滤关键词读写 |
| storage/storage-migrations.ts | 版本化存储迁移（含历史 snake_case 兼容步骤） |
| storage/persistent-data-backend.ts | JAV-JHS-PersistentData 的 IndexedDB 连接、记录类型与批量事务后端 |
| storage/persistent-data-store.ts | JavDB 大型缓存/恢复日志的独立 IndexedDB 存储、兼容读写与恢复后的后端回读校验 |
| storage/persistent-data-migration.ts | localStorage → 持久数据 IndexedDB 的复制、校验、清理与旧备份迁移 |
| storage/external-visit-ops.ts | 外部站点访问统计读写（按番号单条记录 + 站点分列；读取失败降级为零值） |
| gm-http.ts | GM_xmlhttpRequest 封装（GET/POST/分块下载/重试） |
| common-util.ts | 通用工具（retry/htmlTo$dom/getUrlParam/isMobile/loopDetector） |
| toast.ts / loading.ts / logger.tsx | Toastify 封装（show.ok/error/success）/ 加载遮罩 / 日志控制台（clog） |
| viewer.ts | Viewer.js 配置 |
| webdav.ts / webdav-crypto.ts / gfriends.ts | WebDav 客户端 / WebDav 加密解密 / GFriends 数据 |
| backup-crypto.ts | 备份 AES-GCM 加解密（口令派生）与明文/V1/V2 统一解码、导入前格式校验 |
| backup-extra-storage.ts | 备份附加存储采集、格式检查与恢复校验（GM/localStorage 白名单、持久 namespace） |
| layer-wrapper.ts | layer.js 包装（默认 closeBtn/shadeClose + ESC 栈；注入 layer-fix.css） |
| tooltip.ts / style-injector.ts | tooltip / CSS 注入（injectCss） |
| jsx-to-string.ts | 轻量 JSX→HTML 字符串渲染器（替代 react-dom/server） |
| async-task-queue.ts | 异步任务队列 |
| auto-backup.ts | 自动备份（凭证 ID 管理 + 触发判断 + 增量滚动文件名） |
| plugin-diagnostics.tsx | 插件诊断（状态表格 + 纯文本报告 + GM 菜单注册） |
| page-context.ts | 集中式页面类型检测（detectPageContext + pageContext 单例） |
| task-supervisor.ts | AbortSignal 统一生命周期管理（定时器/Observer/事件监听器） |
| pagination-state.ts | 瀑布流分页状态机（idle/loading/error/exhausted + retry） |
| storage-revision.ts | 跨标签页存储修订号追踪（BroadcastChannel 广播 + 缓存失效回调） |
| sync/ | 4 个文件：withExclusiveLock（Web Locks 包装，降级直接执行）、KeyedQueue（键控串行队列）、sync-intent-journal（意图日志，崩溃后恢复消费）、index（barrel） |
| auth/ | 1 个文件：app-auth（移动端 API 登录弹窗共享入口；/v1/sessions 提交流程，供 Top250 增强榜单与 FC2 详情弹窗复用，doc/80） |
| util/ | 27 个文件：broadcast（三重广播总线，支持 AbortSignal）、back-to-top、tabulator-factory、util-async/clipboard/cookie/date/dom/download/misc/popup/retry/sort/status-tag/translate/url、site/selectors（站点原生选择器注册表）、site/actress-links（演员链接新旧结构兼容）、site/missav-paths（MissAV 视频页/收藏页路径判定、slug 提取与收藏页地址构造）、site/csrf（CSRF 令牌读取）、site/list-mount（列表页筛选栏挂载锚点与空白双击清空绑定）、site/filter-scope（主流与浮层筛选范围、挂载与隐藏交集）、site/filter-chips（四栏共享三态芯片包含/排除/双击单选与栈容器清空引擎）、esc-layer、logger-panel、util-simple-lists、util-fetch-html（同源 fetch 规避 Cloudflare 403） |
