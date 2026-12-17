# JavDB Power Tools 文档中心

> 本文档是项目全部文档的**索引、规范与要求**的唯一入口。
> 系统架构现状见根目录 [`ARCHITECTURE.md`](../ARCHITECTURE.md)；agent 执行规则（Git、版本、验证、文档同步、代码风格、结构约束）见根目录 [`AGENTS.md`](../AGENTS.md)；产品与视觉约束见 `PRODUCT.md`、`DESIGN.md`。
> 本文档只负责：① 所有文档的索引与说明；② 文档规范；③ 文档相关的各项要求。

## 1. 文档索引与说明

项目文档体系由三类组成：

- **阶段文档**（01–11）：按时间线精简融合的上游 242 份变更档案。
- **变更文档**（12–87）：每次 `src/` 变更的随行记录，**编号全局连续、不重排**。
  代码与测试中有约 539 处 `doc/NN` 引用，因此这些文件即使内容被后续文档取代也**保留原编号**，
  由 §1.5 的「替代与废弃关系」标注去向。
- **架构 / 决策 / 参考文档**：现状说明、ADR、站点事实与插件目录（§1.3、§1.4）。

### 1.1 阶段文档（01–11，上游 doc/01–242 融合）

| 文件 | 类型 | 阶段 / 编号 | 内容概览 |
|------|------|-------------|----------|
| `01-refactor-and-components.md` | 阶段 | 重构与组件化（doc/01–24） | 重构总计划、CSS 提取、插件外置、HTML→组件、jsxToString/TSX 迁移、库 ESM 迁移 |
| `02-script-integration-and-cleanup.md` | 阶段 | 独立脚本集成与清理（doc/25–48） | 13 个独立油猴脚本集成模式、死代码清理、FC2 恢复、terser、大型合并集成（VLT/跨站同步） |
| `03-features-and-fixes.md` | 阶段 | 功能迭代与修复（doc/49–75） | MissAV 快速复制、发布准备、自动收藏三连、新增清单五连修、清单同步重写、自动备份、评分缓存、UI 美化 |
| `04-upgrade-and-cleanup.md` | 阶段 | 升级对照与功能清理（doc/76–98） | 3.3.6.027 升级（批次 A–D）、CoverButton 删撤链、ESC 六次迭代、功能移除与恢复 |
| `05-list-preload-and-history.md` | 阶段 | 列表增强与预加载（doc/99–117） | 「加载全部」按钮、排序丢失连环修复、预加载徽标/筛选栏/面板、访问记录插件、缓存备份 |
| `06-waterfall-and-list-sync.md` | 阶段 | 瀑布流与清单同步（doc/118–129） | 瀑布流加载模式演进、快捷设置、等待更新联动、服务端/本地关联分叉根治、列表面板改版 |
| `07-architecture-and-tooling.md` | 阶段 | 架构审计与工具链（doc/130–148） | 六维度审计、PluginMap 注册表、类型安全、数据迁移版本化、安全加固、Runtime V2、ESLint/Stylelint |
| `08-consistency-and-atomization.md` | 阶段 | 一致性治理与原子化（doc/149–179） | 工程约定固化（§9/§10/§11 由来）、测试基建、HTML→TSX 提取、大文件拆分、Wave1–4、收敛验证 |
| `09-reuse-and-cross-site-sync.md` | 阶段 | 复用收敛与跨站同步（doc/180–199） | CSS 复用、pageTypes 门控修复、XSS 加固、跨站同步协议演进（187→195）、共享基础设施 |
| `10-list-management.md` | 阶段 | 清单功能深化（doc/200–217） | 清单序号合并、编号整理压实（期0–期2）、清单管理器、收藏双向同步、Git 备份通道 |
| `11-missav-and-finale.md` | 阶段 | MissAV 专区与收尾（doc/218–242） | MissAV 专区功能（瀑布流/筛选/预览弹窗）、评价状态自动校验、CDN @require 反转、依赖升级 |

### 1.2 变更文档（12–98，按版本分段）

#### 1.2.1 v1.46.3–v1.46.17（12–25）

存储迁移、站点适配与筛选基础、评分持久化。

| 文件 | 类型 | 阶段 / 编号 | 内容概览 |
|------|------|-------------|----------|
| `12-indexeddb-persistent-data-migration.md` | 变更 | v1.46.3–1.46.4 | JavDB 大型 localStorage 缓存与恢复日志迁移；保留现有 JavDB/MissAV IndexedDB 和 GM 跨站同步 |
| `13-merged-row-uncheck-silent-failure.md` | 变更 | 已被 doc/41 修复 | 详情页合并行「取消」动作端与展示端共用同一原生 checkbox 查找器导致的静默失败；现场取证、代码定位与候选修法。缺陷本体由 `41-merged-row-uncheck-fix.md`（v1.47.3）修复 |
| `14-visit-history-no-limit-and-fallback-lookup.md` | 变更 | v1.46.5 | 访问记录取消 5000 条上限；新增 `lookupVisitTime` 回退匹配（同 pathname 最新记录），修复翻页/筛选参数不一致时误报「无访问记录」 |
| `15-other-site-preload-cache-remove-limit.md` | 变更 | v1.46.6 | 外站预加载缓存取消 5000 条上限（删除 `PRELOAD_CACHE_MAX`/`evictStaleCache` LRU 淘汰）；有效期仍由 `preloadCacheTTL` 控制 |
| `16-design-system-context-and-detector-exceptions.md` | 变更 | v1.46.7 | 建立 `DESIGN.md` 视觉设计系统快照（按实际渲染值重建，区分意图斜坡与存量普查阶）；记录 7 个样式表的零偏差契约；检测器 warning 14 → 0（3 项真实修复 + 8 条带理由的例外登记） |
| `17-setting-surface-distill-and-harden.md` | 变更 | v1.46.8 | 设置界面收敛（评审 25/40 的后续执行）：三套按钮 + 两套开关 distill 为单一 `.jhs-btn`/`.jhs-toggle`；`#clean-all` 加确认框；侧栏 10 面板改 `role=tab` 按钮并支持方向键；移除两处装饰性渐变；危险按钮隔离与图标去重 |
| `18-setting-cache-action-relocation.md` | 变更 | v1.46.9 | 「清理全部缓存」从底栏移回缓存管理面板内部（它原与「保存设置」共用底栏栅位，开缓存管理时两者互换）；底栏恒为「保存设置」、位置不再变化 |
| `19-aria-serialization-and-tabpanel-fix.md` | 变更 | v1.46.10 | 修 `jsxToString` 把 `aria-*` 当 HTML 布尔属性序列化的缺陷（`aria-selected` 渲染为空串/属性缺失）；补齐 10 个面板的 `role=tabpanel` + `aria-labelledby` 关联；新增 4 条 ARIA 回归用例。由 chrome-devtools MCP 接入真实浏览器实测发现 |
| `20-cache-button-hierarchy-and-stylelint-cleanup.md` | 变更 | v1.46.11 | 缓存卡片三按钮由「三个同级实心彩块」收敛为「一个主操作 + 两个描边次级」（新增 `.jhs-btn--danger-ghost` 变体）；`fold-category-plugin.css` 的运行时占位符加 `stylelint-disable` 说明，`lint:css` 首次全库零告警 |
| `21-javdb-selector-audit.md` | 变更 | v1.46.12 | JavDB 选择器核验与女演员新旧兼容修复；实测详情/列表/演员/标签/高级搜索/榜单/用户清单等 80+ 项；已装构建端到端复测确认 `.highlighted` 11/11 生效；actress-info 与存储/迁移未动 |
| `22-site-selector-registry.md` | 变更 | v1.46.13 | 站点选择器收敛为单一注册表 `src/core/util/site/selectors.ts`（站点原生选择器事实表 + 新旧兼容查询 API）；新增 `bun run check:selectors` 棘轮门禁（禁新增裸站点字面量，两个失败分支已负向验证）；实测站点依赖面 284 处 / 90 文件 |
| `23-locale-zh-cn-adaptation.md` | 变更 | v1.46.14 | JavDB 简体中文（`?locale=zh-CN`）适配：`a[title="複製番號"]` 在简体/英文下失效（致命，carNum 断链），改走语言无关的 `.panel-block.first-block a[data-clipboard-text]`；注册表新增 `SITE_TEXT_VARIANTS` 多语言变体 + `textMatchesAny`/`queryActorMetaNameRows`/`isMaleActorPage`/`queryPublishTimeText`；三语言 fetch 实测取证 |
| `24-read-status-score-filter.md` | 变更 | v1.46.15–1.46.16 | 已读星级筛选（第 1 项增量）：`stf-score.ts`（car_list → `carNum→{status,score}` 索引，0–5 归一化）+ 筛选栏 6 个星级芯片（`0星`…`5星`）+ `stf-apply` 星级匹配；**判定不依赖 DOM 是否渲染「已读」标签**。增量二：`stf-render.ts` 从缓存**补渲染**缺失的状态标签（注入点三级回退）。共新增 13 用例 |
| `25-preload-priority-deprioritize-stated.md` | 变更 | v1.46.17 | 预加载优先级（第 2 项上半）：新增纯函数 `osp-preload-order.ts` 的 `orderItemsByPreloadPriority`，把带状态标签（已读/已收藏）的卡片稳定重排到队列末尾；判定以 car_list 为准（不依赖 DOM 标签）；新增 5 用例 |

#### 1.2.2 v1.46.18–v1.47.0（26–38）

预加载面板、批量操作与后台同步、操作同步记录、详情页非阻塞。

