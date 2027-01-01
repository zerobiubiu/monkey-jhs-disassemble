# 更新日志

> 所有版本的变更记录，按版本倒序排列（最新在最前）。
>
> 版本号规则：`major.minor.patch`
> - **patch**：修 bug、小改动、优化、协同修复
> - **minor**：新增插件、新增功能模块、较大功能变更
> - **major**：架构级重构、不兼容变更

---

## v2.25.28

**修复诊断面板横向溢出并更新 E2E 中 `471ae22` 遗留的 4 条旧断言**

- **诊断表格内部横滑**：`src/platform/ui/diagnostics/diagnostics-table.tsx` 为 `.jhs-diag-table` 外包 `overflowX: auto` / `maxWidth: 100%` 滚动容器，避免九列表格在设置中心「插件诊断」面板（原 `759 > 734`）与 `600px` 弹窗中撑宽父级。
- **单测与端到端断言**：`tests/diagnostics-table.test.ts` 新增滚动容器回归测试；`tests/e2e/run-userscript-smoke.ts` 将 `471ae22` 改版后遗留的 4 条旧断言（「面板分区为卡片」「窄容器表单切单列」「快捷键输入框可点击」「宽屏表单两列」）对齐当前 `.jhs-setting-section-body` 卡片、Flex 响应式布局与透明覆盖录制框结构，并补上窄/宽屏诊断面板无横向溢出断言（8 页面 / 93 项全过）。
- [变更记录](docs/changes/08-ui-redesign/49-diagnostics-overflow-and-e2e-assertions.md)

---

## v2.25.27

**移除 `@shoelace-style/shoelace`，设置中心全量替换为原生 HTML + CSS 控件（再降 247,608 字符）**

- **依赖与冗余清理**：移除 `@shoelace-style/shoelace` 及其 8 个组件静态注册（其中 `sl-textarea` / `sl-badge` / `sl-tooltip` 0 处渲染），删除 `src/platform/ui/shoelace/setup.ts` 与 `src/types/shoelace.d.ts`，`@resource` 由 62 条减为 60 条。
- **原生控件替换**：设置中心 13 个面板全部改用原生 `<button>`、`<input type="checkbox" role="switch">`（纯 CSS 滑动开关）、`<input>`（保留密码显隐按钮）、`<input type="search">`（保留清空按钮）与 `<select>` / `<option>`；移除 `::part(...)` 与全部 `--sl-*` 变量，统一走 `--jhs-set-*` 亮/暗主题令牌。
- **简化壳层与适配层**：去掉 `sl-change` / `sl-input`、跨 Shadow DOM `label[for]` 委托、`setSelectedOptions` 与异步 `hydrating` 延迟一帧屏蔽逻辑，消除 `Lit is in dev mode` 运行时提示。
- **样式权重修复**：提升原生文本框/密码框/下拉框/颜色选择器权重并锁定密码框包装宽 `280px`，旧复选框规则排除 `.jhs-set-switch`，修复输入框未对齐、9 个开关被压成 `16×16` 及颜色选择器高出 `4px` 问题。
- **体积结果**：发布版 `dist/monkey-jhs-disassemble.user.js` 降至 **`1,730,617` 字符（`1,782.11 kB` / gzip `431.11 kB`）**，距离上限 **`366,535` 字符**（累计较 `v2.25.24` 减少 `673,770` 字符 / `-28.0%`）；本地内联版降至 `2,203.00 kB`（gzip `550.35 kB`）。
- [变更记录](docs/changes/08-ui-redesign/48-remove-shoelace-native-controls.md)

---

## v2.25.26

**紧急修复 `v2.25.25` 全站样式丢失：56 份自有 CSS 改走 jsDelivr `text/css` `@resource`**

- **根因**：GitHub Releases 对 `javdb-power-tools-styles.json` 强制返回 `302` 跳转、`Content-Type: application/octet-stream` 与 `Content-Disposition: attachment`，Tampermonkey `GM_getResourceText` 读取失败返回空串，且旧版 `cachedStyles = {}` 导致全站样式永久失效。
- **修复**：`arch/external-styles-plugin.ts` 移除 Release JSON 输出，改为给 56 份 `src/styles/**/*.css` 生成 `jhs_s_*` `@resource`（指向 `https://cdn.jsdelivr.net/gh/zerobiubiu/monkey-jhs-disassemble@v2.25.26/src/styles/...`，实测 `HTTP 200`、`Content-Type: text/css; charset=utf-8`、`immutable`）。
- **容错与诊断**：`src/platform/runtime/style-resources.ts` 移除 JSON 解析及空缓存锁死，读取失败按资源名仅 `console.error` 报错一次。
- **同步更新**：`scripts/check-version-sync.ts`、`.github/workflows/release.yml`、`scripts/dev-sandbox.ts`、`tests/e2e/run-userscript-smoke.ts` 与 `tests/style-resources.test.ts`。
- [变更记录](docs/changes/08-ui-redesign/47-fix-style-resources-jsdelivr.md)

---

## v2.25.25

**将全部 CSS 外置为 `@resource`，产物降至 1,968,149 字符以恢复 Greasy Fork / Sleazy Fork 同步**

- **6 份第三方库 CSS 迁至 jsDelivr `@resource`**：`src/platform/runtime/libs.ts` 与 `src/platform/ui/shoelace/setup.ts` 移除 `layer.css`、`toastify.css`、`viewer.min.css`、`tabulator_semanticui.min.css` 及 Shoelace `light/dark.css` 内联引入，改由 `GM_getResourceText` 读取（`layer.css` 自动改写相对 `url(...)` 为 jsDelivr 绝对路径）。
- **56 份 `src/styles/**/*.css?raw` 构建期抽离**：新增 `arch/external-styles-plugin.ts`（仅 `apply: 'build'` 生效），输出可读资产 `dist/javdb-power-tools-styles.json`（56 张样式表，332.63 kB / gzip 69.53 kB），脚本内经新增 `src/platform/runtime/style-resources.ts` 按键同步读取，保持注入顺序、`data-jhs-style` 与占位符逻辑不变。
- **体积结果**：未压缩 JS 下本地产物从 `2,410,573` 字符（`2,483,026 B`）降至 **`1,968,149` 字符（`2,019,576 B` / gzip `483.30 kB`）**，低于 `2,097,152` 字符上限 **`129,003` 字符**，且消除 lightningcss 对 `layer.css` 的 IE hack 警告。
- **门禁、发布与测试**：`scripts/check-version-sync.ts` 增加 `resource.jhs_styles` 版本路径校验；`.github/workflows/release.yml` 同步上传 `javdb-power-tools-styles.json`；`tests/e2e/run-userscript-smoke.ts` 与 `scripts/dev-sandbox.ts` 补齐离线 `GM_getResourceText` 垫片；新增 `tests/style-resources.test.ts`。
- [变更记录](docs/changes/08-ui-redesign/46-externalize-css-resources.md)

---

## v2.25.24

**左侧按钮栏样式收归 `side-bar-registry` 独立管理并统一跨页面外观**

- **新增统一样式表**：`src/styles/site/side-bar-registry.css`，由 `src/platform/site/side-bar-registry.ts` 首次申报时幂等懒注入 `<style data-jhs-style="side-bar-registry">`，彻底脱离各业务插件的 `initCss()`。
- **统一跨页面 UI**：容器固定 `min-width: 100px; align-items: stretch; gap: var(--jhs-space-xs)`（均匀 `4px`），按钮统一 `width: 100%; min-height: 32px; padding: 4px 10px; box-sizing: border-box`；收拢通用 `[aria-expanded='true']` / `.is-active` 激活态与 `.jhs-load-all-btn` 全套状态色/暗色/响应式/动效降级规则。
- **清理各页面 CSS 私货**：
  - `src/styles/list-page/lp-batch.css`：移除 `.jhs-lp-batch-side`、`.jhs-lp-batch-side-btn` 及移动端横排规则；
  - `src/styles/list-page/weekly-recommend.css`：移除 `.jhs-weekly-recommend-toggle` 额外 `margin-bottom: 12px`、`::after` 灰线、`focus-visible` 及移动端外边距覆盖（消除首页「每周推荐」下方断层大空隙）；
  - `src/styles/auto-page-plugin.css`：移除 `.jhs-load-all-btn` 整段规则与 `@keyframes jhs-load-all-spin`（消除有无「加载全部」导致的 ~72px vs 96px 列宽跳变）；
  - `src/styles/car-status-sync/javdb-missav-saved.css`：移除 `.jhs-msl-progress-btn.is-active`。
- **测试与文档**：更新 `tests/side-bar-registry.test.ts` 验证唯一 `<style>` 懒注入及权威宽度/间距规则；同步 `ARCHITECTURE.md` §3.6。
- [变更记录](docs/changes/08-ui-redesign/45-side-bar-unified-styles.md)

---

## v2.25.23

**重构左侧常驻操作栏为独立申报制注册中心（side-bar-registry），消除跨插件 DOM 抢占与 `other-site -> list-page` 跨域边**

- **新增独立服务**：`src/platform/site/side-bar-registry.ts`（参照通知系统独立运行、按需调用，不依赖任何业务插件）。提供唯一顺序表 `SIDE_BAR_ORDER`（`weeklyRecommend 10` → `loadAll 20` → `mslProgress 30` → `requestList 40` → `selectAll 50` → `invert 60` → `clear 70`）与 `registerSideBarButton(spec) -> { element, update, dispose }`；按权重原位协调 `.jhs-lp-batch-side` 子节点（保留节点身份、焦点与监听），全部注销后自动清理空容器，完整兼容既有类名与 `ShortcutPlugin` 的 `[data-act]` 选择器。
- **迁移全部 5 个申报方**：
  - `src/plugins/list-page/lp-batch.tsx`、`src/components/list-page/lp-batch-bar.tsx`、`src/plugins/list-page/list-page.contract.ts`：仅申报 `select-all` / `invert` / `clear`；移除 `LpBatchSideBar`、`ensureBatchSideBar`、`ensureBatchSideBarContainer` 与 `PRELOAD_QUEUE_TOGGLE_EVENT`。
  - `src/plugins/other-site-plugin.tsx`、`src/plugins/other-site/osp-filter-bar.ts`：由 `OtherSitePlugin` 在预加载开关开启时自主申报 `request-list`（清单页早退或关开关时不申报即自动隐藏），移除 `queueToggleBound` 自定义事件绕路；同时消除 `arch/boundary-whitelist.json` 中 `other-site -> list-page` 跨域边（`27 条 / 15 对 → 26 条 / 14 对`）。
  - `src/plugins/auto-page-plugin.ts`、`src/plugins/auto-page/ap-scroll.ts`：改为申报 `load-all` 并通过句柄原地更新进度状态/禁用态；移除 `mountLoadAllBtn` 对 `.jhs-weekly-recommend-toggle` 的探测耦合。
  - `src/plugins/list-page/weekly-recommend.tsx`、`src/components/list-page/weekly-recommend-panel.tsx`：改为申报 `weekly-recommend` 并通过句柄更新 `aria-expanded`；组件不再内嵌入口按钮。
  - `src/plugins/car-status-sync/javdb-saved/missav-saved-list-progress.ts`：改为申报 `msl-progress` 并通过句柄维护 `is-active` 与卸载清理。
- **移除旧容器创建器**：删除 `src/platform/site/list-mount.ts` 中已无调用方的 `ensureSideBarContainer`。
- **测试与文档**：新增 `tests/side-bar-registry.test.ts`，同步迁移 `tests/lp-batch-delegation.test.ts`、`tests/weekly-recommend-panel.test.ts`、`tests/weekly-recommend-preload-filters.test.ts`、`tests/batch-concurrency-and-bridge.test.ts`；更新 `docs/reference/plugin-catalog.md`、`docs/modules/list-page.md` 与 `arch/boundary-whitelist.json`。
- [变更记录](docs/changes/08-ui-redesign/44-side-bar-button-registry.md)

---

## v2.25.22

**修复左侧常驻操作栏先出现「加载全部」再弹出其余按钮的异步竞态**

- **根因**：左侧 `.jhs-lp-batch-side` 为多个插件共用的 DOM 容器，此前 `ListPagePlugin.handle()` 须等 `await this.doFilter()` 完成才调用 `initBatchToolbar()` 渲染选择组，而 `AutoPagePlugin.waterfall()` 仅等待轻量设置读取就先挂载了「加载全部」；`JavdbMissavSavedPlugin.handle()` 在虚拟清单页也须等 GM/设置读取后才挂载「查询进度」。叠加 `top: 50%; transform: translateY(-50%)` 垂直居中导致按钮分批出现且位置跳动。
- **改动**：
  - `src/plugins/list-page/lp-batch.tsx`、`src/plugins/list-page-plugin.tsx`：拆出零 `await` 的幂等 `mountBatchSideBar()`，在 `doFilter()` 前同步挂载侧栏选择组与委托监听；`syncBatchCheckboxes()` 与 `startBatchListRecovery()` 仍在 `doFilter()` 后执行。
  - `src/plugins/auto-page-plugin.ts`：新增同步判定 `isPagingDisabled()`（`shouldDisablePaging()` 保留兼容包装），并将 `showLoadAllBtn()` 移到 `await storageManager.getSetting('autoPageLoadMode', 'auto')` 之前。
  - `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`、`javdb-missav-saved-plugin.ts`：新增幂等 `mountProgressButton()`，在虚拟清单页首个异步读取前同步挂载「查询进度」按钮。
- **测试**：`tests/batch-concurrency-and-bridge.test.ts` 新增回归用例，断言三处插件均在首个 `await` resolve 之前完成同轮同步挂载。
- [变更记录](docs/changes/08-ui-redesign/43-sync-sidebar-mount-before-async.md)

---

## v2.25.21

**重设计「预加载请求列表」浮层 UI；本地「MissAV 收藏清单」跳过外站预加载与请求列表**

- **清单页跳过外站预加载与请求列表**：
  - `src/plugins/other-site-plugin.tsx`：`handle()` 在 `isMissavSavedListPath()` 为真时直接返回，跳过 `syncAllBadges`、`preloadListPage`、`startPreloadObserver`、`initFilterBar` 与 `PRELOAD_QUEUE_TOGGLE_EVENT` 监听。
  - `src/components/list-page/lp-batch-bar.tsx`、`src/plugins/list-page/lp-batch.tsx`：`LpBatchSideBar` 新增 `showRequestList = true`；本地清单页传 `false` 省略左侧「请求列表」按钮，并以 `anchorSelector` 保持幂等挂载。
  - `src/plugins/car-status-sync/javdb-saved/missav-saved-list-filter-index.ts`：移除 `readPersistentEntries` 外站 `otherSite` 预加载缓存读取、`preloadByCar`、`.jhs-preload-status` stub 节点与 `.preload-filter-bar` 刷新选择器，减小页面打开时的 IDB 读取开销。
- **重设计「预加载请求列表」浮层**：
  - `src/components/other-site/preload-queue-panel.tsx`：改为两段式表头（`.jhs-pqp-head-top` 标题 + `并发 N` 胶囊 + 右对齐单行「全部重试 / 清空已结束 / ×」；`.jhs-pqp-stats` 语义圆点统计条，含条件显示的「已取消」），行内采用圆点状态胶囊与 `title` 截断提示，空态配内联 SVG（`EMPTY_QUEUE_ICON_SVG` kebab-case 属性），补齐 `role="dialog" aria-modal="false"` 与 `aria-label`。
  - `src/styles/other-site/preload-queue-panel.css`：改为 CSS 变量驱动、宽 `480px`（`max-width: min(480px, 94vw)`）、`10px` 圆角、`--jhs-z-top`、亮/暗双主题实底（`:root[data-theme='dark'] .jhs-pqp-layer`）及 `prefers-reduced-motion` 保护。
  - `src/plugins/other-site/osp-preload-panel.tsx`：新增模块级 `keydownTarget` 单次 `Escape` 关闭监听，在 `destroyPreloadQueuePanel()` 中精确卸除。
- **测试**：更新 `tests/batch-concurrency-and-bridge.test.ts`、`tests/batch-ui-render.test.ts`、`tests/weekly-recommend-panel.test.ts`。
- [变更记录](docs/changes/08-ui-redesign/42-preload-queue-panel-redesign-and-skip-on-missav-saved.md)

---

## v2.25.20

**本地「MissAV 收藏清单」头部分割线改为 JavDB 蓝**

- `src/styles/car-status-sync/javdb-missav-saved.css`：`.jhs-msl-divider` 的 `border-top` 颜色由 `var(--jhs-msl-border-bulma)` 改为 `var(--jhs-msl-accent)`（`#3e8ed0`，与原版清单页页签底线及主按钮同色）。
- [变更记录](docs/changes/08-ui-redesign/41-missav-saved-divider-javdb-blue.md)

---

## v2.25.19

**方案 A 原版同构头部、占位卡完整结构与选择修复、批量顺手补查与暂停恢复、全站跨标签并发池、清单查询进度表**

- **头部方案 A（原版同构）**：移除外层白底控制卡片与左下角挡封面浮窗，标题与计数透贴画布；单行工具栏左放基础顺序/补查操作/状态胶囊（点击看详情气泡），右放 6 项排序栏；调试参数（`视口渲染 X/Y`、限流节奏）收进 `ⓘ` 气泡。
- **修复已加载卡片选择失效 & 完善占位卡结构**：`ListPagePlugin.queueVirtualAddedItems()` 补调 `_syncBatchCheckboxes(this)`；`.jhs-msl-placeholder` 补齐 `67%` 封面比例、状态徽标、变体数、底栏按钮与 `.jhs-lp-batch-item` 勾选框（仍保持无 `.item`/`.cover`/`a.box`），支持点击/右键/全选/反选。
- **批量暂停/顺手补查/恢复**：新增 `src/platform/sync/missav-saved-batch-bridge.ts` 反转依赖，批量收藏/已读/取消已读/拉黑/评价与清单执行期间暂停后台补查、按限流顺手补查未加载选中番号（空 URL 不落脏记录、未命中可跳过不崩溃），完成后自动恢复后台补查。
- **全站跨标签并发统一管理**：审计确认 `batch-lists` 已有 `jhs:batch-lists:<origin>` Web Locks 排他锁，但独立 `lp-batch-sync.ts` 缺少跨标签全局并发上限。新增 `src/platform/sync/batch-concurrency.ts` Web Locks N 槽信号量并接入 `lp-batch-sync.ts`（含 `!slotAcquired` 取消保护）与 `batch-lists/executor.ts`，统一按 `batchOperationConcurrency` 限流。
- **清单查询进度表**：左侧按钮栏新增「查询进度」按钮，打开浮层展示全量状态汇总、进度条、状态 Tab 筛选、番号/标题搜索、直达 JavDB/MissAV 与单条重试。
- **模块拆分与文档/测试**：将串行队列执行器拆入 `missav-saved-list-queue.ts`；新增 `tests/batch-concurrency-and-bridge.test.ts` 并更新 `tests/missav-saved-list.test.ts`。
- [变更记录](docs/changes/08-ui-redesign/40-missav-saved-scheme-a-batch-bridge-concurrency-and-progress.md)

---

## v2.25.18

**本地「MissAV 收藏清单」接入 6 项全量排序栏（名称/评分/时间升降序）**

- `src/kernel/util-sort.ts`：抽离共享权威定义 `PAGE_SORT_OPTIONS`、`isPageSortKey`、`parseSortScore`、`parseSortTimestamp`、`compareByPageSort` 与 `sortWithPageSort`，供 `PageSortPlugin` 与本地清单页复用（零新增跨域边）。
- `src/plugins/page-sort-plugin.ts`：复用 `@kernel/util-sort` 去除重复比较器实现，行为不变（减少 78 行）。
- `src/components/car-status-sync/missav-saved-list.tsx`、`src/styles/car-status-sync/javdb-missav-saved.css`：在 `<header>` 下方新增 `.jhs-msl-sort-toolbar` 6 项 Bulma `.buttons.has-addons` 按钮组（语义 `<button>` + `aria-pressed` + `.selected-method` 绿色高亮），不挂载 `.toolbar` 以免 `PageSortPlugin` 重复注入只排视口 DOM 的旧栏。
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`、`missav-saved-list-window.ts`、`missav-saved-list-rate-limit.ts`：在内存全量数据集上排序并重协调虚拟窗口，再次点击当前项恢复基础顺序，筛选保留当前排序；同时将 `orderMissavSavedCars`、`summarizeSlotStates`、`formatPaceLabel` 拆出保持单文件 ≤ 800 行。
- `tests/missav-saved-list.test.ts`：新增 60 条虚拟瀑布流全量排序、无日期置末尾与取消恢复基础顺序测试；复跑 `tests/page-sort-restore.test.ts` 全绿。
- [变更记录](docs/changes/08-ui-redesign/39-missav-saved-page-sort-bar.md)

---

## v2.25.17

**移除旧版快照顺序提示条，将暂停/限流通知改为左下角悬浮栈以消除布局抖动**

- `src/components/car-status-sync/missav-saved-list.tsx`：移除「跨站镜像为旧版格式，尚未记录收藏页顺序……」提示条；将 `blockedReason`（已自动暂停查询）与 `cooldownMessage`（限流保护倒计时）移出 `<header className="jhs-msl-header">`，改在兄弟节点 `.jhs-msl-toast-dock` 中悬浮渲染，并为暂停警示卡增加关闭 `×` 按钮（仅收起提示，不清除「继续补查」入口）；空快照引导（`!hasSnapshot`）保留在头部内。
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`：新增 `dismissedBlockedReason` 状态与 `dismiss-blocked` 处理，点击「继续补查」/「重试未命中」/ 单卡重试时重置，复现同类暂停会重新弹出。
- `src/styles/car-status-sync/javdb-missav-saved.css`：新增左下角 `position: fixed` `.jhs-msl-toast-dock` 与不透明亮/暗色表面令牌（避开右下角回顶/日志按钮与底部居中批量栏），移除死样式 `.jhs-msl-notice.is-neutral`。
- `tests/missav-saved-list.test.ts`：补充移除旧版提示及悬浮通知关闭/复现回归测试。
- [变更记录](docs/changes/08-ui-redesign/38-missav-saved-floating-notices-and-remove-order-hint.md)

---

## v2.25.16

**本地「MissAV 收藏清单」每分钟限流改为固定 60s 窗口**

- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-rate-limit.ts`：新增 `MSL_MINUTE_WINDOW_KEY`（`jhs_msl_minute_window`）与 `readMinuteWindow()`，从本轮首次真实查询开始计时 60s 固定窗口（兼容旧版仅存 `jhs_msl_request_log` 的平滑过渡）；到达 `20` 次上限后一次性暂停至本轮窗口结束并整轮重置，不再因滚动窗口逐条滑出而反复每 2 秒弹出「限流保护」横幅。
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`：分钟上限等待直接按剩余窗口时长倒计时（移除末尾随机抖动），发包前先写入计数并刷新头部，状态文案 `近1分` 改为 `本分`。
- `tests/missav-saved-list.test.ts`：新增固定分钟窗口与控制器 22 条任务回归测试。
- [变更记录](docs/changes/08-ui-redesign/37-missav-saved-fixed-minute-window.md)

---

## v2.25.15

**修复主栏预加载筛选误计入 `.movie-list` 外卡片导致的 CI 失败**

- `src/plugins/other-site/osp-filter-bar.ts`：`collectPreloadCounts()` 与 `applyPreloadFilter()` 在无 `scope` 且未挂载离屏全量筛选池（`hasPrimaryFilterDatasetProvider()` 为 `false`）时恢复 `siteSelector('listItem')` 范围，避免把 `.movie-list` 外的裸 `.item` 节点计入主栏筛选计数或误加隐藏标记。
- [变更记录](docs/changes/08-ui-redesign/36-fix-preload-filter-main-scope.md)

---

## v2.25.14

**缓存管理操作文案：查看改为预览**

- 缓存行操作按钮文案由「查看」改为「预览」，展开时显示「收起」，收起后恢复「预览」；内部 `view-btn` 类名与交互逻辑不变。
- [变更记录](docs/changes/08-ui-redesign/35-cache-preview-button-label.md)

---

## v2.25.13

**修复大缓存点击「查看」卡死：改为有界截断预览**

- `src/plugins/setting/cache-management.ts` 新增 `buildCachePreview()`：查看缓存时最多取前 40 项、限制嵌套深度/键数/数组长度/字符串长度与节点预算，不再整份调用带缩进的 `JSON.stringify` 或向 `<pre>` 写入巨型文本节点。
- 大缓存展开时在预览上方提示已截断的显示条数与总条数，完整内容继续通过「导出」下载。
- [变更记录](docs/changes/08-ui-redesign/34-cache-preview-truncation.md)

---

## v2.25.12

> 设置弹层保留拖拽缩放，并通过视口上限限制尺寸、在窗口缩放后重新居中。

**重设计设置中的缓存管理，修复清理确认框偏离屏幕中心**

- 单项和全部清理按弹窗实际尺寸居中。确认前显示清理范围、数量、占用和不可撤销的后果，默认聚焦「取消」。
- 缓存项目改为对齐列表，可比较记录数和占用比例、就地查看和收起内容、导出 JSON。空项目不再允许误清理，批量操作与单项操作分开。
- 修正 DMM 预览伴生缓存重复计入总量和重复清理的问题。单独清理预览视频仍联动清理伴生缓存。
- [变更记录](docs/changes/08-ui-redesign/33-cache-management-and-centered-confirm.md)

---

## v2.25.11

**移除清单页破坏性缓存按钮，并为全部缓存清理入口增加带后果说明的确认弹窗**

- **移除「刷新可见」与「清空缓存」**：`src/components/car-status-sync/missav-saved-list.tsx`、`missav-saved-list-page.ts` 与 `javdb-missav-saved.css` 彻底删除这两个按钮、对应处理方法及 `.jhs-msl-btn-danger` 死样式，杜绝误点丢缓存。
- **「重试未命中」加确认且仅删 `miss`**：`retryMisses()` 先确认受影响的未命中条数与执行后果（明确说明不会删除 `hit` 缓存、需按限流重新查询、不可撤销），并仅将 `missTargets` 传给 `deleteMissavSavedCacheEntries()`。
- **设置页「缓存管理」全量确认**：`src/plugins/setting/cache-management.ts` 为单个缓存清理 `handleCleanCache()` 补上 `q()` 确认弹窗（显示条数、体积与各项专属后果，含 DMM 伴生缓存联动说明）；升级 `handleCleanAllCache()` 说明并补计 `jhs_other_site_dmm` 条目数；同步更新 `cache-panel.tsx` 顶部提示文案。
- **测试**：更新 `tests/missav-saved-list.test.ts` 断言页面不含 `refresh-visible` / `clear-cache`，并验证 `retry-miss` 取消不删缓存、确认后带 abort 保护。
- [变更记录](docs/changes/08-ui-redesign/32-remove-destructive-list-buttons-and-confirm-all-cache-clears.md)

---

## v2.25.10

**隐藏旧版快照下的无效排序切换，并修复增量写入抹除收藏页 `order`**

- `src/components/car-status-sync/missav-saved-list.tsx`：当 GM 快照 `jhs_missav_saved_data` 不含 `order` 字段（`hasOrderMetadata === false`）时，隐藏实际结果完全一致的「默认顺序 | 按番号」无效切换与分隔线；仅在同步拿到真实收藏页 `order` 后展示「收藏页顺序 | 按番号」。
- `src/plugins/car-status-sync/missav-saved-db.ts`：修复 `upsertMissavSaved()` 在未传入 `order` 时直接 `store.put(rec)` 抹除既有 `order` 字段的问题——同事务内先读取既有记录并保留 `existing.order`，待全部写入入队后再统计 `meta.count`。
- `tests/missav-saved-list.test.ts`：新增 `hasOrderMetadata` 为 `false` / `true` 时排序切换显隐回归断言。
- [变更记录](docs/changes/08-ui-redesign/31-missav-saved-hide-noop-sort-and-preserve-order.md)

---

## v2.25.9

**消除常规 1–3s 随机间隔导致的「限流保护」横幅闪烁与页面抖动**

- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`：`awaitCrossTabGates()` 对常规短间隔（`< 10s`，含默认 `1–3s`）改为静默 `sleepAbortable()`，不再每秒重建头部并反复挂载/卸载「限流保护」提示条导致下方瀑布流上下跳动；真正的冷却、分钟配额等待、`429/503` 退避及 `>= 10s` 降速间隔仍保留倒计时提示。
- `tests/missav-saved-list.test.ts`：新增常规短间隔静默等待不挂载「限流保护」条的回归测试。
- [变更记录](docs/changes/08-ui-redesign/30-missav-saved-no-pacing-banner-flash.md)

---

## v2.25.8

**重设计「MissAV 收藏本地清单」页面头部 UI**

- **收敛为单一紧凑控制卡**：`src/components/car-status-sync/missav-saved-list.tsx` 与 `src/styles/car-status-sync/javdb-missav-saved.css` 将原本松散的四层堆叠（标题 + 灰工具栏 + 两条大号 Bulma 横幅）重构为与筛选壳层一致的一体式圆角白底/暗色卡片（`10px` 圆角、`1px` 细边、明暗双主题 CSS 变量）。
- **主色与操作层级统一**：去除 WCAG AA 不达标的亮青绿 `#00d1b2` 双主色冲突；排序切换升级为分段控制器（`默认顺序 | 按番号`），主操作采用 `#2563eb`（白字对比度 > 5:1），次操作采用轻描边中性按钮，「清空缓存」降为幽灵危险按钮（悬停才显现柔红底，降低误触风险）。
- **可视化进度与结构化遥测条**：新增三段式缓存覆盖率进度条（命中绿 / 失败玫红 / 未命中灰）+ 百分比 + `tabular-nums` 圆点统计，右侧聚合「视口渲染」与限流节奏；状态提示合并为卡片底部紧贴的 `3px` 左侧彩条单行通知条（显著降低头部高度）。
- [变更记录](docs/changes/08-ui-redesign/29-missav-saved-header-ui-redesign.md)

---

## v2.25.7

**调整本地清单补查默认限流参数（1–3s 随机间隔、20/分上限、取消每小时上限）**

- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-rate-limit.ts`：`MSL_BASE_GAP_MS` / `MSL_BASE_GAP_MAX_MS` 由 `8–15s` 调整为 **`1–3s`**；`MSL_MAX_REQUESTS_PER_MINUTE` 由 `6` 调整为 **`20`**；`MSL_MAX_REQUESTS_PER_HOUR` 由 `40` 调整为 **`0`**（不设每小时上限）。其余 429/503 降速、单次长退避、连续 2 次停机冷却 10 分钟与硬拦截停止机制保持不变。
- `tests/missav-saved-list.test.ts`：新增默认限流常量与 `computeQuotaState()` 滚动窗口断言。
- [变更记录](docs/changes/08-ui-redesign/28-missav-saved-rate-limit-tuning.md)

---

## v2.25.6

**JavDB 本地映射缓存改为永久有效，打开详情页自动核对刷新**

- **移除 TTL 过期时间**：`src/plugins/car-status-sync/javdb-saved/missav-saved-list-cache.ts` 移除 `HIT_CACHE_TTL_MS`（30 天）、`MISS_CACHE_TTL_MS`（24 小时）与 `HARVEST_REFRESH_MS`（24 小时）；`isCacheEntryFresh()` 永久放行结构正常的 `hit` 与 `miss` 记录，仅缺失、损坏或异常（如 `hit` 缺少 `id`/非 `/v/` 路径、时间戳异常）时返回 `false` 触发补查。`missav-saved-list-page.ts` 继续实时读取 MissAV 收藏镜像（由独立同步机制维护）并直接拼接有效缓存。
- **详情页打开即核对刷新**：`harvestMissavSavedDetailFromDom()` 每次打开对应番号详情页都会以详情页权威字段（`id`、`href`、`title`、`coverUrl`、`releaseDate`）核对并按需更新缓存，同时保留列表独有字段（评分/星级/可播标记/磁链标签）；内容一致时不重复落盘。
- **测试**：更新 `tests/missav-saved-list.test.ts` 中 `isCacheEntryFresh` 与 `harvestMissavSavedDetailFromDom` 契约断言。
- [变更记录](docs/changes/08-ui-redesign/27-missav-saved-permanent-cache-and-detail-reconcile.md)

---

## v2.25.5

**扩大虚拟瀑布流保留范围、加快预取与徽标渲染，并修正 Row 5 / 封面比例细节**

- **扩大保留范围**：`missav-saved-list-window.ts` 将 `MSL_OVERSCAN_ROWS` 从 `4` 提升至 `8`（上下各保留 8 行缓冲），减少快速滚轮往返销毁与重建。
- **加速懒加载与封面预取**：`missav-saved-list.tsx` 命中卡封面 `<img>` 由 `loading="lazy"` 改为 `loading="eager" decoding="async"`（虚拟窗口已限制 DOM 数量，提前在 8 行缓冲区内并发预取解码）；`javdb-missav-saved-plugin.ts` 的 `CARD_RENDER_DELAY_MS` 从 `80ms` 收短至 `32ms`；`osp-preload-observer.ts` 虚拟模式下徽标同步防抖从 `160ms` 收短至 `80ms`。
- **修正 v2.25.4 两处 CSS 细节**：`javdb-missav-saved.css` 将 Row 5 固定轨道从 `36px` 调整为 `38px`（匹配 `lp-card.css` 的 `padding: 18px` + `height: 20px` 无清单胶囊，消除 2px 溢出）；`.cover` 改为 `padding-top: 67%;` 与 `setting-plugin.tsx:179` 无条件注入的 `horizontalImgCssRaw` 保持一致（更正 v2.25.4 中关于「横竖图切换兼容」的表述，当前运行时恒为 67%）。
- [变更记录](docs/changes/08-ui-redesign/26-missav-saved-overscan-and-eager-prefetch.md)

---

## v2.25.4

**锁定虚拟清单卡片行高轨道与原站封面比例（消除异步补挂徽标撑高晃动）**

- **纯 CSS 固定 Row 2–5 行轨道**：`src/styles/car-status-sync/javdb-missav-saved.css` 仅在 `#jhs-msl-list > .item > a.box` 上锁定 `grid-template-rows: auto 72px 44px 33px 36px;`，并对 `.score` 加 `min-height: 0; overflow: hidden;`，零空 DOM 占位（不触发 `vlt-tag-renderer.ts` 的早期返回守卫，也不破坏 `lp-card.css` 的 `:not(:has(> .jhs-preload-status-bar))` 分割线判断）。
- **对齐原站 JavDB 封面比例**：`#jhs-msl-list > .item .cover` 使用 `position: relative; height: 0; padding-top: 142%;`（与 `setting-image-mode-horizontal.css` 的 `padding-top: 67% !important;` 同构无 `!important`，横竖图模式自动兼容，且不加 `overflow: hidden` 保留悬停封面放大），`#jhs-msl-list > .item .cover > img` 设 `position: absolute;`。
- **异步图片解码**：`missav-saved-list.tsx` 命中卡封面 `<img>` 增加 `decoding="async"`；占位卡 `.jhs-msl-placeholder-box` `min-height` 调整为 `345px`。
- [变更记录](docs/changes/08-ui-redesign/25-missav-saved-fixed-card-tracks.md)

---

## v2.25.3

**消除虚拟瀑布流滚屏观察器风暴与停止瞬间晃动**

- **滚屏期间跳过无关全量观察器**：`filter-scope.ts` 新增 `hasPrimaryFilterDatasetProvider()`。虚拟瀑布流下 `ListPagePlugin.checkDom()` 仅按 `requestAnimationFrame` 增量增强当帧仍挂载的新增 `.item` 卡片（不再全页重扫、`replaceHdImg` 全量扫描、`addJumpPageControl`、`syncBatchCheckboxes` 与 `AutoPagePlugin.checkLoad`）；`StatusTagFilterPlugin`、`SiteTagFilterPlugin`、`PageSortPlugin` 的 DOM 观察器跳过滚屏挂载/卸载引发的 150ms 延迟重刷；`OtherSitePlugin` 滚屏时不重建/重刷预加载筛选栏，且 `syncBadges()` 合批防抖 160ms。
- **`ResizeObserver` 仅响应宽度变化**：`lp-card-tags.ts` 记录容器宽度，忽略纵向滚屏或虚拟 `paddingTop`/`paddingBottom` 引发的纯高度变动，杜绝滚屏时反复触发整页标签折叠强制重排。
- **筛选集合未变时禁止重建视口 DOM**：`missav-saved-list-window.ts` 新增 `areCarListsEqual()`，`missav-saved-list-page.ts` 的 `onVisibilityChange` 在可见番号列表未变化时直接返回，防止整窗口节点与封面图片被销毁重挂导致停滚瞬间晃动。
- **修复滚屏增量过滤与事件绕过**：`queueVirtualAddedItems()` 改传 `trackCounts=false`（不覆盖 `currentPage*` 计数与不刷 `PageCountTable`）；`lp-filter.tsx` 在虚拟瀑布流下不直接对已挂载卡片写 `display:none`（防网格空格洞）；`JavdbMissavSavedPlugin.scheduleCardRender()` 改调 `renderAllMissavSavedCards()`（仅真实 `applyIndex` 变更才派发 `jhs:missav-saved-index`，堵住绕过防线的 `scheduleCollapseAll(true)` 全页强制重排与 `SiteTagFilterPlugin` / `weekly-recommend-filters` 延迟重刷）。
- [变更记录](docs/changes/08-ui-redesign/24-missav-saved-waterfall-observer-storm-fix.md)

---

## v2.25.2

**消除虚拟瀑布流滚动跳动与行高抖动**

- **移除冲突的 `content-visibility: auto` 并禁用浏览器滚动锚定**：`src/styles/car-status-sync/javdb-missav-saved.css` 为 `#jhs-msl-list` 启用 `overflow-anchor: none`，移除与虚拟 `paddingTop`/`paddingBottom` 冲突的 `content-visibility: auto; contain-intrinsic-size: auto 360px;`；占位卡 `min-height` 从 `168px` 升至 `300px`，减少占位→命中卡片高度跳变。
- **行高中位数校准、锁定与滚动位置补偿**：`missav-saved-list-window.ts` 将 `MSL_OVERSCAN_ROWS` 从 `2` 升至 `4`，`measureListLayout()` 改为多行行高中位数；`missav-saved-list-page.ts` 在校准到真实 `.item` 卡片后锁定 `rowHeight`/`cols`（仅 `resize` 解锁），并在校准引起 `paddingTop` 变化时以 `window.scrollBy(0, deltaY)` 锚定当前视口。
- **滚动帧零 header 重建**：`missav-saved-list.tsx` 为 `视口渲染 X/N` 增加 `.jhs-msl-stat-rendered` 标记，`syncVisibleWindow()` 滚屏时仅就地更新文本节点与状态条 `textContent`，不再重建整个 `header.innerHTML`。
- **测试**：同步更新 `tests/missav-saved-list.test.ts` 的 overscan 窗口断言，并新增滚屏不重建 header 按钮 DOM 的回归断言。
- [变更记录](docs/changes/08-ui-redesign/23-missav-saved-waterfall-scroll-jitter-fix.md)

---

## v2.25.1

**修复虚拟瀑布流模式下「清单 / 标签」筛选芯片丢失来源配色**

- **清单芯片色彩透传与补绘**：`missav-saved-list-filter-index.ts` 在离屏 `.jhs-vlt-tag-link` 节点保留 `VltDb` 返回的 `data-jhs-chip-bg` / `data-jhs-chip-text`；`src/plugins/video-lists-tag/ui/vlt-filter-bar.ts` 提取 `applyVltChipToneFromSources()` 按 `tagsCache → 文档 DOM → 离屏筛选池` 回退取色，并对尚未着色的既有芯片执行补绘。
- **原生标签芯片 Bulma 色彩回退**：`src/plugins/site-tag-filter/stgf-ui.ts` 新增 `resolveSiteTagTone()` 与 `BULMA_TAG_TONES` / `BULMA_TAG_LIGHT_TONES`；当卡片未挂载在当前视口（无法通过 `getComputedStyle` 采样）时，读取离屏筛选池的 Bulma 类（如 `is-warning` / `is-success` / `is-info` / `is-danger.is-light`）忠实还原配色。
- **测试**：`tests/missav-saved-list.test.ts` 新增离屏标签芯片 Bulma 色彩回退与 `vlt-filter-bar` 离屏清单配色补绘验证。
- [变更记录](docs/changes/08-ui-redesign/22-missav-saved-list-filter-chip-colors.md)

---

## v2.25.0

**虚拟瀑布流接入全量离屏筛选元信息池，四根筛选栏直接统计并过滤全量集合**

- **全局离屏筛选数据集钩子**：`src/platform/site/filter-scope.ts` 新增 `FilterDatasetProvider` / `setPrimaryFilterDatasetProvider()`，`queryFilterItems()` 在注册时优先返回全量离屏节点（`reconcileFilterVisibility()` 通过微任务合并回调）；普通 JavDB 页面零影响。
- **全量离屏元信息池**：新增 `src/plugins/car-status-sync/javdb-saved/missav-saved-list-filter-index.ts`，聚合 `car_list`（状态）、`VltDb`（所属清单，复用既有白名单契约）、`missavSavedJavdb` 缓存（原生标签 + `MissAV`）、`otherSite` 缓存（预加载状态），构建永不进入 `document`、无图片无布局的轻量 stub 池，刷新时保留既有 `data-*-hidden` 筛选标记。
- **虚拟瀑布流全量筛选联动**：`missav-saved-list-page.ts` 基于 `filteredCars` 渲染视口窗口与统计总数（筛选后无网格空洞，屏外条目仍不渲染 DOM）；`osp-filter-bar.ts` 收口至 `queryFilterItems()`、`stf-render.ts` 跳过离屏节点补写；修复 `site-tag-filter-plugin.ts` 监听 `jhs:missav-saved-index` 事件名不一致问题。
- **测试**：`tests/missav-saved-list.test.ts` 新增 120 条仅渲染首屏 20 条 DOM 时，标签/状态筛选栏仍读到全量 120/60/2 计数并即时重排瀑布流为 60 条的回归用例。
- [变更记录](docs/changes/08-ui-redesign/21-missav-saved-list-full-dataset-filter-index.md)

---

## v2.24.1

**本地「MissAV 收藏清单」切换至免登录轻量宿主路径 `/about?handleMissavSaved=1`**

- **消除登录拦截**：原借用的 `/search_advanced?handleMissavSaved=1` 在未登录时会被 JavDB 服务端直接返回 `HTTP 401`（无页面骨架，脚本无法接管）。经实测 `/about?handleMissavSaved=1` 免登录返回 `HTTP 200`（仅 `34.9KB`，无图无卡，自带完整导航栏与 `section.section > div.container`），现将宿主路径切换至该路由。
- **精确匹配与旧书签兼容**：`src/platform/runtime/page-context.ts` 新增 `MISSAV_SAVED_LIST_PATH = '/about'` 并精确匹配 `?handleMissavSaved=1`（不影响普通 `/about`）；`JavdbMissavSavedPlugin` 若在已登录态遇旧书签 `/search_advanced?handleMissavSaved=1`，自动 `location.replace('/about?handleMissavSaved=1')`。
- **文档与测试**：同步 `missav-saved-list.tsx`、`missav-saved-list-page.ts`、`plugin-catalog.md` 与 `tests/missav-saved-list.test.ts`。
- [变更记录](docs/changes/08-ui-redesign/20-missav-saved-list-public-host-route.md)

---

## v2.24.0

**「MissAV 收藏清单」升级为无分页虚拟懒加载瀑布流、恢复慢速随机自动补查并加固跨标签页限流保护**

- **无分页虚拟懒加载瀑布流**：`src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts` 与 `src/components/car-status-sync/missav-saved-list.tsx` 移除分页栏，改为全量元数据驻留内存、按视口窗口（含上下 overscan 2 行）增量挂载/回收卡片 DOM（`paddingTop`/`paddingBottom` 撑开真实滚动高度，未入屏条目不渲染 DOM，已挂载节点复用不重载图片）；`javdb-missav-saved.css` 为挂载卡片增加 `content-visibility: auto` 与瀑布流状态条样式。
- **恢复自动补查（保留慢速随机防封号策略）**：`start()` 与 `updateIndex()` 恢复自动启动串行补查（视口内未缓存条目优先），继续严格执行单次随机 **`8–15s`** 间隔、滚动配额 **`6 次/分`** 与 **`40 次/时`**、429 单次长退避与连续 2 次停机冷却 10 分钟；工具栏「刷新可见」仅刷新当前视口窗口缓存。
- **跨标签页并发限流加固**：`runSerial` 抽离 `awaitCrossTabGates()`，等待结束后复查 `localStorage` 中可能被其他标签页更新的 `MSL_COOLDOWN_UNTIL_KEY`、`computeQuotaState` 与 `MSL_NEXT_LAUNCH_AT_KEY`，且仅在冷却确已到期时清零，避免双开标签页抹掉冷却或突破限流。
- **测试**：更新 `tests/missav-saved-list.test.ts` 覆盖无分页虚拟窗口懒挂载、屏外节点不进 DOM、滚动切换回收、自动开跑慢速随机补查与跨标签冷却不误清零。
- [变更记录](docs/changes/08-ui-redesign/19-missav-saved-list-virtual-waterfall.md)

---

## v2.23.3

**大幅收紧「MissAV 收藏清单」请求频次：取消波浪连发与自动开跑，改为随机慢速间隔 + 滚动配额**

- **打开页面零自动请求**：`src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts` 在 `start()` 与 `updateIndex()` 改为 `rebuildPageView(false)`，打开「MissAV 收藏」只渲染已缓存影片；只有用户显式点击「开始补查」才发起查询。
- **取消「请求一波歇一波」**：移除 `batchSize` / `batchPauseMs` 批间休息模式，改为每一条请求之间独立均匀随机间隔（默认 **`8–15s`**，平均约 5 次/分钟），并将 `nextLaunchAt` 持久化至 `localStorage`（`jhs_msl_next_launch_at`），跨刷新/跨翻页依然等待剩余间隔。
- **滚动时间窗硬配额**：`missav-saved-list-rate-limit.ts` 新增 `jhs_msl_request_log`，默认近 1 分钟 ≤ **`6` 次**（达上限自动等窗口滑过）、近 1 小时 ≤ **`40` 次**（达上限立即停机保护账号）。
- **更保守的 429 停机保护**：`429`/`503` 默认仅自动重试 **1 次**（`60s + 0~30s` 随机退避，间隔按 `×1.8` 升档、最高 `30–60s`）；连续 **2 次**触发限流即停机并进入 **`10 分钟`** 冷却保护（`MSL_STOP_COOLDOWN_MS`）。
- **UI 透明化**：`missav-saved-list.tsx` 展示 `串行 · 随机 8–15s · 近1分 X/6 · 近1时 Y/40`，并明确提示未自动发请求。
- **测试**：更新 `tests/missav-saved-list.test.ts` 覆盖打开页零自动请求、每条随机间隔与跨刷新持久 `nextLaunchAt`、每小时硬配额停机、保守 429 单次重试与 2 次停机冷却。
- [变更记录](docs/changes/08-ui-redesign/18-missav-saved-list-smooth-random-rate-limit.md)

---

## v2.23.2

**「MissAV 收藏卡片缓存」改为随浏览实时收集、接入持久数据备份与设置中心缓存管理**

- **接入统一持久数据备份**：`src/platform/storage/persistent-data-store-core.ts` 新增懒加载命名空间 `missavSavedJavdb`（兼容键 `jhs_missav_saved_javdb_cache`），自动随 WebDAV / Git / 本地 JSON 备份与恢复；`src/platform/storage/backup-extra-storage.ts` 同步登记兼容键。
- **实时收集与一次性旧库迁移**：`src/plugins/car-status-sync/javdb-saved/missav-saved-list-cache.ts` 从独立 IDB `JAV-JHS-MissavSavedCache` 迁入 `missavSavedJavdb`（首次读取自动无损迁入并删除旧库）；新增 `harvestMissavSavedCardsFromDom()` 与 `harvestMissavSavedDetailFromDom()`，浏览任意 JavDB 列表/首页/搜索/榜单/推荐/详情页时自动收集命中的 MissAV 收藏番号元数据（内存签名去重、批量懒查比对、`miss→hit` 自动升级、详情不覆盖更完整列表字段）。
- **剥离扩展注入污染**：`missav-saved-list-search.ts` 导出 `parseMovieItem()`，采集标题与标签时自动排除复制按钮、`status-tag`、`.jhs-javdb-missav-inline-tag` 与 `.jhs-status-tags`。
- **接入设置页「缓存管理」**：`src/plugins/setting-plugin.tsx` 与 `src/plugins/setting/cache-management.ts` 新增「MissAV 收藏卡片缓存」（支持统计条目与体积、查看 JSON、导出与清理）。
- **测试**：`tests/missav-saved-list.test.ts` 新增备份清单/设置缓存统计、实时采集去重升级与详情页不覆写完整列表字段回归用例。
- [变更记录](docs/changes/08-ui-redesign/17-missav-saved-continuous-cache-and-backup.md)

---

## v2.23.1

**加固本地「MissAV 收藏清单」限流保护与自动重试机制，防止触发 HTTP 429 与风控**

- **消除隐藏快重试**：`src/plugins/car-status-sync/javdb-saved/missav-saved-list-search.ts` 改为单次同源 `fetch`（支持 `AbortSignal`），不再复用 `fetchJavdbPageHtml` 内置 400ms/800ms 3 次快重试；新增 `parseRetryAfterMs()`（兼容秒数与 HTTP 日期），将 `429`/`503` 单独判为 `rate-limited`，将 `403`/`401`/`cf-mitigated`/CF 挑战/登录页/未识别 HTML 判为硬拦截 `blocked`（零自动重试）。
- **严格串行 + 抖动 + 批间休息 + 自适应降速**：`src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts` 并发上限从 `2` 降至 `1`（严格串行），基础间隔从 `600ms` 升至 `1800ms + 0~700ms` 随机抖动；每 10 次请求强制批间休息 `6~8s`；命中 `429`/`503` 后间隔按 `×1.5` 升档（上限 `8s`），连续成功 10 次才按 `×0.85` 缓慢恢复。
- **自动退避重试与账号保护停机**：无 `Retry-After` 时按 `15s → 30s → 60s`（加抖动）倒计时自动重试；服务端 `Retry-After` 超过 `180s` 或连续 4 次限流零成功则自动暂停；瞬时网络/5xx 最多自动重试 2 次（`4s → 10s`）。冷却截止时间与当前间隔持久化于 `localStorage`（`jhs_msl_cooldown_until` / `jhs_msl_gap_ms`），刷新页面也继续遵守冷却。
- **状态可见性**：`src/components/car-status-sync/missav-saved-list.tsx` 与 `javdb-missav-saved.css` 新增实时倒计时提示条与 `串行 · 间隔 X.Xs` 指示。
- **测试**：扩充 `tests/missav-saved-list.test.ts` 覆盖单次 `fetch`、`Retry-After`、自动重试成功与降速、连续 429 自动暂停、超长 `Retry-After` 暂停、硬拦截零重试、严格串行并发 1、批间休息与冷却倒计时中止。
- [变更记录](docs/changes/08-ui-redesign/16-missav-saved-list-rate-limit-and-retry.md)

---

## v2.23.0

**新增本地「MissAV 收藏清单」虚拟列表页（仅本地，不写入 JavDB 服务端）**

- **接口探测结论**：`jdforrepam.com` 的 `/api/v2/search` 与 `/api/v2/movies/search` 均存在但未带 App JWT 返回 `JWTVerificationError`（其余 `/v1/search` 等返回 404）；网页同源 `/search?q=<番号>&f=all` 免 App 登录直返 HTTP 200 与标准卡片 HTML，故一期采用同源网页搜索通道。
- **跨站分页顺序透传**：`missav-saved-db.ts`、`missav-saved-sync.ts`、`missav-saved-protocol.ts` 新增可选 `order` 字段（按页码升序 + 页内 DOM 顺序展平，避免并发乱序；兼容旧版无 `order` 快照按字典序兜底）。
- **精确路由放行与同步建容器**：`src/platform/runtime/page-context.ts` 新增 `isMissavSavedListPath()`，仅精确放行 `/search_advanced?handleMissavSaved=1` 为 `list` 语境（不影响 Top250 / 热播）；`src/bootstrap/boot.ts` 在并发启动列表插件前同步挂载宿主骨架。
- **本地反查、独立缓存与虚拟列表页**：新增 `missav-saved-list-search.ts`（精确番号匹配、多版本偏好中字、403/429/503/CF/登录熔断）、`missav-saved-list-cache.ts`（独立 IDB `JAV-JHS-MissavSavedCache`，命中 30 天 / 未命中 24 小时，隔离 `vlt_inventory` 与备份）、`missav-saved-list-page.ts`（40 条/页、并发 2、间隔 600ms、占位卡隔离、单条重试/重试未命中/刷新本页/清空缓存）与 `src/components/car-status-sync/missav-saved-list.tsx`。
- **顶栏入口**：`JavdbMissavSavedPlugin` 改为全站运行（`pageTypes = []`），在 JavDB 主导航注入「MissAV 收藏」入口；`src/platform/site/selectors.ts` 补入 `listScoreStars` 选择器；`src/styles/car-status-sync/javdb-missav-saved.css` 补充明暗双主题样式。
- **测试**：新增 `tests/missav-saved-list.test.ts`，补充 `tests/missav-saved-bridge.test.ts`、`tests/missav-vlt-and-saved.test.ts` 顺序与乱序回归用例，同步 `tests/javdb-missav-saved.test.ts` 的 `pageTypes` 断言。
- [变更记录](docs/changes/08-ui-redesign/15-missav-saved-local-list-page.md)

---

## v2.22.15

**MissAV 收藏全量同步改为默认严格串行，并补全 403 / 安全校验页码提示**

- `src/plugins/car-status-sync/missav-saved-sync.ts`：默认并发上限从 `2` 降至 `1`（严格串行），相邻请求启动间隔与串行兜底节流从 `350ms` 升至 `1000ms`，限流退避基数从 `1500ms` 升至 `2000ms`（间隔下限 `1500ms`）；HTTP 报错附带具体页码（如 `第 12 页请求收藏页失败（HTTP 403）`），检测到 `cf-mitigated` 响应头时明确提示触发站点安全校验且不重试、不绕过、不清空本地库。
- `src/plugins/car-status-sync/missav-status-tag-plugin.ts`：同步进度 Toast 超时从 `120s` 放宽至 `300s`，覆盖严格串行抓取多页场景。
- `tests/missav-vlt-and-saved.test.ts`：原 12 页测试改为断言默认峰值并发严格为 `1`，并新增 `403` + `cf-mitigated` 报错带页码且不重试的回归用例。
- [变更记录](docs/changes/08-ui-redesign/14-missav-saved-sync-strict-serial.md)

---

## v2.22.14

**降低 MissAV 收藏全量同步并发与请求速率，防止触发站点拦截**

- `src/plugins/car-status-sync/missav-saved-sync.ts`：默认并发上限从 `6` 降至 `2`，新增并发池相邻发包最小间隔 `DEFAULT_REQUEST_GAP_MS = 350`（可选参数 `requestGapMs`）消除瞬时突发；遇 `429`/`503` 立即降至串行（`RATE_LIMIT_CONCURRENCY = 1`），拉大发包/串行间隔至 `min(retryDelayMs, 800)` ms，退避基数从 `600ms` 升至 `1500ms`（线性 `1.5s / 3.0s`），串行兜底页间节流从 `60ms` 升至 `350ms`，首页与串行尾页也统一接入 `onRateLimited`。
- `tests/missav-vlt-and-saved.test.ts`：调整原 12 页并发测试上限为 `2`，并新增发包最小间隔与命中 `429` 降为串行收敛 2 条回归用例。
- [变更记录](docs/changes/08-ui-redesign/13-missav-saved-sync-rate-limit.md)

---

## v2.22.13

**收窄「补齐 MissAV 收藏」快捷按钮至收藏页显示**

- `missav-status-filter-plugin.ts`：仅在 `isMissavSavedPage(location.pathname)`（如 `/cn/saved`、`/en/saved`、`/dmNNN/cn/saved`）挂载 `.jhs-missav-sync-saved-btn`，其余列表页与首页不再全局显示；油猴菜单入口不变。
- `tests/missav-status-filter-ui.test.ts` 新增非收藏列表页不渲染快捷按钮的回归断言。
- [变更记录](docs/changes/08-ui-redesign/12-missav-saved-button-only-on-saved-page.md)

---

## v2.22.12

**MissAV 收藏一键补齐入口改为页内快捷按钮（移除 `Alt+Shift+M` 键盘快捷键）**

- `missav-sync-menus.ts` 移除 v2.22.11 引入的 `shortcutHub` 键盘快捷键（`Alt+Shift+M`）与菜单文案后缀，改为监听 `jhs-missav-saved-request-sync` 事件触发单飞 `runManualSavedSync()` 并广播 `jhs-missav-saved-sync-state`（`{ syncing }`）。
- `missav-status-filter-plugin.ts` & `missav-status-filter.css` 在 `.jhs-missav-filter-stack` 底部新增玫瑰色 Nord 快捷按钮 `.jhs-missav-sync-saved-btn`（「补齐 MissAV 收藏」/「同步收藏中…」），`MissAV:` 芯片区保持纯净；空缓存时筛选栈依然保留可见以便随时一键恢复，阻止双击误清筛选，并经 `dev-sandbox` Chrome 实测视觉与状态切换。
- `tests/missav-vlt-and-saved.test.ts` 与 `tests/missav-status-filter-ui.test.ts` 同步更新为快捷按钮事件桥接、防双击误清与同步状态联动回归。
- 同步更新 `docs/architecture/missav-cross-site-flow.md` 并记录变更 [11-missav-saved-sync-quick-button.md](docs/changes/08-ui-redesign/11-missav-saved-sync-quick-button.md)。

---

## v2.22.11

**新增 MissAV 一键补齐收藏缓存快捷键 `Alt+Shift+M`**

- `missav-sync-menus.ts` 复用平台层 `shortcutHub` 注册顶层页面快捷键 `Alt+Shift+M`（`missav-sync-saved`），一键触发 `triggerManualSavedSync()` 抓取全部分页并写入本地 `missav_saved` 与跨站 GM 镜像；输入框/长按重复/输入法组合自动让路，插件卸载（`abort`）时自动卸载监听；油猴菜单同步标注快捷键提示。
- `tests/missav-vlt-and-saved.test.ts` 新增 2 条回归用例（无键位冲突、触发/输入框放行/卸载失效）。
- [变更记录](docs/changes/08-ui-redesign/10-missav-saved-sync-shortcut.md)

---

## v2.22.10

**MissAV 收藏防误清库加固、跨域名镜像保护与折叠组主卡纠偏**

- 新增 `missav-saved-parse.ts` 拆出收藏页纯 DOM 解析（`missav-saved-sync.ts` 709→656 行）：复用 `extractMissavCardSlug` / `missavSlugToCarNum`（防非 slug 首 `a[alt]` 漏采并保留完整 FC2 番号），归一化 `/dmNNN` 随机路径前缀，支持 `aria-label` 与 `page = current + 1` 的 SVG 无文案下一页链接。
- `reconcileCurrentSavedPage()` 被动浏览收藏页改为仅增量 `upsertMissavSaved`（不再触发破坏性 `replaceMissavSaved`），并捕获写库异常避免未处理 rejection；`syncAllMissavSavedPages()` 增加空第 1 页（本地非空时）、并发非末页 0 卡片与串行中间空页保护，中止且不覆盖旧库。
- `missav-saved-protocol.ts` 新增可选 `sourceOrigin` 与 `flushScheduledMissavSavedPublish()`：跨域名或未全量同步且条数更少的本地库不覆盖共享 GM 大快照；修复本源删空最后一条收藏后 `onlyIfMissingOrStale` 跳过补发空快照的死角；`writeGmValue` 失败记录告警；`observeDetailSaveButton` 写库错误告警、断连自动重绑并在卸载前冲刷待发防抖。
- `missav-sync-menus.ts`「诊断：跨站同步消费侧」补充 `origin`、`missav_saved` 条数/元数据与 `jhs_missav_saved_data` 快照摘要。
- `missav-card-group-plan.ts` 针对 MissAV 站方全量错标红底「中文字幕」（如 `JUQ-963` 实测）的同组卡片改为依据精确 `slug` 后缀排序与展示文案，防止普通版抢占主卡。
- 回归测试：`tests/missav-vlt-and-saved.test.ts`、`tests/missav-saved-bridge.test.ts`、`tests/missav-card-group.test.ts` 新增 15 条用例。
- [变更记录](docs/changes/08-ui-redesign/09-missav-saved-wipeout-guard-and-variant-priority.md)

---

## v2.22.9

**JavDB 卡片标签展示与折叠优先级调整（`MissAV > 中文 > 含磁链 > 其它`）**

- `lp-card-tags.ts` 新增 `getTagDisplayPriority` / `sortTagsByPriority`，通过 flex `order` 在卡片与 `#jhs-tags-popover` 浮层统一按 `MissAV` → 中文/中字/字幕（含「含中字磁鏈」，排除「無字幕/无中字」）→ 含磁链/含磁鏈/含LTX磁鏈（排除「无磁链/無磁鏈」）→ 其它稳定排序（不改原生 DOM 顺序，不污染筛选采集）。
- 同步将 `javdb-missav-saved.css`、`lp-card.css`、`lp-card-tags.css` 中 `.jhs-javdb-missav-inline-tag` 的 `order: 99` 改为 `order: 0`；`MissAV` 可见时 `+N` 不再重复显示玫瑰提示色。
- [变更记录](docs/changes/10-card-redesign/35-card-tag-priority-order.md)

---

## v2.22.8

**JavDB 卡片番号右侧标签区：动态宽度分配与 `+N` 溢出折叠**

- 新增 `lp-card-tags.ts` 与 `lp-card-tags.css`（保持同行不增高）：用 CSS 变量 `--jhs-strong-max-w` / `--jhs-tags-max-w` 替代固定 `42%/58%` 切分，三阶段批处理避免布局抖动，并将折叠后的未用余量回补给番号上限（768px 窄卡与 236px 卡片均减少误截断）。
- 超出标签通过 `data-jhs-tag-collapsed` 隐藏并收起为 `<button class="jhs-tags-more">+N</button>`（不删除原生 `.tag` DOM、不污染 `SiteTagFilterPlugin` 采集、不改变 `.tags.has-addons` 的 `position: static` 批量勾选框包含块）；含折叠 `MissAV` 标签时显示玫瑰提示态。
- 全页懒挂载单例浮层 `#jhs-tags-popover`（悬停 / 点击固定 / 键盘 `focus-visible`、`Escape` 与外部关闭、视口边界自动翻转、浮层内 `MissAV` 点击转发原捕获阶段处理器）。
- `lp-card.css` 微调标签间距（`3px`）、内边距（`0 4px`）与「无标签」占位防换行（`white-space: nowrap; flex-shrink: 0`）。
- 新增 `tests/lp-card-tags.test.ts`（8 用例）。
- [变更记录](docs/changes/10-card-redesign/34-card-inline-tag-collapse.md)

---

## v2.22.7

**满员清单禁用常量/正则修正与清单阅读进度 IDB 备份统一**

- `modal-list-disabler-plugin`：删除误导命名 `TARGET_LIST_ID = 501`，直接复用 `@kernel/list-merge` 的 `LIST_FULL_THRESHOLD`；改用 `span.textContent` 配合尾部锚定正则 `/\((\d+)\)\s*$/` 且判定 `count >= LIST_FULL_THRESHOLD`（避免清单名含 `(2024)` 等数字误匹配），修正注释与日志文案。
- `storage-manager` 新增 `getAppData`/`setAppData`，`list-reading-status/lrs-storage` 移除无版本号 `openJhsDB()` 统一复用 `JAV-JHS`/`appData` 唯一 `localforage` 连接（与 `exportData()` 存储格式完全兼容）；异常改为 `clog.warn` 记录；修复 `restoreFromIndexedDB()` 在缺 `readingStatus` 时跳过恢复 `ratings`/`lastUris` 的缺陷。
- 新增 `tests/modal-list-disabler.test.ts` 与 `tests/lrs-storage-backup.test.ts`（共 4 用例）。
- [变更记录](docs/changes/04-refactor-cleanup/18-modal-list-disabler-and-lrs-idb-backup.md)

---

## v2.22.6

**统一跨标签通道、选择器迁移、备份补齐与薄转发规整**

- 死项与旧 API 清理：删除 `feature-flags.ts` 4 个死开关、`wantWatchBatchImport` 旧递归路径（并跨页复用 `getCarList()`）、`window.isFc2Page`、`jhs_sortMethod`/`sortItems()`、`setCarListChangeCallback`（迁移至 `addCarListChangeListener` 并补 `destroy()` 退订）；合并 `util-dom.insertStyle` 与 `style-block.styleBlockHtml` 至 `style-injector.injectCss`。
- 删除 JavDB 独立第五栏筛选 UI（`javdb-missav-saved-filter.ts` 与 `.jhs-missav-saved-filter-*` 样式/组件，保留 MissAV 站内 `.missav-saved-filter-*` 及 `MISSAV_SAVED_INDEX_EVENT`）。
- 统一跨标签通知总线：将 `channel-refresh` 并入 `storageRevision`（`kind: 'revision' | 'refresh'`），移除重复 `cleanCache_*`/`clean_cacheSettingObj` 广播；`saveSetting()` 立即清同标签 `cacheSettingObj`，`window.refresh()` 转发至 `storageRevision.notifyRefresh()`。
- 备份缺口补齐：在 `LEGACY_KEY_NAMESPACES` 补入 `jhs_external_visit: 'externalVisit'`，在 `BACKUP_LOCAL_STORAGE_KEYS`/`BACKUP_GM_KEYS` 补齐 `jhs_external_visit`、`jhs_tag_expand`、`jhs_img_cdn_index`、`jhs_filter_bar_order_v1`、`jhs_filter_shell_expanded_v1`、`jhs_missav_card_group_enabled` 并移除 `jhs_sortMethod`。
- 选择器总表收口与薄转发规整：补充 8 个原生选择器键、合并 3 组重复字面量（保留全部旧键与未引用键并标注状态），迁移 30+ 插件裸选择器（棘轮基线 `76 文件 / 226 字面量` → `46 文件 / 113 字面量`），规整消除 33 个仅内部自我转发的薄包装方法（产物体积 `2,298.22` → `2,285.85 kB`，649 modules）。
- [变更记录](docs/changes/04-refactor-cleanup/17-batch5-cleanup-unified-bus-and-selectors.md)

---

## v2.22.5

**P1/P2 解耦、缺陷修复与轮询消除**

- 解耦并修复 P1 缺陷与性能硬伤：`osp-preload` 直接返回 `'success' | 'failed'` 不再回读 DOM 徽标；`missav-quick-copy` 补播放页守卫与 `TaskSupervisor`/`destroy()`；`rating-display` 的 `loadAll()` 限定已看卡片并补 `destroy()`、`RatingCache.load()` 仅迁移时回写 IDB 并新增 `delete()`；`lp-translate` 缓存命中补 `carNum` 且 `writeQueue` 真串行；`blacklist-car-list-ops` 消除二次深拷贝。
- 消除跨插件轮询与冗余往返：`#otherSiteBox`（关闭外站按钮即刻挂载）与 `#miniHistoryBtn` 改为自定义事件通知；`missav-auto-page` 改 `await inFlightFetch`、`hit-show` 改 `focus` 事件并外提缓存读取；`ReviewItem` 文本节点直转 `<ReviewLinkContent />` 消除 `DOMParser` 双重往返，并修复 `Review`/`Related` 翻页 `finally` 闪烁；`fav-sync-bind` 改用只读 `hydrateSession()`；`backup-crypto` 消除 V2 备份二次 `JSON.parse`；`jsx-to-string` 删除重复 `renderChildren`。
- 去重复与稳定性收口：`stf-ui` 合并为单次 DOM 遍历、`ap-cross-sort` 预采集排序数组、抽出 `parseSiteSearchResult()`、`lp-batch-actions` 去重复校验、`dpb-menu` 布尔状态驱动、`lrs-toolbar` 去首屏双倍刷新、`lrs-render` 同步更新 `uriLink` 文案、`visit-history` 去重复 `refreshHistory()`、`page-sort` 补 `destroy()`、`lr-data` 日志合规、`missav-card-group` 去不可达死分支。
- [变更记录](docs/changes/04-refactor-cleanup/16-batch2-4-decoupling-and-bugfixes.md)

---

## v2.22.4

**第一批零耦合死代码与冗余中间过程清理**

- 经全仓交叉检索确认零耦合后，删除 2 个零引用文件（`diagnostics-wrapper.tsx`、`movie-list-wrapper.tsx`）、从未注册的 `Beyond60Plugin` 死路径、20+ 处零调用方法/字段/调试残留（含 `'MGT-140'` 硬编码查询）与 8 个样式表中的死 CSS（产物体积 2,312.09 → 2,297.91 kB）。
- 消除多处非必要中间过程与隐患：`filter-shell-state` 停止构建零读取 `activeChips`、`gfriends` 释放 `cachedFiletreeRaw`、`op-sync-records` 仅严格模式序列化、`storage-manager` 去除重复跨标签广播、`setting-plugin` 静态横图样式并入 `initCss()`、`javdb-sync-api` 合并 CSRF POST 模板、修复 `logger.ts` `reason == null` 空引用崩点与 `favorite-actresses-plugin` 空数组恒真守卫、`history-batch-ops` 改浅拷贝、`auto-page` 去除循环内无效全表 DOM 查询并按实例回收预览监听。
- 盘根错节的有耦合项（DOM 轮询、`osp-preload` 徽标反读、`review`/`related` 合并、`channel-refresh` 双通道、`selectors.ts` 53 个零引用键等）未擅自改动，已按解耦前置条件落盘路线图。
- [变更记录](docs/changes/04-refactor-cleanup/15-batch1-decoupled-dead-code-cleanup.md)

---

## v2.22.3

**优化快捷键抢占优先级与「加载全部」按钮原生挂载**

- 快捷键改 `run-at: document-start` 并在 `main.tsx` 顶层最先导入 `early-shortcuts.ts`，提前抢占 `window`/`unsafeWindow` 捕获位（主体 DOM 启动延迟至 `DOMContentLoaded`，已加载页面同步执行）。
- `shortcutHub` 代理沙箱与主世界 `EventTarget.prototype.addEventListener` / `removeEventListener`（仅 `window`/`document` 的 `keydown`/`keyup`），短路已消费事件并保持 `removeEventListener` / `once` / `EventListenerObject` 透明；新增 O(1) 预编译索引、`keydown`/`keyup` 配对拦截（绝不触碰 `Escape`，失焦清空）与 Shadow DOM `composedPath()[0]` 目标解析。
- 共享 `ensureSideBarContainer` 下沉至 `src/platform/site/list-mount.ts`；「加载全部」按钮直接挂载进 `.jhs-lp-batch-side`（首页排在「每周推荐」后），删除左下角浮层、轮询停靠定时器、`.is-docked` 双轨样式与覆盖排序的 `order: -1`，同步修正设置提示文案「右下角」→「左侧栏」。
- [变更记录](docs/changes/07-architecture-v2/07-shortcut-hook-priority-and-load-all-mount.md)

---

## v2.22.2

**JavDB 视频详情页新增 MissAV 收藏状态行**

- 在详情页信息栏 `.movie-panel-info` 的评价按钮区（`想看/看過`）上方挂载原生 `.panel-block` 行，展示当前影片的 MissAV 原生收藏状态（独立于 `#otherSiteBox`，不受外站按钮开关与探测结果色影响）。
- 无同步快照时不渲染行（避免误报未收藏）；快照就绪未收藏时显示静默 `未收藏`。
- 单个已收藏变体渲染单枚直达链接（`♥ 已收藏 ↗` 或 `♥ 已收藏 | 变体 ↗`）；多个已收藏变体渲染 `♥ 已收藏 | ×N` 汇总徽标及按优先级（中文字幕 > 蓝标变体 > 其他 > 原版）排列的各变体独立直达链接。
- 订阅跨站 GM 快照变更实时刷新，兼容亮/暗双主题与 zh-TW / zh-CN / en 三语言详情页番号提取。
- [变更记录](docs/changes/10-card-redesign/33-javdb-detail-missav-saved-row.md)

---

## v2.22.1

**MissAV 视频流折叠组支持聚合显示 MissAV 收藏状态**

- 同番号卡片折叠时，若组内存在 MissAV 已收藏视频，暴露主卡底部直接展示收藏状态；多个视频已收藏时附带计数（`×2` / `×3` 等）。
- 当暴露主卡自身未收藏、仅折叠成员已收藏时，收藏徽标切换为虚线模式（虚线边框 + 近透明底 + 空心心形），可与主卡本人已收藏的实心徽标直接区分（单收藏与多收藏 `×N` 均适用）。
- 展开单组或全局展开后移除聚合徽标，各卡片还原自身原生收藏状态与空态 `—`；不改写 `data-missav-saved`，不影响「MissAV: 已收藏」筛选口径。
- 筛选隐藏组内成员或主卡、或异步更新收藏属性时，自动重算聚合计数与虚线态。
- [变更记录](docs/changes/10-card-redesign/32-missav-group-saved-badge.md)

---

## v2.22.0

**批量任务新增「修复评价未确认」一键处理**

- 设置 → 同步与诊断 → 批量任务新增「修复评价未确认」：自动取消卡住的评价同步记录、跳过未确认评价、解除暂停并重置退避；已无剩余操作的任务直接完成，其余任务自动继续清单，本地评价状态保留。
- 修复仅针对存在「评价尚未确认」或失败评价记录的任务，不误伤仅清单失败的任务，也保留已确认的评价成功回执。
- [变更记录](docs/changes/12-batch-lists/10-batch-task-repair.md)

---

## v2.21.1

**批量评价与清单执行加固：升级兼容与运行中安全放弃**

- 旧版 v1/v2/v3 任务日志无缝迁移：旧任务顶层完成态与逐项评价不一致时按逐项事实保留待办，旧 v3 缺少待办映射仍可自动恢复。
- 运行中放弃任务同步写入暂停标记与修订号，在途请求确认后停止后续操作；旧版本标签也会将其视为已暂停。
- 旧版单键快照与 v3 索引并存时按暂停修订与逐项终态合并，并在执行前落盘收敛；保留新任务与已完成/已放弃状态，同时间戳的旧页暂停、恢复与替代不丢失。
- 自动/手动恢复先按索引、待办映射、暂停映射与元数据筛选候选，再按需加载视频分片；窗口入口使用轻量待办判断。
- worker 或发布意图异常退出时写回退避，避免被 30 秒自动恢复反复拉起。
- 跳过已替代视频的无效分片读取，失败汇总排除已放弃任务。
- [变更记录](docs/changes/12-batch-lists/09-execution-upgrade-compat.md)

---

## v2.21.0

**设置新增「批量任务」页，可直接查看并处理恢复任务**

- 设置 → 同步与诊断新增「批量任务」：列出待恢复、失败、已暂停、已完成、已放弃任务及失败原因，不必等待自动恢复弹窗。
- 支持刷新、暂停/恢复自动恢复、仅放弃带失败原因的任务；不影响同窗或其他可恢复任务。
- [变更记录](docs/changes/12-batch-lists/08-batch-tasks-settings-panel.md)

---

## v2.20.15

**批量失败结果展示具体原因，放弃范围限定为失败任务**

- 结果窗列出失败视频与错误原因（最多前三条，其余显示数量），便于区分永久业务拒绝和临时失败。
- 「放弃任务」只针对本轮失败的 `failedJobIds`，不会把同窗其他仍可恢复的任务一起停掉。
- [变更记录](docs/changes/12-batch-lists/07-batch-failure-details.md)

---

## v2.20.14

**批量任务可单独放弃，不再为持续失败的任务反复弹窗**

- 结果窗新增「放弃任务」：只撤销当前未完成任务的恢复资格，保留逐项回执；其他任务仍会继续自动恢复。
- 「暂停自动恢复」仍保留原语义：暂停当前任务并允许手动继续。

---

## v2.20.13

**批量结算时区分任务结果与待办标记保存失败**

- 评价与清单已逐项确认后，即使最后的待办标记未保存，仍显示真实成功数并提示存储异常，不再引导重复提交。
- [变更记录](docs/changes/12-batch-lists/05-batch-settlement-warning.md)

---

## v2.20.12

**批量「评价与清单」不再跨页抢占或重复提示未完成**

- 进度只在执行页显示。新开页面、切换标签、后台停留或最小化不会接管仍有窗口的批次；意外关页后，只续做未确认项。
- 已完成批次退出待办，旧快照不再触发恢复；部分失败从本轮结束后再计重试间隔，手动暂停仍须明确继续。
- [变更记录](docs/changes/12-batch-lists/04-batch-owner-and-settlement.md)

---

## v2.20.11

**卡片底部信息行精修：评分 12px 左对齐 + 轻量双行徽章 + 固定 88px 时间列**

- 背景：左侧两行仍有首行缩进/间距松散问题；右侧双行徽章上下全粗、过高过重，左右视觉高度失衡
- `src/styles/list-page/lp-card.css`：Row 3 基准高度收紧至 `minmax(44px, auto)`；`.score` 改为 12px/400/行高 1.2，`.value` 两行间距 2px；对 `.value`、`.score-stars` 及其子元素强制 `margin-left/padding-left/text-indent: 0`；右侧 `.meta` 固定列宽 `88px`（全宽度不收缩），`padding: 0 4px 8px`，字号 12px，flex 双居中
- `src/plugins/list-page/lp-publish-date.ts`：`trimScoreWhitespace` 对评分文本首尾去空白（含 NBSP），保留星级节点，幂等
- `src/styles/list-page/lp-publish-date.css`：徽章减重——`padding: 3px 8px`、圆角 6px、行距 1px、行高 1.15；上行 11px/600 + 5px 色点（间距 4px），下行 10px/400 等宽数字且降低色度/提高明度；浅底 `L 97% C 0.03`、描边 `L 84% C 0.07 / 65%`（暗色 `L 34% C 0.06 / 45%`、描边 `L 68% C 0.09 / 55%`）；窄卡仅收紧评分字号，时间列保持 88px
- 验证：定向 8 文件 70 用例通过；`bun run build` 648 modules / 2,261.92 kB（gzip 556.69 kB），`@version 2.20.11`；ESLint/Stylelint/结构/架构/选择器/版本/文档门禁通过；Chromium dev-sandbox 实测：评分文字与星级左缘偏差 0px、leading=0；桌面徽章 73.6×33.1、信息行高 44px、水平中轴偏差 0.01px；全宽度时间列均 88px；亮/暗主题最低对比度 7.05/6.02 与 10.03/8.41
- 变更记录 `docs/changes/10-card-redesign/31-card-bottom-row-refinement.md`

---

## v2.20.10

**修复评分文字前导空白导致与星级左缘不齐**

- 背景：真实站点 `.score > .value` 的文本节点以 `&nbsp; ` 开头，v2.20.9 的 Range 测量包含前导空白；可见首字实际比星级行右缩进约 5px，不符合「严格居左」
- `src/plugins/list-page/lp-publish-date.ts`：新增 `trimScoreLeadingWhitespace`，在 `updatePublishDate` 处理每张卡片时清理 `.score > .value` 文本节点前导空白（`/^[\s\u00a0]+/`），保留 `.score-stars` 与评分文本；幂等，对过去/未来/无效日期卡片统一生效
- 测试：`tests/lp-publish-date-tone.test.ts` 新增评分前导 NBSP/空白清理回归；定向 8 文件 70 用例通过
- 验证：`bun run build` 648 modules / 2,261.95 kB（gzip 556.67 kB），`@version 2.20.10`；ESLint/Stylelint/结构/架构/选择器/版本/文档门禁通过；Chromium dev-sandbox 真实星级结构（`.score-stars` + `&nbsp; `）实测：文本节点 `leading=0`，可见文字 Range 左缘与星级左缘偏差 `0px`（1440 单行 / 680 两行 / 590 三行，各行均对齐，无溢出）
- 变更记录 `docs/changes/10-card-redesign/30-score-leading-space-alignment.md`

---

## v2.20.9

**卡片底部信息行重排：左评分双行 + 右时间双行徽章居中**

- 背景：右侧单行日期胶囊过宽，压缩左侧评分导致「分值与评价人数」被截断；过去日期纯文本与未来徽章高度/中轴不一致
- `src/styles/list-page/lp-card.css`：Row 3 固定基准高度 `minmax(46px, auto)`；左侧 `.score` 改为两行居左（`.value` 纵向 flex，星级行 + 分值人数行间距 2px），去掉 `overflow: hidden` / 省略号，允许窄卡完整换行；右侧 `.meta` 固定列宽 100px（窄卡 96/86/80px）并 `flex` 水平垂直居中，禁止被压缩；底部保留 8px 内边距与分割线
- `src/plugins/list-page/lp-publish-date.ts` + `src/styles/list-page/lp-publish-date.css`：未来日期徽章改为 6px 小圆角双行结构，上行 12px 色点（6px）+ 倒计时，下行 11px 等宽数字完整日期并压低明度；沿用 OKLCH 9 天逐日渐变、浅底与 1px 细描边；过去/无效日期保持纯文本默认灰蓝并在同一中轴居中；倒计时仍由 CSS `attr()` 渲染，`.meta.textContent` 仍为原始日期；兼容旧版单行徽标迁移，防重复包裹/多层嵌套
- 响应式：`<220px` 评分 11px / 时间列 96px；`<190px` 评分 10.5px / 时间列 86px；`<160px` 时间列 80px 且星级可换行，评分文本绝不截断
- 测试：`tests/lp-publish-date-tone.test.ts` 新增旧版徽标迁移与多层嵌套断言，定向 8 文件 69 用例通过；`bun run build` 648 modules / 2,261.43 kB（gzip 556.52 kB），`@version 2.20.9`；ESLint/Stylelint/结构/架构/选择器/版本/文档门禁通过；Chromium dev-sandbox 实测：桌面 1440 评分单行无截断、徽章 79.9×34.6、列宽 100、水平中轴偏差 0、信息行高统一 46px；768–680 评分自动 2 行且无省略号；590 极窄卡星级换行不越界；明暗主题最低文字对比度 8.48/8.08，倒计时 6.27/9.57
- 变更记录 `docs/changes/10-card-redesign/29-card-bottom-row-two-line-layout.md`

---

## v2.20.8

**修复首页列表晚于 document-idle 挂载时发布日期高亮不生效**

- 背景：`initPublishDates` 此前只遍历初始化时已有的 `.movie-list`；JavDB 首页列表若晚于 `document-idle` 出现，不会绑定观察器，新日期高亮在次日零点前都不显示
- `src/plugins/list-page/lp-publish-date.ts`：初始化时若已有主列表则逐个绑定；无列表时用 `TaskSupervisor` 在 `document.body` 上临时观察 `childList + subtree`，发现 `.movie-list`（直接添加或位于新增包裹容器内）后立即处理存量卡片、绑定列表级新增卡片观察器，并断开临时挂载观察器；`destroy` 时由 supervisor 统一清理
- 测试：`tests/lp-publish-date-tone.test.ts` 新增 2 条回归（空页初始化→挂载带卡列表→追加新卡、晚到列表位于新增包裹容器内）；定向 8 文件 68 用例通过
- 验证：`bun run build` 648 modules / 2,258.63 kB（gzip 556.30 kB），产物 `@version 2.20.8`；lint / stylelint / 结构 / 架构 / 选择器 / 版本 / 文档门禁通过；Chromium dev-sandbox 延迟挂载夹具实测：初始 0 卡，700ms 后挂载 8 卡即显示 7 枚胶囊（过去日期保持默认），再追加 +7 天卡片即时显示 `tone=7` 与 `+7天`，控制台无错误
- 变更记录 `docs/changes/10-card-redesign/28-card-publish-date-async-list.md`

---

## v2.20.7

**视频流发布日期增加逐日色点和倒计时**

- 今天及未来的日期改为单行浅底胶囊，左侧色点从今天的绿、4 天后的黄，逐日过渡到 8 天后的红。8 天及以后颜色不再变化，右侧仍显示实际天数，如「+30天」。
- 过去及无效日期保留原样。首页、列表和每周推荐支持明暗主题；翻页新卡即时显示，跨过本地零点自动更新。日期原文不变，不影响按时间排序。
- [变更记录](docs/changes/10-card-redesign/27-card-publish-date-countdown.md)

---

## v2.20.6

**发布日期色阶改为加大加粗深色文字（移除胶囊徽标）**

- 背景：v2.20.5 的胶囊徽标被用户反馈设计过度，要求不加胶囊，改用字体变大加粗、颜色更重更显眼
- `src/styles/list-page/lp-publish-date.css`：删除全部 `::before` 胶囊/浅底/描边/`color-mix` 规则；未来日期（带 `data-jhs-publish-tone`）改为 `font-size: 13px`、`font-weight: 700`、`line-height: 1.25`（16.25px，维持 Row 3 高度）；过去/无效日期仍默认灰 11.5px/400
- 色阶加重：亮色 OKLCH 锚点绿 `45% 0.17 150deg` → 黄 `52% 0.17 88deg` → 红 `48% 0.23 27deg`（对白底对比度 5.51–6.83:1）；暗色绿 `84% 0.18 150deg` → 黄 `88% 0.17 92deg` → 红 `76% 0.21 27deg`（对深色卡片 6.04–11.42:1）；9 档仍逐日过渡
- 测试：定向 10 文件 72 用例通过；`bun run build` 648 modules / 2,255.94 kB（gzip 555.55 kB）；`lint`/`lint:css`/结构/架构/选择器/文档/版本门禁通过；Chromium dev-sandbox 实测 2026-12-19 明暗主题：未来日期 13px/700、无伪元素背景、`.meta` 高 24.25px（过去 24.09px）；追加预加载条后 `.meta` 高 16.25px 不破版；版本 v2.20.6
- 变更记录 `docs/changes/10-card-redesign/26-card-publish-date-bold-text.md`

---

## v2.20.5

**发布日期色阶可读性增强：胶囊徽标与色板调校**

- 背景：v2.20.4 仅修改日期文字颜色，用户反馈文字不够显眼、难以区分色阶
- 新增 `src/styles/list-page/lp-publish-date.css`：未来日期（带 `data-jhs-publish-tone`）改为 11px/700 加粗 + 同色胶囊徽标（`::before` 绝对定位，18% 同色浅底 + 1.5px 60% 同色内描边 + 999px 圆角、高 16px）；绝对定位不改变 Row 3 布局与底部分割线，兼容带/不带 `.jhs-preload-status-bar` 的卡片；过去/无效日期保持默认灰普通字
- 色板重调：亮色 OKLCH 亮度锚点 `46% → 50% → 47%`、暗色 `80% → 86% → 74%`，18% 同色胶囊底色下文字对比度最低亮 4.59:1 / 暗 4.64:1（≥ WCAG AA 4.5:1）；9 档仍逐日过渡
- 按 v2.20.4 变更文档的大文件预案，将日期色阶与胶囊规则从 `lp-card.css` 拆出并由 `ListPagePlugin.initCss()` 注入；`lp-card.css` 781 → 708 行
- 测试：定向 10 文件 72 用例通过；`bun run build` 648 modules / 2,256.34 kB（gzip 555.59 kB）；`lint`/`lint:css`/结构/架构/选择器/文档/版本门禁通过；Chromium dev-sandbox 实测 2026-12-19 明暗主题：未来日期胶囊背景/描边/加粗生效、过去日期保持默认灰、追加预加载条后胶囊仍为 16px 不破版；版本 v2.20.5
- 变更记录 `docs/changes/10-card-redesign/25-card-publish-date-pill-style.md`

---

## v2.20.4

**视频流卡片发布日期色阶**

- 背景：JavDB 视频流卡片 `.item > a.box > .meta` 日期均为默认灰色，无法区分今天、临近发布与较远未来作品
- 新增 `src/plugins/list-page/lp-publish-date.ts`：解析 `YYYY-MM-DD`（兼容可选 `HH:mm[:ss]`），按本地日历日计算偏移并映射 `data-jhs-publish-tone` 色阶 0–8：今天 `0`（绿）、第 5 天 `4`（黄）、第 9 天及以后 `8`（红），偏移 1–3 绿→黄逐日过渡、5–7 黄→红逐日过渡；过去与无效日期不设属性，保持原默认灰色
- `src/styles/list-page/lp-card.css`：为 `data-jhs-publish-tone` 0–8 声明 OKLCH 逐日色值（亮/暗主题两套色板，对比度 ≥ 4.7:1），作用于主列表与每周推荐容器卡片
- 接入：`filterMovieList` 入口统一应用（覆盖首屏、瀑布流/加载全部刷新、推荐卡片）；`ListPagePlugin.handle` 启动首屏刷新并用 `TaskSupervisor` 注册本地次日零点重算定时器（跨天自动更新，destroy 清理）
- 测试：新增 `tests/lp-publish-date-tone.test.ts`（6 条：偏移映射与钳制、跨年/非法日期、属性写入与清除、主列表与推荐容器刷新）；定向 10 文件 72 用例通过；`bun run build` 647 modules / 2,255.13 kB（gzip 555.19 kB）；`lint`/`lint:css`/结构/架构/选择器/文档/版本门禁通过；Chromium dev-sandbox 实测 2026-12-19 偏移 -1～9：过去保持默认灰、偏移 0–8 九个计算色两两不同、偏移 9 与 8 同为红色，暗色主题切换后色值同步切换；版本 v2.20.4
- 变更记录 `docs/changes/10-card-redesign/24-card-publish-date-tone.md`

---

## v2.20.3

**详情页「加入清单」面板改为流式分页显示**

- 背景：`loadAllListPages` 先调用 `fetchAllListPageEntries` 聚合 `/users/simple_lists` 全部分页，完成后才一次性追加到隐藏 modal 并整块重绘面板；聚合期间只显示骨架，清单多时要等全部分页抓完才能看到/操作首屏条目
- `fetchAllListPageEntries(videoId, onPage?)`：每页解析后立即回调 `onPage(entries, page)`，返回 `false` 可提前停止后续分页请求；`detail-page-button-plugin` 委托透传该参数
- `loadAllListPages` 改为流式：开始即置 `jhsPagesStatus='streaming'` 并重绘（原生 ajax 已载入的首屏条目立即显示）；每页到达按 `data-list-id` 去重后立即 `importNode` 追加到原生容器并触发面板重绘；全部完成后置 `complete`，中途失败保留已载入页并置 `partial` + 原有提示；`_listPanelPaginationGeneration`/容器引用校验确保站点替换容器后旧分页停止追加；失败日志改 `clog.warn`
- 展示层：`applyListPanelView` 在 `streaming` 时汇总追加 ` · 正在读取…`、空态显示「正在读取清单…」；`renderListPanel` 在 `streaming` 时保持 `aria-busy=true`；`data-list-coverage` 仅 `complete` 时为 `complete`，新建清单按钮仍等全部载入后才可用
- 测试：新增 `tests/dpb-list-panel-stream.test.ts`（5 条：逐页追加与完成态、重复 listId 去重、中途失败保留已载入页、容器替换丢弃旧分页、`onPage` 提前停止与 streaming 汇总文案）；全量 `141 files / 1554 tests` 通过，构建 `646 modules`、`2,250.17 kB / gzip 554.17 kB`，`lint`/`lint:css`/结构与架构/别名/选择器门禁通过；无头 Chromium 路由夹具实测中间态 `streaming` + `aria-busy=true` +「已加入 0 / 3 · 正在读取…」，完成后 `complete` + 条目去重补全；版本 v2.20.3
- 变更记录 `docs/changes/11-load-all-perf/16-list-panel-stream-pages.md`

---

## v2.20.2

**优化首页/列表页 otherSite 预加载缓存：批量主键单事务读取，不再全量加载**

- 实机 v2.20.1 诊断显示首页 `/` 的 `otherSite` 仍 `loadedInStore=true`、12,844 条 / 0.99MB 读取 71.3ms：`syncPreloadBadges` 与 `preloadListPage` 为当前可见卡片检查缓存时调用 `ensurePersistentNamespaceLoaded('otherSite')` + `readPersistentMap('otherSite')`，为几十个 cache key 加载整个 namespace
- 新增持久数据批量主键读取：`PersistentDataBackend.getRecords?(ids)`（`IndexedDbBackend` 单 readonly 事务批量 `get`）；`PersistentDataStore.readEntries(namespace, entryKeys)` 去重、本页内存值优先、lazy namespace 按主键读取不加载整表，后端接口缺失时回退逐键 `getRecord` 或整表加载；导出 `readPersistentEntries`（localStorage 兼容路径只解析一次）
- `osp-preload-observer.ts` 的 `syncPreloadBadges` 与 `osp-preload.tsx` 的 `preloadListPage` 改为先收集当前可见卡片 × 启用站点 cache key、经共享 `osp-preload-cache.ts` 批量单键读取后再渲染徽标/分片入队；移除 `otherSite` 全量加载与整表缓存读取
- 页面缓存复用：每插件实例 `WeakMap` 正/负缓存 + 串行读取队列，首页徽标同步与预加载/变更触发复用同一批结果（测试断言典型首页只访问存储 1 次）；并发调用合并排队；预加载/探测成功写入后 `rememberOtherSiteCacheEntry` 同步更新缓存；写入仍为单条 `writePersistentEntry`，不改变存储格式、TTL、预加载顺序与徽标/筛选行为
- 按 `AGENTS.md` §10.1 拆分超 500 行文件：`osp-preload.tsx` 585→447，抽出 `osp-preload-cache.ts`（135）与 `osp-preload-badge.tsx`（123，改用选择器注册表 `listTitle`）；`persistent-data-store.ts` 720→292，抽出 `persistent-data-store-core.ts`（448，存储类与 namespace 常量）；同步更新模块清单/目录文档与 `docs/modules/other-site.md`
- 测试：新增 4 条（`readEntries` 批量主键读取、本页未落盘写入优先、无批量/单键后端回退整表 3 条 + 首页缓存读取复用 1 条，`weekly-recommend-preload` 更新持久化替身并统计调用次数）；全量 `140 files / 1549 tests` 通过（`Duration 10.96s`），定向 3 files / 28 tests 通过（`Duration 1.39s`），构建 `646 modules`、`2,249.82 kB / gzip 554.08 kB`（built in 926ms），`tsc`/`lint`/`lint:css`/结构与架构/别名/选择器/版本文档全部门禁通过；版本 v2.20.2
- 真机诊断（2026-12-18，`path=/`，v2.20.2 dev，仅确认整表未加载）：`persistent.namespaces.otherSite.loadedInStore=false`（此前 true，说明未整表加载，但不能排除批量读取异常被 catch 后提前返回）；`translate`/`dmmVideo`/`otherSiteDmm`/`screenShot` 均 false；eager 合计 29.3ms；诊断自身直接扫 IDB 的 `otherSite.readMs=63.7ms` 属测量行为非启动加载；`visitHistory=true`（52.3ms）来自 `VisitHistoryPlugin.refreshHistory()` 独立触发，与本次改动无关；`carList` raw 72.7ms/parse 0/order 1.4ms 正常波动；首页徽标/预加载队列与控制台无「加载外站预加载缓存失败」警告待确认
- 变更记录 `docs/changes/15-storage-io-perf/04-other-site-home-batch-single-key-read.md`

---

## v2.20.1

**修复分桶 car_list 全量读取回退：单事务原始 IDB 批量读取、线性顺序恢复与诊断增强**

- 实机 v2.20.0 诊断确认：PersistentData 懒加载 eager 读取约 30.1ms（旧全表 436–592.7ms），单键查询 0.1ms；GM 小键 0ms、1MB 读 0.4ms；但分桶 `carList.readMs` 为 161.7ms（旧单键 31.5–54.3ms），全表冷读回退
- 优化 `readCarListChunks`：浏览器环境优先在单个 readonly 事务中批量读取全部活跃 generation 桶键（原始 IndexedDB `JAV-JHS/appData`，失败自动回退 localforage）；复用 module 级 IDB 连接避免每次重开；去掉 `objectStoreNames.contains` 预检改为直接发起事务并记录错误；`parseBucketEntries` 合法数据零重建；`orderBucketEntries` 利用唯一整数 `seq` 线性落位还原原顺序（异常回退排序）；不改变分桶格式与数据迁移
- 诊断增强：输出 `path`、`carList.rawRead`（attempted/usedFallback/keys/openMs/readMs/fallbackMs/containsAppData/error + 阶段耗时 parseMs/orderMs/attempts/metaReadMs/chunksMs/totalReadMs）、`carList.meta`（revision/nextSeq/bucketCount/nonEmptyBuckets）、`carList.bucketSample`；`writeBench` 改用真实桶量级样本（约 2,700 条/桶），GM 大 JSON 样本仍限 500 条
- 三连测阶段耗时定位（`path=/`）：`attempts=1`、`metaReadMs=0.8–1.1ms`、`rawRead.readMs=45.5/63.8/93.9ms`、`usedFallback=false`，但 **`parseMs=90.9/146.5/160.2ms`、`orderMs=30.0/51.6/52.5ms`** 占主导（沙箱内逐条访问 86k 包装对象属性与 GC 压力，page console 同循环仅 1/3ms）；`totalReadMs=167.3/262.9/307.8ms`
- 优化：`parseBucketEntries` 读取热路径只判断数组不再逐条校验 86k 条目（异常回退安全排序分支）；`orderBucketEntries` 快路径每条目仅读一次 `entry.seq`/`entry.record` 并用定长数组输出，减少沙箱属性访问
- 最终真机单次复测（刷新页面后一次）：`carList.readMs=49.3ms`（旧版单键 31.5–54.3ms 区间内；修复前 161.5–307.8ms），`rawRead.readMs=47.9ms`、`parseMs=0.1ms`、`orderMs=0.6ms`、`metaReadMs=0.7ms`、`attempts=1`、`bucketSample=4.1ms`、`stringifyMs=30.5ms`；86,440 条，`meta.revision=6/nextSeq=86440/nonEmptyBuckets=32`；`PersistentData` eager 合计 35.8ms、`singleKeyGetMs=0ms`、GM 小键 0ms / 1MB 读 0ms / 600KB 写 3.9ms、`writeBench` 2,714 条 put 4.2ms/get 1.4ms
- 测试：新增单事务原始 IDB 批量读取、连接复用、rawRead 调试状态与顺序恢复用例；全量 `140 files / 1545 tests` 通过（`Duration 19.67s`），构建 `2,244.57 kB / gzip 553.10 kB`，全部门禁通过；版本 v2.20.1
- 实测结论：分桶全表读回归已修复并回到旧版单键区间（49.3ms）；`parseMs/orderMs` 优化生效（0.1/0.6ms）；仍建议后续用 Performance trace 测一次真实单条保存点击耗时
- 变更记录 `docs/changes/15-storage-io-perf/03-car-list-full-read-raw-idb.md`

---

## v2.20.0

**存储 IO 性能优化：PersistentData 懒加载、car_list 分桶存储、VLT 按字段读写与发布去重、热路径清理与脚本内诊断**

- **WS-A PersistentData 懒加载**：启动只加载 7 个关键小 namespace + 因同步读写 API 暂保留 eager 的 `externalVisit`（0.64MB）；`translate`/`dmmVideo`/`otherSite`/`otherSiteDmm`/`visitHistory`/`screenShot` 6 个大缓存改为按需单键/namespace 读取，未加载 lazy namespace 的同步全表读取显式失败避免静默空对象覆盖；localStorage 旧数据迁移前先复制回读校验、通过后才删源键，校验仅要求本次迁移条目存在且一致（兼容目标库已有记录与 cleanup-pending 重试）；备份导出/导入校验/缓存统计与 10 余处插件调用点已适配
- **WS-B car_list 分桶存储**：≤1000 条保持单键 `car_list` 原子写入兼容旧数据；超过阈值首次保存自动迁移为 32 个按番号哈希分桶 + manifest（`version:2`、`revision`、`nextSeq`、各桶 generation；条目带 `seq` 还原原顺序）；写路径先写新 generation 桶再单键原子切 manifest，失败保留旧快照可重试；manifest 切换后的旧桶/旧 legacy 删除为 best-effort（清理失败不使已提交保存/迁移被误判失败），单条保存/更新/删除/清已读只读写目标桶，批量操作内存全量校验后再写桶并统一按输入顺序分配 `seq`；写后失效整表缓存；`getCar` 未建缓存时单桶直读；备份导出聚合逻辑 `car_list`，导入自动清理旧分桶（仅 manifest 删除失败上抛，旧桶清理 best-effort）
- **WS-C VLT 减 IO**：`withState` 支持按字段读写且未加载字段以抛错 getter 快速失败，`readListSnapshot`/对账守卫/计数不再搬运 2.7MB `vlt_movies`，`deleteList`/`renameList`/`applyServerAssociations`/`importData` 只读写必要字段；VLT 发布对规范化后的紧凑快照计算内容指纹小键 `jhs_vlt_lists_content_hash`，内容未变跳过修订号分配与 gzip/整包写入并刷新 `jhs_vlt_lists_last_sync`，手动同步 `force` 仍重发；GM delta journal 协议保持不变待现场实测
- **WS-D 热路径**：`removeNewVideoList` 不再每次深拷贝 `favorite_actresses` 整表，无命中不写库；`filterMovieList` 维持单次 `getCarList()` 缓存读取
- **WS-E 诊断**：GM 菜单新增「🧪 存储 IO 诊断（GM / car_list / PersistentData）」，串行测量 GM 小键/大键读取、临时键 `GM_setValue`/回读/`GM_deleteValue` 写基准（新增 `GM_deleteValue` grant）、car_list 读取/序列化、PersistentData 各 namespace、主键单键命中/miss 读取与临时 IDB 写入基准并复制 JSON
- 测试：新增 `car-list-chunk-store`（13 条，含删除拒绝 best-effort）、`vlt-with-state-fields`（10 条）、VLT 发布去重/规范化/时间戳用例、lazy localStorage 迁移保留已有记录用例；全量 `140 files / 1544 tests` 通过，构建与全部门禁通过；版本 v2.20.0
- 变更记录 `docs/changes/15-storage-io-perf/02-persistent-lazy-car-list-chunk-vlt-io.md`

---

## v2.19.9

**升级自动迁移旧版数据：孤儿黑名单演员自动补建，旧版 GM 快照元数据自动迁移小键**

- `CURRENT_SCHEMA_VERSION` 6→7：新增 `repair_orphan_blacklist` 迁移，`blacklist` 缺失但 `blacklist_car_list` 带 `starId`/`names` 时自动补建演员条目（普通演员默认女演员并补 `/actors/<starId>` URL；`no-` 标签演员按虚拟演员恢复），同时按演员名回填缺失 `starId`；只增不删、不覆盖已有条目，v6 老库升级/导入时自动执行一次
- GM 快照小键升级自动迁移：`migrateLegacySnapshotMetaKeys` 从旧 `jhs_car_status_data` 一次性补写 `jhs_car_status_schema` / `jhs_car_status_snapshot_rev`；`migrateLegacyVltMetaKeys` 从旧 `jhs_vlt_lists_data` 一次性补写 `jhs_vlt_lists_snapshot_rev` / `jhs_vlt_lists_last_sync`；旧整包键保留不删除，小键已有值不覆盖
- 测试：新增 schema v7 孤儿修复与旧快照小键迁移（含幂等不覆盖）回归；变更记录 `docs/changes/02-foundation/16-upgrade-auto-migration-legacy-data.md`

---

## v2.19.8

**降低跨站同步与启动期 GM 存储 IO：小键替代 MB 级快照读取，全量发布不再每次变更后重发**

- 页面加载不再为检查 `schemaVersion` 读取整份 `jhs_car_status_data`（约 2.27MB base64）：新增小键 `jhs_car_status_schema`；旧库无小键时仅首次回退读整包并写回小键
- 全量发布前门控改用小键 `jhs_car_status_snapshot_rev`（旧库首次回退读整包）；VLT 快照发布改用 `jhs_vlt_lists_snapshot_rev`，`hasVltPayload` 改用 `jhs_vlt_lists_last_sync` 时间戳，不再为判存在读取整包快照
- 消除「任意增量变更 → 下次页面加载必发整包」：`needsSync` 改为仅 schema 升级或 24h 兜底触发全量；增量仍由 journal 实时发布，变更 >500 条或 journal >256 条时立即触发全量，手动「全量同步」菜单不变
- 测试：新增 VLT 小键发布用例与快照小键/调度用例；全量测试与构建通过
- 变更记录 `docs/changes/15-storage-io-perf/01-gm-snapshot-small-keys-and-io-scheduling.md`

---

## v2.19.7

**修复黑名单迁移误清空演员表引发的「黑名单数据源丢失演员信息」报错**

- 根因：v1.22.0 版本化迁移 target 2 的 `clean_no_url_blacklist` 只按旧字段 `actress` 计算引用集合；番号记录已是现行 `names` 格式时集合为空，`blacklist` 演员表被过滤成 `[]`，而 `blacklist_car_list` 全部保留，列表过滤按 `starId` 查不到 `role` 后逐条输出 `console.error`
- 修复 `clean_no_url_blacklist` 兼容 `actress`/`names` 引用字段；`merge_blacklist` 的 `starId` 回填同样兼容 `names`，且仅在命中时标记写入（不再对未命中记录无意义写回）
- `lp-filter` 在演员表缺失时按既有非男演员黑名单分支降级过滤/打标（过滤与标签继续生效），日志降为 `clog.debug`，不再输出 console error；已丢失的演员元数据建议从旧备份或演员页重新加入恢复
- 测试：新增 3 条回归用例（现代 `names` 格式迁移不清空演员表、`merge_blacklist` 兼容两种字段、孤儿黑名单记录降级过滤且无 console.error）；变更记录 `docs/changes/02-foundation/15-blacklist-migration-names-and-orphan-fallback.md`

---

## v2.19.6

**修复超时错误被当业务信封与 Top250 打开时一串「提取番号信息失败」toast**

- 超时/网络 Error 被误判为业务信封：`isAppResponse` 原以 `'message' in value` 判定，`Error` 自带 `message` 被当作响应信封返回 → 不再重试，Top250 把 `请求超时: URL` 原文当业务 message 渲染并结束重试。改为只认 `success` / `action` 且排除 `Error`；超时按 `httpRetryCount` 重新签名重试后抛出
- Top250 刚打开时弹出一堆「提取番号信息失败」：`hookPage` 的 `.section .container .box` 选择器把站点原生卡片里的 `a.box`（标题 DOM）一并移除，而列表过滤在插件并发启动时已同步拍下原生卡片快照，异步解析每张拆空卡片都调用 `failWithToast` → 一次弹出 N 个错误；同时原生与新增两个 `.movie-list` 会被重复渲染
- 修复：`hookPage` 改为只移除直接子级 `.section .container > .box` 并在渲染前移除原生 `.movie-list`；`filterMovieList` 跳过已脱离文档的旧快照卡片（不解析、不计统计）
- 测试：新增 3 条回归断言（detached 卡片跳过、Error 不被当信封并重试 3 次、hookPage 保留快照卡片内部结构且只剩一个 `.movie-list`）；变更记录 `docs/160-timeout-envelope-and-top250-toast-flood.md`

---

## v2.19.5

**核查全部移动端接口；热播榜补充登录态处理**

- 实测全部 App API（真实 GmHttp + 真实 jdforrepam.com）：评论区、相关清单、startup、图形验证码 `success=1`；`/v4/movies`、`/magnets`、`/rankings/playback`、`/movies/top` 均通过新协议校验并返回 `JWTVerificationError`（无令牌为「请登录帐号」，无效令牌为「帐号不存在」），需 app 登录态（与 FC2/Top250 既有设计一致）
- 热播榜（`/api/v1/rankings/playback`）在无登录态时原先静默重试 3 次后空白；改为识别登录态错误 → 清除旧令牌 → 弹出移动端登录弹窗（验证码登录），不再重复重试
- `isAppAuthErrorMessage` 兼容新版「帐号不存在 / 账号不存在」，失效账号令牌同样进入登录提示
- 热播榜登录态处理新增 1 条回归用例；变更记录 `docs/159-app-api-endpoint-audit-and-hit-show-auth.md`

---

## v2.19.4

**修复 X-JD v2 请求被服务端判为无效签名（评论/相关清单仍加载失败）**

- 根因：调用 `gmHttp.gmRequest(method, url, undefined, ...)` 时，参数默认值 `data = {}` 把 `undefined` 接成空对象，`data || undefined` 保留该对象；Tampermonkey 将其作为请求体/参数发出（`[object Object]`），与签名时按空串计算的 `sha256(body)` 不一致，服务端返回 `InvalidSignature` / `InvalidAppKey`（「无效的签名」）
- 修复：`javdb-app-api.ts` 的 `sendOnce` 显式传 `body ?? null`，使 `requestData` 归为 `undefined`；GET 与设备登记不再带多余 body
- 测试：协议测试断言 `gmRequest` 第三参数为 `null`（GET 与设备登记）；真实 `GmHttp` + `GM_xmlhttpRequest` 模拟器 + 真实接口联调评论 / 相关清单 / 验证码均 `success=1`
- 变更记录 `docs/158-gmrequest-null-body-fix.md`

---

## v2.19.3

**修复评论区/相关清单加载失败：适配 JavDB App API X-JD v2 协议**

- 根因：上游 `jdforrepam.com/api` 要求 X-JD v2 签名与设备登记，旧 `jdSignature` 请求一律返回 `UpgradeRequired`（「請更新 App 到最新版本後再試」），评论区与相关清单因此加载失败
- 新增 `src/platform/net/javdb-app-api.ts`：`POST /api/v2/devices` 设备登记（凭据存本机 `jhs_app_device`）、公共参数与 HMAC-SHA256 请求签名（每次重试重新生成 nonce）、`DeviceExpired` 清除设备并重新登记重试
- `constants/api.ts` 的评论、详情、相关清单、热播、Top250 与 FC2 磁力请求全部迁移到新客户端；`fetchMovieDetail` 等错误路径抛出服务器 message
- 移动端登录改为图形验证码流程：`POST /api/v1/auth/captcha` 获取验证码 → `/v1/sessions` 提交 `captcha_key` + `captcha`；登录弹窗新增验证码输入、验证码图片与刷新按钮
- 清理旧 `jdSignature` 签名代码与 `upgradeSignature300s` 开关；`isAppAuthErrorMessage` 兼容「請登錄帳號」
- 测试：`tests/fc2-app-auth.test.ts` 改为 X-JD v2 协议契约（签名验证、设备复用、DeviceExpired 重登记、验证码结构）；变更记录 `docs/157-javdb-app-api-xjd-v2.md`

---

## v2.19.2

**批量「评价与清单」执行/恢复链加固**

- 预写前失败不再走空恢复冒充成功：重试会重跑原 start；没有任何持久任务的恢复结果显示「没有可恢复的任务」通知
- 恢复结果窗增加跨标签页占位（GM 心跳 + TTL）和「暂停自动恢复」：先暂停再关闭才不再自动弹窗，直接关闭仍按退避自动恢复；有任意批量窗口占位时另一个标签页不会重复开同一任务的恢复窗
- 结果窗的重试/继续按当前 `jobIds` 限定，没有任务 id 时只显示「没有可恢复的任务」通知；自动恢复在发布意图前先播报 due jobIds；选择窗的「继续未完成操作」仍明确为全部未完成记录
- 解除暂停时过滤较新停止修订的任务，单个任务的新停止不再拖停同批其他任务
- journal 升级为 v3 分片（索引 / 任务元数据 / 视频分片 / 暂停映射），旧 v2 单键快照作为迁移与失败回退；热路径只写当前视频分片与元数据并写后回读，避免大批量全量读写
- 结果统计改为「确认成功 / 待完成 / 其中失败」；进度主体重绘保持停止按钮焦点，播报改用稳定 live region
- 文档：23 个域声明卡迁入 `docs/modules/`，历史变更文档保留旧路径作为当时事实（后继 ADR-0003）；变更记录 `docs/154-batch-execution-hardening.md`、`docs/155-module-docs-migration.md`
- 文档治理：根目录 `AGENTS.md` 收敛为 agent 执行规则，架构内容迁入根目录 `ARCHITECTURE.md`；`docs/architecture/README.md` 缩为分类索引（`docs/156-architecture-vs-agents-docs.md`）

---

## v2.19.1

**批量「评价与清单」全生命周期界面重构**

- 窗口改为固定标题 + 滚动主体 + 贴底操作栏：长清单与窄屏下「开始执行 / 停止 / 关闭」始终可见；标题下方直接显示已选视频数，移除大段说明
- 选择页重排为评价、清单操作、清单目录三段；快捷入口降为紧凑「常用」条，清单分组标注成员数量与自动分配，选中摘要与错误/恢复入口就近显示
- 进度页增加阶段色调、当前项、视频与评价双进度、结果统计卡；完成、待完成、已停止、执行未完成四种结果文案与主次操作分离
- 目录读取失败新增「重新读取」，不必取消窗口后重开；最小化浮钮增加状态点与进度条
- 定点测试 4 文件 / 77 用例通过；隔离浏览器完成桌面、窄屏、加载失败、停止、最小化与部分失败视觉验收
- 变更记录 `docs/153-batch-lists-lifecycle-ui.md`

---

## v2.19.0

**批量「评价与清单」新增快捷操作：加入等待更新集合并同时收藏**

- 窗口新增「加入「等待更新」并收藏」一键入口：自动选择名称含「等待更新」的清单集合（合并组优先；多个同关键词组时精确匹配「等待更新」），按集合成员序号由既有分组路由分配到未满清单，全部满员时自动续建
- 点击后立即以「收藏」评价开始，不使用下方的清单选择与评价设置；未合并时按末尾序号取最靠前的实体清单，无匹配清单时不显示该入口
- 新增纯目标选择规则与 UI 接线用例；变更记录 `docs/152-batch-pending-update-quick-action.md`

---

## v2.18.5

**预览暂停下沉到 `loadNextPage`，覆盖自动瀑布流；补入可复现的点卡录制器**

- v2.18.4 的暂停只在「加载全部」按钮循环里；默认 `loadMode='auto'` 的 `checkLoad` 直接调 `loadNextPage`，点卡时自动瀑布流不会被暂停
- 暂停改到共享入口 `loadNextPage`（`holdForPreview`）：按钮与自动瀑布流一次覆盖；同一插件并发调用只放行一个等待者，等待结束后重查 `canLoad`/`nextUrl` 再 `startLoading`
- 点卡取证录制器从一次性临时实现整理为 `scripts/record-click-freeze-trace.mjs`：目标卡数、真实鼠标事件、trace 摘要；文档引用改为真实工具
- 定向测试 2 文件 / 29 用例通过（含共享入口暂停、并发挡重入与关闭修复后变红的验证）；本机 `@require` 的 D: 构建实跑 240 卡：详情 responseEnd 748.5→542.7ms、FCP 916→692ms、load 1374→781ms
- 变更记录 `docs/151-load-all-preview-pause-and-pagination-observer.md`

---

## v2.18.4

**点开视频预览时暂停「加载全部」，分页观察器不再随每页追加强制布局**

- 真机 Chrome trace（加载途中点同一张卡）：详情 iframe commit 120 卡 289ms / 240 卡 754ms，FCP 412 / 916ms；点击后 1.5s 内主线程忙占比 81% / 66%
- 「加载全部」在真实用户按开卡片 `/v/` 链接后暂停续页 2.5s；存在可见预览 iframe 时继续等待，总上限 15s，预览稳定后自动恢复
- 分页栏观察器只响应分页栏自身增删改；补全插入的页码用「子项数+链接数」签名跳过重复刷新。追加卡片不再读取 `scrollWidth`（早期 500 卡 trace 中该类同步布局约 164ms）
- 定向测试 2 文件 / 28 用例通过（含关闭修复后变红的验证）；dev-sandbox 实机追加 40 卡不重测量、替换分页仍补全；构建 638 modules
- 变更记录 `docs/151-load-all-preview-pause-and-pagination-observer.md`

---

## v2.18.3

**恢复 `filterMovieList` 500 卡并发，修复 v2.18.2 分片带来的总时长回退**

- v2.18.2 真机复测：长任务 1106→801ms、success 最大帧 668.9→368.8ms，但 `working` 从 668ms 增到 1285ms；原因是每片 `await Promise.all(chunk)` 形成屏障，把原本并发的 500 个 `plugin.translate` 拆成 13 段串行
- 改成每 16 卡启动 `processItem`、让出一帧后继续启动，最后统一 `await Promise.all(tasks)`：保留原有并发，同时把同步启动段切成短任务
- 全量 136 文件 / 1466 用例通过；构建 637 modules；312/178ms 与 success 合成缺口仍未解决，待下一步
- 变更记录 `docs/147-filter-translate-concurrency-restore.md`

---

## v2.18.2

**拆分「加载全部」后的两次同步大任务，避免 500 卡整理/入队冻结**

- 真实 500 卡报告（v2.18.1）：逐页加载阶段 p95 12.5ms、无长任务；但「整理中」出现 588ms、success 后 335ms 长任务，success 阶段最大帧 668.9ms，用户感知为加载完成后鼠标冻结
- `filterMovieList` 500 卡单任务与 `preloadListPage` 500 卡入队是两处同步循环；前者每 40 卡分片，后者分片之外把 `preloadQueue.getTasks().some(...)` 的 O(N²) 去重改为 `AsyncTaskQueue.has()` 的 O(1) 键集合查找
- 全量 136 文件 / 1466 用例通过；构建 637 modules；真实页面需用 `scripts/load-all-perf-probe.user.js` 复测长任务是否下降
- 变更记录 `docs/146-load-all-post-refresh-chunking.md`

---

## v2.18.1

**修复加载大量卡片后的滚动/鼠标卡顿：移除每卡 backdrop-filter**

- 每张卡的批量勾选框都有一个 `backdrop-filter: blur(4px)`；500 卡生成 500 个合成层，滚动时 Layerize 占主导。移除后改用更实的半透明底，勾选框仍可见
- 512 卡沙箱实测：8 次滚动 Layerize **253ms → 9.5ms**；滚动帧 p95 **31.1ms → 12.4ms**，>16.7ms 帧 **66 → 0**；hover p95 12.6ms，无 >50ms 帧
- 全量 136 文件 / 1465 用例通过；构建 637 modules，2,153.27 kB / gzip 532.82 kB
- 变更记录 `docs/144-load-all-backdrop-layer-perf.md`

---

## v2.18.0

**「加载全部」改为按页反馈，不再使用总数/百分比**

- loading 显示 `加载第 N 页`（请求中目标页 = `pageItems.length+1`；完成后显示已加载页，仍不取不随批量加载更新的 `currentPage`），移除 `12/500` 与百分比进度条；success 只显示「已全部加载」并用「共 N 页」作 aria，partial 改为「已加载 N 页」/「页码受限」
- 页面标题总数仅保留在内部判断提前停止与跨排序补全，不再作为 UI 进度；修复批量加载期间一直显示第 1 页的问题
- 全量 136 文件 / 1465 用例通过
- 变更记录 `docs/143-load-all-page-based-progress.md`

---

## v2.17.0

**「加载全部」按钮全生命周期 UI**

- 「加载全部」按钮状态机：idle 主色 + ↓、loading spinner + 已加载/总数 + 进度条、working「整理中」等待最终刷新、success 浅绿 5s 后淡出、partial 琥珀计数、error 浅红重试；`aria-live/aria-busy/aria-label`、真实 `disabled`、停靠 96px 稳定宽度、移动端横排与暗色/hover 状态；白字主色对比度 3.68→4.81（success 5.85 / partial 5.95 / error 7.14）；自动加载到末尾 300ms 淡出移除
- 终态只在批量统一刷新完成后出现：刷新期间显示「整理中」，避免成功文案早于标签/排序/计数刷新
- 全量 136 文件 / 1465 用例通过
- 变更记录 `docs/142-load-all-button-lifecycle-ui.md`

---

## v2.16.0

**「加载全部」大列表卡顿优化**

- 批量加载期间 ListPage 全量过滤/排序、PageSort 守卫重排、OtherSite 徽标扫描、状态筛选 `applyFilter` 全部跳过，`checkLoad` 不再起新页，结束后按 PageSort→ListPage→StatusFilter→OtherSite 顺序统一刷新一次；标题翻译改为视口附近（600px）懒加载，未缓存译文不再对 500 卡一次性发请求。沙箱实测 510 张离屏卡：滚动前 0 个翻译请求，滚到底 14 个；新增 2 条加载结束/checkLoad 用例
- 全量 136 文件 / 1464 用例通过
- 变更记录 `docs/141-bulk-load-refresh-and-lazy-translation.md`

---

## v2.15.0

**PageSort 自定义排序组件新增发布时间升降序**

- PageSort 排序按钮组新增「按照时间升序 / 按照时间降序」：读取卡片 `.item > a > .meta`（`YYYY-MM-DD`，可选 `HH:mm[:ss]`），无日期卡片前后都置末尾，同日期保持原相对顺序；按钮 4→6，新增 1 条 jsdom 用例，沙箱实测升降序与选中态（夹具无 `.toolbar`，验证时临时注入）
- 全量 136 文件 / 1462 用例通过
- 变更记录 `docs/140-page-sort-time-asc-desc.md`

---

## v2.14.0

**编号清单整理/撤销同步 VLT 本地镜像，修复整理后数据错乱**

- 编号清单整理此前只写 JavDB 服务器，不更新 VLT IndexedDB 本地镜像：整理后卡片清单标签与计数仍是旧归属，详情页自动对账还会把旧关联补推回服务器，导致同一影片同时留在来源与目标清单。用户反馈「整理完之后数据混乱……脚本中存储的数据没同步更新」
- 执行整理在服务端确认后按批（默认 20 步）单事务回填本地：关联增删、清单计数按真实关联重算、清单 revision 递增、缺失影片记录补齐（避免后续全量对账守卫持续 conflict）；实际变更广播 `jdb:last-sync` 刷新标签
- 撤销对称回填：按回执成功的加回/移出同步本地，被拒操作不污染镜像；历史回滚日志缺番号时跳过本地回填
- 每条服务端确认的搬运先发布最新清单意图，修复自动对账按整理前旧意图把移出关联反向补推的问题；校准只改写早于枚举开始且与服务器矛盾的组内旧意图，枚举开始后的新意图不覆盖
- 生成整理计划时按已枚举的服务端成员校准本地镜像（数量核对 + revision/fingerprint 守卫 + 跨入口意图校验），修复历史整理留下的旧归属，并阻止自动对账将整理结果反向补推；单次变更超过 50 条时改用一次全量标签刷新广播
- 识别编号组后新增「强制校验同步」入口：重读 `/users/lists` 与组内清单，按服务器成员重建这些清单的本地镜像（不写 JavDB；组内未推送的本地关联会被覆盖，组外清单不受影响）；校验后用同一轮枚举直接生成计划，组内重复/待搬运会显示并开放「执行整理」按先加后删收敛
- 修复「强制校验完成：成功 0，跳过 N」：`/users/lists` 的数量在 `span.meta`（「N 部影片」）而非 anchor 的 `(N)`，旧解析导致 `member.count` 全为 `null` 被守卫全部跳过；现优先解析 `span.meta`、名称取 `strong.list-name`，并保留 anchor 兜底
- 强制校验/计划枚举补 `[编号整理]` 实时日志（抓取 / 组发现 / 分页枚举 / 校准 / 强制校验），面板报告逐清单列出跳过原因；完整性核对优先用清单页「N 部影片」总数（缺失回退 `/users/lists`），抓取统一走 `fetchJavdbPageHtml`（Cloudflare/登录页检测）
- 本地回填失败只追加 `[本地镜像]` 警告，不回滚已生效的服务器搬运
- 修复「发布时间排序」下「加载全部」：分页大比例重叠不再整轮中止（按 videoId 判重、整页重复仍推进、连续 3 页无新增才停）；用户复测 DOM 489/500，确认该排序分页本身到 489 结束（`next=无`）。新增跨排序补全：分页结束仍不足时用默认排序 `/lists/{id}?locale=zh` 抓取缺失 videoId，按 `.meta` 发布日期插入当前列表；只补 DOM，按钮显示「✓ 已全部加载（跨排序补全 N）」，无需再切加入时间排序
- 跨排序补全仅在非默认排序触发（比较「加入時間排序」链接，忽略 page/locale）；补到标题总数立即停止，不抓默认排序后续页；新增 3 条 jsdom 用例覆盖只补缺失 videoId、日期插入、无重复、默认排序跳过。用户实机确认：发布时间排序点「加载全部」后按钮「✓ 已全部加载（跨排序补全 11）」、DOM 500/500
- 清单页「加载全部」补诊断：每页输出 `[瀑布流]` URL/HTML 字节/卡片/番号/重复番号/新增卡片/重复 videoId/next，结束输出 DOM 卡片数/标题总数/loader 文案/next；DOM 少于标题总数时提示「已加载 X/Y」，不再误报「✓ 已全部加载」
- 新增 19 个回归用例（关联回填 6 / 意图与广播 4 / 执行同步 4 / 撤销同步 2 / 番号透传 1 / 数量解析 2）；全量 136 文件 / 1461 用例通过
- 变更记录 `docs/138-list-reflow-local-mirror-sync.md`、`docs/139-list-full-load-truncation-diagnosis.md`

---

## v2.13.16

**预加载大列表热路径去 O(N²)、番号 path 归一化修正与回归测试补齐**

- 推荐浮层收起时，预加载徽标状态更新不再按番号全量扫描列表卡片；400 卡 / 2000 卡列表单次更新实测 **164.8x / 1140.8x**（jsdom；40 卡为 6x）。推荐浮层打开或隐藏浮层内已有徽标时仍走同番号同步，主列表与推荐共用任务的语义不变
- 徽标节点按卡片 WeakMap 缓存：排队 → 请求 → 成功三次更新只改 class 与文本节点，不再逐层 jQuery 查询；节点被取消/清除移除后自动回退重建
- 筛选栏刷新合并为单一时钟：连续状态更新只注册一个 150ms 定时器，修复被 `clearTimeout` 的 supervisor 条目永不回收、长页面持续积累的问题
- `normalizeCarNum('path')` 先 trim、统一按 `[_-]` 拆分并 trim 输出，修复 `A-_` / `- -` 不幂等与 `' fc2-ppv-123 '` 丢失数字段（属性测试反例）
- 跨标签 `data` 变更补清收藏演员缓存，补齐 doc/81 P1-03 的跨标签失效缺口
- doc/81 的 22 条 P1 全部补成直接回归测试（20 个新文件 + 4 个存量文件补断言，新增 65 用例）；另含番号归一化属性测试；全量 132 文件 / 1439 用例
- 删除零引用 barrel `src/plugins/setting/jhs-sync/index.ts`（21 行，doc/44 保留裁决由 doc/137 取代）
- 变更记录 `docs/137-preload-hotpath-and-rule-tests.md`

---

## v2.13.15

**柔和化卡片批量选中外框，消除相邻卡片视觉干扰**

- 收窄亮/暗色批量选中态边框与阴影（移除原 `2px` 实蓝外环 + `5px` 外扩光晕，改为 `1px` 柔和半透细环与轻贴身阴影），连续多选相邻卡片时保持间隙清爽、不黏连
- 变更记录 `docs/136-javdb-card-soft-batch-selection-ring.md`

---

## v2.13.14

**修复封面状态标签浮起过渡被遮挡与批量勾选框错位**

- 将 `.cover > .status-tag` 与 `.cover > .jhs-user-rating` 层级提升至 `z-index: 61 !important`（高于浮起封面 `60`、低于热区 `62`），使状态胶囊在封面浮起时完整呈现缩小淡出过渡
- 移除 `.tags.has-addons` 上的 `position: relative`（Grid Item 的 `z-index: 6` 在 `static` 下依然生效），恢复批量勾选框 `.jhs-lp-batch-item` 以 `a.box` 为包含块回到封面左上角
- 变更记录 `docs/135-javdb-card-status-zindex-and-checkbox-fix.md`

---

## v2.13.13

**优化 JavDB 卡片布局：封面右上角展示视频状态标签，番号右侧承接标签与 MissAV 收藏，底部仅留归属清单**

- 移除封面右上角发光状态圆点，将视频状态融合胶囊（已收藏 / 已观看 / 已观看含星级 / 已屏蔽）移至封面右上角并与左上角批量勾选框对称，保留封面浮起放大时的同步缩小淡出动画
- 将 JavDB 原生标签、MissAV 收藏内联标签及「无标签」轻虚线占位从卡片最底部移至番号右侧单行对齐展示（溢出可横向滚动、与番号保持安全间距不遮挡标题）
- 卡片底部收敛为单轨，仅展示视频归属清单（无清单时保持轻虚线「无清单」占位）
- 变更记录 `docs/134-javdb-card-cover-status-and-inline-tags.md`

---

## v2.13.12

**调整详情页标题布局：黑色番号与中文主标题同行、日文原文居下**

- 取消详情页番号蓝色，恢复沉稳深黑（暗色 `#f1f5f9`），并通过 CSS Grid 将「番号 + 中文译文主标题」排在同一行基线对齐，日文原文作为柔和副标题居于第二行
- 变更记录 `docs/133-detail-page-title-inline-black-code.md`

---

## v2.13.11

**优化 JavDB 视频详情页标题与译文排版层级，消除番号重复融合**

- 详情页 `TranslatePlugin` 调用改为 `showCarNum = false`，译文不再重复拼接番号
- 重构 `.video-detail > h2.title` 视觉层级（亮/暗双色适配）：蓝色加粗番号（20px）→ 深墨色中文主标题（18px，移除生硬灰框）→ 低对比日文原文副标题（13px，保留对照与复制）
- 变更记录 `docs/132-detail-page-title-translation-hierarchy.md`

---

## v2.13.10

**JavDB 卡片底部升级为模式 2 · 双轨固定语义槽（轻空态占位）**

- 固定「上轨清单（Row 5）+ 下轨标签（Row 6）」两条语义轨道，整排所有卡片上下轨像素级严格对齐
- 无清单时上轨展示轻虚线 `无清单` 占位胶囊；无实际原生/MissAV 标签时下轨通过纯 CSS 伪元素展示同构轻虚线 `无标签` 占位胶囊（不污染 DOM 标签采集），缺失项一眼可辨且彻底消除不规则空白
- 变更记录 `docs/131-javdb-card-dual-track-fixed-slots.md`

---

## v2.13.9

**重设计卡片底部为统一柔和底栏（Footer Well），彻底消除单双行混排时的白洞断层感**

- 分割线下方 Row 5–6 升级为贴齐卡片底角的统一柔和底栏（亮 `#f8fafc` / 暗 `rgb(255 255 255 / 3%)` / 选中态淡蓝微染）
- 双行卡片（同时有清单与标签）在底栏内紧凑上下衔接；单行卡片（只有清单或只有标签）自动跨占 `grid-row: 5 / 7` 铺满底栏并**垂直居中**，彻底消灭单双行混排时上方一大截空洞白底的违和感
- 变更记录 `docs/130-javdb-card-unified-footer-well-vertical-center.md`

---

## v2.13.8

**解耦封面悬停热区与图片放大：热区严格小于图片本体且移出即快速缩回**

- `lp-dom.ts` 新增 `injectCoverHoverZones()`（由 `list-page-plugin.tsx` 首屏、瀑布流与推荐浮层统一调用），在 `.cover` 内注入独立的居中内缩热区 `.jhs-cover-hover-zone`，按图片真实自然纵横比精确收缩至图片本体 `74% × 74%` 内侧（大幅降低边角敏感度，避开四边与勾选框）
- `.cover > img` 置 `pointer-events: none`，由位于 `z-index: 62` 且尺寸永不放大的 `.jhs-cover-hover-zone:hover` 驱动图片放大；鼠标一离开内缩热区（无需移出放大后的图片边界）即以 `0ms` 延迟 / `110ms ease-out` 快速利落缩回，右上角圆点同步恢复
- 变更记录 `docs/129-javdb-cover-inset-hover-zone-and-fast-return.md`

---

## v2.13.7

**压制原站自带封面悬停缩放，根治正方形/窄幅封面二次放大问题**

- 在 `lp-card.css` 中对 `a.box:hover .cover > img` 与 `.cover:hover > img` 显式置位 `transform: none !important`，彻底屏蔽 JavDB 原站自带悬停缩放，仅在鼠标真正停留在图片本体（`.cover > img:hover` 且不在 checkbox 热区）时触发唯一一次 `scale(1.08)` 放大与阴影渐显
- 变更记录 `docs/128-suppress-native-cover-hover-double-scale.md`

---

## v2.13.6

**修复封面阴影平滑渐显、非满幅图片精准收缩热区与无原生标签卡片清单贴底齐平**

- 为默认态 `.cover > img` 预置同构全透明 `drop-shadow(0 0 0 ...)`，使悬停浮起时阴影与缩放完全同步平滑渐显，消除生硬跳变
- `.cover > img` 改为 `inset: 0; width: auto; height: auto; max-width: 100%; max-height: 100%; margin: auto`，使正方形/窄幅封面 `<img>` DOM 盒模型收缩贴合图片真实尺寸，鼠标放在两侧底色区域不再触发封面放大
- 修复原站保留空 `<div class="tags has-addons"></div>` 导致 `:not(:has(> .tags.has-addons))` 失效的问题：改用 `:has(> .tags.has-addons > .tag)` 精准判定并隐藏空容器，无实际标签时清单稳稳贴底与同排标签卡片齐平
- 变更记录 `docs/127-javdb-cover-shrinkwrap-shadow-and-empty-tags-align.md`

---

## v2.13.5

**精修封面放大热区隔离、无标签卡片清单贴底与移除 MissAV 状态标签外链箭头**

- 封面放大触发器收窄至 `.item:not(:has(.jhs-lp-batch-item:hover)) .cover > img:hover` 并增加 `90ms` 防划过误触延迟（右上角圆点同步延迟淡出），彻底排除视频状态胶囊与左上角 checkbox 热区
- 无 javdb 原生标签（仅有清单）的卡片将 `.jhs-vlt-tags-display` 自动沉底到 Row 6（`align-self: end`），与「只有标签没有清单」的卡片底部完全齐平
- MissAV 右上角 JavDB 状态标签去掉右侧 `↗` 图标，仅保留清爽悬停动效
- 变更记录 `docs/126-javdb-cover-hover-zone-vlt-bottom-and-missav-arrow.md`

---

## v2.13.4

**精修已观看纯净胶囊、卡片上方直角/下方圆角、批量选中与右键切换、悬浮操作条及 MissAV 状态跳转动效**

- 已观看融合胶囊去掉生硬双色拼接，双站（JavDB + MissAV）改为同一底色内由极淡 `1px` 竖线自然分隔「已观看」与「`★ N`」
- 移除卡片顶部特殊加粗横条，改为四周统一边框与**上方直角、下方 `10px` 圆角**（`border-radius: 0 0 10px 10px`），保留右上角同步淡出状态圆点
- 重做 JavDB 批量选中态与勾选框：选中态直接作用在 `a.box`（`2px` 蓝色实框 + 蓝色外光晕 + 极浅蓝底色微染）；勾选框视觉 `22px`、透明外扩热区 `38×38px`，仅鼠标移到勾选框自身或已选中时高亮并给放大/对勾预览
- 新增列表卡片鼠标右键快速切换选中/取消选中（按住 `Shift + 右键` 放行浏览器原生菜单）
- 重构选中后底部弹出操作条为紧凑单行毛玻璃悬浮命令条（蓝色 `已选 N` 计数胶囊 + 紧凑五星 + 精巧操作按钮与主色「评价与清单」）
- MissAV 卡片右上角可点击跳转的 JavDB 状态标签新增 `↗` 外链微标与悬停提亮、上浮缩放及按下微缩动效
- 变更记录 `docs/125-javdb-batch-selection-rightclick-toolbar-and-missav-badge-ux.md`

---

## v2.13.3

**精修已观看双段一体胶囊、封面悬停圆点同步缩小淡出与顶部色带严丝合缝对齐**

- 双站（JavDB + MissAV）重设计「已观看 + 评星」融合胶囊为一体双段 Split Pill：去掉生硬的「胶囊套胶囊」，右半段满高无缝拼接暖橙渐变分值区（`linear-gradient(135deg, #f59e0b, #ea580c)`）+ `1px` 细白光分隔线，未知评分保持单段纯「已观看」
- 封面悬停放大时，右上角发光状态圆点在 `200ms ease` 内与图片放大完全同频同步缩小淡出（`scale(0); opacity: 0`），移开鼠标同步弹回
- 顶部 `4px` 状态色带收齐至 `left: 0; right: 0` 并消除卡片顶边重复描边，彻底去除左右顶角 1px 阶梯瑕疵
- 变更记录 `docs/124-split-watched-pill-dot-transition-and-topbar-seam.md`

---

## v2.13.2

**JavDB 与 MissAV 共用视频状态融合组件，修复 JavDB 已观看漏融评分与封面悬停细节**

- 平台层 `status-tag-html.tsx` 与 `util-status-tag.tsx` 抽出双站共用的 `StatusTagHtml(score)`、`normalizeWatchedScore()` 与 `applyWatchedScoreToBadge()`；JavDB（`lp-filter.tsx` / `stf-render.ts` / `rating-renderer.tsx`）与 MissAV（`missav-renderer.ts`）全面共用同一状态组件
- 修复 `filterMovieList` / `syncStatusTagsWithCarList` 渲染或重扫时未传 `score` 导致 JavDB 卡片「已观看」丢失融合评星的根因，首屏与异步更新均稳定融合显示 `🔍 已观看 ★ N`
- 封面放大改由 `.cover:hover > img` 精准触发（移到卡片下方文字区不放大），图片去圆角且四周无空隙；用 `filter: drop-shadow` 替代 `box-shadow` 彻底消除 FC2 等非满幅封面两侧的矩形虚影
- 顶部状态色带高度收齐为 `4px` 与平直封面顶边严丝合缝，消除左右顶角圆角空隙瑕疵
- 变更记录 `docs/123-shared-status-badge-component-and-cover-hover-polish.md`

---

## v2.13.1

**修复封面悬停弹出偏移、底部标签贴底齐平与恢复右上角状态圆点**

- 修复 `.cover > img` 悬停时误改 `position: relative` 导致封面下移弹出的 bug，恢复原地 `scale(1.08)` 平滑放大并突破卡片边框浮在顶层
- 卡片底部原生标签栏（Row 6）恢复 `align-self: end` 贴底齐平，同时保持 Row 4 底部同高分割线不变
- 顶部外伸状态色带拉满卡片全宽并与卡片圆角无缝贴合（封面仍悬在其上不遮挡），并恢复封面右上角 `11px` 发光状态圆点
- 变更记录 `docs/122-javdb-card-hover-inplace-bottom-tags-and-status-dot.md`

---

## v2.13.0

**双站已读 7 种子状态融合重构 + JavDB 悬浮顶层封面、固定标题行高与绝对同高分割线**

- 底层统一「已观看 7 种子状态」模型（`未知评分` + `★ 0..5`，均归属总状态「已观看」）：
  - JavDB 卡片（`RatingRenderer`）与 MissAV 卡片（`missav-renderer`）均将明确评分 `0..5` 直接融合内嵌进「已观看」状态胶囊（单枚融合胶囊），未知评分保持纯「已观看」不显示分值；
  - 双站状态筛选栏（JavDB `stf-*` 与 MissAV `mstf-*`）统一提供总状态「已观看」+ 细分「未知评分（`score:unknown`）」+ `★ 0..5`，未知评分不再误归入 `0星`
- JavDB 卡片固定标题高度（`72px`），1 行与 2 行标题绝不影响下方布局；番号改为清晰品牌蓝（`#2563eb` / 暗 `#60a5fa`），标题字体样式与番号同步
- 分割线固定在 Row 4（预加载条）底部，整排卡片分割线永远严格处在同一水平高度
- 状态颜色标记改为卡片正上方外伸 `5px` 顶翼（不盖封面），封面明确悬在顶层；悬停时封面图片突破卡片边框大幅浮起放大（`scale(1.1)` + 强双层浮影，可覆盖相邻卡片）
- 变更记录 `docs/121-unified-watched-7-states-floating-cover-and-fixed-layout.md`

---

## v2.12.2

**JavDB 卡片七项精修：上部 1/4 状态色带、清透已读分值、复制番号图标、MissAV 合并入标签筛选与多清单/多标签全宽优化**

- 上部 1/4 即辨状态：`StatusTagHtml` 增加语义 `data-jhs-status`，为已收藏（蓝）/ 已观看（金）/ 已屏蔽（红）卡片顶部增加 `4px` 全宽状态色带、封面右上角发光状态微点与细边框微染，只看卡片上部 1/4 即可一眼辨识状态
- 优化已读分值胶囊：`.jhs-user-rating` 改为清透暖琥珀细边轻胶囊（亮 `#fffbeb` / 暗半透明金），与右侧实心状态胶囊形成清晰主次反差
- 番号旁新增纯 SVG 图标「复制番号」按钮（`.jhs-copy-carnum-btn`，零文字不污染标题提取），点击复制番号并切换绿色对勾反馈
- 删除 JavDB 侧筛选组件中独立的「MissAV:」行，将卡片底部 `MissAV` 内联标签直接并入「标签:」行（左键包含/右键排除即可完整筛选已收藏/未收藏）
- 卡片底部 `MissAV` 标签固定最右侧（`order: 99; margin-left: auto`），附带 `↗` 外链微标与悬停玫瑰红实底反转上浮/点击微缩动效
- 多清单（Row 5）与多标签（Row 6）各自独占全宽：多清单横向平滑滚动并带右缘柔渐隐、无清单有标签时自动隐去空行；多标签流式换行彻底告别截断腰斩
- 变更记录 `docs/120-javdb-card-polish-copy-status-and-missav-tag-merge.md`

---

## v2.12.1

**修复状态筛选栏漏检状态项与已读卡片评分/状态胶囊重叠问题**

- 修复 `STATUS_TAG_SELECTOR` 写死 `.tags.has-addons .tag.is-success.status-tag` 导致挂入 `.cover` 的状态标签在状态筛选栏中消失的问题，统一改为 `.tag.is-success.status-tag`
- 修复已读卡片（`.jhs-user-rating` + `.status-tag`）重叠与不等高问题：两者统一 `22px` 高度与 `box-sizing: border-box`、`right: 98px` 拉开 ~8px 呼吸间隙，番号预留宽度同步增至 `148px` 并统一胶囊微投影质感
- 变更记录 `docs/119-status-filter-cover-selector-and-watched-badge-gap.md`

---

## v2.12.0

**JavDB 视频流卡片大规模重构（方案 B：纯净封面 + 身份栏下置 + CSS Grid 紧凑编排）**

- 彻底移除顶部白条：封面 100% 满幅顶头出血，隐藏原站 `.tag-can-play` 与封面 MissAV 叠标，批量勾选框改为封面左上角半透明磨砂悬浮（悬停/勾选显现），实现纯净封面
- 身份栏下置：`injectStatusTag` 将 `.status-tag` 优先挂入 `.cover` 与 `.jhs-user-rating` 共用定位锚点（`top: calc(100% + 9px)`），与封面正下方第 1 行番号左右同行齐平，保留原版橙金渐变评分胶囊
- CSS Grid 紧凑重排：站内评分（左）与发行日期（右）合并单行；底部统一标签栏左置可点击跳转对应清单的 `.jhs-vlt-tags-display`（弱化无清单 `—` 占位）、右置原站标签与可点击跳转 MissAV 的 `.jhs-javdb-missav-inline-tag`，整排自然等高齐平
- 亮色列表页画布柔化为 `#ebedf0` 搭配 `10px` 圆角阴影卡片，彻底消除「屏幕白花花一片」
- 变更记录 `docs/118-javdb-card-plan-b-clean-cover-redesign.md`

---

## v2.11.3

**重构 JavDB 视频流卡片视觉设计：满幅出血封面、精致工具头与紧凑信息排版**

- 取消卡片左右冗余白边（`padding: 32px 0 8px`），封面 100% 满幅贴边，大幅提高封面占比、消除「白花花一片」的视觉分散感
- 顶部工具头收紧为 32px 石板灰带（亮 `#eef2f6` / 暗 `#14171b`）+ 1px 发丝分隔线，搭配 8px 圆角、克制边框与悬停抬升双层阴影
- 标题从 80px 3 行刺眼链接蓝精修为 2 行沉稳深墨灰 + 高对比番号（悬停高亮品牌蓝）；收紧预加载、星级评分、发行日期与清单标签行间距，移除无原生标签卡片的底部空洞留白
- 变更记录 `docs/117-javdb-card-fullbleed-visual-redesign.md`

---

## v2.11.2

**精修 JavDB 卡片顶部状态栏设计、恢复原版评分胶囊并保留底部 MissAV 内联跳转标签**

- 顶部状态栏加高至 34px 并增加轻柔标题带底色与 1px 底部分隔发丝线（亮色 `#f8fafc` / 暗色 `rgb(255 255 255 / 3%)`），统一 8px 边距网格
- 将已读分值（`.jhs-user-rating`）移至「已观看」状态标签（`.status-tag`）左侧，并移除扁平覆写，完整保留 `rating-display.css` 原版橙金渐变立体胶囊样式
- 恢复底部原生 `.tags.has-addons` 内的内联 `MissAV` 标签（无原生标签时自动创建兜底容器，取消收藏时一并清理空容器），并接入点击/键盘回车直达对应 MissAV 视频页，阻断外层卡片 iframe 弹窗
- 变更记录 `docs/116-javdb-card-topbar-polish-and-inline-missav-jump.md`

---

## v2.11.1

**修复 JavDB 卡片封面图错位盖住标题的问题**

- 恢复 `.cover` 的 `position: relative`（并设 `overflow: visible`），保持原站封面图 aspect-ratio 绝对定位零错位
- `.jhs-javdb-missav-cover-badge` 与 `.jhs-user-rating` 改用 `top: -27px` 上移至 `a.box` 顶部 32px 状态栏，与勾选框、状态标签严丝合缝对齐，并显式隐藏 `.cover > .tag-can-play` 原生角标
- 变更记录 `docs/115-javdb-card-cover-position-fix.md`

---

## v2.11.0

**JavDB 视频流卡片（item）重设计、交互升级与原生翻译缺词修复**

- **卡片等高对齐**：`.movie-list .item` / `#recommend-container .item` 改为纵向 flex 拉伸，底部 `.tags.has-addons` 自动沉底并保持最小高度，无原生标签的卡片不再短一截
- **顶部 32px 统一状态条 + 纯净封面**：卡片顶部向上扩展 32px 状态条，集中承接批量勾选框、MissAV 收藏胶囊（左）与视频状态、已读分值（右，存在分值时状态自动让位不重叠）；隐藏封面中站点原生附带的右下角角标（如「可播放」等），保留纯正干净封面；同步移除上一轮临时对比的 `.tags` 内联 MissAV 标签
- **卡片打开交互升级**：鼠标左键单击卡片任意非控件区域（封面、标题、评分等）均弹出 iframe 详情弹窗；鼠标中键单击与 `Ctrl/Meta + 左键` 单击均通过 `GM_openInTab(..., { active: false })` 在后台新标签页打开且不切过去
- **修复站点原生缺失翻译**：自动将 JavDB 演员页等处的 `[missing "en.more" translation]` 替换为 `更多`（保留箭头符号）
- 变更记录 `docs/114-javdb-card-redesign-and-open-behavior.md`

---

## v2.10.14

**MissAV 三栏筛选同步支持拖拽调整行顺序**

- MissAV `状态:` / `MissAV:` / `清单:` 三栏接入共享 `filter-bar-order` 垂直拖拽排序引擎与跨站 GM 顺序持久化，并保留尾部同番号折叠开关在末尾不受影响
- 补齐 MissAV 筛选栏左侧 `⋮⋮` 抓手、悬停/生效行 Nord frost 点亮与拖拽落点指示线
- 变更记录 `docs/113-missav-filter-drag-reorder.md`

---

## v2.10.13

**将 JavDB 筛选组件全部优化同构同步至 MissAV**

- MissAV `状态:` 栏将「无状态」置首常驻（含 `0`）、接入状态来源色与原地计数更新；`清单:` 栏将「无清单」置首常驻（含 `0`）并自动抄取卡片上 `.jhs-missav-vlt-tag` 的来源配色
- MissAV `MissAV:` 栏调整为「未收藏」在前、「已收藏」去掉心形字符，与 JavDB 侧完全一致
- MissAV 筛选芯片样式统一为 `1px` 来源色外框 + Nord 中性暗底 `#2e3440` + 纯平实色选中态（含玫瑰已收藏与橙金评星），保持双站视觉与交互完全对齐
- 变更记录 `docs/112-missav-filter-sync-parity.md`

---

## v2.10.12

**标签行常驻无标签 0、修复筛选列表上移，并并存展示 MissAV 收藏两种卡片样式供对比**

- 站点原生标签行始终保留「无标签」芯片（计数为 0 时正常显示并淡化，不再消失）
- MissAV 筛选行调整为「未收藏」在前、「已收藏」去掉心形字符
- 清理 `filter-shell.css` 中已废弃摘要条残留的 `margin-bottom: 2px` 规则，彻底修复开启筛选时 `.movie-list` 向上跳动 6px 的问题
- JavDB 卡片 MissAV 收藏同时展示两种样式供对比取舍：① 封面左下角高对比玫瑰胶囊（心形 + `MissAV`）；② 原生 `.tags.has-addons` 末尾并排玫瑰 `MissAV` 标签（已排除站内标签采集），两者均支持点击直达 MissAV 视频页
- 变更记录 `docs/111-filter-no-tag-jump-and-missav-badge-compare.md`

---

## v2.10.11

**移除已生效摘要条、统一五栏数量样式并消除布局位移与基线偏移**

- 移除筛选区底部的「已生效」摘要条
- 预加载栏与 MissAV 收藏栏统一接入 `.jhs-chip-label` / `.jhs-chip-count` 细竖线数量显示（去掉 MissAV 数量括号）
- 筛选栈首列固定最小宽 `minmax(76px, max-content)`，消除 `MissAV:` 激活加粗时右侧芯片整体右移的抖动
- 统一芯片文字与数量为同字号同行高（`12px` / `line-height: 1`），分隔竖线改为独立居中 `1px × 10px` 伪元素，彻底对齐水平中线
- 变更记录 `docs/110-filter-polish-alignment-and-strip-removal.md`

---

## v2.10.10

**筛选标签选中态彻底扁平化**

- 移除所有筛选芯片选中态与排除态的内阴影、渐变与文字投影（含评星芯片由渐变改纯平 `#f57c00`），保持纯粹扁平的视觉风格
- 变更记录 `docs/109-filter-chip-flat-active.md`

---

## v2.10.9

**优化筛选芯片数量辨识度并实现全维度交叉实时重算计数**

- 芯片名称与数量之间新增细竖线分隔 + 清晰等宽数字（如 `等待更新1 | 2`、`★ 1 | 1`、`含中字磁链 | 13`），彻底避免与末尾带数字的标签名混淆
- JavDB 五栏（状态/星级、清单、预加载、站内标签、MissAV 收藏）与 MissAV 三栏全面接入多维交叉计数（Faceted Counts）：每栏计数自动排除其他筛选栏隐藏的卡片、忽略本栏自身筛选以保留同栏多选能力；任意一栏筛选变更时实时原地更新同栈其他所有栏的数量（零 DOM 销毁跳动，当前条件下归零的未选芯片保留原位并淡化提示）
- 变更记录 `docs/108-filter-count-display-and-cross-counting.md`

---

## v2.10.8

**优化筛选行文案与评星芯片样式**

- JavDB 视频清单筛选栏前缀从 `筛选:` 改为 `清单:`（与 MissAV 侧统一）
- JavDB / MissAV 状态栏的 `无状态标签` 精简为 `无状态`
- 双站评星筛选文案改为 `★ 0`–`★ 5`，视觉对齐封面右下角 `.jhs-user-rating` 橙金渐变徽标（未选态统一中性底 + 橙金框/字，选中态 `linear-gradient(145deg, #ffc107, #f57c00)` 白字）
- 变更记录 `docs/107-filter-labels-and-score-badge-style.md`

---

## v2.10.7

**筛选组件统一改为全圆角胶囊样式**

- 全部筛选芯片、收起态维度触发按钮及已选条件摘要项统一调整为全圆角胶囊形态（`border-radius: 9999px`、`padding: 2px 11px`），与卡片上的胶囊清单标签风格一致
- 变更记录 `docs/106-filter-chip-pill-shape.md`

---

## v2.10.6

**修复亮底黑字筛选标签配色被误改为黑色的问题**

- 修复 `applyChipTone()`：黄底黑字（如 `等待更新1` / `含中字磁链`）、青底黑字（如 `等待更新3`）等亮底黑字标签不再误将文字色（黑色）当作边框与实色，外框与未选文字忠实保留标签自身色相
- 选中态严格还原标签自己的原底色与原字色（`--jhs-chip-solid` + `--jhs-chip-solid-fg`），黄底黑字选中即黄底黑字、蓝底白字选中即蓝底白字
- 变更记录 `docs/105-filter-chip-faithful-source-tone.md`

---

## v2.10.5

**修复导演/片商/番号等页面筛选框高于站点工具栏（`div.toolbar`）的问题**

- `findListMountPoint()` 增加 `body > section > div > div.toolbar` 相对位置校验：当 `div.tabs.is-boxed` 等候选锚点在文档顺序上高于 `toolbar` 时，自动改挂到位于 `toolbar` 下方的 `.movie-list` 之前（无列表时兜底挂在 `toolbar` 之后），演员页与首页不受影响
- 变更记录 `docs/104-list-mount-below-toolbar.md`

---

## v2.10.4

**未选中筛选标签统一中性背景色**

- 全部未选中筛选芯片（含收起态维度触发按钮）改为统一的中性底色（JavDB 亮色 `#fff`、暗色 `#242424`、MissAV Nord `#2e3440`），外层筛选区仍保持透明融入页面背景，芯片各自的外框色、文字色与字符图标继续保留
- 变更记录 `docs/103-filter-chip-uniform-neutral-bg.md`

---

## v2.10.3

**筛选区透明融入网站底色、右上角统一旋转三角标与未选芯片去底色**

- 去掉筛选区外层白底板与外框，工具条、筛选栈与已选摘要条均透明复用站点自身画布色，与宿主页面自然融为一体
- 展开态不再单占顶部一行，右上角浮动统一的极简 SVG 三角标按钮（收起/展开造型完全一致，带 220ms 旋转 180° 过渡与展开/Popover 淡入微动画）
- 全部未选中芯片统一去掉特殊背景色（改为透明底，保留各自来源外框色、文字色与字符图标），选中态保持实心色底 + 白字，三态区分清晰且不杂乱
- 变更记录 `docs/102-filter-shell-transparent-and-chevron.md`

---

## v2.10.2

**精简筛选壳层工具条：移除排除模式与搜索框，弱化展开态顶部横条与收起按钮**

- 移除工具栏「点击排除」模式按钮与展开态/Popover 内的芯片搜索框（右键排除与双击单选保留）
- 展开态顶部横条压缩为极窄无底边轻横条，无缝融入筛选面板；「收起 ▴」与「重置」改为 11px 无框弱化文字按钮，不再抢占视觉焦点
- 变更记录 `docs/101-filter-shell-slim-toolbar.md`

---

## v2.10.1

**筛选壳层配色回调原站色板、移除芯片内多余减号并默认展开**

- 撤回对芯片背景与边框的覆盖，恢复 v2.9.6 既有的来源标签柔和配色；去掉计数数字的灰底椭圆胶囊，改为透明底弱化数字；工具条与摘要条配色回归 JavDB Bulma 中性灰 / 暗灰与 MissAV Nord 原色板
- 移除芯片右侧多余的 `−` 按钮，排除操作继续由右键排除与工具条「点击排除」模式提供
- 筛选壳层默认状态改为展开（用户点击「收起面板」后再记忆收起）
- 变更记录 `docs/100-filter-shell-palette-and-default-expand.md`

---

## v2.10.0

**双站视频流筛选组件重新设计（方案 A：双层工具条 + 维度 Popover + 按需展开面板）**

- JavDB 主列表、每周推荐浮层与 MissAV 列表页统一接入 `platform/site/filter-shell` 方案 A 壳层，保持各自亮/暗/Nord 宿主视觉同构
- 默认收起为单行紧凑工具条（维度触发胶囊带包含/排除角标 + 命中计数 `显示 X / Y` + 一键重置 + 「展开全部」切换并持久化偏好），大幅减少首屏垂向占用；点击维度胶囊直接托起对应原筛选栏作为 Popover 浮层（超 6 项自动带搜索与单栏清空，Escape 或点击外部关闭）
- 新增已选条件摘要条（自动汇总全部包含/排除条件并支持单项 `×` 移除与一键清空）、展开态全局芯片搜索框与「点击排除」模式开关
- 芯片视觉灰度优先降噪：未选态统一中性底 + 6px 来源色圆点 + 独立弱化计数胶囊 + 显式 `−` 排除按钮（CSS 伪元素渲染，零 `textContent` 污染），完整保留左键包含、右键排除、双击单选、空白区双击清空与五栏拖拽排序
- 变更记录 `docs/99-filter-shell-redesign.md`

---

## v2.9.6

**筛选选项按来源标签上色，并按内容宽度排布**

- 五栏芯片改为按内容宽度排布、行内左对齐；边框加很轻的内高光和投影，选项之间不再贴成一片。不裁文字，计数留在格内
- 站内标签芯片抄卡片上对应 `.tag` 的底色和字色；状态芯片用状态标签原色（已观看 `#d7a80c`、已收藏 `#25b1dc`、已屏蔽 `#de3333`），星级用卡片评分徽标 `#ffc107`，选中实色用描边 `#d97706`；清单芯片用标签自身 `style` 或页面徽章色；MissAV 已收藏用玫瑰 `#fff1f2` / `#cc0f35`；预加载四态用各自状态色
- 选中回到该色的实色白字。悬停不抬起。无标签/无状态仍是中性虚线，底用实色，不假装成有色标签

---

## v2.9.5

**筛选栈放回带底板的工具表面（撤销无底透贴）**

- 用户反馈无底透贴后的筛选条越改越淡、贴不住页面，要求回到带背景色的样式
- `.jhs-filter-stack` / `.jhs-weekly-recommend-filters` 恢复 v2.9.3 底板：亮 `#f8fafc` + `1px solid #e2e8f0`，暗 `#1a1c20` + `#2a2d34`，`8px` 圆角、`padding: 2px 14px`
- 芯片、subgrid 列对齐与拖放保持 v2.9.4 的 Bulma 白底细框；行间 `border-bottom` 去掉，避免和底板叠成盒中表格
- 行标签由 `#7a7a7a` 改为 `#475569`：前者落在 `#f8fafc` 上只有 4.11:1，低于 AA
- 变更记录 `docs/97`

---

## v2.9.4

**JavDB 五栏筛选组件配色回归原站 Bulma 风格（去外框底板、纯中性灰与柔和原站语义色）**

- 移除 `.jhs-filter-stack` / `.jhs-weekly-recommend-filters` 在 v2.9.3 引入的冷蓝灰底板与外框（改为 `background: transparent` 零外框直接透贴 JavDB 亮/暗原站画布），与上方 `.tabs` 和下方 `.movie-list` 左齐无割裂感
- 全部中性色严格对齐 `docs/javdb-site-style.md` 的 Bulma 纯中性灰基线：亮色行线 `#ededed`、标签 `#7a7a7a` → 生效 `#363636`、芯片 `#fff` + `1px solid #dbdbdb` + `#4a4a4a`（悬停 `#f5f5f5` + `#b5b5b5`），扁平 `4px` 圆角去多余阴影；暗色采用原站纯中性暗灰 `#242424` / `#3a3a3a` / `#2a2a2a`，消除偏蓝冷灰违和感
- 语义色统一对齐原站：拖拽落点、聚焦环与生效行抓手改用 JavDB 原站链接蓝 `#3273dc`（暗色 `#70aeff`）；`MissAV` 激活态与五栏右键排除态统一采用 Bulma `.is-danger.is-light`（`#feecf0` + `#f14668` + `#cc0f35`，暗色 `rgb(241 70 104 / 18%–20%)` + `#ffb3c1`），柔和克制不刺眼
- 门禁：111 文件 / 1365 用例、build `@version 2.9.4`、lint / lint:css / structure / arch / alias / selectors / docs / version 及 Chrome 原站 `#f5f5f5` / `#0a0a0a` 双主题实测全部通过；变更记录 `docs/96`

---

## v2.9.3

**JavDB 筛选组件五栏独立展开与视觉精修（完整保留全部筛选与拖放排序功能）**

- 将 JavDB 筛选栈中的「预加载 / 网站标签 / MissAV 收藏」从同行紧凑行重新展开为独立多行：移除 `.jhs-filter-compact-row` 包裹容器及对应网格折行桥接，五栏（状态 / 筛选 / 预加载 / 标签 / MissAV）全部作为 `.jhs-filter-stack`（及每周推荐浮层 `.jhs-weekly-recommend-filters`）直属子行，共享 `subgrid` 列对齐、充裕宽度自然折行，彻底消除横向拥挤与截断
- 筛选栏拖放排序升级为**五栏任意垂直重排**：`filter-bar-order.ts` 收敛为单一五栏顺序 `rows`（默认 `['status', 'vlt', 'preload', 'site-tag', 'missav-saved']`），五根栏均可互拖至任意行位并持久化至 GM 存储（含 `localStorage` 回退与跨标签页同步）；自动兼容迁移 v2.9.2 保存的 `{ rows, compactSlots }` 旧格式不丢用户顺序
- 精修五栏筛选 UI（明暗双主题一致）：统一包裹于克制工具表面（亮 `#f8fafc` + `#e2e8f0` 边框 / 暗 `#1a1c20` + `#2a2d34` 边框，8px 圆角）；芯片由 1.5px 粗框胶囊升级为工具型 `6px` 圆角 + `1px` 细框与清晰字重层级（未选 500 / 激活 600）；「无状态/无标签」芯片采用透明虚线退居次级；`MissAV` 激活芯片对齐其余四栏升级为高对比实色玫瑰（`#e11d48` + 白字）；生效筛选行自动加深标签并点亮左侧 `⋮⋮` 抓手
- 完整保留既有能力：左键包含、右键排除、左右键双击单选、空白区双击全清、零计数选中芯片保活、多栏交集显隐、跨栏计数刷新、推荐浮层独立作用域、键盘焦点与触控放大及窄屏堆叠
- 门禁：111 文件 / 1365 用例、build `@version 2.9.3`、lint / lint:css / structure / arch / alias / selectors / docs / version 及 Chrome 亮暗双主题实测全部通过；变更记录 `docs/95`

---

## v2.9.2

**MissAV 收藏并发同步提速、JavDB 心形角标与详情页精简、状态标签悬停白块根治与筛选栏拖放排序**

- 大幅提升 MissAV 收藏同步与跨站传播速度：`syncAllMissavSavedPages()` 新增 `extractSavedMaxPage()` 解析首页分页链接与移动端 `/ N` 总页数，剩余页由 6 路并发池抓取（遇 HTTP 429/503 自动降速至 2 并发并退避重试，任一页不可恢复失败立即 `AbortController` 中止且不清空本地库，末页若有后续分页自动串行补齐，无总页数线索时串行间隔由 400ms 降至 60ms）；手动同步改为单条实时进度 Toast 并报告耗时；落库后直接发布内存快照省去 IDB 全表回读；单次点击收藏发布防抖由 300ms 降至 50ms，非条件发布跳过多余的 `readMissavSavedMeta()`；MissAV 启动并发消费归属清单与状态链、`consumeDeltaJournal` 消除 N+1 全页渲染；JavDB `JavdbMissavSavedPlugin` 并发读取 `missAvUrl` 与首轮 GM 快照
- 移除 JavDB 视频详情页的 MissAV 收藏状态展示：`JavdbMissavSavedPlugin.pageTypes` 收窄为 `['list', 'home']`，清理详情页 `#otherSiteBox` 按钮内徽标、回退提示组件/样式及观察器
- 重设计 JavDB 卡片封面左下角 MissAV 收藏角标：移除 `MissAV` 文字与 `×N` 计数，改为 24px 暗色半透明磨砂圆标（`rgb(24 24 28 / 38%)` + `backdrop-filter: blur(4px)`）+ 降亮度半透明玫瑰心形（`rgb(244 114 140 / 72%)`），悬停柔和提亮；保留完整变体 `title`/`aria-label` 与捕获阶段点击/中键/键盘直达 MissAV 视频页
- 根治 JavDB 状态标签悬停出现空白块缺陷：`StatusTagHtml` 在提示文案为空时不再写入空 `data-tip=""`；`tooltip.ts` 的 `resolveTooltip()` 与 `positionTooltip()` 全局忽略空串/纯空白 `data-tip*` 属性，同步修复站内其余空 `data-tip=""` 元素
- JavDB 筛选组件支持拖放排序并持久化记忆顺序：新增 `src/platform/site/filter-bar-order.ts` 维护顶层行（状态 / 筛选 / 紧凑行）垂直拖放与紧凑行三槽（预加载 / 标签 / MissAV）水平拖放（槽位拖出紧凑行可整体移动紧凑行），通过 `--jhs-compact-*` CSS 变量与 `data-jhs-compact-pos` 在全部 6 种排列下保持固定网格零抖动（宽屏轨道调优至 `432px / minmax(0, 1fr) / 264px` 消除溢出），芯片区域防误触不干扰三态筛选与滚轮横滚，自定义顺序持久化至 GM 存储（`jhs_filter_bar_order_v1`，含 `localStorage` 回退与跨标签页同步），主列表与每周推荐浮层共享生效
- 门禁：111 文件 / 1369 用例、build `@version 2.9.2`、lint / lint:css / structure / arch / alias / selectors / docs / version 及 Chrome 沙盒实测全部通过；变更记录 `docs/94`

---

## v2.9.1

**线上 UI 缺陷修复：MissAV 叠层防拉伸、JavDB 玫瑰红跳转角标、三栏固定槽位筛选与快捷键页校准**

- 修复 MissAV 封面右下角评分徽标（`.jhs-missav-user-rating`）与左上角同番号折叠胶囊（`.jhs-missav-group-toggle` / `.jhs-missav-group-member-pill`）被 `@tailwindcss/aspect-ratio` 的 `.aspect-w-16 > *` 拉满顶部整宽的问题：提升 `.aspect-w-16 >` 选择器特异性并显式重置 `top/right/bottom/left/width/height`，评分稳叠在时长正上方（`bottom: 32px`）；同步将该 Tailwind 规则补齐到 5 份本地 MissAV 沙盒夹具，并将筛选栈内联折叠开关升级为紧凑 Nord 胶囊
- JavDB 卡片封面左下角 MissAV 收藏角标升级为高辨识度玫瑰红渐变胶囊 + 白色心形，并支持左键/中键/键盘直达对应 MissAV 视频详情页（优先跳中文字幕 > 蓝标变体 > 原版，尊重设置 `missAvUrl`，在 `document` 捕获阶段同步拦截不误触 JavDB 详情弹窗，且不在 `<a class="box">` 内非法嵌套 `<a>`）
- JavDB 筛选栈第三行（预加载 / 标签 / MissAV）改为确定性命名网格槽位（`data-jhs-compact-slot` + `grid-template-areas`）：宽屏 `416px / minmax(0, 1fr) / 236px` 固定三列（中间标签槽位支持横向滚轮），中屏固定两行、窄屏固定三行，彻底消除异步挂载与计数变化引起的水平偏移和上下折行抖动
- 修复设置中心「快捷键」页 4 处缺陷：补齐 `#shortcut-panel > .jhs-set-panel-header` 的 `width: 100%` 消除标题居中漂移并与全部面板像素级左齐；`#shortcutEnabled` 迁移为 Shoelace `<sl-switch size="small">`；面板与键帽全量接入 `--jhs-set-*` 双主题语义变量；新增 `setSettingsHydrating()` 在 `loadForm()` 回填期间屏蔽异步 `sl-change`，杜绝打开弹窗即误亮「有未保存的更改」
- 门禁：110 文件 / 1339 用例、build `@version 2.9.1`（2,014.77 kB / gzip 500.73 kB）、lint / lint:css / structure / arch / alias / selectors / docs / version 及 Chrome 沙盒实测全部通过；变更记录 `docs/93`

---

## v2.9.0

**Shoelace 设置中心、筛选栈紧凑行、MissAV 评分/叠层徽标与本地沙盒**

- 设置中心迁移 Shoelace：`platform/ui/shoelace/setup.ts` 顶层静态 import 按需注册 8 个组件（switch/input/select/option/textarea/button/badge/tooltip），保证 IIFE 产物不切 SystemJS；官方亮/暗主题 `:root`/`:host` 收窄到 `.jhs-settings-shell`，品牌主色与浮层层级变量覆写；弹层改为 220px 图标侧栏 + 独立滚动主区（内部限宽 720px）+ 脏态指示底栏，12 个面板与全部表单控件改用 Shoelace 并走语义变量
- 新增 `setting-control-io.ts` 统一控件读写（含 `sl-select` 选中态同步），`panel-header` / `panel-icon` / `setting-shell` 收敛面板标题、图标与主题挂载
- 筛选栈重排为单一顺序权威：状态（含星级）10 → 视频清单 20 → 预加载 30 → 网站标签 40 → MissAV 收藏 50；白名单三栏收进 `.jhs-filter-compact-row` 同行，窄容器转纵向堆叠
- `mountScopedFilterBar` 改为委托 `placeFilterBar`，推荐浮层 `.jhs-weekly-recommend-filters` 与主列表同构；预加载栏计数监听从 `parentElement` 升级为 `closest('.jhs-filter-stack, .jhs-weekly-recommend-filters')`，紧凑行内也能收到行外栏变更
- MissAV 状态徽标固定封面右上角只承载状态文案；已观看评分独立渲染封面右下角 `.jhs-missav-user-rating`（明确分值含 0 显 `★ N`，未知显 `已看`），与 JavDB `.jhs-user-rating` 同口径；状态筛选按 `data-score` 提供星级芯片
- MissAV 同番号折叠控件改为封面左上角叠层胶囊（主卡 `+N`/`收起`、成员 `2/3` 静默角标）+ 筛选栈末尾无框内联开关 + 油猴菜单入口，删除网格上方切换条；清理 `jhs-missav-detail-javdb-badge` 残余豁免；MissAV 筛选栏移除「同步收藏」按钮，同步入口只在菜单
- 新增 `bun run dev:sandbox` 离线本地验证站：双子域 `javdb.localhost` / `missav.ws.localhost`、7 个 `@require` 库取自 `node_modules`、GM 存储经 SSE 跨子域实时广播，加载 `dev-sandbox/fixtures/*.html` 与最新 `dist` 产物
- JavDB 列表已读评分明确 0 星改显 `★ 0`，绿底 `已看` 仅对本地未知评分展示；详情页同步在脚本无具体评分时静默采纳网站分值（含 0 星），不再误弹冲突弹窗；封面 MissAV 收藏徽标迁至左下角磨砂胶囊，不再撑高卡片
- 修复 `missav-paths.ts` `isVideoDetailPath` 误判 `chinese-subtitle` / `today-hot` 等分类页为详情页的问题，恢复筛选栏与自动翻页；移除 MissAV 详情页 h1 的 JavDB 状态徽标
- JavDB 视频流批量全选支持二次触发刷新：`BatchSelection.selectAll` 在连续再次全选或当前可见项已全选时先清空再全选当前可见卡片（同时排除 `display: none` 与 `visibility: hidden`），按钮与 `batch-select-all` 快捷键共用同一路径
- JavDB 分页栏省略号补全与横向滚动：`KeyPageTurningPlugin` 扩展覆盖全部非详情页，补全任意两个数字页之间的省略号（保留 query 参数、保留末尾未知总页数省略号、跳过 Top250），当前页水平居中、支持悬停鼠标滚轮横向滑动与 `AutoPagePlugin` 换页自动重增强
- 列存导入透传 `schemaVersion`：v3 快照的 0 星是「明确未评分」，导入不再丢失；缺省仍按 v2 旧口径视为未知
- 门禁：110 文件 / 1322 用例、build `@version 2.9.0`（2,000.13 kB / gzip 497.09 kB）、lint / lint:css / structure / arch / alias / selectors / docs / version 及 Chrome 沙盒实测全部通过；变更记录 `docs/92`

---

## v2.8.0

**MissAV 原生收藏跨站可见、已读评分透传与同番号卡片折叠**

- 新增 MissAV 原生收藏反向镜像协议 `missav-saved-protocol`：收藏写入后防抖发布「番号 → 变体 slug 数组」全量快照（gzip + base64）到独立 GM 键 `jhs_missav_saved_data` 与独立修订号分配器，与正向清单同步水位线互不干扰；空快照同样发布，清空收藏后 JavDB 旧徽标可被清除
- 新增 `JavdbMissavSavedPlugin`（JavDB）：列表/首页卡片与详情页（含 iframe 详情弹窗）渲染 MissAV 收藏徽标，列表页新增第五栏「MissAV 收藏」筛选（左键包含/右键排除/双击单选、零计数保活、与其他栏交集），快照更新后广播 `jhs:missav-saved-index`
- 新增 `MissavCardGroupPlugin`（MissAV）：同一网格内番号相同且标题兼容的版本按优先级（可见红标 > 蓝标 > 普通版）保留主卡，其余折叠为「同番号 +N · 展开」，展开后紧随主卡对比，收起精确还位；全局切换条一键折叠/展开；绝不永久折叠，收藏页不启用
- 新增平台件 `platform/site/missav-grid-cell`：Alpine 骨架占位判定、卡片身份提取（FC2 保留完整编号）与多 owner 显隐合成（筛选/折叠/外来 `display:none` 互不擦除）
- 已读评分跨站透传：协议 v2 列存 `hasWatch` 桶可携带 `scores`（旧快照兼容），MissAV 卡片与详情徽标显示 `★N`/`data-score`，筛选新增星级芯片；评分变化才重绘
- 每周推荐浮层接入第五栏：`filter-surface` 只读门面转发 MissAV 收藏筛选栏（刷新/销毁/隐藏属性/更新事件），`WeeklyRecommendFilters` 监听 `jhs:missav-saved-index` 同步刷新；白名单新增 `filter-surface → car-status-sync` 只读边
- 设置「MissAV 同步」面板补全双向同步口径；插件 45→47（JavDB 41 + MissAV 6）、platform 83→84
- 门禁：106 文件 / 1228 用例、e2e 8 页面 / 89 项、build `@version 2.8.0`（1,664.04 kB / gzip 425.85 kB）、lint / lint:css / structure / arch / alias / selectors / docs / version 全部通过；变更记录 `docs/91`

---

## v2.7.4

**批量已读/收藏改为本地优先后台同步**

- 批量操作条（收藏/已读/取消已读/拉黑）在写入本地 `car_list` 后立即提示并解除 busy，站点推送的账本登记改为后台执行，不再 `await` 跨标签页 Web Lock（详情页评价、清单批量预写、30s 恢复共用同一把锁时会互相排队）
- `op-sync-records` 新增 `withOpSyncBatch`：一次批量登记从 N 次整表 `JSON.stringify + GM_setValue` 降为 1 次，并修复批内 `refresh` 回读会丢弃同批未落盘记录的问题
- 实测（`GM_setValue` 加 2ms 模拟扩展写）：全选 40 项收藏 toast 26ms、无长任务，账本写 2 次（修复前约 40+）；102 文件/1114 用例、e2e 89 项、check:docs/version 通过；变更记录 `docs/90`

---

## v2.7.3

**运行时性能治理：滚动、预加载与缓存读取**

- AutoPage 滚动改 rAF 合并 + `IntersectionObserver` 判定 loader 区间：120 帧滚动强制 `getBoundingClientRect` 119 → 0 次，主线程 264ms → 164–174ms；`checkLoad` 对游离 loader 提前返回
- `GmHttp` 支持按次覆盖重试次数，预加载传 1：失败路径队列排空 ~20s → ~2s，徽标语义不变
- 预加载命中缓存改单条增量写（不再整表替换）；徽标状态更新改为 characterData mutation（追加期 DOM 记录 1075 → 795）
- `filterMovieList` / `renderItemStatusTag` 在 status-tag 内容未变时跳过移除+重建，`translate()` 命中缓存且标题已是译文时跳过重写：追加 1 卡触发的整页过滤 DOM 记录 509/521 → 17/17，status-tag 变更 83/85 → 1/1
- 清单阅读进度 `getRatingMap/getLastUriMap/getReadSet` 增加原始串 memo，排序期重复 `JSON.parse` 消除
- `getCarList()` 深拷贝改数组浅拷贝：2 万条冷读 10.7 → 5.6ms，连续 5 次 25.3ms → ~0，启动后 heap 59.1 → 25.5MB
- 门禁：102 文件 / 1114 用例、e2e 8 页面 / 89 项、check:arch、check:structure、check:version 全部通过；变更记录见 `docs/89`

---

## v2.7.2

**设置页图标清理与缓存卡片统一**

- 移除设置页可见 emoji：备份导入/导出、缓存清理、诊断复制/刷新、操作同步刷新/清理、缓存项标题、诊断报告徽章与摘要、操作同步状态与操作类型；`SettingSection` 的 `icon` 兼容字段与全部传参一并删除
- 缓存卡改由 `.cache-item` 统一样式（1px `#e2e8f0` + 6px 圆角 + 白底），网格 `.cache-grid` 自适应，容器 ≤560px 单列
- 修复诊断 `skipped` 徽章渲染为「跳过 跳过」；`StatusBadge` 改为按 status 一次生成整段文本，新增 `tests/diagnostics-table.test.ts` 2 例
- e2e 新增 4 项（缓存/备份/诊断/操作同步无 emoji、缓存卡片样式、窄容器缓存单列），共 89 项

---

## v2.7.1

**修复按钮禁用态样式**

- `.shortcut-filter:hover` 排除 `:disabled`；新增 `.shortcut-filter:disabled { opacity: .45; cursor: default }`，无冲突时「修复冲突」不再显示手型指针或 hover 底色
- 端到端「无冲突时修复按钮禁用」增强为同时断言 `cursor=default` 与 `opacity<0.5`

---

## v2.7.0

**快捷键冲突检测与自动推荐**

- 管理页工具栏新增「修复冲突」（`#shortcut-auto-fix`）：同一键位冲突时，每组保留目录顺序第一个动作，其余动作自动分配 `Alt+Shift+字母/数字`（再退化 `Ctrl+Shift` / `Alt+Ctrl`），并避开所有已用键与 `BROWSER_RESERVED_KEYS`（`Ctrl+1…8`、`Alt+1…8`、`Tab`、`Ctrl+A`、`Ctrl+W/T/N/L/R/F/P/S/D/H/J`、`Ctrl+Shift+I/J/C/M/N/T/W`、`Alt+Left/Right/Home/F/E/D` 等）
- 无冲突时按钮禁用；修复只改面板输入值，仍需「保存设置」生效；原有标红/顶部冲突条/行内点名保留
- 浏览器/扩展的真实绑定无法从页面读取，因此只做推荐避让，不逐项报警
- 新增 `BROWSER_RESERVED_KEYS`、`suggestConflictFixes` 纯逻辑与 4 个单测（101 文件 / 1112 用例）；端到端新增 3 项（8 页面 / 85 项）

---

## v2.6.3

**快捷键只保存偏离默认项（默认变更可跟随）**

- `readShortcutInputs` 改用 `collectCustomBindings`：与目录默认相同的键位不再写入 `shortcutBindings`，未来默认调整会自动跟随；显式清空（空串）与非法值（归一为空串）仍落库
- 新增 3 个单测（`shortcut-panel-state` 套件 12 例）
- **迁移提示**：v2.6.0 之前保存过快捷键的配置会把旧默认（`Ctrl+Q` / `Ctrl+1…5`）作为显式值存下；升级后需在管理页对这些行点「恢复默认」一次（或清空 `shortcutBindings` 后重载）
- e2e 不变（全新 profile 无法覆盖旧存档）；文档已补迁移说明

---

## v2.6.2

**1 星评分绑定 `Alt+1`**

- 快捷键 `rate-1` 默认键由空改为 `Alt+1`；快捷评分完整为 `Alt+1`…`Alt+5`
- 端到端新增「评分矩阵 1 星键帽」断言（8 页面 / 82 项）
- 文档同步：docs/86、docs/87、README 与 managed skill；Firefox `Alt+1…8` 切换标签页的抢占边界保留

---

## v2.6.1

**设置页布局修正（box-sizing / 面板容器 / 底栏）**

- `.content-panel` 补 `box-sizing: border-box`，避免 `height:100%` + 20px 底部内边距溢出父级被裁剪，最后一行可正常滚到可视区
- `DiagnosticsPanel` / `OpSyncPanel` 移入与其它面板相同的滚动容器，统一 `setting-content` 容器查询与内边距（此前在滚动区外且 `height:100%` 与 flex 容器争高）
- 底栏「保存设置」去掉 `🗃️` emoji，与「不把 emoji 当图标」一致
- 端到端新增 3 项：表单面板可滚到底部、底栏无 emoji、诊断/操作同步与其它面板同容器（8 页面 / 81 项）
- 文档修正：恢复 Firefox `Alt+1…8` 切换标签页（`Alt+2…5` 评分可能被吞）边界；同步 docs/86 的测试数字与验收键位

---

## v2.6.0

**设置页统一重设计（方案 B 标准推广）+ 默认键位调整**

- **侧栏**：196px、三组标题（数据与配置 / 内容与工具 / 同步与诊断）、卡片式无 emoji 按钮；保留 `role=tab`、`aria-selected`、roving tabindex 与键盘导航
- **面板分区**：`SettingSection` 改为白底卡片（1px 边框 + 6px 圆角），标题行浅底分隔；`icon` 保留兼容但不再渲染 emoji
- **表单行**：左文右控（`minmax(130px,180px)` + `1fr`），行间细分隔线；内容区命名容器 `setting-content`，宽度 ≤560px 时切单列；控件统一 34px 高、6px 圆角
- **键位**：收藏 `Ctrl+Q` → `Alt+Q`；评分 `Ctrl+1…5` → `Alt+2…5`（1 星默认未绑定）；反选 `Ctrl+I`、评价与清单 `Tab`、聚焦清单 `Alt+L` 沿用
- **测试**：新增 `setting-dialog-render` 3 例（101 文件 / 1105 用例）；端到端 8 页面 / 78 项，新增侧栏分组、无 emoji、卡片分区、窄容器单列、宽屏两列、无横向溢出
- 详见 [docs/87-settings-page-redesign.md](docs/changes/07-architecture-v2/03-settings-page-redesign.md)

---

## v2.5.0

**默认键位调整与勾选控件让路修复**

- 默认键位：反选 `Ctrl+I`；评价与清单 `Tab`；收藏（想看）`Ctrl+Q`；评分 1–5 星 `Ctrl+1`…`Ctrl+5`；聚焦清单搜索 `Alt+L`
- 修复：列表卡片勾选框（`input type="checkbox"`）聚焦时被当作文本输入，导致鼠标勾选后 `Ctrl+A`、双击 `Esc` 等快捷键不响应；现在只对文本型 input（text/search/number/日期等）、`TEXTAREA`、`SELECT`、contentEditable 与录制框让路，checkbox/radio/button 不拦截
- 浏览器边界：`Ctrl+1`…`Ctrl+5` 在 Chrome/Edge 是切换标签页、`Ctrl+Q` 在部分浏览器退出，可能由浏览器处理而页面收不到；`Tab` 仅在批量浮条存在时拦截焦点导航
- 测试：新增 `shortcut-target` 5 例（100 文件 / 1102 用例）；端到端更新为新键位并覆盖「勾选控件聚焦」路径（8 页面 / 72 项）

---

## v2.4.0

**列表页双击 ESC 清空选择**

- 列表页已有选择（批量浮条存在）时，两次 ESC 间隔 ≤ 400ms 清空选择；单击不清空，按其他键重置配对窗口
- 边界：弹层 / 图片查看器打开时 ESC 优先关闭它们、不清空（`esc-layer` 在 document 捕获阶段先停止传播）；焦点在输入框/录制框内不参与；无选择不参与
- 实现复用侧栏「清空」按钮管线；ESC 仍不作为可配置快捷键
- 端到端新增 6 项断言（8 页面 / 70 项）：选中、单击不清空、双击清空、弹层打开、Esc 优先关层且不清空

---

## v2.3.1

**优先级改动副作用加固：ESC 永不参与快捷键分发**

- `shortcut-hub.dispatch` 首行直接放行 `Escape`/`Esc`：即使配置被手工写入 Esc（UI 无法录制），也不会在 window 捕获阶段吞掉弹层逐级关闭、图片查看器退出等全局契约
- 端到端新增断言：非录制态 Esc 仍关闭设置弹层（7 页面 / 64 项）
- 文档明确优先级边界取决于监听注册顺序：可优先于 document 级内容脚本与更晚注册的 window 监听，不能压过更早注册的 window 监听/浏览器命令；ESC 不可绑定

---

## v2.3.0

**快捷键页面内优先级提升（window 捕获 + 立即停止传播）**

- 分发器监听从 `document` 捕获改为 `window` 捕获（事件传播最早的网页节点），命中时 `stopImmediatePropagation()` + `preventDefault()`，优先于 document 级内容脚本、站点自身键盘处理与浏览器默认行为；未命中不干预任何按键
- 明确边界：浏览器级扩展命令（`chrome.commands` 等）在浏览器进程处理、不进入页面事件流，网页无法拦截；被抢占时需在扩展设置改键或在管理页改绑
- 端到端新增 2 项优先级断言：未绑定按键放行到 document 层、已绑定快捷键不传到 document 层（7 页面 / 63 项）
- 文档修正：`setting-recorder` → `shortcut-recorder`；管理页「范围徽标」表述改为「分组与筛选」

---

## v2.2.1

**修复：总开关把「清除」的禁用态覆盖**

- `refreshShortcutPanelState` 末尾的总开关同步原先会把 `.shortcut-body` 内所有按钮 `disabled=false`，覆盖行状态刚设置的「空值 → 清除禁用」，导致未设置动作的清除图标始终可点
- 改为仅同步录制输入框禁用与容器级 `inert` 阻断；行内按钮可用性完全交给行状态循环
- 端到端新增 2 项断言：清除后进入未设置态且清除禁用、总开关切换后禁用态保持（7 页面 / 61 项）

---

## v2.2.0

**快捷键管理页重构（方案 B：分组、筛选、六态反馈、评分矩阵）**

- **顶部固定工具栏**：总开关 + 实时摘要（总项数 / 已改 / 冲突组，等宽数字）+ 范围筛选（全部 / 全局 / 列表 / 详情）+ 全部恢复默认（全为默认时禁用）；顶部冲突条点名冲突动作并可点击定位
- **主体独立滚动**：全局 / 列表页 / 详情页与批量浮条 / 详情页专属四组；评分 1–5 星合并为 5 列矩阵（窄容器折 2 列）
- **专属行布局**：左侧动作名 + 偏离默认圆点 + hint，右侧键位槽 + 轻量图标操作；命名容器查询在内容区窄于 520px 时切单列（宽屏三列、槽宽 170–230px）
- **键位槽六态**：键帽逐键拆分、未设置虚线、录制光晕、已修改圆点、冲突红描边+行内点名、总开关关闭半透明阻断；保留透明覆盖 `.shortcut-input` 与 `data-shortcut-recording`
- **修复**：面板切换 `jQuery .show()` 的 `display:block` 覆盖 flex，导致内容裁剪且不可滚动；评分矩阵行未被状态刷新选择器覆盖，键帽/冲突状态不更新；保存时缺少 `ShortcutPlugin` 的测试替身/非 JavDB 场景安全跳过
- **新模块**：`platform/ui/shortcut-panel-state.ts`（纯逻辑）、`plugins/setting/shortcut-panel-dom.ts`（DOM 同步）；`shortcut-recorder` 收敛为事件绑定
- **测试**：新增 13 个单元用例（状态/筛选/冲突文案 + 结构契约）；端到端 59 项断言，覆盖 flex 布局、纵向滚动、单列/三列、评分矩阵键帽、筛选、降权、冲突点名与恢复

---

## v2.1.6

**清理快捷键模块未使用 API**

- 删除 `DEFAULT_SHORTCUT_BINDINGS`：管理页「恢复默认」一直读目录 `definition.defaultKeys`，该导出无消费方
- 删除 `shortcutHub.listActions()`：无调用方，避免误导性「供管理页/诊断」注释
- 删除 `ShortcutAction.scope`：动作实际可用性由 `available` 决定，管理页范围徽标读目录 `definition.scope`
- 行为不变，仅删除死代码与对应注释

---

## v2.1.5

**快捷键设计审查：翻页可用性与边界文档**

- `page-prev` / `page-next` 可用性增加「对应分页链接存在」判定，恢复旧 `KeyPageTurningPlugin` 行为：第一页按左键、最后一页按右键不再空吞（无链接时不拦截按键）
- 文档补充两条已知限制：`Ctrl+A` 在列表页/首页会改为全选批量卡片、不再选择文本；Firefox 等浏览器级 `Alt+1`…`Alt+8` 可能无法被页面拦截
- 端到端新增「无上一页链接时 ArrowLeft 不拦截」断言（6 页面 / 37 项）

---

## v2.1.4

**星级评分快捷键 `Alt+1` … `Alt+5`（详情页与批量浮条复用）**

- 详情页评分条与批量浮条共用 `Alt+1`…`Alt+5`：点击当前页面 `.jhs-star[data-score="N"]`，两者类名一致，不复制评分逻辑
- 可用性：详情页或浮条上下文成立、目标星存在且未禁用；详情页 `.jhs-rating-bar.is-busy` 时让路，浮条忙碌时星星 `disabled` 自动不可用
- 设置「快捷键」动作数 15 → 20；端到端新增浮条 `Alt+3` 与详情页 `Alt+2` 断言（列表页/详情页各跑两次，写操作与星级用例错开避免 busy）
- 文档补齐浮条三条断言与完整验收键位清单

---

## v2.1.3

**批量浮条快捷键（仅在浮条出现时生效，与详情页操作复用）**

- 底部批量操作条（`body > .jhs-lp-batch-layer`，选中 > 0 时出现）接入快捷键：收藏 `Alt+A`、已看 `Alt+W`、屏蔽 `Alt+B` 直接复用详情页动作与同名类按钮（`.jhs-fav-btn` / `.jhs-read-btn` / `.jhs-block-btn`），「评价与清单」新增 `Alt+L`
- 浮条动作可用性要求「浮条存在 + 按钮未禁用」；未选中/浮条移除时不拦截按键，不会空吞 `Alt+A` 等
- 设置「快捷键」动作数 14 → 15，收藏/已看/屏蔽范围标注改为「详情页/批量栏」；端到端新增 3 项浮条断言

---

## v2.1.2

**修复：首页批量栏快捷键不响应**

- 批量栏快捷键（请求列表/全选/反选/清空）的可用性不再按「列表页」门控：`ListPagePlugin.pageTypes` 含 `home`，首页列表容器迟于 document-idle 时 `pageType` 停在 `home`，侧栏已建但 `Ctrl+A` 被 `isList()` 拦掉
- 改为「无 `.layui-layer` 弹层 + 按钮存在且未禁用」；按钮缺失/禁用时仍不拦截按键，`Ctrl+A` 保留浏览器默认全选文本
- 端到端新增首页夹具（无 `.movie-list`）与 5 项断言：首页侧栏存在、`Ctrl+A` 触发全选并阻止默认

---

## v2.1.1

**批量选择栏快捷键（`Ctrl+A` 全选等）**

- 列表页左侧批量选择栏（`.jhs-lp-batch-side`）接入可配置快捷键：请求列表 `Alt+R`、全选 `Ctrl+A`、反选 `Alt+I`、清空 `Alt+X`
- 动作直接点击 `.jhs-lp-batch-side [data-act]`，复用 `lp-batch` 既有的 document 点击委托；按钮不存在或处于禁用态时不拦截按键，`Ctrl+A` 保留浏览器默认的全选文本行为
- 设置「快捷键」页动作数 10 → 14，录制改键、清除、恢复默认与冲突检测自动覆盖新动作

---

## v2.1.0

**可配置快捷键系统（设置新增「快捷键」管理页）**

- **统一分发**：新增平台层键位规范化/匹配（`shortcut-keys.ts`）与唯一全局 `keydown` 分发器（`shortcut-hub.ts`）；修饰键完全相等才命中，输入框/录制态/输入法组合中不拦截，长按不连发
- **动作集合**：详情页收藏/已看/屏蔽/聚焦清单搜索/打开预告片，列表页上一页/下一页，全局打开设置/日志开关/回到顶部；详情页统一点击既有按钮，与鼠标操作共用忙碌锁与提示
- **设置管理页**：侧栏新增 ⌨️「快捷键」，按动作目录渲染；支持点击录制改键、Esc 取消、Backspace/Delete 清除、单项/全部恢复默认、键位冲突标红提示；保存后立即生效，跨标签页设置变更同步
- **翻页收敛**：`KeyPageTurningPlugin` 不再自行监听方向键，只保留 `turnPage`；默认键位仍为 `ArrowLeft` / `ArrowRight`，可在设置中改绑或禁用，避免一个按键两套监听
- **弹层保护**：设置/批量等 `.layui-layer` 弹层打开时页面动作不响应，避免误操作背景页面

详见 [docs/86-shortcut-settings-panel.md](docs/changes/07-architecture-v2/02-shortcut-settings-panel.md)。

---

## v2.0.1

**架构遗留收敛（CI 门禁 + 跨域边清零 + 补测 + 大文件拆分）**

- **CI 验证门禁**：新增 `.github/workflows/quality.yml`（push/PR 执行类型检查、构建、ESLint、Stylelint、全量测试与 6 道架构门禁，任一失败阻断）；此前 CI 只构建不验证
- **跨域边清零**：抽 `filter-surface` 只读门面消除 list-page 对 3 个筛选域的直连；`op-sync-control` 端口反转消除 setting→list-page；by-123av 插件并入 fc2-123av 域；非 keep-contract 边 5 → **0**，跨域边 24/15 → **22/14**
- **补测**：7 个零测试域补 3 个测试文件 / 21 用例（画质选择、瀑布流链接、清单排序、FC2 卡片解析、历史分页、黑名单过滤、分页渲染），套件 1044 → **1073**
- **大文件拆分**：6 个 >500 行文件全部拆分（car-status-db / missav-status-tag-plugin / dpb-list-merge-ui / dpb-list-panel / detail-page-button-plugin / setting-plugin），新增 8 个职责模块，最大文件 780 → 472
- **技术债登记**：新增 `docs/architecture/tech-debt.md`（11 项，含位置/风险/缓解/移除条件）
- **清理**：移除未使用的 `madge` 依赖；选择器基线按实测重建（总数仍 237，未抬高）

- **文档整理**：索引按版本分段（12–84 分 5 段）、补替代/废弃关系表与 `decisions/README.md`；新增 `check-doc-links`（链接有效性 + 编号入索引 + 分类目录 README），修复 2 条坏链

详见 [docs/84-architecture-refactor-unified-spec.md](docs/changes/07-architecture-v2/01-architecture-refactor-unified-spec.md) §7。

---

## v2.0.0

**架构级重构（按《软件项目结构与架构设计统一规范》，P0–P8 全流程）**

- **共享基座二分**：`src/core/`（71 文件）拆为 `src/kernel/`（9，领域原语，出边为空）+ `src/platform/`（78，纯技术能力，按 storage/net/sync/runtime/ui/site/util 聚合）
- **路径别名**：新增 8 个架构别名（`@kernel` / `@platform` / `@plugins` / `@components` / `@constants` / `@types-app` / `@resources` / `@styles`），单一事实来源 `arch/path-aliases.ts`，1393 处 import 改写；相对回溯 155 → 0
- **组合根提纯**：`main.tsx` 443 → 71 行，启动装配抽到 `src/bootstrap/`（css/globals/viewer/logger/plugins/boot）
- **公开契约**：9 个被跨域消费的域建立唯一契约入口 `<domain>.contract.ts`（显式命名导出，无 `export *`），49 条跨域 import 改走契约；R4 违规 35 → 0
- **跨域耦合**：运行时边 67 条/23 对 → 24 条/15 对（全部登记于 `arch/boundary-whitelist.json`）
- **破环**：vlt 三方运行时环以「端口 + 适配器」反转（`server/vlt-server-port.ts`）；运行时环 1 → 0
- **共享件下沉**：`dpb-list-merge`→kernel、`rating-cache/config/utils`→platform/storage、`rating-locks`/`op-sync-records`→platform/sync、`sync-common`→platform/net、`BATCH_SIDE_CLASS`→constants
- **领域事件多播**：`car_list` 变更事件增加 `eventId`/`occurredAt`/`revision`，单槽回调改为可取消的多播监听器集合，监听器异常隔离（规范 5.7）
- **机器门禁**：新增 `check:arch`（R1–R8 + 白名单双向校验 + 运行时环 + 引用深度）与 `check:alias`；负例矩阵 10 用例证明门禁有效；存量棘轮基线最终收敛为空
- **端到端冒烟**：新增 `verify:userscript:e2e`（仿真 JavDB/MissAV 站点 + 隔离 Chrome + CDP 拦截，离线运行）
- **测试**：修复 30 个存量失败（jsdom `localStorage`）；新增 6 个领域事件用例；套件 92 文件 / 1044 用例全绿
- **文档**：新增 `docs/architecture/`（现状 + 变更模拟）、`docs/decisions/`（ADR-0001 全域 L3、ADR-0002 契约化与破环）、22 份域 `MODULE.md`

详见 [docs/84-architecture-refactor-unified-spec.md](docs/changes/07-architecture-v2/01-architecture-refactor-unified-spec.md)。

---

## v1.53.8

### 变更（FC2 常规化特殊测试版，doc/83）

- **列表页/瀑布流 FC2 卡片不再特殊分流**：站点已放开 FC2 详情页权限，删除 `lp-dom.bindClick` 中 `carNum.includes('FC2-')` → `Fc2Plugin.openFc2Dialog`（移动端 API 弹窗）的两处分支；FC2 封面点击与常规视频同走 `utils.openPage` iframe 详情弹窗（`dialogOpenDetail` 关闭时走新标签）。
- **标题点击委托整体移除**：该委托只为 FC2 拦截而存在，移除后所有视频标题点击恢复原生 `<a>` 导航。
- **保留其余 FC2 入口**：`Fc2Plugin` 仍注册，访问记录跳转（history-plugin）与 `collection_codes` 页自动弹窗不变；待实机验证 iframe 内 FC2 详情页正常后再评估后续清理。
- 新增 4 用例回归（`tests/lp-dom-fc2-normal.test.ts`）：FC2 封面走 openPage/新标签、标题不拦截、常规视频路径不变。

## v1.53.7

### 修复（按 doc/81 全量审计修复第一批：22 条 P1 全部 + 约 50 条 P2，doc/82）

- **旧路由迁移**：热播入口/日周月切换/「進階檢索」/FC2 与 123Av 导航及页型识别从已 404 的 `/advanced_search` 迁移到站点现行 `/search_advanced`；`isListPage`/`isFc2Page` 的历史路由匹配保留并注明（避免增强榜单页被误归为列表页）。
- **资源生命周期**：TaskSupervisor 定时器条目按注册 ID 精确移除；日志面板折叠时也执行容量淘汰；`rightClick` 委托按「容器+选择器」幂等；vlt 溢出 toast 提升时移除堆叠类（不再不可见）；收藏同步面板二次打开后按钮仍可用；列表页 BroadcastChannel 随 destroy 关闭。
- **存储与修订号**：迁移函数不再对 Promise 误用 `|| []`；修订号改为「时间戳下限 + 自增」单调值（修复跨标签失效漏播）；收藏演员/黑名单/关键词写路径回写本地缓存；黑名单增删改加写锁并保留未提供字段；`getSetting` 支持读回显式假值；IndexedDB 打开失败可重试；意图日志等落盘再返回；WebDAV 支持非 Latin-1 凭证与 30s 超时；备份补偿比较归一 null/undefined。
- **结算与编辑**：编辑弹窗可选「屏蔽/已下载」并能保存（`updateCarInfo` 补齐状态、空状态保留原值）；重试次数 0 归一为至少 1 次；快捷拉黑的 busy 态在所有路径释放；压实续传绑定计划身份签名并在撤销时按服务端回执结算；「加载全部」在途竞态与失败重试修复；排序恢复不再把瀑布流新卡排到最前。
- **交互与无障碍**：批量拉黑增加二次确认；跨站删除后 MissAV 徽标即时移除；历史/FC2 长图占位不再永久残留；磁链复制不再叠加重绑与「已复制」卡死；`edit-actress` 假成功修复；导航检索框恢复可见焦点环；评分星星键盘可达；统一按钮体系白字对比度校准到 WCAG AA；tooltip 支持键盘焦点并清理游离提示；图片查看器空格不再误关。
- 剩余 P2/P3（约 120 条 P2 + 400 条 P3，多为设计存量、需真机验证或移植保真）保留在 doc/81 审计清单中作为后续批次。

## v1.53.6

### 修复（FC2 弹窗「账号未登录」红色提示 + 移动端接口登录，doc/80）

- 定位根因：FC2 弹窗的详情/磁力/评论/相关数据全部来自 JavDB 移动端 API（`jdforrepam.com`），与浏览器网页登录是**两套账号体系**；请求从不携带 app 令牌，服务器按未认证返回「账号未登录」，被请求层原样弹成红色 toast，弹窗内还重复渲染一份错误块。
- 移动端四类请求在本地有 app 令牌时统一附带 `authorization: Bearer`；令牌键、读取/清除与登录态失效文案判定收敛到 `constants/api` 单点。
- 详情接口缺数据不再在请求层弹 toast（FC2 与热播评分共用该函数，逐条调用会连续刷屏），改为抛出服务器 message 由调用方按类型处理。
- FC2 弹窗新增可操作登录提示卡：说明两套体系 + 「登录移动端接口」按钮；登录成功后原地重试加载、不刷新页面，并清掉可能过期的令牌；独立打开的 JavDB 网页不使用该接口，故无此提示（对应用户观察到的「两套体系」现象）。
- 登录弹窗抽取为 `core/auth/app-auth` 共享实现（Top250 与 FC2 复用；Top250 登录成功仍刷新页面，行为不变）。
- 新增 7 条测试；核心模块 70→71（新增 `auth/` 子目录）、组件 142→143。

## v1.53.5

### 优化（状态保留确认窗改为直接点选状态，doc/79）

- 评价状态冲突弹窗：选项按钮直接显示状态本身（如「🔍 已看 2 星」「⭐ 已收藏（想看）」），来源（脚本记录 / 网站数据）降为按钮内小字标签，不再需要回看对照行确认两侧各是什么状态。
- 移除两条冗余对照行与「使用脚本记录 / 使用网站数据」文案；按钮左侧色条与卡片状态标签同色系（收藏青 / 已看金 / 拉黑红），取消降为白底描边第三层级按钮。
- 新增 hover / focus-visible 反馈（`styles/detail-page-button/review-conflict.css`，经 `DetailPageButtonPlugin.initCss()` 注入）；`data-conflict-choice` 三路契约与同步行为不变。
- 新增 5 条渲染契约用例。

## v1.53.4

### 优化（其余清单联动补中间态 + 访问记录弹卡时间分级重设计）

- 自动对账、打开页面自动补推（本地独有关联 → JavDB）、未完成清单同步恢复等后台写路径也登记清单进行中标记：面板逐条行与合并行在服务端往返期间显示「处理中…」，不再静默完成。
- 访问记录悬浮卡片重新分级：一天内=安全（绿）、三天内=警告（琥珀）、一周内=更深警告（橙）、一个月内=更深（深橙）、更久=最严重（红，显示具体日期）；背景逐档加压，非安全档统一加「⚠」前置符号作为非颜色线索；文案与等级由纯函数 `describeVisitAge` 统一产出，文本对比度 6.37:1–7.29:1。
- 新增时间分级边界与非颜色线索测试（满 1/3/7/30 天、未来时间戳钳制、⚠ 符号一致性）。

## v1.53.3

### 修复（详情页元数据链接访问记录缺失，doc/78）

- 访问记录改为**单条写入**持久数据，不再用本页内存镜像整表替换 —— 根除「其他标签页/新标签页访问后返回，镜像滞后把对方记录抹掉」。
- 新增 `PersistentDataStore.refreshNamespace()`（走 `namespace` 索引只读目标 namespace，带 1.5s 节流）：hover、bfcache `pageshow`、Turbo `turbo:load`/`popstate` 软导航时回读访问记录，回读完成后立即重绘，修正跨标签页与新标签页打开（详情页链接默认 `target="_blank"`）导致的镜像滞后与首帧误报。
- 悬浮容器改用注册表 `detailReviewNav` 并回退元数据面板；链接改事件委托，后渲染的链接同样生效。
- `lookupVisitTime` 兼容结尾斜杠差异（`/series/x` 与 `/series/x/`）。

## v1.53.2

### 优化（详情页清单操作显示中间态与结果回执，doc/77）

- 详情页清单面板勾选/取消清单时，请求期间不再只有「已勾/未勾」两种观感：勾选框保持操作前的勾选状态并降权（不提前显示目标态），同时显示带转圈的「处理中…」，明确告知正在阻塞等待。
- 请求结束给出短时回执：「已加入 / 已移除」绿色提示，未确认或失败显示「未生效」红色提示，随后自动消失；回执在面板重建（分页/自动刷新）后仍能正确显示。
- 回执区分「已生效待校准」与真正未生效：权威状态提交在尾部整表数量校准失败时返回 `pending-calibration`，面板仍显示「已加入 / 已移除」并附警告，不再出现「已勾选 + 未生效」的矛盾提示。
- 收藏/已看切换触发的自动移出清单（派发后立即恢复原勾选态、入队前即登记进行中标记，不闪现「已取消」）、清单加入触发的自动收藏也显示中间态：面板行以进行中标记驱动「处理中…」，序号清单合并行任一成员进行中即显示并禁用组勾选；评分条缺失时的自动收藏兜底同样进入忙碌态。
- 合并行（序号清单组）的忙碌文案同步为「处理中…」。
- 顺带修正 `doc/76` 中与实现不符的 `renderItemStatusTag` 描述（先按需读设置，再一次性替换标签）。

## v1.53.1

### 优化（筛选实时联动与状态/清单联动提速，doc/76）

- **筛选状态在页面内容更新时不再丢失**：状态标签筛选栏的已包含/已排除芯片即使当前页计数归零也保留（与清单/原生标签栏一致），瀑布流追加、跨页刷新、取消收藏后筛选条件不会静默清空。
- **筛选触发面补全**：状态筛选 observer 同时处理 `status-tag` 移除与基础屏蔽 `data-hide` 变化；跨标签页/详情弹窗写入 `car_list` 后按远程修订号重建状态/星级索引，并按索引补齐/清理卡片状态标签（只动收藏/已观看/已屏蔽三类标签）。
- **多栏计数实时**：其他筛选栏切换后，预加载栏计数按「被其他栏隐藏」的卡片集合即时重算。
- **基础过滤不再冲掉筛选**：`filterMovieList` 在 hide 模式下改用多栏交集裁决显隐，列表重过滤不会把筛选栏隐藏的卡片重新显示。
- **状态/清单联动提速与健壮性**：`getCar` 单条查询不再深拷贝整表；状态标签增量刷新先读完数据再一次性替换 DOM；「收藏 → 已读」移出非保护清单不再空等约 3 秒轮询，DOM 不可用时直接按本地关联走服务端并即时置灰勾选框；评分条缺失时清单自动收藏经事件兜底触发；程序化推送后重取「想看/已看」基线，避免下一次原生点击漏判。

## v1.53.0

> 本次发布同步合并自 `v1.50.0` 以来的全部演进（含 `v1.51.0`–`v1.52.0`：JavDB 四栏三态筛选交互与去背板无框布局、清单标签永久合批实时同步、MissAV 筛选三态交互与 Nord 暗色无框升级，详见下方各版本条目）。

### 新增（MissAV 同步显示 JavDB 归属清单与 MissAV 自身收藏状态，doc/75）

- **JavDB 归属清单跨站同步与卡片独立展示区**：
  - 在 `VltDb` 全部写入事务（勾选/取消、清单删改名、对账、导入）挂载变更回调，`CarListReaderPlugin`（含 JavDB 详情页 iframe）通过独立 GM 跨站通道 `jhs_vlt_lists_data`（gzip+base64 紧凑快照 + 单调修订号）自动合批发布，设置面板「MissAV 同步 → 立即同步」与菜单命令同步推送。
  - `MissAV-CarStatus` IndexedDB 平滑升级至 v3（新增 `vlt_cars` 与 `missav_saved` 仓库，零损兼容已有 `cars`/`sync_meta`）。
  - 在每个 MissAV 卡片（`.thumbnail.group`，兼容初始页与瀑布流追加）底部单独渲染 `.jhs-missav-card-meta` 信息区，绝不遮盖视频封面；右侧按 JavDB 同款配色/新标签跳转/滚轮横向滚动展示归属清单（带 CSS `scroll()` 横向溢出边缘渐隐提示），无收藏且无清单时以暗色低对比度 `—` 占位对齐同行高度；`MissavVideoPreviewPlugin` 放行底部信息区点击避免误弹视频预览。
- **MissAV 自身收藏状态识别、同步与实时联动（含 iframe 预览弹窗）**：
  - 新增 `missav-saved-sync.ts`：支持同源 `fetch` 分页同步 `/{lang}/saved`（复用登录会话并带防重定向/风控误清库校验）、浏览收藏页自动校对、以及在视频详情页与 **iframe 预览弹窗内** 监听原生 `@click.prevent="toggleSave"` 按钮状态（`text-primary` vs `text-nord4`）并通过同源 `BroadcastChannel` 实时刷新父窗口列表页卡片。
  - 在卡片底部独立区左侧固定槽位展示玫瑰红实心心形 `MissAV` 徽标，与封面右上角 JavDB 状态徽标清晰区分。
- **MissAV 顶部多栏无框筛选栈**：
  - `MissavStatusFilterPlugin` 升级为 `.jhs-missav-filter-stack`（`状态:` / `MissAV:` / `清单:` 三栏 `subgrid` 对齐，三栏独立标记求交集，空栏自动隐藏），沿用共享三态交互引擎（左键包含/右键排除/本栏独立双击单选/栈空白处双击全清），并在 `MissAV:` 栏附轻量「同步收藏 / 刷新收藏」按钮。

## v1.52.0

### 新增与优化（MissAV 状态筛选交互与布局对齐 JavDB，doc/74）

- `MissavStatusFilterPlugin` 接入共享筛选交互引擎（`filter-chips.ts`），与 JavDB 筛选区功能完全同步：左键单击包含（OR）、右键单击排除（阻止默认菜单，支持同栏包含 + 排除混选）、左/右键双击芯片单选本项、双击筛选区空白处一键清空全部过滤条件，并支持零计数已选/已排除芯片保活清理、Enter/Space 键盘交互与 `aria-pressed`（`false` / `true` / `mixed`）。
- 同步更新 `missav-status-filter.css`：延续 MissAV Tailwind Nord 暗色子系统配色与无背板透贴风格，左边缘与原站标题及网格齐平，新增暗底红洗底删除线排除态、`:has()` 生效行标签轻强调、`@media (width <= 600px)` 窄屏单列堆叠与触控目标放大。

## v1.51.2

### 调整（筛选区去背板融入原站，doc/73）

- 移除 `.jhs-filter-stack`（及推荐浮层 `.jhs-weekly-recommend-filters`）的浅底背景、外框与圆角容器，使筛选区直接透贴于 JavDB 宿主画布；左侧四栏标签改为左对齐贴齐 `.tabs` 与 `.movie-list` 页面左轴，保留 `subgrid` 芯片列对齐、行间 `#ededed` / `#262626` 发丝线、统一暗色主题与移动端单列自适应，整体高度进一步收敛至 `155px`。

## v1.51.1

### 优化（筛选区整体布局精修，doc/72）

- `.jhs-filter-stack`（及首页每周推荐浮层 `.jhs-weekly-recommend-filters`）升级为统一边车工具容器（浅底 `#fbfcfd` / 暗色 `#1a1a1a`、1px 描边、6px 圆角、外间距大于组内行间距、空栈自动隐藏），四栏经 CSS Grid + `subgrid` 对齐左侧标签列（右对齐冒号）与芯片左边缘，并经 `:has()` 轻微强调正在生效筛选的行标签。
- 全四栏芯片统一 `inline-flex`、12px、`min-height: 26px`、`tabular-nums` 计数防抖与明暗双主题适配（消除暗色模式下前三栏白底白线与标签栏割裂问题），同时修复预加载激活态圆点与实底同色消失的问题。
- 新增 `@container jhs-filter-stack (inline-size <= 520px)` 窄容器单列堆叠布局与 `@media (pointer: coarse)` 触控放大（32px 高、8px 间距）。

## v1.51.0

### 变更与重构（四栏三态筛选交互 + 清单标签永久实时同步，doc/71）

- 移除清单筛选栏的模式下拉选择器（`<details>`）与自动刷新开关（`<label>`）及其全部状态存储和样式。
- 新增四栏共享三态筛选交互引擎（`filter-chips.ts`），统一覆盖「筛选 / 状态 / 预加载 / 标签」四栏（含首页每周推荐浮层）：左键单击切换包含（OR）、右键单击切换排除（阻止原生菜单，同栏混选按「包含且不命中排除」结算，排除态采用浅红洗底 + 危险描边 + 深红删除线双通道表态）；左/右键双击芯片清空本栏其余条件后单选该项（四栏彼此独立）；双击 `.jhs-filter-stack`（或推荐浮层筛选区）空白处一键清除所有过滤条件并刷新计数。
- 按「自动刷新永久开启」重构清单标签实时同步架构：`vlt-sync-listener` 彻底解耦 `VltTags` 并改用按 `(designation, action, association, time)` 的跨通道精确去重（修复旧全局 500ms 防抖吞并发多番号更新的问题）；`VltTags` 新增 50ms 合批 + 在途续跑的 `queueDesignationRefresh` / `refreshDesignations`；`broadcastSubscribe` 与 `VideoListsTagPlugin` 全链路接入 `AbortSignal` 随销毁自动清理。

## v1.50.0

### 新增（站点原生卡片标签筛选，doc/70）

- 新增 `SiteTagFilterPlugin`（列表页与首页「标签:」筛选栏）：实时提取卡片 `div.tags.has-addons` 中的站点原生 `span` 标签（排除脚本注入的收藏/已观看/屏蔽 `.status-tag` 与 `.jhs-status-tags` 兜底容器），不预设固定名单，按当前页面实际内容实时渲染芯片。
- 支持 OR 多选与「无标签」筛选；当前页无任何原生标签时不挂载空栏，瀑布流翻页或 DOM 变化自动挂载/刷新并保留已选状态（归零芯片保留以便取消，取消后自动清理）。
- 与清单/状态/预加载三栏统一按 `FILTER_BAR_PRIORITY`（10/20/30/40）入栈并通过 `filter-scope` 标记在主列表与首页每周推荐浮层组成严格交集，不误恢复基础屏蔽与未知脚本隐藏。

## v1.49.6

### 修复（增强 Top250 承载地址，doc/69）

- 增强入口、分类和年份使用网站现行高级检索地址 `/search_advanced`，不再导航到返回 404 的 `/advanced_search`；原站榜单仍按 `page` 翻页。
- 切换字幕后，后续分类、年份和翻页链接保留该选项，不改写网站自己的工具栏链接。缺少挂载容器时不弹移动端登录框或请求榜单。

## v1.49.5

### 修复（原站 Top250 翻页，doc/68）

- 原生 `/rankings/top` 的页码、上一页和下一页不再被拦截到高级搜索；键盘翻页也跟随原链接。
- 榜单外的 TOP250 主导航及旧「猜你喜欢」标签保留增强入口。增强榜单使用真实分页链接，只更新 `page`，保留分类、年份和字幕选项。

## v1.49.4

### 优化（恢复进度最小化，doc/67）

- 恢复批量评价与清单进度可最小化为悬浮按钮，释放页面遮罩与键盘拦截，保留原任务执行和离页提醒。
- 悬浮按钮显示实时处理数；本轮结束后闪烁提醒，点击展开同一窗口并清除提醒，待完成与停止状态不会误报成功；减少动态效果模式使用静态提醒。
- 主动打开的批量设置窗口（含其中的继续、重试）始终不提供最小化；快速收起展开不会停止任务或丢失进度。

## v1.49.3

### 修正（逐视频并发与多选清单，doc/66）

- 批量操作改为每部视频依次完成评价及全部所选清单，再处理下一部；清单支持多选，搜索不会丢失选择。
- 默认并发 2 部视频，可在基础配置的「批量操作并发视频数」修改，保存后对下次开始或继续执行生效。
- 自动恢复先原子取得跨页执行权再开窗；其他页面仍在执行时不误判中断、不重复唤醒，不依赖心跳超时接管。
- 评价网络锁细分到视频，账本与本地准备只持短锁；详情快捷、自动对账、后台与组合评价保持同视频互斥；自动对账拿锁后重读两端，跳过已完成或过期判断。
- 多清单逐关联记录成功、失败及路由，旧单清单日志自动迁移；停止等待在途确认，继续只补未完成步骤，成功数按完整视频统计。
- 全量 75 个测试文件 / 917 项通过；隔离浏览器实测默认2、修改3、双标签不重复恢复、两份清单、停止继续及新详情页自动对账不重复提交。未操作真实 JavDB 账户。

---

## v1.49.2

### 优化（评价与清单同批配置，doc/65）

- 视频流「评价与清单」窗口可同时设置收藏或已读0–5星及聚合清单，一次开始即可执行；默认不修改评价，原快捷评价按钮保留独立操作。
- 组合配置完整预写后再准备评价，稳定身份和独立阶段保证恢复时不重新生成较新评分；评价待确认与清单成功分别显示。
- 本地读改写共用短锁，组合评价提交前检查最新状态和意图，避免覆盖后来评分；同毫秒排队组合仍按登记顺序执行。
- 大批评价回执在任务日志确认交接前保留；清单失败或手动停止后继续原组合记录，窗口关闭后刷新卡片评价并保留勾选。
- 全量 71 个测试文件 / 863 项测试通过；未部署或执行浏览器验收。

---

## v1.49.1

### 修正（批量清单范围、聚合与手动停止，doc/64）

- 批量清单只阻塞同步本次目标视频的未完成评价；其他视频继续后台异步，同版本重叠执行不重复推送。
- 清单选择复用详情页聚合规则，只显示逻辑名称；自动按序号和容量分配，全满续建下一编号，移出覆盖组内关联；具体路由和未知创建记录可恢复。
- 进度窗增加「停止执行」与「继续执行」：点击停止即保存暂停意图，已发请求完成确认后停止下一项，未完成项目不计成功；手动停止不自动重启，重新打开窗口仍可继续原操作。
- 暂停字段和路由分别保护，旧执行快照与较早排队的继续请求不能覆盖较新的停止；评价删除预查询期间停止也不会继续发送删除请求。
- 全量 68 个测试文件 / 804 项测试通过；未部署或执行实站浏览器验收。

---

## v1.49.0

### 新增（批量视频清单与恢复，doc/63）

- 视频流多选后可批量加入或移出网站清单，支持搜索清单；开始后显示不可关闭的执行进度。
- 先持久化预写完整意图，网站权威状态确认且本地关联提交后才计成功；失败与未知状态保留恢复记录，重新加载或联网后自动核对续做，也可立即重试。
- 同步处理已登记且未完成的批量评价，等待在途请求并回读网站确认；旧评价意图和旧回执不会覆盖新操作，失败账本不被容量清理淘汰。
- 增加跨标签互斥、严格日志读写校验及请求超时，保持已有影片详情数据与批量评价按钮行为。
- 详情与批量清单、自动补推及快照回写共用最新关联意图保护，排队时间不反转操作顺序；批量拉黑同步统一为已读零星，避免补同步误判为过期收藏。

---

## v1.48.12

### 优化（推荐浮层独立筛选，doc/62）

- 隐藏推荐标题中的原生「收起到下次更新」链接，保留浮层自己的关闭与侧栏开关，不触发站点持久收起。
- 推荐浮层增加与主流同款的清单标签、状态/星级、预加载筛选；各自计数、选中和模式只针对推荐，主页面与浮层互不干扰。
- 多栏筛选按隐藏标记形成交集，清空单栏不误显示其他筛选或基础屏蔽隐藏的卡片；内容与评分索引更新后保留已选条件并刷新计数。
- 新增 35 项回归，56 个文件 / 623 项测试通过。

---

## v1.48.11

### 修复与优化（推荐卡片完整解析，doc/61）

- 推荐视频复用普通卡片的状态/屏蔽规则、清单标签、评分、翻译和点击处理；晚到卡片及同番号多实例自动补齐，主流排序、翻页、批量选择和筛选统计保持独立。
- 推荐预加载仅在浮层打开时调度；反复开关与主流同番号共用请求任务，结果及取消同步徽标，关闭后未执行的推荐独占任务跳过。
- 标题只显示「每週推薦(週一/四更新)」前半，隐藏更新时间后缀；销毁时恢复原始文本。
- 拆分预加载展示/观察器与同番号定位模块，保留既有 API；新增 44 项回归，52 个文件 / 588 项测试通过。

---

## v1.48.10

### 优化（每周推荐停靠侧栏，doc/60）

- 「每周推荐」仅在首页显示，入口移入本脚本侧栏最上方，沿用其他侧栏按钮样式，并以间距和细线与操作区分隔；窄屏横排时对应显示为竖向分隔。
- 调整「加载全部」的停靠位置，首页排在推荐之后；侧栏刷新不会移除推荐按钮，原推荐区域不再留按钮占位。

---

## v1.48.9

### 适配（首页每周推荐浮层，doc/59）

- 首页「每周推荐」默认收起，点击入口按钮显示可滚动浮层；支持关闭按钮、再次点击入口、点击外部与 Esc 关闭，并提供窄屏、暗色和键盘焦点样式。
- 移动原生标题到推荐容器的连续节点，保留自身事件与动态内容；结构不匹配时保留原页面，销毁时还原原位置。
- 推荐与主列表的状态/清单/预加载筛选、计数、排序、批量操作和下一页追加隔离，避免隐藏推荐或把推荐卡片混入主列表。
- 本地构建及自动化回归通过；实时 Chrome 连接受阻，推荐原生交互与真实布局仍需站点复测，详见 doc/59。

---

## v1.48.8

### 修复（备份完整恢复与真实落盘校验，doc/58）

- 修复 `localforage.iterate` 回调返回 Promise 导致只复制首键：改为逐键等待写入并从主库回读校验，写入失败时补偿本次涉及的键，保留备份未涉及的原数据。
- localStorage、GM 与持久数据恢复错误不再吞掉；GM/localStorage 写后回读，持久 namespace 从真实后端核验，不以内存镜像代替落盘结果；数据迁移未完成也不会报告成功。
- 本地及云端恢复全部校验通过后显示明确结果，点击确定才刷新；校验或附加存储失败时不显示成功、不自动刷新。
- 新增 36 项回归，全套 **46 文件 / 505 用例**通过。新增 `bun run verify:restore:browser`：隔离 Chrome 真实 IndexedDB 验收 7 场景，包括明文/V1/V2、本地入口、主库/GM 丢写及 **28,445,950 字节**完整恢复。

---

## v1.48.7

### 修复（Git 大备份恢复与格式识别，doc/56）

- **大文件读取**：Contents API 的 raw 请求仍返回元数据时，按首次文件 SHA 回退同一已配置 API 的 Git Blobs 接口；拒绝缺失正文的响应，不使用返回的下载 URL 外跳携带 Token。
- **三个入口统一解码**：本地导入、云端导入和下载共同兼容明文 / 旧 Caesar / V2 AES-GCM；明文不再被错误解密，旧格式仅在前后标记匹配时解密。
- **导入前校验**：拒绝 Git 文件元数据、非对象、损坏内容和未知 AES 版本；缺口令或错口令给出明确提示。旧版已经错误下载的文件需更新脚本后重新下载，不能据元数据伪造恢复。
- 新增 **41 用例**，全套 **44 文件 / 469 用例**通过；含 28,445,950 字节合成大文件与三个入口的确认、附加存储、失败零写入接线回归。

---

## v1.48.6

### 无障碍 / 动效 / 主题化收口（impeccable 批处理，doc/55）

- **开关命中区与标签联动**：`.jhs-toggle` 视觉仍 40×22，用透明 `::after` 把命中区括到 **40×44**（旋钮占用 `::before`）；设置弹层与快捷浮层的行标签改为 `<label for>`（`SettingRow.controlId` / `Row.htmlFor`，共 11 个开关行），点标签文案即切换；问号提示图标留在 label 外，点提示不误触控件。
- **减动策略改「减少而非抹平」**：`prefers-reduced-motion: reduce` 下停掉循环与一次性入场动画、把 10 处位移过渡（`transform`/`width`）摘成立即到位、滚动改即时，**保留**颜色 / 底色 / 描边 / 阴影 / 透明度 / 填充的状态过渡；删除 `rating-bar.css` 里与全局重复的作用域版本。
- **问号提示收敛为单一实现**：两处逐字相同的 CSS（`.jhs-tooltip-icon` / `.jhs-qs-tip`）合并为 `tip-icon.tsx` + `.jhs-tip-icon`（`role="img"` + `aria-label` 与 `data-tip` 同源）。
- **对比度修正**：信息性文本 `#999`（白底 2.85:1）5 处改 `--jhs-color-text-secondary`（4.69:1）；浅底危险文字 `#f40`（3.45:1）3 处改 `#dc2626`（4.83:1）；序号/时间戳、非文字分隔线与四个移植保真组件的 `#f40` 按登记用途保留。
- **修复既有缺陷（CSS 注入静默失效）**：v1.28.15 的注释格式化把样式表标记补成 `/* X */` 而替换串未同步，导致 `__HIDENAV2__`（`?hideNav=1` 隐藏原站导航）与 `__SCROLLBAR__`（自建滚动容器样式）两处注入**从未生效**。占位符现单点声明在 `style-injector.ts`，`main.tsx` 改用 `fillCssPlaceholder`，新增契约测试守住形态；两处注入恢复生效。
- **设计系统文档**：`DESIGN.md` 新增 **The Contrast-On-Subtle Rule** / **The Danger-On-Light Rule**（含移植保真豁免）、The Declared-Not-Wired Rule 增补实测存量、Typography 标明平台回退字体；`.impeccable/design.json` 随 DESIGN.md 重新生成（narrative 逐字保真核验通过）。
- 用例 419 → **428**（新增 `setting-switch-hit-area` 6 例、`css-placeholder` 3 例）；组件 139 → **140**（新增 `tip-icon.tsx`，核心模块仍 67）；`eslint` / `stylelint` / 四门禁 / `tsc -b` / `vite build` 全部通过。

---

## v1.48.5

### 删除（列表页按钮组组件，doc/52）
- 删除 \`ListPageButtonPlugin\` 及其模板组件 \`components/misc/menu-button-box-html.tsx\`：用户实机确认六个入口（打开待鉴定/打开已收藏/新作品检测/演员黑名单/加入黑名单/排序切换）在所有列表页均未使用。
- **保留排序能力**：\`sortItems()\` 迁入 \`list-page-plugin\`（其唯一活调用点），站点选择器改走注册表；\`waitCheckCount\` 设置项与 \`.jhs-toolbar-menu-btn\` 样式仍被设置面板/详情页按钮组使用，均保留。
- 计数同步：插件 44 → 43（JavDB 38；§1.1 21），组件 140 → 139；选择器基线随删除收紧到 85 文件 / 258 处。
- 无残留引用；\`bunx tsc -b\` / 419 用例 / 四门禁 / 构建全部通过。

### 修复（设置弹层 polish，doc/53）
- \`.jhs-qs-tip\` 问号提示补 \`role="img"\` + \`aria-label\`：读屏此前只念「问号」，提示内容不进可访问名称树；可访问名称与视觉 tooltip 同源（同一 \`tip\` 变量喂 \`data-tip\` 与 \`aria-label\`）。
- \`cache-panel\` 两处**信息性文本**（缓存总量、说明段）从 \`ink-muted #999\`（白底 2.85:1；DESIGN.md 登记用途为占位/禁用/时间戳）改为 \`var(--jhs-color-text-secondary)\`（4.69:1）。
- 复核结论：critique 快照（2026-09-25 设置弹层）两条 P1 —— 危险动作确认框、侧栏键盘/读屏 —— 已由 doc/249/doc/248 实现，本轮补证不重复劳动。
- 2 文件 +5/-3；真实渲染管线断言通过（提示图标 5/5 有可访问名、缓存面板 2/2 走令牌、无 \`#999\` 残留）。

## v1.48.4

### 调整（首页两处 DOM 收敛，doc/51）
- **隐藏站点原生「大封面 / 小封面」切换**（首页）：用注册表新键 \`listCoverSizeSwitch\`（\`:has(a[href*="vft=1"])\` 语义定位，不靠 \`:nth-child\`）+ CSS 占位符按页面注入；非首页不注入、站点 DOM 不做改动，可随时回退。
- **本脚本按钮组不在首页显示**（新作品检测 / 加入黑名单等）：\`list-page-button-plugin.handle()\` 增加 \`pageContext.isHomePage\` 守卫；其它列表页行为不变。排序能力不受影响（\`sortItems\` 不依赖按钮组 DOM）。
- 抽出 \`isJavdbHomePath()\`，\`detectPageContext\` 与 main.tsx 的按页面 CSS 共用同一判定。
- 用例 416 → 419（\`page-context-home\` 新增 3 例：首页路径判定与同源性）；报告了按钮组在其它列表页的覆盖面，未删除组件（等确认）。

## v1.48.3

### 修复（三根筛选栏顺序错乱，doc/50）
- doc/49 后布局正常，但顺序错：应为 **筛选（清单标签）→ 状态（状态标签芯片）→ 预加载（外站预加载）**，实测首页被挂成 状态 → 预加载 → 筛选。
- 根因：三根栏各自解析锚点直插，插件并发执行 → 顺序取决于挂载先后；插入方位这份规则被复制了三遍（预加载栏还额外「主动搬到状态栏之后」）。
- 修法：新增**顺序权威** —— 统一栈容器 \`jhs-filter-stack\` + \`FILTER_BAR_PRIORITY\`（vlt 10 / status 20 / preload 30）+ \`mountFilterBar()\`（按优先级插到第一个更大优先级之前）。三处调用方只声明自己的优先级、不再解析邻居；预加载栏那条重复的挂载链与「搬位置」逻辑整体删除。
- 新增 3 条顺序用例（**逆序挂载仍得正确顺序**、容器只建一次且与列表同层、无锚点不建空容器）：41 文件 / 416 用例；选择器基线收紧到 86 文件 / 262 处。

## v1.48.2

### 修复（首页筛选栏插进卡片网格导致布局错乱，doc/49）
- v1.48.1 让清单标签筛选栏挂上了（`vltBar: true`），但页面布局错乱：新增的「宽松式标签栏」回退把插入点带到了**卡片网格内部**的那个 `.tabs.is-boxed`，而两处插入都是「插其后」→ 两根栏成了网格项。
- 修法：挂载类型由「元素」升级为**挂载点（目标 + 方位）**，规则收成一处（`applyListMountPoint`）：演员标签区/结构式标签栏 → 之后；**影片列表容器 → 之前**（与列表同层，绝不落进网格）；页面容器 → 顶部。删除宽松式键 `tabsBoxedLoose`，`stf-ui.doBuild` 里重复的 matches 方位判断一并删除。
- 新增用例改为断言**方位与同层性**（`list.contains(bar) === false`）—— 只断言"元素存在"挡不住这类问题。41 文件 / 413 用例；选择器基线收紧到 86 文件 / 267 处。

## v1.48.1

### 修复（JavDB 首页「清单标签筛选栏」不显示，doc/48）
- 现场定位：装 v1.48.0 后首页实测 `{ml:1, items:40, tabs:1, stfBar:true, vltBar:false, batchSide:true}` —— 首页是列表页、容器与 40 张卡都在、状态标签芯片栏与批量栏都挂上了，**只有清单标签筛选栏没挂**。
- 根因：两处挂载链能力不同 —— 状态标签栏有「结构式 → 容器兜底 → 10s 强挂」，而清单标签栏只认结构式 `body > section > div > div.tabs.is-boxed`；首页该元素存在（计数 1）但**不在这一层**（结构式计数 0），于是清单标签栏静默 `return`。
- 修法：把「列表页筛选栏挂载锚点」收成共享单点 `core/util/site/list-mount.ts`（结构式 → 宽松式 → 内层容器首子元素 → 外层容器首子元素），两处栏共用同一锚点（因此始终相邻）；注册表新增 `tabsBoxedLoose`/`sectionList`/`sectionListInner` 三键；`vlt-plugin` 在列表变更且栏仍缺席时重试挂载。
- 顺带修正：`list-page-plugin.checkDom()` 的守卫仍是 `window.isListPage`（doc/47 漏改），改为 `isVideoListContext()`；容器缺失时由 `clog.error` 降为 `clog.debug`。
- 新增 5 用例（41 文件 / 412 用例）；`check:selectors` 基线收紧至 87 文件 / 268 字面量。核心模块 66 → 67。

## v1.48.0

### 修复（番号匹配口径统一，doc/47）
- `car_list` 的 `updateCarInfo` / `removeCar` / `batchRemoveCars` 三处历史上固定精确匹配，不跟随 `caseInsensitiveCarNum`（默认开），而读取路径（`getCar` 等）跟随 —— 造成「**能读到却删不掉**」：详情页取消想看/已看后记录留在清单、历史面板批量删除静默失败、`updateCarInfo` 直接抛错。现三条路径改为与读取同口径；开关关闭时退回精确匹配。新增 7 用例。
- 外站访问计数的 legacy 键 `jhs_external_visit` 未列入持久数据迁移清单 —— 持久存储激活后旧数据读不到；补入 `MAP_SPECS`。

### 修复（跨站同步载荷协议，doc/47）
- 设置面板「同步到 missav」自建全量载荷（**缺 `revision`/`mode`/`ready`**、`hwm`/`ts` 用墙钟），消费端只能回退 `ts` 当修订号写水位线，且不写修订号指针、不裁剪增量日志。现与自动全量同步共用 `car-status-publish.publishFullSnapshot` 唯一构造点：协议完整载荷 + 修订号分配器 + 指针/日志侧效应一次做齐。新增 8 用例（含 gzip 真实压缩）。

### 新增（JavDB 首页显示过滤/筛选组件，doc/47）
- 历史复核：原脚本无页面门控（`@include javdb*.com/*`），站点参考把 `/` 列为列表页且筛选栏挂载点命中 —— 首页**一直**展示卡片过滤、状态标签芯片筛选栏、清单标签筛选栏。
- 现状代码把三者同时押在一次性 DOM 检测上（`.movie-list` 出现前判定为 false 就整体不执行且不重试）。现引入页面类型 `home`：JavDB 首页（pathname 为 `/`）在未检出列表容器时记为 `home`，三个组件显式放行（容器存在时仍走 `list`，不影响其它 `pageTypes:['list']` 插件）。新增 4 用例。

### 重构（遗留项收敛，doc/47）
- CSRF 令牌读取 5 份实现 → `core/util/site/csrf.ts` 单源（含表单兜底具名变体）。
- `isVideoDetailPath` 从 `missav-status-filter` 迁到 `core/util/site/missav-paths.ts`，消除一条跨插件内部 import。
- `STATUS_LIST` 改由 `constants/status.ts` 的动作常量派生（顺序不变，列存协议顺序保持）。
- 遗留项 #1/#4/#5/#7 与 FC2 前缀、缓存键三表派生本轮明确推迟并记录理由（doc/47 §3.2）。
- 核心模块 64 → 66；测试套件 37 文件 / 388 用例 → **40 文件 / 407 用例**。

## v1.47.6

### 重构（领域驱动重构试点：番号身份共享内核，doc/46）
- **新增领域层** `src/core/domain/car-num.ts`：番号（影片身份）的归一化 / 等价判定 / 西方格式**单点权威**，纯函数、零基础设施依赖。三种具名策略对应三套真实口径——`upper`（存储键：trim + 大写）、`rating`（评分键：+ 空白转连字符）、`path`（MissAV 页面形态：末段 / `FC2-PPV-<数字>` / 前两段）。
- **收敛重复实现**：迁移前同一条规则有 8 处实现、3 套口径（`external-visit-ops`、`car-status-columnar/db/journal`、`rating-utils.normalizeCode`、`missav-renderer.normalizeCarNum`、`base-plugin._formatWesternCar`）。现已全部删除本地实现，改为引用领域层；下游依赖方的 `MissAV 番号归一` 也改从领域层取，顺带消除 1 条跨插件内部 import。
- **业务规则出基类**：`BasePlugin._formatWesternCar` 下沉领域层，插件基类不再承载业务规则；`car-list-ops` 的 5 处内联大小写三元改为显式的 `carNumEquals` / `carNumKey`。
- **不改变业务行为**：`caseInsensitiveCarNum` 在 `updateCarInfo` / `removeCar` / `batchRemoveCars` 三处原本就是精确匹配，本次**只标注不修**（差异写进 doc/46 §3.2，是否统一属产品决策）。
- **门禁棘轮收紧**：`check-structure` 删除 4 条早已降到硬上限以下的过期 file-ceiling（实际 500/421/421/283 行），`DIR_CEILINGS` 中 `src/styles` 38→37、`src/core` 28→26。
- **验证**：新增 18 用例（37 文件 / 388 用例全绿）；另做一次性等价性模糊比对（重构前实现逐字复制 vs 领域函数，60,023 条随机语料 + 20,000 组格式组合，共 **100,023 次比对 0 差异**）；`tsc` / `eslint` / `stylelint` / 四项门禁 / 构建全部通过。核心模块 63 → 64。

## v1.47.5

### 新增（视频详情页外部站点访问次数统计，doc/45）
- **统计口径**：只有**真实外跳**才计 1 次——站点按钮已解析出可跳转 `href`（非空、非 `#` 占位），且是左键/中键/Ctrl+点击这类会真的打开外站的操作；未解析出链接的点击不计。计数发生在**点击时**，不在预加载/缓存写入时：列表页预加载与详情页探测共用 `otherSite` 缓存键空间，在缓存写入处计数会把每次预加载都算成一次访问。
- **防重复**：`document` 捕获阶段委托 + 模块级幂等绑定（`loadOtherSite` 会反复重建按钮 HTML，元素级监听会重复绑定）+ `WeakSet` 标记已处理事件对象（重复事件/事件重放不重复计数）；重复容器里的副本因自身无 `href` 而天然不计。
- **持久化**：新增持久数据 namespace `externalVisit`，一条记录 = 一个视频（`{ total, bySite, updatedAt }`，键为归一化番号），用**单条写入**而非整表替换——不复用 `otherSite`（那里的预加载走 `replacePersistentMap`，会覆盖成丢失更新）。namespace 已登记 `PERSISTENT_DATA_NAMESPACES`（漏登记会让备份导出/导入静默丢弃）。
- **展示**：详情页 `#otherSiteBox` 内新增汇总行「外部访问 共 N 次」与每个站点按钮内的计数徽标；站点为 0 时徽标隐藏、总计为 0 时整行隐藏（不占位、不显示「0 次」）；点击后**同步**读回并就地刷新所有副本，无异步过期窗口。
- **降级**：读取失败按零值展示并记日志，且**不写入**（宁可少计一次，也不把历史计数覆盖成从 1 开始）。徽标用白底 + 正文色，对比度不随按钮结果色（绿/黄/红）波动。
- 核心模块 62 → 63；新增 8 用例（36 文件 / 370 用例）。

## v1.47.4

### 清理（无引用模块与遗留资产，doc/43）
- **删除 7 个零引用文件**（全库 import 图核实：`from`/`import()` 规格化说明符命中数 = 0）：
  - `src/core/image-preview.tsx` —— 悬浮大图预览类 `ImagePreview`；其唯一初始化点 (`hoverBigImg`) 已在 doc/04 移除，此后无任何构造点。
  - `src/components/image-preview/image-preview-error.tsx`、`image-preview-img.tsx` —— 只被 `core/image-preview.tsx` 引用。
  - `src/styles/image-preview.css` —— 只被 `core/image-preview.tsx` 以 `?raw` 引用（含 `/* __Z_INDEX__ */` 运行时占位符）。
  - `src/core/list-dom-bus.ts` —— `ListDomBus`（Runtime V2 候选基础设施，doc/142 引入，从未接线）。
  - `src/components/misc/url-auto-link.tsx` —— `UrlAutoLink`（日志链接化已由 `logger-log-entry.tsx` 内联实现）。
  - `src/components/setting-panels/hr-style.ts` —— `HR_STYLE`（已被 `.jhs-setting-section` 取代）。
- **文档与门禁同步**：`docs/plugin-catalog.md` §2 核心模块 64 → 62（顶层 28 → 26，删 `list-dom-bus.ts`、`image-preview.tsx` 两行）；`AGENTS.md` §3.4 计数 63 → 62（顶层 26 + 子目录 36）、§3.5 组件 141 → 140、§9.4 删除对已删 `image-preview.css` 占位符的引用；`scripts/site-selector-baseline.json` 移除已删文件条目。版本 1.47.3 → 1.47.4。

## v1.47.3

### 修复（合并行「取消」静默失败，doc/41）
- **doc/13 缺陷收口**（2026-09-16 现场：合并行取消后 UI 变未勾选、服务端未移除，反复操作清不掉）：根因是动作端与展示端共用 `findNativeInput`——查找失败时取消被静默跳过，而展示端把查不到的成员当作「未含片」重算成未勾选。修复三点：① `removeFromGroup` 原生派发失败时重试一次，仍失败改走 VLT 服务端管线直连兜底（`enqueueServerCheckboxMutation(..., false, null, true)`，服务端先行、本地镜像随后；未解析成员按本地关联纳入取消范围）；② `liveMembers` 区分「未含片」与「状态未知」，未知成员不再被静默丢弃（合并行保持半选，不伪装成已取消）；③ 加入路由与本地 `VltDb` 关联交叉校验，原生勾选态滞后时不再把同一影片塞进组内第二个清单。新增 13 用例（35 文件 / 362 用例）。
### 修复（发布链路与版本双源，doc/42）
- **Release 说明提取修复**：`release.yml` 的 awk（首个 `## v` 到下一个 `^---$`）在「条目间无 `---`」的现行格式下会一次吞掉 34 个版本 / 243 行（本地实测复现）；改为「首个 `## v` 到下一个 `## v` 前」，并清理 CHANGELOG 顶部空 `## v1.46.9` 标题（正文归位）、合并历史重复的 v1.13.3 双标题。
- **版本双源对齐**：`package.json` version 与 `vite.config.ts` `userscript.version` 同步至 1.47.3；新增 `bun run check:version` 门禁防再次漂移。
- **文档欠档补齐**：补写从未落盘的 `docs/33-batch-ui-layering.md`（commit 15835d2 声称“补 doc/33”但漏加文件；docs/34、docs/35、README 均已引用）；README 索引补 40/41/42 行。

## v1.47.2

### 新增（内置缓存诊断探针，doc/40）
- **背景**：油猴脚本跑在**沙箱**中，devtools 控制台（页面主世界）读不到 `storageManager`（实测 `TypeError: ... reading 'getSetting'`）→ 「控制台手打探针」路线不可行，诊断入口必须内置。
- **新增**（`core/plugin-diagnostics.tsx`，与「📊 插件诊断」并列的 GM 菜单）：
  - `🧪 缓存诊断 ①：记录当前状态` —— 读一次设置（填充缓存）并记录「帧 / 缓存是否就绪 / 读取耗时」到 GM 存储；
  - `🧪 缓存诊断 ②：检查是否被清` —— 对比快照与当前缓存，输出 `OK/BAD/WARN` 判据报告进日志面板 + 复制到剪贴板。
- **判据**（复核 doc/39 修复）：iframe 操作后父页设置缓存仍 `已就绪` + 读取 ≈ 内存量级 → 修复生效；若为 `空` 且耗时偏高 → 仍走 IndexedDB。
- 探针只**读** `StorageManager` 的运行时字段 `cacheSettingObj`，不写任何数据；新增 7 用例（合计 34 文件 / 349 用例）。
## v1.47.1

### 修复（打开新视频弹窗不再等旧操作落库，doc/39）
- **根因**：列表页卡片点击的打开路径在 `openPage` 前有一次 `await storageManager.getSetting('dialogOpenDetail', YES)`；该读取本应命中内存缓存，但 `main.tsx` 的 `storageRevision.onRemoteChange` 对**任何**远程变更都执行 `clearSettingCache()` —— 于是详情页 iframe 每写一次 car_list 就把父页设置缓存清掉，下一次点卡片的设置读取落成真正的 **IndexedDB 读**，而同源 IDB 读写串行、必然排在写事务之后 → 弹窗必须等旧操作落库完成。
- **修法**：修订号拆为「数据 / 设置」两条 —— `StorageRevision.incrementSettings()` + `onSettingsChange()`；新增 `core/storage-cache-invalidation.ts` 的 `invalidateCachesFor('data' | 'settings', target)`，`main.tsx` 分别注册两个回调（数据写入只清 car_list/屏蔽清单缓存，设置写入只清设置缓存）。`saveSetting` 改用 `incrementSettings()`。
- **副作用清理**：设置变更仍可跨帧传播（不再依赖那条实际无监听者的 `clean_cacheSettingObj` 广播）。
- 新增 4 用例（数据写入不清设置缓存 = 根因回归），合计 33 文件 / 342 用例。
## v1.47.0

### 新增（视频操作同步状态面板，doc/38）
- **持久化逐条同步记录**（`setting/jhs-sync/op-sync-records.ts`）：每条 = （番号 × 操作），状态机 `pending → running → success | failed | cancelled`，同时存**插件侧状态值**（kind + score）与**网站侧同步结果**（state / attempts / error / origin / 时间）；GM 单键存储、容量 400 优先淘汰最旧终态、坏数据过滤；不进备份（可重建的派生状态），不改 schema。
- **设置新增「🔁 操作同步」面板**：摘要（待推送/推送中/已同步/失败/已取消）+ 逐条表格（番号 · 插件侧状态 · 网站同步状态含失败原因 · 尝试次数 · 更新时间 · 操作）+ 工具条（🔄 刷新 / ↻ 重试全部失败 / 🧹 清理已结束）+ 行内（↻ 重试 / ✕ 取消）；刷新同「插件诊断」范式（快照 + 按钮，不用 MutationObserver）。
- **记账接入**：`lp-batch-sync` 入队即登记、推送前 `running`、成功 `success`、失败退回 `pending`、重试耗尽 `failed`（缺 videoId 的跳过项也记账，不再无声消失）；详情页收藏/已读/拉黑三条路径带 `origin: 'detail'` 记账。
- **操作语义**：重试按记录重新入队（走同一条推送路径）；取消只停止远端推送并置 `cancelled`，**不回滚**本地 car_list 状态；失败同样保留本地状态（开页自动校验兜底）。
- 新增 17 用例（记录状态机/查询/容量淘汰/容错 + 表格渲染），合计 32 文件 / 338 用例。
## v1.46.33

### 变更（详情页状态操作不阻塞，doc/37）
- **关页不再等网络上传**：`favoriteOne` / `hasWatchOne` / `filterOne` / `quickBlock` 在 `closePage()` 前原等 `waitForPendingPush()`，而该 pending 同时覆盖「本地 journal 写入」与「全量快照 POST 上传」→ 关闭详情页（列表页 iframe 弹层）被网络阻塞，连带「开下一个视频弹窗也慢」。现拆为 `pendingJournal`（本地持久化，毫秒级，关页只等它）与 `pendingPush`（含上传）；未传完时修订号大于已同步修订号，下次页面加载按 `needsSync` 门控自动续传，不丢数据。
- **站点推送失败不再静默**：`dpb-rating-api.tsx` 三处 `.catch(() => {})` 改为 `clog.warn` + 非阻塞 `show.error`（本地状态不回滚，开页自动校验会重试推送），使“是否落实为成功”可见。
- **不改动**：插件自带快捷评分条本就是「本地写入 → 广播 → 立即刷新状态标签 → 站点推送挂串行链不 await」，未做改动；存储 schema 仍为 6。

## v1.46.32

### 修复（impeccable polish）
- **星标黑框**（doc/36 §7.1）：参照实现的星是 `<span>`（无 UA 装饰），本项目用 `<button>` 保留键盘可达，而 `rating-bar.css` 的 `.jhs-star` 未抹掉按钮默认的 `border: 2px outset` 与底色 → 每颗星一圈黑框。现于列表页侧补齐 `appearance: none` / `border: none` / `background: none` / `font-family: inherit`，并给星补显式 `:focus-visible` 焦点环（仅键盘触发）。
- **字体一致性**：三个动作按钮补 `font-family: inherit`（`<button>` 默认不继承页面字体栈）。

## v1.46.31

### 修复 / 优化（实测反馈六轮）
- **批量操作条与详情页快捷评分条完全同构**（doc/36）：星与三态按钮**删除本地紧凑类**，改用 `rating-bar.css` 的 `jhs-star` / `jhs-fav-btn` / `jhs-read-btn` / `jhs-block-btn`（星 26px；按钮 `padding 5px 16px`、14px 字、6px 圆角、灰描边），结构改**两行**（星行 + 动作行 `jhs-lp-batch-actions`），文案对齐参照（`♥ 收藏` / `已读` / `🚫 拉黑`）。`lp-batch.css` 只保留容器/计数/禁用态。
- **列表页补注入 `rating-bar.css`**（`ListPagePlugin.initCss()`）：该样式表原本只在详情页注入，否则列表页这些类名无样式。
- **修正星级悬停预览**：原先仅靠 CSS `:hover` 只亮一颗；现补 `bindStarPreview`（与详情页逐行同构）—— `pointerover` 时**第 N 颗及其前面全部**加 `is-preview`，`pointerleave` 时清除。
- 新增 2 用例（30 文件 / 321 用例）。

## v1.46.30

### 修复 / 优化（实测反馈四、五轮）
- **修正 DOM 结构嵌套**（doc/35）：`LpBatchSideBar` 根节点原本自带 `jhs-lp-batch-side`（它本来就是容器），doc/34 改为「控制器建容器 + 组件写入其内」后出现同名嵌套（内层再带一份列布局与固定定位）。现改为返回 **Fragment**，四枚按钮成为容器的直接子元素；新增断言禁止自带容器类/`<div>`。
- **恢复浮窗操作条**：`.jhs-lp-batch-layer` 的 `position: fixed`（底部居中）与 `.jhs-lp-batch-bar` 的圆角+双影面板样式被 doc/32 误删、doc/33 未恢复，导致操作条落在页面最下方。现已恢复，并清理停靠态遗留规则（`sep`/`group`/`a-normal` 已无引用）；层设 `pointer-events: none` + 面板 `auto`，透明区不挡卡片。
- **新增响应式（≤768px）**：左侧选择栏转为**底部横排**（触及 44px、可横滚）；操作条上移到其**上方**并占满宽度、内容居中可换行；按钮/星星在窄屏加大到 32px/22px。
- 重写 `lp-batch.css`（含 `stylelint --fix` 后复核 0）。

## v1.46.29

### 修复 / 优化（实测反馈四轮）
- **「加载全部」位置修正为组内第一位**（doc/34）：停靠从 `appendChild` 改为 `container.prepend(btn)`（+ CSS `order: -1` 双保险），与「请求列表 / 全选 / 反选 / 清空」同组且排首位。
- **修复被选择按钮盖住 + 不对齐**：停靠形态改为**显式复位几何**（`position: static; inset: auto; width: 100%` + 紧凑尺寸）—— 父容器带 `transform`，残留的 `position: fixed` 会以容器为包含块定位从而压住下面的按钮；不再依赖浮层规则“恰好被 `:not()` 排除”。
- **侧栏改为只渲染一次**（`ensureBatchSideBar`）：选择组是静态结构，只同步「清空」禁用态，不再重写 DOM → 停靠按钮不再有被冲掉的风险（原槽位方案随之移除）。
- 重构 4 用例（30 文件 / 319 用例：只渲染一次、停靠按钮多次刷新仍存活且仍在首位、被清空才重建）。

## v1.46.28

### 新增 / 优化
- **「加载全部」并入左侧常驻竖排栏**（doc/34）：AutoPagePlugin 的「加载全部」由独立浮层（左下角渐变药丸）迁入列表页左侧竖排栏，与「请求列表 / 全选 / 反选 / 清空」**同风格、同一列**；几何沿用 `.jhs-lp-batch-side-btn`，**仅覆写配色**为**主色实底**（其余为白底灰字）以作区分。
- 结构前提：侧栏拆为「容器 + 选择组槽位」（`ensureBatchSideSlot`），刷新只重写槽位内容，**外部停靠按钮不再被 innerHTML 冲掉**；停靠逻辑带重试（10×300ms，两插件启动有竞态）与**降级**（侧栏不存在时保留原浮层形态）。按钮改 `<button>` 以获得原生键盘可达。
- 新增 3 用例（30 文件 / 318 用例）。

## v1.46.27

### 修复 / 优化
- **批量操作 UI 分层**（doc/33）：选择类操作（请求列表 / 全选 / 反选 / 清空）改为**常驻竖排栏**，固定在视频流左侧、屏幕中部、不随滚动移动；针对视频内容的操作（五星 + 收藏 / 已读 / 拉黑）保持**浮出条**，选中 > 0 时出现、清空即收起。「请求列表」入口从筛选栏迁至侧栏，经自定义事件 `jhs:toggle-preload-queue` 与 other-site 解耦。
- **修复侧栏按钮「点了没反应」**：`document` 委托监听的白名单只认浮出条容器（`.jhs-lp-batch-layer`），漏了新增的侧栏容器（`.jhs-lp-batch-side`），侧栏 4 个按钮的 click 被静默忽略。判定抽为纯函数 `isBatchUiControl(el)`（接受两处容器）+ 6 条回归用例。
- 新增 8 用例（30 文件 / 315 用例）。

## v1.46.26

### 修复 / 优化（用户实测反馈二轮）
- **批量操作条改为常驻**（doc/32）：挂在筛选栏尾部、与筛选芯片同级在场，不再作为底部浮出层随勾选数出现/消失；只按 `busy / count===0` 切换禁用态（操作无选择时禁用，「全选/反选」不受限）。
- **操作组与详情页快捷评分条同构**：五颗星（点第 N 颗 = 已读 N 星）+ `收藏`（想看）/ `已读`（已看 0 星）/ `拉黑`（屏蔽）三态按钮，类名与配色**原样复用** `rating-bar.css`（收藏蓝/已读绿/拉黑红/星星琥珀），不新增色值；`0星` 按钮改名为 `已读`。
- **拉黑批量**：新增 `planFilterBatch`（`actionType: FILTER_ACTION`，已在屏蔽列表的番号跳过）与 `BatchActionKind='filter'` 分支；拉黑后 `doFilter` 重建可见集。
- 渲染契约测试同步（29 文件 / 307 用例）。

## v1.46.24

### 新增
- **批量「取消已读」也同步 JavDB**（doc/31 §4）：用户确认不写评价正文，故补上服务端对应操作 —— 后台队列新增 `unwatch` 类型：拉详情页 HTML → `findReviewIdInHtml()`（与详情页 `getReviewId()` 同一选择器）取 reviewId → `deleteReview()`（CSRF + `_method=delete`）；服务器上本就无评价时直接视为完成不做多余请求。新增 `sync-common.findReviewIdInHtml` / `deleteReview` 两个共享原语（与详情页删除分支同一路径）。新增 6 用例（29 文件 / 305 用例）。

## v1.46.23

### 新增 / 优化
- **批量操作后台同步 JavDB**（doc/31，用户实测反馈）：批量「收藏 / 已读 N星」写完本地后**立即入队**推送，不再等下次打开详情页才同步。新增 `list-page/lp-batch-sync.ts`：`enqueueBatchPush()` **同步返回（不阻塞）**、逐项串行 **900ms 节流**、每项最多重试 2 次（失败项退回队尾）、逐项 `clog` 日志 + 队列结束汇总 toast；复用 `jhs-sync/sync-common` 的 `postWantToWatch` / `postWatched`（与同步面板同一条 API 路径）。尊重 `autoServerSync` 设置（关闭则只写本地）；`destroyBatchToolbar` 调 `stopBatchSync` 终止。批量 toast 新增「已提交后台同步 JavDB N 项」。
- **取消已读暂不推送**：JavDB 服务器侧只能通过删除评价记录表达，而删除会连带移除写在服务器上的评价正文（破坏性远端操作），代码注释与 doc/31 已说明；如确需可另开增量并在执行前确认。
- 新增 6 用例（28 文件 / 299 用例）。

## v1.46.22

### 修复 / 优化（用户实测反馈）
- **请求列表入口与浮层**（doc/30）：入口按钮从「像芯片」改为**紧凑硬按钮**（4px 圆角 + 左侧发丝线分隔），与筛选芯片组形成「筛选 vs 动作」的明确界限；面板改为**屏幕正中**并支持**按住标题栏拖动**（pointer 事件 + `setPointerCapture` + 视口钳制，拖动中阴影加深回应）。
- **星级芯片口径**：新增 `visibleScoreChips()` —— 与「已观看 / 已收藏 / 无状态标签」一致，**只显示当前页实际存在的档位**（已激活档位即使计数为 0 也保留，避免筛选态无声消失），不再铺开 0–5 全部六档。
- **批量操作 UI**：勾选框选中时绘制**白色对号**（颜色 + 形状双重表态）并给被选中的卡片加主色描边（页面级响应）；原生 checkbox 视觉隐藏但保留键盘可达与 `aria-label`；新增 **`全选` / `反选` / `清空`**（`count=0` 时全选/反选仍可用）与「已选 3 / 40」计数；操作按钮复用既有 `.a-*` 浅色语义按钮——**收藏橙 / 已读绿 / 取消已读红**，不新增色值。新增 8 用例（27 文件 / 293 用例）。

## v1.46.21

### 修复
- **评分持久化 + 备份审计**（doc/29）：新增 `rating-display/rating-persist.ts` —— 抓到 JavDB 个人评分后**写入 `car_list.score`**（只补空缺：不新建记录、非已读不写、已有 score 含主动 0 星不覆盖），使评分成为受备份覆盖的用户数据主表内容；`RatingDisplayPlugin.handle()` 绑定 `RatingCache` 变更监听。
- **`watched-from-javdb` 不再写死 `score: 0`**：拉取方向本无评分数据（`SyncOp.score` 注释为「仅 watched-to-javdb」），写 0 会伪造「已评分」并遮蔽 doc/28 的评分回退。现改为不写该字段（= 未评分）。
- `RatingCache.onChange` 单槽回调 → `addChangeListener()/Set` 多监听（星级筛选计数刷新 + 评分持久化两个消费者互不覆盖），逐监听器兜错；`StatusTagFilterPlugin` 在 destroy 注销。
- **审计结论**：car_list / RatingCache（localStorage + IDB 双路）/ VltDb / lrs 的 `jdb:list-rating` 均已在备份范围内；MissAV 链路无评分语义（设计如此）。新增 7 用例（25 文件 / 282 用例）。

## v1.46.20

### 修复
- **缺失 score 回填改用既有「JavDB 个人评分」读取机制**（doc/28，修正 doc/24 §7 的错误判断）：原先「car_list 无 score → 一律当 0」导致你在 JavDB 上亲自打的分数（只存在于 `rating-display` 的 `RatingCache`）在星级筛选里不可见。现 `CarIndexEntry` 新增 `hasScore`（区分「评 0 星」与「无 score」），`getScore()` 在无 score 时回退到外部评分源（新增注入式 `setScoreFallbackResolver`，模块仍零插件依赖）；`status-tag-filter-plugin` 在 `warmScoreIndex()` 中加载 `RatingCache` 并注册其新增的可选 `onChange` 钩子——悬停懒抓取/菜单「全量加载当前页评分」抓到分后，星级芯片计数自动刷新。仍**不写 car_list**（读取回填）。新增 8 用例（24 文件 / 275 用例）。

## v1.46.19

### 新增
- **列表页勾选式批量操作**（doc/27，列表页批量/预加载 UX 第 3 项，需求收口）：卡片左上角勾选框（复用 status-tag 三级回退注入点与定位上下文）+ 勾选后出现的底部工具栏，支持 **收藏 / 已读 0–5★ / 取消已读**。纯逻辑层 `lp-batch-state.ts`（`BatchSelection` + 三类写入计划，含跳过原因）；新增存储原语 `clearCarWatchStatus`（**只把 status 置回未标记、保留 url/names/remark/score 等全部字段**，绝不用整条删除）。收藏对已在收藏列表的番号自动跳过（存储层重复收藏会抛错）；写入后清空选择 → 重新过滤刷新标签 → 刷新星级索引。新增 9 用例（22 文件 / 263 用例）。

## v1.46.18

### 新增
- **批量预加载请求列表面板**（doc/26，列表页批量/预加载 UX 第 2 项下半）：`AsyncTaskQueue` 增任务句柄能力（`addTask(task, key)` 返回句柄、`getTasks()` 快照、`cancel(key)` 等待中出队/在途置位、`prioritize(key)` 置顶），向后兼容不变更既有调用行为。新增 `PreloadTaskRegistry`（番号/站点名展示 + 失败留存 + 容量淘汰）。新增浮层面板（组件 + 控制器 + 样式，入口为筛选栏「请求列表」按钮）：可视化队列 + 手动 置顶/取消/重试/清空已结束/全部重试。`enqueuePreloadTask` 抽取供首轮预加载与面板重试共用；取消时同步清除卡片徽标（避免筛选栏计数残留）。新增 20 用例（21 文件 / 254 用例）。

## v1.46.17

### 新增
- **预加载优先级：带状态标签的卡片降为队尾**（doc/25，列表页批量/预加载 UX 第 2 项上半）：新增纯函数 `src/plugins/other-site/osp-preload-order.ts` 的 `orderItemsByPreloadPriority`（稳定分区：常规卡片原序在前、已读/已收藏卡片原序在后；无降级卡片时返回原数组引用）。`preloadListPage` 改为先读一次 `car_list` 建降级番号集（`FAVORITE_ACTION`/`HAS_WATCH_ACTION`，大小写归一），重排后再逐卡入队（保留 `each` 回调 `return` 语义）。判定以 car_list 为准，不依赖 DOM 标签是否已渲染。新增 5 用例（19 文件 / 235 用例）。

## v1.46.16

### 新增
- **状态标签从缓存补渲染**（doc/24 增量二）：卡片 status-tag 原只在 `$item.find('.tags').append(...)` 落地，卡片无 `.tags` 容器 / 番号解析失败 / 渲染时序不对时会「有记录却无标签」。现以 car_list 索引为准补渲染：`stf-score.ts` 索引扩为 `carNum → {status, score}`（新增 `getStatus`、`collectMissingStatusTags`），新增 `stf-render.ts` 的 `renderMissingStatusTags()`，注入点复用 `injectStatusTag` 三级回退（`.tags` → `.item-tag` → `.photo-info > span > div`）。纯补充渲染，不写 car_list。新增 2 用例（18 文件 / 230 用例）。

## v1.46.15

### 新增
- **已读星级筛选**（doc/24，列表页批量/预加载 UX 第 1 项）：状态标签筛选栏的「已读」可按**本脚本自己的评分**（`CarRecord.score`，0–5）分级过滤。新增 `src/plugins/status-tag-filter/stf-score.ts`（car_list → carNum→score 同步索引，仅收已读记录，评分归一化 0–5）+ 筛选栏 `0星`…`5星` 六个星级芯片（带计数）+ `stf-apply` 星级匹配（与标签/无标签条件 OR）。**星级判定不依赖 DOM 是否渲染「已读」标签**——有 car_list 已读记录即计入且可筛（覆盖「有记录但未渲染标签」场景）；插件新增 `warmScoreIndex()` 预热索引。新增 11 用例（18 文件 / 228 用例）。

## v1.46.14

### 修复
- **JavDB 简体中文（`?locale=zh-CN`）适配**（doc/23）：`a[title="複製番號"]` 仅在繁体下存在，简体/英文下命中 0，导致 `carNum` 整条链路（详情/清单/评分/影评写入）断掉；改用语言无关的 `.panel-block.first-block a[data-clipboard-text]`（三语言实测均命中且值一致）。演员页「影片数量」行后缀与「男優」标记、详情页「日期」标签同样随语言漂移，改为注册表的 `SITE_TEXT_VARIANTS` 多语言变体 + `textMatchesAny` / `queryActorMetaNameRows` / `isMaleActorPage` / `queryPublishTimeText`，语言逻辑内聚于 `core/util/site/selectors.ts`。新增 11 条用例（17 文件 / 217 用例）；站点选择器基线 284 → 275。

## v1.46.13

### 新增
- **站点选择器注册表 + 棘轮门禁**（doc/22）：新增 `src/core/util/site/selectors.ts`（JavDB/MissAV 站点原生选择器事实表，按页面分组，每项 `{current, legacy?}`，配 `siteSelector`/`siteQuery`/`siteQueryOne`/`siteQueryCompat` 查询 API）；新增 `bun run check:selectors`，以 `scripts/site-selector-baseline.json` 为棘轮基线，**只允许下降**——已有文件计数上升或出现新文件即 FAIL。实测站点依赖面 **284 处 / 90 文件**；门禁两个失败分支（新增文件 / 计数上升）均负向验证可拦截。未改动 actress-info 插件、存储与用户数据。

## v1.46.12

### 修复
- **JavDB 详情页女优选择器兼容**（doc/21）：实测新版演员链接为 `a.actor-female`（旧 `.female` 在详情页为 0）；收藏高亮、详情页演员名、清单读取与下载详情页解析统一采用新选择器优先、旧结构回退。男演员与已弃置 actress-info 插件保持原样；不执行任何数据迁移、清理或覆盖。

## v1.46.11

### 调整

- **缓存卡片三按钮无层级**（doc/251）：9 张卡片 × 3 颗按钮共 27 个实心彩块（`104.5×34`、同字重、同白字、均 6px 间隙），扫视时无法判断主次与危险。现按层级重排：「清理」改新增的 `.jhs-btn--danger-ghost`（白底红字红描边，保留危险语义但不再用实心强调色）、「查看」改 `.jhs-btn--ghost`（白底灰字灰描边）、「导出」保持实心 `--mint`——三颗中唯一继续强调，主操作由此唯一。

### 修复

- **`lint:css` 存量告警清零**（doc/251）：`fold-category-plugin.css` 的 `__HIGHLIGHTED_TAG_NUMBER__` / `__HIGHLIGHTED_TAG_COLOR__` 是运行时占位符（由 fold-category 与 favorite-actresses 两个插件 initCss 分别 replace），**必须保持大写**，不能按 stylelint 建议改小写（改则运行时静默失配）。已按项目惯例加 `stylelint-disable-next-line value-keyword-case` + 原因注释。`bun run lint:css` 首次 exit 0。
## v1.46.10

### 修复

- **`aria-*` 被当作 HTML 布尔属性序列化**（doc/250）：`jsxToString` 对 `true` 输出裸属性、对 `false` 整条省略，导致侧栏 `aria-selected` 实测为「激活项空串、其余项属性缺失」——读屏无法区分「未选中」与「属性不存在」。`aria-*` 不是 HTML 布尔属性，现改为一律输出字符串 `"true"`/`"false"`（`null`/`undefined` 仍省略），与 `renderToStaticMarkup` 一致。**影响面为全项目所有 `aria-*`**，非仅侧栏。
- **tablist 缺 tabpanel**（doc/250）：v1.46.8 给侧栏加了 `role=tablist`/`role=tab`，但 10 个内容面板无 `role=tabpanel`（实测数量为 0）。现补齐 `role=tabpanel` + `aria-labelledby`，并给 10 个 tab 补 `id="tab-*"`。

### 调整

- **缓存管理面板头部间距**（doc/250）：实测「总占用」与「清理全部缓存」间距达 494px，改为 `baseline` 对齐 + `gap: 12px`，按钮仍在右侧但不再隔出空旷带。

## v1.46.9

### 修复

- **「清理全部缓存」与「保存设置」共用底栏位置**（doc/249）：「清理全部缓存」原放在底栏，打开缓存管理时与「保存设置」互相顶替——同一个位置两种语义，用户点下去后果完全不同；且它顶掉了本面板的保存入口。现将它移回缓存管理面板内部（统计行右侧，保持同样的右侧位置感），底栏恒为「保存设置」、在所有面板位置不变。v1.46.8 加的确认框逻辑不变。
## v1.46.8

### 调整

- **按钮与开关统一为一套**（doc/248）：原先三套按钮（`.jhs-setting-btn` / `.jhs-setting-menu-btn` / `.jhs-qs-btn`）尺寸、hover 手感、圆角各不相同，同一个弹层里出现三种按钮手感；开关也有 `mini-switch` 与 `jhs-toggle` 两套。现收敛为单一 `.jhs-btn` 基类 + 语义修饰符（primary/success/danger/pink/mint/neutral/muted/ghost/isolated/compact）与单一 `.jhs-toggle`，hover 统一为透明度提亮。旧类名在源码中零残留。
- **移除两处装饰性渐变**：快捷浮层主按钮的 `linear-gradient(135deg, …)` 改为主色实底，浮层头部渐变改为纯色——PRODUCT.md 明确拒绝装饰性渐变。
- **危险动作视觉隔离**：「清理全部缓存」推到最右与「保存设置」拉开距离；两者原先共用同一软盘 emoji（「💾 更多设置」与「💾 保存设置」语义不同却难以区分），现分别改为 🗃️ 与 🧨。

### 修复

- **「清理全部缓存」无确认、不可撤销**（doc/248）：`handleCleanAllCache` 原先一击清空全部缓存，评分缓存需重新发起大量请求重建、外站预加载缓存（v1.46.6 起取消上限）可能已积累很大规模。现接入项目既有的 `q()` 确认框，并在文案中给出受影响条目数与总体积。
- **设置面板键盘不可达**（doc/248）：10 个侧栏面板原为裸 `<div>`（无 `tabindex`/`role`），Tab 无法进入、只能鼠标点击，读屏把侧栏念成一串 emoji 名。现改为 `role="tab"` 的 `<button>`（含 `aria-selected` 与 roving `tabIndex`），补齐 `↑/↓/←/→` 与 `Home/End` 方向键导航、`:focus-visible` 焦点环，emoji 加 `aria-hidden`。

## v1.46.7

### 新增

- **设计系统快照 `DESIGN.md`**（doc/247）：按「代码实际渲染值」建立视觉设计系统基准（YAML 令牌 frontmatter + 8 个规范章节），供后续界面改动与自动化检测消费。普查确认系统实为五套子系统调色板拼合（核心令牌 / Bulma 站点族 / Flat-UI 日志面板 / Nord MissAV / Tailwind 设置面板），其中性灰已膨胀至 18 阶、语义色有 3–4 个近重复值；快照区分「意图斜坡」（新增代码只允许 5 档字号 / 3 档圆角）与「存量普查阶」（标注不得新增）。同时记录 **The Port-Fidelity Exception**：7 个样式表带「与原脚本一致（渲染等价）」零偏差契约，其字体栈与缓动曲线属冻结产物。

### 调整

- **标题翻译提示块改为低调标题栏**（doc/247）：原实现为「渐变底 + 4px 绿色左边框 + 20px 字号 + 投影」的醒目标注块，与设计基线四项冲突；改为 6px 圆角 + 1px 发丝线 + `#fbfcfd` 底、字号 14px。属本轮唯一的界面视觉有意偏差。
- **检测器例外登记**（doc/247）：新增 `.impeccable/config.json` 记录 8 条例外（零偏差移植的字体/缓动、JS 驱动宽度过渡的进度条、三处结构性左色条），每条带理由，可评审可回滚；`.gitignore` 改为只忽略可重生成的侧车与快照，例外登记入库共享。检测器 warning 由 14 条降至 0 条（1 条修复 + 5 条因快照补登降为 advisory + 8 条例外登记，逐条对照见 doc/247 §4）。

### 修复

- **日志条目左色条宽度不一致**（doc/247）：`logger-panel.tsx` 行内 `borderLeft` 由 `3px` 统一为 `4px`，与 `.console-logger-entry` 的 `border-left: 4px solid transparent` 占位对齐。原 3px 会使未识别类型（走 `base` 样式）的条目少 1px 边框宽度而横向位移。
- **`.gitignore` 重复行**：删除一处重复的 `.serena/`。

## v1.46.6

### 调整

- **外站预加载缓存取消 5000 条上限**（doc/246）：删除 `PRELOAD_CACHE_MAX` 与 `evictStaleCache()` LRU 淘汰（`src/plugins/other-site/osp-helpers.ts`），`osp-probe`/`osp-preload` 写入缓存不再淘汰最旧条目。与 v1.46.5 访问记录同理由：缓存为长期有效数据、存 IndexedDB 无配额压力，被淘汰后对应影片需重新发起外站请求；有效期仍由设置项 `preloadCacheTTL`（默认永不过期）控制。

## v1.46.5

### 修复

- **访问记录误报「无访问记录」**（doc/245）：详情页元数据链接 href 往往不带 query（如 `/actors/xxx`），而实际访问的是带翻页/筛选参数的 URL（如 `/actors/xxx?page=2`），查询按 `pathname + search` 精确匹配永远查不到。新增查询纯函数 `lookupVisitTime`：精确匹配优先，未命中回退取同 pathname 任意 query 的最新记录（base 后必须紧跟 `?` 或结尾，避免 `/actors/a` 误匹配 `/actors/ab`）。附 10 个单测。

### 调整

- **访问记录取消 5000 条上限**（doc/245）：移除 `MAX_ENTRIES` 淘汰逻辑（`evictIfNeeded`），记录不设条目上限；数据存 IndexedDB 持久数据（`JAV-JHS-PersistentData`），无 localStorage 5MB 配额压力。

## v1.46.4

### 修复

- **修复首次 IndexedDB 迁移阻塞插件启动**：迁移记录改为单个 IndexedDB 批量事务写入，避免大型 localStorage 缓存逐条开启事务导致脚本长时间看似未执行。

## v1.46.3

### 调整

- **大型 JavDB localStorage 缓存与恢复日志迁移至独立 IndexedDB**（doc/243）：新增 `JAV-JHS-PersistentData`，按 namespace/entry 拆分存储；复制、校验成功后才清理旧副本；保留旧备份与失败降级路径；MissAV-CarStatus、JAV-JHS/appData、GM 跨站数据和未知旧 key 不变。

## v1.46.2

### 调整

- **jquery 3.7.1 → 4.0.0 升级**（doc/242）：可行性验证先行（jsdom 实测 layer.js 1.0.9 全兼容 + src/ 全量扫描零移除 API 命中）后执行，npm 包 + `externalGlobals` CDN URL 同步；jQuery 4 移除 13 个静态方法（`$.trim/isArray/parseJSON/isNumeric` 等）+ `toggleClass(布尔)` + 原型 `push/sort/splice`，项目代码零命中；新增回归测试 `tests/jquery4-layer-compat.test.ts`（6 用例，锁定 layer 初始化/`$(window)` 尺寸 API/layer 方法/常用 jQuery 面）；注意 focus/blur 事件顺序改为 W3C 标准；构建/测试 183 用例/ lint/结构门禁全绿。

---

## v1.46.1

### 调整

- **tabulator-tables 6.5.2 + viewerjs 1.11.8 升级**（doc/241）：用户确认后同步升级 npm 包与 `vite.config.ts` `externalGlobals` CDN URL（两库均为 minor bugfix 升级）；tabulator 6.5.2 UMD 仍返回完整类（默认导入 interop 不变）、CSS 路径不变继续打包；其余 5 库保持锁定（jquery 3.7.1 待验证）；构建/测试/ lint/结构门禁全绿。

---

## v1.46.0

### 调整

- **第三方库打包 → CDN @require 外部引入**（doc/239）：反转 doc/24 的 ESM 打包方案，7 库 JS（jquery/tabulator/layer/md5/toastify/localforage/viewer）不再打包进产物，改由 vite-plugin-monkey `build.externalGlobals` 映射 CDN 全局并自动生成头部 `@require`（URL 与原始 archetype 完全一致，实测 200）；产物 2,209.63 kB → 1,167.82 kB（-47%，gzip 511.88 → 299.67 kB）；库 CSS 保留打包（实测 88.9 KB，占产物 ~4%）；Tabulator 改默认导入规避命名导入陷阱（`Tabulator.TabulatorFull` 为 undefined）+ 新增 `tabulator-shim.d.ts`；layer.css 改显式导入（layer.js 外部化后其 require 不再带入）。
- **项目依赖升级至最新版**（doc/240）：工具链升级 vite 8.2.1 / vite-plugin-monkey 8.1.0 / eslint 10.8.1 / typescript-eslint 8.66.0 / @vitejs/plugin-react 6.0.5 / react 19.2.8 / jsdom 30.0.1 / @types/node + @types/react；typescript 7.0.2 尝试后回退 6.x（typescript-eslint 尚不支持 TS 7.0，issue #10940）；运行时 CDN 库保持锁定（与 externalGlobals URL 同步，jquery 4.0.0 / tabulator 6.5.2 / viewerjs 1.11.8 未升）；构建/测试/ lint/结构门禁全绿。

---

## v1.45.4

### 调整

- **删除 MissAV 搜索页登录保护性判断**（doc/238）：恢复原始脚本行为，详情页和列表页预加载不再检测登录表单、密码框或登录关键词，也不再输出“搜索页需要登录，跳过预加载”；请求后直接按 `.text-secondary` 解析，缓存、TTL、队列和其他错误处理保持不变。

---

## v1.45.3

### 调整

- **MissAV 请求方式回退为原始脚本行为**（doc/237）：详情页探测与列表页预加载移除 `buildBrowserNavHeaders`，恢复为 `gmHttp.get(searchUrl, undefined, siteConfig.headers, true)`；缓存、TTL、预加载队列、登录页检测和重定向处理均保持不变，用于对比测试原始请求方式。

---

## v1.45.2

### 修复

- **javdb 瀑布流被 Cloudflare 403 拦截**（doc/236）：诊断确认 `GM_xmlhttpRequest` 缺浏览器指纹头（sec-ch-ua/sec-fetch-*）被 Cloudflare 返回 403 + Managed Challenge，而页面 fetch 可正常通过。新增共享工具 `util-fetch-html.ts`（`fetchJavdbPageHtml`：同源 fetch + 退避重试 + 验证页/登录页兜底检测），列表页/清单详情页瀑布流（AutoPagePlugin）与清单页瀑布流（ListWaterfallPlugin）改走页面 fetch，vlt-reconcile 抓取重构复用（行为不变）。

---

## v1.45.1

### 新增

- **评价状态冲突弹窗**（doc/235）：打开影片自动校验时，若脚本记录与 JavDB 状态均有数据但不一致（如脚本已看 2 星 vs 网站已看 4 星、脚本收藏 vs 网站已看），不再静默跳过——弹出「评价状态冲突」弹窗让用户选择：**使用脚本记录**（推送/覆盖 JavDB）/ **使用网站数据**（拉取覆盖本地）/ **取消**（本次不处理，下次再校验）。

---

## v1.45.0

### 新增

- **打开影片时自动校验 JavDB 状态并同步**（doc/234）：详情页打开时核实脚本与服务器状态——评分/已读/收藏若脚本已写入但服务器未同步（如网络失败），按脚本记录自动补推 JavDB（新模块 `dpb-review-sync.ts`）；服务器有而脚本无则反向拉取补齐；双方状态冲突时跳过避免误覆盖。清单同理：本地独有关联（服务器未勾选）自动补推，恢复日志重推用户期望状态。新增设置开关「打开页面时自动校验同步」（`autoServerSync`，默认开启，清单管理器→对账校准）。

### 修复

- **相同评分再点被误拦截**（doc/234）：评分/已读拦截条件由「本地已记录」改为「服务器已确认相同状态」——脚本已存点评分但服务器未同步时，再点相同评分会重新推送而非提示「评分未变化」；收藏同理（服务器已确认想看才拦截）。

---

## v1.44.5

### 优化

- **MissAV 视频预览弹窗去除过渡动画**（doc/233）：对齐 javdb openPage 参数——`isOutAnim: false` + `anim: -1`（无进入/退出动画），弹窗直接弹出/关闭，过渡动画浪费性能且无作用。

## v1.44.4

### 修复

- **MissAV 视频预览二级弹窗被 iframe 文档顶部条遮挡**（doc/232）：列表页与 iframe 视频页顶部条为同一 class（`div.fixed.z-max`，z-index 2147483647），doc/231 的 `isVideoDetailPath` 守卫使 iframe 内二级弹窗跳过隐藏致顶部条盖住弹窗；移除守卫改为无条件隐藏当前文档顶部条（列表页弹窗/iframe 二级弹窗各自生效），一级弹窗 iframe 详情页顶部条（独立文档）保留。

## v1.44.3

### 修复

- **MissAV 视频预览弹窗被列表页顶部条遮挡**（doc/231）：列表页顶部条（`div.fixed.z-max`）z-index 为 2147483647（CSS 整数最大值），高于 layer 弹窗默认 19891014，弹窗打开时顶部条盖在弹窗上方。由于 CSS 无法超越该值，改为弹窗打开期间隐藏顶部条、关闭时（layer `end` 回调）恢复；iframe 视频页内嵌套弹窗保留顶部条（doc/228 确认）。

## v1.44.2

### 优化

- **MissAV 视频预览弹窗高度铺满 100%**（doc/230）：弹窗高度 90% → 100%（上下留白消除，铺满视口高度），宽度保持 1023px 极限不变。

## v1.44.1

### 优化

- **MissAV 视频预览弹窗宽度最大化至 1023px**（doc/229）：弹窗宽度上限从 900px 提升到 1023px（<1024 极限，missav 右侧推荐栏仍自动隐藏），窄屏保持 `min(1023, 视口宽-40)` 跟随收窄；高度 90% 不变。

## v1.44.0

### 新增

- **MissAV 视频流 iframe 详情弹窗**（doc/228）：新增 MissavVideoPreviewPlugin，列表页左键点击视频卡片（`.thumbnail.group`）→ layer iframe 弹窗（`min(900, 视口-40)px × 90%`）加载完整详情页——900px < 1024px 触发站点响应式自动隐藏右侧推荐栏，左侧播放器区自然突出，顶部条保留；中键/右键/Ctrl/Cmd/Shift/Alt 点击保留原生行为（新标签）；iframe 视频页底部推荐区点击可嵌套弹窗；状态徽章（`.missav-status-tag`，跳转 javdb）点击豁免放行。Camoufox 实测拦截可行性 + 900px iframe 右侧自动隐藏 + Plyr 加载；发布前最终审查修复（徽章豁免 + 计数注释）。新增 9 个纯函数单测。

## v1.43.5

### 优化

- **MissAV 视频页三调整**（doc/227）：①「复制番号」「转到JavDB搜索」按钮恢复 prepend/append 进原生播放页工具栏，与收藏/片单/下载/分享同一行（样式对齐保留）；②筛选器视频页守卫修复——`#sprite-plyr` 播放器延迟 ~1.5s 渲染导致 `isVideoPage()` 在 handle 执行时误判，新增 `isVideoDetailPath` URL 特征判定（末段连字符番号 + 排除搜索页），瀑布流同步；③筛选栏去掉 `border-bottom` 分割线，改用底部间距自然分离。新增 5 个 `isVideoDetailPath` 单测。

## v1.43.4

### 优化

- **MissAV 视频页自定义按钮独立分组 + 样式对齐**（doc/226）：「复制番号」「转到JavDB搜索」按钮不再混插进原生播放页工具栏（收藏/片单/下载/分享之间），改为在工具栏下方插入独立 `.jhs-video-actions` 按钮组；按钮 class 与原生逐字对齐（去掉多余 shadow-sm/mr-2，间距由 space-x 控制）；图标尺寸从固定 16/24px 改为原生同款响应式 `h-3 w-3 xs:h-4 xs:w-4`。Camoufox 实测样式逐项与原生一致、布局分离。

## v1.43.3

### 修复

- **MissAV 瀑布流 loader 状态样式失效**（doc/225）：`fetchNextPage` 的 `setLoader` 调用使用无前缀类名（`loading`/`error`/`no-more`），而 doc/223 后 CSS 已统一为 `jhs-map-` 前缀（`.jhs-map-loader.jhs-map-loading` 等）——类名不匹配导致「加载中/加载失败/已经到底了」状态无样式。统一为带前缀类名后与 click 态一致。

### 优化

- **tests 语言服务归属**（doc/225）：新建 `tests/tsconfig.json`（模仿 scripts/tsconfig.json 先例：moduleResolution bundler + react/node types + paths 指向 src shim，不接入根 references、不参与构建门禁），解决编辑器中 tests/ 文件 import src 模块的 `Cannot find module` 误报。

## v1.43.2

### 优化

- **加载全部按钮改左下角 + MissAV 暗色化**（doc/224）：①MissAV「加载全部」按钮从渐变蓝改为 nord 暗色（底色 #2e3440 / 边框 #4c566a / 文字 #d8dee9，hover frost），与 missav 暗色页面融合；②「加载全部」浮动按钮从右下（right:20px）改到左下（left:20px），与右下「回到顶部」按钮彻底错开，javdb 与 missav 两站同步调整（javdb 浅色主题保留渐变蓝）。

## v1.43.1

### 优化

- **MissAV 状态筛选 UI 暗色化 + 网格 cell 级显隐**（doc/223）：①筛选栏撤出 javdb 浅色共享基础（filter-chip-base.css 回滚第四前缀），改为独立 Tailwind nord 暗色样式（芯片底色 #2e3440 / 边框 #4c566a / 文字 #d8dee9 / hover frost）与 missav 页面融合；②显隐目标从 `.thumbnail.group` 改为 grid cell——初始页 `grid > 包装DIV > 缩略图` 隐藏外层包装 DIV（隐藏后网格无缝重排不留空洞）、瀑布流追加项隐藏缩略图自身，className 判定规避 `md\:grid-cols` CSS 转义在部分环境的匹配问题。applyFilter 测试用例 2→4（含 cell 级断言）+ 测试文件 afterEach body 清理。

## v1.43.0

### 新增

- **MissAV 状态标签筛选器**（doc/222）：新增 MissavStatusFilterPlugin（`src/plugins/missav-status-filter/` 3 模块），在 missav 列表页 grid 上方（原生「过滤: 所有」行之后）挂载筛选栏——「状态: ⭐ 已收藏 / 🔍 已观看 / 🚫 已屏蔽 / 💾 已下载 / 无状态标签」芯片，点击按 OR 过滤缩略图（`data-mstf-hidden` 协同安全）。数据直接读 `.missav-status-tag` 的 `dataset.status`（跨站同步已渲染），零新数据源；观察器门控（新增/删除/`data-status` 变更）防自触发，与瀑布流追加、标签渲染自动协同。复用 `filter-chip-base.css` 共享基础扩展第四前缀。新增 14 个纯函数单测 + 1 个接线集成测试（审查回环修复 chip-value 与 applyFilter 的 key 契约 + 观察器自触发死循环）。

## v1.42.0

### 新增

- **MissAV 瀑布流加载模式改造 + 封面修复**（doc/221）：①封面修复——追加缩略图封面不加载的根因是 missav 服务端渲染 `img` 的 `src` 为 1x1 占位图、真实封面在 `data-src`，由站点懒加载 JS 在初始渲染时填充，追加节点不触发 → 新增 `liftDataSrcToSrc` 在追加前手动提升（Camoufox 实测修复后 `naturalWidth 330` 正常加载）。②加载模式对齐 javdb 视频流交互：改为底部「点击加载下一页」按钮（触底显示、点击加载一页，不再自动触底加载）+「加载全部」浮动按钮（循环加载剩余页，文案显示进度，完成后淡出）+「一键回到顶部」（复用 `createBackToTopButton` 工厂）。loader/按钮样式收敛到 `src/styles/missav-auto-page/` 子目录（守 §11.1 扁平度门禁）。新增 `liftDataSrcToSrc` 3 个单测。

## v1.41.0

### 新增

- **MissAV 列表页瀑布流**（doc/220）：新增 MissavAutoPagePlugin（`src/plugins/missav-auto-page/` 3 模块），滚动接近底部自动抓取下一页 HTML 追加缩略图，替代手工点击分页。基于 Camoufox 真实浏览器调研：missav 无原生无限滚动、服务端分页 `?page=N`（每页 12 项）、英文站「Next」/中文站「下一页」。复用 `PaginationStateMachine` + `TaskSupervisor` + `normalizeCarNum`；番号去重防重复；视频播搜页经 `isVideoPage()` 守卫跳过；新缩略图自动被 MissavStatusTagPlugin 的 MutationObserver 挂状态标签（渲染层零改动）。新增 11 个纯函数单测（node + jsdom）。

## v1.40.2

### 优化

- **MissAV 标签首屏渲染提速**（doc/219）：三项改动——①渲染与消费解耦：`observeAndProcess()` 从 `handle()` 末尾提前到全量/增量消费之前，首屏用 IDB 已有数据立即渲染，不再被 600KB 全量解压 + 5.5 万条对账写入阻塞；首次尝试由固定 1.5s 延迟改为立即执行（内部 500ms 重试链兜底）。②增量消费合并刷新：`processAll()` 从「每条 applyDelta 末尾」移到「consumeDeltaJournal 批处理后」一次，消除 journal 积压 256 条时逐条全页重扫。③`renderBadges` 消除 `getComputedStyle` 强制同步布局（无条件幂等设置 `position:relative`）。实时链路（GM 监听/修订号门控/意图日志/Web Lock）零改动，javdb 修改标签后 missav 仍毫秒级实时更新。

## v1.40.1

### 新增

- **MissAV 站点新增 `missav.ai` 域名支持**（doc/218）：`isMissavSite` 正则与 `userscript.match` 同步新增 `ai`，脚本在 missav.ai 上与 missav.ws 完全一致运行（状态标签 + 快速复制）。missav 插件无站点域名硬编码、无站内网络请求（跨站同步走 GM 存储），无需其它改动。

## v1.40.0

### 新增

- **Git 备份通道（GitHub 兼容族）**（doc/217）：备份存储目的地新增 Git 仓库，基于 GitHub Contents API 实现（兼容 GitHub / GitHub Enterprise / 自建 Gitea/Forgejo，API 基址可配，兼作自建反代入口）。每次备份产生一个 commit，服务端天然保留版本历史（网页端可 diff/回滚）。新增 `backup-provider.ts`（BackupProvider 抽象）+ `git-backup-client.ts`（GitBackupClient + base64/UTF-8 编解码 + GitHttpError）+ `git-operations.ts`（凭据校验/手动备份/列表查看）；`openFileListDialog` 客户端参数泛化为 BackupProvider，WebDav/Git 共享文件列表弹层（删除/下载/导入零改造复用）。数据备份面板新增「🔀 Git 备份（GitHub 兼容）」分区（查看备份/备份数据 + API 地址/仓库/分支/Token）；自动备份分区新增「备份通道」双开关（`settings.backupChannels`，缺省 WebDav 开/Git 关，随备份迁移）；`autoBackup()` 改为双通道分发——任一通道成功即标记完成，全部失败下次打开重试。Git 凭据存 GM 私有存储、不进备份（与 WebDav 密码同等待遇）；明文上传与 WebDav 一致，UI 引导私有仓库。新增 21 个单测（编解码往返/路径编码/请求构造/响应解析/缺省值/错误传播）。

## v1.39.0

**发布日期**：2026-07-27

### 新增

- **编号清单整理 期2b/2c：韧性层 + 体验层**（doc/216）：期2b 叠加自适应退避（失败时间隔×2 最高×8，连续失败暂停）、恢复日志/续传（localStorage 检查点，中断后从断点继续）、批检查点（每 20 步存进度）、整次撤销（回滚日志逆序反向搬运）。期2c 叠加进度条（实时更新 + 退避档位标注）、汇总报告（成功/失败/待清理明细）、续传/撤销按钮。新增 lr-journal.ts，重写 lr-execute.ts + lr-panel.tsx。

## v1.38.1

**发布日期**：2026-07-27

### 修复

- **/users/lists 瀑布流追加条目「修改」按钮失效**（doc/215）：根因是 listWaterfall 追加的第 2 页清单条目未被 JavDB 原生 Stimulus handler 绑定，点击「修改」无法触发弹窗。修复为 VLT 监听器记录快照后自行打开弹窗（填充输入框 + 显示 modal），对原生已绑定条目幂等。

## v1.38.0

**发布日期**：2026-07-27

### 新增

- **收藏同步独立设置页 + 引擎重写**（doc/214）：将「收藏同步」从清单管理器拆出为独立侧栏页（🔄 收藏同步）。同步引擎重写为 tick 驱动状态机：分页抓取（每次 tick 一页）、断点续接（localStorage 持久化进度）、后台处理（模块级 setInterval 不依赖弹窗）、暂停/继续/重置。UI 含进度条 + 四格统计卡片（成功/失败/跳过/冲突）+ 详细报告。支持 5 万+ 条目级别。

## v1.37.0

**发布日期**：2026-07-27

### 新增

- **JHS ↔ JavDB 双向增量同步**（doc/213）：清单管理器「收藏同步」升级为双向增量同步。四方向顺序执行：JHS→JavDB 想看、JHS→JavDB 已看（含评分）、JavDB→JHS 想看、JavDB→JHS 已看。冲突（双方状态不一致）仅报告番号不自动处理。原单向按钮保留为兼容入口。模块拆分为 `src/plugins/setting/jhs-sync/` 子目录（sync-common/sync-to-javdb/sync-from-javdb/sync-ui）。

## v1.36.1

**发布日期**：2026-07-27

### 修复

- **CSS line-clamp 兼容性警告**（doc/211）：`rating-bar.css` `.jhs-list-item__name` 在 `-webkit-line-clamp: 2` 后补标准 `line-clamp: 2`。archetype 「文件被忽略」为只读参考脚本的预期提示，无需处理。

## v1.36.0

**发布日期**：2026-07-27

### 新增

- **JHS 收藏 → JavDB 想看 批量同步工具**（doc/210）：清单管理器增「收藏同步」分区，将「JHS 已收藏但 JavDB 无状态」的番号（修复 doc/208/209 历史积压）批量设为 JavDB 想看。先核对 JavDB 想看/已看列表：已想看跳过、JavDB 已看跳过并列出（绝不降级），其余逐个 `POST /v/{id}/reviews/want_to_watch`（限速默认 500ms 可调 + 可中止 + 进度/汇总）。新增 `jhs-to-javdb-sync.ts` + `jhsSyncInterval` 设置。

## v1.35.2

**发布日期**：2026-07-27

### 修复

- **自动收藏 JavDB 端失效**（doc/209）：根因是 doc/55 的 `triggerJavdbWantAndSyncRatingBar` 通过 `pluginManager.getBean` 取插件实例，而 `pluginManager` 是 main.tsx 模块级 const、非运行时全局，抛 `pluginManager is not defined`（doc/208 暴露）。改为自动收藏直接点击脚本收藏按钮（`.jhs-fav-btn` → `quickConvertToFav`，插件实例由闭包持有，等价手动操作），先确认无状态再点击避免误判「已是已收藏」；删除失效的 `triggerJavdbWantAndSyncRatingBar`。

## v1.35.1

**发布日期**：2026-07-27

### 优化

- **排序设置合并**（doc/208）：「默认排序方式」与「排序字段」合并为单个下拉，扩展为 6 选项（名称/数量/序号 × 降/升）；详情页清单面板排序下拉同步扩展，`applyListPanelView` 直接从下拉值解析字段+方向（修复改字段不生效）。
- **多项标签化**（doc/208）：「不参与合并的清单名」「受保护清单关键词」由逗号输入框改为标签化输入（参考屏蔽关键词，`addLabelTag`/`addKeyword` 增 noun 参数）。

### 修复

- **自动收藏 JavDB 端**（doc/208）：`triggerJavdbWantAndSyncRatingBar` 改为返回 Promise 并向上抛出失败（不再被静默吞掉），`autoFavoriteIfPendingUpdate` await 该触发、成功后再提示、失败明确报错——修复加入清单后仅脚本端收藏、JavDB 端未触发的问题。

## v1.35.0

**发布日期**：2026-07-27

### 新增

- **清单压实执行引擎（doc/204 期2a）**：编号清单整理面板增「执行整理/中止」入口，将压实计划真正写入 JavDB。核心安全：串行执行 + **先加后删**（加入目标清单经权威校验成功后才移除来源，加入被拒/未确认则不删来源——保证永不丢片）+ 步间间隔限速 + 可中止 + 试运行闸（先跑 K 个确认后继续）。复用 VLT `postJavdbListMutation`/`fetchAuthoritativeCheckboxState`。清单管理器增「🚀 压实执行」分区（`reflowInterval`/`reflowTrialCount`/`reflowBatchSize`/`reflowMaxRetry`）。附 8 个执行引擎单测。期2b（韧性/续传/撤销）、期2c（UI 完善）待续。

## v1.34.0

**发布日期**：2026-07-27

### 新增

- **泛化自动收藏/移除联动**（doc/205）：Feature A 加入「除受保护清单外」的任意清单自动收藏（超集取代 doc/53 的等待更新专属）；Feature B 从收藏改为任意已读星级（含 0 星）时移出所有「除受保护清单外」的清单（超集取代 doc/124），脚本评分条与原生「我看過」双路径互斥不重复；保留 doc/125。清单管理器增「⭐ 自动收藏联动」分区：`autoFavCleanupEnabled` 总开关 + `protectedListKeywords` 受保护关键词（默认「值得复盘」，包含匹配）。抽出谓词核心 `uncheckListsMatching`/`findCurrentMovieListsMatching` 供等待更新/非保护复用。

## v1.33.0

**发布日期**：2026-07-27

### 新增

- **清单管理器设置页**（doc/207）：将「收藏清单关系」(vlt-panel) 升级为「📋 清单管理器」专页，集中管理清单可配置项——序号合并（`listMergeEnabled`/`listMergePattern`/`listMergeExcludeNames`/`listReflowEnabled` 自基础配置迁入）、排序显示（新增 `listDefaultSort` 默认排序方式 + `listSortBy` 排序字段：名称/数量/序号）、编号整理、对账校准、数据管理（保留导入/导出）。详情页清单面板排序下拉默认值与排序字段改由设置驱动。

### 修复

- **消除「清单自动校准失败」良性噪音**（doc/206）：后台巡检对账与变更前预校改为静默（`quiet:true`），保留真兑底告警；自动对账延迟 `autoReconcileDelay` 改为可配置（默认 800ms）。根因为对账拿滞后的显示数量当预期、与真实服务端不一致误报（本地镜像已由权威校验路径正确校准，失败对账仅冗余补校），不丢数据。

## v1.32.1

**发布日期**：2026-07-27

### 修复

- **清单页编号组识别失败**（doc/203）：`fetchAllUserLists` 误用 `a[href*="/lists/"]` 匹配 `/users/lists` 原始 HTML 的清单链接，但原始链接 href 为 `?id=xxx` 查询参形式（`/lists/xxx` 是客户端改写的短地址），导致匹配不到任何清单、编号组识别恒失败。改用 archetype 验证的 `div.column.is-10 > a` 标题链接 + 新增 `extractListId`（`?id=` 与 `/lists/` 双形式兼容）；识别流程加 clog 诊断。

## v1.32.0

**发布日期**：2026-07-27

### 新增

- **清单页编号清单整理（组内压实）期1 只读预览**（doc/202）：新增 `ListReflowPlugin`（`src/plugins/list-reflow/`，6 模块）+ `reflow-panel` 组件 + `list-reflow/` 样式子目录。在 `/lists/{id}` 清单页识别同前缀编号组（复用 doc/200 分组配置），展示各清单数量/满员，按需枚举组内影片并生成压实计划预览：目标分布（低序号先填满 501）、搬运明细、**收藏错误审计**（同片在组内多清单重复）、组容量溢出。压实规则：不保留顺序 / 同 base 多清单只留一份 / 不同 base 全保留。**期1 纯只读，不写任何数据**；实写执行为期2。基础配置新增 `listReflowEnabled` 开关（默认开）。附 8 个规划器单测。

## v1.31.0

**发布日期**：2026-07-27

### 新增

- **详情页清单面板「序号清单合并 + 自动 overflow」**（doc/200）：新增 `dpb-list-merge`（纯逻辑）与 `dpb-list-merge-ui`（DOM/路由）两模块。同前缀序号清单（如 `等待更新1`/`等待更新2`、`迫切想看1/2/3`）在清单面板合并为一行；勾选时按末尾序号升序自动放入最靠前的未满清单，满 501 顺延，全满复用 VLT `createList` 自动新建下一序号清单（已自动关联当前影片）；取消勾选从组内所有含片清单批量移除。含设置开关 / 自定义匹配正则 / 不参与合并的排除名单（基础配置面板「清单收藏合并」分区）、部分含片半选态、合并行展开明细与「整理」（当前影片组内去重收敛）。附 33 个纯逻辑单测。

## v1.30.4

**发布日期**：2026-07-26

### 优化

- **外站探测请求伪装浏览器导航头**（doc/199）：`GM_xmlhttpRequest` 默认不携带 `Sec-Fetch-*`/`Referer` 等导航头，Cloudflare 将其判定为机器人请求返回 403。新增 `buildBrowserNavHeaders` 共享函数，为 `doPreloadSite` 和 `probeSite` 的搜索请求补充完整浏览器导航头（`Sec-Fetch-Site: same-origin` + `Referer: <origin>/` + `Accept-Language` 等），使请求与浏览器地址栏直接访问一致，尝试绕过 Cloudflare 跨域拦截。

## v1.30.3

**发布日期**：2026-07-26

### 修复

- **修复 gmRequest 重定向检测误判**（doc/197）：`response.finalUrl` 为可选字段，部分 Tampermonkey 版本不返回；缺失时 `undefined !== requestUrl` 恒真，导致所有 `followRedirect: true` 请求被误判为重定向而拒绝。增加 `finalUrl` 存在性检查，并在 `reject()` 后补 `return` 阻止执行流落入状态码判断分支。
- **修复 osp-preload doPreloadSite 三处 bug**（doc/198）：① `getDetailPageHref` 返回 falsy 时由静默 `return` 改为 `throw`（对齐 probeSite 行为）；② 登录页检测收窄为 title 关键词 + 登录表单选择器 + missav 特征文本，移除宽泛的 `bodyText.includes('登录')`（避免匹配搜索结果页导航栏"登录"按钮）；③ catch 块增加"重定向"错误分类，输出"域名失效（被重定向）"日志。

## v1.30.1

**发布日期**：2026-07-25

### 优化

- **消除全部 ESLint 警告（764 → 0）**（doc/196）：第三方库 any 文件级 disable、死初始值、空 catch、preserve-caught-error、表达式语句、无用 try/catch、hasOwnProperty、import type 等 20 个文件纯 lint 修复，零业务逻辑变更。

## v1.30.0

**发布日期**：2026-07-25

### 重构

- **跨站同步共享基础设施 `src/core/sync/`**（doc/195）：提取三处重复的 Web Locks 包装为 `withExclusiveLock`（car-list-reader / car-status-db / vlt-lock-queue 同款）、两处重复的串行队列为 `KeyedQueue`（missav enqueueConsume / vlt enqueueAssociationTask 同款）；新增意图日志 `sync-intent-journal`（借鉴 VLT pending journal，崩溃后下次加载恢复未完成消费）。car-status 两侧迁移到共享基础设施，删除 3 份近乎相同的锁实现与 2 份队列实现。

### 新增

- **MissAV 消费侧增强**（doc/195）：增量/全量消费前后写/清意图日志，页面加载时恢复上次未完成消费的载荷；全量快照读取加双读一致性校验（间隔 50ms 复读，修订号不一致时取第二次结果，防止读取期间 javdb 正在写入导致混合数据）。

### 修复

- **pushDelta 竞态**（doc/195）：详情页收藏/已看/屏蔽触发 `saveCar` 后异步增量推送可能被紧随的 `utils.closePage()` 中断导致 GM 写入丢失。`CarListReaderPlugin` 新增 `pendingPush` 跟踪与 `waitForPendingPush()`，`DetailPageButtonPlugin` 在三处 `closePage` 前等待增量推送完成。

## v1.29.0

**发布日期**：2026-07-25

### 重构

- **统一跨站同步协议，删除双路径**（doc/194）：删除 `crossSiteSyncProtocol` feature flag 及全部 10 处分支，P3 协议（修订号 journal + 门控 + 对账 + 回滚）成为唯一实现；删除 6 对重复函数的旧版本（`syncFullCarStatus`/`pushDelta`/`consumeFull`/`consumeDelta`/`upsertLocalCars`/`importLocalDB`）并去掉 Flagged 后缀；删除 `car-status-delta-route.ts` 补丁模块（43 行）及其测试；清理死常量 `GM_KEY_LAST_SYNC_TS`、重复函数 `buildJavdbUrlLocal`；净减 ~488 行。

## v1.28.34

**发布日期**：2026-07-25

### 修复

- **iframe 详情页增量回调未注册**（doc/193）：javdb 详情页在 layui 弹窗 iframe 中打开，`CarListReaderPlugin.handle()` 的 `window.self !== window.top` 守卫导致 `setCarListChangeCallback` 从未在 iframe 中执行；详情页收藏/已看/屏蔽操作触发 `saveCar` 时 `carListChangeCallback` 为 `undefined`，增量静默丢失，missav 永远只能拿到旧快照。修复：callback 注册移到 iframe 守卫之前，菜单/全量同步/诊断仍限 top frame。

## v1.28.33

**发布日期**：2026-07-25

### 修复

- **跨站同步消费侧健壮性加固**（doc/192）：提取 `car-status-journal.ts` 共享模块消除 javdb/missav 两端 6 个重复纯函数；新增强制重新同步菜单（清除 IDB 水位线后重新消费）；页面加载消费验证（GM 修订号 > IDB 水位线时自动补消费）；视频页选择器兜底（精确选择器未命中时回退全页扫描）。新增 22 个消费管线集成测试。

## v1.28.32

**发布日期**：2026-07-24

### 新增

- **跨站同步诊断菜单命令**（doc/191）：javdb 端新增 `🔍 诊断：跨站同步发布侧`、missav 端新增 `🔍 诊断：跨站同步消费侧` Tampermonkey 菜单命令，一键转储 GM 修订号/增量 journal/全量快照/IDB 元数据/页面水位线等全部同步状态到控制台 + 剪贴板；纯只读诊断，不修改任何同步逻辑。新增 `GM_info` 类型声明与 grant。

## v1.28.31

**发布日期**：2026-07-24

### 修复

- **MissAV 徽章状态冻结**（doc/190）：`renderBadges` 对已挂载 `.missav-status-tag` 的缩略图无条件跳过，跨站同步后 `processAll()` 再次调用时 IDB 数据已更新但徽章不刷新。`createBadge` 写入 `dataset.status`，`renderBadges` 改为比较已有徽章状态与 carMap 新状态，变更时移除旧徽章重建；状态未变仍跳过（性能不退化）。原始脚本无跨站同步，skip 在其场景无害，本修复为新增功能服务。

---

## v1.28.30

**发布日期**：2026-07-24

### 修复

- **MissAV 增量消费按载荷形状路由**（doc/189）：修复跨站 flag 不对称（javdb 开 crossSiteSyncProtocol、missav 没开）时增量**静默丢数据**——javdb=ON 把 GM_KEY_CAR_STATUS_DELTA 写成数组 journal，missav=OFF 的旧 consumeDelta 只认单对象 `.action`，收到数组两分支皆不进、直接 processAll，不写库不报错。消费端改按载荷形状路由（抽纯函数 seam `deltaRoute`：数组无条件走 consumeDeltaJournal，单对象维持本地 flag 门控）+ 初始化 flag-OFF 分支补消费数组兜底；flag 对称（双 OFF/双 ON）行为逐字节不变。与 doc/188 IDB 版本 bug 独立的第二个 bug。新增 tests/delta-route.test.ts（8 用例）。

---

## v1.28.29

**发布日期**：2026-07-24

### 修复

- **MissAV IDB 版本冲突**（doc/188）：P3 移植引入双 opener（v1/v2 同名 DB），flag-ON 全量消费升级 v2 后旧 CRUD 函数 openLocalDB(v1) 抛 VersionError 致标签不渲染；统一为单一 opener 打开 MISSAV_DB_VERSION + sync_meta 创建守卫，flag-OFF 首次运行 v1→v2 升级（空 sync_meta 无副作用）。

---

## v1.28.28

**发布日期**：2026-07-24

### 修复（flag-ON 一致性，默认关路径不变）

- **跨站同步全量触发门控补全**（doc/187）：handle() 页面加载全量同步 + 菜单命令「🔁 全量同步车辆状态到 missav」回调，在 featureFlags.crossSiteSyncProtocol 开时均改走 syncFullCarStatusFlagged（修订号保护发布 + 裁剪增量日志），与 pushDelta/consume* 门控模式一致；修复 flag-ON 下旧全量快照覆盖新快照、手动全量同步毒化修订号序致后续增量被误判过期、增量日志在页面加载/手动路径不裁剪的问题。flag 关两条路径均走原 syncFullCarStatus，逐字节不变；flag 关字节等价不变量保持。经 AST 全树枚举 syncFullCarStatus / replaceLocalCars 调用点确认无遗漏未门控调用方。

---

## v1.28.27

**发布日期**：2026-07-24

### 新增（默认关闭，需实测启用）

- **跨站车号状态同步协议升级**（doc/187，featureFlags.crossSiteSyncProtocol 默认关）：移植 codex-dev 的 Web Lock 跨标签互斥 + 增量 journal 压缩 + 条件回滚 + MissAV IDB v2 sync_meta + 批量对账，替换 replaceLocalCars 的 objectStore.clear()。flag 关时行为与改动前逐字节一致（既有函数体未改，仅调用点分支）。**启用前须跨标签实测**。

---

## v1.28.26

**发布日期**：2026-07-24

### 修复

- **回退 @noframes**（doc/186）：v1.28.23 的 `noframes: true` 使脚本不在任何 iframe 运行，导致视频流打开的 iframe 视频详情页不加载脚本；删除该指令恢复 iframe 执行（`@match` 已限定执行源，边际安全收益不值得破坏功能）。

---

## v1.28.25

**发布日期**：2026-07-24

### 安全

- **review-item 评论正文 XSS 加固**（doc/185）：来自 JavDB API 的不可信正文 HTML 改由 safeReviewNodes（DOMParser 遍历）安全渲染——文本转义、`<a>` 经 sanitizeUrl + 强制 rel、白名单内联标签（含 span）保留并仅复制 class/style、其余标签剥离；可信星级 `stars` 维持原 raw 注入。修正首版 strip-all 对 ed2k 高亮 / a-primary 的视觉回归。

---

## v1.28.24

**发布日期**：2026-07-24

### 安全

- **日志 XSS 中和**（doc/184）：addLog 不再内嵌 HTML，logger-log-entry 以 linkifySafe 在渲染期转义文本段 + sanitizeUrl 净化链接段，消除 dangerouslySetInnerHTML；公共 API 与 §9.2 console 分层不变。
- **tooltip innerHTML → textContent**（doc/184）：确认全部 data-tip 来源为纯文本后改用 textContent。
- **出站链接加固**（doc/184）：消灭 javascript: 注入（missav-renderer / section-error-message）；movieId 与搜索查询 encodeURIComponent；window.open 统一 noopener,noreferrer。
- **unsafeWindow 收敛**（doc/184）：高权限全局改挂沙箱 window，关闭页面窗口泄漏面。
- **延后**：review-item 评论正文（JavDB 非可信 HTML）的 dangerouslySetInnerHTML 消除需 DOMParser 遍历，延后至 good 模型 / 人工复核（既有面，非回归）。

---

## v1.28.23

**发布日期**：2026-07-24

### 修复

- **详情页清单面板超时保护**（doc/183）：ensureListPanel 添加 15s 超时上限，超时后回退挂载到 nav 末尾，防止 OtherSite 插件未启用时永久卡住。

### 安全

- **@noframes**（doc/183）：vite.config.ts 添加 noframes: true，防止脚本在 iframe 内执行。
- **导出安全函数**（doc/183）：escapeText/escapeAttr/sanitizeUrl 从 jsx-to-string 内部函数改为 export，供插件直接调用。

---

## v1.28.22

**发布日期**：2026-07-24

### 修复

- **修复 pageTypes 与内部路径守卫不匹配（第二轮）**（doc/182）：系统性审计发现 FavoriteActressesPlugin（演员页收藏按钮失效）和 VisitHistoryPlugin（非详情页访问不记录）存在同类 pageTypes 门控 bug；移除 pageTypes 覆写，依赖内部路径守卫。

---

## v1.28.21

**发布日期**：2026-07-24

### 修复

- **修复 /users/lists 页面插件被跳过**（doc/181）：VideoListsTagPlugin 和 ListReadingStatusPlugin 的 `pageTypes: ['detail', 'list']` 导致在 /users/lists（pageType='unknown'）上被 matchesPage() 静默跳过；移除 pageTypes 覆写，依赖 handle() 内部路径守卫。

---

## v1.28.20

**发布日期**：2026-07-24

### 重构

- **CSS 筛选芯片共享基础提取**（doc/180）：status-tag-filter / video-lists-tag / preload-status-badge 三文件的筛选栏+芯片基础样式（~30 声明 × 3）提取为 filter-chip-base.css 分组选择器；各插件 CSS 仅保留 active 配色与变体；零偏差处理（inline-block 基础 + preload inline-flex 覆盖）。
- **覆盖缺口说明**：先前 TS/TSX 锚点的复用扫描未覆盖 CSS-to-CSS 跨文件重复；本次由导演级 CSS 全文件审查发现。

---

## v1.28.19

**发布日期**：2026-07-24

### 重构

- **C3 simple_lists 分页获取去重**（doc/178）：提取 fetchSimpleListsPage 到 core/util/util-simple-lists.ts；dpb-list-panel-fetch 保留 collect-all+throw，vlt-server-api 保留 search-one+catch→null；消除 ~29 行跨插件重复。
- **C1 back-to-top CSS 孪生去重**（doc/178）：4 条规则块逐字节相同，合并为分组选择器 #jhs-back-to-top, #jdb-wf-back-to-top；删除 list-waterfall-plugin.css 冗余块（~52 行），保留 @keyframes jdb-wf-spin。
- **C2 back-to-top 逻辑对**（doc/178）：分级 L/N-A，不合并（jQuery tween vs native smooth 共存为设计意图），记录备查。
- **复用采纳扫描**：broadcast 总线 / failWithToast / ColoredTextCell 全 N/A/L。

---

## v1.28.18

**发布日期**：2026-07-24

### 重构

- **Round-4 原子化拆分**（doc/177）：18 个超 400 行文件拆分为原子模块，新建 7 个子目录 + 25 个新模块；list-page-plugin 734→258（此前从未原子化）、vlt-create-list 687→11、dpb-list-panel 658→428、vlt-db 571→83、common-util 522→283、logger 507→259 等。
- **D1 去重**：list-page 3× textContent 替换块提取为 `replaceTitleTextNodes`。
- **Ratchet 合规**：core 根 28 / util 18 / video-lists-tag 20 均在上限内。
- **eslint 警告下降**：60→59。

---

## v1.28.17

**发布日期**：2026-07-23

### 重构

- **三重广播总线统一**（doc/176）：新建 core/util/broadcast.ts（broadcastSend + broadcastSubscribe），统一 4 发送 + 3 订阅点的三通道收发，线格式逐字节保留；消除"修 bug 须改 4 处"隐患（~140 行去重）。
- **failWithToast 补全**（doc/176）：car-list-ops 10 对 + keyword-ops 1 对 show.error+throw 改 failWithToast。
- **红色 span 组件合并**（doc/176）：LogColored/ConfirmWarn 合并为 ColoredTextCell 薄包装，经 jsxToString 实证输出逐字节相同。
- **Fc2 骨架合并 DEFERRED**（doc/176）：共享骨架仅 ~6-10 行，干净合并需 ≥3 slot prop，判定为有害过度抽象，标记 resolved-by-deferral。
- **eslint 警告下降**：74→60。

---

## v1.28.16

**发布日期**：2026-07-23

### 重构

- **Wave 2 原子化拆分**（doc/175）：setting-plugin.tsx 1568→497（5 模块 + WebDAV 凭据去重 + withLoading + downloadJson）；history 782→511、blacklist 780→441（tabulator 配置复用 + 业务模块）；preview-video 661→157、new-video 589→288（5 模块 + util-status-tag）。
- **组件复用合并**（doc/175）：history 源/状态单元格合并为 shared/colored-text-cell，删除 2 冗余组件。
- **eslint 警告下降**：123→74（拆分消除内联 any 块）。

---

## v1.28.15

**发布日期**：2026-07-23

### 重构

- **Wave 1 原子化拆分**（doc/174）：storage-manager.ts 1321→415（6 仓储模块）；vlt-tags.ts 1028→421（3 模块）。
- **组件复用合并**（doc/174）：review/related 七对组件合并为 shared/ 参数化组件，vlt/missav 面板合并为 sync-panel，删除 16 冗余组件。
- **共享工具抽取**（doc/174）：util-translate / util-async(withLoading) / tabulator-factory / back-to-top / failWithToast，接入 10 处调用点。

---

## v1.28.14

**发布日期**：2026-07-23

### 修复

- **设置面板 UI 统一化**（doc/173）：CSS Grid 表单布局（180px 标签 + 撑满输入框）；统一控件样式（36px 高/6px 圆角/focus 蓝色光环）；移除 emoji 密码切换按钮（依赖浏览器原生）；iOS 风格 toggle 开关；分区标题+分隔线；统一按钮色系；颜色选择器样式化。8 个原子表单组件（SettingRow/Input/Select/Toggle/Checkbox/Section/Button/ColorRow）；9 面板全部重构；120 个 jQuery 选择器审计全通过。独立预览页 preview/settings-preview.html。

### 重构

- **vlt-sync.tsx 最终拆分**（doc/173）：2259→27 行 barrel + 5 新模块（helpers 338 / checkbox 288 / server 484 / create-list 687 / list-mgmt 340）。

---

## v1.28.13

**发布日期**：2026-07-23

### 重构

- **5 个大文件职责拆分**（doc/172）：detail-page-button-plugin 2043→413（+6 模块）、other-site-plugin 1178→510（+5 模块）、list-reading-status-plugin 1103→275（+4 模块）、common-util 1094→519（+10 模块 facade 模式）；vlt-sync 上轮已拆 2425→2259（+3 模块）。
- **组件目录重组**（doc/172）：src/components/ 从 120+ 平铺文件重组为 25 个子目录（review/related/blacklist/dialogs/magnet-hub/actress/history/setting/top250/dpb/hit-show/image-preview/image-recognition/nav/log/other-site/preview-video/screen/subtitle/movie/want-watched/misc 等），直接文件数 0，144 处 import 路径更新。
- **机械门禁更新**：check-structure.ts 移除 4 个 FILE_CEILINGS + 1 个 DIR_CEILINGS 条目。

---

## v1.28.12

**发布日期**：2026-07-23

### 修复

- **设置面板 UI 布局修复**（doc/171）：移除 `.form-content` 的 max-width/min-width 限制；密码字段用 flex 容器包裹防止切换按钮换行。
- **WebDAV 401 修复**（doc/171）：备份/查看操作优先从输入框读取凭据（未保存的编辑即时生效），回退 GM 存储。
- **WebDAV URL 丢失修复**（doc/171）：loadForm 增加旧格式 `settings.*` 回退 + 首次加载自动迁移到 GM 新格式。

### 优化

- **WebDAV 备份移除加密**（doc/171）：WebDAV 备份改为明文 JSON 上传（私有服务器无需加密）；移除 backupPassword 检查和 encryptBackupV2 调用；保留 importData 解密路径兼容旧加密备份；保留 exportData 本地加密。WebDAV 凭据不在备份 payload 中（BACKUP_GM_KEYS 不含 jhs_webdav_* 键）。
- **transition:all 反模式窄化**（doc/171）：image-recognition-plugin.css `#upload-area` 的 `transition: all` 窄化为具体属性。

---

## v1.28.11

**发布日期**：2026-07-23

### 修复

- **4 处残留内联 UI 模板修复**（doc/170）：common-util insertStyle / new-video 头像弹窗的
  `<style>` 拼接改走 StyleBlock/styleBlockHtml；list-waterfall 回到顶部 SVG、review 星标
  改走新组件 scroll-top-icon / review-star-icon。

### 重构

- **死 SVG 常量清理**（doc/170）：删除 icons.ts 5 个零读取 SVG 常量及 base-plugin 对应
  import/字段（SETTING/CHECK/ACTRESS/NEW/BLACKLIST_SVG）；3 个在用常量经 DSI 组件消费保留。
- **零硬编码 HTML 边界写死**（doc/170 / AGENTS §9.7）：明确违规/needle 豁免/jQuery 构造
  idiom/sanctioned 常量四类，禁止把 `$('&lt;tag&gt;')` 元素构造误判为违规。

---

## v1.28.10

**发布日期**：2026-07-23

### 修复

- **标题栏检索按钮无响应**（doc/169）：toggleOtherNavItem 在 1024-1599px 显示未绑定的站点检索栏，改为桌面宽度统一显示已绑定的自定义检索框。

### 重构

- **零硬编码 HTML**（doc/169）：15 文件全部内联 HTML 字符串字面量提取为 ~25 个新 React 组件 + 3 个 CSS 提取 + 2 个 SVG dangerouslySetInnerHTML 常量；src/ 全树零内联 HTML。
- **setting-dialog 拆分**（doc/169）：940 行 → 171 行 + 9 面板子组件（setting-panels/ 子目录）。
- **api.ts any 收窄**（doc/169）：14 any → 0；eslint warnings −19。
- **机械结构门禁**（doc/169）：scripts/check-structure.ts 独立命令，800 行/20 文件棘轮。
- **AGENTS §10/§11**（doc/169）：大文件拆分 + 目录规划规则写死。
- **.tsx→.ts 重命名**（doc/169）：vlt-plugin + rating-display-plugin（无 JSX）。
- **fc2 组件子目录**（doc/169）：6 组件移入 components/fc2/。

---

## v1.28.9

**发布日期**：2026-07-23

### 重构

- **二轮内联 HTML 提取**（doc/168）：提取 fc2-plugin.tsx 和 fc2-by-123av-plugin.tsx 中 4 处 HIGH 残留动态内容模板为 4 个新 TSX 组件（fc2-movie-detail/fc2-magnet-item/fc2-123av-detail-dialog/fc2-123av-movie-info）；HIGH 内联 HTML 从 4→0。
- **§9.1 导入顺序修复**（doc/168）：5 个重命名插件文件的六组导入顺序违规修正。
- **死代码清理**：删除 fc2-by-123av-plugin.tsx 的 `void YES;` hack 及未使用导入。

---

## v1.28.8

**发布日期**：2026-07-23

### 重构

- **内联 HTML 模板字面量提取为 TSX 组件**（doc/167）：将 7 处 HIGH 级别内联 HTML（~135 行）从插件/核心/常量文件提取为 6 个新 TSX 组件 + 复用 1 个已有组件；删除 `constants/api.ts` 的 `markDataListHtml()` 重复函数与 `javDbApi` 聚合对象；5 个文件因 JSX 语法从 `.ts` 重命名为 `.tsx`；`jsx-to-string.ts` 新增 `htmlFor`→`for` 属性映射消除 `as any` hack；组件总数 91→97；eslint warnings −1。

---

## v1.28.7

**发布日期**：2026-07-23

### 修复

- **导航栏「设置」「鉴定记录」按钮多余下拉箭头**（doc/166）：修复 javdb.com
  顶部导航栏插件注入的「设置」「鉴定记录」按钮显示 Bulma `.navbar-link::after`
  边框三角箭头（「设▼」）的问题。根因为 CSS 提取重构遗留缺陷：
  `src/styles/setting-plugin.css` L1 的动态占位符为小写 `__css_text__`，与
  `setting-plugin.tsx` `initCss()` 中 `.replace('__CSS_TEXT__', cssText)` 的大写
  形式不匹配，且占位符与选择器融合在同一行，致使原本用于压制站点继承箭头的
  `.nav-btn::after { content: none !important; }` 规则变成无效选择器
  `__css_text__ .nav-btn::after` 而被浏览器丢弃。修复：将占位符改为独立行的大写
  `__CSS_TEXT__`（与运行时替换精确匹配，动态容器宽度 CSS 正常落地），
  `.nav-btn::after` 恢复为有效独立规则，压制全部四个携带 `nav-btn` 类的注入按钮
  （setting-btn / mini-setting-btn / historyBtn / miniHistoryBtn，桌面与 mini 变体）
  的箭头；占位符行附 `stylelint-disable-next-line selector-type-case` 注释（占位符
  须保持大写），注释文案刻意不含占位符字面量以免抢占 `String.replace` 的首次匹配。
  未改动 `setting-plugin.tsx` 及任何组件（按钮 `nav-btn` 类与原始 userscript 字符级
  一致）。`tsc -b && vite build` 通过、28/28 测试全绿、ESLint 0 errors（786 基线
  警告无新增）、Stylelint 0 errors。

---

## v1.28.6

**发布日期**：2026-07-23

### 修复

- **iframe 弹窗回归修复**（doc/165）：移除 doc/136 误加的 `@noframes`（vite.config `noframes: true`），恢复脚本注入同源 layer 详情 iframe——原始 archetype 头部无此指令，且 `utils.openPage`/跨 frame ESC 闸门/`car-list-reader` 自守卫均预设 in-iframe 执行；`@noframes` 同时导致弹窗「不加载脚本信息」与「UI 错乱」（脚本未跑故样式未注入），顶层标签页非 iframe 故不受影响。保留 doc/136 收窄后的 3 个官方 `@match`（真实安全意图不变）。双触发复核：全部启动期副作用均为每文档独立/幂等/页型门控/自守卫/跨 frame 设计/与原始同行为，无数据/功能双触发回归；唯一新 cosmetic nit 为真实 Tampermonkey 下弹窗 iframe 可能重复登记「📊 插件诊断」菜单项（已记录、deferred，非用户报告的页面坏损）。visit-history 守卫经路径键分析**驳回**（顶层=列表、弹窗=详情为两条正确不同记录，加守卫反致覆盖回归）。

### 重构

- **feature-flags 强类型收敛**（doc/165）：`Record<string,boolean>` → 封闭 `interface FeatureFlags`（无索引签名）+ 逐键 JSDoc，使键集合成为编译期可校验契约，与项目强类型风格统一；grep 全 src 证实 `featureFlags` 零动态访问（全按名），故封闭接口不破坏任何调用点；16 键/默认值/localStorage 覆盖 IIFE 逐字节保留，行为不变；tsc 全码库编译零错误、28/28 测试不变、eslint 786/0 未增警告。

### 文档

- **AGENTS §6.3 顺序修正 + @types 已核实**（doc/165）：将 doc/164 误插于 seam 与 devDependencies 之间的「增量 any 消除」bullet 移至版本规则 bullet 之后；并在 backlog 行补注 `package.json` devDependencies 确无 `@types/jquery`/`@types/tabulator-tables`/`@types/layui-layer`（已核实，即 786 警告主体来源）。
- **结构/目录优化规划**（doc/165，deferred）：核实当前 `src/` 布局已符合 AGENTS §2、无 doc 提议重组 `core/`/移动 feature-flags（其「不统一」实为弱类型，已修复）；真正的结构债为 `vlt-sync.ts`(2428)/`detail-page-button-plugin.tsx`(2041)/`setting-plugin.tsx`(1571)，给出 `vlt-sync` 按广播/远程同步/锁队列/编排的拆分大纲，待单独立项，本轮不做无依据目录搬迁。
- **浏览器验证诚实声明**（doc/165）：无头 Chromium 无 `GM_*` 宿主，无法忠实运行 userscript；@noframes 回归静态可证，弹窗修复效果需用户在自有 Tampermonkey 目视确认。

---

## v1.28.5

**发布日期**：2026-07-23

### 类型

- **storage-manager 迁移方法增量 any 消除**（doc/164）：对已触及文件按批次 6
  「触及即消除」规则，将 `clean_no_url_blacklist` / `merge_blacklist` /
  `merge_favoriteActress` / `merge_tow_car_list_table` 四个迁移方法的 `any[]`
  重类型为既有接口 `CarRecord[]` / `BlacklistItem[]` / `FavoriteActress[]`，回调参数
  改由上下文推断（接口含旧迁移字段可选属性 + `[key:string]:any` 索引签名，故
  `delete item.actress` / `item.role = …` / 展开赋值仍合法，零 `as any` 回填、无隐式
  any）。`tsc -b` 严格编译通过；eslint `no-explicit-any` 警告实测 **805→786（−19）**；
  行为不变，28/28 测试全绿。`merge_table_name`（混合形状旧键数组）、
  `async_merge_other`（`Setting` 类型）、`getBlacklistCarList` 原始读（经 any 型
  copyObj/deepFreeze 无下游收益）三项有意保留为 backlog，见 doc/164。

## v1.28.4

**发布日期**：2026-07-23

### 正确性

- **schema 迁移回归测试 + 可注入存储 seam**（doc/162）：为 `StorageManager` 增加
  构造函数 `forageInstance?: unknown` 注入点与 `__resetForTesting()` 单例重置
  （仅测试），落地 doc/161 推迟的迁移幂等性回归套件（5 用例：version=6 幂等 /
  version=3 门控仅跑 4-6 / 全量 0→6 旧键迁移+删除 / 迁移后缓存失效 / 失败步骤保留
  版本号下次重试）；`tests/storage-migration.test.ts` 用 jsdom 环境 + 手写
  in-memory fake forage，无新依赖。
- **§9.2 违规修正**（doc/162）：`merge_table_name` 6 处裸
  `console.log('更正', oldKey)` → `clog.debug`（storage-manager 属项目核心基础
  设施，不适用集成脚本跟踪例外）。
- **附件四缺陷复核**（doc/162）：附件列举的 stale-cache / 冻结对象 TypeError /
  无错误隔离 / 首记录当版本号四项**均已被 doc/135 修复**（`runMigrations` 后置
  缓存全清、迁移直读 forage 绕过 deepFreeze、逐步 try/catch + 版本保留重试 +
  navigator.locks、`clean_no_url_blacklist` 已全量 `.filter/.map` 扫描无 `[0]`
  启发式）；本轮无对应方法体改动。


## v1.28.3

**发布日期**：2026-07-23

### 一致性

- **core 模块导入顺序修正**（doc/157）：`image-preview.tsx` 和 `tooltip.ts` 的
  CSS?raw 导入从首位移至末位，符合 AGENTS.md §9.1 六组约定。core 目录其余
  26 个文件导入顺序已合规；console 维度全清洁（仅 clog.*/show.*，无裸 console.*）。

## v1.28.2

**发布日期**：2026-07-23

### 一致性

- **剩余插件错误处理 / 导入 / toast 一致性**（doc/155）：39 个插件文件 159 处
  修复——catch 块 `console.error`→`clog.error`、`show.error` 直传 Error / 不安全
  `e.message || e` 改为 `instanceof` 守卫、导入按六组约定重排、移除死调试日志与
  重复 `console.error`。
- **devtools 跟踪日志保留（零偏差修正）**（doc/155）：集成脚本的
  `${LOG}`/`${LOG_PREFIX}`/方括号前缀跟踪体系（vlt-sync/vlt-tags/vlt-reconcile/
  list-reading-status/page-sort/status-tag-filter/list-waterfall/modal-list-disabler/
  other-site 预加载/missav-quick-copy）回退为 `console.log/warn`——`clog.log/warn`
 仅写面板不打 devtools，转换会静默丢失同步诊断输出；`%c` 着色日志工厂
  （car-status-logger、rating-utils）按 archetype 原样恢复；`logger.tsx` 的
  error-only 转发为有意设计，未改动。项目自有代码继续用 `clog`，集成本地脚本保留
  原生 devtools 跟踪——这是有意的分层（沿用第三轮先例）。

## v1.28.1

**发布日期**：2026-07-23

### 一致性

- **错误处理统一化**（doc/154）：detail-page-button-plugin（13 处）、history-plugin、
  blacklist-plugin 的 catch 块由 `console.error` 改为 `clog.error`，写入类失败补
  `show.error` 用户反馈；修复 `show.error(err)` 直传 Error 对象渲染为
  `[object Object]` 的问题（字幕搜索）。
- **导入顺序统一化**（doc/154）：main.tsx + 5 个插件按六组约定重排（外部类型 →
  常量 → 核心 → 本地插件 → 组件 → CSS?raw 最后）；入口文件 CSS?raw 由中段移至末尾。
- **CSS 类名去冲突**（doc/154）：`.menu-btn` 在 common-toolbar 与 setting-plugin
 重名冲突，拆为 `.jhs-toolbar-menu-btn` / `.jhs-setting-menu-btn`（13 文件 68 处
  调用点同步）；video-lists-tag.css 前半段无缀类名统一加 `jhs-vlt-` 前缀
  （23 个类 + 1 个 keyframes，跨 4 文件调用点同步）。

## v1.28.0

**发布日期**：2026-07-23

### 优化

- **z-index 统一化**（doc/153）：9 个 CSS 文件的超大 z-index（9999~9999999999）
  统一为设计令牌变量：`--jhs-z-page: 9999`（页面内元素：back-to-top/load-all/
  瀑布流按钮/tag 下拉）和 `--jhs-z-top: 999999999`（above-layer 层：tooltip/
  loading/logger/fc2/visit-history-tooltip）。layer.js z-index 无上限递增，
  above-layer 层需 genuinely large 常量保证始终在弹窗之上。
  image-preview.css 的 `/* __Z_INDEX__ */` 占位符保留（运行时动态替换）。

## v1.27.9

**发布日期**：2026-07-23

### 优化

- **合并两套返回顶部控件**（doc/152）：ListWaterfallPlugin 的 `#jdb-wf-back-to-top`
  在 SettingPlugin 的 `#jhs-back-to-top` 已存在时跳过创建（`/users/lists` 页面
  SettingPlugin 已注入返回顶部按钮，避免重复）。
- **package.json 版本同步**（doc/152）：`1.27.5` → `1.27.8`（与 vite.config.ts 同步）。

## v1.27.8

**发布日期**：2026-07-23

### 安全

- **jsxToString XSS 加固**（doc/151）：`renderAttrs` 所有属性值添加
  `escapeAttr()` 转义（`&`/`<`/`>`/`"`），阻止通过 `"` 闭合属性注入
  新属性；`href`/`src` 属性添加 `sanitizeUrl()` 协议校验，阻止
  `javascript:`/`data:`/`vbscript:` 危险协议（返回 `#`）。
  文本节点 `escapeText()` 已有（`&`/`<`/`>`），属性值此前未转义。

## v1.27.7

**发布日期**：2026-07-23

### 优化

- **应用全局类型化**（doc/150）：globals.d.ts 中 6 个应用全局从 `any` 升级为
  精确类型（`utils: CommonUtil`、`storageManager: StorageManager`、
  `gmHttp: GmHttp`、`show: typeof show`、`clog: Logger`、
  `pluginManager: PluginManager`），消除数百处调用点的 `any` 传播。
- **69 处隐藏类型错误修复**（doc/150）：类型化暴露的被 `any` 掩盖的
  类型不匹配，涉及 12 个文件（api.ts/gm-http.ts/storage-manager.ts/
  gfriends.ts/detail-page-button-plugin.tsx/auto-page-plugin.ts/
  blacklist-plugin.tsx/new-video-plugin.tsx/other-site-plugin.tsx/
  fc2-plugin.ts/fc2-by-123av-plugin.ts/history-plugin.tsx/
  list-page-plugin.tsx/list-page-button-plugin.tsx/
  favorite-actresses-plugin.tsx/want-and-watched-videos-plugin.tsx/
  top250-plugin.tsx/setting-plugin.tsx/preview-video-plugin.tsx）。
  修复模式：`null`→`undefined`、`!` 非空断言、`?? undefined`、
  `Number()` 转换、`RequestHeaders` 索引签名。

## v1.27.6

**发布日期**：2026-07-23

### 优化

- **BasePlugin.pluginManager 类型化**（doc/149）：`pluginManager: any` →
  `pluginManager!: PluginManager`，消除 BasePlugin 核心字段的 `any` 类型，
  所有 40 个插件继承精确类型。ESLint 警告 806→805。

## v1.27.5

**发布日期**：2026-07-23

### 新增

- **Stylelint 工具链**（doc/148）：新增 `.stylelintrc.json`
  （stylelint-config-standard + 项目规则覆盖），`bun run lint:css` 脚本。
  `--fix` 自动修复 442 处（`rgba()`→`rgb()` CSS Color L4 + 格式化），
  基线 0 errors。全部 CSS 文件（含 layer-fix.css）均通过 lint。

### 优化

- **AGENTS.md 工具链同步**（doc/148）：§3.6 样式节补充 design-tokens/
  accessibility 注入说明 + transition:all 清理记录；§3.7 全局类型节
  补充 GM API 类型化说明；新增 §3.8 工具链节（build/lint/lint:css）；
  §3.1 CSS 注入枚举补充 design-tokens。

## v1.27.4

**发布日期**：2026-07-23

### 优化

- **ESLint 基线归零**（doc/147 补充）：手动修复 15 个 error 级违规
  （storage-manager.ts 3 处解构 `let`→`const` 拆分、logger.tsx 正则
  字符类内 2 处多余 `\/` 转义），`prefer-const`/`no-useless-escape`
  保持 error 门禁。`bun run lint` 输出 0 errors, 806 warnings。

## v1.27.3

**发布日期**：2026-07-23

### 新增

- **设计令牌**（doc/147）：新增 `src/styles/design-tokens.css`，
  `:root` 定义 CSS 自定义属性（主色/语义色/中性色/间距/圆角/字体/
  阴影/z-index 层级/过渡/触控目标），令牌值与实际调色板一致
  （`--jhs-color-primary: #5d87c2`）。main.tsx 全局注入。
- **ESLint 工具链**（doc/147）：新增 `eslint.config.js`
  （TypeScript，`no-explicit-any`/`consistent-type-imports`/`no-unused-vars`
  均为 warn），`bun run lint` 脚本。
  基线：806 warnings（0 errors），`prefer-const`/`no-useless-escape` 保持 error 门禁。

### 优化

- **CSS `transition: all` 清理**（doc/147）：12 个 CSS 文件中 19 处
  `transition: all` 替换为具体过渡属性（color/background-color/opacity/
  transform/box-shadow/border-color），消除全属性过渡反模式，
  保留原有 duration 和 timing-function。

## v1.27.2

**发布日期**：2026-07-23

### 优化

- **AGENTS.md 架构文档同步**（doc/146）：§3.1 启动序列更新为 17 步
  （initPageContext → processCss 页面过滤 → runMigrations →
  storageRevision → processPlugins → destroyAll）；§3.2 BasePlugin
  新增 sites/pageTypes/destroy，PluginManager 新增 matchesPage/destroyAll。
- **代码一致性修复**（doc/146）：Top250Plugin getName() 对齐 PluginMap
  键名（'TOP250Plugin' → 'Top250Plugin'）；main.tsx 插件计数注释
  更新为 40（38 javdb + 2 missav）。

## v1.27.1

**发布日期**：2026-07-23

### 新增

- **无障碍基础样式**（doc/145）：新增 `src/styles/accessibility.css`，
  全局 `:focus-visible` 焦点环（键盘导航可见，鼠标点击不显示）+
  `@media (prefers-reduced-motion: reduce)` 禁用动画/过渡。
- **GM API 类型化**（doc/145）：`globals.d.ts` 中 6 个 Tampermonkey
  Grant API 从 `any` 升级为精确类型声明（`GMXmlHttpRequestDetails` 接口 +
  函数签名），消除 GM 调用处的类型盲区。

### 修复

- **StorageRevision 跨会话失效**（doc/144 补充）：修订号每会话从 0 开始，
  不跨会话单调递增。修复为任何远程消息都触发缓存失效（senderId 排除自身），
  修订号仅作元数据。

### 优化

- **package.json 同步**（doc/145）：version 同步为 1.27.0，
  description 更新为 JavDB Power Tools 品牌名。

## v1.27.0

**发布日期**：2026-07-23

### 新增

- **StorageRevision 跨标签页缓存失效**（doc/144）：新增
  `src/core/storage-revision.ts`，StorageManager 的 16 个写入方法
  在 `forage.setItem` 成功后调用 `storageRevision.increment()`，
  通过 BroadcastChannel 广播修订号到其他标签页。
  其他标签页收到广播后自动失效 carList/setting/blacklistCarList 缓存，
  解决多标签页同时操作时缓存不一致问题。
  main.tsx 启动时 `storageRevision.init()` + `onRemoteChange()` 注册回调。

## v1.26.0

**发布日期**：2026-07-23

### 新增

- **瀑布流分页状态机**（doc/143）：新增 `src/core/pagination-state.ts`，
  `PaginationStateMachine` 将 auto/click 两种加载模式统一为明确的状态转换
  （idle/loading/error/exhausted），保证有下一页时按钮持续存在。
  `auto-page-plugin` 移除散落的 `hasMore`/`isLoading` 布尔标志，
  14 处引用替换为状态机调用，错误状态支持 retry 恢复。
- **外站预加载 keyed 去重 + LRU 淘汰**（doc/143）：
  `other-site-plugin` 新增 `inflightPreloads` Map，同一 carNum+site
  并发请求复用 in-flight Promise；缓存超过 5000 条时按 ts 淘汰最旧条目
  （无 ts 旧格式优先淘汰）。

## v1.25.3

**发布日期**：2026-07-23

### 优化

- **TaskSupervisor 全量迁移完成**（doc/142）：剩余 4 个插件迁移到
  TaskSupervisor 统一生命周期管理，累计 9 个插件完成迁移：
  - `list-page-plugin`：checkDom MutationObserver → supervisor
  - `list-reading-status-plugin`：MutationObserver + 7 个 addEventListener → supervisor
  - `modal-list-disabler-plugin`：body MutationObserver → supervisor
  - `list-waterfall-plugin`：scroll/click addEventListener + setTimeout → supervisor

### 新增

- **ListDomBus 列表页 DOM 变更总线**（doc/142）：新增
  `src/core/list-dom-bus.ts`，集中管理 .movie-list 容器的
  MutationObserver，将新增 .item 元素在 requestAnimationFrame
  内批量分发给注册的处理器。替代各插件各自创建独立 Observer
  的模式，减少 Observer 数量、避免重复遍历、保证单帧内一次性处理。

## v1.25.2

**发布日期**：2026-07-23

### 优化

- **TaskSupervisor 生命周期迁移**（doc/141）：5 个插件从原始
  setTimeout/MutationObserver/addEventListener 迁移到 TaskSupervisor 统一管理：
  - `visit-history-plugin`：setInterval + 4 个 addEventListener → supervisor
  - `auto-page-plugin`：scroll/click addEventListener + 3 个 setTimeout → supervisor
  - `status-tag-filter-plugin`：2 个 MutationObserver + 3 个 setTimeout → supervisor
  - `page-sort-plugin`：waitForContainer MutationObserver → supervisor
    （sortGuard 保留原有 disconnect/reconnect 模式）
  - `other-site-plugin`：2 个 MutationObserver + 2 个 setTimeout → supervisor
  - 所有 5 个插件实现 `destroy()` → `supervisor.abort()`，
    页面卸载时一次性清理全部资源

## v1.25.1

**发布日期**：2026-07-23

### 优化

- **19 个插件 pageTypes 声明**（doc/140）：为所有页面特定插件添加
  `pageTypes` getter，PluginManager 在 processCss/processPlugins 时
  按页面类型过滤，不匹配的插件不注入 CSS、不执行 handle：
  - 详情页（9 个）：detail-page/detail-page-button/favorite-actresses/
    highlight-magnet/preview-video/review/screenshot/translate/visit-history
  - 列表页（6 个）：auto-page/fold-category/list-page-button/list-page/
    page-sort/status-tag-filter
  - 混合（3 个）：other-site/list-reading-status/vlt → `['detail', 'list']`
  - 非详情页（1 个）：key-page-turning → `['list', 'fc2', 'unknown']`
  - 其余 21 个插件保持空 pageTypes（匹配所有页面）

## v1.25.0

**发布日期**：2026-07-23

### 新增

- **Runtime V2 基础设施**（doc/139）：
  - `src/core/page-context.ts`：集中式页面类型检测（`detectPageContext()`），
    将原 main.tsx 散落的 isDetailPage/isListPage/isFc2Page 判定提取为独立模块，
    在 processCss 之前执行，插件可通过 `pageContext` 单例获取检测结果。
  - `src/core/task-supervisor.ts`：AbortSignal 统一生命周期管理，
    提供 `setTimeout`/`setInterval`/`observe`/`addEventListener` 注册方法，
    `abort()` 一次性清理所有资源，防止内存泄漏和幽灵回调。
  - `BasePlugin` 新增 `sites`/`pageTypes` getter（空数组 = 匹配所有，向后兼容）
    和 `destroy()` 钩子。
  - `PluginManager` 新增 `matchesPage()` 过滤（processCss/processPlugins 时
    按 pageType 跳过不匹配的插件）和 `destroyAll()` 方法。
  - main.tsx 启动序列重排：页面判定 → processCss → 迁移 → processPlugins，
    页面卸载时调用 `destroyAll()`。

## v1.24.1

**发布日期**：2026-07-23

### 优化

- **全量同步版本门控**（doc/138）：`CarListReaderPlugin` 不再每次页面加载都
  执行全量 55k 记录同步。新增 `jhs_car_list_rev`（变更代号，每次增量推送递增）
  和 `jhs_car_status_synced_rev`（上次同步代号），仅在数据变更或超过 24 小时
  兜底间隔时执行全量同步。无变更页面加载跳过读取+深拷贝+列存+gzip+GM 写入
  全流程，控制台输出「跳过全量同步」日志。

## v1.24.0

**发布日期**：2026-07-23

### 新增

- **AES-GCM 加密备份 V2**（doc/137）：新增 `src/core/backup-crypto.ts`，
  使用 AES-GCM + PBKDF2-SHA-256（100,000 次迭代）替代原 Caesar 位移混淆。
  每次加密使用独立随机 salt（16 字节）和 IV（12 字节），信封包含格式版本、
  算法标识和创建时间。旧 V1 格式仅保留导入兼容。
- **备份口令字段**（doc/137）：设置面板「数据备份」新增「备份口令」输入框
  （`type="password"` + 👁 切换），口令存储在 GM 私有存储，永不写入备份文件。

### 安全

- **WebDAV 凭据迁移到 GM 私有存储**（doc/137）：`webDavUrl`/`webDavUsername`/
  `webDavPassword` 从 settings 对象（明文 IndexedDB）迁移到 `GM_setValue`
  （油猴私有存储），保存时自动清除旧字段。页面脚本无法通过 storageManager 读取。
- **备份口令仅本机存储**（doc/137）：`jhs_backup_password` 存储在 GM 私有存储，
  不随备份文件导出。新设备恢复时需重新输入口令。

## v1.23.0

**发布日期**：2026-07-23

### 安全

- **权限边界收窄**（doc/136）：移除 `unsafeWindow` 上的 `gmHttp`/`storageManager`/
  `WebDavClient`/`encryptCredential`/`decryptCredential`/`pluginManager` 暴露，
  页面脚本不再能访问 HTTP 客户端、存储管理器、加密函数和插件管理器。
  仅保留 `utils`/`loadGfriends`/`filetreeDb`（页面功能依赖）。
- **站点匹配精确化**（doc/136）：删除宽泛 `include`（`javdb*.com`/`missav*.ws`/
  `missav*.live`），保留 3 个官方 `match`；新增 `@noframes` 禁止 iframe 内执行。
- **密码输入隐藏**（doc/136）：WebDAV 密码输入框改为 `type="password"` +
  👁 显示/隐藏切换按钮。
- **备份导入原子性**（doc/136）：`importData` 改为「验证→暂存→切换」三阶段，
  使用临时 localforage 实例（`appData_import_staging`），失败时主数据库不变。
  导入成功后自动执行 `runMigrations()` 迁移老备份。
- **备份附加存储白名单**（doc/136）：`applyBackupExtras` 新增
  `ALLOWED_LOCALSTORAGE_KEYS`（17 键）/ `ALLOWED_GM_KEYS`（7 键）白名单，
  白名单外的键跳过并 warn；拆分为 `stripBackupExtras`（导入前剥离）+
  `applyBackupExtras`（导入成功后写回），确保主数据失败时不写入附加存储。

## v1.22.0

**发布日期**：2026-07-23

### 优化

- **版本化数据迁移**（doc/135）：6 个历史迁移方法改为版本化一次性执行。
  新增 `__jhs_schema_version` 键（当前版本 6），后续启动仅读取版本号（~1ms），
  不再每次页面打开都执行 12 次 IndexedDB 旧键检查 + 5.5 万条番号全量扫描。
  使用 `navigator.locks` 防止多标签页并发迁移；每步成功后才写入版本号，
  失败保留当前版本下次重试。
- **迁移冻结对象修复**（doc/135）：`merge_blacklist`/`merge_favoriteActress`/
  `merge_tow_car_list_table`/`clean_no_url_blacklist` 改为直接 `forage.getItem()`
  读取原始数据，绕过 `deepFreeze`（原代码修改冻结对象会抛 TypeError）。
- **迁移缓存失效修复**（doc/135）：迁移写入 IDB 后统一清理受影响的运行时缓存
  （`cacheCarList`/`cacheFavoriteActressList`/`cache_filter_actor_actress_car_list`/
  `cacheSettingObj`），避免迁移后当前页面继续读取旧缓存。
- **首条记录启发式移除**（doc/135）：`clean_no_url_blacklist` 不再用第一条记录
  判断迁移状态（混合数据会错误跳过），改为版本门控。

### 修复

- **健壮性修复 15 处**（doc/135）：4 处 JSON.parse 无 try-catch（preview-video 3 处、
  screenshot 1 处）、3 处 querySelector/parseInt null 安全（setting-plugin）、
  1 处 actress 非空断言（new-video）、7 处异步/NaN/null 防护
  （common-util/logger/main/api/fc2-by-123av）。

## v1.21.2

**发布日期**：2026-07-23

### 优化

- **`(window as any)` 完全消除**（doc/134）：globals.d.ts 新增 Window 接口
  扩展（8 个第三方库全局字段），libs.ts / _jquery-global.ts / layer-wrapper.ts /
  setting-plugin.tsx 全部 `(window as any)` 替换为类型安全访问，
  代码中 `(window as any)` 从 56 处降至 **0 处**。
- **诊断增强**（doc/134）：Plugin 接口新增 `durationMs` 字段，processPlugins
  记录每个插件 handle() 执行耗时；诊断表格新增「耗时」列 + 总耗时统计；
  插件名 HTML 转义防护。

## v1.21.1

**发布日期**：2026-07-23

### 优化

- **`(window as any)` 类型安全清扫**（doc/133）：将 40 处
  `(window as any).isDetailPage/isListPage/isFc2Page/cleanCache_*/filetreeDb/showImageViewer`
  替换为类型安全的 `window.*` 访问（Window 接口已在 main.tsx 声明），
  `(window as any)` 从 56 处降至 16 处。
- **诊断模块提取**（doc/133）：main.tsx 内联的 25 行诊断 UI 提取至
  `src/core/plugin-diagnostics.ts`（`renderDiagnosticsHtml` /
  `renderDiagnosticsText` / `registerDiagnosticsMenu`），入口文件减至一行调用。

### 新增

- **设置面板「📊 插件诊断」**（doc/133）：设置弹窗新增侧栏菜单项 +
  诊断面板，展示 40 个插件的 CSS/handle 执行状态表格 +
  「📋 复制诊断报告」按钮（纯文本格式，便于反馈问题）。

## v1.21.0

**发布日期**：2026-07-23

### 新增

- **插件诊断菜单**（doc/132）：Tampermonkey 菜单新增「📊 插件诊断」命令，
  弹窗展示 40 个插件的 CSS/handle 执行状态（✅/❌/⏭️），快速定位启动失败插件。

### 优化

- **类型安全插件注册表**（doc/132）：新增 `plugin-registry.ts` 的 `PluginMap`
  接口，将 40 个插件名映射到具体类。`PluginManager.getBean` / `BasePlugin.getBean`
  改为泛型签名，已知插件名返回精确类型（非 `any`），消除 66 处 getBean 调用的
  类型盲区。新增 `registrationComplete` 时序标记 + 未注册插件 `console.warn` 诊断。
- **预存类型错误修复**（doc/132）：修复 6 个被 `any` 掩盖的预存类型错误：
  Beyond60Plugin 死路径类型断言（2 处）、`carNum` null 安全（1 处）、
  不存在的 `getAv123Url` 方法调用（1 处）、`favoriteOne` 多余参数（1 处）、
  `carNum` null 传递（1 处）。

## v1.20.3

**发布日期**：2026-07-23

### 优化

- **api.ts 死代码清理**（doc/131）：删除 4 个零引用导出函数（`removeSignature`/
  `searchMovie`/`getMagnets`/`login`）、2 个去 export（`RequestHeaders`/
  `DEFAULT_REQUEST_HEADERS`）、`javDbApi` 聚合对象从 12 属性精简为仅
  `markDataListHtml`。
- **car-status-sync 日志工厂**（doc/131）：提取 `createLogger(prefix)` 共享工厂，
  消除 car-list-reader/missav-status-tag 的 4×2 重复日志函数。
- **Fc2By123Av 竞态守卫**（doc/131）：`_querySeq` 序列号守卫，防止快速搜索/排序/
  分页操作的后发先至覆盖。
- **base-plugin 类型收窄**（doc/131）：`CarInfo`/`SelectorConfig` 接口去 export。

## v1.20.2

**发布日期**：2026-07-23

### 修复

- **StorageManager 缓存失效缺失**（doc/130）：`removeCar`/`batchRemoveCars`/
  `removeFavoriteActress` 写入 IDB 后未同步运行时缓存字段，`storageCacheDeepCopy`
  开启时后续 `getCarList()` 返回已删除的幽灵记录。
- **MagnetHub 请求无超时 + 竞态**（doc/130）：`GM_xmlhttpRequest` 添加 15s 超时 +
  序列号守卫，修复服务器无响应时永久挂起及快速切换引擎 tab 时旧响应覆盖新结果。
- **JSON.parse 无 try-catch 防护**（doc/130）：`list-page-plugin`（1 处）、
  `other-site-plugin`（7 处）、`actress-info-plugin`（2 处）的
  `JSON.parse(localStorage.getItem(...))` 添加 try-catch，损坏缓存回退空对象
  而非崩溃。
- **Translate 翻译无超时**（doc/130）：裸 `fetch()` 添加 `AbortController` + 10s
  超时，API 无响应时显示「翻译超时」而非永久挂起。

### 移除

- **VideoTitleSpan 死亡组件**（doc/130）：删除零 import、零引用的
  `src/components/video-title-span.tsx`。

---

## v1.20.1

**发布日期**：2026-07-22

### 修复

- **Top250/热播榜单封面图加载失败**（doc/129）：`HitShowMovieItem` 封面 CDN 域名
  替换由硬编码字面量（`tp-iu.cmastd.com`）改为域名无关正则 `_updateImgServer`，
  兼容 API 返回的 CDN 域名轮换，修复 `advanced_search?handleTop=1` 及
  `handlePlayback=1` 榜单封面图无法加载的问题。

## v1.20.0

**发布日期**：2026-07-19

### 新增

- **详情页清单排序与搜索**（doc/128）：清单默认按名称降序排列，可切换名称升序；
  新增即时搜索、清空按钮、已加入/显示数量汇总，并保留用户的搜索和排序状态。

### 优化

- **清单面板结构与视觉**（doc/128）：改为标题、工具栏、条目区和状态区的稳定结构；
  桌面端自适应双列并限制高度，移动端单列自然展开；补齐加载骨架、空数据、失败重试、
  同步中/已满/不可用状态以及键盘焦点、ARIA 播报、44px 触控和减少动态效果支持。
- **完整分页与交互可靠性**（doc/128）：聚合 `/users/simple_lists` 全部分页，使用
  `data-list-id` 将排序后的展示项映射到 JavDB 原生 checkbox；处理 modal 内容替换、
  旧请求覆盖、重复点击、超时和部分分页，避免顺序变化造成误操作。
- **新建清单确认链**（doc/128）：仅在完整基线就绪后允许新建；对新增 ID、规范化名称、
  当前影片勾选状态做服务端权威复核，候选不唯一或网络结果未知时不写本地状态。

---

## v1.19.9

**发布日期**：2026-07-19

### 修复

- **瀑布流点按钮模式只能加载一次**（doc/127）：修复普通分页与 Beyond60 成功后
  loader 仍残留 `waterfall-loading`、导致后续触底检查永久被防重入守卫拦截的问题；
  成功且仍有下一页时现会回到空闲态，下一次触底可重新显示「点击加载下一页」。

---

## v1.19.8

**发布日期**：2026-07-19

### 修复

- **清单服务端/本地关联分叉**（doc/126）：现场确认「迫切想看4」曾为 JavDB
  498 条、本地 501 条，三个本地独有番号来自旧版在 JavDB 请求成功前即写 IDB。
  现在接管原生 checkbox 请求，仅在 `success=true` 且 `/users/simple_lists`
  权威状态复核后提交本地；业务失败回滚 UI，网络结果不确定则保留持久化日志并在
  下次打开页面恢复。
- **清单并发和对账安全**（doc/126）：同一影片/清单使用同页队列 + Web Locks
  跨标签页串行；VLT 四个逻辑对象改为单 IndexedDB 事务；发现数量或当前影片归属
  不一致时，连续抓取两份完整分页快照并通过 revision/epoch/fingerprint guard
  原子校准，任何缺页、重复、验证页或抓取期变化均零写入。
- **其他清单一致性路径**（doc/126）：评分后移出「等待更新」不再允许仅删除本地；
  删除清单改为 JavDB 成功后再删 IDB；平铺面板 checkbox 改按 `data-list-id`
  映射，避免清单顺序变化时操作错项。

---

## v1.19.7

**发布日期**：2026-07-19

### 修复

- **清单 count 漂移致误报 501 上限**（doc/125）：`VltDb.sync` 上限检查改用
  `movie_inventory` 实际关联数而非 `inventory.count` 缓存字段。根因是 count
  字段被存为字符串（如导入数据）后 `count + 1` 字符串拼接到 "4981" 触发
  `>= 501` 误报；并发/外部操作也可能致漂移。每次 sync 对账后 count 收敛。

### 功能

- **加入他清单时自动取消等待更新**（doc/125）：详情页勾选「非等待更新」清单时，
  若视频仍在名称含「等待更新」的清单中则自动取消勾选（复用 doc/124 的 uncheck
  函数）。与 doc/53/124 形成闭环。

---

## v1.19.6

**发布日期**：2026-07-18

### 功能

- **评分后移出「等待更新」**（doc/124）：详情页 0–5 星/已读成功后，若当前
  视频在名称含「等待更新」的清单中则自动取消勾选移出（复用 Stimulus + VltDb
  链路）；不在清单则 noop。与 doc/53 添加自动收藏形成闭环。

---

## v1.19.5

**发布日期**：2026-07-18

### 修复

- **导航栏粘贴自动搜索**（doc/123）：恢复 `#search-keyword` 粘贴文本后自动
  跳转检索。根因是 doc/76 升级 3.3.6.027 时 `navBarNoPaste` 默认 true 整段
  关掉 paste；原版本已跳过图片剪贴板，默认改回 false。

---

## v1.19.4

**发布日期**：2026-07-16

### 优化

- **访问记录悬浮分级**（doc/122）：按秒/分/时/天/更久五档配色（近=安全绿 →
  远=危险红）；无访问记录时显示白框「无访问记录」，避免误以为未生效。

---

## v1.19.3

**发布日期**：2026-07-16

### 变更

- **瀑布流不改地址栏**（doc/121）：列表/清单瀑布流加载与滚动时不再
  `pushState`/`replaceState`，地址栏保持进入页面时的原始 URL。

---

## v1.19.2

**发布日期**：2026-07-16

### 优化

- **触底加载控件**（doc/120）：快捷设置里原生下拉改为分段按钮「自动 / 点按钮」，
  与开关同一行、点击即切换，视觉与操作更顺手。

---

## v1.19.1

**发布日期**：2026-07-16

### 优化

- **快捷设置 UI**（doc/119）：悬浮面板改为分组卡片布局（列表显示 / 浏览行为 /
  功能 / 页面布局），固定宽度右对齐定位（去掉 `-300%` 占位），鼠标移入间隙不再
  闪关（延迟关闭 + 热区桥接），表单事件命名空间防重复绑定。

---

## v1.19.0

**发布日期**：2026-07-16

### 变更

- **瀑布流常开 + 触底加载方式**（doc/118）：快捷设置去掉「瀑布流模式」总开关，
  列表瀑布流默认开启。新增「触底加载方式」：`自动加载下一页` / `点按钮加载下一页`
  （滑到底显示「点击加载下一页」）。「加载全部」在有下一页时始终显示。

---

## v1.18.1

**发布日期**：2026-07-16

### 新增

- **预加载并发数**（doc/117）：设置「预加载配置」增加 `preloadConcurrency`
  （1–10，默认 1 串行）。`AsyncTaskQueue` 支持可配置并发；列表预加载可同时
  发起多路 missav 请求以加速，过高可能触发 Cloudflare，建议 1–3。

---

## v1.18.0

**发布日期**：2026-07-16

### 新增

- **全量长期缓存随 WebDav / 本地备份**（doc/116）：手动备份、自动备份、JSON
  导出统一附带 `__localStorage`（预加载/翻译/演员/评分/截图/访问记录/列表评分
  缓存 + 站点启用等偏好）与 `__gmStorage`（清单阅读进度/评分/瀑布流开关等）。
  导入时 `applyBackupExtras` 写回后剥离，避免写入 IndexedDB。IndexedDB 主数据
  原样全量导出不变。缓存管理面板补充 DMM 伴生/截图/列表评分缓存项。

---

## v1.17.3

**发布日期**：2026-07-16

### 新增

- **访问记录随 WebDav / JSON 备份**（doc/115）：`buildBackupPayload` 增加
  `__localStorage.jhs_visit_history`；手动备份、自动备份、本地导出均包含访问
  记录；导入时写回 localStorage（覆盖）并从 payload 剥离，避免误写入
  IndexedDB。旧备份无该字段时导入不改动本地访问记录。

---

## v1.17.2

**发布日期**：2026-07-16

### 修复

- **访问记录仍需刷新才更新打开时间**（doc/114）：根因是注入时 `history`/`ts`
  闭包固化，且当时未访问的链接不绑监听。改为全部元数据链接绑 hover；
  **每次悬浮与定时 tick 都重读 localStorage** 取最新 ts；500ms 刷新文案；
  `pageshow` 处理 bfcache。新开标签访问后切回详情页无需 F5 即可看到
  「X秒前打开过」并持续跳动。

---

## v1.17.1

**发布日期**：2026-07-16

### 修复

- **访问记录悬浮时间实时跳动**（doc/113）：原先复用全局 tooltip，文案在 hover
  时固化，需刷新页面才更新。改为自定义 `.jhs-visit-tooltip`：mouseenter 启动
  1s 定时器重算「X秒/分钟前打开过」，mouseleave/scroll/resize 隐藏。访问记录
  仍为 localStorage 本地（不随 WebDav 备份，备份仅序列化 IndexedDB）。

---

## v1.17.0

**发布日期**：2026-07-16

### 新增

- **访问记录插件**（doc/112）：新增 `VisitHistoryPlugin`，记录所有打开过的 javdb
  页面（localStorage `jhs_visit_history`，path→时间戳，5000 条 LRU 淘汰）。在影片
  详情页元数据面板的可跳转链接（番號/導演/片商/系列/類別/演員，选择器
  `.movie-panel-info .panel-block .value a[href]`）上悬浮显示「最近打开时间」——
  复用项目全局 tooltip（设 `data-tip-top`，捕获阶段刷新使停留较久仍实时），格式：
  <1 分「X秒前打开过」、<1 时「X分钟前打开过」、<1 天「X小时前打开过」、
  <1 周「X天前打开过」、更久「YYYY-MM-DD 打开过」。路径经 `new URL` 同源归一化
  匹配。`jhs_visit_history` 加入「缓存管理」面板可清理。live 真机验证选择器命中
  14 条元数据链接、归一化与时间格式均符合规格。

---

## v1.16.1

**发布日期**：2026-07-16

### 优化

- **预加载面板加强 + 缓存去重**（doc/111）：(1) 预加载面板移除重复的「清理预加载
  缓存」按钮——它与「缓存管理」面板的「第三方站点缓存」（`jhs_other_site`）是同一
  缓存。改为只读缓存状态（总数 + MissAv/SupJav 分站计数 + 占用，切换面板刷新），
  清理唯一入口回归缓存管理面板。(2) 新增「预加载缓存有效期」`preloadCacheTTL`
  （天数，0=永不过期）：缓存条目写入附 `ts`，读取统一经 `isCacheEntryValid` 判定
  过期（5 处读/写：handleSite 读/写、preloadListPage 跳过、preloadSite 写、
  syncAllBadges），过期条目触发重新预加载。(3) 细化各配置项 help 文案。

---

## v1.16.0

**发布日期**：2026-07-16

### 新增

- **预加载配置面板**（doc/110）：设置菜单新增「⚡ 预加载配置」侧栏 + `preload-panel`
  面板，全项拆解视频流外部网站预加载的可调行为：`enablePreload`（列表页预加载总闸）、
  `enablePreloadStatus`（状态徽标与筛选栏显隐）、`preloadDebounce`（防抖延迟 ms）、
  MissAv/SupJav 站点启用 checkbox（写 jhs_enabled_sites）、「清理预加载缓存」动作按钮。
  OtherSitePlugin `handle` 增 `enablePreload` 闸 + 读取 `preloadStatusEnabled`/
  `preloadDebounceMs`，徽标与筛选栏方法以该开关早 return 守卫，`startPreloadObserver`
  用配置防抖值替代硬编码 300。总开关 `enableLoadOtherSite` 仍留快捷设置面板
  （避免同 id 冲突）。镜像 domain/base/vlt/missav 既有面板模式。

---

## v1.15.1

**发布日期**：2026-07-16

### 修复

- **仅匹配失败显示徽标、其他状态空白**（doc/109）：已缓存项（missav 曾命中、
  `jhs_other_site` 有 `carNum_missAv` 键）原 `syncAllBadges` 不建徽标，致列表页
  仅未命中的「匹配失败」项有徽标、已缓存项全空白。改为已缓存项补「成功匹配」
  徽标（无徽标或陈旧「排队中」才写，已是成功则跳过）；`handle()` 列表页分支在
  `preloadListPage` 前同步调 `syncAllBadges` 使首屏即时可见；筛选栏去「已缓存」
  芯片（已缓存即成功，语义合并）留 4 档（排队中/请求中/成功匹配/匹配失败）。

---

## v1.15.0

**发布日期**：2026-07-16

### 新增

- **预加载状态深度融合：实时跟踪 + 筛选栏 + 样式优化**（doc/108）：针对
  doc/107 反馈深度重构。(1) syncAllBadges 让流式加载（AutoPage append）的
  新 item 一出现即显示「排队中」徽标，消除 500ms 防抖延迟（startPreloadObserver
  改为立即 sync+ensure+refresh 再 300ms 防抖 preloadListPage）。(2) 新增预加载
  筛选栏，镜像 StatusTagFilterPlugin 挂载链，挂于 `.status-tag-filter-bar` 旁，
  5 档芯片（排队中/请求中/成功匹配/匹配失败/已缓存）实时计数 + 点击过滤，
  专用 `data-preload-hidden` 属性 + 协同安全（跳过 data-hide/data-status-tag-hidden
  等其他筛选插件隐藏项）。(3) 样式深度优化：徽标 ✓/✕/脉冲点状态图标 + 配色，
  芯片药丸 + 状态色圆点 + active，与 .status-tag-filter-chip 视觉统一。状态以
  DOM 徽标为唯一真相，PageSort 移动节点保留徽标，observer 安全已前置调研确认。

---

## v1.14.0

**发布日期**：2026-07-16

### 新增

- **列表页预加载实时状态徽标**（doc/107）：OtherSitePlugin 列表页预加载
  missav 缓存时，于每个 `.item` 的 `.video-title` 下方注入状态条 + 每站点
  徽标，四档状态（排队中/请求中/成功匹配/匹配失败）实时反映预加载进度。
  新增 `PreloadStatusBar`/`PreloadStatusBadge` 组件 +
  `preload-status-badge.css`；`updatePreloadStatus` 幂等方法 find-or-create
  后 jQuery 改 class/text 不重建 DOM；前置调研确认对所有 MutationObserver
  安全（`.movie-list` 三 observer subtree:false 不响应 item 内部变化；
  body subtree observer 按谓词过滤，类名前缀避开 `tag`/`status-tag` 等谓词）。

---

## v1.13.7

**发布日期**：2026-07-16

### 修复

- **SupJav 跳转地址未遵守外部网站设置**（doc/106）：详情页 SupJav 按钮跳转
  地址始终硬编码 `https://supjav.com`，未读取设置项 `supJavUrl`。根因是
  doc/52 给 supJavBtn 加的 `initUrl` 写死了域名，而 `handleSite` 检测到
  `initUrl` 设 href 后 `else` 分支因 href 已存在直接 return，致
  `getSupJavUrl()` 永不调用。`initUrl` 改为 async 读取 `getSupJavUrl()`，
  类型放宽为 `Promise<string> | string`，调用处加 `await`。

---

## v1.13.6

**发布日期**：2026-07-14

### 修复

- **恢复演员页 /actors/* 排序组件**（doc/105）：doc/92/93 因 .toolbar 显示
  混乱把演员页整个按钮组禁用（createMenuBtn/bindEvent 早 return），过度删除。
  移除早 return 恢复注入，按钮组挂 `.main-tabs/.tabs`（不挂 .toolbar）避免
  混乱，PageSort 排序选择器注入 `.toolbar` 不冲突。

---

## v1.13.5

**发布日期**：2026-07-14

### 修复

- **PageSort 排序选择器在 autoPage=YES 时仍不注入**（doc/104）：doc/103 只
  恢复了 #sort-toggle-btn（jhs 排序按钮），但 PageSort 排序选择器（按钮组）
  仍 `autoPage===YES → return` 不注入。重新审查 sortGuard MutationObserver
  发现冲突不严重：仅 `activeSort≠null`（用户已选排序方式）时才触发重排，
  有 `MAX_GUARD_RETRIES=5` 上限防死循环。移除 handle 的 autoPage 检查 +
  /lists/ 条件，所有列表页注入 PageSort。删 unused currentHref/YES import。

---

## v1.13.4

**发布日期**：2026-07-14

### 修复

- **普通列表页排序组件丢失**（doc/103）：git 确认非 doc/92/93 导致（只删演员页
  actorsPage prop + filterAllVideo，未动 sort-toggle-btn）。真正原因是 autoPage=YES
  时排序与瀑布流互斥——#sort-toggle-btn 被隐藏 + sortItems 跳过。移除 autoPage
  对 #sort-toggle-btn 的隐藏逻辑：排序按钮始终显示，autoPage=NO 自动排序，
  autoPage=YES 保持原始顺序但用户可手动点击排序。sortItems 移除 autoPage 判断。
  PageSort 保持 autoPage=YES 不注入（sortGuard MutationObserver 与瀑布流 append
  冲突），/lists/* 仍注入（doc/102 条件保留）。

---

## v1.13.3

**发布日期**：2026-07-14

### 修复

- **视频清单详情页排序按钮组不注入**（doc/102）：`PageSortPlugin.waitForContainer`
  照搬原脚本 `archetype/pageSort.user.js` 的 MutationObserver 等待模式——
  原 `@run-at document-end` 时 `body > section > div` 尚未出现，observer 会在
  section 渲染时触发；但本项目 `@run-at document-idle` 时 section **已经存在**，
  MutationObserver 不会在 `observe()` 时立即触发回调，只在**后续 mutation** 时
  触发。视频清单详情页 `/lists/{id}` 是静态页（视频数有限、通常单页无瀑布流
  append），`document.body` 子树长期无 mutation → observer **永不触发** →
  `createSortSelector` **永不调用** → 排序按钮组（按照名称/评分升降序）不注入。
  实测在 `/lists/Azm8DM` 安装模拟 observer 5 秒触发次数 = 0，证实根因。
  修复：`waitForContainer` 改为「先同步尝试 `createSortSelector()`，成功直接
  return，失败才挂 observer 等待异步渲染」（与 `StatusTagFilterPlugin.init`
  一致）；`createSortSelector` 返回值 `void→boolean`，三处 early return 返回
  `false`，末尾返回 `true`。同步路径成功后不挂 observer，不会重复调用；
  observer 路径成功即 disconnect，亦不会重复调用，无需额外防重入守卫。

- **/lists/* 清单页排序组件丢失**（doc/102）：autoPage=YES 时无条件禁用排序
  （#sort-toggle-btn 隐藏 + PageSort 不注入），但 /lists/* 清单详情页不支持
  瀑布流分页（无 .pagination-next，AutoPagePlugin 显示"已经到底了"），
  排序互斥不合理。三处加 `!currentHref.includes('/lists/')` 条件
  （page-sort handle / list-page-button handle / setting-plugin autoPage
  change），使 /lists/ 页面 autoPage=YES 仍显示排序组件。

---

## v1.13.2

**发布日期**：2026-07-14

### 修复

- **重复检测误判 + 加载全部状态不一致**（doc/101）：`checkDuplicateCarNumbers`
  原逻辑"连续≥2个重复"在加载全部累积大量页后易误判（existingList 为 DOM 全部
  已加载番号，个别碰巧连续重复即触发）。改为重复比例≥50%才判定页码受限
  （JavDB 返回重复内容时大部分会重复）。`loadAllPages` 循环退出后无脑显示
  "✓已全部加载"未感知 loadNextPage 的 waterfall-error 状态——改为检查 loader
  className+textContent 区分"已停止页码受限"/"加载失败点击重试"/"全部加载完"
  三种结果，按钮与 loader 状态一致。

---

## v1.13.1

**发布日期**：2026-07-14

### 优化

- **「加载全部」按钮实时显示/隐藏**（doc/100）：doc/99 的按钮只在页面加载时
  创建，切换瀑布流模式需刷新才生效。新增 `showLoadAllBtn()` / `hideLoadAllBtn()`
  方法，setting-plugin 的 autoPage change 通过 `getBean('AutoPagePlugin')`
  实时调用，开启即时出现、关闭即时消失，不需刷新。`showLoadAllBtn` 幂等
  （已存在/无下一页/容器未初始化跳过），正在 loadAllPages 时 `hideLoadAllBtn`
  安全移除（循环自然退出）。

---

## v1.13.0

**发布日期**：2026-07-13

### 新增

- **瀑布流「加载全部」按钮**（doc/99）：autoPage=YES 且有下一页时，页面
  右下角出现蓝色浮动按钮，点击后循环 loadNextPage 自动加载所有后续页，
  无需逐页滚动。加载中显示「加载中...（第 N 页）」+ 禁用态；完成显示
  「✓ 已全部加载」后淡出移除；失败显示「加载失败，点击重试」。通过
  pageItems.length 变化检测无进展防死循环，isLoadingAll 防重入。

### 清理

- **清理 shouldDisablePaging 遗留调用**：删除 AutoPagePlugin 中
  `await getSetting('autoPage', YES)` 读取但未使用返回值的死代码行。

---

## v1.12.9

**发布日期**：2026-07-13

### 清理

- **彻底删除 4 设置项功能读取逻辑**（doc/98，方案 B）：doc/97 保留了各插件
  getSetting 读取（方案 A，可恢复/可查询），用户确认改为彻底删除，功能固定按
  默认值运行，不给老用户兜底。逐项删除：① list-page-plugin hoverBigImg 读取 +
  ImagePreview 创建/bindEvents + ImagePreview import + 注释；② screenshot-plugin
  enableLoadScreenShot 判断行；③ preview-video-plugin enableLoadPreviewVideo
  两处条件（L459 简化为仅 autoPlay 判断、L547 删除 === NO return）；
  ④ setting-plugin applyImageMode 竖图分支 + verticalImgCssRaw import +
  孤儿 CSS 文件 setting-image-mode-vertical.css。产物 -7.26 kB，5 关键词 0 残留。

---

## v1.12.8

**发布日期**：2026-07-13

### 优化

- **整理优化快捷设置菜单**（doc/97）：精简 SimpleSettingPanel，删除 4 个不常用
  设置项的 UI + 绑定（保留功能读取按默认值运行）：① hoverBigImg 启用悬浮大图
  （含 ImagePreview 创建/销毁绑定，删除 unused import）；② enableLoadScreenShot
  加载长缩略图（含 .screen-container 移除）；③ enableLoadPreviewVideo 更高画质
  预览视频；④ enableVerticalModel 竖图模式（含 applyImageMode 调用，方法保留）。
  调整 2 个默认值：containerColumns 默认 5→4、containerWidth 默认 100%→70%
  （各修改 3 处）。功能初始化在各插件 getSetting 中保留，底层 setting 键保留
  可查可恢复。产物 -4.07 kB，UI/绑定 0 残留。

---

## v1.12.7

**发布日期**：2026-07-13

### 清理

- **清理 115 视频匹配相关残留死代码**（doc/96）：115 网盘三件套插件
  （WangPan115TaskPlugin / WangPan115MatchPlugin / WangPan115Plugin）在 doc/03
  已删除，但入口/UI 残留仍散落 src。本次清理 5 处死代码：① simple-setting-panel
  「启用115视频匹配」设置项；② setting-plugin enable115Match 绑定；
  ③ review-link-content 评论区磁链/ed2k 旁的「115离线下载」按钮（保留链接本身）；
  ④ fc2-plugin FC2 弹窗磁链后的「115离线下载」按钮注入块；⑤ help-dialog
  「如何多浏览器同时登录115网盘」帮助段落。保留 storage-manager 的 downPath115
  善后清理逻辑（自动清除老用户 setting 残留配置）。产物 -3.02 kB。

---

## v1.12.6

**发布日期**：2026-07-13

### 优化

- **磁力搜索按钮并入字幕搜索菜单行**（doc/95）：原 `#magnetSearchBtn` 由
  `createMenuBtn` 在 `DetailMenuButtons` 渲染后单独 `.after()` 注入，样式为
  Bulma `button is-small is-warning`，与同行 `menu-btn` 渐变按钮风格割裂。改为
  由 `DetailMenuButtons` 组件右行 `.jhs-menu-tools-row` 内条件渲染（新增
  `showMagnetSearch` prop），放 `#search-subtitle-btn` 之后，采用 `menu-btn` +
  渐变背景 `rgb(245,140,1)→rgb(84,161,29)` 统一风格。删除 `createMenuBtn`
  单独注入逻辑，保留 click 事件绑定。feature flag `magnetHubPlugin` 控制显隐。

---

## v1.12.5

**发布日期**：2026-07-12

### 修复

- **跨标签页收藏/已观看状态标签不同步**（doc/94）：doc/76 为
  `StorageManager.getCarList()` 引入运行时缓存 `cacheCarList`，但
  `clearCarListCache()` 从未调用，导致列表页 `cacheCarList` 在其他标签页
  修改番号记录后仍为旧值。在 `handleSync`（`broadcastWantWatchedSync` 接收端）
  和 BroadcastChannel `refresh` 分支（`refresh()` 接收端）两处，
  于读取数据前调用 `storageManager.clearCarListCache()`，确保从 IndexedDB
  重读最新值后正确刷新 `.status-tag`。

---

## v1.12.4

**发布日期**：2026-07-12

### 移除

- **演员页不再渲染菜单按钮组**（doc/93）：补完 doc/92 未落地的代码改动。
  `ListPageButtonPlugin` 的 `createMenuBtn`/`bindEvent` 在 `/actors/` 页直接
  返回，`MenuButtonBoxHtml` 不再注入 `.toolbar`，彻底消除
  `div.toolbar > div:nth-child(3/4)` 两个脚本节点（打开待鉴定/已收藏/加入黑名单/
  一键屏蔽/新作品检测/演员黑名单/排序切换）。同步删除已失效的 `actorsPage`
  渲染分支、`#filterAllVideo` 绑定、`loadObj` 属性；`fold-category` 的
  `loopDetector` 加演员页前置命中，避免 `#waitCheckBtn` 缺失致 10s 空轮。

---

## v1.12.3

**发布日期**：2026-07-12

### 移除

- **清理 .toolbar 脚本控件**（doc/92）：不再注入 PageSort 排序条；演员页菜单按钮
  不再挂到 `.toolbar`（改 section-addition / section-title），消除
  `div.toolbar > div:nth-child(3/4)` 脚本生成节点。

---

## v1.12.2

**发布日期**：2026-07-12

### 修复

- **关键词标签删除钮乱码**（doc/91）：`keyword-label.tsx` 经 PowerShell 写回时 UTF-8
  损坏，`×` 变成 `脳`；重写为 `\u00d7` 正确输出。

---

## v1.12.1

**发布日期**：2026-07-12

### 修复

- **恢复视频标题屏蔽词**（doc/90）：doc/89 误删标题关键词配置与列表过滤；现仅保留
  设置「屏蔽配置」中的标题屏蔽词管理 + 列表关键词过滤。划词、评论区屏蔽词、
  封面右键屏蔽仍不恢复。

---

## v1.12.0

**发布日期**：2026-07-12

### 移除

- **屏蔽配置与划词/封面右键屏蔽**（doc/89）：删除设置「屏蔽配置」面板（划词开关、
  评论/标题屏蔽词）；删除列表封面右键屏蔽、标题关键词过滤、评论区关键词过滤与
  划词加入；删除 `FilterTitleKeywordPlugin`。详情页屏蔽按钮与演员黑名单保留。

---

## v1.11.0

**发布日期**：2026-07-12

### 移除

- **设置快捷键配置及业务快捷键**（doc/88）：删除设置侧栏「快捷键配置」面板；
  移除列表页/详情页/预览视频/折叠分类相关快捷键注册与按钮上的快捷键提示；
  删除 `src/core/hotkey.ts` 与 main 中 Hotkey 监听。方向键翻页插件保留。

---

## v1.10.8

**发布日期**：2026-07-12

### 修复

- **ESC 一次关掉所有弹层**（doc/87 最终修复，前六次未成功的真根因）：
  - 诊断版（1.10.7）在 handler 内嵌 console.log 实测，输出显示 ESC 只触发
    了 TOP frame handler 一次（eventTarget=BODY），关掉了外层 type=iframe
    弹层→iframe 销毁→iframe 内磁力搜索二级弹层跟着消失。
  - 真根因：ESC 不在 iframe 内触发（焦点在 body），事件不传递到 iframe
    document，外层 handler 找不到 iframe 内弹层，直接关外层 iframe 弹层。
  - 修复：外层 handler 检测顶层是 type=iframe 弹层时，检查 iframe
    contentDocument 内有无可见 .layui-layer；有则释放 gate 并向
    iframe contentDocument dispatchEvent ESC keydown（composed:true），
    让 iframe 内 handler getTopLayerEl 找到并关闭内层弹层；无则正常关
    外层弹层。ESC 逐级关闭成立。

---

## v1.10.6

**发布日期**：2026-07-11

### 修复

- **ESC 一次关掉所有弹层**（doc/87 最终修复，doc/85/86 及 doc/87 初版三次
  未成功的真根因）：
  - doc/87 初版（1.10.5）把 `escLayerGate` 从模块级 `const` 改为
    `unsafeWindow.__jhsEscGate`——思路对但仍失败：实测诊断
    `gateIsTopGate=false`，证明 Tampermonkey 中每个 frame 的 `unsafeWindow`
    指向**当前 frame 自己的 window**，并非跨 frame 共享的 top，锁仍按
    frame 隔离。
  - 最终改挂 `window.top.__jhsEscGate`：同源前提下 parent 与同源 iframe
    访问同一顶层 window 对象，gate 真正共享；跨域 iframe 访问
    `window.top` 招致 SecurityError，try/catch 回退当前 frame
    `unsafeWindow/window`（本脚本不在跨域 iframe 内运行，无需共享）。
  - 根因本质：layer.open type=2 同源 iframe 弹层 + iframe 内 javdb 子
    页脚本同时绑了父子两份 keydown 捕获 handler，模块级/unsafeWindow
    gate 每 frame 一份不互斥，一次物理 ESC 两个 handler 都 tryEnter 成功
    → 一次关多层。`window.top` 共享后任一 handler 先 tryEnter 锁住，另
    一失败 return；iframe 无自身弹层则 release，父 handler 接力关父 弹层。一次物理按键严格只关一层，逐级关闭成立。

---

## v1.10.5

**发布日期**：2026-07-11

### 修复

- **ESC 一次关掉所有弹层**（doc/87，doc/85/86 两次未成功的真根因）：
  `escLayerGate` 从模块级 `const`（每个 frame 各执一份独立实例）改为
  `unsafeWindow.__jhsEscGate` 跨所有 frame 共享单例。根因是 layer.open
  type=2 iframe 弹层 + iframe 内同源 javdb 子页脚本同时绑了父子两份
  keydown 捕获 handler，两把锁不互斥，一次物理 ESC 触发两个 handler
  各关一层。共享后任一 handler `tryEnter` 成功即锁住，另一失败 return；
  iframe 内无自身弹层则 `release()`，父 handler 接力关父弹层。一次物理
  按键严格只关一层，逐级关闭成立。

---

## v1.10.4

**发布日期**：2026-07-11

### 修复

- **ESC 仍一次关全部**（doc/86）：模块级 `escLayerGate`（按下锁定、抬起解锁）；
  关闭前立即 `display:none` 摘掉顶层（规避 layer 200ms 关闭动画期 DOM 仍在）；
  一次物理按键只关最顶一层。

---

## v1.10.3

**发布日期**：2026-07-11

### 修复

- **ESC 一次关闭全部弹层**（doc/85）：改为按 DOM z-index 只关最顶层；忽略
  `event.repeat`；`_escClosing` 同按键周期锁 + keyup 解锁；document 仅捕获
  阶段单路径监听，避免连发/双绑定导致逐级失效。

---

## v1.10.2

**发布日期**：2026-07-11

### 修复

- **弹窗缺少关闭按钮 / ESC 误关多层**（doc/84）：lightningcss 解析 layer.css
  IE hack 时丢掉 `.layui-layer-setwin` 的 `position/right`，右上角 × 不可见；
  新增 layer-fix.css 覆盖；默认 `closeBtn:1`、type1/2 默认可点遮罩关闭；
  `layer.close` 同步 ESC 栈，ESC 只关最上层。

---

## v1.10.1

**发布日期**：2026-07-11

### 修复

- **设置面板开关按钮显示异常**（doc/83）：doc/70 美化引入的 `.form-content *`
 （`box-sizing:border-box` + padding）与 `.content-panel input[type=checkbox]`
  （16×16）压过 `.mini-switch`，开关全部变形；排除冲突并强化开关选择器。

---

## v1.10.0

**发布日期**：2026-07-11

### 移除

- **删除封面工具栏全套**（doc/82）：移除 CoverButtonPlugin 本体、设置「基础配置」
  中五个「封面工具栏 - *」开关（loadForm/saveForm）、featureFlags.coverButtonPlugin、
  ListPagePlugin 触发、BasePlugin 升级 SVG 字段、`upgrade-icons.ts`、以及
  `.tool-box .jhs-icon` 专用样式。列表页封面不再注入悬浮快捷按钮。

---

## v1.9.4

**发布日期**：2026-07-11

### 变更

- **撤销 CoverButton 可见性加固**（doc/81）：恢复由设置「封面工具栏」五开关
  控制显隐的简洁实现；去掉 `.jhs-cover-toolbar` 独立行、console 诊断、延迟补注、
  checkDom 额外注入、设置 end 回调等 1.9.2/1.9.3 改动。doc/80 仅作历史排查记录。

---

## v1.9.3

**发布日期**：2026-07-11

### 修复

- **CoverButton series 页仍不可见**（doc/80）：注入日志改 `console.log`（原先
  `clog.debug` 默认过滤看不到）；工具栏改挂 `.meta` 后独立行
  `.jhs-cover-toolbar`；800ms/2s 延迟补注适配异步列表
  （**已于 1.9.4 撤销**）

---

## v1.9.2

**发布日期**：2026-07-11

### 修复

- **CoverButton 列表工具栏不可见**（doc/80）：无 `.tags` 时自动创建容器；
  强化图标尺寸/不透明度 CSS；`enableSvgBtn` 仅对显式关闭隐藏；瀑布流
  `checkDom` 补注入；阻止点击穿透卡片链接；设置关闭后热更新显隐
  （**已于 1.9.4 撤销**）

---

## v1.9.1

**发布日期**：2026-07-11

### 修复

- **123Av-Fc2 导航出现两次**（doc/79）：根因是 `$('.navbar-start').append`
  同时命中主导航与 `#search-box` 内的 `.navbar-start`；改为在主栏 FC2 项后
  单点 `after` 插入，tabs 区单独补链并去重
- **识图按钮不显示**（doc/79）：误用 `#jhs-search-box`；在 `NavSearchBox`
  内置 `#search-img-btn`，并绑定 `ImageRecognitionPlugin`；原生 `.search-image`
  同步 rebind

---

## v1.9.0（对照 3.3.6.027 可插拔升级）

**发布日期**：2026-07-11

### 新增

- **featureFlags 可插拔升级开关中心**（doc/76）：`src/core/feature-flags.ts`，
  默认全开，可用 `localStorage['jhs_upgrade_flags']` 单项回退
- **TranslatePlugin**：详情页标题 Google 翻译 + 缓存
- **ScreenShotPlugin**：javstore.net 长缩略图截图墙
- **CoverButtonPlugin**：列表封面悬浮工具栏（截图/预览/鉴定/第三方/复制）
- **MagnetHubPlugin**：U9A9 / U3C3 / Sukebei 多引擎磁链聚合
- **ImageRecognitionPlugin**：以图识图（Google / Lens / Yandex + Imgur 中转）
- **Fc2By123AvPlugin**：123Av FC2 浏览/搜索/详情弹窗

### 优化

- 签名缓存 20s→300s（单 key `jhs_jdsignature`）+ `removeSignature`
- 番号大小写不敏感匹配
- 瀑布流 `replaceState` 不污染历史栈
- 想看/已观看批量导入（Set 查重 + saveCarList + 200ms 间隔）
- 已鉴定内容 hide / visibility 双模式
- StorageManager 读路径深拷贝防污染
- WebDav 目录幂等创建
- 西方番号 `carNum.YY.MM.DD` 格式化
- 演员名 `user-select:all` 一键复制
- 导航栏移除粘贴自动搜索
- `javDbApi` 聚合层 + `markDataListHtml`

### 版本

- `1.8.5` → `1.9.0`（minor：新插件 + 基础设施）

---

## v1.8.5（法律条款更新）

**发布日期**：2026-07-11

### 文档/元数据

- **补全 MIT 协议合规声明**（doc/75）：新建 `LICENSE` 文件（MIT 全文+版权声明
  `2024-2026 zerobiubiu`+衍生关系说明+13 集成脚本清单）；README License 节重写
  为 License & Attribution（基于 JAV-JHS 3.3.6 MIT 二次开发，后续版本转私密
  付费，MIT 永久授权）；vite.config.ts 增加 `@copyright` 元数据；
  package.json 增加 `"license": "MIT"` 字段。纯元数据/文档变更，不递增版本号

---

## v1.8.5

**发布日期**：2026-07-11

### 修复

- **修复列表页封面图未加载时点击走原生跳转**（doc/74）：
  `ListPagePlugin.bindClick()` 的 click 事件委托选择器从 `.item img` 改为
  `.item .cover`，contextmenu 从 `.item img, .item video` 改为
  `.item .cover, .item video`。根因：JavDB 封面图使用 `loading="lazy"`
  原生懒加载，图片未加载时 `<img>` 无尺寸，用户实际点中 `.cover` div 而非
  `<img>`，导致 `.item img` 选择器不匹配、走 JavDB 原生 `<a>` 跳转。
  `.cover` 有 CSS `min-height`/`padding-top` 撑开面积，始终可点击。

---

## v1.8.4

**发布日期**：2026-07-08

### 新增

- **快捷评分面板新增拉黑按钮**（doc/73）：
  在详情页快捷评分条新增「🚫 拉黑」按钮，替代被隐藏的 #filterBtn。点击后弹
  确认框警告严重性，确认后写 FILTER_ACTION + 广播 filter+add + 调
  _triggerJavdbReview(0) 设为已读0星（用 _wantWatchedSyncing 阻断
  MutationObserver 防止 onWatchedAdded 覆盖 FILTER_ACTION 状态）+ 关闭页面。
  _syncRatingBar 新增异步查 JHS 记录高亮 filter 状态（红色 #de3333）。

---

## v1.8.3

**发布日期**：2026-07-08

### 修复

- **修正隐藏目标 + 隐藏菜单按钮组状态行**（doc/72）：
  doc/71 误判了用户选择器对应的元素。通过 MCP 访问 javdb 详情页确认，
  该选择器对应的是脚本创建的 DetailMenuButtons 左行（屏蔽/收藏/已观看），
  非原生评价面板（原生已被 rating-bar.css 原有规则隐藏）。撤回 doc/71 多余
  CSS，给 DetailMenuButtons 左行加 className jhs-menu-status-row，
  在 rating-bar.css 中 display none 隐藏左行，保留右行（磁力/字幕按钮）。
  DOM 保留，快捷键事件绑定和 showStatus 文案更新正常运行。

---

## v1.8.2

**发布日期**：2026-07-08

### 优化

- **隐藏详情页原生评价操作面板**（doc/71）：
  快捷评分模块已完全覆盖原生评价功能（想看/看過/星级），原生面板造成 UI 冗余。
  在 `rating-bar.css` 新增 CSS 规则：隐藏原生星级 radio + 评价表单（`.rating-star` /
  `form` / `.field`），以及隐藏用户指定选择器对应的操作面板（`div:nth-child(1)`，
  nav 的兄弟元素）。使用 `display:none` 保留 DOM，不影响 `_syncRatingBar` 状态
  读取、`hookWantAndWatchedButtons` MutationObserver 监听、`_getReviewId` 提取
  reviewId。快捷评分条在 nav 内不受影响。

---

## v1.8.1

**发布日期**：2026-07-08

### 优化

- **设置面板 UI 美化**（doc/70）：
  重写 `setting-plugin.css`，统一以 `#5d87c2` 为主色贯穿侧栏/按钮/表单/复选框。
  侧栏改柔和灰底 + active 主色高亮；`menu-btn` 统一圆角 + hover 上浮阴影；
  表单输入框左对齐 + focus 主色光晕；复选框 accent-color；设置项 hover 背景；
  底部按钮区 flex 布局 + gap 间距。数据备份面板按钮加 emoji，自动备份区域
  hr 改主色分区标题。

---

## v1.8.0

**发布日期**：2026-07-08

### 新增

- **自动备份功能**（doc/69）：
  默认每天第一次打开时自动备份到 WebDav，无需手动点击。新增核心模块
  `src/core/auto-backup.ts`，负责本机凭证 ID 管理、触发判断、增量滚动文件名。
  设置「数据备份」面板新增「启用自动备份」「备份频率」「本机凭证」三个配置项。
  备份格式注入 `__meta`（credentialId + autoBackupConfig + backupTime）。
  凭证 ID 用 UUID v4 生成，存 GM 存储（不进入备份系统），每台电脑的每个浏览器
  唯一。一个浏览器只保留一份 `auto_<credentialId>.json`，每次自动备份增量覆盖。
  自动备份策略随备份文件保存。支持三种频率：每天第一次打开（默认）/ 每次打开 /
  不自动备份。

---

## v1.7.7

**发布日期**：2026-07-08

### 修复

- **0 星（已读未评分）显示 ★0 而非占位「已看」**（doc/68）：
  doc/67 的评分缓存同步优化有两处将 0 星排除：`_invalidateCards` 写入条件
  `score && score >= 1`（0 是 falsy 短路为 false）+ `showRating` 渲染分支
  `rating && rating >= 1`（同样排除 0），导致详情页点「已读」后列表页仍显示
  占位「已看」。修正写入条件为 `typeof score === 'number'`（0-5 均写入），
  `showRating` 增加 `rating === 0` 分支显示金色「★0」。

---

## v1.7.6

**发布日期**：2026-07-08

### 优化

- **评分缓存同步优化：详情页标记已读时直接写入评分缓存**（doc/67）：
  详情页点击「已读」或星级按钮时 `quickSetHasWatch(score)` 已知评分，
  但列表页 `RatingDisplayPlugin` 使用独立的 `RatingCache`，两套缓存互不相通，
  导致列表页悬停已看卡片仍需 `GM_xmlhttpRequest` 远程抓取详情页解析评分。
  扩展 `broadcastWantWatchedSync` 广播 payload 携带 `score`，列表页
  `_invalidateCards` 收到 `hasWatch+add+score≥1` 时直接 `RatingCache.set`
  写缓存，`processItem` 命中缓存显示评分，免去远程抓取。`score=0`（已读未评分）、
  想看/收藏/取消等保持原清缓存逻辑不变。

---

## v1.7.5

**发布日期**：2026-07-08

### 修复

- **修复繁→简替换破坏 DOM 选择器导致番号丢失等问题**（doc/66）：
  doc/59（commit `bcf046c`）全局繁→简替换将代码中 jQuery 选择器、
  字符串匹配中的繁体改为简体，但 JavDB DOM/API 返回仍为繁体，
  导致全部失配。还原 8 处功能性 bug：
  - `base-plugin.ts`：`a[title="複製番號"]`（**番号丢失根因**）+
    `無碼` 检测
  - `actress-info-plugin.tsx`：`演員` / `現年齢` 选择器
  - `list-page-plugin.tsx` + `storage-manager.ts`：`（無碼）` 标签
  - `related-plugin.tsx` + `review-plugin.tsx`：`簽名已過期` 错误检测
  - 7 个组件显示文本还原为繁体（磁鏈/演員/番號/清單/預告片/上一頁/看過等）

---

## v1.7.4

**发布日期**：2026-07-08

### 修复

- **修复详情页清单面板「预设清单」过滤失效**（doc/65）：doc/59
  全局繁→简替换将代码中的 `預設清單` 改为 `预设清单`，但 JavDB
  DOM 返回仍为繁体 `預設清單`，`includes('预设清单')` 不匹配导致
  过滤失效、預設清單显示在面板中。改用正则 `/预[设設]清[单單]/`
  同时匹配简繁体。修改 `detail-page-button-plugin.tsx` 的
  `_initListPanel` sync 和 `vlt-sync.ts` 的 `refreshListPanel` 两处。

---

## v1.7.3

**发布日期**：2026-07-08

### 优化

- **删除清单性能优化：乐观 UI + 并行执行**（doc/64）：原方案串行
  等待服务器响应才移除 DOM，用户感知延迟大。改为 confirm 后立即
  移除 DOM（乐观更新），`GM_xmlhttpRequest DELETE` 与
  `VltDb.deleteList` 并行执行（`Promise.all`）。瓶颈分析：网络请求
  等待 JavDB 服务器响应是最大延迟源（数百ms~数秒），IDB 操作
  （83KB / 3563 条关联）仅 ~50ms 非瓶颈。服务器失败时 warning toast
  而非恢复 DOM。

---

## v1.7.2

**发布日期**：2026-07-08

### 修复

- **修复 toast 通知被导航栏遮挡**（doc/63）：`#jdb-toast-container`
  的 `top` 从 `20px` 改为 `72px`（导航栏高 56px + 16px 间距），
  z-index 99999 本身高于导航栏无需调整。

---

## v1.7.1

**发布日期**：2026-07-08

### 修复

- **重写清单删除/改名监听：拦截原生操作 + 自行发请求 + 实时广播**
  （doc/62）：doc/61 的 MutationObserver 方案失效——JavDB 删除 AJAX
  返回的 JS 不移除 `<li>`，需刷新才消失，observer 永远不触发，导致
  IDB 关联未清除、DOM 不实时消失、广播未发送。改为全权接管：
  - **删除**：捕获阶段拦截删除链接 click + preventDefault + 自行 confirm
    + GM_xmlhttpRequest DELETE → 成功后 deleteList + 广播 + 移除 DOM
  - **改名**：拦截保存按钮 click + GM_xmlhttpRequest POST
    /users/update_list → 成功后 renameList + 广播 + 更新 DOM
  - **独立广播通道** `jdb:list-mgmt`（不混用 jdb:last-sync）
  - **详情页**新增广播接收器：删除→移除 checkbox，改名→更新标签文本
  - **列表页**新增广播接收器：删除/改名→refreshAllTags 全量刷新
  - 从 app.js 逆向确认服务端 API（DELETE /users/remove_list +
    POST /users/update_list {id, name}）

---

## v1.7.0

**发布日期**：2026-07-08

### 新增

- **/users/lists 清单删除/改名监听→同步本地 IDB**（doc/61）：用户在
  清单管理页删除或改名清单后，服务端数据已变更但本地 IndexedDB 仍
  保留旧数据，导致列表页标签显示不一致。现以 DOM 变化作为成功信号
  自动同步：
  - **删除**：MutationObserver 检测 `#list-<listId>` `<li>` 从 DOM
    移除 → `VltDb.deleteList()`（删 inventory + 所有 `::listId` 关联）
  - **改名**：捕获阶段 click 快照旧名+listId → 保存时读新名 →
    MutationObserver 等 `.list-name` 文本变化 → `VltDb.renameList()`
  - 三重广播 `designation='*'` 触发列表页 `refreshAllTags` 全量刷新
  - VltDb 新增 `deleteList` / `renameList` 方法
  - 零侵入已定稿插件，不拦截/阻止 JavDB 原生删除/改名请求

---

## v1.6.5

**发布日期**：2026-07-08

### 优化

- **降低新增清单操作延迟**（doc/60）：首次轮询从 2000ms 降到 200ms
  （JavDB 响应实测永远是 `Toastr.success("...")` 不更新 DOM，长时间
  空轮询纯属浪费）。关闭模态框延迟从 400ms 降到 200ms。整体流程从
  ~2.7s 降至 ~0.7s。

---

## v1.6.4

**发布日期**：2026-07-08

### 修复

- **修复新增清单：改用 #save-list-button 切换重载替代 /users/lists 解析**
  （doc/60）：doc/59 的 GET /users/lists 解析方案实测失效——页面通过
  JS（Turbo/Stimulus）动态加载清单数据，原始 HTML 不含清单列表，
  `fetchListIdByName` 永远找不到新清单。改为在创建成功后点击
  `#save-list-button` 两次（关闭→重新打开模态框），触发 JavDB 原生
  Stimulus `list` 控制器重新 ajax 加载清单列表（含新清单 checkbox），
  轮询 5s 检测后完成 IDB 同步。多级兜底链路：轮询 2s → 正则提取 →
  #save-list-button 重载 → /users/lists 解析。

---

## v1.6.3

**发布日期**：2026-07-08

### 修复

- **修复新增清单响应无 list-id**（doc/59）：doc/58 的 GM_xmlhttpRequest
  方案成功发请求、服务端创建清单，但控制台日志显示响应仅为
  `Toastr.success("...")` JS——不含 `data-list-id`、不含 HTML、
  不更新 `listContainer`。doc/58 的「从响应正则提取 data-list-id」兜底
  无法匹配。新增 `fetchListIdByName`：`GET /users/lists` 页面 HTML →
  `DOMParser` 解析 `a[href*="/lists/"]` 链接 → 匹配清单名称 → 提取
  `/lists/{id}` 中的 list-id。`createList` 多级兜底链路：注入 JS 执行
  → 轮询 2s → 正则提取 → **GET /users/lists 匹配** → 手动克隆 checkbox
  构建 → refreshListPanel + handleCheckboxChange。

### 变更

- **全局繁→简字符替换**：用户要求插件 UI 文本统一简体中文，不沿用
  JavDB 网站繁体中文。Python 脚本遍历 `src/` 全部 21 个 `.ts/.tsx`
  文件批量替换繁体字（toast 文案、按钮文本、注释）。

---

## v1.6.2

**发布日期**：2026-07-08

### 修复

- **终极修复新增清单：改用 GM_xmlhttpRequest 直接发 ajax**（doc/58）：
  doc/57 的「observer 挂 modal + 轮询」修复实测无效，根因诊断错误。
  实际根因：JavDB 已从 Rails UJS 迁移到 Turbo，`form#new_list` 的
  `data-remote="true"` 不再被拦截，`submitBtn.click()` 触发**常规表单
  POST**（非 ajax），页面导航、脚本卸载，所有后续效果丢失。
  改为完全绕过原生表单提交，用 `GM_xmlhttpRequest` 直接发 ajax
  POST `/lists/remote_create`：从表单收集字段 + meta csrf-token +
  `X-Requested-With` + `Accept: text/javascript` 模拟 Rails UJS ajax；
  响应 JS 注入 `<script>` 页面上下文执行 + 3s 轮询检测新增 checkbox +
  兜底从响应正则提取 `data-list-id` 克隆已有 checkbox 手动构建；
  完成时 `refreshListPanel` + `handleCheckboxChange(add)` 同步 IDB。

---

## v1.6.1

**发布日期**：2026-07-08

### 修复

- **修复新增清单后无即时反馈、必须刷新页面才能看到**（doc/57）：
  doc/56 的 `MutationObserver` 挂在提交前的 `listContainer` 引用上，
  但 Rails/Stimulus 的 `onCreateSuccess` 响应会整个替换 `listContainer`
  元素，旧引用变孤立节点、observer 永不触发，导致「清单已创建但无任何
  后续效果（无 toast/无 IDB 同步/无自动收藏）、必须刷新页面才能看到」。
  重构 `createListViaNativeForm`：observer 改挂不可替换的
  `#modal-save-list` + 200ms 轮询兜底（共享 `settled` 幂等守护）+
  `detectNew` 每次重新查询最新 `listContainer`；完成时主动
  `refreshListPanel()` 从最新 `listContainer` 克隆到 `.jhs-list-panel`
  （与 `_initListPanel` sync 等价、幂等），即使该插件 observer 失效
  也能立即看到新清单；超时 5s→8s 兼顾慢网络。零侵入
  `DetailPageButtonPlugin`。

---

## v1.6.0

**发布日期**：2026-07-08

### 新增

- **展开清单面板新增「新增清單」入口 + 自动同步关联**（doc/56）：
  原生「存入清單」弹窗被 CSS 永久隐藏，footer 的「創建新清單」按钮
  不可达，展开布局下新增清单功能失效。在 `.jhs-list-panel` 旁插入
  Bulma 风格「➕ 新增清單」UI；提交时驱动原生表单 `#new_list`
  （Rails UJS ajax POST `/lists/remote_create`，服务端创建即自动关联
  视频，与网站原始流程完全等价）。同时由于 Stimulus 切换新 checkbox
  的 `checked` 不派发 `change` 事件，本地 IDB 关联同步原本失效——
  此前用户需手动「取消关联→再关联」才能同步，现通过 MutationObserver
  快照对比识别新增 checkbox 后显式 `handleCheckboxChange(add)`，
  彻底消除该手动步骤。零侵入已定稿插件。

---

## v1.5.2

**发布日期**：2026-07-08

### 修复

- **自动收藏联动星标评分组件**（doc/55）：doc/54 广播后详情页星标评分处
  收藏仍未高亮。根因是 `_syncRatingBar` 从 JavDB 原生 DOM 检测「想看」
  状态而非 JHS IDB。补充 `triggerJavdbWantAndSyncRatingBar`：通过
  `pluginManager.getBean` 获取 `DetailPageButtonPlugin` 实例，复用
  `_reviewChain` 串行调用 `_triggerJavdbWant`（JavDB API 设为想看 +
  Rails JS 同步更新 DOM）+ `_syncRatingBar`（刷新评分条收藏高亮），
  与 `quickConvertToFav` 完全一致。零侵入已定稿插件。

---

## v1.5.1

**发布日期**：2026-07-08

### 修复

- **自动收藏补充三重广播事件**（doc/54）：doc/53 的自动收藏仅写了
  IndexedDB，未触发后续事件链。补充 `broadcastWantWatchedSync` 三重广播
  （GM_setValue/localStorage/CustomEvent），与手动收藏
  （`onWantAdded`/`quickConvertToFav`）效果一致——详情页菜单按钮文案
  刷新 + 列表页 status-tag 同步刷新。

---

## v1.5.0

**发布日期**：2026-07-07

### 新增

- **向「等待更新」清单添加视频时自动收藏**（doc/53）：在详情页勾选名称
  包含「等待更新」的清单时，自动将未收藏的视频写入 JHS 收藏
  （`FAVORITE_ACTION`）。保守策略不覆盖已有其它状态（屏蔽/已观看），
  已收藏的视频跳过。fire-and-forget 不阻塞清单同步广播。

---

## v1.4.0

**发布日期**：2026-07-07

### 移除

- **移除清单解析器插件（ListParserPlugin）**：清单详情页的"唤醒解析器"按钮
  不再需要，完全移除。插件计数 36 → 35（javdb 33 + missav 2）。

### 优化

- **预加载触发逻辑优化**：不再依赖 `isListPage` 判断，改为直接检测 `.movie-list`
  是否存在。`/lists/xxx` 清单详情页现在也能预加载，`/users/*` 清单列表页
  自动排除。
- **预加载日志增强**：启动时打印 item 数/屏蔽数/已缓存数/入队任务数/被拦截
  站点；每个任务完成打印 ✓命中/✗未命中/⚠拦截。
- **SupJav 站点策略调整**：全站 Cloudflare 拦截严重，改为始终显示黄色
  （warn 状态）+ 搜索页链接，不再发任何请求。
- **预加载 Cloudflare 容错**：检测到 403 后跳过该站点本轮剩余任务。

---

## v1.3.3

**发布日期**：2026-07-07

### 优化

- **预加载触发逻辑优化**：不再依赖 `isListPage` 判断，改为直接检测 `.movie-list`
  是否存在。`/lists/xxx` 清单详情页（有 `.movie-list`）现在也能预加载，
  `/users/*` 清单列表页（容器是 `#lists > ul`）自动排除。
- **预加载日志增强**：启动时打印 item 数/屏蔽数/已缓存数/入队任务数/被拦截站点；
  每个任务完成打印 ✓命中/✗未命中/⚠拦截。
- **瀑布流联动确认**：`startPreloadObserver` 监听 `.movie-list` childList，
  AutoPage 瀑布流 append 新页自动触发预加载（500ms 防抖 + 跳过已缓存）。

---

## v1.3.2

**发布日期**：2026-07-07

### 变更

- **SupJav 站点策略调整**：SupJav 全站 Cloudflare 拦截严重，解析不可靠。
  改为始终显示黄色（warn 状态）+ 搜索页链接，不再发任何请求（预加载 +
  详情页加载均跳过）。利用已有的 `initUrl` 机制实现零侵入。

---

## v1.3.1

**发布日期**：2026-07-07

### 优化

- **OtherSitePlugin 预加载 Cloudflare 容错**：检测到 supjav/missav 返回
  403 + "Just a moment..." 后，标记该站点并跳过本轮剩余预加载任务，
  避免逐个失败刷屏 + 浪费请求。下次页面加载时自动重试。

---

## v1.3.0

**发布日期**：2026-07-07

### 新增

- **OtherSitePlugin 列表页预加载缓存**（doc/51）：列表页浏览时自动预加载
  missav/supjav 搜索结果缓存，打开详情页后按钮零延迟变绿。串行限流 +
  跳过已缓存 + autoPage 瀑布流新页自动预加载。

---

## v1.2.0

**发布日期**：2026-07-07

### 变更

- **项目重命名为 JavDB Power Tools**（doc/50）：userscript `@name` 从
  `鉴黄师（test）` 改为 `JavDB Power Tools`，`@description` 重写为
  双站 36 功能插件描述
- **README 全新重写**：6 大类 36 功能清单 + 安装/配置/支持站点/技术架构/
  隐私说明/开发指南
- **插件计数同步**：AGENTS.md / doc / main.tsx 统一为 36（javdb 34 + missav 2）

---

## v1.1.0

**发布日期**：2026-07-07

### 新增

- **MissAV Quick Copy & JavDB 搜索插件**（doc/49）：MissAV 播放页番号
  一键复制 + 跳转 JavDB 搜索。原生 createElement 创建按钮 + SVG 图标，
  保留原 `<a>.click()` 打开新标签页实现。

---

## v1.0.1

**发布日期**：2026-07-07

### 修复

- **StatusTagFilter 与 jhs 屏蔽深度协同修复**（doc/48）：协同安全判断从
  依赖易变的 `style.display` 升级为依赖稳定的语义属性 `data-hide`，
  彻底消除排序/筛选时序竞争导致的屏蔽失效。统计函数排除被屏蔽卡片，
  芯片计数不再失真。

---

## v1.0.0

**发布日期**：2026-07-07

**初始公开发布版本**。由单文件混淆脚本 `archetype/jhs.user.js`（11605 行）
拆分重构为 Vite + React + TypeScript 工程化项目，并集成多个独立油猴脚本，
形成 JavDB / MissAV 双站增强工具箱，共 36 个功能插件。

### 核心重构（doc/01-24）

- **架构搭建**（doc/01-05）：Vite + vite-plugin-monkey + React + TypeScript
  工程化搭建，单文件混淆脚本拆分为 core / plugins / components / constants /
  styles / types 模块化结构
- **组件化**（doc/06-23）：63 个 HTML 字符串 → React 函数组件（jsxToString
  渲染 HTML 字符串，不依赖 react-dom），覆盖弹窗/表格/按钮/状态标签/设置面板等
- **库 ESM 迁移**（doc/24）：7 个第三方库（jQuery/Tabulator/layer/Toastify/
  localforage/Viewer/blueimp-md5）从 `@require` CDN 改为 ESM import 打包进产物

### JavDB 主脚本拆分插件 — 23 个（来自 jhs.user.js）

- **ListPagePlugin**：列表页主插件（封面高清/状态过滤/状态标签/翻译/排序/快捷键）
- **AutoPagePlugin**：列表页瀑布流自动翻页
- **FoldCategoryPlugin**：分类区折叠/展开 + 标签高亮收藏
- **ListPageButtonPlugin**：列表页按钮组（批量打开/排序切换/加入黑名单）
- **HistoryPlugin**：鉴定记录（Tabulator 远程分页表格）
- **SettingPlugin**：设置弹窗 + WebDav 云备份 + 缓存管理
- **NavBarPlugin**：导航栏重构 + 以图识图
- **HitShowPlugin**：热播榜单（日/周/月榜）
- **Top250Plugin**：Top250 排行榜 + 登录框
- **DetailPagePlugin**：详情页外链 + fancybox 开关
- **ReviewPlugin**：详情页评论加载（折叠/分页/链接渲染）
- **DetailPageButtonPlugin**：详情页按钮组（屏蔽/收藏/已观看/磁力/字幕/评分）
- **HighlightMagnetPlugin**：磁链高画质优先过滤
- **PreviewVideoPlugin**：DMM 预告片解析播放
- **FilterTitleKeywordPlugin**：标题关键词右键屏蔽
- **ActressInfoPlugin**：演员信息（维基百科抓取身高/三围/罩杯）
- **OtherSitePlugin**：第三方站点跳转（MissAv/SupJav 搜索+缓存）
- **WantAndWatchedVideosPlugin**：想看/已观看列表导入
- **RelatedPlugin**：相关清单加载
- **BlacklistPlugin**：演员黑名单 + 递归抓取番号
- **FavoriteActressesPlugin**：收藏演员 + 头像替换（GFriends）
- **NewVideoPlugin**：新作品检测弹窗
- **Fc2Plugin**：FC2 番号详情弹窗

### 独立脚本集成插件 — 13 个（来自 archetype/*.user.js）

- **RatingDisplayPlugin**（doc/25）：列表页个人评分显示（缓存+懒加载）
- **KeyPageTurningPlugin**（doc/34）：左右方向键翻页
- **ModMyListOpenWayPlugin**（doc/35）：清单链接新标签打开 + 短地址
- **PageSortPlugin**（doc/36+37）：单页内容排序 + 与 jhs 排序系统协调优化
- **StatusTagFilterPlugin**（doc/38）：状态标签筛选芯片（OR 逻辑）
- **ListWaterfallPlugin**（doc/39）：清单页瀑布流自动翻页
- **ListReadingStatusPlugin**（doc/40）：清单阅读进度 + 1-5 星评分
- **ModalListDisablerPlugin**（doc/42）：保存到清单模态框自动禁用
- **ListParserPlugin**（doc/43）：清单解析器唤醒按钮
- **VideoListsTagPlugin**（doc/45）：清单标签同步 + 筛选栏 + 本地 IDB
- **CarListReaderPlugin**（doc/46）：javdb 端车辆状态增量推送 + 全量同步
- **MissavStatusTagPlugin**（doc/46）：missav 端状态标签渲染
- **MissavQuickCopyPlugin**（doc/49）：missav 播放页番号复制 + JavDB 跳转

### 基础设施优化（doc/26-33, 41, 44, 47）

- 标识符语义化重命名（doc/26）
- 清理 javbus 死代码（doc/27）+ 其他死代码（doc/28）
- FC2 插件迁移修复点击失效（doc/29）
- Tabulator 完整版修复 formatter 缺失（doc/31）
- CSS 布局修复（doc/32）：toast 超宽 + 按钮贴连
- 收藏状态下评分星星禁用修复（doc/33）
- terser 最高压缩率配置（doc/44）：产物 -35%
- 运行时调度优化（doc/47）：CSS 先于逻辑注入 + 依赖清理
- 移除失效的 parallel_GM_xmlhttpRequest @require（doc/41）

### 跨站同步（doc/46）

- 去后端化：JavDB → MissAV 状态同步改用 GM 存储跨域传递（零网络请求）
- 增量推送（实时）+ 全量兜底（页面加载）
- MissAV 端独立 IndexedDB + WebDav 备份支持
