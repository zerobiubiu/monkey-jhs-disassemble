# 插件与核心模块清单

> **文档类型**：📄 参考说明（当前状态文档）
> **文档状态**：📄 参考
> **说明**：本文件是 `ARCHITECTURE.md` 的插件与共享基座目录数据落点——全部插件清单与共享基座（`src/kernel/` + `src/platform/`）模块清单。
> 架构关系与规则见 [`ARCHITECTURE.md`](../../ARCHITECTURE.md)；文档索引、规范与要求见 [`README.md`](../README.md)。
> **新增/删除插件、核心模块或存储域文件时，必须同步更新本文件与 `ARCHITECTURE.md` 的插件/模块计数；`bun run check:docs` 会校验插件集合、插件计数、站点拆分（JavDB/MissAV）与共享基座（kernel + platform）文件数，不符即 FAIL。**
> 本文件是可机器校验的**当前状态文档**：§1 插件表必须与 `src/main.tsx` 的 `manager.register(...)` 一一对应；§2 模块表必须覆盖 `src/kernel/` 与 `src/platform/` 全部 `.ts`/`.tsx`（子目录允许用汇总行，行内数量须与目录实际文件数一致）。

## 1. 插件清单

共 47 个功能插件（JavDB 41 + MissAV 6）。多模块插件的子目录拆分见各插件源码目录（`src/plugins/<name>/`）。

### 1.1 主脚本拆分插件（21 个）

来自原始主脚本 `jhs.user.js`（源码已归档于 git 历史，见 [ARCHITECTURE.md](../../ARCHITECTURE.md) §6.1）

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

来自独立脚本 `*.user.js`（源码已归档于 git 历史，见 [ARCHITECTURE.md](../../ARCHITECTURE.md) §6.1）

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

### 1.4 新增功能插件（9 个）

本项目自创（非原始脚本拆分/集成/升级）

| 插件 | 职责 |
|------|------|
| ShortcutPlugin | 可配置快捷键：单一全局 keydown 分发器 + 设置「快捷键」管理页（录制改键/清除/恢复默认/冲突提示）；详情页收藏/已看/屏蔽/聚焦清单搜索/预告片，列表页上下页与回顶，全局设置与日志开关；方向键翻页由本插件按默认键位接管（KeyPageTurningPlugin 只保留动作实现） |
| VisitHistoryPlugin | 访问记录：详情页元数据链接悬浮「最近打开时间」 |
| ListReflowPlugin | 清单页编号整理：压实计划预览（期1）+ 压实执行引擎（期2） |
| SiteTagFilterPlugin | 站点原生卡片标签筛选：实时采集卡片 `div.tags.has-addons` 内原生 `span`（排除 `.status-tag`），不预设名单动态渲染芯片，支持左键包含/右键排除/双击单选、无标签/瀑布流增量刷新与推荐浮层交集协同 |
| MissavAutoPagePlugin | MissAV 列表页瀑布流：点击加载下一页 + 加载全部 + 回到顶部；修复懒加载封面（data-src→src）；视频页守卫 |
| MissavStatusFilterPlugin | MissAV 多栏筛选栈（状态 / MissAV 原生收藏 / JavDB 归属清单）：复用共享三态引擎（左键包含/右键排除/各栏独立双击单选/栈空白区双击全清，三栏独立标记求交集）；Nord 暗色无背板 subgrid 透贴样式与窄屏自适应；cell 级显隐（收藏同步入口只在油猴菜单，栏内不摆按钮） |
| MissavCardGroupPlugin | MissAV 同番号卡片折叠：同一网格内番号相同且标题兼容的版本按优先级保留主卡，其余折叠为「同番号 +N · 展开」，展开后紧随主卡并排对比；控件全部嵌在封面左上角叠层胶囊（主卡 `+N`/`收起`、成员 `2/3` 静默角标），筛选栈末尾追加无框内联静默开关，另提供油猴菜单「合并同番号：切换开/关」；收藏页不启用 |
| JavdbMissavSavedPlugin | JavDB 全站顶栏挂载「MissAV 收藏」本地清单入口并驱动 `/about?handleMissavSaved=1` 免登录虚拟瀑布流页（按 MissAV 收藏页顺序反查 JavDB 并渲染原生卡片流，持久缓存随备份不写 `vlt_inventory`）；列表/首页/详情页只读消费 MissAV 原生收藏镜像（封面心形角标、内联标签与详情状态行） |
| MissavVideoPreviewPlugin | MissAV 视频流 iframe 详情弹窗：捕获阶段拦截 + 修饰键保留原生新标签 + 放行状态徽标与卡片底部独立信息区 + 可嵌套弹窗 |