| 文件 | 类型 | 阶段 / 编号 | 内容概览 |
|------|------|-------------|----------|
| `26-preload-request-list-panel.md` | 变更 | v1.46.18 | 批量预加载请求列表面板（第 2 项下半）：`AsyncTaskQueue` 增任务句柄（getTasks/cancel/prioritize + 取消自检）；新增 `PreloadTaskRegistry`（失败留存/容量淘汰）与浮层面板（「请求列表」入口 → 队列可视化 + 重试/取消/置顶）；`enqueuePreloadTask` 抽取供首轮与重试共用；取消同步清除卡片徽标。新增 20 用例 |
| `27-list-batch-actions.md` | 变更 | v1.46.19 | 列表页勾选式批量操作（第 3 项，收口）：纯逻辑 `lp-batch-state.ts`（勾选集合 + 收藏/已读/取消已读三类写入计划）+ 卡片勾选框与底部工具栏（复用 status-tag 注入点）+ 新增存储原语 `clearCarWatchStatus`（**只清 status、保留记录**）。新增 9 用例 |
| `28-missing-score-fallback-ratingcache.md` | 变更 | v1.46.20 | **修正 doc/24 §7 的错误判断**：缺失 score 的可信来源就是已实现的「JavDB 个人评分」机制（`rating-display` 的 `RatingCache`）。索引新增 `hasScore`（区分「无 score」与「评 0 分」）+ 可选**注入式**回退源 `setScoreFallbackResolver`；插件加载缓存并注册变更钩子（抓分后芯片计数自动刷新）。仍**不写 car_list**。新增 8 用例 |
| `29-rating-persistence-and-backup-audit.md` | 变更 | v1.46.21 | 评分持久化 + 全插件评分存储审计：新增 `rating-persist.ts`（抓到评分后**落库 car_list**，只补空缺、不覆盖）；`watched-from-javdb` 不再写死 `score: 0`（遮蔽回退的污染源）；`RatingCache.onChange` 单槽→ `addChangeListener` 监听器集合；审计确认 car_list / RatingCache / VltDb / lrs 均已在备份范围。新增 7 用例 |
| `30-ui-polish-from-field-testing.md` | 变更 | v1.46.22 | 实测反馈打磨（impeccable polish）：请求列表入口改**紧凑硬按钮 + 发丝线分隔**（不再像芯片），面板**屏幕居中 + 可拖动**；星级芯片改为 `visibleScoreChips` **只显示当前页存在的档位**；勾选框画**白对号 + 卡片选中描边**、新增 `全选/反选/清空`、操作按钮复用既有 `.a-*` 语义色（收藏橙 / 已读绿 / 取消已读红）。新增 8 用例 |
| `31-batch-push-to-javdb-background-queue.md` | 变更 | v1.46.23–1.46.24 | 批量操作 → JavDB **后台推送队列**：新增 `lp-batch-sync.ts`（入队即返回，900ms/项节流串行 + 每项重试 2 次 + 汇总提示），复用 `sync-common` 的 `postWantToWatch`/`postWatched`；尊重 `autoServerSync` 开关；`destroy` 终止队列。v1.46.24 起**取消已读也推送**（`findReviewIdInHtml` 取 reviewId → `deleteReview` 删评价记录；用户已确认不写评价正文）。新增 12 用例 |
| `32-batch-bar-docked-ratingbar.md` | 变更 | v1.46.26 | 实测反馈二轮（impeccable polish）：批量操作条改为**常驻**挂筛选栏尾部（不再浮出、不随勾选数出现）；操作组与详情页快捷评分条**同构**（五颗星 + 收藏/已读/拉黑，复用 `rating-bar.css` 类名与配色）；新增 `planFilterBatch`（拉黑批量）与 `BatchActionKind='filter'` |
| `33-batch-ui-layering.md` | 变更 | v1.46.27 | 批量操作 **UI 分层**（实测反馈三轮）：选择类（请求列表/全选/反选/清空）改**常驻竖排栏**固定在视频流左侧屏幕中部、不随滚动；内容操作（五星+收藏/已读/拉黑）保持**浮出条**；请求列表入口迁至侧栏并经自定义事件解耦。含 §3 回归：**修复侧栏按钮「点了没反应」**（委托白名单漏配侧栏容器 → 抽 `isBatchUiControl` + 6 用例） |
| `34-load-all-docked-in-side-column.md` | 变更 | v1.46.28 | 「加载全部」**并入左侧常驻竖排栏**（同风格 + 主色区分）：侧栏新增「选择组槽位」（容器+槽位，刷新不再冲掉外部停靠按钮）；auto-page 停靠（带重试/降级）；停靠形态几何沿用 `.jhs-lp-batch-side-btn`、仅覆写配色为**主色实底**。新增 3 用例（槽位刷新保活） |
| `35-batch-ui-structure-and-responsive-fix.md` | 变更 | v1.46.30 | 修正三处叠加回归 + 响应式：**①** `LpBatchSideBar` 改返回 Fragment（去掉自带容器类，消除同名嵌套）；**③** 恢复 `.jhs-lp-batch-layer` 浮窗定位与面板双影样式（doc/32 误删导致操作条落到页面底部）；**②** 新增 ≤768px 响应式（选择栏转底部横排、操作条上移让开）。新增 1 断言 |
| `36-batch-bar-ratingbar-parity.md` | 变更 | v1.46.31 | 批量操作条**与详情页快捷评分条完全同构**（实测反馈六轮）：删除本地紧凑类/覆盖，星(26px)与三态按钮(`padding 5px 16px`/14px/6px 圆角)直接用 `rating-bar.css`（并补由 `ListPagePlugin.initCss()` 在列表页注入该样式表）；结构改两行（星行 + 动作行）；**悬停预览补 JS**（`pointerover` → 第 N 颗及其前面全部 `is-preview`，`pointerleave` 清除）。新增 2 用例 |
| `37-detail-page-status-ops-non-blocking.md` | 变更 | v1.46.33 | 详情页状态操作**不阻塞**（实测：关详情页/切弹窗要等站点响应）：定位到真正阻塞点是 `closePage()` 前 `await waitForPendingPush()` —— 该 pending 把「本地 journal 写入」与「全量快照**上传**」混在一个 Promise 里（doc/195 初衷是保护本地 GM 写入）；拆为 `pendingJournal`（关页只等它，毫秒级）/ `pendingPush`（含上传，由修订号门控在下次加载自愈续传）；三处静默 `.catch(() => {})` 改为 `clog.warn` + 非阻塞 `show.error`；`quickBlock` 关页前补本地持久化等待。含未决项：站点**原生**想看/看过按钮的乐观写入需真实 DOM 样本，不猜选择器 |
| `38-operation-sync-status-panel.md` | 变更 | v1.47.0 | 「视频操作同步状态」设置面板（可查 + 可操作）：批量/详情页的网站推送原只有**内存队列 + 聚合计数**（关页即失、无逐条信息、失败原因只能翻日志）→ 新增**持久化逐条记录** `op-sync-records`（状态机 pending/running/success/failed/cancelled，GM 键单存，容量 400、优先淘汰终态，不进备份、不改 schema）；`lp-batch-sync` 入队/step/缺 videoId 均记账并暴露 `retryOpSync`/`retryFailedOpSync`/`cancelOpSync`；详情页三条路径带 `origin:'detail'` 记账；新增设置面板（摘要 + 表格 + 刷新/重试全部失败/清理已结束 + 行内重试/取消），取消与失败**不回滚**本地状态。新增 17 用例 |

#### 1.2.3 v1.47.1–v1.48.5（39–52）

缓存分流失效、诊断探针、死代码清理、领域重构试点、挂载与筛选栏顺序。

