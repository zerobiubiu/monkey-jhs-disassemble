# 94 - MissAV 收藏并发同步提速、JavDB 心形角标、状态标签悬停白块根治与筛选栏拖放排序

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.9.2
> **影响范围**：`src/plugins/car-status-sync/`、`src/components/car-status-sync/`、`src/platform/ui/`、`src/platform/site/`、`src/styles/`、`tests/`
> **前置文档**：[`93-missav-overlay-javdb-badge-fixed-filters-and-shortcut-ui.md`](93-missav-overlay-javdb-badge-fixed-filters-and-shortcut-ui.md)

## 1. 背景

基于 v2.9.1 上线后的实测反馈，需要一次收敛五项高频体验问题：

1. **MissAV 收藏同步与跨站传播过慢**：用户实测收藏页约 46 页，此前 `syncAllMissavSavedPages()` 逐页串行抓取并硬等 `PAGE_FETCH_DELAY_MS = 400ms`（总耗时约 50–75 秒，且无进度提示），结束后又通过 `publishMissavSavedFromLocalDB()` 重新打开两次 IDB 全表回读；单次点击收藏发布防抖 300ms；MissAV 启动串行消费状态与清单链、`consumeDeltaJournal` 存在 N+1 次全页重绘；JavDB 侧 `loadMissavBaseUrl()` 串行阻塞首轮 GM 快照读取。
2. **JavDB 视频详情页不需要展示 MissAV 收藏状态**：详情页 `#otherSiteBox` 已有外站按钮入口，无需额外渲染按钮内徽标或回退提示。
3. **JavDB 列表卡片左下角 MissAV 收藏角标过于显眼**：v2.9.1 高饱和玫瑰红渐变胶囊 + `MissAV` 文字 + `×N` 过亮抢眼，需要降亮度、提高透明度，去掉 `MissAV` 文字与计数，只保留心形图标，同时保留点击直达 MissAV 视频页。
4. **JavDB 鼠标悬停状态标签（如 `★ 已收藏`）上方莫名弹出一个白色空块**：经排查，`status-tag-html.tsx` 在无提示文案时仍输出了空 `data-tip=""`，而 `tooltip.ts` 的 `resolveTooltip()` 仅检查 `hasAttribute('data-tip')` 未判空，导致悬停时弹出空的 `.js-tooltip.is-active` 圆角白块。
5. **JavDB 筛选组件需要支持拖放排序并持久化记忆顺序**：在保持紧凑行固定槽位零抖动的前提下，允许用户自由拖放调整顶层行顺序及紧凑行内三槽顺序并记住配置。

## 2. 方案

### 2.1 MissAV 收藏同步与跨站链路提速
- **`extractSavedMaxPage(doc, currentUrl)`**：解析第 1 页桌面分页 `<nav>` 同源 `a[href*="page="]` 最大页码与移动端翻页表单 `/ N` 文本，按 `MAX_SAVED_PAGES`（500）截顶。
- **6 路有界并发抓取 + 限流自适应降速**：识别出 `maxPage >= 2` 后，第 `2..maxPage` 页交由 6 并发 worker 池消费（取消 400ms 人工空等）；遇 HTTP `429`/`503` 自动把剩余并发上限降至 2 并指数退避重试最多 2 次；任一页遇未登录/校验页/不可恢复 HTTP 或网络失败时，立即 `AbortController.abort()` 中止其余请求且**不清空本地 IDB**；若末页仍含下一页链接则串行补齐尾页；无总页数线索时串行兜底间隔从 `400ms` 降至 `60ms`。
- **落库直发与消费链路降延迟**：全量同步落库后直接调用 `publishMissavSavedSnapshot(allItems)` 免回查 IDB；手动同步改为单条实时进度 Toast 并展示耗时；`DEFAULT_PUBLISH_DELAY_MS` 由 `300ms` 降至 `50ms`；`publishMissavSavedFromLocalDB()` 仅在 `onlyIfMissingOrStale` 时读 `meta`；`MissavStatusTagPlugin.handle()` 并发执行 `consumeVltLists` 与状态消费链；`consumeDeltaJournal` 合批渲染消除 N+1 扫描；`JavdbMissavSavedPlugin.handle()` 并发读取 `missAvUrl` 与首轮 GM 快照。