## 2. 共享基座 `src/kernel/` + `src/platform/`

共 **105 个文件**：`kernel/`（共享内核）9 + `platform/`（平台）96。

**为什么二分（规范 3.3.5）**：
- `kernel/` 只放跨上下文共享的**领域原语与纯规则**（番号身份 / 分页状态 / 纯工具函数），零 IO、零框架、零 DOM，对项目内任何上层出边为空。
- `platform/` 是**纯技术能力**（存储 / 网络 / 日志 / 配置 / 锁 / 队列 / DOM 工具 / 站点适配），可以依赖 kernel，**严禁依赖任何业务上下文**（`R8-platform-not-to-context` 门禁强制）。

> 迁移前二者合居 `src/core/`（共享内核与平台混在一起，`constants → core` 与 `core → components` 反向边由此产生）。P1 按规范 3.3.5 拆开后，`src/kernel/` 与 `src/platform/` 的依赖方向由 `bun run check:arch` 强制。

### 2.1 共享内核 `src/kernel/`（9 个，全部零依赖）

| 文件 | 职责 |
|------|------|
| car-num.ts | 番号（影片身份）领域规则单点权威：三套归一化策略（upper 存储键 / rating 评分键 / path MissAV 页面形态）、匹配键与等价判定、西方番号格式化；纯函数、零基础设施依赖（doc/46） |
| list-merge.ts | 清单序号合并纯逻辑（P3 从 detail-page-button 下沉）：清单名序号解析  规则、按 base 归组、容量 501 路由、合并配置解析；零 IO，被 3 域共用 |
| pagination-state.ts | 瀑布流分页状态机（idle/loading/error/exhausted + retry） |
| async-task-queue.ts | 异步任务队列（任务句柄 getTasks/cancel/prioritize + 取消自检） |
| sync-queue.ts | 键控串行队列 KeyedQueue（同 key 串行，异 key 并发） |
| util-sort.ts | 排序工具 |
| util-date.ts | 日期工具 |
| util-retry.ts | 重试工具 |
| util-async.ts | 异步工具（withLoading / sleep 等） |

### 2.2 平台 `src/platform/`（96 个，按子目录聚合）