| 文件 | 类型 | 阶段 / 编号 | 内容概览 |
|------|------|-------------|----------|
| `39-cache-invalidation-split-by-write-kind.md` | 变更 | v1.47.1 | 「打开新视频弹窗要等旧视频操作落库」的根因：`lp-dom` 打开路径 `await getSetting('dialogOpenDetail')` 本应命中内存缓存，但 `main.tsx` 的 `onRemoteChange` 对**任何**远程变更都清设置缓存 → 详情页 iframe 每写一次 car_list 就把父页设置缓存清掉 → 下次点卡片的设置读取落到 **IndexedDB**，而同源 IDB 读写串行、排在写事务之后。修法：修订号拆为「数据 / 设置」两条（`incrementSettings()`），新增 `invalidateCachesFor(kind)` 分流失效（数据不带设置、设置不带数据）；附带发现 `clean_cacheSettingObj` 广播无监听者。新增 4 用例 |
| `40-builtin-cache-probe.md` | 变更 | v1.47.2 | 内置缓存诊断探针：油猴沙箱下由 GM 菜单两条命令执行（①记录快照 ②检查是否被数据写入连带清空；OK/BAD/WARN 判据 → 日志面板 + 剪贴板）；只读 `cacheSettingObj`，不写任何数据。新增 7 用例（34 文件 / 349 用例） |
| `41-merged-row-uncheck-fix.md` | 变更 | v1.47.3 | 合并行「取消」静默失败修复（承接 `13`）：原生派发失败重试一次、仍失败走 VLT 服务端管线兜底（未解析成员按本地关联纳入取消范围）；未知成员保持半选、不再伪装成已取消；加入路由与本地 `VltDb` 关联交叉校验，防「塞进同组第二个清单」。新增 13 用例（35 文件 / 362 用例） |
| `42-release-notes-and-version-hygiene.md` | 变更 | v1.47.3 | 发布链路与版本治理：`release.yml` 提取改为「止于下一个 `## v`」（修复 34 版本 / 243 行吞噬）；清理空 `## v1.46.9` 标题与 v1.13.3 双标题；`package.json` version 与 `userscript.version` 对齐 + 新增 `bun run check:version` 门禁；补写欠档 `docs/33`；README 索引补 40–42 行 |
| `43-dead-module-cleanup.md` | 变更 | v1.47.4 | 无引用模块清理：按 import 图（规格化说明符）核实并删除 7 个零引用文件（`core/image-preview.tsx` 及其两个专属组件与样式表、`core/list-dom-bus.ts`、`components/misc/url-auto-link.tsx`、`components/setting-panels/hr-style.ts`）；同步 catalog/AGENTS 计数、选择器棘轮基线、版本与 CHANGELOG。构建 + 362 用例通过，产物被删符号零残留 |
| `44-leftover-deadcode-adjudication.md` | 决策 | v1.47.4 | 遗留死件裁决（承接 `43`）：对 6 项疑似死件（jhs-sync barrel、外站设置区 no-op 方法与其孤儿组件、`resetBtnTip` 空实现、`dpb-helpers` 死方法、Beyond60 死分支、`HAS_DOWN_TEXT`/`HAS_DOWN_STATUS`）做调用点/创建者/消费方/档案四查，全部裁决**保留**并给出依据与复核触发条件；本轮无 `src/` 改动 |
| `45-external-site-visit-count.md` | 变更 | v1.47.5 | 详情页外部站点访问次数统计：只对**真实外跳**计数（点击时、仅已解析出 href、左键/中键/Ctrl+点击）；`document` 委托幂等绑定 + `WeakSet` 事件去重（`loadOtherSite` 会反复重建按钮）；新 namespace `externalVisit` 单条写入（预加载共用 `otherSite` 键空间故不复用）；`#otherSiteBox` 汇总行 + 按钮计数徽标，0 值不占位、读取失败降级为零且不覆盖；新增 8 用例（36 文件 / 370 用例） |
| `46-domain-refactor-video-identity.md` | 变更 | v1.47.6 | 领域驱动重构（试点：番号身份共享内核）：实测依赖图（386 文件 / 6 处环，95 文件巨型 SCC **全部是类型层环**）、领域闭环与规则重复盘点；新增 `src/core/domain/car-num.ts` 作为番号归一化/等价判定/西方格式的**单点权威**（8 处实现收敛为 1），`normalizeCode`/`normalizeVisitCarNum`/`_formatWesternCar` 及 missav 归一化导出删除并迁移 11 个调用方；`BasePlugin` 不再承载业务规则；棘轮收紧（删 4 条过期 file-ceiling，dir-ceiling 下调）；新增 18 用例（37 文件 / 388 用例）+ 100,023 次迁移等价模糊比对 0 差异 |
| `47-carnum-match-and-home-filter.md` | 变更 | v1.48.0 | 番号匹配口径统一（`updateCarInfo`/`removeCar`/`batchRemoveCars` 三处改为跟随 `caseInsensitiveCarNum`，消除「能读到却删不掉」，7 用例）；**跨站全量载荷唯一构造点** `car-status-publish.publishFullSnapshot`（面板同步不再缺 `revision`/`mode`/`ready`，8 用例）；**JavDB 首页显示过滤/筛选组件**（历史复核为「一直显示」，新增页面类型 `home` 确定性放行，4 用例）；遗留项收敛：CSRF 5 份→1、`isVideoDetailPath` 归位共享模块、`STATUS_LIST` 单源、补 `jhs_external_visit` 迁移缺口；核心模块 64→66、测试 40 文件/407 用例 |
| `48-list-mount-anchor.md` | 变更 | v1.48.1 | 列表页筛选栏挂载锚点单点化：首页实测 `stfBar:true / vltBar:false`（`.tabs.is-boxed` 计数 1 但不在结构式层）→ 根因是清单标签栏只认结构式一条链；新增 `core/util/site/list-mount.ts`（结构式→宽松式→容器首子元素）+ 注册表 3 键 + 列表变更时重试挂载；顺带修正 `list-page-plugin.checkDom()` 遗留的 `window.isListPage` 守卫并降噪日志；新增 5 用例（41 文件/412 用例），选择器基线收紧至 268 |
| `49-mount-point-position.md` | 变更 | v1.48.2 | 挂载点（目标+方位）修复首页布局错乱：v1.48.1 的宽松式回退把插入点带进卡片网格 → 规则收成 `applyListMountPoint` 一处（结构式标签栏之后 / **影片列表之前** / 容器顶部），删除 `tabsBoxedLoose` 与 `doBuild` 里重复的方位判断；用例改为断言方位与同层性（41 文件/413 用例） |
| `50-filter-bar-order.md` | 变更 | v1.48.3 | 三根筛选栏顺序权威：统一栈容器 `jhs-filter-stack` + `FILTER_BAR_PRIORITY`（筛选 10 / 状态 20 / 预加载 30）+ `mountFilterBar()`，顺序与并发挂载先后无关；删除预加载栏重复的挂载链与「搬到状态栏之后」逻辑；新增 3 条顺序用例（41 文件/416 用例） |
| `51-home-dom-consolidation.md` | 变更 | v1.48.4 | 首页两处 DOM 收敛：隐藏站点原生「大封面/小封面」（注册表键 + 按页面 CSS 占位符，不动站点 DOM）；我方按钮组（新作品检测/黑名单）加 `isHomePage` 守卫不在首页显示；抽出 `isJavdbHomePath()` 统一首页判定；报告按钮组在其它列表页的覆盖面（未删组件） |
| `52-list-page-button-removal.md` | 变更 | v1.48.5 | 删除列表页按钮组组件（`ListPageButtonPlugin` + 模板组件）：引用盘点零残留；`sortItems()` 迁入 `list-page-plugin` 保留排序能力、选择器改走注册表；`waitCheckCount`/`.jhs-toolbar-menu-btn` 仍有消费者故保留；插件 44→43、组件 140→139、选择器基线收紧至 258 |

#### 1.2.4 v1.48.5–v1.50.0（53–70）

设计审计与 impeccable 收口、备份恢复、每周推荐、批量清单与恢复、Top250、站点标签筛选。

| 文件 | 类型 | 阶段 / 编号 | 内容概览 |
|------|------|-------------|----------|
| `53-setting-layer-polish.md` | 变更 | v1.48.5 | 设置弹层 `/impeccable polish` 独立复核：critique 快照两条 P1 经核实已由 doc/248（侧栏 tablist + 方向键导航）与 doc/249（危险动作回本面板）实现；本轮新修两处——`.jhs-qs-tip` 补 `role="img"` + `aria-label`（读屏不再只念「问号」）、`cache-panel` 两处信息性文本从 `ink-muted #999`（2.85:1）改 `--jhs-color-text-secondary`（4.69:1）；记录未做项（按钮/开关体系收敛属 distill、其余 13 处 `#999` 属项目级）。补写：原提交引用了本文但文档当时未落盘 |
| `54-design-audit-src.md` | 审计 | v1.48.5 快照 | `/impeccable audit src` 技术质量审计快照：健康度 11/20（无障碍 2 / 性能 3 / 主题化 2 / 响应式 2 / 实现完整性 2）；P1 三项（开关命中区 40×22 且标签不可点、次级文字在浅底 4.28–3.80、`prefers-reduced-motion` 全局 0.01ms 杀灭）；P2 四项（双问号实现其一无可访问名、`#f40` 白底 3.45、TSX 令牌覆盖率 0.5%、固定宽度窄视口）；含仪器限制与检测器误报声明 |
| `55-impeccable-batch-closure.md` | 变更 | v1.48.6 | 六条命令收口：`document`（两条新 Named Rule + 存量实测写入设计系统、侧车重生成）· `adapt`（开关透明 `::after` 命中区 40×44 + 标签 `<label for>` 联动、问号提示留在 label 外）· `animate`（减动改「减少而非抹平」：停循环与 10 处位移动效、保留状态过渡）· `distill`（两套逐字相同的问号提示 CSS 收敛为 `tip-icon.tsx` + `.jhs-tip-icon`）· `polish`（信息性文本 `#999` 5 处、浅底危险文字 `#f40` 3 处；登记用途与移植保真豁免记录在案）；**顺带修复既有缺陷**：v1.28.15 注释格式化导致 `__HIDENAV2__`/`__SCROLLBAR__` 两处 CSS 注入静默失效（占位符单点声明 + 契约测试）；新增 2 个测试文件（9 用例），套件 43 文件/428 用例 |
| `56-backup-import-format-and-git-large-file.md` | 变更 | v1.48.7 | 修复 Git 大文件 raw 返回元数据与明文误解密叠加问题；同 API 的 SHA blob 回退；本地导入/云端导入/下载统一解码明文/V1/V2；元数据与坏文件导入前拒绝；新增 41 用例（含 28.4 MB 合成正文与 15 项入口接线测试） |
| `57-cloud-import-effect-verification.md` | 排查 | v1.48.7 快照，后续由 doc/58 修复 | 隔离 Chrome + 真实 localforage/IndexedDB 实测绿色导入按钮：六键备份只写结构版本键仍报成功，单键对照可恢复；定位 iterate 回调返回 Promise 导致提前停止 |
| `58-backup-full-restore-and-verification.md` | 变更 | v1.48.8 | 全键写入/回读/失败补偿；主数据、GM/localStorage/持久数据校验通过才报告成功；确认结果后刷新；505 项测试及 7 项真实 IndexedDB 验收（含 28.4 MB 备份） |
| `59-home-weekly-recommend-floating-panel.md` | 变更 | v1.48.9 | 首页每周推荐默认收起、按钮控制浮层；保留原生节点与销毁还原；推荐与主列表筛选、排序、翻页及预加载隔离；记录实时 Chrome 验收限制 |
| `60-weekly-recommend-sidebar-dock.md` | 变更 | v1.48.10 | 首页推荐入口停靠侧栏首位，与操作区增加间距和分隔；加载全部保持第二位，侧栏刷新保活；延续 doc/59 浮层行为 |
| `61-weekly-recommend-card-processing.md` | 变更 | v1.48.11 | 推荐复用普通卡片状态/标签/评分/翻译/点击；预加载仅打开时调度，去重与多实例同步；标题隐藏更新时间；52 文件 / 588 用例通过，承接 59/60 |
| `62-weekly-recommend-scoped-filters.md` | 变更 | v1.48.12 | 隐藏原生持久收起链接；复用清单/状态星级/预加载三栏，主流与推荐范围独立，多栏交集与异步数据刷新；56 文件 / 623 项通过 |
| `63-batch-list-membership-and-recovery.md` | 变更 | v1.49.0，评价范围、选择方式与手动停止由 64 修正 | 视频流批量加入/移出清单、持久预写与成功回查、阻塞进度、失败恢复及未完成评价补同步 |
| `64-batch-list-groups-and-rating-scope.md` | 变更 | v1.49.1 | 仅目标视频评价阻塞、其他视频后台；详情同款聚合选择、自动编号路由、满员续建、手动停止与明确继续 |
| `65-batch-rating-and-list-composition.md` | 变更 | v1.49.2 | 清单窗口可选收藏/已读星级，一次开始执行评价与清单；稳定评价身份、独立阶段恢复及原快捷评价保留 |
| `66-batch-video-concurrency-and-multi-lists.md` | 变更 | v1.49.3 | 按视频合并评价与多选清单、可配置并发默认2、原子跨页恢复认领、v1日志迁移与真实双标签隔离验收 |
| `67-batch-recovery-progress-minimize.md` | 变更 | v1.49.4 | 仅恢复进度可最小化、保留执行与页面交互、结束闪烁提醒及展开查看结果 |
| [`68-top250-native-pagination.md`](68-top250-native-pagination.md) | 变更 | v1.49.5 | 原站榜单不再被增强入口劫持；区分主导航、原生分页与增强页，记录浏览器 GET 验收及项目文档口径修正 |
| [`69-top250-host-route.md`](69-top250-host-route.md) | 变更 | v1.49.6 | 更正 doc/68 增强入口的旧承载路由；记录线上 404 与登录重定向、真实 HTTP 导航回归及字幕筛选传递 |
| [`70-site-native-tag-filter.md`](70-site-native-tag-filter.md) | 变更 | v1.50.0 | 新增站点原生卡片标签筛选插件 `SiteTagFilterPlugin`：实时采集 `div.tags.has-addons` 原生 `span`（排除 `.status-tag`），不预设名单动态渲染，支持无标签筛选、瀑布流增量、推荐浮层与主列表四栏交集协同 |