### 2.2 移除 JavDB 详情页 MissAV 收藏展示 & 左下角纯心形角标重设计
- `JavdbMissavSavedPlugin.pageTypes` 改为 `['list', 'home']`，`handle()` 仅在列表语境运行；清理 `javdb-missav-saved-render.ts`、`javdb-missav-saved.tsx`、`javdb-missav-saved.css` 中全部详情页徽标/回退提示实现与样式。
- `JavdbCardMissavSavedBadge` 移除 `MissAV` 文字与 `×N` 计数，仅渲染 `<MissavSavedHeartIcon />`，补充 `aria-label={title}` 与 `title={title}`；样式改为 `24×24px` 暗色半透明磨砂圆标（`rgb(24 24 28 / 38%)` + `backdrop-filter: blur(4px)`）+ 降亮度半透明玫瑰心形（`rgb(244 114 140 / 72%)`），悬停柔和提亮并保持捕获阶段点击/中键/键盘直达。

### 2.3 状态标签悬停白块根治（双层防线）
- `src/platform/ui/tooltip.ts`：`resolveTooltip()` 遍历 5 个 `data-tip*` 属性时忽略空串与纯空白，`positionTooltip()` 入口同步判空，从全局根治所有空 `data-tip=""` 元素。
- `src/platform/ui/status-tag-html.tsx`：无提示文案时传 `data-tip={undefined}`，不再向 DOM 输出空 `data-tip=""`。