| 文件 | 职责 |
|------|------|
| storage/ | 21 个文件：storage-manager（IndexedDB JAV-JHS/appData 单例与缓存清理）、storage-revision（跨标签页修订号 + BroadcastChannel）、car-list-ops（car_list CRUD + 共享短写锁 + 变更回调）、car-list-store（car_list 分桶/legacy 读写与原始 IDB 批量读）、blacklist-ops、blacklist-car-list-ops、cache-invalidation（按 data/settings 分流失效，doc/39）、keyword-ops、favorite-actress-ops、external-visit-ops（按番号单条记录 + 站点分列）、backup-restore（全键写入/深比较/回读补偿）、backup-extra-storage（GM/localStorage 白名单与恢复校验）、persistent-data-backend（JAV-JHS-PersistentData 的事务后端）、persistent-data-store（大型缓存独立 IndexedDB 门面：单例与旧 localStorage 兼容读写）、persistent-data-store-core（PersistentDataStore 类与 namespace 常量）、persistent-data-migration（localStorage → 持久数据迁移）、storage-migrations（版本化迁移）、auto-backup（凭证 ID + 增量滚动文件名）、rating-cache/（评分缓存 3 文件） |
| net/ | 9 个文件：gm-http（GM_xmlhttpRequest 封装：GET/POST/分块下载/重试）、webdav（客户端）、webdav-crypto（AES-GCM 凭证加解密）、backup-crypto（备份口令派生与明文/V1/V2 统一解码）、util-fetch-html（同源 fetch 规避 Cloudflare 403）、gfriends（GFriends 数据）、app-auth（移动端 API 登录共享入口；/v1/auth/captcha 图形验证码 + /v1/sessions 表单登录，供 Top250 与 FC2 复用，doc/80、doc/157）、javdb-app-api（JavDB App API X-JD v2 客户端：设备登记、请求签名、DeviceExpired 重登记重试，doc/157） |
| sync/ | 10 个文件：sync-lock（withExclusiveLock，Web Locks 包装、不可用时降级直接执行）、sync-intent-journal（意图日志，崩溃后恢复消费）、batch-task-control（设置页批量任务状态/暂停/放弃控制端口）、index（barrel）等 |
| runtime/ | 6 个文件：task-supervisor（AbortSignal 统一生命周期管理）、feature-flags（升级特性开关，localStorage 可覆盖）、page-context（集中式页面类型检测 + pageContext 单例）、libs（第三方库 CDN @require externalGlobals + 挂全局 + 库 CSS `@resource` 注入）、style-resources（`@resource` JSON/CSS 同步读取与相对 URL 改写）、jquery-global（jquery 副作用模块，先于 layer 挂 window.jQuery） |
| ui/ | 28 个文件（含子目录）：jsx-to-string（轻量 JSX→HTML 字符串渲染器，替代 react-dom/server）、style-injector（injectCss + CSS 占位符）、toast（Toastify 封装 show.ok/error/success）、loading（加载遮罩）、layer-wrapper（layer.js 包装 + ESC 栈）、tooltip、viewer（Viewer.js 配置）、util-status-tag（状态标签 HTML）、status-tag-html（标签 HTML 片段）、style-block（style 块片段）、scroll-top-icon（回顶图标）、colored-text-cell（着色文本单元格）、login-dialog（移动端 API 登录表单：用户名/密码/验证码输入与验证码图片，app-auth 的视图，doc/157）、tabulator-factory（Tabulator 工厂）、util-popup、util-download、util-clipboard、shortcut-keys（键位规范化/解析/匹配）、shortcut-hub（全局 keydown 分发中心）、shoelace/setup（设置中心 Shoelace 8 组件按需静态注册 + 亮/暗主题作用域收窄至设置壳层）；`log/` 4 个（logger 日志控制台 clog、logger-panel 面板渲染、logger-log-entry 日志条目、log-colored 着色）；`diagnostics/` 2 个（plugin-diagnostics 插件诊断表格 + 纯文本报告 + GM 菜单、diagnostics-table） |
| site/ | 12 个文件：selectors（站点原生选择器注册表 + 多语言变体，唯一权威）、actress-links（演员链接新旧结构兼容）、csrf（CSRF 令牌读取）、filter-chips（五栏共享三态芯片：包含/排除/双击单选/栈容器清空/显式排除钮与排除模式）、filter-scope（主流与浮层筛选范围、挂载与隐藏交集）、list-mount（筛选栏挂载锚点与五栏独立入栈）、side-bar-registry（左侧常驻操作栏独立申报制注册中心：唯一容器、权重排序、原地更新与自动清理）、filter-bar-order（五栏统一垂直拖放排序、旧版迁移、GM/localStorage 持久化与跨标签页同步）、filter-shell-state（方案 A 筛选壳层状态持久化、维度快照与搜索过滤纯逻辑）、filter-shell（双站同构方案 A 统一筛选壳层：紧凑工具条、维度 Popover、按需展开面板与已选摘要条）、missav-paths（MissAV 视频页/收藏页路径判定、slug 提取、收藏页地址构造）、missav-grid-cell（MissAV 卡片 cell 级显隐同步：折叠与筛选共用的显示属性裁决） |
| util/ | 10 个文件：common-util（retry/htmlTo$dom/getUrlParam/isMobile/loopDetector）、util-dom、util-misc、util-cookie、util-url、util-simple-lists、util-translate、broadcast（三重广播总线：GM_setValue / localStorage / CustomEvent，支持 AbortSignal）、back-to-top、esc-layer |