#### 1.2.5 v1.51.0–v2.0.1（71–84）

筛选联动、MissAV 专區、清单中间态、评价冲突、FC2 登录、全量审计与架构重构。

| 文件 | 类型 | 阶段 / 编号 | 内容概览 |
|------|------|-------------|----------|
| [`71-filter-interaction-and-always-on-vlt-sync.md`](71-filter-interaction-and-always-on-vlt-sync.md) | 变更 | v1.51.0 | 移除清单筛选模式下拉与自动刷新开关；新增四栏共享三态筛选引擎（左键包含/右键排除/四栏独立双击单选/空白区双击全清）；按永久实时同步重构清单同步去重、合批刷新与 `AbortSignal` 生命周期 |
| [`72-filter-stack-layout-refinement.md`](72-filter-stack-layout-refinement.md) | 变更 | v1.51.1 | 筛选区 `.jhs-filter-stack`（含推荐浮层）整体布局精修：CSS Grid + `subgrid` 四栏列对齐、统一边车分组容器与外大于内间距、四栏统一暗色适配、修复预加载激活态圆点隐身、窄容器 `@container` 单列自适应与触控目标增强 |
| [`73-filter-stack-frameless-canvas.md`](73-filter-stack-frameless-canvas.md) | 变更 | v1.51.2 | 移除 `.jhs-filter-stack` 额外背景/外框/圆角容器使其直接融入 JavDB 原站画布，标签左对齐贴齐 `.tabs` 与 `.movie-list` 左轴，保留 `subgrid` 芯片列对齐、暗色适配与窄屏堆叠 |
| [`74-missav-filter-sync-and-nord-layout.md`](74-missav-filter-sync-and-nord-layout.md) | 变更 | v1.52.0 | MissAV 状态筛选同步 JavDB 三态交互（左键包含/右键排除/左右键双击单选/空白区双击全清/零计数保活/键盘无障碍），并按 Nord 暗色无背板风格升级布局与窄屏触控适配 |
| [`75-missav-vlt-lists-and-native-saved.md`](75-missav-vlt-lists-and-native-saved.md) | 变更 | v1.53.0 | MissAV 跨站同步并独立区展示 JavDB 归属清单（不盖封面）+ 识别同步 MissAV 原生收藏状态（支持 `/saved` 同源分页、详情页与 iframe 预览弹窗实时联动）+ 顶部三栏无框筛选栈（状态 / MissAV / 清单交集） |
| [`76-filter-live-sync-and-status-list-linkage.md`](76-filter-live-sync-and-status-list-linkage.md) | 变更 | v1.53.1 | 筛选状态在内容更新时保活（零计数选中芯片保留）、状态栏刷新触发面补全（标签移除/`data-hide`/跨页 `car_list`）、预加载计数随他栏重算、`filterMovieList` 显隐改走交集裁决；`getCar` 去整表深拷贝、已读移出清单去 3 秒空等、自动收藏事件兜底与「想看/已看」基线重取 |
| [`77-list-panel-pending-state.md`](77-list-panel-pending-state.md) | 变更 | v1.53.4 | 详情页清单面板加入/移除期间的中间态（保持操作前勾选态 + 勾选框降权 + 旋转小圈「处理中…」）与结束回执（已加入/已移除/未生效，短时显示且面板重建后保留） |
| [`78-visit-history-mirror-refresh.md`](78-visit-history-mirror-refresh.md) | 变更 | v1.53.4 | 访问记录单条写入 + 后端回读（hover/pageshow）；容器走注册表 + 事件委托；结尾斜杠等价匹配，修复「访问过却无记录」 |
| [`79-review-conflict-status-buttons.md`](79-review-conflict-status-buttons.md) | 变更 | v1.53.5 | 评价状态冲突弹窗改为直接点选状态：按钮显示状态本身 + 来源小标签 + 状态色条，移除对照行与「使用脚本记录/使用网站数据」文案；三路契约与同步行为不变 |
| [`80-fc2-mobile-api-auth.md`](80-fc2-mobile-api-auth.md) | 变更 | v1.53.6 | FC2 弹窗「账号未登录」红色提示根因（移动端 API 与网页登录两套体系）与修复：有令牌时附带 Bearer、共享登录弹窗、弹窗内登录提示原地重试；热播评分不再红窗刷屏 |
| [`81-uiux-implicit-bug-audit.md`](81-uiux-implicit-bug-audit.md) | 审计 | v1.53.6 快照 | 13 组全量深读（478 文件 / 68,310 行）：P1 25（去重 22）/ P2 172 / P3 423；含 P1 全表与代码复核、8 类系统性模式、7 个互不相交修复批次建议、13 组完整报告逐字附录 |
| [`82-audit-fix-batch-1.md`](82-audit-fix-batch-1.md) | 变更 | v1.53.7 | 按 doc/81 修复第一批：22 条 P1 全部 + 行为类 P2/P3（路由迁移、生命周期、存储/修订号、结算/编辑、跨站/瀑布流、对比度/无障碍）；含 3 组独立回归复检与 2 个 P1 回归的修复记录；剩余 P2/P3 保留清单与后续验证建议 |
| [`83-fc2-normal-video-test.md`](83-fc2-normal-video-test.md) | 变更 | v1.53.8 | FC2 常规化特殊测试版：站点已放开 FC2 详情页权限，删除列表/瀑布流卡片点击的 FC2 分流（封面走常规 iframe 详情弹窗/新标签，标题委托整体移除恢复原生导航）；Fc2Plugin 与访问记录/collection_codes 入口保留待实机验证后评估清理 |
| [`84-architecture-refactor-unified-spec.md`](84-architecture-refactor-unified-spec.md) | 变更 | v2.0.0–2.0.1 | 按统一规范重构（P0–P8）：kernel/platform 二分、8 个别名改写 1393 处 import、main.tsx 443→71、9 域契约化、vlt 环端口反转、R4/R5/R7/R8 清零、门禁与负例矩阵、仿真站点端到端冒烟、96 文件/1073 用例；§7 为 v2.0.1 遗留收敛 |

#### 1.2.6 v2.1.0–2.7.1（86）

| 文件 | 类型 | 阶段 / 编号 | 内容概览 |
|------|------|-------------|----------|
| [`86-shortcut-settings-panel.md`](86-shortcut-settings-panel.md) | 变更 | v2.1.0–2.7.1 | 新增可配置快捷键系统：平台层键位规范化 + 单一全局分发器、动作目录、设置「快捷键」管理页（录制改键/清除/恢复默认/冲突提示）；详情页收藏/已看/屏蔽/清单搜索/预告片、列表页翻页与回顶、批量选择栏请求列表/全选（Ctrl+A）/反选（Ctrl+I）/清空、选中后浮条收藏（Alt+Q）/已看/屏蔽（复用详情页键）、评分 1–5 星（Alt+1…Alt+5）与评价清单（Tab）、设置与日志开关；方向键翻页收敛到统一分发（KeyPageTurningPlugin 只保留动作实现）；管理页为顶部工具栏（摘要/筛选/全部默认）+ 四分组 + 评分矩阵与六态反馈；端到端 76 项（快捷键相关）通过 |

#### 1.2.7 v2.6.0–2.7.4（87–90）

| 文件 | 类型 | 阶段 / 编号 | 内容概览 |
|------|------|-------------|----------|
| [`87-settings-page-redesign.md`](87-settings-page-redesign.md) | 变更 | v2.6.0–2.6.3 | 按快捷键页标准统一设置页：196px 三组无 emoji 侧栏、卡片分区、左文右控表单行、`setting-content` 容器查询（≤560px 单列）、控件 34px；默认键收藏 `Alt+Q`、评分 `Alt+1…Alt+5`；新增结构测试 3 例与默认跟随单测 3 例（101 文件 / 1108 用例），端到端 8 页面 / 82 项（侧栏分组、无 emoji、卡片、单列/两列、无溢出） |
| [`88-settings-icon-cache-cleanup.md`](88-settings-icon-cache-cleanup.md) | 变更 | v2.7.2 | 设置页可见 emoji 清理（按钮/缓存项/诊断/操作同步）、`SettingSection.icon` 字段删除、缓存卡 1px/6px 统一与 `.cache-grid` 窄容器单列；e2e 新增 4 项（89） |
| [`89-performance-runtime-hotspots.md`](89-performance-runtime-hotspots.md) | 变更 | v2.7.3 | 真实站点全量性能取证后的四处治理：AutoPage 滚动改 rAF 合并 + IntersectionObserver（120 帧 119 次强制 rect → 0）、预加载失败不重试（20s → 2s）、缓存单条增量写与徽标 characterData 更新（追加记录 1075 → 795）、`getCarList` 深拷贝改数组浅拷贝（2 万条冷读 10.7 → 5.6ms、heap 59.1 → 25.5MB）；含已证伪假设与限制（清单详情页 O(n²) 未验证） |
| [`90-batch-rating-nonblocking.md`](90-batch-rating-nonblocking.md) | 变更 | v2.7.4 | 批量已读/收藏改为本地优先：本地 car_list 写入后立即 toast，账本登记后台化，不再 await 跨标签页评价锁；op-sync 新增 `withOpSyncBatch` 批内合并落盘（账本写 40+ → 2 次），修复批内回读覆盖；实测 40 项收藏 toast 26ms；含持久化窗口与未改入口说明 |

#### 1.2.8 v2.8.0（91）