### 2.4 JavDB 筛选栏拖放排序与持久化
- 新增 `src/platform/site/filter-bar-order.ts`：
  - 维护顶层行 `rows`（默认 `['status', 'vlt', 'compact']`）与紧凑行三槽 `compactSlots`（默认 `['preload', 'site-tag', 'missav-saved']`），损坏值经 `normalizeFilterBarOrder()` 自动兜底补全。
  - 持久化至 GM 键 `jhs_filter_bar_order_v1`（同步镜像至 `localStorage` 作为回退，并经 `GM_addValueChangeListener` 跨标签页同步），主列表 `.jhs-filter-stack` 与每周推荐 `.jhs-weekly-recommend-filters` 实时联动。
  - HTML5 拖放支持：① 顶层行垂直拖放；② 紧凑行内三槽水平拖放；③ 将紧凑行某槽拖到顶层行时整体移动紧凑行；芯片/按钮按下时阻止拖拽，刷新芯片（`replaceChildren`）不影响挂在 `bar` 上的 `draggable`；指针短暂划出栈外仅清落点预览线，不丢失拖拽会话。
  - 紧凑行通过 `--jhs-compact-cols` / `--jhs-compact-areas` / `--jhs-compact-cols-md` / `--jhs-compact-areas-md` / `--jhs-compact-areas-sm` 与 `data-jhs-compact-pos` / `data-jhs-compact-md-pos` 在全部 6 种排列与三档断点下保持固定网格零抖动；根据 Chrome 实测结果将宽屏定宽轨道从 `416px / 236px` 调优至 `432px / 264px` 并加 `box-sizing: border-box`，消除抓手与左分割线导致的 3px 紧贴溢出。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/plugins/car-status-sync/missav-saved-sync.ts` | 新增 `extractSavedMaxPage`、6 并发池与 429/503 降速重试、AbortController 安全中止、尾页补齐、60ms 串行兜底与落库直发快照 |
| `src/plugins/car-status-sync/missav-saved-protocol.ts` | `DEFAULT_PUBLISH_DELAY_MS` 降至 50ms；非条件发布跳过冗余 `readMissavSavedMeta()` |
| `src/plugins/car-status-sync/missav-status-tag-plugin.ts` | 启动并发消费清单与状态链；手动同步改为单条实时进度 Toast 并报告耗时 |
| `src/plugins/car-status-sync/missav-status-consume.ts` | `consumeDeltaJournal` 合批渲染消除 N+1 全页重绘 |
| `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin.ts` | `pageTypes` 改为 `['list', 'home']`、清理详情观察器、并发读取 `missAvUrl` 与首轮 GM 快照 |
| `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-render.ts` | 移除详情页徽标/回退提示渲染，仅保留列表卡片渲染 |
| `src/components/car-status-sync/javdb-missav-saved.tsx` | 移除详情页组件；卡片角标改为纯心形图标并补充 `aria-label` |
| `src/styles/car-status-sync/javdb-missav-saved.css` | 移除详情页样式；卡片角标改为 24px 暗色半透明磨砂圆标 + 降亮度玫瑰心形 |
| `src/platform/ui/tooltip.ts` | 导出并修复 `resolveTooltip()` 忽略空/空白 `data-tip*`；`positionTooltip()` 入口判空 |
| `src/platform/ui/status-tag-html.tsx` | 空 `dataTip` 时省略 `data-tip` 属性 |
| `src/platform/site/filter-bar-order.ts` | 新增：筛选栏排序归一化、GM/localStorage 持久化与跨标签同步、动态网格变量与 HTML5 拖放引擎 |
| `src/platform/site/list-mount.ts` | 接入排序权威与拖放绑定，挂载瞬间应用自定义顺序 |
| `src/platform/site/filter-chips.ts` | 默认提示文案追加「拖动标签排序」 |
| `src/styles/filter-chip-base.css` | 紧凑行消费动态 `--jhs-compact-*` 变量（宽屏轨道 `432px / 1fr / 264px`）、分割线跟随位置属性、新增抓手与落点样式 |
| `tests/missav-vlt-and-saved.test.ts`、`tests/missav-saved-bridge.test.ts`、`tests/javdb-missav-saved.test.ts`、`tests/tooltip.test.ts`、`tests/list-mount.test.ts` | 更新并新增 30 条回归用例（并发抓取/429 重试/中止保护、纯心形角标/详情早退、空 `data-tip` 防护、筛选拖放与持久化） |
| `vite.config.ts`、`package.json`、`AGENTS.md`、`docs/plugin-catalog.md`、`src/plugins/car-status-sync/MODULE.md`、`docs/README.md`、`CHANGELOG.md` | 递增至 `2.9.2`，同步平台模块计数（85→86、基座 94→95）与文档索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun 1.4.5 / Vitest 4.1.10 / Vite 8.2.1 / 本机无头 Chrome（`chrome-devtools` MCP）+ 本地离线沙盒（`bun run dev:sandbox`）
- **验证命令与实际结果**：
  - `bun run test`：111 文件 / 1369 用例全部通过
  - `bun run build`：`tsc -b && vite build` 通过，产物头部 `@version 2.9.2`
  - `bun run lint` / `bun run lint:css`：0 errors / 0 warnings
  - `bun run check:structure` / `check:arch` / `check:alias` / `check:selectors` / `check:docs` / `check:version`：全部 OK
  - **Chrome 沙盒真机实测**：
    - JavDB 首页注入演示数据后：封面左下角渲染 `24×24px` 暗色半透明磨砂圆标 + 降亮度玫瑰心形（无 `MissAV` 文字、`aria-label` 与 `title` 含变体与直达提示）；
    - 真实悬停 `.status-tag`（及显式注入 `data-tip=""` 后悬停）：`.js-tooltip` 计数恒为 `0`；
    - 真实鼠标拖拽 `筛选:` 到 `状态:` 上方、拖拽 `MissAV:` 到 `预加载:` 左侧后重载页面：自定义顺序 `rows: ['vlt','status','compact']`、`compactSlots: ['missav-saved','preload','site-tag']` 完整保持，调优轨道至 `432px / 1fr / 264px` 后三槽 `scrollWidth === clientWidth` 零溢出；
    - 访问 JavDB 详情页 `/v/DEMO01`：`#otherSiteBox` 及全页 MissAV 收藏徽标/提示计数为 `0`。
- **已知限制**：
  - MissAV 46 页并发抓取的真实线上耗时受目标站网络与 Cloudflare 动态风控影响，未直接请求线上站点，已通过 12 页并发池 / 429 降速重试 / 登录重定向中止等单元测试覆盖核心路径。
  - 筛选栏拖拽基于 HTML5 DnD，面向桌面端鼠标操作，移动端触屏浏览器支持有限。

## 5. 后续验证建议

- 在已登录 MissAV 的真实浏览器中通过油猴菜单触发「❤️ 同步 MissAV 自身收藏」，确认 46 页同步进度 Toast、总耗时与 JavDB 列表心形角标刷新速度均符合预期。
- 在 JavDB 真实列表页依次拖动顶层筛选行与紧凑行三槽并刷新，确认不同宽度窗口下布局无错位。
