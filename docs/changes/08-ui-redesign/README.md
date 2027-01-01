# 变更档案 · UI 重设计与跨站收藏

> **分类**：历史变更档案（不可变正文）
> **目录序号**：08（`changes/` 层一套序号） · **文档序号**：本目录 `01`–`49`（本目录自主维护，共 49 篇）
> **主题**：跨站收藏、Shoelace 设置中心与筛选栈视觉（v2.8.0–v2.9.6；v2.22.10–v2.25.28）
> **上级索引**：[changes/README.md](../README.md)；写作与新增流程见 [guides/writing-docs.md](../../guides/writing-docs.md)

## 文档清单

| 文档 | 类型 | 版本 / 阶段 | 内容概览 |
| :--- | :--- | :--- | :--- |
| [`01-cross-site-missav-saved-score-and-group.md`](01-cross-site-missav-saved-score-and-group.md) | 变更 | v2.8.0 | MissAV 原生收藏反向镜像（独立 GM 键/修订号/发布锁，空快照也发布）→ JavDB 卡片/详情徽标与第五栏筛选；已读评分跨站透传（MissAV 徽标 `★N` + 星级筛选，协议 v2）；MissAV 同番号卡片折叠（版本优先级、展开还位、筛选联动、收藏页禁用）与 `platform/site/missav-grid-cell` 共享件；每周推荐浮层经 `filter-surface` 接入第五栏；插件 45→47、platform 83→84；106 文件 / 1228 用例、e2e 8 页面 / 89 项 |
| [`02-ui-redesign-shoelace-rating-filters-and-sandbox.md`](02-ui-redesign-shoelace-rating-filters-and-sandbox.md) | 变更 | v2.9.0 | 设置中心迁移 Shoelace（8 组件按需静态注册 + 主题作用域收窄 + 220px 图标侧栏/独立滚动主区/脏态底栏）；筛选栈改为状态 → 视频清单 → 紧凑行（预加载/网站标签/MissAV 收藏三栏同行），主列表与推荐浮层共用 `placeFilterBar`；MissAV 状态徽标右上角、评分独立右下角，同番号折叠改封面左上角叠层胶囊 + 栈内联静默开关 + GM 菜单；新增 `bun run dev:sandbox` 离线仿真站点；列存导入透传 `schemaVersion` 保留 v3 0 星；对 doc/72、doc/73 布局结论作补充更新 |
| [`03-missav-overlay-javdb-badge-fixed-filters-and-shortcut-ui.md`](03-missav-overlay-javdb-badge-fixed-filters-and-shortcut-ui.md) | 变更 | v2.9.1 | 修复 MissAV `.aspect-w-16 > *` 将评分与同番号折叠胶囊拉满整宽的缺陷并补齐沙盒夹具；JavDB MissAV 收藏角标升级高辨识度玫瑰红胶囊并支持捕获阶段点击直达 MissAV 详情页；筛选栈第三行改为确定性命名网格槽位（宽屏固定三列/中屏两行/窄屏三行）杜绝动态跳动；修复设置快捷键页标题居中漂移、旧绿开关残留、暗色适配与打开即误亮脏态 |
| [`04-missav-sync-speed-badge-tooltip-and-filter-dnd.md`](04-missav-sync-speed-badge-tooltip-and-filter-dnd.md) | 变更 | v2.9.2 | MissAV 收藏同步改为首页识总页后 6 路并发抓取（429/503 自动降速重试 + 单条进度提示 + 落库直发免回查 IDB + 防抖降至 50ms）；移除 JavDB 视频详情页 MissAV 收藏展示；JavDB 卡片左下角角标改为低亮度半透明纯心形圆标（保留点击直达）；根治状态标签悬停空白块（空 `data-tip=""` 防护）；JavDB 筛选栈支持顶层行垂直与紧凑行三槽水平拖放排序并持久化记忆 |
| [`05-filter-stack-five-rows-and-ui-refinement.md`](05-filter-stack-five-rows-and-ui-refinement.md) | 变更 | v2.9.3 | 将 JavDB 筛选栈「预加载 / 标签 / MissAV」重新展开为独立多行（五栏全部直属 `.jhs-filter-stack`、移除紧凑行包裹）；拖放排序收敛为五栏任意垂直重排并自动迁移旧版紧凑行配置；按 Refactoring UI 精修五栏 UI（克制工具表面、subgrid 列对齐、6px/1px 工具芯片、虚线次级无标签、五栏统一高对比实色激活态与生效行抓手点亮），完整保留全部既有筛选与推荐浮层能力 |
| [`06-filter-stack-javdb-native-palette.md`](06-filter-stack-javdb-native-palette.md) | ⚠️ 部分更新 | 芯片 Bulma 色板与 subgrid 仍有效；「去掉底板、透贴画布」由 `97-filter-stack-panel-background.md` 撤销 | undefined |
| [`07-filter-stack-panel-background.md`](07-filter-stack-panel-background.md) | 变更 | v2.9.5 | 筛选栈放回带底板的工具表面：亮 `#f8fafc` / 暗 `#1a1c20` 圆角框；芯片保持 Bulma 白底细框与 subgrid 列对齐；行标签改为 `#475569` 以在底板上达到 AA |
| [`08-filter-chip-source-colors.md`](08-filter-chip-source-colors.md) | 变更 | v2.9.6 | 筛选芯片改成按内容宽度、行内左对齐的凸起格，并按来源标签上色：站内标签抄卡片 `.tag`，状态用状态色，清单用标签 style，MissAV 已收藏用玫瑰，预加载用四态色 |
| [`09-missav-saved-wipeout-guard-and-variant-priority.md`](09-missav-saved-wipeout-guard-and-variant-priority.md) | 变更 / 修复 | v2.22.10 | 修复 MissAV 收藏被动校对/空页误清库、跨域名单条覆盖共享 GM 快照、最后一条取消后跳过补发空快照死角及站方全标「中文字幕」导致折叠主卡选错的问题，拆出 `missav-saved-parse.ts` 并补充 15 条回归测试 |
| [`10-missav-saved-sync-shortcut.md`](10-missav-saved-sync-shortcut.md) | 🚫 已替代 | v2.22.11 | 在 MissAV 顶层页面注册 `Alt+Shift+M` 键盘快捷键（已由 `11-missav-saved-sync-quick-button.md` 替代为页内快捷按钮） |
| [`11-missav-saved-sync-quick-button.md`](11-missav-saved-sync-quick-button.md) | 变更 | v2.22.12 | 替代 10：移除 `Alt+Shift+M` 键盘快捷键，在 MissAV 筛选栈底部新增「补齐 MissAV 收藏」快捷按钮并经事件桥接复用单飞同步链路，完成沙盒 Chrome 实测（挂载范围由 12 收窄至收藏页） |
| [`12-missav-saved-button-only-on-saved-page.md`](12-missav-saved-button-only-on-saved-page.md) | 变更 | v2.22.13 | 将 `.jhs-missav-sync-saved-btn` 收窄至仅在 `/{lang}/saved` 收藏页挂载，其余列表页与首页不显示 |
| [`13-missav-saved-sync-rate-limit.md`](13-missav-saved-sync-rate-limit.md) | 变更 | v2.22.14 | 收紧 MissAV 收藏全量同步并发（6→2）、发包最小间隔（0→350ms）、429 降速（→串行 1 / 间隔≥800ms / 退避 1.5s）及串行节流（60→350ms） |
| [`14-missav-saved-sync-strict-serial.md`](14-missav-saved-sync-strict-serial.md) | 变更 | v2.22.15 | 改为默认严格串行（并发 1 / 间隔 1000ms / 退避 2s），HTTP 失败带页码，识别 `403` `cf-mitigated` 并放宽进度 Toast 至 `300s` |
| [`15-missav-saved-local-list-page.md`](15-missav-saved-local-list-page.md) | 变更 | v2.23.0 | 新增仅本地「MissAV 收藏清单」虚拟列表页（`/search_advanced?handleMissavSaved=1`）：透传 `/{lang}/saved` 分页顺序、精确放行 `page-context`、独立 IDB 搜索缓存与限速熔断、原生卡片流直达详情页 |
| [`16-missav-saved-list-rate-limit-and-retry.md`](16-missav-saved-list-rate-limit-and-retry.md) | 变更 / 修复 | v2.23.1 | 消除 429 隐藏快重试，改为严格串行（并发 1 / 1.8–2.5s 抖动 / 批间休息 6–8s）、自适应降速、`Retry-After` 与指数退避自动重试及跨刷新冷却持久化 |
| [`17-missav-saved-continuous-cache-and-backup.md`](17-missav-saved-continuous-cache-and-backup.md) | 变更 | v2.23.2 | 「MissAV 收藏卡片缓存」迁入持久数据 `missavSavedJavdb`（自动随备份同步）、浏览 JavDB 各页实时收集命中卡片并一次性迁移旧库、接入设置页「缓存管理」 |
| [`18-missav-saved-list-smooth-random-rate-limit.md`](18-missav-saved-list-smooth-random-rate-limit.md) | 变更 / 修复 | v2.23.3 | 取消自动开跑与批间休息波浪模式，改为每条独立随机 8–15s（跨刷新持久 `nextLaunchAt`）、滚动配额 6/分与 40/时、429 单次长退避与 2 次停机冷却 10 分钟 |
| [`19-missav-saved-list-virtual-waterfall.md`](19-missav-saved-list-virtual-waterfall.md) | 变更 / 修复 | v2.24.0 | 改为无分页虚拟懒加载瀑布流（视口窗口按需挂载/回收 DOM）、恢复慢速随机自动补查（视口优先），并修复 `runSerial` 跨标签冷却复查与误清零 |
| [`20-missav-saved-list-public-host-route.md`](20-missav-saved-list-public-host-route.md) | 修复 | v2.24.1 | 宿主路径从需登录的 `/search_advanced?handleMissavSaved=1` 切至免登录轻量 `/about?handleMissavSaved=1`（34.9KB `HTTP 200`），旧书签自动重定向 |
| [`21-missav-saved-list-full-dataset-filter-index.md`](21-missav-saved-list-full-dataset-filter-index.md) | 变更 | v2.25.0 | 新增全量离屏筛选元信息池（`FilterDatasetProvider`），四根宿主筛选栏直接读取并过滤全量集合，虚拟瀑布流仅渲染过滤后的视口窗口 |
| [`22-missav-saved-list-filter-chip-colors.md`](22-missav-saved-list-filter-chip-colors.md) | 修复 | v2.25.1 | 修复虚拟瀑布流下未入屏卡片对应的「清单 / 标签」筛选芯片丢失来源配色（透传 `data-jhs-chip-bg/text` + Bulma 类配色回退 + 既有芯片补绘） |
| [`23-missav-saved-waterfall-scroll-jitter-fix.md`](23-missav-saved-waterfall-scroll-jitter-fix.md) | 修复 | v2.25.2 | 消除虚拟瀑布流滚动跳动（`overflow-anchor: none`、移除 `content-visibility: auto`、占位高度对齐、行高中位数锁定与 `scrollBy` 补偿、overscan `2→4`、滚屏不重建 header DOM） |
| [`24-missav-saved-waterfall-observer-storm-fix.md`](24-missav-saved-waterfall-observer-storm-fix.md) | 修复 | v2.25.3 | 消除虚拟瀑布流滚屏观察器风暴与停滚晃动（`hasPrimaryFilterDatasetProvider()` 屏蔽冗余全量观察器、`ResizeObserver` 忽略纯高度变化、`areCarListsEqual` 阻断无变化整窗重建） |
| [`25-missav-saved-fixed-card-tracks.md`](25-missav-saved-fixed-card-tracks.md) | 修复 | v2.25.4 | 锁定虚拟清单卡片 Row 2–5 固定行轨道与原站封面比例（`padding-top: 142%` 兼容横图 `67% !important`、保留悬停放大、零空 DOM 占位、`img decoding="async"`） |
| [`26-missav-saved-overscan-and-eager-prefetch.md`](26-missav-saved-overscan-and-eager-prefetch.md) | 优化 / 修复 | v2.25.5 | 扩大保留范围（overscan `4→8`）、封面 `loading="eager" decoding="async"` 提前预取与徽标合批加速（32ms/80ms）；修正 Row 5 `38px` 与 `.cover` `67%` 比例说明 |
| [`27-missav-saved-permanent-cache-and-detail-reconcile.md`](27-missav-saved-permanent-cache-and-detail-reconcile.md) | 变更 | v2.25.6 | JavDB 本地映射缓存改为永久有效（移除 30 天 / 24 小时 TTL），仅异常/缺失时补查；每次打开详情页自动核对刷新详情字段并保留列表评分/标签 |
| [`28-missav-saved-rate-limit-tuning.md`](28-missav-saved-rate-limit-tuning.md) | 变更 | v2.25.7 | 调整默认限流参数为 `1–3s` 随机间隔、`20 次/分` 上限、取消每小时上限（保留 429/503 降速与 10 分钟冷却保护） |
| [`29-missav-saved-header-ui-redesign.md`](29-missav-saved-header-ui-redesign.md) | 优化 | v2.25.8 | 重设计本地清单页头部 UI 为一体式紧凑控制卡（分段排序、#2563eb 主色、幽灵危险按钮、三段缓存进度条、3px 左彩条单行提示条、明暗主题） |
| [`30-missav-saved-no-pacing-banner-flash.md`](30-missav-saved-no-pacing-banner-flash.md) | 修复 | v2.25.9 | 常规短间隔（`<10s`）改为静默等待，消除「限流保护」提示条每 2 秒显隐闪烁与顶动下方瀑布流 |
| [`31-missav-saved-hide-noop-sort-and-preserve-order.md`](31-missav-saved-hide-noop-sort-and-preserve-order.md) | 修复 | v2.25.10 | 隐藏旧版快照（无 `order`）下无意义的「默认顺序/按番号」切换，并修复 `upsertMissavSaved()` 增量写入抹除既有 `order` |
| [`32-remove-destructive-list-buttons-and-confirm-all-cache-clears.md`](32-remove-destructive-list-buttons-and-confirm-all-cache-clears.md) | 修复 / 安全 | v2.25.11 | 移除清单页「刷新可见」「清空缓存」按钮；为「重试未命中」与设置页全部单/全量缓存清理补上带条数、体积与后果说明的确认弹窗 |
| [`33-cache-management-and-centered-confirm.md`](33-cache-management-and-centered-confirm.md) | 优化 / 修复 | v2.25.12 | 缓存管理改为可比较占用的列表，清理确认居中并优先取消，修正 DMM 伴生缓存重复统计 |
| [`34-cache-preview-truncation.md`](34-cache-preview-truncation.md) | 修复 | v2.25.13 | 大缓存查看改为有界截断预览并提示导出，避免全量格式化 JSON 卡死设置页 |
| [`35-cache-preview-button-label.md`](35-cache-preview-button-label.md) | 文案 | v2.25.14 | 缓存管理操作文案「查看」改为「预览」，展开/收起文案保持同步 |
| [`36-fix-preload-filter-main-scope.md`](36-fix-preload-filter-main-scope.md) | 修复 | v2.25.15 | 修复主栏预加载筛选在无离屏全量池时回落 `filterItem` 误计 `.movie-list` 外卡片导致的 CI 失败 |
| [`37-missav-saved-fixed-minute-window.md`](37-missav-saved-fixed-minute-window.md) | 修复 / 优化 | v2.25.16 | 本地「MissAV 收藏清单」每分钟限流改为从首条查询计时的固定 60s 窗口，满 20 次暂停至到期整轮重置，消除反复每 2s 闪烁提示 |
| [`38-missav-saved-floating-notices-and-remove-order-hint.md`](38-missav-saved-floating-notices-and-remove-order-hint.md) | 优化 / 修复 | v2.25.17 | 移除旧版快照顺序提示条，将暂停/限流通知迁至左下角悬浮栈（可关闭警示、不透明亮暗色）以消除布局抖动 |
| [`39-missav-saved-page-sort-bar.md`](39-missav-saved-page-sort-bar.md) | 变更 / 优化 | v2.25.18 | 在本地「MissAV 收藏清单」接入 6 项全量排序栏（复用 `@kernel/util-sort`，无重复 `.toolbar`，再次点击恢复基础顺序） |
| [`40-missav-saved-scheme-a-batch-bridge-concurrency-and-progress.md`](40-missav-saved-scheme-a-batch-bridge-concurrency-and-progress.md) | 变更 / 修复 | v2.25.19 | 落地头部方案 A、修复虚拟列表选择并完善占位卡结构、批量暂停/顺手补查/恢复、全站跨标签并发槽位池与左侧「查询进度」浮层表 |
| [`41-missav-saved-divider-javdb-blue.md`](41-missav-saved-divider-javdb-blue.md) | 优化 | v2.25.20 | 头部分割线 `.jhs-msl-divider` 改为 JavDB 蓝 `var(--jhs-msl-accent)`（`#3e8ed0`） |
| [`42-preload-queue-panel-redesign-and-skip-on-missav-saved.md`](42-preload-queue-panel-redesign-and-skip-on-missav-saved.md) | 优化 / 变更 | v2.25.21 | 重设计「预加载请求列表」浮层（双段表头/圆点统计/明暗主题/空态 SVG/Escape 关闭）；本地清单页跳过外站预加载、缓存读取与左侧「请求列表」按钮 |
| [`43-sync-sidebar-mount-before-async.md`](43-sync-sidebar-mount-before-async.md) | 修复 | v2.25.22 | 消除左侧常驻操作栏先出现「加载全部」再弹出其余按钮的异步竞态，三类按钮全部提前到首个 `await` 前同步同轮挂载 |
| [`44-side-bar-button-registry.md`](44-side-bar-button-registry.md) | 架构重构 / 变更 | v2.25.23 | 重构左侧常驻操作栏为独立申报制注册中心 `side-bar-registry.ts`，全量迁移 5 个插件并消除 `other-site -> list-page` 跨域边 |
| [`45-side-bar-unified-styles.md`](45-side-bar-unified-styles.md) | 重构 / 优化 | v2.25.24 | 左侧按钮栏统一样式收归 `styles/site/side-bar-registry.css` 并由注册中心独立懒注入，清理各页面 CSS 中的侧栏宽距与状态覆盖 |
| [`46-externalize-css-resources.md`](46-externalize-css-resources.md) | 优化 / 修复 | v2.25.25 | （已由 47 替代自有样式托管方式）将 6 份库 CSS 与 56 份自有 CSS 经 `@resource` + `GM_getResourceText` 外置，产物降至 `1,968,149` 字符 |
| [`47-fix-style-resources-jsdelivr.md`](47-fix-style-resources-jsdelivr.md) | 紧急修复 | v2.25.26 | 修复 GitHub Release `application/octet-stream` 导致 `GM_getResourceText` 读取为空与全站样式丢失；自有 CSS 改走 jsDelivr `@v<version>` `text/css` `@resource`，移除静默 `{}` 缓存并改为缺失报错一次 |
| [`48-remove-shoelace-native-controls.md`](48-remove-shoelace-native-controls.md) | 优化 / 依赖清理 | v2.25.27 | 移除 `@shoelace-style/shoelace` 与全部 8 个控件注册，替换为原生 HTML + CSS 控件（保留密码显隐与搜索清空），发布版再降 `247,608` 字符至 `1,730,617`（余量 `366,535`） |
| [`49-diagnostics-overflow-and-e2e-assertions.md`](49-diagnostics-overflow-and-e2e-assertions.md) | 修复 / 测试维护 | v2.25.28 | 为 `.jhs-diag-table` 外包横向滚动容器消除诊断面板 `25px` 溢出；对齐 `471ae22` 遗留的 4 条 E2E 旧断言并补窄/宽屏溢出断言（8 页面 / 93 项全过） |

## 替代与废弃说明

- [`06-filter-stack-javdb-native-palette.md`](06-filter-stack-javdb-native-palette.md)（部分更新）：芯片 Bulma 色板与 subgrid 仍有效；「去掉底板、透贴画布」由 [`07-filter-stack-panel-background.md`](07-filter-stack-panel-background.md) 撤销。
- [`10-missav-saved-sync-shortcut.md`](10-missav-saved-sync-shortcut.md)（已替代）：用户澄清需要的是页内「快捷方式」按钮而非键盘快捷键，已由 [`11-missav-saved-sync-quick-button.md`](11-missav-saved-sync-quick-button.md) 替代。

## 维护约定

- 本目录文档为已执行变更档案：正文不回改，后续变化新建后继文档并标注替代关系；仅修复相对链接。
- 本目录新增文档序号取本目录当前最大序号 + 1（仅本目录内连续，不跨主题目录累计编号）；同时更新本目录清单与 [`changes/README.md`](../README.md)。
- 相关问答与排障记录见 [`qa/README.md`](../../qa/README.md)。