| 文件 | 类型 | 阶段 / 编号 | 内容概览 |
|------|------|-------------|----------|
| [`91-cross-site-missav-saved-score-and-group.md`](91-cross-site-missav-saved-score-and-group.md) | 变更 | v2.8.0 | MissAV 原生收藏反向镜像（独立 GM 键/修订号/发布锁，空快照也发布）→ JavDB 卡片/详情徽标与第五栏筛选；已读评分跨站透传（MissAV 徽标 `★N` + 星级筛选，协议 v2）；MissAV 同番号卡片折叠（版本优先级、展开还位、筛选联动、收藏页禁用）与 `platform/site/missav-grid-cell` 共享件；每周推荐浮层经 `filter-surface` 接入第五栏；插件 45→47、platform 83→84；106 文件 / 1228 用例、e2e 8 页面 / 89 项 |

#### 1.2.9 v2.9.0–2.9.6（92–98）

| 文件 | 类型 | 阶段 / 编号 | 内容概览 |
|------|------|-------------|----------|
| [`92-ui-redesign-shoelace-rating-filters-and-sandbox.md`](92-ui-redesign-shoelace-rating-filters-and-sandbox.md) | 变更 | v2.9.0 | 设置中心迁移 Shoelace（8 组件按需静态注册 + 主题作用域收窄 + 220px 图标侧栏/独立滚动主区/脏态底栏）；筛选栈改为状态 → 视频清单 → 紧凑行（预加载/网站标签/MissAV 收藏三栏同行），主列表与推荐浮层共用 `placeFilterBar`；MissAV 状态徽标右上角、评分独立右下角，同番号折叠改封面左上角叠层胶囊 + 栈内联静默开关 + GM 菜单；新增 `bun run dev:sandbox` 离线仿真站点；列存导入透传 `schemaVersion` 保留 v3 0 星；对 doc/72、doc/73 布局结论作补充更新 |
| [`93-missav-overlay-javdb-badge-fixed-filters-and-shortcut-ui.md`](93-missav-overlay-javdb-badge-fixed-filters-and-shortcut-ui.md) | 变更 | v2.9.1 | 修复 MissAV `.aspect-w-16 > *` 将评分与同番号折叠胶囊拉满整宽的缺陷并补齐沙盒夹具；JavDB MissAV 收藏角标升级高辨识度玫瑰红胶囊并支持捕获阶段点击直达 MissAV 详情页；筛选栈第三行改为确定性命名网格槽位（宽屏固定三列/中屏两行/窄屏三行）杜绝动态跳动；修复设置快捷键页标题居中漂移、旧绿开关残留、暗色适配与打开即误亮脏态 |
| [`94-missav-sync-speed-badge-tooltip-and-filter-dnd.md`](94-missav-sync-speed-badge-tooltip-and-filter-dnd.md) | 变更 | v2.9.2 | MissAV 收藏同步改为首页识总页后 6 路并发抓取（429/503 自动降速重试 + 单条进度提示 + 落库直发免回查 IDB + 防抖降至 50ms）；移除 JavDB 视频详情页 MissAV 收藏展示；JavDB 卡片左下角角标改为低亮度半透明纯心形圆标（保留点击直达）；根治状态标签悬停空白块（空 `data-tip=""` 防护）；JavDB 筛选栈支持顶层行垂直与紧凑行三槽水平拖放排序并持久化记忆 |
| [`95-filter-stack-five-rows-and-ui-refinement.md`](95-filter-stack-five-rows-and-ui-refinement.md) | 变更 | v2.9.3 | 将 JavDB 筛选栈「预加载 / 标签 / MissAV」重新展开为独立多行（五栏全部直属 `.jhs-filter-stack`、移除紧凑行包裹）；拖放排序收敛为五栏任意垂直重排并自动迁移旧版紧凑行配置；按 Refactoring UI 精修五栏 UI（克制工具表面、subgrid 列对齐、6px/1px 工具芯片、虚线次级无标签、五栏统一高对比实色激活态与生效行抓手点亮），完整保留全部既有筛选与推荐浮层能力 |
| [`96-filter-stack-javdb-native-palette.md`](96-filter-stack-javdb-native-palette.md) | 变更 | v2.9.4 | 校准 JavDB 五栏筛选组件视觉以严格融入宿主 Bulma 风格：移除 v2.9.3 新增的外框与冷灰底板改为无底透贴原站画布；全部中性色、暗色灰、行分割线、扁平 4px 芯片、抓手/落点链接蓝与 MissAV/排除态统一迁回 JavDB 原站 Bulma 色板（`docs/javdb-site-style.md`） |
| [`97-filter-stack-panel-background.md`](97-filter-stack-panel-background.md) | 变更 | v2.9.5 | 筛选栈放回带底板的工具表面：亮 `#f8fafc` / 暗 `#1a1c20` 圆角框；芯片保持 Bulma 白底细框与 subgrid 列对齐；行标签改为 `#475569` 以在底板上达到 AA |
| [`98-filter-chip-source-colors.md`](98-filter-chip-source-colors.md) | 变更 | v2.9.6 | 筛选芯片改成按内容宽度、行内左对齐的凸起格，并按来源标签上色：站内标签抄卡片 `.tag`，状态用状态色，清单用标签 style，MissAV 已收藏用玫瑰，预加载用四态色 |
| [`99-filter-shell-redesign.md`](99-filter-shell-redesign.md) | 变更 | v2.10.0 | 双站视频流筛选组件重新设计（方案 A）：JavDB 主列表/每周推荐浮层与 MissAV 三栏统一接入非侵入式筛选壳层（默认单行工具条 + 维度 Popover + 按需展开全览面板 + 已选摘要条 + 芯片搜索 + 显式排除模式 + 灰度优先芯片降噪） |
| [`100-filter-shell-palette-and-default-expand.md`](100-filter-shell-palette-and-default-expand.md) | 变更 | v2.10.1 | 校准筛选壳层配色回原站 Bulma / Nord 色板并恢复芯片来源色、去掉计数灰底胶囊与芯片内 `−` 符号，默认改为展开状态 |
| [`101-filter-shell-slim-toolbar.md`](101-filter-shell-slim-toolbar.md) | 变更 | v2.10.2 | 移除筛选壳层的排除模式按钮与芯片搜索框，并将展开态顶部横条与「收起」按钮缩窄弱化为无框轻文字样式 |
| [`102-filter-shell-transparent-and-chevron.md`](102-filter-shell-transparent-and-chevron.md) | 变更 | v2.10.3 | 筛选区改为透明无框复用宿主画布色；展开/收起统一为右上角旋转 SVG 三角标（零额外行高 + 过渡动画）；全部未选芯片去掉特殊背景色仅留外框/文字/图标 |
| [`103-filter-chip-uniform-neutral-bg.md`](103-filter-chip-uniform-neutral-bg.md) | 变更 | v2.10.4 | 全部未选中筛选标签统一为中性底色（JavDB 亮 `#fff` / 暗 `#242424` / MissAV Nord `#2e3440`），保留外层透明融入与芯片外框/文字/字符图标 |
| [`104-list-mount-below-toolbar.md`](104-list-mount-below-toolbar.md) | 变更 | v2.10.5 | 修复导演/片商/番号等列表页筛选框挂载高于 `div.toolbar` 的问题：`findListMountPoint` 保证候选锚点始终不高于 `listToolbar` |
| [`105-filter-chip-faithful-source-tone.md`](105-filter-chip-faithful-source-tone.md) | 变更 | v2.10.6 | 修复 `applyChipTone()` 对亮底黑字标签（黄底/青底等）误取黑色作边框和实色的问题，外框/未选字保留原色相、选中态忠实还原标签原底色与原字色 |
| [`106-filter-chip-pill-shape.md`](106-filter-chip-pill-shape.md) | 变更 | v2.10.7 | 筛选组件芯片、收起态维度按钮与已选摘要项统一改为全圆角胶囊样式（`border-radius: 9999px`） |
| [`107-filter-labels-and-score-badge-style.md`](107-filter-labels-and-score-badge-style.md) | 变更 | v2.10.8 | 清单筛选行标签 `筛选:` 改 `清单:`，状态栏 `无状态标签` 改 `无状态`，双站评星芯片改为 `★ N` 并对齐封面右下角橙金渐变徽标样式 |
| [`108-filter-count-display-and-cross-counting.md`](108-filter-count-display-and-cross-counting.md) | 变更 | v2.10.9 | 优化芯片数量细竖线分隔显示，并实现 JavDB 五栏与 MissAV 三栏多维交叉实时重算计数与原地更新 |
| [`109-filter-chip-flat-active.md`](109-filter-chip-flat-active.md) | 变更 | v2.10.10 | 移除筛选芯片选中/排除态的内阴影、渐变与文字投影，统一纯平扁平化设计 |
| [`110-filter-polish-alignment-and-strip-removal.md`](110-filter-polish-alignment-and-strip-removal.md) | 变更 | v2.10.11 | 移除底部「已生效」摘要条、预加载/MissAV 栏统一细竖线数量样式、首列固定最小宽防激活右移，并对齐芯片文字与数字水平中线 |
| [`111-filter-no-tag-jump-and-missav-badge-compare.md`](111-filter-no-tag-jump-and-missav-badge-compare.md) | 变更 | v2.10.12 | 标签行常驻「无标签 0」、MissAV 行未收藏置前且去心形、修复筛选激活导致 `.movie-list` 上移，并在卡片并存展示封面左下角胶囊与原生标签栏 MissAV 标签供对比 |
| [`112-missav-filter-sync-parity.md`](112-missav-filter-sync-parity.md) | 变更 | v2.10.13 | 将 JavDB 侧全部筛选优化同构同步至 MissAV：无状态/无清单置首常驻、MissAV 行未收藏置前去心形、三栏芯片接入来源色外框与纯平实色选中态 |
| [`113-missav-filter-drag-reorder.md`](113-missav-filter-drag-reorder.md) | 变更 | v2.10.14 | MissAV 三栏筛选同步接入 `filter-bar-order` 垂直拖拽排序、抓手 `⋮⋮` 与 Nord frost 落点指示，附属内联开关自动保持末尾 |
| [`114-javdb-card-redesign-and-open-behavior.md`](114-javdb-card-redesign-and-open-behavior.md) | 变更 | v2.11.0 | JavDB 视频流卡片重设计（等高对齐 + 顶部 32px 统一状态栏 + 隐藏原站封面右下角角标）、左键 iframe / 中键与 Ctrl+左键后台新标签打开，及修复站点原生 `[missing "en.more" translation]` |
| [`115-javdb-card-cover-position-fix.md`](115-javdb-card-cover-position-fix.md) | 变更 | v2.11.1 | 修复 v2.11.0 解除 `.cover` 相对定位导致封面图下移遮挡标题的问题：恢复 `.cover` 相对定位并用 `top: -27px` 将评分与 MissAV 胶囊精准定位至顶部 32px 状态栏 |
| [`116-javdb-card-topbar-polish-and-inline-missav-jump.md`](116-javdb-card-topbar-polish-and-inline-missav-jump.md) | 变更 | v2.11.2 | 精修 JavDB 卡片顶部 34px 状态栏底色与间距，将已读分值移至已观看左侧并恢复原版橙金渐变胶囊，保留底部原生标签栏 MissAV 内联标签并支持点击直达 MissAV 视频页 |
| [`117-javdb-card-fullbleed-visual-redesign.md`](117-javdb-card-fullbleed-visual-redesign.md) | 变更 | v2.11.3 | 重构 JavDB 卡片视觉：封面满幅出血去左右白边、32px 石板灰工具头 + 精致双层阴影，2 行深墨灰标题与紧凑元数据压缩 ~40% 白底文字区，消除满屏白花花感 |
| [`118-javdb-card-plan-b-clean-cover-redesign.md`](118-javdb-card-plan-b-clean-cover-redesign.md) | 变更 | v2.12.0 | 落地 JavDB 视频流卡片方案 B 大规模重构：移除顶部白条、封面满幅纯净、状态与原版橙金分值下置封面下第 1 行与番号同行、评分与日期合行、底部统一栏保留清单与 MissAV 双跳转 |
| [`119-status-filter-cover-selector-and-watched-badge-gap.md`](119-status-filter-cover-selector-and-watched-badge-gap.md) | 变更 | v2.12.1 | 修复 `STATUS_TAG_SELECTOR` 漏检 `.cover` 内状态标签导致状态筛选栏无筛选项的问题，并对齐已读评分与状态胶囊同高 22px、拉开呼吸间隙消除重叠 |
| [`120-javdb-card-polish-copy-status-and-missav-tag-merge.md`](120-javdb-card-polish-copy-status-and-missav-tag-merge.md) | 变更 | v2.12.2 | JavDB 卡片七项精修：上部 1/4 状态色带与微点、清透暖琥珀已读分值、番号旁纯图标复制按钮、MissAV 并入标签筛选行、MissAV 最右悬停动效、多清单与多标签全宽排版 |
| [`121-unified-watched-7-states-floating-cover-and-fixed-layout.md`](121-unified-watched-7-states-floating-cover-and-fixed-layout.md) | 变更 | v2.13.0 | 双站（JavDB + MissAV）底层已读 7 种子状态融合重构（未知评分 + 0–5 星均归属已观看）与筛选同步；JavDB 固定标题行高、蓝色番号、同高分割线、顶翼状态标记与悬停突破边框悬浮放大封面 |
| [`122-javdb-card-hover-inplace-bottom-tags-and-status-dot.md`](122-javdb-card-hover-inplace-bottom-tags-and-status-dot.md) | 变更 | v2.13.1 | 修复悬停封面弹出偏移改为原地突破边框放大、恢复底部原生标签栏贴底齐平，并拉满顶部状态底座色带与恢复右上角发光状态圆点 |
| [`123-shared-status-badge-component-and-cover-hover-polish.md`](123-shared-status-badge-component-and-cover-hover-polish.md) | 变更 | v2.13.2 | JavDB 与 MissAV 全面共用平台层视频状态融合组件并根治 JavDB 已观看漏融评星；封面仅悬停图片原地无圆角放大且 drop-shadow 消除非满幅矩形虚影、修齐顶部色带边角 |
| [`124-split-watched-pill-dot-transition-and-topbar-seam.md`](124-split-watched-pill-dot-transition-and-topbar-seam.md) | 变更 | v2.13.3 | 双站重设计已观看为一体双段 Split Pill、封面悬停时右上角圆点 200ms 同步缩小淡出，并修平顶部状态色带左右 1px 阶梯瑕疵 |
| [`125-javdb-batch-selection-rightclick-toolbar-and-missav-badge-ux.md`](125-javdb-batch-selection-rightclick-toolbar-and-missav-badge-ux.md) | 变更 | v2.13.4 | 去掉双色拼接改为纯色竖线融合已观看胶囊、卡片上方直角下方圆角与四边统一边框、批量选中强辨识+38px热区+右键切换+单行毛玻璃操作条、MissAV状态标签跳转动效 |
| [`126-javdb-cover-hover-zone-vlt-bottom-and-missav-arrow.md`](126-javdb-cover-hover-zone-vlt-bottom-and-missav-arrow.md) | 变更 | v2.13.5 | 收窄封面放大热区至图片本体并隔离状态胶囊与 checkbox 热区（加 90ms 防误触）、无原生标签时清单贴底齐平、移除 MissAV 状态标签右侧箭头图标 |
| [`127-javdb-cover-shrinkwrap-shadow-and-empty-tags-align.md`](127-javdb-cover-shrinkwrap-shadow-and-empty-tags-align.md) | 变更 | v2.13.6 | 预置同构透明 drop-shadow 实现封面阴影同步平滑渐显、收缩非满幅封面 img 盒模型精准限缩热区、修复原站空 `.tags.has-addons` 导致无标签卡片清单未贴底的问题 |
| [`128-suppress-native-cover-hover-double-scale.md`](128-suppress-native-cover-hover-double-scale.md) | 变更 | v2.13.7 | 压制 JavDB 原站自带的 `a:hover`/`.cover:hover` 封面缩放，根治正方形/窄幅封面移入两侧底色时先缩放一次、移入图片再缩放二次的问题 |
| [`129-javdb-cover-inset-hover-zone-and-fast-return.md`](129-javdb-cover-inset-hover-zone-and-fast-return.md) | 变更 | v2.13.8 | 封面注入独立于缩放的内缩热区 `.jhs-cover-hover-zone`（按真实图片比例收缩至 74%×74%），移出内缩区无需离开放大边界即 110ms 快速缩回 |
| [`130-javdb-card-unified-footer-well-vertical-center.md`](130-javdb-card-unified-footer-well-vertical-center.md) | 变更 | v2.13.9 | 卡片分割线下方重设计为贴底统一柔和底栏（Footer Well），单行清单/标签跨占底栏垂直居中，彻底消除单双行混排白洞断层 |
| [`131-javdb-card-dual-track-fixed-slots.md`](131-javdb-card-dual-track-fixed-slots.md) | 变更 | v2.13.10 | 落地卡片底部模式 2 · 双轨固定语义槽：固定上轨清单 + 下轨标签，空槽呈现纯 CSS 轻虚线「无清单 / 无标签」占位，双轨整排严格齐平 |
| [`132-detail-page-title-translation-hierarchy.md`](132-detail-page-title-translation-hierarchy.md) | 变更 | v2.13.11 | 优化详情页标题与译文显示：去除译文重复拼接番号，重构为「蓝色番号 → 中文主标题 → 日文原文副标题」三层清晰排版 |
| [`133-detail-page-title-inline-black-code.md`](133-detail-page-title-inline-black-code.md) | 变更 | v2.13.12 | 详情页番号恢复深黑并与中文主标题同行基线对齐，日文原文作为柔和副标题居于第二行 |
| [`134-javdb-card-cover-status-and-inline-tags.md`](134-javdb-card-cover-status-and-inline-tags.md) | 变更 | v2.13.13 | JavDB 卡片移除封面右上角圆点并替换为视频状态胶囊（保留封面浮起隐藏动画），原番号右侧承接 JavDB 标签、MissAV 收藏状态与无标签占位，底部收敛为纯视频归属清单轨 |
| [`135-javdb-card-status-zindex-and-checkbox-fix.md`](135-javdb-card-status-zindex-and-checkbox-fix.md) | 变更 | v2.13.14 | 修复封面状态标签被浮起封面瞬间遮挡看不到过渡动画（`z-index: 61 !important`）以及 `.tags.has-addons` 拦截包含块导致批量勾选框错位到标签上的问题 |
| [`136-javdb-card-soft-batch-selection-ring.md`](136-javdb-card-soft-batch-selection-ring.md) | 变更 | v2.13.15 | 柔和化卡片批量选中外框与阴影，消除连续选中时粗外环溢入间隙干扰相邻卡片的问题 |
| [`137-preload-hotpath-and-rule-tests.md`](137-preload-hotpath-and-rule-tests.md) | 变更 | v2.13.16 | 预加载大列表热路径去 O(N²)（400 卡 164.8x / 2000 卡 1140.8x）、番号 `path` 幂等与 FC2 数字修复、收藏演员跨标签失效补齐、22 条 P1 全部补成直接回归测试 + 属性测试；删除零引用 `jhs-sync` barrel |
| [`138-list-reflow-local-mirror-sync.md`](138-list-reflow-local-mirror-sync.md) | 变更 | v2.14.0 | 编号清单整理/撤销在服务端确认后回填 VLT 本地镜像（关联、计数、revision、影片记录）并广播标签刷新；生成计划时按服务端枚举校准历史旧归属，新增「强制校验同步」入口，防止自动对账把整理结果反向补推 |
| [`139-list-full-load-truncation-diagnosis.md`](139-list-full-load-truncation-diagnosis.md) | 变更 | v2.14.0 | 修复「发布时间排序」300 截断（分页重叠不再整轮中止）；DOM 489/500 确认该排序分页到 489 结束，新增跨排序补全：仅非默认排序触发、只补缺失 videoId、按发布日期插入、达总数即停，仅补 DOM；判重改 videoId、计数改 DOM 卡片数；3 条 jsdom 用例；用户实机确认 500/500（跨排序补全 11） |
| [`140-page-sort-time-asc-desc.md`](140-page-sort-time-asc-desc.md) | 变更 | v2.15.0 | PageSort 自定义排序组件新增按发布时间升序/降序：读取 `.item > a > div.meta`，无日期置末尾；按钮 4→6，新增 1 条 jsdom 用例；沙箱实测升降序与选中态（夹具无 `.toolbar`，临时注入） |
| [`141-bulk-load-refresh-and-lazy-translation.md`](141-bulk-load-refresh-and-lazy-translation.md) | 变更 / 性能 | v2.16.0 | 优化「加载全部」大列表卡顿：批量加载期间跳过 ListPage/PageSort/OtherSite/状态筛选的逐页全量工作，结束后统一刷新一次；标题翻译改为 600px 视口懒加载。沙箱 510 张离屏卡滚动前 0 个翻译请求、滚到底 14 个；新增批量刷新协调用例 |
| [`142-load-all-button-lifecycle-ui.md`](142-load-all-button-lifecycle-ui.md) | 变更 / UI | v2.17.0（已被 143 修正） | 「加载全部」按钮全生命周期：idle/loading/跨排序/success/partial/error/hidden，spinner + 已加载/总数 + 进度条，success 5s 淡出、自动末尾 300ms 淡出；aria-live/busy/label、disabled 对比度、96px 停靠稳定宽度、移动端横排与暗色状态；总数/百分比设计已由 143 改为按页 |
| [`143-load-all-page-based-progress.md`](143-load-all-page-based-progress.md) | 变更 / UI 修正 | v2.18.0 | 「加载全部」改为按页：loading `第 N 页`（pageItems.length）、移除 X/500 与百分比进度条；success 只显示已全部加载（aria 共 N 页）、partial 改已加载 N 页/页码受限；总数仅内部判断提前停止/跨排序 |
| [`144-load-all-backdrop-layer-perf.md`](144-load-all-backdrop-layer-perf.md) | 变更 / 性能修复 | v2.18.1 | 移除每卡勾选框的 `backdrop-filter`（500 卡=500 合成层）；512 卡实测 Layerize 253→9.5ms、滚动 p95 31.1→12.4ms、>16.7ms 帧 66→0；勾选框改半透明实底 |
| [`145-load-all-perf-probe.md`](145-load-all-perf-probe.md) | 工具 / 性能诊断 | 诊断脚本 | 独立 Tampermonkey 探针：自动点「加载全部」，记录长任务/LoAF/帧间隔/MutationObserver/CSS 合成提示；沙箱 512 卡实测发现封面图的 filter+will-change 与 31 条 `:has()` 候选；不改产品代码 |
| [`146-load-all-post-refresh-chunking.md`](146-load-all-post-refresh-chunking.md) | 变更 / 性能修复 | v2.18.2 | 真实 500 卡报告：加载阶段 p95 12.5ms，但「整理中」588ms、success 后 335ms 长任务；`filterMovieList`/`preloadListPage` 每 40 卡分片，预加载去重改 `AsyncTaskQueue.has` O(1)；1466 用例通过；v2.18.2 真机复测：长任务 1106→801ms，success 最大帧 668.9→368.8ms；仍有 312/178ms、40 卡分片待细化 |
| [`147-filter-translate-concurrency-restore.md`](147-filter-translate-concurrency-restore.md) | 变更 / 性能修复 | v2.18.3 | 修复 v2.18.2 每片 `await Promise.all` 形成的翻译串行屏障：启动 16 卡/片后让出，最后统一 await，恢复 500 卡并发；1466 用例通过；312/178ms 长任务与 success 合成缺口仍未解决 |
| [`148-click-freeze-probe.md`](148-click-freeze-probe.md) | 工具 / 性能诊断 | 自动探针 | 自动加载到 160–200 卡后点开视频，跨标签记录列表页 + 详情页长任务/帧/DOM；`auto=1` 自动 no-click control→baseline→CSS-off；`sameTab=1` 强制详情前台；支持 JavDB 新标签与 MissAV iframe；OtherSite 开关受 TM 沙箱限制不自动切换 |
| [`149-load-all-phase-marks.md`](149-load-all-phase-marks.md) | 变更 / 性能诊断 | v2.18.3 | AutoPage 增加 `jhs-load-all:page-N:{fetch,parse,dedupe,layout,images,append}` 与 refresh 阶段 marks；probe 报告带 marks，用于把 160–200 卡长任务映射到具体步骤 |
| [`150-load-all-chrome-trace.md`](150-load-all-chrome-trace.md) | 工具 / 性能诊断 | 自动录制 | 独立 CLI 自动导出 Chrome trace，标记 160/200 卡与「整理中」；含 `fetch` 重叠判读更正、沙箱与边界实测 |
| [`151-load-all-preview-pause-and-pagination-observer.md`](151-load-all-preview-pause-and-pagination-observer.md) | 变更 / 性能修复 | v2.18.5 | 真机 120/240 卡 A/B：加载途中点同一视频，iframe commit 289→754ms、FCP 412→916ms；分页观察器只响应分页栏变更（追加卡片不再强制布局）；暂停下沉到 `loadNextPage` 共享入口（按钮 + 自动瀑布流），并发挡重入，点开 `/v/` 预览后暂停 2.5s（可见预览延长，上限 15s）；补入 `scripts/record-click-freeze-trace.mjs`；2.18.5 本地构建实跑 240 卡 FCP 916→692ms；定向 29 用例通过 |
| [`152-batch-pending-update-quick-action.md`](152-batch-pending-update-quick-action.md) | 变更 / 快捷操作 | v2.19.0 | 批量「评价与清单」新增「加入「等待更新」并收藏」一键入口：合并组优先（同关键词多个组时精确匹配），按集合成员序号路由、满员续建；未合并时按末尾序号取实体清单；点击即固定收藏评价开始，不使用当前表单选择 |
| [`153-batch-lists-lifecycle-ui.md`](153-batch-lists-lifecycle-ui.md) | 变更 / UI | v2.19.1 | 批量「评价与清单」全生命周期重构：固定标题 + 滚动主体 + 贴底操作栏；选择页三段结构、紧凑快捷条、选中摘要与重新读取；进度页阶段色调、当前项、视频/评价双进度与统计卡；完成/待完成/已停止/执行未完成四种结算与主次操作；浮钮状态点与进度条；窄屏 44px 与减动适配 |
| [`154-batch-execution-hardening.md`](154-batch-execution-hardening.md) | 变更 / 执行与恢复 | v2.19.2 | 批量执行/恢复链加固：预写前失败重跑原 start、空恢复不再假成功；手动/恢复窗跨页占位；结果重试按 jobIds 限定；新增「暂停自动恢复」；混合 pauseRevision 不再拖停；journal v3 分片（索引/meta/item/暂停）与写后回读、单键快照回退；统计口径与稳定 live region |
| [`155-module-docs-migration.md`](155-module-docs-migration.md) | 变更 / 文档治理 | 无程序版本变更 | 全局规范改为文档集中 docs；23 个域声明卡从 `src/plugins/<domain>/MODULE.md` 迁入 `docs/modules/`；修正断链与索引，历史文档保留旧路径，后继 ADR-0003 |
| [`156-architecture-vs-agents-docs.md`](156-architecture-vs-agents-docs.md) | 变更 / 文档治理 | 无程序版本变更 | 拆分根目录 `AGENTS.md` 与 `ARCHITECTURE.md` 职责：前者只留 agent 执行规则，后者承载架构事实；`docs/architecture/README.md` 缩为分类索引，同步当前引用与计数 |
| [`157-javdb-app-api-xjd-v2.md`](157-javdb-app-api-xjd-v2.md) | 变更 / API 协议 | v2.19.3 | 上游 App API 切换 X-JD v2 签名与设备登记导致评论区/相关清单 `UpgradeRequired`；新增 `platform/net/javdb-app-api`（设备登记、HMAC 签名、一次性 nonce、DeviceExpired 重登记）、迁移全部端点与 FC2 磁力、登录改为验证码流程、删除旧 jdSignature 签名代码 |
| [`158-gmrequest-null-body-fix.md`](158-gmrequest-null-body-fix.md) | 变更 / 修复 | v2.19.4 | 修复 `gmHttp.gmRequest` 默认参数将 `undefined` 转为 `{}` 导致真实浏览器请求体与签名不一致（`InvalidSignature`）的缺陷；显式传 `null` 并补协议断言与真实 `GmHttp` 联调 |
| [`159-app-api-endpoint-audit-and-hit-show-auth.md`](159-app-api-endpoint-audit-and-hit-show-auth.md) | 变更 / 接口核查 | v2.19.5 | 实测全部 App API 端点：公开端点 `success=1`、需登录端点通过协议校验返回 `JWTVerificationError`；热播榜补充登录态处理（清令牌 + 弹验证码登录框 + 停止无效重试）；登录态文案兼容「帐号不存在」 |
| [`160-timeout-envelope-and-top250-toast-flood.md`](160-timeout-envelope-and-top250-toast-flood.md) | 变更 / 修复 | v2.19.6 | 修复 `isAppResponse` 把超时 `Error` 当业务信封导致不重试并把超时原文渲染进 Top250；修复 Top250 `hookPage` 用 `.box` 选择器拆空站点原生卡片、并发过滤旧快照逐张弹「提取番号信息失败」并重复渲染两个 `.movie-list` |



### 1.3 架构与决策文档（固定名称 / 目录内编号，持续维护）

架构现状主文档在仓库根目录；架构治理与不可变决策在 `docs/` 对应目录：

| 文件 | 类型 | 阶段 / 编号 | 内容概览 |
|------|------|-------------|----------|
| [`../ARCHITECTURE.md`](../ARCHITECTURE.md) | 架构（现状主文档） | 项目概述与分级、目录结构与分层、启动与插件系统、关键业务上下文架构、依赖与一致性模型、构建配置与验证门禁 |
| [`architecture/README.md`](architecture/README.md) | 架构（分类索引） | 指向根目录 `ARCHITECTURE.md`；本目录变更场景模拟与技术债台账入口 |
| [`architecture/change-simulations.md`](architecture/change-simulations.md) | 架构（验证） | 规范 7.1 六类变更场景模拟（规则/用例/技术/数据结构/UI/新功能）与必要变更占比 |
| [`architecture/tech-debt.md`](architecture/tech-debt.md) | 架构（债务） | 技术债登记：10 项（存储一致性 / 类型安全 / 全局单例 / 领域覆盖 / UI 归属 / 测试覆盖 / 依赖升级），含移除条件 |
| [`modules/README.md`](modules/README.md) | 架构（模块） | 23 个有内部结构的插件域声明卡索引、阅读顺序、维护约定 |
| [`decisions/0001-full-l3-dev-frame.md`](decisions/0001-full-l3-dev-frame.md) | ADR | 全域 L3 决策、与规范裁量条款的偏离、一致性缺口登记与重审条件 |
| [`decisions/0002-contract-and-cycle.md`](decisions/0002-contract-and-cycle.md) | ADR | 跨域契约化、共享件下沉、vlt 运行时环端口反转的决策与度量变化 |
| [`decisions/0003-module-declarations-in-docs.md`](decisions/0003-module-declarations-in-docs.md) | ADR | 模块声明卡迁入 `docs/modules/`，历史文档旧路径保留为当时事实 |

> 模块级声明：`docs/modules/<domain>.md`（23 个有内部结构的域，索引见 [`modules/README.md`](modules/README.md)）
> 记录文件清单、契约导出、实际协作边与相关测试；24 个单文件插件的声明见 [`plugin-catalog.md`](plugin-catalog.md)。

### 1.4 站点参考文档（固定名称，持续维护）

记录宿主站点（JavDB）自身的视觉语言与 DOM 结构，作为增强层“并入原站”原则的事实基线与开发依据。
随站点改版更新，不占编号。

| 文件 | 类型 | 阶段 / 编号 | 内容概览 |
|------|------|-------------|----------|
| `javdb-site-style.md` | 参考 | JavDB 站点视觉风格：Bulma 基座、字体栈、Bulma 语义色 + JavDB 自有强调色（导航 `#0a0a0a`、演员链接 `#f09`、评分 `#fc8300`）、暗色主题、圆角/阴影、布局与断点、组件规则、与增强层对接要点 |
| `javdb-site-structure.md` | 参考 | JavDB 站点结构：页面类型与通用骨架、详情/列表/演员/标签/用户清单/系列/榜单/搜索页的 DOM 层级与容器关系、扩展注入标记、选择器实测计数 |

### 1.5 替代与废弃关系

| 原文档 | 状态 | 去向 / 依据 |
|------|------|------------|
| `13-merged-row-uncheck-silent-failure.md` | 🚫 已废弃 | 缺陷本体由 `41-merged-row-uncheck-fix.md` 修复；13 保留为现场取证记录 |
| `28-missing-score-fallback-ratingcache.md` | ⚠️ 部分过期 | 对 doc/24 需求③的修正已被 24 的实现吸收 |
| `54-design-audit-src.md` | ⚠️ 已过期 | 审计快照，后续动作见 `55-impeccable-batch-closure.md` |
| `57-cloud-import-effect-verification.md` | ⚠️ 已过期 | 排查记录，修复与验收见 `58-backup-full-restore-and-verification.md` |
| `72-filter-stack-layout-refinement.md` | ⚠️ 部分更新 | 布局原则（无框透贴 / subgrid / 暗色 / 窄屏）仍有效；「四栏各占一行」的行结构由 `92-ui-redesign-shoelace-rating-filters-and-sandbox.md` 更新为三栏同行紧凑行 |
| `73-filter-stack-frameless-canvas.md` | ⚠️ 部分更新 | 无框画布与列对齐结论仍有效；行结构变更同 `92`（紧凑行取代表达） |
| `96-filter-stack-javdb-native-palette.md` | ⚠️ 部分更新 | 芯片 Bulma 色板与 subgrid 仍有效；「去掉底板、透贴画布」由 `97-filter-stack-panel-background.md` 撤销 |

| `85-architecture-backlog-closure.md` | 🚫 已删除 | 已并入 `84-architecture-refactor-unified-spec.md` §7（原文件仅在 git 历史） |

### 1.6 归并与保留说明

- 规范 §3.2 要求「变更文档积累约 20 份时按时间线归并」；本项目因**代码大量引用 doc 编号**，
  采用**保留原文件 + 版本分段索引 + 替代关系标注**的方式替代删除式归并，避免 539 处引用悬空。
- 后续变更继续按 85、86… 递增；阶段性可新增「阶段文档」并以固定名称（不占编号）承载跨版本综述。
- 新增文档必须回本索引补行，并更新 `CHANGELOG.md`；`bun run check:docs` 会校验链接有效性与目录计数。

## 2. 文档规范

### 2.1 存放位置与命名

- 文档一律存放于 `docs/` 子目录；`docs/` 只放文档及必要的文档资源，不放业务代码。
- 需要顺序管理的文档采用 `NN-描述.md`（如 `12-indexeddb-persistent-data-migration.md`），编号在 `docs/` 内全局连续递增（阶段文档 01–11 → 变更文档 12、13…）。
- 持续维护的当前状态文档使用固定名称（`README.md`、`plugin-catalog.md`）。
- 每个独立文档分类目录应包含 `README.md`，至少记录文档清单、文档类型、当前状态、推荐阅读顺序、相关代码/配置链接、已废弃与替代关系。

### 2.2 文档类型

| 类型 | 用途 |
|------|------|
| 📋 接口契约 | API、协议、请求响应、错误码和联调约定 |
| 🔧 开发指导 | 待执行/已执行的技术修改方案和验证步骤 |
| 📄 参考说明 | 调试记录、设计说明、现状分析和备忘信息 |
| 🚀 部署运维 | 部署、环境、配置、监控和故障处理 |
| 🧭 架构决策 | 重要技术选型、取舍、影响与替代方案 |
| 🧾 变更记录 | 已经执行的迁移、发布或行为变更 |

### 2.3 文档状态

| 状态 | 含义 |
|------|------|
| ✅ 已执行 | 历史定稿，永不可改（migration 原则） |
| 🔧 待执行 | 尚未实施或进行中 |
| 📄 参考 | 仅作参考 |
| ⚠️ 已过期 | 不再适用 |
| 🚫 已废弃 | 已被删除/取代 |

### 2.4 文档元数据

编号文档头部应包含必要元数据块：

```markdown
> **文档类型**：🔧 开发指导
> **文档状态**：🔧 待执行
> **影响范围**：后端认证模块
> **前置文档**：01-api-contract.md
> **替代文档**：无
> **生效版本**：待定
```

### 2.5 文档治理分类

两个类别，不得混淆：

- **当前状态文档**：描述系统当前有效状态，可随系统演进持续更新（`README.md`、`plugin-catalog.md`、当前 API 参考、配置说明、运维手册）。
- **不可变变更文档**：记录一次已执行的变更、迁移或架构决策（阶段文档 01–11、变更文档 12 起）。一旦标记 ✅ 已执行，正文原则上不再修改；发现错误或发生后续变化时，新建后继文档并标明替代关系。允许追加但不得重写的内容：实际执行记录、验证结果、关联提交、已知偏差、后续替代文档链接。

## 3. 文档相关要求（强制）

### 3.1 代码变更必须同步写文档

**每次修改 `src/` 下的源码（功能逻辑、bug 修复、优化、插件增删等）时，必须在回答用户前同步编写 `docs/NN-描述.md`，不等用户提醒。**

- 小变更（几行代码的 bug 修复/优化）可合并到同一份 doc 中，但必须在背景部分说明合并了哪些变更。
- 大变更（新增/删除插件、架构调整）必须独立一份 doc。
- 文档必须包含：背景、方案、实施（修改文件清单）、执行验证记录（tsc + vite build 输出）、后续验证建议。
- 同时更新本 README 的文档索引（§1.1 新增一行）+ 根目录 `CHANGELOG.md` + `vite.config.ts` version（按 `AGENTS.md` §4 版本号规则）。
- 新增/删除插件或核心模块时，同步更新 [`plugin-catalog.md`](plugin-catalog.md)（`ARCHITECTURE.md` 的插件/模块清单落点）与 `ARCHITECTURE.md` 计数，并用 `bun run check:docs` 校验（catalog 一致性 + 文档链接/索引完整性）。
- **禁止**只改代码不写文档就回复用户。

### 3.2 编号与定期归并

- 新变更文档编号在 `docs/` 内**连续递增**：阶段文档占 01–11，变更文档从 **12** 起（`docs/12-描述.md`、`docs/13-描述.md`…）。编号只表示文档顺序。
- **定期归并**：变更文档积累到约 20 份或一个功能阶段结束时，按时间线将其精简融合进阶段文档体系（新增阶段文档或并入既有阶段文档），并同步更新本 README 的索引——防止文档数量再次膨胀。

### 3.3 版本号与文档

- 纯文档修改（`docs/` 下的 `.md`、纯 `AGENTS.md` / `ARCHITECTURE.md` 修改）不递增 `userscript.version`（见 `AGENTS.md` §4）。
- `package.json` 的 `version` 与 `userscript.version` 的同步与校验：`bun run check:version`（见 `AGENTS.md` §4、`ARCHITECTURE.md` §5.1）。
- 文档变更若同时含 `src/` 逻辑修改，按 `AGENTS.md` §4 正常递增。

### 3.4 执行验证记录

涉及代码变更的文档完成后，在文档末尾追加：

```markdown
## N. 执行验证记录

### 执行环境
### 验证命令
### 实际输出
### 前端或调用方验证
### 验证结论
### 已知限制
```

验证通过后，将文档状态从 🔧 待执行改为 ✅ 已执行。

## 4. 相关文件

- 插件与核心模块清单：`plugin-catalog.md`（`ARCHITECTURE.md` 的插件/模块清单落点，增删时同步更新）
- 原始脚本：`archetype/jhs.user.js`（只读参考）
- 宿主站点参考：`javdb-site-style.md`（视觉语言）、`javdb-site-structure.md`（DOM 结构）；选择器有效性清单见 `21-javdb-selector-audit.md`
- 升级对照脚本：`archetype/jhs.3.3.6.027.user.js`（说明见 `11-missav-and-finale.md`）
- 工程入口：`src/main.tsx`（完整启动序列）
- 构建配置：`vite.config.ts`
- 架构说明：根目录 [`ARCHITECTURE.md`](../ARCHITECTURE.md)
- Agent 执行规则：根目录 [`AGENTS.md`](../AGENTS.md)
- 更新日志：[根目录 `CHANGELOG.md`](../CHANGELOG.md)；历史变更文档保留的 `changelog/CHANGELOG.md` 是迁移前路径，现统一使用根目录文件。
