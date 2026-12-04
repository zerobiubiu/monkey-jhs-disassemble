# 81 — 全项目 UI/UX 与隐式缺陷审计（13 组全量深读，v1.53.6 快照）

> **文档类型**：📄 参考说明（审计快照）
> **文档状态**：📄 参考（不随代码演进自动更新；修复后另建变更文档并标注本快照条目状态）
> **影响范围**：`src/` 全部 478 个源文件（约 6.8 万行）——只读审计，审计过程未修改仓库
> **前置文档**：`54-design-audit-src.md`（v1.48.5 技术质量审计）、`55-impeccable-batch-closure.md`（上轮收口）
> **替代文档**：无
> **审计基线**：v1.53.6
> **修复记录**：`82-audit-fix-batch-1.md`（v1.53.7 第一批：22 条 P1 全部 + 行为类 P2；剩余 P2/P3 仍以本清单为准）

## 1. 审计范围与方法

用户要求：全量检查项目可优化的 UI/UX 交互体验，并顺路检查隐式 bug，「不得跳过，不得省略代码」。

- **分组**：按目录与职责划分为 **13 个互不相交的子审查组**（组间文件零重叠），每组由独立审查代理用 Read 逐文件全文读完（不抽样、不以 grep 代替阅读），并输出完整报告（含每条证据、触发路径、修法、已读文件清单）。
- **覆盖核算**：`src/` 共 478 个 `.ts/.tsx/.css` 文件（约 68,310 行）= 13 组覆盖 475 个文件 + 主控亲自审查 3 个缺口文件（`resources/gfriends.ts`、`resources/icons.ts`、`vite-env.d.ts`，均无发现）。分组表见 §2。
- **复核**：主控组对 **全部 22 条去重后 P1** 与部分 P2 逐条读代码复核（表中「判定」列标注「已复核」或「报告证据」）；对比度类数值另行复算。
- **豁免口径**（不计为新发现）：
  1. `doc/54` / `doc/55` 已修复项（开关命中区、减动策略、问号提示收敛、CSS 占位符失效）；
  2. `DESIGN.md` 已登记存量债务（字面色值未令牌化、18 阶灰、固定宽度、存量字号/圆角普查阶、emoji 侧栏图标）；
  3. 移植保真冻结面（7 个零偏差样式表 + `blacklist-confirm-message` / `quick-block-confirm-message` / `confirm-warn` / `log-colored` 四个冻结组件）；
  4. 集成脚本有意保留的 `console.*` devtools 跟踪。
- **局限**：无浏览器自动化；依赖渲染、真实响应或设备行为的条目在报告中标注「疑似需实测」。审计期间已顺带修复 FC2 移动端登录问题（`doc/80`），涉及 `constants/api.ts`、`fc2-plugin.tsx`、`top250-plugin.tsx`、`components/fc2/`、`styles/fc2-plugin.css`——附录中与这些文件现状不符的条目以 `doc/80` 为准。

## 2. 覆盖与统计

| 组 | 域 | 文件 / 行数 | P1 | P2 | P3 | 完整报告 |
|----|----|------------|----|----|----|----------|
| G1 | 存储 / 备份 / 同步域 | 24 / 4,069 | 5 | 12 | 22 | 附录 A.1 |
| G2 | 运行时基建 + 插件系统 + 入口 | 23 / 4,296 | 3 | 12 | 21 | 附录 A.2 |
| G3 | `core/util/`（含 `site/`） | 27 / 3,109 | 2 | 7 | 39 | 附录 A.3 |
| G4 | 详情页按钮 / 评分 / 想看已看 | 30 / 5,741 | 1 | 12 | 35 | 附录 A.4 |
| G5 | 清单标签（video-lists-tag） | 29 / 5,359 | 1 | 8 | 19 | 附录 A.5 |
| G6 | 列表页 / 压实 / 每周推荐 | 33 / 5,808 | 2 | 12 | 28 | 附录 A.6 |
| G7 | 设置 / 同步面板 | 45 / 6,205 | 1 | 16 | 32 | 附录 A.7 |
| G8 | 跨站同步 / MissAV | 23 / 5,769 | 3 | 13 | 23 | 附录 A.8 |
| G9 | 外站 / 预加载 / 预览 / 翻页 | 33 / 5,017 | 3 | 9 | 50 | 附录 A.9 |
| G10 | 筛选 / 屏蔽 / 新作品 | 34 / 4,659 | 1 | 18 | 36 | 附录 A.10 |
| G11 | 历史 / FC2 / 磁链 / 演员 | 33 / 4,972 | 1 | 15 | 43 | 附录 A.11 |
| G12 | 其余插件与组件 | 79 / 6,389 | 2 | 11 | 26 | 附录 A.12 |
| G13 | 样式 / 常量 / 类型 | 62 / 7,112 | 0 | 27 | 49 | 附录 A.13 |
| **合计** | | **478 / 68,310** | **25** | **172** | **423** | **620 条（去重后 617）** |

去重合并：`retry(0)`（G2-P1-3 ≡ G3-P1-1）、`rightClick` 监听累积（G3-P1-2 ≡ G9-P1-3）、`updateCarInfo` 拒绝 filter（G1-P1-5 ≡ G11-H1）。

## 3. 已确认 P1（去重后 22 条）

> 严重度定义：**P1** = 功能 bug 或严重影响使用。批次编号对应 §6 修复分组。

| # | 位置 | 机制 | 判定 | 批次 |
|---|------|------|------|------|
| P1-01 | `core/storage/storage-migrations.ts:118-121` | `(getItem(...) as Promise<T>) \|\| []`：`\|\|` 作用在 Promise 上恒真，缺键时 `await` 得到 `null` → `.length/.map` 抛错，迁移版本永久卡在 1，备份导入版本校验必然失败 | 已复核 | B |
| P1-02 | `core/storage-revision.ts:62-104` | 修订号是**每会话从 0 计数**；长寿命页面（已到 5）会丢弃新页面广播的 1 → 跨标签缓存失效静默漏掉，多标签并发互漏 | 已复核 | B |
| P1-03 | `core/storage/favorite-actress-ops.ts:57-226` | 收藏演员的三个写路径不回写本地缓存，同页读改写丢失/复活记录；远程变更映射不含该缓存 | 报告证据 | B |
| P1-04 | `core/storage/blacklist-car-list-ops.ts:40-72` | 屏蔽清单写后只广播、不清 `StorageManager` 本地缓存 → 无监听页面后续批量写整体覆盖前一批结果 | 报告证据 | B |
| P1-05 | `core/storage/car-list-ops.ts:242-253` + `plugins/history-plugin.tsx:369-425` | `updateCarInfo` 只接受 favorite/hasWatch；历史编辑弹窗提供「屏蔽」选项且默认含 hasDown/空态 → 编辑任何屏蔽记录或选屏蔽保存必失败（原脚本同源缺陷），另有残留 `console.log(statusOptions)` | 已复核 | D |
| P1-06 | `core/task-supervisor.ts:136` | `removeEntry` 用 `cleanup.toString().includes(id)` 匹配数字 ID → 几乎永不命中，已完成的定时器条目永久滞留、注册表只增不减 | 已复核 | C |
| P1-07 | `core/logger.tsx:162` | 日志淘汰依赖最旧条目的 DOM 节点存在；面板折叠/过滤时不渲染 DOM → `logs` 数组无上限增长，展开时一次性重建积压 | 已复核 | C |
| P1-08 | `core/util/util-retry.ts:14-40` + `core/gm-http.ts:142/307` + 设置面板 `min=0` | `maxRetries ≤ 0` 时 retry 一次不执行且静默返回 `undefined` → 全部 GM 请求把 undefined 当成功响应；分块下载把 `"undefined"` 文本当文件 | 已复核 | D |
| P1-09 | `core/util/util-dom.ts:108-133` + `plugins/preview-video/video-toolbar.tsx:135` | `rightClick` 无去重/无卸载，每次打开预告片都向 `document.body` 叠加委托 → 打开 N 次后右键「快进」触发 N 个屏蔽确认框/N 次写入 | 报告证据 | C |
| P1-10 | `plugins/detail-page-button/dpb-rating-api.tsx:135,165-180` | `quickBlock` 置 busy 后本地写入抛错直接 return、成功也仅在关页时释放 `.is-busy`（`pointer-events:none`）→ 普通标签页或 `needClosePage=no` 时星级/已读/收藏/拉黑全部永久失效 | 报告证据 | D |
| P1-11 | `plugins/video-lists-tag/vlt-toast.tsx:65-93,155-168` | 溢出 toast 提升时未移除 `jdb-toast--stacked`（10px 高 / 35% 透明）且提升分支漏 appendChild → 第 3 条起通知实际不可见（批量/对账失败回执丢失） | 已复核 | C |
| P1-12 | `plugins/list-page/list-reflow/lr-panel.tsx:367-384` + `lr-journal.ts` | 压实「续传」把旧会话 `nextIndex` 套在全新生成的计划上，无计划身份/base/totalMoves 校验 → 静默漏搬、跨组错搬，仍报「完成」 | 报告证据 | D |
| P1-13 | `plugins/list-page/list-reflow/lr-execute.ts:298-311` | `undoSession` 丢弃 `postJavdbListMutation` 的 rejected/unknown 返回 → 会话失效或源清单满员拒绝加回时虚报「撤销完成」 | 报告证据 | D |
| P1-14 | `plugins/setting/jhs-sync/fav-sync-bind.ts:23-24,81-88` | 模块级 `bound` 守卫只在第一次打开设置弹窗时绑定四个按钮；layer 每次重建 DOM → 第二次起开始/继续/暂停/重置全部失效（进度条仍刷新造成迷惑） | 已复核 | C |
| P1-15 | `plugins/car-status-sync/missav-renderer.ts:92-101` + `missav-status-tag-plugin.ts:450` | 跨站删除/取消后徽标不移除（记录不存在直接 continue，整页空 map 时跳过渲染）→ 残留徽标还污染状态筛选计数 | 报告证据 | E |
| P1-16 | `plugins/car-status-sync/car-status-db.ts:111-127` + `missav-status-tag-plugin.ts:627-630` | 增量删除只 `trim` 不 `upper`，IDB 主键统一大写 → 小写番号删除永远落空、记录永久残留且已标记修订号 | 已复核 | E |
| P1-17 | `plugins/missav-auto-page/missav-auto-page-plugin.ts:175-204` | 「加载全部」失败后 phase 停在 `error`，按钮点击只调 `loadAllPages` 不调 `pagination.retry()`，`fetchNextPage` 被 `startLoading()` 挡住 → 「点击重试」死按钮 | 已复核 | E |
| P1-18 | `plugins/page-sort-plugin.ts:255-259,370-374` | 「恢复原始顺序」把瀑布流新卡按 `parseInt(attr \|\| '0')` 当 0 排到最前；`ListPagePlugin.sortItems` 因 `jhs_sortMethod` 被删提前 return，新卡永远没有索引 | 已复核 | E |
| P1-19 | `plugins/auto-page/ap-scroll.ts:165-193` | 自动加载在途时点「加载全部」：`canLoad=false` 使 `loadNextPage()` 立即返回、`pageItems` 不变 → 误报「✓ 已全部加载」并在 2 秒后移除按钮 | 已复核 | E |
| P1-20 | `plugins/blacklist/blacklist-add.tsx:83-106` | 成功/错误 toast 直接引用 `lastPageLink`（仅存在下一页时赋值）→ 单页演员提示「跳转到最后一页: undefined」、点击跳 `/undefined`；同页第二次沿用上个演员链接（潜伏：doc/52 已移除入口） | 报告证据 | F |
| P1-21 | `plugins/hit-show-plugin.tsx:54` + `components/hit-show/hit-show-tool-bar.tsx:42,49,56` | 热播榜入口与日/周/月切换仍导航到 `doc/69` 已实测 **HTTP 404** 的 `/advanced_search`（站点已改 `/search_advanced`）→ 热播功能整体不可用 | 已复核 | A |
| P1-22 | `components/nav/nav-search-box.tsx:68` | 「進階檢索」入口 `href="/advanced_search?noFold=1"` 同样 404 → 高级检索入口失效 | 已复核 | A |

## 4. 系统性模式（跨组）

1. **旧路由 404 残留（P1-21/22 + 同源 9 处）**：站点把 `/advanced_search` 改名为 `/search_advanced`，`doc/68/69` 只迁移了 Top250。其余消费点仍在旧路由：`page-context.ts` 的 `isListPage`/`isFc2Page` 判定、`fc2-plugin.tsx` 的导航改写与页面识别、`fc2-by-123av-plugin.tsx`（4 处）、`auto-page-plugin.ts:284`、`fold-category-plugin.tsx:73`、`list-page-plugin.tsx:190`、`nav-bar-plugin.tsx:60` 的 `/search` 子串匹配。FC2 搜索入口同属此列（用户此前反馈的「FC2 页面打不开」可能相关）。
2. **资源生命周期泄漏**：TaskSupervisor 留滞条目、Logger 无界增长、`rightClick` 委托累积、MissAV 状态插件裸 Observer/定时器、CarListReader 定时器无 destroy、`window.resize` 未释放等（G2/G3/G8/G9/G10/G12）。
3. **缓存写后不同步与修订号语义**：存储写路径不回写/不清 `StorageManager` 缓存，修订号每会话计数导致跨标签失效漏播（G1）。
4. **假成功与静默失败**：撤销不校验返回、`updateFavoriteActress` truthy 误判、列表加载 `status<400` 即成功、空 catch、toast 不可见等（G5/G6/G7/G10/G11）。
5. **重复绑定/幂等守卫跨 DOM 重建失效**：`bound` 模块级守卫、`rightClick`、工具栏无幂等守卫（G7/G9/G3）。
6. **键盘不可达与触控目标**：无 href 的 `<a>`/div 伪链接、星级 SVG 不可聚焦、下拉无 ESC/aria、按钮 20–24px 低于 44px、`outline:none` 无替代（G7/G10/G11/G12/G13）。
7. **对比度系统性不达标**：统一按钮体系白字全部 <4.5（最低 1.82）；`#5d87c2` 作文字色、预加载徽标洗底、hover 反向劣化、暗底黑字加载态（G13）。属设计系统级决策，需单独评审。
8. **状态中间态/占位残留**：溢出 toast 不可见、长图占位永久残留、加载全部死按钮、排序恢复位置错误（G5/G8/G9/G11）。

## 5. 与既有审计/已登记债务的关系

- `doc/54/55` 已修复项（开关命中区、减动策略、TipIcon 收敛、占位符注入）**无回退**，本轮抽查未发现回归。
- G13 的 27 条 P2 中，字面色值、固定宽度、存量字号/圆角阶、18 阶灰等与 `DESIGN.md` 已登记债务重叠——按「触碰即迁移」处理，不单列专项批次；真正的新增项是**对比度语义**（§4.7）与暗底/暗色适配。
- 移植保真冻结面（7 样式表 + 4 组件）的颜色/字体条目已在报告中剔除，未计入统计。
- 审计期间已修复 FC2 移动端登录（`doc/80`）；附录 A.11/A.13 中涉及 `constants/api.ts`、`fc2-plugin.tsx`、`top250-plugin.tsx` 的条目以 `doc/80` 后状态为准。

## 6. 修复批次建议（互不相交文件组）

> 每批可独立实施、独立验证；批内文件不与其他批共享，避免并行冲突。

| 批次 | 主题 | 文件 | 关联 P1 | 风险 |
|------|------|------|---------|------|
| A | 旧路由迁移（`advanced_search` → `search_advanced`） | `page-context.ts`、`fc2-plugin.tsx`、`fc2-by-123av-plugin.tsx`、`auto-page-plugin.ts`、`fold-category-plugin.tsx`、`list-page-plugin.tsx`、`nav-bar-plugin.tsx`、`hit-show-plugin.tsx`、`hit-show-tool-bar.tsx`、`nav-search-box.tsx` + 定向测试 | P1-21/22 | 中：需先在登录态实测各 type 路由；`isListPage/isFc2Page` 判定口径同步调整 |
| B | 存储与修订号 | `storage-migrations.ts`、`storage-revision.ts`、`favorite-actress-ops.ts`、`blacklist-car-list-ops.ts` | P1-01~04 | 中：涉及迁移链与跨标签失效，需补单测 |
| C | 资源生命周期与提示可见性 | `task-supervisor.ts`、`logger.tsx`、`util-dom.ts`、`video-toolbar.tsx`、`vlt-toast.tsx`、`fav-sync-bind.ts` | P1-06/07/09/11/14 | 低–中：以补测为主，行为变化集中在重复绑定/淘汰 |
| D | 结算与编辑正确性 | `car-list-ops.ts`、`history-plugin.tsx`、`lr-panel.tsx`、`lr-journal.ts`、`lr-execute.ts`、`dpb-rating-api.tsx`、`util-retry.ts`、`gm-http.ts`、设置面板重试次数校验 | P1-05/08/10/12/13 | 高：压实/撤销/编辑涉及数据正确性，需真实恢复验收 |
| E | 跨站与瀑布流状态 | `missav-renderer.ts`、`missav-status-tag-plugin.ts`、`car-status-db.ts`、`missav-auto-page-plugin.ts`、`page-sort-plugin.ts`、`ap-scroll.ts` | P1-15~19 | 中：跨站快照与瀑布流分页，需双标签/跨站实测 |
| F | 潜伏入口 | `blacklist-add.tsx`（入口已移除，恢复时必修） | P1-20 | 低 |
| G | 对比度与无障碍（设计决策） | `setting-plugin.css`（`.jhs-btn` 白字对比）、`design-tokens.css` 语义色用法、`nav-search-box.tsx` 焦点、伪链接键盘化清单 | —（P2 群） | 中：现选色是设计系统决定，须先定方案再动 |

**建议顺序**：A → C → E → D → B → F → G（A/C 用户可感最强且风险可控；D 需要真实数据验收，放后）。

## 7. 执行验证记录

### 执行环境

Windows 11（win32 10.0.26300）、Git Bash、Bun 1.4.5、Node v26.14.0；
仓库 `D:\monkey-jhs-disassemble`（master）；审计基线 v1.53.6。

### 验证命令

- 分组建模：`find src -type f` 规模核算 + 13 组不相交清单（组间零重叠）
- 代码复核：逐条 Read P1 相关文件/行（本文件 §3 判定列）
- 对比度复算：Node 脚本按 WCAG 相对亮度公式计算（§4.7 数值）
- 仓库门禁（审计期间）：`bun run build` / `bun run test` / `bun run lint` / `bun run lint:css` / `check:structure` / `check:docs` / `check:selectors` / `check:version`
- HEAD 对照：此前已用独立工作树复跑存量失败用例（见 `doc/79` 验证记录）

### 实际输出

- 覆盖：13 组共 478 文件 / 68,310 行，全部全文读完；3 个缺口文件主控补审（无发现）。
- 发现：P1 25（去重 22）· P2 172 · P3 423（去重后 617）。
- 复核：22 条 P1 中 15 条由主控逐行读代码确认，7 条采信分组证据（表中标注）。
- 门禁：审计期间构建/测试/ lint / structure / docs / selectors / version 均通过（测试 30 个存量失败已取证为 Node 26 + jsdom `localStorage` 环境问题）。

### 验证结论

完整发现已持久化（主报告 + 附录 A 十三组逐字报告）；P1 全部有代码级证据，未跨过豁免口径误报已登记债务。

### 已知限制

1. 无浏览器自动化：需渲染/真机确认的 P2/P3 在分组报告中逐条标注「疑似需实测」。
2. 旧路由迁移（批次 A）的具体目标路由须在登录态实测后落定（`doc/69` 仅实测过 `handleTop` 与 FC2 结果页）。
3. 对比度问题（批次 G）涉及设计系统选色，属产品决策，本审计只给数值与影响面，不给单点替换值。
4. 附录为 13 组报告逐字合并：各组对同一问题的严重度判断可能不同（已按 P1 去重，P2/P3 保留原组口径）。

---

## 附录 A — 13 组完整发现（逐字，未删改）

> 说明：以下为 13 个审查组提交的完整报告原文。每组含逐条证据、触发路径、建议修法、已读文件清单与「无发现维度」声明。报告产出时点早于 `doc/80` 的 FC2 修复，涉及 `constants/api.ts`、`fc2-plugin.tsx`、`top250-plugin.tsx`、`components/fc2/`、`styles/fc2-plugin.css` 的条目以 `doc/80` 后状态为准。
---

### A.1 — G1 完整报告

# g01 存储 / 备份 / 同步域 全量深度审查

- 审计范围：`src/core/storage/`（12 文件）、`src/core/sync/`（4 文件）、`src/core/domain/car-num.ts`、`src/core/storage-manager.ts`、`src/core/storage-revision.ts`、`src/core/backup-extra-storage.ts`、`src/core/backup-crypto.ts`、`src/core/auto-backup.ts`、`src/core/webdav.ts`、`src/core/webdav-crypto.ts`，共 24 文件、约 4069 行，逐行全文读完。
- 审计维度：① UI/UX 交互体验 ② 隐式 bug。
- 约束：只读审计，未修改仓库内任何文件。
- 说明：本域为存储/备份/同步内核，绝大多数文件不含 DOM 交互面；UI/UX 相关发现集中在提示文案、超时与错误态（P2-10、P3-22），其余 UI/UX 子维度（hover/focus/点击目标/标签关联/弹窗焦点/键盘可达等）在本域文件中无发现。

---

## P1（功能 bug 或严重影响使用）

### P1-1 迁移步骤把 `|| []` 作用在 Promise 上，缺少键时永久中断迁移链

- 文件:行号：`src/core/storage/storage-migrations.ts:118-121`（`clean_no_url_blacklist`）
- 证据：

```ts
const [blacklistCars, blacklist] = await Promise.all([
    (sm.forage.getItem(sm.blacklist_car_list_key) as Promise<CarRecord[]>) || [],
    (sm.forage.getItem(sm.blacklist_key) as Promise<BlacklistItem[]>) || []
]);
if (!blacklistCars.length && !blacklist.length) return;
```

- 问题与触发路径：`|| []` 的结合对象是 Promise 对象（恒为真值），不是 resolve 后的值。两键任一不存在时 `getItem` resolve 为 `null`，随后 `null.length` 抛 TypeError。`runMigrations` 在 try/catch 中捕获后 `break`，版本号停留在 1，步骤 2–6 永不执行；每次启动重复失败。更严重的是 `StorageManager.importData` 在恢复后调用 `runMigrations` 并校验版本号 >= 6，因此**任何不包含这两个键的备份（新装用户、未使用屏蔽功能的用户）导入都会在数据已写入后抛"迁移未完成"错误**。测试未覆盖该路径：`tests/storage-migration.test.ts` 的 FakeForage 缺键返回 `null`，但用例均先 seed 了相关键。
- 建议修法：先 await 再兜底：`const [carsRaw, listRaw] = await Promise.all([...]); const blacklistCars = carsRaw ?? []; const blacklist = listRaw ?? [];`，并补一条"两键均缺失时迁移到 6"的用例。

### P1-2 跨标签页修订号是每会话从 0 计数，长寿命页面会静默忽略新页面的广播

- 文件:行号：`src/core/storage-revision.ts:45-51,62-86,92-104`
- 证据：

```ts
private revision = 0;            // 不持久化，每会话从 0 开始
...
if (typeof msg.revision === 'number' && msg.revision > this.revision) { ... }
...
increment(): number { this.revision++; ... postMessage({ revision: this.revision, ... }) }
```

- 问题与触发路径：每个文档（含 iframe 弹窗）的计数器独立从 0 开始，接收方用 `>` 比较绝对值。场景 A：列表页已写入 N 次（计数器 = N），新开标签页/详情 iframe 首次写入广播 1，列表页判定 `1 > N` 为假，**缓存不失效，卡片状态不更新**——这正是该机制要解决的核心跨标签场景。场景 B：两个标签页计数器相同（均为 k）时各自加 1 得 k+1，互收 `k+1 > k+1` 为假，双方都漏掉对方的写入。场景 C：单向比较还使"新页面学不到旧页面的当前值"（init 无握手/无状态请求）。
- 建议修法：init 时握手交换当前计数并取最大值（收到即回发自身状态），或改用共享单调源（例如以 `Date.now()` 单调化、或把最近计数持久化到 GM/localStorage 并在 init 时从最大值起步）；接收条件改为"不同来源且值更高即接受"。

### P1-3 收藏人物记录的三个写路径不回写本地缓存，导致同页读改写丢失/复活数据，且跨标签页永不失效该缓存

- 文件:行号：`src/core/storage/favorite-actress-ops.ts:40-49,57-127,155-203,206-226`；`src/core/storage/cache-invalidation.ts:38-46`
- 证据：

```ts
// 读：默认 featureFlags.storageCacheDeepCopy = true，返回深拷贝
if (!sm.cacheFavoriteActressList) { sm.cacheFavoriteActressList = (await sm.forage.getItem(...)) || []; }
return utils.copyObj(sm.cacheFavoriteActressList ?? []);

// addFavoriteActressList / updateFavoriteActress / removeNewVideoList：
// 只对 getFavoriteActressList() 返回的副本做修改并 setItem，从不更新 sm.cacheFavoriteActressList
await sm.forage.setItem(sm.favorite_actresses_key, list);
```

- 问题与触发路径（确定）：
  1. `addFavoriteActressList` 落库后缓存仍是写入前的旧表，同页后续读取看不到新同步的记录（需刷新页面）。
  2. `updateFavoriteActress` 连续调用两次（如先更新时间戳再更新列表字段）：第二次读到的是未含第一次修改的旧缓存副本，写回后**第一次修改丢失**。
  3. `removeNewVideoList` 在每次 saveCar 后调用，基于旧缓存重算并写回，可把上一次已移除的条目**复活**（saveCar(A) 移除 A → saveCar(B) 基于含 A 的旧缓存写回，A 重新出现）。
  4. 跨标签页：这些写入只调用 `storageRevision.increment()`，而 `invalidateCachesFor('data')` 只清 carList 与屏蔽清单缓存，**不包含收藏人物缓存**，其他标签页的该缓存永不失效。
  对比：car_list 的写函数在 `setItem` 后同步 `sm.cacheCarList = list`（写穿），因此没这个问题。
- 建议修法：三个写路径成功后同步 `sm.cacheFavoriteActressList = null`（或写入新表）；在 `invalidateCachesFor('data')` 中增加 `clearFavoriteActressListCache()`（补充 CacheTarget 接口），并补对应单测。

### P1-4 屏蔽清单写入后只广播、不清本地缓存，无监听页面上后续批量写会覆盖前一批结果

- 文件:行号：`src/core/storage/blacklist-car-list-ops.ts:40-72`
- 证据：

```ts
await sm.forage.setItem(sm.blacklist_car_list_key, cloned);
storageRevision.increment();
await sm.removeNewVideoList(newCarNums);
window.cleanCache_filter_actor_actress_car_list();   // 仅 postMessage，跨实例异步送达
```

- 问题与触发路径：`getBlacklistCarList` 首次读取会把列表写进 `sm.cache_filter_actor_actress_car_list`；写入后本地缓存不清理，只依赖 `channel-refresh` 广播。该广播的唯一监听器在列表页插件里，且消息异步送达。在**没有列表页监听器**的页面（例如从详情页打开设置面板执行抓取/移除）：
  1. 第一批调用读旧缓存（或空缓存→读库）→ 写入包含本批的列表 → 缓存仍为写入前内容；
  2. 第二批调用命中旧缓存 → 基于缺第一批数据的副本克隆、追加、写回 → **第一批结果被整体覆盖丢失**（抓取按页逐批调用，稳定复现）；`removeBlacklistCarList` 连续移除不同对象时则会把先移除的条目**复活**。
- 建议修法：写成功后同步 `sm.cache_filter_actor_actress_car_list = null`（或写穿为新列表），广播仅作为跨标签页补充；不依赖页面是否存在监听器。

### P1-5 `updateCarInfo` 只接受两种状态，而唯一调用方的编辑弹窗提供三种状态

- 文件:行号：`src/core/storage/car-list-ops.ts:242-253`
- 证据：

```ts
switch (actionType) {
    case FAVORITE_ACTION: car.status = FAVORITE_ACTION; break;
    case HAS_WATCH_ACTION: car.status = HAS_WATCH_ACTION; break;
    default: { const msg = 'actionType错误, 请联系作者更正: ' + actionType; failWithToast(msg); }
}
```

- 问题与触发路径：调用方 `src/plugins/history-plugin.tsx:369-379,425` 的编辑弹窗状态下拉框同时提供"屏蔽 / 收藏 / 已看"三种值，并以当前记录状态预选。用户在编辑弹窗中把状态改为"屏蔽"，或编辑一条已是"屏蔽"状态的记录后保存 → 命中 default → toast 报错并抛出，**编辑无法保存**；且报错文案是面向开发者的内部字段提示。
- 建议修法：`updateCarInfo` 增加屏蔽状态分支（与 `saveSingleCar` 的屏蔽语义一致），或让弹窗只提供后端支持的状态值并做一次入口校验。

---

## P2（明显体验缺陷或潜在 bug）

### P2-1 `getSetting` 以真值判断取值，显式保存的假值（false / 0 / 空串）无法读回

- 文件:行号：`src/core/storage-manager.ts:298-309`
- 证据：

```ts
const val = setting[key];
if (val) { ... } else { return defaultValue; }
```

- 问题与触发路径：布尔 false、数字 0、空串都会走 `else` 返回 defaultValue（通常为 undefined），与"键不存在"无法区分。若某设置项以真正的布尔值保存（`saveSettingItem(key, false)`）后读取，会得到默认值而非 false。当前多数调用方存的是字符串 'true'/'false'（可正常处理），因此触发面有限；属移植保真的控制流，修复需评估零偏差约束。
- 建议修法：改用 `Object.prototype.hasOwnProperty.call(setting, key)` 或 `val !== undefined && val !== null` 判断存在性，再做类型转换；同时保留原转换规则。

### P2-2 `saveSettingItem` 对整份设置做无锁读改写，并发保存互相覆盖

- 文件:行号：`src/core/storage-manager.ts:332-341`
- 证据：

```ts
const setting = await this.getSetting();
setting[key] = value;
await this.saveSetting(setting);
```

- 问题与触发路径：两次独立保存（例如用户快速切换两个开关，或用户保存的同时后台插件自动保存）都在 await 前读到同一份快照，后写者覆盖前者的键，且无任何冲突提示。car_list 写入有 `withExclusiveLock`，设置写入没有。
- 建议修法：用 `withExclusiveLock('jhs:setting-write', ...)` 包裹"重新读库 → 合并单键 → 写回"，避免以缓存快照为准。

### P2-3 `addBlacklistItem` 会把未提供的可选字段覆盖为 undefined

- 文件:行号：`src/core/storage/blacklist-ops.ts:53-58`
- 证据：

```ts
existing.url = url;
existing.role = role;
existing.movieType = movieType;
```

- 问题与触发路径：调用方只传部分字段（例如仅想更新角色）时，未传的 url/movieType 被写成 undefined，序列化后字段消失，原值丢失。属"部分更新"接口与"全量覆盖"实现的契约不一致。
- 建议修法：仅在字段 `!== undefined` 时赋值（与 `updateFavoriteActress` 的写法对齐）。

### P2-4 屏蔽人物列表的增删改无任何锁，跨标签页并发写丢记录

- 文件:行号：`src/core/storage/blacklist-ops.ts:42-75,82-99`
- 证据：

```ts
const list = await getBlacklist(sm);
const existing = list.find(...);
// ... 修改
await sm.forage.setItem(sm.blacklist_key, list);
```

- 问题与触发路径：每次操作都"整表读 → 修改 → 整表写回"，未使用 `withExclusiveLock`。两个标签页同时新增不同人物时，后写者用自己读到的旧表覆盖，先写者的记录丢失。同类函数 car_list 已用锁，此处遗漏。
- 建议修法：`addBlacklistItem / updateBlacklistItem / deleteBlacklistItem` 统一包进同一把 `withExclusiveLock` 临界区。

### P2-5 `carNumKey` 不做 trim，而清除已读路径对入参 trim，键空间不对称导致静默匹配失败

- 文件:行号：`src/core/domain/car-num.ts:61-63`；`src/core/storage/car-list-ops.ts:93-95,351,387`
- 证据：

```ts
// car-num.ts
return caseInsensitive ? carNum.toLowerCase() : carNum;   // 无 trim
// car-list-ops.ts clearCarWatchStatus
const target = new Set(carNums.map((n) => carNumKey(n.trim(), caseInsensitive)));
// batchRemoveCars 不 trim
const numSet = new Set(carNums.map((n) => carNumKey(n, caseInsensitive)));
```

- 问题与触发路径：写入侧 `saveSingleCar` 不 trim carNum，存储与比较均保留原始空白；清除已读侧对入参 trim。若某条记录以带尾部空白的文本入库（页面文本抽取），后续按规范化文本清除时将永远匹配不到，操作静默无效；批量删除（不 trim）与清除已读（trim）对同一输入行为不一致。
- 建议修法：在唯一权威 `carNumKey` 内统一 `trim()`（领域层单点规则），或所有写入/比较边界统一 trim，消除口径差异。

### P2-6 IndexedDB 打开失败的 Promise 被永久缓存，阻塞解除后也不会重试

- 文件:行号：`src/core/storage/persistent-data-backend.ts:37-66`
- 证据：

```ts
if (this.dbPromise) return this.dbPromise;
this.dbPromise = new Promise((resolve, reject) => { ... request.onblocked = () => reject(...); });
// 失败/versionchange 后既不清空 dbPromise，也不重开
db.onversionchange = () => db.close();
```

- 问题与触发路径：`onerror`/`onblocked` 使 `dbPromise` 永久处于 rejected 状态，所有后续操作立即失败，直到整页刷新；`onblocked` 场景下阻塞标签页关闭后本页仍无法恢复。`versionchange` 关闭连接后 `dbPromise` 仍 resolve 一个已关闭的句柄，后续事务抛 InvalidStateError 且无法自愈。
- 建议修法：在 reject 与 `versionchange` 回调中把 `dbPromise` 置空，下次调用重新 open（可加短退避），并对已关闭句柄做一次重开重试。

### P2-7 `refreshNamespace` 在全量替换内存镜像前有多个 await，期间新写入会被镜像覆盖

- 文件:行号：`src/core/storage/persistent-data-store.ts:209-222`
- 证据：

```ts
await this.flush();
const records = await this.backend.loadRecords();
for (...) this.records.delete(...);
for (const record of records) this.records.set(record.id, record);
```

- 问题与触发路径：flush 之后、load 与镜像替换之间，其他路径写入的条目（`writePersistentEntry` 同步更新镜像并入队）会被 load 返回的旧后端快照覆盖——后端稍后仍会写入正确值，但本页在下次刷新前读到的是旧值（例如访问计数徽标回退）。注释声称先 flush 可避免覆盖，但 flush 不覆盖 await 期间新增的写入。
- 建议修法：记录 load 开始时的写队列代际，替换镜像后重放该代际之后入队的条目；或改为按 entryKey 差量合并而非整段替换。

### P2-8 意图日志用"发出即忘"的异步写，崩溃窗口内意图丢失，违背日志目的

- 文件:行号：`src/core/sync/sync-intent-journal.ts:35-42`
- 证据：

```ts
// writePersistentValue 在持久存储激活时是 void set(...).catch(...)，不等待落库
export function writeIntent(revision: number, kind: 'delta' | 'full'): void {
    writePersistentValue('carSyncIntent', String(revision), INTENT_PREFIX + revision, {...});
}
```

- 问题与触发路径：持久存储激活后该写入异步落库；"写入意图 → 开始消费"之间若页面崩溃/关闭，意图尚未提交，下次启动恢复不到该条，日志失去崩溃恢复意义。旧 localStorage 路径是同步写，问题只在新路径出现。
- 建议修法：改用 `writePersistentValueAndWait` 并提供异步版本，在消费开始前 await 完成落库。

### P2-9 WebDAV Basic 认证的 btoa 无法处理非 Latin-1 凭证，异常信息不可读

- 文件:行号：`src/core/webdav.ts:61-66`
- 证据：

```ts
Authorization: `Basic ${btoa(`${this.username}:${this.password}`)}`
```

- 问题与触发路径：用户名或密码含非 Latin-1 字符时 `btoa` 抛 InvalidCharacterError，所有 WebDAV 操作（备份/列表/读取）全部失败，且错误不指向凭证字符集问题，用户难以自查。属移植保留行为，修复需评估零偏差约束。
- 建议修法：按 RFC 7617 用 UTF-8 编码后再 base64（`TextEncoder` + 手动 base64 或先转二进制字符串），失败时给出"凭证含不支持字符"的明确提示。

### P2-10 WebDAV 请求没有超时，网络挂起时备份流程无限等待（UX）

- 文件:行号：`src/core/webdav.ts:76-107`
- 证据：

```ts
GM_xmlhttpRequest({ method, url, headers: requestHeaders, data: body, onload, onerror });
// 无 timeout / ontimeout
```

- 问题与触发路径：连接被中间设备挂起或服务端不响应时，既无 onload 也无 onerror，Promise 永不 settle；备份/恢复按钮的加载态一直存在，用户只能刷新页面。这是本域唯一涉及用户可见等待态的问题。
- 建议修法：传入 `timeout`（如 30s）并在 `ontimeout` 中 reject 明确文案；调用方据此恢复按钮可点状态。

### P2-11 备份补偿校验对"恢复前不存在"的键以 null 比对，替身返回 undefined 时误报回滚失败

- 文件:行号：`src/core/storage/backup-restore.ts:41-58`
- 证据：

```ts
if (existed.has(key)) await store.setItem(key, previous.get(key));
else await store.removeItem(key);
if (!backupValuesEqual(await store.getItem(key), existed.has(key) ? previous.get(key) : null)) failed.push(key);
```

- 问题与触发路径：`BackupRestoreStore.getItem` 契约声明返回 `unknown`，删除后返回 `undefined` 的实现同样合法；`backupValuesEqual(undefined, null)` 为 false，导致已成功回滚的键被报告为"回滚未完成"，向用户抛出"请保留原备份"的严重警告。生产 localforage 返回 null 所以当前不触发，但契约脆弱。
- 建议修法：比较前归一化为 null（`const actual = (await store.getItem(key)) ?? null`），或让契约明确规定"缺失返回 null"。

### P2-12 标题关键词保存的修订号递增早于后续清理写入，且不清理收藏人物缓存、前缀匹配大小写口径不一致

- 文件:行号：`src/core/storage/keyword-ops.ts:50-78`
- 证据：

```ts
await saveKeyword(...);
storageRevision.increment();          // 先广播
...
if (changed) { await sm.forage.setItem(sm.favorite_actresses_key, updated); }  // 后写，且不更新 sm.cacheFavoriteActressList
...
const matched = carNum.startsWith(keyword);   // 原始字符串、大小写敏感
```

- 问题与触发路径：其他标签页收到修订号后立即清缓存重读，可能读到尚未完成的新作品清理结果；本次写入的收藏人物缓存不失效（叠加 P1-3 的缓存问题，本页后续读改写会复活被清理的条目）；前缀比较未按全仓默认的大小写不敏感口径归一，大小写不同的条目清理不到。
- 建议修法：先完成全部写入再 `increment`；清理后置空/写穿收藏人物缓存；前缀比较使用与 carNum 身份规则一致的大小写归一（必要时在领域层提供前缀匹配函数）。

---

## P3（轻微改进）

### P3-1 持久存储"先改镜像后落盘"，后端失败时内存与磁盘分叉；`replaceNamespace` 逐条事务写入

- 文件:行号：`src/core/storage/persistent-data-store.ts:148-164,173-193`
- 证据：

```ts
for (const record of records) this.records.set(record.id, record);
await this.enqueueWrite(() => this.backend.putRecords(records));
...
for (const record of nextRecords) await this.backend.putRecord(record);   // N 个事务
```

- 问题与触发路径：后端写入失败只经 `reportPersistenceError` 记日志，调用方若忽略返回的 Promise，内存镜像保留未落盘值，刷新后"消失"；大 namespace 替换时逐条开事务，比批量事务慢。属写穿设计的已知代价，错误可见性偏弱。
- 建议修法：失败时把 namespace 标记为 dirty 并触发一次 `refreshNamespace`；`replaceNamespace` 改为单事务批量写（复用 `putRecords` 的批量语义，删除用一次事务）。

### P3-2 旧 localStorage 写路径对整表读改写，逐条写入 O(n) 且跨标签并发丢更新

- 文件:行号：`src/core/storage/persistent-data-store.ts:302-306`
- 证据：

```ts
const cache = readPersistentMap<T>(namespace, legacyKey);
cache[entryKey] = value;
localStorage.setItem(legacyKey, JSON.stringify(cache));
```

- 问题与触发路径：单条写入要反序列化并重写整个 map（大表时耗时随体积增长）；两个标签页几乎同时写不同键时，后写者用自己读到的旧表覆盖，先写者的条目丢失。仅影响未激活持久存储的路径（非主站 Origin），概率低，标注为疑似。
- 建议修法：迁移完成前控制写入频率，或为旧路径加一个基于 localStorage 的短临界区标记；至少记录文档说明该窗口。

### P3-3 附加存储恢复无补偿，中途失败会留下"主库已恢复、附加数据部分恢复"的状态

- 文件:行号：`src/core/backup-extra-storage.ts:146-206`（`JSON.parse` 在 169 行无包裹）
- 证据：

```ts
for (const [namespace, values] of Object.entries(extras.persistent)) { await replaceNamespace(...); }
...
const parsed: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;   // 原始 SyntaxError 直接外抛
...
GM_setValue(key, value); if (!backupValuesEqual(...)) throw ...
```

- 问题与触发路径：与主数据 `restoreBackupEntries` 的逐键补偿不同，附加数据按顺序应用，任一环节失败（配额、解析、GM 校验）即中断，已应用的 namespace/键不回滚，用户看到失败提示但系统处于半恢复状态。
- 建议修法：先对所有输入做结构与大小预校验，再按"记录已应用项 → 失败时逆序补偿"执行；`JSON.parse` 包裹后抛带键名的业务错误。

### P3-4 外站访问统计的类型守卫只校验两个字段，损坏数据可产生 NaN/拼接计数并落库

- 文件:行号：`src/core/storage/external-visit-ops.ts:83-87,130-134`
- 证据：

```ts
return typeof stat.total === 'number' && typeof stat.bySite === 'object' && stat.bySite !== null;
...
total: current.total + 1,
bySite: { ...current.bySite, [siteId]: (current.bySite[siteId] ?? 0) + 1 },
```

- 问题与触发路径：不校验 `Number.isFinite(total)`、bySite 值是否为数字、updatedAt 是否为数字；若存储值被外部改写为字符串或 null，计算得到拼接字符串/NaN 并回写，徽标显示异常且持续传播。
- 建议修法：守卫中校验 total 有限、updatedAt 数字、bySite 值全为有限数字；不合格时按零值重建该条。

### P3-5 统计写入失败仍返回"已计数"结果，展示值与持久值不一致

- 文件:行号：`src/core/storage/external-visit-ops.ts:130-140`
- 证据：

```ts
try { store.write(key, next); } catch (error) { warn('...本次计数未落库', error); }
return next;
```

- 问题与触发路径：写失败时调用方拿到 +1 后的统计并立即渲染，刷新后又回到旧值，用户看到"计数回退"。注释已说明该取舍。
- 建议修法：返回值附带 `persisted: boolean`（或失败返回 null），调用方据此不更新展示或提示。

### P3-6 V2 解密忽略信封内的 KDF 参数，硬编码迭代次数

- 文件:行号：`src/core/backup-crypto.ts:117-132`
- 证据：

```ts
const envelope: BackupEnvelopeV2 = JSON.parse(envelopeJson);
if (envelope.v !== 2) throw ...
const key = await deriveKey(password, salt);   // deriveKey 内部固定 PBKDF2_ITERATIONS
```

- 问题与触发路径：不校验 `alg/kdf`，也不使用 `envelope.iter`。未来若调整迭代次数，旧文件将无法解密且报"口令错误或文件已损坏"；伪造/损坏的信封也得到误导性提示。
- 建议修法：校验 alg/kdf 白名单，使用 `envelope.iter`（设上下界）派生密钥，参数不符时给出明确的不兼容提示。

### P3-7 `isBackupV2` 返回非布尔值

- 文件:行号：`src/core/backup-crypto.ts:135-142`
- 证据：

```ts
return parsed && parsed.v === 2 && parsed.alg === 'AES-GCM';
```

- 问题与触发路径：`parsed` 为 null 时返回 null，类型标注却是 boolean；调用方若用严格比较判断会误判。
- 建议修法：`return Boolean(parsed && ...)`。

### P3-8 首次运行时多标签并发生成不同凭证 ID

- 文件:行号：`src/core/auto-backup.ts:68-75`
- 证据：

```ts
let id = GM_getValue(CREDENTIAL_ID_KEY, undefined);
if (!id) { id = generateUuid(); GM_setValue(CREDENTIAL_ID_KEY, id); }
```

- 问题与触发路径：两个标签页首次同时加载时各自读到空值、各生成一个 ID，后者覆盖前者；两页随后用不同文件名写自动备份。仅首启窗口，概率低。
- 建议修法：写入后重读一次并以读到的值为准（末写者胜），或监听 GM 值变更同步本页 ID。

### P3-9 旧数据清理步骤在清单为空时会删光全部人物条目

- 文件:行号：`src/core/storage/storage-migrations.ts:133-153`
- 证据：

```ts
const actressSet = new Set(filteredCars.map((item) => item.actress));
let cleanedBlacklist = blacklist.filter((item) => actressSet.has(item.name));
```

- 问题与触发路径：当清单过滤后为空时集合为空，所有有名字的人物条目都被移除。属一次性迁移的历史行为，但对"已登记人物、尚未抓到任何条目"的旧用户是破坏性清理。
- 建议修法：仅当 `filteredCars.length > 0` 时执行该剪枝；或核对原始脚本意图后再决定是否保留。

### P3-10 `merge_blacklist` 未命中匹配也置 changed，并可能写入 undefined

- 文件:行号：`src/core/storage/storage-migrations.ts:246-263`
- 证据：

```ts
if (!item.starId) { const match = list.find(...); if (match) item.starId = match.starId; changed = true; }
```

- 问题与触发路径：无匹配时仍标记变更并整表写回（无意义写入）；`match.starId` 可能为 undefined 被写入。
- 建议修法：仅在确实赋值时置 changed，且 `match?.starId` 存在才赋值。

### P3-11 项目自有错误路径使用 console.error，未走 clog.error

- 文件:行号：`src/core/storage-revision.ts:147-155`
- 证据：

```ts
} catch (err) { console.error('[StorageRevision] 回调执行失败', err); }
```

- 问题与触发路径：`clog.error` 同时写页内面板与 console；此处只用 console，面板诊断看不到回调异常。不属于集成脚本的模板化跟踪例外。
- 建议修法：改为 `clog.error`（面板可见），必要时保留 console 由 clog 统一处理。

### P3-12 `getFileList` 固定跳过首个响应、过滤零字节文件、reverse 并非时间排序

- 文件:行号：`src/core/webdav.ts:178-204`
- 证据：

```ts
for (let index = 0; index < responses.length; index++) { if (index === 0) continue; ... }
if (contentLength !== '0') { items.push({...}); }
items.reverse();
```

- 问题与触发路径：假设首项恒为目录自身——不返回集合项的服务器会隐藏第一个真实文件；真实文件大小为 0（空备份）也被过滤；注释称按时间倒序，实际只是反转服务器返回顺序，备份列表展示顺序可能不符合预期。
- 建议修法：按 `DAV:iscollection`/资源类型过滤目录而非按索引；保留零字节文件；按解析后的时间字段显式排序。

### P3-13 删除与读取对文件名编码不一致

- 文件:行号：`src/core/webdav.ts:211-216,234-241`
- 证据：

```ts
deleteFile: const path = this.folderName! + '/' + encodeURI(filename);
getFileContent: const path = this.folderName! + '/' + filename;
```

- 问题与触发路径：删除编码、读取不编码；含保留字符的文件名在两处解析到不同资源（或读取失败），行为不对称。
- 建议修法：抽取统一的路径拼装函数，对最后一段统一编码。

### P3-14 目录存在性判断依赖错误文案正则解析状态码

- 文件:行号：`src/core/webdav.ts:114-125`
- 证据：

```ts
const statusMatch = String(error?.message || '').match(/请求失败 (\d+):/);
```

- 问题与触发路径：404 判定建立在 `_sendRequest` 拼出的中文错误文案上；文案调整或本地化后判定失效，目录不存在时不再走创建分支，备份直接失败。
- 建议修法：在错误对象上挂 `status` 属性（自定义错误类），按属性判断而非解析 message。

### P3-15 备份恢复逐键串行读取旧值

- 文件:行号：`src/core/storage/backup-restore.ts:26-28`
- 证据：

```ts
for (const [key] of entries) previous.set(key, await store.getItem(key));
```

- 问题与触发路径：N 个键产生 N 次串行往返，大备份恢复开始阶段明显变慢。
- 建议修法：改为 `await Promise.all(entries.map(([key]) => store.getItem(key)))`。

### P3-16 路径策略取最后一段时未剥离查询串/尾斜杠

- 文件:行号：`src/core/domain/car-num.ts:37-47`
- 证据：

```ts
const filename = raw.split('/').pop() || '';
...
const parts = filename.split(separator);
```

- 问题与触发路径：传入完整页面地址时查询串/哈希会粘在最后一段上；以尾斜杠结尾时最后一段为空串，归一化结果为空。调用方若各自预处理则口径分散。
- 建议修法：先用 URL 解析取 pathname（失败时回退字符串处理），去查询串/哈希与尾斜杠后再拆分。

### P3-17 `updateCarInfo` 无条件覆盖 names/remark

- 文件:行号：`src/core/storage/car-list-ops.ts:238-240`
- 证据：

```ts
car.names = names;
car.url = url;
car.remark = remark;
```

- 问题与触发路径：与 `saveSingleCar` 的"仅提供才更新"相反，入参省略 names/remark 时会把已有值清成 undefined。当前唯一调用方总是传全字段，暂未触发；作为公共方法契约存在隐患。
- 建议修法：与 `saveSingleCar` 对齐，仅在字段 `!== undefined` 时赋值。

### P3-18 绝对地址判断基于子串匹配

- 文件:行号：`src/core/storage/car-list-ops.ts:86-89`
- 证据：

```ts
if (!url.includes('http')) { url = window.location.origin + url; }
```

- 问题与触发路径：任何包含该子串的相对路径都会被当作绝对地址（不加前缀）；协议相对地址或非 http(s) 绝对地址会被错误加前缀。属移植逻辑，触发面小。
- 建议修法：用 `new URL(url, location.href)` 试解析或正则匹配 `^[a-z][a-z0-9+.-]*://` / `^//` 判断。

### P3-19 空列表不进入缓存，每次读取都回源

- 文件:行号：`src/core/storage/blacklist-car-list-ops.ts:20-33`
- 证据：

```ts
const cached = sm.cache_filter_actor_actress_car_list;
if (cached && cached.length > 0) { ... return cached; }
```

- 问题与触发路径：空列表（合法状态）每次调用都读一次 IndexedDB；在列表页高频调用路径上增加无谓异步读。注释明示"命中非空缓存"，属有意为之。
- 建议修法：用 `cached !== null` 判断缓存就绪，空数组也缓存。

### P3-20 备份导入锁与 car_list 写锁不互斥，导入期间的后台写入可部分覆盖恢复结果

- 文件:行号：`src/core/storage-manager.ts:349-371`
- 证据：

```ts
await withExclusiveLock('jhs-backup-import', async () => {
    await restoreBackupEntries(this.forage, data);
    ...
});
// car_list 写入使用不同的锁名 'jhs:car-list-write'
```

- 问题与触发路径：恢复整表期间若有在途的 saveCar（后台同步、自动对账）完成，其写入发生在恢复之后，会用恢复前读到的旧表覆盖 car_list，恢复结果不完整。用户手动恢复时通常页面已静止，概率低，标注为疑似。
- 建议修法：导入前先取得 car_list 写锁（按固定顺序获取两把锁避免死锁），或在导入期间设置全局写入闸门。

### P3-21 迁移重跑语义：清理未完成时按数量全等校验会永久失败；complete 后旧键再现会覆盖新库

- 文件:行号：`src/core/storage/persistent-data-migration.ts:183-202,229-239`
- 证据：

```ts
if (Object.keys(actual).length !== expectedEntries.length) { throw new Error('...记录数量不一致'); }
...
if (entries.length === 0 && previous?.phase === 'complete') { store.activate(); return ...; }
// 否则无条件重新 setMany(entries) 覆盖
```

- 问题与触发路径：上一次运行进入 cleanup-pending（个别旧键删除失败）后重跑，本库仍保留上一次已迁移的全部记录，而本轮只收集剩余旧键，数量全等校验必然失败 → 迁移永久失败、存储不激活，已迁移数据在新路径不可见。另一侧：phase=complete 但旧键再次出现时，会用旧值覆盖本库较新数据。两者都依赖低概率前置条件，标注为疑似。
- 建议修法：校验改为"期望项逐条相等 + 本库中本 namespace 无多余键"或先按本轮 sourceKeys 清理后再比对；complete 状态下发现旧键时先比较新旧再决定覆盖方向。

### P3-22 UI/UX：面向用户的 toast 混入内部字段名，正常状态用错误样式提示

- 文件:行号：`src/core/storage/car-list-ops.ts:132-134,139-141,151-152,249-251`
- 证据：

```ts
const msg = `${carNum} 已在收藏列表中`;
...
const msg = 'actionType错误, 请联系作者更正: ' + actionType;
```

- 问题与触发路径：重复收藏/重复屏蔽是用户的正常操作路径，却使用 error 样式 toast（红色、错误语感）；actionType 校验文案把内部字段名与"联系作者"直接暴露给普通用户，无法自助处理。
- 建议修法：重复状态改用 info/ok 样式与中性文案（如"已在该列表中"）；内部参数错误改为面向用户的可行动提示或仅记日志，不弹开发者文案。

---

## 维度覆盖说明

- UI/UX 维度：有发现（P2-10 超时与加载态、P3-22 提示文案/状态样式）。hover/focus/active/disabled、移动端点击目标、可访问名、label 关联、弹窗 ESC/焦点管理、破坏性确认、仅颜色表达、文本溢出、按钮层级、cursor affordance、空态/错误态、键盘可达、隐藏交互可发现性：本域文件均不含 DOM 交互面，**无发现**。
- 隐式 bug 维度：有发现（P1-1~P1-5、P2-1~P2-12、P3-1~P3-21）。监听器/Observer/定时器释放：本域只有 BroadcastChannel 与 Promise 链，未发现泄漏（`StorageRevision.destroy` 存在但本域内无调用者，属上层生命周期问题，不在本次范围）。BroadcastChannel 监听泄漏、MutationObserver 递归：**无发现**。

---

## 已读文件清单

- src/core/storage/backup-restore.ts（60 行）
- src/core/storage/blacklist-car-list-ops.ts（72 行）
- src/core/storage/blacklist-ops.ts（109 行）
- src/core/storage/cache-invalidation.ts（45 行）
- src/core/storage/car-list-ops.ts（397 行）
- src/core/storage/external-visit-ops.ts（145 行）
- src/core/storage/favorite-actress-ops.ts（226 行）
- src/core/storage/keyword-ops.ts（101 行）
- src/core/storage/persistent-data-backend.ts（139 行）
- src/core/storage/persistent-data-migration.ts（257 行）
- src/core/storage/persistent-data-store.ts（453 行）
- src/core/storage/storage-migrations.ts（325 行）
- src/core/sync/index.ts（11 行）
- src/core/sync/sync-intent-journal.ts（77 行）
- src/core/sync/sync-lock.ts（31 行）
- src/core/sync/sync-queue.ts（45 行）
- src/core/domain/car-num.ts（94 行）
- src/core/storage-manager.ts（394 行）
- src/core/storage-revision.ts（175 行）
- src/core/backup-extra-storage.ts（206 行）
- src/core/backup-crypto.ts（196 行）
- src/core/auto-backup.ts（125 行）
- src/core/webdav.ts（243 行）
- src/core/webdav-crypto.ts（43 行）

无发现文件：src/core/sync/index.ts、src/core/sync/sync-lock.ts、src/core/sync/sync-queue.ts、src/core/webdav-crypto.ts。
---

### A.2 — G2 完整报告

# G02 审计报告 — 运行时基建 + 插件系统 + 入口（23 文件）

审计日期：2026-12-04 ｜ 只读审计，未修改仓库内任何文件。
范围：src/main.tsx、src/core/ 18 个基建模块、src/plugins/ 3 个插件系统文件。
方法：Read 逐文件全文读完（不抽样）；为确认触发路径另交叉核对了
util-retry.ts / util-async.ts / esc-layer.ts / logger-panel.tsx / storage-manager.ts(getSetting) /
setting-form-load.ts(saveForm) / base-panel.tsx / toastify-js@1.12.0 源码 / vite.config.ts（这些不在审计范围内，仅作证据）。

计数：**P1 × 3 ｜ P2 × 12 ｜ P3 × 21**（共 36 条）。
每条标注「确定」或「疑似需实测」。豁免与已登记债务（集成脚本 console 跟踪、七插件 CSS 冻结色值、
字面色值令牌化债务、TSX 内联 style 惯用法等）未列入。

---

## P1（功能 bug / 严重影响使用）

### P1-1 TaskSupervisor.removeEntry 用函数源码文本匹配定时器 ID，永远匹配不到 → 注册表无限增长
- 文件:行号：src/core/task-supervisor.ts:136-141（调用点 53-56）
- 证据：
  ```ts
  const id = window.setTimeout(() => {
      this.removeEntry(id, 'timer');
      fn();
  }, ms);
  this.entries.push({ type: 'timer', cleanup: () => window.clearTimeout(id) });
  // removeEntry:
  const index = this.entries.findIndex(
      (e) => e.type === type && e.cleanup.toString().includes(String(id))
  );
  ```
- 问题与触发路径（确定）：`cleanup.toString()` 返回的是箭头函数**源码文本** `() => window.clearTimeout(id)`——
  里面是变量名 `id`，不是数值。`includes(String(id))`（如 "42"）永远为 false，`removeEntry` 恒为 no-op。
  每个自然触发的 setTimeout 条目永久滞留 `entries`。12 个资源密集型插件用 TaskSupervisor 管理
  每卡片防抖/轮询定时器，长驻列表页（加载全部 + 瀑布流 + 预加载）会累积成千上万条闭包条目，
  内存只增不减；abort() 还要遍历全部死条目。即使侥幸匹配，子串匹配也会让 id "1" 误中 "10"/"21"。
- 建议修法：CleanupEntry 增加 `id?: number` 字段，注册时写入，removeEntry 按 `e.type === type && e.id === id` 精确匹配；
  或 setTimeout 返回包装句柄对象。补一条单测：触发 N 个定时器后 entries.length 归零。

### P1-2 Logger 淘汰逻辑依赖 DOM 节点存在，面板默认折叠时日志数组无限增长（上限失效）
- 文件:行号：src/core/logger.tsx:162-173
- 证据：
  ```ts
  if (this.logs.length > this.maxLogCount) {
      const firstEntry = this.logs[0];
      if (initialized) {
          const oldEl = this.content.querySelector(...data-id="${firstEntry.id}"...);
          if (oldEl) {
              this.logs.shift();
              this.content.removeChild(oldEl);
          }
      }
  }
  ```
- 问题与触发路径（确定）：`renderLog`（logger-panel.tsx:180-196）在面板 display:none / **折叠** /
  过滤器不匹配时直接 return，不产生 DOM。而 `checkInitialCollapseState` 在无持久化状态时**默认折叠**。
  于是默认形态下每条日志都无 DOM → `oldEl` 恒为 null → 永不 shift → `this.logs` 无上限增长
  （maxLogCount=2000 形同虚设）。展开面板时 reRenderAllLogs 一次性重建全部积压条目，卡顿甚至卡死。
  同理：用户切到 error 过滤器后 base 日志不渲染，数组同样失控；document.readyState==='loading'
  期间（initialized=false）也完全不淘汰。
- 建议修法：数组淘汰与 DOM 移除解耦——超限时无条件 `this.logs.shift()`，DOM 节点存在才 removeChild；
  或改为 while 循环一次补齐到上限。

### P1-3 httpRetryCount 可被设为 0（设置界面 min=0），retry 一次都不执行且静默返回 undefined → 全部 GM 请求失效
- 文件:行号：src/core/gm-http.ts:142-165、307-310（机制在 src/core/util/util-retry.ts:14-40）
- 证据：
  ```ts
  // gm-http.ts
  const retryCount: number = await storageManager.getSetting('httpRetryCount', 3);
  const sizeResponse: GmResponse = (await utils.retry(() => ..., retryCount))!;
  if (sizeResponse.status !== 206 ...) // retryCount=0 时 sizeResponse 为 undefined → TypeError
  // util-retry.ts
  while (attempt < maxRetries) { ... }   // maxRetries=0 → 循环体不执行 → 隐式 return undefined
  ```
  设置侧证据：components/setting-panels/base-panel.tsx:102 `<SettingInput id="httpRetryCount" type="number" min="0" max="10" />`；
  setting-form-load.ts saveForm 原样存值；storage-manager.getSetting 将 "0" 归一为数字 0。
- 问题与触发路径（确定）：用户在基础配置把「重试次数」设为 0（界面明确允许 min=0）后：
  ① `gmRequest` 的 `utils.retry(fn, 0)` 不发任何请求、不抛错，直接 resolve `undefined`——
  所有 get/post/postForm 调用方拿到 undefined 当作成功响应，下游 `.xxx` 访问抛 TypeError 或静默空数据；
  ② `downloadFileInChunks` 对 undefined 取 `.status` 抛 TypeError，报错信息误导。
  retry 的契约注释写明「最终失败则抛出」，0 次路径违反契约。
- 建议修法：util-retry 用 do/while 保证至少执行一次（maxRetries 语义改为「额外重试次数」或 clamp ≥1）；
  gm-http 读取处 `Math.max(1, Number(retryCount) || 1)`；设置界面 min 改 1。三处任修其一即可止血，建议同修。

---

## P2（明显体验缺陷 / 潜在 bug）

### P2-1 gfriends：show.error 直传 Error 对象（违反字符串规则），且 Toastify 以 innerHTML 渲染
- 文件:行号：src/core/gfriends.ts:257
- 证据：`show.error(error as string);` —— error 实为 `new Error('请求头像源失败: ...')` 或 fetch 的 TypeError。
- 问题与触发路径（确定）：`as string` 只是类型断言不做转换。toast.ts 把 message 原样交给 Toastify，
  toastify-js@1.12.0 源码 L148 `divElement.innerHTML = this.options.text`——Error 对象被隐式 toString，
  若消息含 HTML（如远端响应文本拼入）会被解析注入。项目规则明确「show.error 必须传字符串，直传 Error 对象是发现」。
  触发：头像源 CDN 请求失败/返回非 JSON 时必现。
- 建议修法：`show.error('头像数据源载入失败: ' + (error instanceof Error ? error.message : String(error)))`。

### P2-2 gfriends：裸 fetch 无超时/AbortSignal，失败时全屏 loading 蒙层可能长时间锁死页面
- 文件:行号：src/core/gfriends.ts:223（配合 util-async.ts withLoading）
- 证据：`const response = await fetch(getCurrentCdnSource().json);` —— 无 timeout、无 signal；
  外层 `withLoading(() => ensureFiletreeLoaded())` 挂全屏 `.loading-container` 蒙层，finally 才 close。
- 问题与触发路径（确定机制，触发概率取决于网络）：CDN 黑洞/挂起时浏览器 fetch 默认可挂数分钟，
  期间全屏蒙层阻断一切页面操作，无取消手段。项目其余网络请求走 gmHttp（有 httpTimeout），此处是唯一裸 fetch。
- 建议修法：`AbortSignal.timeout(httpTimeout * (retryCount+1))` 或改走 gmHttp.get；蒙层提供超时兜底。

### P2-3 jsx-to-string：sanitizeUrl 可被内部空白/控制字符绕过，且只覆盖 href/src
- 文件:行号：src/core/jsx-to-string.ts:119-129、214
- 证据：
  ```ts
  const trimmed = url.trim().toLowerCase();
  if (trimmed.startsWith('javascript:') || ...) return '#';
  // 仅：const attrValue = (key === 'href' || key === 'src') ? sanitizeUrl(String(value)) : String(value);
  ```
- 问题与触发路径（确定机制，触发需数据可控）：HTML 解析器会剥离 URL 内部的 TAB/换行/回车，
  `java\tscript:alert(1)` 不以 `javascript:` 开头 → 原样放行 → 浏览器执行。`trim()` 只去首尾空白。
  另外 `action`/`formaction`/`xlink:href`/`poster` 等 URL 属性完全不在消毒范围。
  触发路径：组件把站点/远端可控字符串放进 href（如影片链接、外部站点 URL）且其中含控制字符。
- 建议修法：先 `url.replace(/[\u0000-\u0020]+/g, '')` 再判协议（或用 `new URL` 解析 protocol 白名单）；
  URL 属性集合扩到 action/formaction/xlink:href/poster/srcset 按需。

### P2-4 toast：message 未转义直达 innerHTML 汇聚点（XSS 面）
- 文件:行号：src/core/toast.ts:70-97
- 证据：`const toastOptions = { text: message, ... }; Toastify(toastOptions)`；
  toastify-js@1.12.0（与 vite.config.ts CDN 版本一致）L148 `divElement.innerHTML = this.options.text`。
- 问题与触发路径（sink 确定；具体调用方是否传入未转义动态数据需实测）：任何 `show.*(含站点标题/远端响应文本的字符串)`
  都会被当 HTML 解析。gm-http 错误路径会把 responseText/解析后的远端对象拼进错误消息，
  调用方若 `show.error('xx失败: ' + err.message)` 即把远端内容送进 innerHTML。
- 建议修法：createToast 内对 message 统一 `escapeText`（需要富文本的调用方显式走白名单 API），
  或换用 textContent 渲染的 toast 配置。与 P2-1 同根，建议一并修。

### P2-5 tooltip 仅 hover 触发：键盘用户永远看不到提示内容（键盘不可达）
- 文件:行号：src/core/tooltip.ts:143-197
- 证据：只绑定 `document mouseover/mouseout`；无 focusin/focusout，无 aria-describedby 关联。
- 问题与触发路径（确定）：data-tip 挂在按钮/链接上，Tab 聚焦不触发 tooltip；
  读屏用户也拿不到提示文本（无 aria 关联）。提示承载的功能说明对键盘/读屏用户完全缺失。
- 建议修法：补 focusin/focusout 对称逻辑（复用同一延时/清理路径），显示时给触发元素挂 aria-describedby。

### P2-6 tooltip 触发元素被移除时提示 orphan 在 body 上永不消失
- 文件:行号：src/core/tooltip.ts:179-196
- 证据：tooltip 的移除只发生在 mouseout 处理器内（`target.tooltipElement.remove()`）。
- 问题与触发路径（确定机制）：hover 一张带 data-tip 的卡片时，列表重渲染/筛选/状态同步把卡片从 DOM 移除——
  mouseout 不会再触发（元素已不在），tooltip div 滞留 body，fixed 定位悬浮在页面上，
  直到下一次恰好 hover 同一元素才可能清理（元素已销毁则永不清理）。
- 建议修法：显示前检查 `element.isConnected`；用 MutationObserver 或统一重渲染钩子清理 orphan；
  或 tooltip 显示时记录触发元素弱引用，定时/滚动时校验 isConnected。

### P2-7 main.tsx 启动 IIFE 无总兜底：runMigrations 等任一 await 抛错 → 全部插件不执行
- 文件:行号：src/main.tsx:368-433（重点 377）
- 证据：`await storageManager.runMigrations();` 无 try/catch；整个 IIFE 也无 .catch。
  对比：persistentData 迁移（378-402）有完整 try/catch 降级，runMigrations 没有。
- 问题与触发路径（确定结构）：IndexedDB 损坏/迁移抛错时 IIFE 中断，
  后续 `processPlugins()`、autoBackup、诊断菜单注册、beforeunload 销毁钩子全部跳过——
  脚本整体静默死亡，仅日志面板留一条错误，用户看到「所有功能都没了」。
- 建议修法：runMigrations 包 try/catch 降级（记录错误继续启动）；IIFE 末尾加 .catch 兜底日志。

### P2-8 viewer：空格键被劫持为「关闭图片查看器」
- 文件:行号：src/core/viewer.ts:121-131
- 证据：
  ```ts
  if (event.key === 'Escape' || event.key === ' ') {
      event.preventDefault(); event.stopPropagation(); viewer.destroy(); ...
  }
  ```
- 问题与触发路径（确定行为；属移植保留，但为真实交互缺陷）：查看大图时按空格（用户预期：滚动页面/无操作）
  直接销毁查看器。空格关闭不是任何主流图片查看器的约定，误触率高。
- 建议修法：仅保留 Escape 关闭；空格如需保留应改为切换缩放等明确语义。因涉及零偏差移植，建议与用户确认后改。

### P2-9 base-plugin.getActressPageInfo：无码判定只认繁体「無碼」，简体页面漏判
- 文件:行号：src/plugins/base-plugin.ts:184-189
- 证据：
  ```ts
  if (allName.some((part: string) => part.includes('無碼'))) { movieType = UNCENSORED; }
  if (href.includes('uncensored')) { movieType = UNCENSORED; }
  ```
- 问题与触发路径（疑似需实测）：同函数内其他字段已做多语言适配（注释明说站点支持简体/英文），
  唯独此处只匹配繁体。简体界面下演员元信息行若写「无码」且 URL 不含 uncensored（演员详情页通常不含），
  movieType 误判为 CENSORED，影响下游黑名单/分类逻辑。英文界面（Uncensored）同样漏判。
- 建议修法：`part.includes('無碼') || part.includes('无码') || /uncensored/i.test(part)`。

### P2-10 base-plugin.getActressPageInfo：allName 为空时 name 为 undefined（类型契约撒谎）
- 文件:行号：src/plugins/base-plugin.ts:158-168、204-206
- 证据：`const allName: string[] = [];` 仅在 `.actor-section-name` / meta 行存在时 push；
  返回 `name: allName[0]`，而 ActressInfo.name 声明为 `string`。
- 问题与触发路径（确定边界）：站点改版/选择器失配/语言变体导致两个选择器都空时，
  name=undefined 流向所有调用方（黑名单 URL 标题、演员信息展示等），渲染出 "undefined" 或下游抛错。
- 建议修法：`name: allName[0] ?? ''` 并在空时 clog.warn；或类型改 `string | undefined` 让调用方显式处理。

### P2-11 gm-http.postForm：键值不做 URL 编码，特殊字符破坏表单
- 文件:行号：src/core/gm-http.ts:85-90
- 证据：`bodyString = Object.entries(formData).map(([key, value]) => \`${key}=${String(value)}\`).join('&');`
- 问题与触发路径（确定）：值含 `&`、`=`、`+`、`%`、中文时服务端解析错乱
  （中文未经编码依赖 GM 默认行为，`+` 被解析为空格）。对比同文件 gmRequest 的 queryParams 用了 URLSearchParams。
  触发：任何含特殊字符的表单提交（搜索词、评价文本等）。属移植保留，但为真实功能缺陷。
- 建议修法：`new URLSearchParams(formData as Record<string,string>).toString()`（与 queryParams 路径一致）。

### P2-12 gm-http.downloadFileInChunks：200 全量响应 + Content-Range 头时按总大小切块，可能拼出损坏文件（仅告警不阻断）
- 文件:行号：src/core/gm-http.ts:166-196、228-249、268-276
- 证据：大小探测阶段 `if (contentRangeMatch && contentRangeMatch[1]) fileSize = parseInt(...)` 不校验状态码；
  分块阶段 `if (response.status === 206 || response.status === 200)` 一律接收；
  合并后 `if (blob.size !== fileSize) clog.warn(...)` 仅告警，照常 `utils.download` 保存。
- 问题与触发路径（疑似需实测，取决于服务器行为）：服务器忽略 Range 返回 200 全量体且带 Content-Range 头时，
  每个「分块」都拿到完整文件 → Blob 为 N 份全量拼接，大小校验只 warn，用户保存到大文件损坏内容。
  另外 200 分块未校验实际收到字节数等于请求区间长度。
- 建议修法：200 响应时校验 `chunkData.byteLength === 请求区间长度`，不符即 reject；
  blob.size !== fileSize 时抛错而非仅告警（或至少 toast 明确告知文件可能损坏）。

---

## P3（轻微改进 / 低概率边界）

### P3-1 gm-http：reject 非 Error 值（字符串/远端 JSON 对象）
- 文件:行号：src/core/gm-http.ts:324、342-343
- 证据：`reject('请求被重定向了,URL是:' + response.finalUrl);`、`const parsed = JSON.parse(response.responseText); reject(parsed);`
- 问题与触发路径（确定）：全局 unhandledrejection 处理器与调用方 `err.message` 取值得到 undefined，
  日志退化为 `[object Object]`；util-retry 的致命错误判定靠 String(err) 碰巧兼容。
- 建议修法：统一 `reject(new Error(...))`，远端对象放 `cause` 或附加属性。

### P3-2 gm-http：postForm/postFileFormData 写回调用方 headers 对象（副作用）
- 文件:行号：src/core/gm-http.ts:83-84、107-109
- 证据：`const requestHeaders = headers || {}; requestHeaders['Content-Type'] ||= ...`（注释声明刻意保留原引用语义）。
- 问题与触发路径（确定，低危）：调用方复用同一 headers 对象发不同请求时 Content-Type 残留。
- 建议修法：浅拷贝 `{ ...headers }`；因注释声明零偏差保留，改前与用户确认。

### P3-3 gm-http：空响应体 resolve 整个 GmResponse 对象
- 文件:行号：src/core/gm-http.ts:336
- 证据：`resolve(response.responseText || response);`
- 问题与触发路径（确定，低危）：204/空体成功响应返回的是含 status/responseHeaders 的原始响应对象，
  调用方期望 JSON/文本时拿到意外结构。
- 建议修法：空体 resolve `''` 或 null，保持返回类型可预期。

### P3-4 main.tsx：全局 error 捕获按 filename 是否含 'javdb' 过滤，沙箱脚本错误来源判定脆弱
- 文件:行号：src/main.tsx:254-259
- 证据：`if (!filename.includes('javdb')) { logger.error(...) }`
- 问题与触发路径（疑似需实测）：Tampermonkey 注入脚本的 filename 通常是扩展 URL（不含 javdb）会被记录，
  但不同 TM 版本/注入方式下 filename 可能为空串或含站点域名，过滤口径不稳定；
  站点自身错误被静默丢弃也意味着「站点脚本坏了导致本脚本连锁失败」时无诊断线索。
- 建议修法：按「是否本脚本产物」正向识别（如脚本 URL 特征），其余降级为 debug 而非丢弃。

### P3-5 main.tsx：showImageViewer 并发打开两个查看器时 overflow 锁互相覆盖
- 文件:行号：src/main.tsx:206-237 + src/core/viewer.ts:119-143
- 证据：shown 设 html/body overflow=hidden；hidden/ESC 无条件清空再 resetOverflow（只查 layer shade，不查其他 viewer）。
- 问题与触发路径（低概率）：快速连续触发两次 showImageViewer，第一个关闭时把第二个的滚动锁解掉。
- 建议修法：overflow 锁改引用计数，或 resetOverflow 同时检查 `.viewer-container` 存在性。

### P3-6 common-util.openPage：`url.includes('http')` 判定绝对地址过于宽松
- 文件:行号：src/core/common-util.ts:135
- 证据：`GM_openInTab(url.includes('http') ? url : window.location.origin + url, ...)`
- 问题与触发路径（确定，低危）：路径中恰含 "http" 的相对 URL 被当绝对地址；
  协议相对 URL `//host/path` 被拼上 origin 变成错误地址。
- 建议修法：`/^(https?:)?\/\//.test(url)` 判定。

### P3-7 common-util.openPage：重复追加 hideNav=1
- 文件:行号：src/core/common-util.ts:140-143
- 证据：`content = url.includes('?') ? \`${url}&hideNav=1\` : \`${url}?hideNav=1\`;` 不检查已含 hideNav。
- 问题与触发路径（确定，轻微）：对已带 hideNav=1 的 URL 再次 openPage 产生重复参数。
- 建议修法：先 `getUrlParam(url,'hideNav')` 判空再追加。

### P3-8 gfriends：ensureFiletreeLoaded 无在途去重，并发调用重复 fetch + 重复蒙层
- 文件:行号：src/core/gfriends.ts:205-242
- 证据：缓存判空后直接 fetch，无 in-flight Promise 复用。
- 问题与触发路径（确定，低危）：列表页多个插件同时 loadGfriends（冷缓存）→ 并发 N 份 Filetree.json 下载、
  N 个 loading 蒙层、N 条「正在载入头像数据源...」toast。
- 建议修法：模块级 `let loadingPromise` 复用在途请求。

### P3-9 gfriends：CDN 源切换后 IndexedDB 旧缓存与新 base 拼接
- 文件:行号：src/core/gfriends.ts:209-221、166
- 证据：ensureFiletreeLoaded 优先读 IDB 缓存；parseFiletree 用 `getCurrentCdnSource().base` 现拼 URL。
- 问题与触发路径（疑似需实测）：切换 CDN 源只清内存缓存（clearCache 注释要求调用方另清 IDB）；
  若调用方漏清 IDB，旧源文件树 + 新源 base 拼出的头像 URL 可能 404。
- 建议修法：IDB 缓存记录来源 index，读取时与当前源不一致即视为失效。

### P3-10 logger：log/warn/error/debug 经 setTimeout 0 异步化，页面卸载瞬间的日志丢失
- 文件:行号：src/core/logger.tsx:181-214
- 证据：四个方法均 `setTimeout(() => this.addLog(...), 0)`。
- 问题与触发路径（确定，轻微）：beforeunload/崩溃前最后几条日志可能来不及入面板；
  错误日志的 console.error 是同步的（error 方法），面板侧滞后一拍，时序诊断时注意。
- 建议修法：可接受现状；如需改，error 路径同步 addLog。

### P3-11 logger：lowZIndex/highZIndex 使用散落字面量 z-index
- 文件:行号：src/core/logger.tsx:250-261
- 证据：`this.container.style.zIndex = '12345678';` / `'999999999'`（logger.css 本身已用 var(--jhs-z-top)）。
- 问题与触发路径（确定，规则违反）：项目规则 z-index 只允许 --jhs-z-page/--jhs-z-top 两级；
  JS 内联写死字面量绕过令牌，12345678 是令牌体系外的第三档。
- 建议修法：highZIndex 读 design-tokens 计算值或共享常量；lowZIndex 的「让位层」语义定义为令牌/常量单点。

### P3-12 plugin-diagnostics：两个缓存诊断菜单的 async IIFE 无 catch
- 文件:行号：src/core/plugin-diagnostics.tsx:186-205
- 证据：`void (async () => { const snapshot = await captureCacheProbe(...); ... })();` 无 try/catch。
- 问题与触发路径（确定，低危）：storageManager 读取抛错时成为 unhandledrejection，
  用户点了菜单没有任何反馈（仅全局日志）。
- 建议修法：包 try/catch + show.error 字符串。

### P3-13 async-task-queue：cancel(key) 只取消第一个同键任务
- 文件:行号：src/core/async-task-queue.ts:125-140
- 证据：`findIndex` 命中即 splice 返回；注释承认同键不唯一。
- 问题与触发路径（确定，契约内）：同键多任务（如同番号多次预加载）时调用方以为全取消，实际只取消一个。
- 建议修法：提供 cancelAll(key) 或让 cancel 遍历全部同键条目；至少在 JSDoc 强调「只取消一个」。

### P3-14 pagination-state：loadSuccess/loadError 无阶段守卫，过期异步回调可覆盖新状态
- 文件:行号：src/core/pagination-state.ts:37-45
- 证据：`loadSuccess(hasMore)` / `loadError()` 不检查 `_phase === 'loading'` 直接赋值。
- 问题与触发路径（疑似需实测，取决于调用方）：加载途中 reset()/init() 后，旧请求回调仍会把状态打回
  idle/exhausted/error，与新页状态冲突。状态机自身无 generation 守卫。
- 建议修法：两个方法加 `if (this._phase !== 'loading') return;` 守卫（init/reset 视为换代）。

### P3-15 style-injector：fillCssPlaceholder 用字符串 replace，替换串含 `$` 模式会被解释
- 文件:行号：src/core/style-injector.ts:35-37
- 证据：`return raw.replace(marker, css);`
- 问题与触发路径（确定机制，当前未触发）：String.replace 对替换串中的 `$&`/`$'` 等做特殊解释；
  未来替换 CSS 若含 `$`（如 content 属性）会被静默改写。且只替换第一处出现。
- 建议修法：`raw.replace(marker, () => css)`。

### P3-16 toast：createToast  mutate 调用方传入的选项对象
- 文件:行号：src/core/toast.ts:46-48
- 证据：`userOptions = typeof duration == 'object' ? duration : onClick || {}; userOptions.gravity = ...`
- 问题与触发路径（确定，低危）：调用方复用同一选项对象多次调用时 gravity/position 被上次调用残留覆盖。
- 建议修法：`userOptions = { ...来源对象 }` 浅拷贝后再赋值。

### P3-17 toast：closeShow 直接 remove DOM，不触发 Toastify.reposition
- 文件:行号：src/core/toast.ts:99-101
- 证据：`toast.closeShow = () => { toast.toastElement.remove(); };`
- 问题与触发路径（确定，轻微）：多条 toast 堆叠时手动 closeShow 留下空档，其余 toast 不重排；
  内部自动消失定时器仍会晚些触发（对已移除元素操作，无害）。
- 建议修法：closeShow 内调用 Toastify.reposition()（若可用）或走官方关闭路径。

### P3-18 toast：默认 duration 1000ms，错误 toast 1 秒即逝难以读完
- 文件:行号：src/core/toast.ts:72
- 证据：`duration: 1000`（移植原值）。
- 问题与触发路径（确定，体验）：错误消息往往较长，1s 不够阅读；用户无 pause 手段（stopOnFocus 仅 hover 暂停）。
- 建议修法：error 类型默认 3000-5000ms；属移植行为变更，建议与用户确认。

### P3-19 page-context：isFc2Page 用 includes 前缀匹配，type=3 会误中 type=30/300，且依赖 type 为首个查询参数
- 文件:行号：src/core/page-context.ts:70-71
- 证据：`href.includes('advanced_search?type=3') || href.includes('advanced_search?type=100')`
- 问题与触发路径（疑似需实测）：`?type=30` 命中 `type=3` 前缀；`?foo=1&type=3` 漏判。
  当前站点是否存在此类 URL 需实测。
- 建议修法：URLSearchParams 取 type 精确比较。

### P3-20 base-plugin.parseMovieId：尾斜杠 URL 返回空串
- 文件:行号：src/plugins/base-plugin.ts:233-235
- 证据：`return url.split('/').pop()!.split(/[?#]/)[0];`
- 问题与触发路径（确定边界）：`https://host/v/abc/` → pop 得 '' → 返回空串影片 ID，
  下游以空串作键产生错误关联。非空断言掩盖了该边界。
- 建议修法：先过滤空段再取末段；空结果显式抛错或返回 null。

### P3-21 layer-wrapper：包装直接 mutate 调用方 options，复用对象会叠加 success 包装链
- 文件:行号：src/core/layer-wrapper.ts:93-108
- 证据：`const opts = options || {}; opts.closeBtn = 1; ... opts.success = function(...){ originalSuccess... }`
- 问题与触发路径（确定机制，低概率）：同一 options 对象被两次 layer.open 复用时，
  success 被层层包裹，setupEscClose 重复执行、原 success 重复调用。
- 建议修法：`const opts = { ...options }` 浅拷贝后包装。

---

## 维度覆盖声明

- UI/UX 维度：有发现（P2-5/P2-6/P2-8/P3-18 等）。
- 隐式 bug 维度：有发现（P1-1/P1-2/P1-3/P2-7 等）。
- 监听器/Observer/定时器释放：main.tsx 页面级监听（error/unhandledrejection/mousedown）与
  refreshChannel 均为页面生命周期，随卸载销毁，不构成泄漏——此子项**无发现**（TaskSupervisor 自身缺陷见 P1-1）。
- BroadcastChannel/GM 监听泄漏：refreshChannel 无本页监听器（接收方在插件侧各自建频道），
  GM_registerMenuCommand 为页面生命周期——此子项**无发现**。
- MutationObserver 递归：指定文件中无 MutationObserver 直接创建（TaskSupervisor.observe 仅封装）——**无发现**。
- 锁释放路径：escLayerGate 各分支均有 release/兜底超时（esc-layer.ts 交叉核对）——指定文件范围内**无发现**。
- 启动序列顺序依赖：libs → 全局挂载 → 页面判定 → processCss → 迁移 → processPlugins 顺序正确；
  插件构造函数抽查未见早读 pageContext——除 P2-7 的兜底缺失外**无发现**。
- 移动端点击目标 <44px / label 关联 / 破坏性操作确认 / 仅颜色表态 / 文本溢出 / 按钮层级 /
  cursor affordance / 空态错误态：指定文件为运行时基建，具体 UI 组件不在本组范围——**无发现**
  （toast 的 ✕ 关闭钮尺寸由 toastify 库 CSS 决定，未计入）。
- 设计规则（#6c757d/#999/字号/焦点环/渐变/backdrop-filter/描边）：指定文件内未出现新增违反——**无发现**
  （toast 渐变与 viewer/toast 的数字 zIndex 为移植保留的第三方库选项，见下条说明）。
- 移植保留的第三方库数字 zIndex（viewer.ts:92 `999999990`、toast.ts:68 `999999999`）：
  viewerjs/Toastify 的 JS 选项只接受数字，无法直接消费 CSS 令牌；当前取值与令牌体系层级一致
  （viewer 刻意低于 logger 一档）。建议后续抽共享数字常量单点定义，本轮不计为违反。

## 已读文件清单（23/23，全文读完）

1. src/main.tsx（434 行）
2. src/core/gm-http.ts（373 行）
3. src/core/jsx-to-string.ts（324 行）
4. src/core/common-util.ts（297 行）
5. src/core/gfriends.ts（279 行）
6. src/core/logger.tsx（263 行）
7. src/core/plugin-diagnostics.tsx（207 行）
8. src/core/async-task-queue.ts（203 行）
9. src/core/tooltip.ts（198 行）
10. src/core/viewer.ts（145 行）
11. src/core/task-supervisor.ts（143 行）
12. src/core/toast.ts（142 行）
13. src/core/page-context.ts（133 行）
14. src/core/layer-wrapper.ts（111 行）
15. src/core/feature-flags.ts（97 行）
16. src/core/pagination-state.ts（60 行）
17. src/core/style-injector.ts（55 行）
18. src/core/libs.ts（49 行）
19. src/core/loading.ts（27 行）
20. src/core/_jquery-global.ts（25 行）
21. src/plugins/base-plugin.ts（345 行）
22. src/plugins/plugin-manager.ts（212 行）
23. src/plugins/plugin-registry.ts（102 行）

交叉核对（非审计范围，仅证据）：src/core/util/util-retry.ts、src/core/util/util-async.ts、
src/core/util/esc-layer.ts、src/core/util/logger-panel.tsx、src/core/storage-manager.ts（getSetting/saveSetting）、
src/plugins/setting/setting-form-load.ts（saveForm）、src/components/setting-panels/base-panel.tsx（httpRetryCount 输入）、
node_modules/toastify-js/src/toastify.js（1.12.0，与 CDN 版本一致）、vite.config.ts（run-at/CDN 版本）。
---

### A.3 — G3 完整报告

# G03 审计报告：src/core/util/（含 site/ 子目录，27 文件）

- 审计对象：`D:\monkey-jhs-disassemble\src\core\util\` 全部 27 个文件（25 个 .ts + 2 个 .tsx，共约 2843 行），逐文件全文 Read，无抽样。
- 审计维度：① UI/UX 交互体验；② 隐式 bug。只读审计，未修改仓库内任何文件。
- 交叉查证：调用方（gm-http / setting-form-load / base-panel / video-toolbar / preview-video-plugin / dpb-review-sync / magnet-hub / actress-card-renderer / lp-filter / stf-render / lp-jump-page / translate-plugin / lp-translate / missav 三插件 / layer-wrapper / common-util / storage-manager）、tests/filter-chip-interactions.test.ts、docs/71、docs/74、相关 CSS（back-to-top-button.css / logger.css）。
- 豁免执行：集成脚本 console.* 跟踪、移植保真冻结色值/字体、已登记色彩债务、z-index 令牌规则均按任务书执行；标注「提取自/对应原 LXXXX/控制流不变」的移植保留项除非有真实功能缺陷不报（个别移植项的真实 UX 缺陷降级为 P3 并注明移植来源）。
- 判定标注：每条注明「确定」或「疑似需实测」；极低概率理论问题显式标注「理论边界，当前调用方不触发」。

计数：**P1 = 2，P2 = 7，P3 = 39，合计 48 条。**

---

## P1（功能 bug / 严重影响使用）

### P1-1｜util-retry.ts:14-40｜maxRetries ≤ 0 时静默返回 undefined 且从不执行 fn；设置面板允许 0 → 全部 GM HTTP 请求失效 / 分块下载静默损坏【确定】

证据：
```ts
export async function retry<T>(fn: () => T | Promise<T>, maxRetries: number = 3): Promise<T | undefined> {
    let attempt = 0;
    while (attempt < maxRetries) { ... }
    // 循环外无 return / throw —— maxRetries <= 0 时直接落空返回 undefined
}
```
触发路径（已逐环查证）：
1. `src/components/setting-panels/base-panel.tsx:102`：`<SettingInput id="httpRetryCount" type="number" min="0" max="10" />` —— **min="0" 明确允许用户把重试次数设为 0**。
2. `src/plugins/setting/setting-form-load.ts:204` 原样保存；`storageManager.getSetting('httpRetryCount', 3)`（storage-manager.ts:288-308）对 "0" 做 `Number("0")` → 返回 **0**（空串才走默认 3）。
3. `src/core/gm-http.ts:143/308` 取 retryCount=0 传入 `utils.retry(fn, 0)` → while 条件 `0 < 0` 为假 → **fn 一次都不执行**，返回 undefined。
4. 后果 A（gm-http.ts:165）：`(await utils.retry(...))!` 非空断言掩盖 undefined → `sizeResponse.status` 抛 TypeError，大文件下载（WebDAV/Git 备份大文件读取）直接崩溃。
5. 后果 B（gm-http.ts:214-268 分块下载）：每块 `await utils.retry(...)` 返回 undefined 后照样 `promises.push(Promise.resolve())` → 「所有分块下载完成」→ `new Blob(chunks)`（稀疏数组元素 undefined 被 Blob 构造转为字符串 "undefined"）→ 仅 `clog.warn` 大小不匹配（面板日志，用户不可见）→ `utils.download` **把内容为 "undefinedundefined..." 的损坏文件当成功下载交给用户**。
6. 后果 C（gm-http.ts:310）：`return await utils.retry(...)` → 所有 gmHttp.get/post 调用方拿到 undefined 而非响应或错误。

问题本质：工具函数对非法 maxRetries 无入口校验，循环落空路径静默返回 undefined（返回类型 `T | undefined` 把缺陷合法化），与调用方的非空断言叠加成数据损坏。
建议修法：retry 入口 `const max = Math.max(1, Math.floor(Number(maxRetries) || 1))`（或 maxRetries < 1 时抛 RangeError）；删除循环落空路径，保证「要么返回 fn 结果要么抛错」，返回类型收窄为 `Promise<T>`；同时 base-panel 的 min 改 1（调用方整改属范围外建议）。

### P1-2｜util-dom.ts:108-133｜rightClick 无去重/无卸载，每次预览打开都向 document.body 叠加永久监听 → 一次右键弹出 N 个屏蔽确认框【确定】

证据：
```ts
export function rightClick(container, targetSelector, handler): void {
    ...
    (el as HTMLElement).addEventListener('contextmenu', (event) => { ... handler(event, target); });
    // 无返回卸载函数、无幂等去重；container 无效时回退 document.body 全局委托
}
```
触发路径（已查证）：
1. `src/plugins/preview-video/video-toolbar.tsx:135`：`utils.rightClick(document.body, '#speed-btn', (event) => ...filterOne(event))` 位于 `buildVideoToolbar` 内。
2. `src/plugins/preview-video-plugin.tsx:135-140`：每次点击 `.preview-video-container` 打开 fancybox 预览 → loopDetector 命中 → `handleVideo()` → `buildVideoToolbar(this)` —— **每打开一次预览就新增一个 body 级 contextmenu 监听，永不移除**（rightClick 返回 void，TaskSupervisor 无法追踪；插件 destroy 也无从清理）。
3. 打开过 N 次预览后，右键 `#speed-btn` → handler 被调 N 次 → `filterOne`（detail-page-button-plugin.tsx:456-461）每次 `utils.q(event, '是否屏蔽...?')` → **同一次右键叠出 N 个屏蔽确认弹窗**；逐个确认会重复执行 saveCar/后台推送。快速双击预览容器还会触发两个 loopDetector 同帧命中，单次打开即重复绑定/重复工具栏。

建议修法：rightClick 返回卸载函数并支持幂等（同 container+selector+handler 去重，或 WeakMap 记录已绑定）；video-toolbar 改为把 contextmenu 绑在每次新建的 `$toolbar`/`#speed-btn` 元素上（随元素销毁），或先 off 再 on。

---

## P2（明显体验缺陷 / 潜在 bug）

### P2-1｜util-popup.ts:21-33｜q() 确认框按鼠标定位无视口钳制，边缘触发时弹窗部分移出屏幕【确定】

证据：
```ts
if (event) { left = event.clientX - 130; top = event.clientY - 120; }
...
layer.confirm(content, { offset: [String(top), String(left)], ... shade: 0, ... })
```
触发路径：q() 被 15+ 处破坏性操作确认消费（屏蔽/移除/清空，如 detail-page-button-plugin.tsx:461、history-plugin.tsx:239/316、blacklist-add.tsx:62）。在视口顶部 120px 内或左侧 130px 内右键/点击卡片菜单（列表首行卡片很常见）→ top/left 为负 → 确认框标题与「确定/取消」按钮被裁到视口外，用户够不到按钮；shade:0 非模态下其余页面仍可点，确认框悬在边缘易被忽略。移动端（clientX 小）同样触发。
建议修法：`left = Math.max(8, Math.min(event.clientX - 130, window.innerWidth - 268))`、top 同理按弹窗实际高度钳制；或直接用 layer 的 offset 自动居中兜底。

### P2-2｜util-clipboard.ts:11-16｜复制失败仅写面板日志，用户无任何可见反馈；返回 void 使调用方无法给出真实结果【确定】

证据：
```ts
navigator.clipboard.writeText(text)
    .then(() => show.info(`${label}已复制到剪切板, ${text}`))
    .catch((err) => clog.error('复制失败: ', err));
```
触发路径：magnet-hub-plugin.tsx:243-251 在 `navigator.clipboard.writeText` 失败（文档失焦/权限拒绝，GM 菜单或 await 之后触发时常见 NotAllowedError）时回退 `utils.copyToClipboard('磁链', magnet)` 并**无条件 `showCopied()` 显示「已复制」**——回退若再失败，错误只进 clog 面板（默认隐藏），用户看到假成功。失败态对用户完全不可见，且函数无返回值/无 Promise，调用方想正确反馈也做不到。
建议修法：改为 `async function copyToClipboard(...): Promise<boolean>`，失败时 `show.error('复制失败: ' + (err instanceof Error ? err.message : String(err)))`（遵守 §9.3 字符串规则）并返回 false；成功 toast 可选。调用方据返回值决定「已复制」提示。

### P2-3｜esc-layer.ts:232｜ESC 走 layer.close 绕过 cancel 回调，「关闭/ESC/遮罩均视为取消」契约对 ESC 不成立，冲突弹窗 Promise 永不 settle【确定（机制）；用户可见影响当前有限】

证据：
```ts
// esc-layer.ts:232
layer.close(layerIdx);
```
layer.js 的 `cancel` 回调只在关闭钮/遮罩点击时触发，`layer.close(index)` 不调用 cancel；`src/core/layer-wrapper.ts:68-74` 的 close 包装也只做 removeFromEscStack + originalClose + resetOverflow，不补调 cancel。
触发路径：`src/plugins/detail-page-button/dpb-review-sync.tsx:236-262` 冲突选择弹窗注释明言「关闭/ESC/遮罩均视为取消」，用 `cancel: () => settle(null)` 兜底 resolve。用户按 ESC → esc-layer 直接 `layer.close` → cancel 不执行 → `confirmReviewConflict` 返回的 Promise **永久 pending**（无 end 回调、无超时）。当前唯一调用 `autoSyncReviewState` 经 `.then()` 发射后不管（dpb-review-sync.tsx:79），故暂无可见卡死；但该函数是 async 公共出口，任何后续在 rating-locks 按 videoId 锁内 await 它的改动都会变成锁永不释放。X 按钮与遮罩关闭路径正常，仅 ESC 破约。
建议修法：esc-layer 关闭前读取该层配置并补调 cancel（layer 内部可经 `$('#layui-layer'+idx)` 关联的 options，或在 layer-wrapper 的 close 包装中统一补调 cancel 并保证幂等），或约定所有需取消语义的弹层改用 `end` 回调（layer.close 会触发 end）。

### P2-4｜esc-layer.ts:109-135｜焦点位于 iframe 弹层内部时按 ESC 无响应：iframe handler 只查本 frame 弹层，无向父页兜底【疑似需实测】

证据：
```ts
const topEl = getTopLayerEl();   // 只查当前 document 的 .layui-layer[times]
if (!topEl) { escLayerGate.release(); return; }
```
触发路径：type=2 iframe 弹层（如详情 iframe 弹层）打开后用户点击 iframe 内容 → 焦点进入 iframe document。物理 ESC 的 keydown 只在 iframe document 内传播（键盘事件不跨 frame 冒泡），父页捕获 handler 收不到；iframe 内 handler 的 `getTopLayerEl()` 查的是 iframe 自己的 document，无弹层 → release + return，**谁都不关弹层**。文件头注释（L30-31）「iframe 内若无自身弹层则 release()，父 handler 接力关父弹层」只对父页主动 dispatch 的合成事件成立，对焦点在 iframe 内的物理按键不成立。
建议修法：`_handleGlobalEscKey` 在本 frame 无弹层且 `window.parent !== window`（同源）时，向上查父 document 的顶层弹层并代关（或向父 document dispatch 合成 ESC，复用现有 gate 协议）。需真实浏览器验证焦点路径后实施。

### P2-5｜util-sort.ts:56-74｜多键排序比较器遇 null 提前 return，跳过后续排序键，次级排序失效【确定（逻辑）；当前唯一调用方不触发，潜在】

证据：
```ts
if (aIsNull && bIsNull) { return 0; }      // 直接结束整个比较器
if (aIsNull) { ... return 1 / -1; }        // 同样不再看后续 config
if (bIsNull) { ... return 1 / -1; }
```
触发路径：`genericSort(data, [key1, key2, ...])` 契约是多键逐级 tie-break。当两条记录 key1 同为 null 时 `return 0` 使 key2 永远不参与比较——「主键为空按次键排」的合理预期被破坏。当前唯一调用方 actress-card-renderer.tsx:73 的 key1 为 `newVideoList?.length ?? 0`（永不为 null）故未触发；key2 `lastPublishTime` 可空但已是末键。任何新增「可空主键 + 次键」的调用即触发。另 null 分支不受 order:'desc' 影响（null 端固定），与 asc/desc 语义是否一致未定义。
建议修法：双 null 改 `continue`（进入下一 config）；单 null 按 nullsFirst 决定 ±1 后也应 continue 到下一键或明确文档化「null 即终局」；循环结束 return 0。

### P2-6｜site/missav-paths.ts:22-27｜isVideoDetailPath 把带连字符的分类页误判为详情页，三个插件在这些页面静默放弃列表功能【疑似需实测（站点分类 slug 形态）】

证据：
```ts
if (path.includes('/search/')) return false;
const last = path.split('/').filter(Boolean).pop() || '';
return /^[a-z0-9]+(?:-[a-z0-9]+)+$/i.test(last);
```
触发路径：MissAV 分类页 slug 含连字符（如 `/cn/chinese-subtitle`、`/cn/uncensored-leak`）时末段命中正则 → 判为详情页。三个消费方全部以 `isVideoPage() || isVideoDetailPath(...)` 作早退：
- missav-status-filter-plugin.ts:85 → 分类页**不渲染状态筛选栏**；
- missav-auto-page-plugin.ts:78 → 分类页**不启用瀑布流自动翻页**；
- missav-status-tag-plugin.ts:280 → 分类页误走详情页分支。
文件头注释自认「URL 版泛化更宽（只看末段形态）」，但后果是真实列表页功能缺失且无任何提示。
建议修法：增加已知分类 slug 排除表（chinese-subtitle/uncensored-leak 等，实测补全），或要求倒数第二段为语言前缀/镜像段之外再校验番号形态（如至少一段含数字），或与 DOM 判定（卡片列表存在）联合裁决。

### P2-7｜site/filter-chips.ts:240-262（交互契约）｜右键排除 / 双击单选 / 空白双击清空全部为隐藏交互，UI 无任何可发现性提示【确定】

证据：contextmenu 切换排除、350ms 窗右键双击单选、容器空白 dblclick 清空均已实现；但全 `src/` grep「右键」仅命中代码注释（filter-chips.ts / osp-filter-bar.ts / stgf-ui.ts 等），**没有任何用户可见的 tooltip、title、图例或说明文案**；芯片组件亦无 data-tip 提示（已查 components/）。
触发路径：新用户左键芯片只会得到「包含」，排除/单选/全清三个高价值操作完全靠猜或读文档；右键还会被部分用户理解为「打开浏览器菜单」（已被 preventDefault 拦截，行为与预期不符且无解释）。
建议修法：在筛选栏标题或芯片 title/data-tip 中加简短提示（如「左键包含 · 右键排除 · 双击单选 · 空白双击清空」），或首次使用时一次性 toast 引导；至少给芯片加 title 说明三态。

---

## P3（轻微改进 / 理论边界）

### P3-1｜util-dom.ts:92-99｜loopDetector：checkFn 抛错时超时分支永不可达 → 20ms 间隔永久报错 + 定时器滞留【潜在；当前 7 处调用方 checkFn 均为 jQuery length 判断，不触发】
证据：`if (checkFn()) { finish(true); } else if (elapsed >= timeoutMs) { finish(callOnTimeout); }` —— checkFn 抛异常时两个分支都不执行，异常冲出 setInterval 回调，interval 不被 clear，每 20ms 重复抛错直到页面销毁（CommonUtil 为全局单例，无 destroy 清理 intervalContainer）。
建议：checkFn 包 try/catch，抛错按失败计数或直接 finish(false) + clog.error。

### P3-2｜util-dom.ts:152-158｜isHidden(null/undefined) 在 `el.jquery` 处先抛 TypeError，`!node` 兜底形同虚设【理论边界；现有调用方均传 jQuery 对象或已判空】
证据：`const node = el.jquery ? el[0] : el;` 先于 `!node` 访问属性。preview-video-plugin.tsx:117 已 `!videoEl ||` 短路、osp-probe 传 jQuery，均安全。
建议：首行 `if (!el) return true;`。

### P3-3｜util-dom.ts:45-64｜smoothScrollToTop 不可被用户输入打断；后台标签页 rAF 暂停致 Promise 长期 pending；无卸载途径
证据：rAF 循环只按 elapsed 推进，无 wheel/touchstart 取消；`duration` 内切后台则动画冻结，await 方挂起。
建议：监听一次 wheel/touchstart/keydown 提前 resolve；或改用原生 `scrollTo({behavior:'smooth'})`。

### P3-4｜util-sort.ts:27-38｜coerceDate 把数字字符串强转 Date，V8 下 "10"→2001-10-01、"13"→公元 13 年，数字串排序错乱【潜在；当前调用方键为 number 函数与日期串，不触发】
证据：`if (typeof value === 'string') { const parsed = new Date(value); if (!isNaN(...)) return parsed; }` 无格式白名单。"9" vs "13" 会得到 9 月 > 公元 13 年的错误序。
建议：仅对 ISO/站点日期形态（如 /^\d{4}-\d{2}-\d{2}/）做 Date 强转，纯数字串保留字符串或转 number 比较。

### P3-5｜util-sort.ts:16,61-73｜nullsFirst=true 实际把 null 排最后，参数名与行为相反（移植保留原控制流）
证据：`if (aIsNull) { if (nullsFirst) return 1; ... }` return 1 → A 在后 → nulls last。注释自认「保留原控制流」。
建议：不改行为（零偏差），改名 `nullsLast` 或补注释澄清，避免新调用方按字面义传参。

### P3-6｜util-url.ts:37-47｜getUrlParam 不剥离 hash：'...?page=2#x' 取到 '2#x'，Number 化后 NaN 污染下游
证据：`const query = url.split('?')[1];` 未去 `#` 段。lp-jump-page.tsx:23 `Number(currentPage)+1` 会得 NaN（currentHref 为完整 location.href，constants/site.ts:10）。JavDB 列表 URL 通常无 hash，故为边界。
建议：`url.split('#')[0].split('?')[1]`。

### P3-7｜util-url.ts:46｜decodeURIComponent 对畸形 % 序列抛 URIError，未捕获
证据：`value = decodeURIComponent(match[1].replace(/\+/g, ' '));` 如 `?q=100%` 直接抛错冲垮调用方（ap-fetch / blacklist-scraper / lp-jump-page）。
建议：try/catch 回退原始串。

### P3-8｜util-date.ts:18｜getNowStr(timestamp=0) 被 falsy 判断吞掉，格式化的是当前时间而非 epoch
证据：`const date = timestamp ? new Date(timestamp) : new Date();`
建议：`timestamp != null ? new Date(timestamp) : new Date()`（NaN 可另校验）。

### P3-9｜util-date.ts:36-48｜formatDate 校验不对称：字符串分支查 isNaN，Date 分支不查，Invalid Date 输出 "NaN-NaN-NaN NaN:NaN:NaN"
证据：`if (input instanceof Date) { date = input; }` 后直接取 getFullYear。
建议：Date 分支同样 `isNaN(date.getTime())` 抛错。

### P3-10｜util-misc.ts:58-70｜deepFreeze 遇循环引用无限递归栈溢出【理论边界；现有调用方先 copyObj（JSON 往返无环），不触发】
证据：先递归子对象后 `Object.freeze(obj)`，环上对象在冻结前被再次进入；`Object.isFrozen` 挡不住未冻结的环。
建议：加 WeakSet _seen 防环（或文档明示仅接受无环数据）。

### P3-11｜util-misc.ts:77-88｜reBuildSignature 的 localStorage 读写无容错，配额/隐私模式抛错会中断评价签名链路
证据：`localStorage.getItem/setItem` 裸调用；该函数供评价提交签名使用。
建议：try/catch 降级为每次现算签名（不落缓存）。

### P3-12｜util-download.ts:53-60｜data:URL 分支假定 base64 且含逗号：畸形输入 atob 抛错未捕获；非 base64 data:URL 被错误解码【潜在；现有 5 处调用方均传 Blob/ArrayBuffer/文本，不触发】
证据：`const raw = atob(data.split(',')[1]);` 无逗号 → atob(undefined) 抛 InvalidCharacterError，且此前已 toast「开始请求下载...」，用户只见开始不见结果也不见错误。
建议：校验 `data:` 头含 `;base64,`，否则按 decodeURIComponent 文本处理；整体 try/catch + show.error。

### P3-13｜util-download.ts:70-73｜100ms 后 removeChild/revoke：anchor 若已被外部 DOM 重建移除则 removeChild 抛 NotFoundError；大 blob 慢环境下 100ms revoke 偏激进
证据：`setTimeout(() => { document.body.removeChild(anchor); URL.revokeObjectURL(url); }, 100);`
建议：`anchor.remove()`（幂等）；revoke 延至 1s 或监听下载开始。

### P3-14｜util-download.ts:43｜下载只有「开始请求下载...」toast，无完成/失败反馈
证据：`show.info('开始请求下载...');` 之后无任何成功/失败提示（失败路径见 P3-12）。
建议：触发 click 后补「已触发下载」提示，异常时 show.error。

### P3-15｜util-popup.ts:37｜q() 硬编码 zIndex: 999999991，非令牌派生字面量（移植自原 q）
证据：`zIndex: 999999991`。设计规则只认 --jhs-z-page(9999)/--jhs-z-top(999999999)；该值介于两者之间且为散落字面量。JS 侧无法直接读 CSS 变量，但可从统一常量派生。
建议：抽共享常量（如 Z_TOP - 8）并注释与令牌的关系；属移植保留，低优先。

### P3-16｜util-popup.ts:81-98｜closePage 移除父页「最后一个」.layui-layer，多层并存时可能删错层；无条件恢复父页 overflow:auto（移植保留）
证据：`matches[matches.length - 1]` 按 DOM 序取最后，若 iframe 弹层之上又开了别的层（图片查看器等），删掉的是别人的层；`parent.document.documentElement.style.overflow = 'auto'` 不管是否仍有模态。
建议：按 iframe 自身对应的 layer 索引精确移除（parent.layer 可经 times 属性定位）；overflow 恢复交给 layer-wrapper 的 resetOverflowByShadeCount。

### P3-17｜util-status-tag.tsx:129-150｜injectStatusTag 用 `.find('.tags')` 命中多个槽位时 jQuery 会向每个槽位克隆追加 → 标签重复【疑似需实测】
证据：`const tagsEl = $item.find('.tags'); if (tagsEl.length) { tagsEl.append(tagHtml); }` —— 卡片同时存在原生 `.tags.has-addons` 与兜底 `.jhs-status-tags`（L147 创建，也匹配 '.tags'）时，一次注入两处各得一份。推荐卡片晚填原生标签槽的场景可构造此共存。现有调用方注入前清 `.status-tag`，但清不掉「一次 append 到两个容器」的重复。
建议：`tagsEl.first().append(tagHtml)`，或选择器排除 `.jhs-status-tags` 后优先原生槽。

### P3-18｜util-status-tag.tsx:145-149｜兜底容器 .jhs-status-tags 在状态清空后残留为空壳
证据：调用方（lp-filter.tsx:56、stf-render.ts:92）只 `.status-tag.remove()`；无原生槽的卡片被清状态后留下空 `.tags.has-addons.jhs-status-tags`，可能渲染出空隙/边距。
建议：清理时若容器内无 .status-tag 则连容器一并移除（可在 injectStatusTag 同文件提供清理辅助）。

### P3-19｜util-status-tag.tsx:91-93｜getStatusTagPositionStyle 注释称默认 rightTop，代码对非 'rightTop'（含 undefined）一律 leftTop
证据：`return tagPosition === 'rightTop' ? 'right: 0; top:5px;' : 'left: 0; top:5px;';` 现有调用方均显式 `|| 'rightTop'` 兜底，未触发。
建议：改 `tagPosition === 'leftTop' ? left : right` 使默认与注释一致。

### P3-20｜tabulator-factory.ts:36｜responsiveLayoutCollapse: true 不是 Tabulator 配置项（死键）；virtualDom 与 responsiveLayout:'collapse' 的兼容性存疑【疑似需实测】
证据：`virtualDom: true, responsiveLayout: 'collapse', responsiveLayoutCollapse: true` —— Tabulator 无 responsiveLayoutCollapse 选项，未知键被忽略；collapse 模式与虚拟 DOM 同用在部分版本有已知限制。
建议：删除死键；实测三个消费插件（dpb-subtitle/history/blacklist）窄屏折叠列是否正常。

### P3-21｜util-fetch-html.ts:22-36｜fetchJavdbPageHtml 不支持 AbortSignal，插件 destroy 后请求与重试仍继续
证据：`fetch(url, { ... })` 无 signal 参数；重试退避最长 400+800ms 亦不可中断。TaskSupervisor 体系下其他网络工具（util-simple-lists/util-translate）均有 AbortController。
建议：增加可选 `signal?: AbortSignal` 透传 fetch 并在退避 sleep 中监听 abort。

### P3-22｜site/missav-paths.ts:81-86｜buildMissavSavedUrl 丢弃当前路径的镜像前缀（/dm539 等），镜像会话下构造的收藏页 URL 可能不可达【疑似需实测】
证据：`segments.find(seg => LANG.test(seg))` 只取语言段，`return base + '/' + lang + '/saved'`；而 isMissavSavedPage 明确兼容 `/dm123/cn/saved`，说明镜像前缀真实存在。用户经镜像前缀访问时，同步按钮打开无前缀 URL 可能跳转失败。
建议：保留 pathname 中语言段之前的前缀段（如 `/dm539`）拼入目标 URL。

### P3-23｜broadcast.ts:174-199｜GM_addValueChangeListener 注册后永不卸载：signal abort 只静默回调，监听器本体常驻【潜在；当前唯一调用方 dpb-want-watched 为页面级一次性且未传 signal】
证据：`if (signal?.aborted) return;` 仅挡回调；注释自认 GM_removeValueChangeListener 未声明。若未来任何插件在可重入流程（handle 重跑/浮层反复开合）中带 signal 订阅，每次都会新增一个 TM 监听器。
建议：globals 声明 GM_removeValueChangeListener 并在 abort 时卸载；或文档强制「仅页面级一次性订阅」。

### P3-24｜esc-layer.ts:194-201｜合成 KeyboardEvent 的 keyCode/which 初始化属性被浏览器忽略（死属性）
证据：`new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, which: 27, ... })` —— KeyboardEventInit 不含 keyCode/which，构造结果两值为 0；当前靠 `key === 'Escape'` 分支生效，无功能影响。
建议：删除死属性，注释说明依赖 key 判定。

### P3-25｜esc-layer.ts:203-207｜注释写「800ms 兜底释放」，代码实为 100ms；注释与实现漂移
证据：`// 若 iframe handler 也没关到东西，800ms 后 ... window.setTimeout(() => escLayerGate.release(), 100);`
建议：统一注释与数值，并说明 100ms 与内层 800ms 兜底并存时的解锁时序。

### P3-26｜esc-layer.ts:184-217｜hasInnerLayer 分支未 preventDefault/stopImmediatePropagation，父页其他 ESC 监听者仍会收到原始按键【疑似需实测】
证据：该分支 dispatch 合成事件后直接 return，原始 event 继续传播；若父页存在其他 ESC 消费者（站点脚本/fancybox 等）可能同键再关一层，破坏「一次按键只关一层」。
建议：dispatch 前对原始 event 做 preventDefault + stopImmediatePropagation。

### P3-27｜esc-layer.ts:264-287｜iframe 的 data-esc-bound='yes' 与 once load 监听在 iframe 二次导航后失效，新 document 无 ESC 绑定【疑似需实测】
证据：`iframeEl.addEventListener('load', bindIframe, { once: true })` + 属性标记永久；layer iframe 内若发生同源导航（链接跳转），新文档不再绑定。
建议：load 监听不用 once，每次 load 重绑（bindIframe 内已先 remove 再 add，幂等）；去掉或导航时重置 data-esc-bound。

### P3-28｜site/filter-chips.ts:266-283｜键盘仅覆盖「包含」切换，排除/单选/全清键盘不可达（doc/71 契约即如此，无障碍缺口）
证据：keydown/keyup 只实现 Enter/Space → toggleLeft；排除依赖 contextmenu（鼠标/触摸长按无映射），单选依赖 dblclick。tests/filter-chip-interactions.test.ts:366-383 也只钉包含态。
建议：为芯片增加键盘排除路径（如 Shift+Enter 或 'e' 键）与 aria-keyshortcuts 提示；属契约扩展，需与 doc/71 同步。

### P3-29｜site/filter-chips.ts:233-238｜dblclick 的 `event.button === 2 ? 'exclude' : 'include'` 为死分支
证据：浏览器只对主键派发 dblclick，右键双击已由 contextmenu 350ms 窗处理；button===2 的 dblclick 不会出现。
建议：删除三目，直接 applySolo(chip, 'include')，注释指明右键双击走 contextmenu。

### P3-30｜site/filter-chips.ts:227-238｜左键双击一次触发 3 次 onChange（click→include、click→none、dblclick→solo），中间态引发列表闪烁与重复全量筛选
证据：click 与 dblclick 各自 emitChange；大列表四栏交集下每次 onChange 都是全量显隐裁决。
建议：click 侧用 ~250ms 微延迟合并双击（或 dblclick 时回滚前两次 onChange 的副作用），至少文档化中间态由调用方防抖。

### P3-31｜back-to-top.ts:32-36｜回到顶部按钮为 div，无 role/tabindex，键盘不可达（移植自 list-waterfall；CSS 44×44 达标、cursor/hover 齐全）
证据：`const btn = document.createElement('div'); btn.title = '回到顶部';` 无 role='button'、无 tabindex、无 keydown。
建议：改 button 或补 role+tabindex+Enter/Space；title 已有，可再加 aria-label。

### P3-32｜back-to-top.ts:23-51｜创建时不评估当前滚动位置：浏览器恢复滚动位置的刷新场景下按钮保持隐藏直到用户首次滚动
证据：显隐只在 scroll 事件回调里判定；创建后无初始检查。
建议：绑定后立即执行一次 onScroll 判定。

### P3-33｜logger-panel.tsx:44-46,83-91｜折叠开关与过滤器按钮为 div，无键盘可达性；折叠开关 40×30px 小于 44px 移动点击目标（移植自原 Logger）
证据：`logger.toggleBtn = document.createElement('div')`、`filterBtn = document.createElement('div')` + click；logger.css:13-16 width:40px;height:30px。
建议：改 button/补 role+tabindex；触摸目标至少 44px（可用 padding 扩大命中区）。

### P3-34｜logger-panel.tsx:56-58｜最大化按钮 textContent 为空，图标全靠 CSS ::before '⇱'/'⇲'，无可访问名/ title
证据：`logger.maximizeBtn.textContent = '';` logger.css:115-121 content:'⇱'。屏幕阅读器只得无意义符号或空名。
建议：加 aria-label（「最大化日志面板」/「还原日志面板」随状态切换）与 title。

### P3-35｜util-translate.ts:41｜`(await response.json()).translation` 无结构校验：非官方接口返回变形时把 undefined 当译文渲染并写缓存【疑似需实测（接口变形才触发）】
证据：`return (await response.json()).translation;` translate-plugin.tsx:84-92 直接 `.html(translatedText)` 且 `cache[carNum] = translatedText`；lp-translate.ts:46-53 同样直接替换标题。200 + 意外 body → 页面显示 "undefined"。
建议：校验 `typeof json.translation === 'string' && json.translation` 否则抛错，走既有失败 UI。

### P3-36｜site/selectors.ts:86｜detailCarNumCopy 保留单语言 title 选择器 'a[title="複製番號"]'，与注册表自身的多语言原则相悖（当前无调用方，属陷阱条目）
证据：L345-348 注释明言 title= 属性随语言变化；base-plugin.ts:125 已注明该选择器仅繁体存在并改用 detailMetaClipboard。注册表仍保留旧条目，未来调用方易踩坑。
建议：删除该键或标注 @deprecated 指向 detailMetaClipboard。

### P3-37｜site/selectors.ts:283｜userListLoader '.jdb-wf-loader' 是项目注入类，违反本模块「只收站点原生 DOM」的范围声明
证据：模块头 L12-13「不收项目自有 UI（.jhs-*…）」；'.jdb-wf-loader' 为 list-waterfall 注入的加载态类。
建议：移出注册表（归插件自有常量），或在模块头注明例外及理由。

### P3-38｜util-clipboard.ts:14｜成功 toast 回显完整待复制文本：磁链等长文本使 toast 超长
证据：`show.info(`${label}已复制到剪切板, ${text}`)`；magnet-hub 传入完整 magnet（可达上百字符）。
建议：toast 只显示 label + 截断文本（如前 24 字符 + …）。

### P3-39｜util-retry.ts:14-40｜重试无退避间隔，失败后立即连发（移植保留原 retry；与 P1-1 的入口校验一并修）
证据：catch 后直接下一轮 while，无 sleep。对 429/瞬时网络错误，立即重试成功率低且加重服务端负担。
建议：属零偏差移植项，仅建议：加 200-400ms 线性退避（需与原始行为偏差评估后再动）。

---

## 无发现文件（显式声明）

以下文件全文读完，两维度均**无发现**（含已核查的边界）：

- `src/core/util/util-async.ts` —— withLoading finally 关闭蒙层，嵌套/同步抛错路径均正确。无发现。
- `src/core/util/site/actress-links.ts` —— 新旧选择器回退与空集合处理正确。无发现。
- `src/core/util/site/csrf.ts` —— meta/表单兜底口径统一，空串 falsy 语义一致。无发现。
- `src/core/util/site/filter-scope.ts` —— :not 复杂选择器现代 Chrome 支持；隐藏标记交集与 scope 隔离正确。无发现。
- `src/core/util/site/list-mount.ts` —— 挂载链/优先级入栈/栈容器幂等正确；`.jhs-filter-stack` 全 src 仅主栈使用（浮层走独立 scope.mount），ensureFilterStack 取首个不会串栈。无发现。
- `src/core/util/util-simple-lists.ts` —— 超时 AbortController 在 finally 清理；三处调用方均传绝对 URL（url.href），new URL 基址合法；下一页 origin/path 白名单校验正确。无发现。
- `src/core/util/util-cookie.ts` —— 全 src 无调用方（死代码）；maxAge=0 不删 cookie 的边界无触发路径，按纪律不报。无发现。

另核查后不报的项（纪律说明）：util-dom.importResource 的 'css' 子串启发式与 util-url.isUrl 的 javascript:  scheme 放行均**无调用方**，无触发路径；util-dom.insertStyle 的 '<style>' 探测、util-url 正则 param 未转义（调用方全为字面量）、util-misc.simpleId 只去首个连字符（注释明示、移植保留）、logger 面板 'JHS V3.3.2' 硬编码标题（移植保留）、logger 字面色值与 4px 左边框（移植 + 已登记色彩债务）、util-status-tag 字面色值（原 Te 移植 + 已登记债务）、broadcast 无 senderId/跨通道不去重（注释明示原始语义）、util-fetch-html 网络错误不重试（注释明示仅覆盖 429/502/503/504）、esc-layer getTopLayerEl 的 z-index NaN 回退（layer 恒设数值 z-index）——均按豁免/纪律不报。

## 维度覆盖声明

- UI/UX 维度：有发现（P2-1/P2-2/P2-7、P3-14/P3-28/P3-31~P3-34/P3-38 等）。
- 隐式 bug 维度：有发现（P1-1/P1-2、P2-3~P2-6、P3 多条）。
- 两维度均非空，无需「无发现」占位；无发现文件已逐一列明。

---

## 已读文件清单（27/27，全文 Read）

1. src/core/util/back-to-top.ts（65 行）
2. src/core/util/broadcast.ts（200 行）
3. src/core/util/esc-layer.ts（288 行）
4. src/core/util/logger-panel.tsx（277 行）
5. src/core/util/site/actress-links.ts（59 行）
6. src/core/util/site/csrf.ts（37 行）
7. src/core/util/site/filter-chips.ts（327 行）
8. src/core/util/site/filter-scope.ts（54 行）
9. src/core/util/site/list-mount.ts（128 行）
10. src/core/util/site/missav-paths.ts（85 行）
11. src/core/util/site/selectors.ts（419 行）
12. src/core/util/tabulator-factory.ts（49 行）
13. src/core/util/util-async.ts（20 行）
14. src/core/util/util-clipboard.ts（16 行）
15. src/core/util/util-cookie.ts（50 行）
16. src/core/util/util-date.ts（85 行）
17. src/core/util/util-dom.ts（159 行）
18. src/core/util/util-download.ts（74 行）
19. src/core/util/util-fetch-html.ts（52 行）
20. src/core/util/util-misc.ts（124 行）
21. src/core/util/util-popup.ts（98 行）
22. src/core/util/util-retry.ts（40 行）
23. src/core/util/util-simple-lists.ts（58 行）
24. src/core/util/util-sort.ts（92 行）
25. src/core/util/util-status-tag.tsx（151 行）
26. src/core/util/util-translate.ts（45 行）
27. src/core/util/util-url.ts（59 行）
---

### A.4 — G4 完整报告

# g04 深度审计报告：详情页按钮 / 评分 / 想看已看域

- 审计对象：JavDB Power Tools（`D:\monkey-jhs-disassemble`），指定 30 个文件、共 5741 行，全部 `Read` 全文通读（未抽样、未用 grep 代替阅读）。
- 只读审计：仓库内文件零修改；仅写入本报告。
- 交叉验证（仅用于确认意图/契约，不纳入发现范围）：`src/core/toast.ts`、`src/core/util/broadcast.ts`、`src/core/util/esc-layer.ts`、`src/core/util/util-popup.ts`、`src/core/common-util.ts`、`src/core/storage/car-list-ops.ts`、`src/core/util/util-simple-lists.ts`、`src/plugins/video-lists-tag/vlt-create-list-api.ts`、`src/plugins/video-lists-tag/vlt-server.ts`、`src/plugins/video-lists-tag/vlt-checkbox.ts`、`src/styles/rating-bar.css`、`archetype/jhsRatingDisplay.user.js`、`docs/10-list-management.md`、`docs/11-missav-and-finale.md`、`docs/plugin-catalog.md`。
- 统计：**P1 = 1，P2 = 12，P3 = 35，合计 48 条**。

严重度口径：P1 = 功能 bug 或严重影响使用；P2 = 明显体验缺陷或潜在 bug；P3 = 轻微改进 / 边界项。
每条格式：严重度｜文件:行号｜证据｜问题与触发路径｜建议修法。

---

## 一、P1（1 条）

### P1-1｜P1｜`src/plugins/detail-page-button/dpb-rating-api.tsx:135,165-168,171-180`（关联 `src/styles/rating-bar.css:141-144`、`src/core/util/util-popup.ts:81-98`）

- **证据**
  - 第 135 行（确认回调内）：`plugin._setRatingBusy(true);`
  - 第 165-168 行（本地写入失败分支）：`catch (err: unknown) { clog.error('[JHS-快键] 拉黑失败', err); show.error(...); return; }` —— 直接 `return`，**没有复位 busy**。
  - 第 178-180 行（成功路径）：`plugin.showStatus(pageInfo.carNum!).then(); refresh(); utils.closePage();` —— 也**没有复位 busy**，完全依赖“页面一定被关掉”。
  - 支撑证据：`rating-bar.css:141-144` `.jhs-rating-bar.is-busy { pointer-events: none; opacity: 0.6; }`；`util-popup.ts:82-84` `closePage()` 在设置 `needClosePage !== 'yes'` 时直接 `return`，且 `window.close()` 对“用户直接打开的标签页”会被浏览器拒绝。
- **问题与触发路径**
  1. 用户在详情页点「🚫 拉黑」→ 确认 → `_setRatingBusy(true)`；
  2. 分支 A：`storageManager.saveCar` 抛错（IndexedDB 异常、`url` 为空等）→ 走 catch 直接 return → `.jhs-rating-bar` 永久带 `is-busy` → **星级、已读、收藏、拉黑全部 `pointer-events:none`，不刷新页面无法恢复**；
  3. 分支 B：本地写入成功，但页面是普通标签（非脚本 `layer.open` 的 iframe）或用户关闭了 `needClosePage` 设置 → `closePage()` 不关页 → 同样永久 busy。
  这是“锁释放路径”缺失：busy 是 UI 级互斥锁，只在成功关页这一条路径上被隐式释放。
- **建议修法**：把 busy 复位放进 `try/finally`（或在确认回调末尾统一 `_setRatingBusy(false)`），成功路径改为“先 `refresh()`/`closePage()`，再在 `setTimeout(…, 0)` 中复位 busy”，并让 `closePage` 返回是否真正关页以便提示“已拉黑，可手动关闭页面”。同时在 `is-busy` 期间禁止重复触发（见 P3-23）。

---

## 二、P2（12 条）

### P2-1｜P2｜`src/plugins/detail-page-button/dpb-rating-api.tsx:195-199`（另 72-76 行同源）

- **证据**：`const serverState = readServerReviewState(); if (serverState.want) { show.ok(pageInfo.carNum + ' 已是已收藏'); return; }` —— 只校验服务器，不校验/纠正本地。
- **问题与触发路径**：本地记录为 `filter`（列表页「屏蔽」只写本地，不上服务器；或上一次 `quickBlock` 站点推送失败）而服务器仍为 `want` 时，用户在详情页点「♥ 收藏」→ 直接提示“已是已收藏”并 return → **本地仍是 `filter`，列表页继续隐藏该影片**，用户无法通过评分条恢复。`quickSetHasWatch` 第 72-76 行同理：本地 `filter` + 服务器同分时点「已读/同分」也被拦截，本地不会转为 `hasWatch`。
- **建议修法**：拦截条件加“本地状态一致”限定（`serverState.want && localStatus === FAVORITE_ACTION` 才提示已收藏）；或命中服务器拦截时补写本地记录并 `broadcast`，保证 JHS 与服务器收敛。与 doc/234 的“误拦截修复”目标一致。

### P2-2｜P2｜`src/plugins/detail-page-button/dpb-want-watched.ts:25-32`、`src/plugins/detail-page-button/dpb-rating.tsx:26-33`

- **证据**
  - `dpb-want-watched.ts:28-31`：`if (!container) { setTimeout(ensure, 200); return; }` —— 无任何超时上限。
  - `dpb-rating.tsx:30-33`：`if (!nav) { setTimeout(ensure, 400); return; }` —— 同样无上限。
  对照：同插件 `ensureListPanel`（dpb-list-panel.tsx:61-65，15s）、`initListPanel`（189-195，10s）、`setupAutoReviewSync`（dpb-review-sync.tsx:70-74，10s）均有超时。
- **问题与触发路径**：站点改版/页面变体（无 `div:nth-child(2) > nav` 或 `.review-buttons` 的详情页，如已下架影片、非标准详情布局）时，两个 `ensure()` 会以 200ms/400ms 频率**终身轮询**，且定时器不注册 TaskSupervisor、无 `destroy` 清理（见 P2-3）。虽单次查询便宜，但属无界资源占用与无日志的静默失效。
- **建议修法**：与既有模式对齐，传入 `startTime` 并在 N 秒后 `clog.warn` 并停止；或把轮询交给 `TaskSupervisor`/统一 `waitForEl`（dpb-helpers 已有该能力，见 P3-10）。

### P2-3｜P2｜跨多个文件：观察器/监听器/定时器无 `destroy` 释放

- **证据（逐处）**
  - `dpb-want-watched.ts:38-66`：`const observer = new MutationObserver(...); observer.observe(container, ...)` —— observer 仅存局部变量，**无法 disconnect**；`dpb-want-watched.ts:289` `broadcastSubscribe('jdb:want-watched-sync', ..., { raw: true })` 未传 `signal`。
  - `dpb-rating.tsx:43-50`：`new MutationObserver(...).observe(rb, ...)` 匿名，未保存；46-48 行 `_ratingSyncDebounce` 定时器无清理。
  - `dpb-list-panel.tsx:199-241`（`_listPanelObserver`）、325-333（`_listPanelSyncTimer`）、468-479（`_listPanelLoadTimer`）、494-498（`panel.__jhsNoticeTimer`）均无销毁路径；`detail-page-button-plugin.tsx` **整个类没有 `destroy()` 覆写**。
  - `detail-page-button-plugin.tsx:343-358` `document.addEventListener(DETAIL_CONVERT_TO_FAV_EVENT, ...)`、`519-523` `$(document).on('mouseenter', '#preview-video', ...)` 永不解除。
  - `detail-page-plugin.ts:67-73` `document.addEventListener('click', ...)` 永不解除（该类也无 `destroy`）。
  - `rating-display-plugin.ts:290-317`（`new MutationObserver(...).observe(document.body, ...)`）、323-354（body `pointerover/pointerout`）、391-410（`window storage`）、413-430（`visibilitychange`）、357-375（4 个 GM 菜单命令）均未保存/释放；插件无 `destroy`。
- **问题与触发路径**：`main.tsx` 的 `beforeunload → pluginManager.destroyAll()` 对这些资源全部无效；若插件生命周期将来扩展到 SPA 式局部卸载/热切换，或在同一 document 多次 `destroy`，会重复绑定、重复渲染、对已移除 DOM 写入。当前整页导航可掩盖大部分后果，但违反项目 `destroy` 契约（AGENTS §3.1）。
- **建议修法**：各插件实现 `destroy()`：保存 observer 引用并 `disconnect()`、`clearTimeout` 全部字段、`broadcastSubscribe` 传 `signal`（core 已支持）、document 级监听改为具名函数 `removeEventListener` 或 `AbortController` 统一中止；轮询（P2-2）一并登记到 supervisor。

### P2-4｜P2｜`src/plugins/detail-page-button/dpb-list-merge-ui.ts:441-451,485-499`（关联 `dpb-list-panel.tsx:199-233,325-333,368`）

- **证据**
  - `dpb-list-merge-ui.ts:441-442`：`groupElement.dataset.jhsBusy = '1'; setGroupBusy(groupElement, true);` —— busy 标记写在**将被重绘替换的 DOM 元素**上。
  - `dpb-list-merge-ui.ts:485-499`：`setGroupBusy(...true); for (const member of containing) { await cancelMemberAssociation(...); await sleep(SERIAL_CHANGE_GAP_MS); } delete groupElement.dataset.jhsBusy;`
  - `dpb-list-panel.tsx:217-233`：modal 观察器在 `characterData/childList` 变化时 `plugin._scheduleListPanelSync()`；`325-333` 48ms 防抖后 `_renderListPanel()`；`368` `itemsContainer.replaceChildren(...buildListPanelRows(...))` 重建全部行（含 `.jhs-list-group`）。
- **问题与触发路径**：串行移除/自动新建（每次间隔 220ms，或多成员时数秒）期间，站点原生 ajax 更新清单数量/禁用态 → 观察器 → 48ms 后整块重绘 → 正在操作的 `groupElement` 被替换为**不带 `jhsBusy` 的新行**（`refreshMergedRowDisplay` 的 busy 只看 `isListPanelPending`，原生 checkbox 变更不登记该 pending）→ 用户可再次点击合并行：
  - 移除中再点勾选 → `addToGroup` 与进行中的移除并发；
  - 自动新建清单（`createList` 内部会双击 `#save-list-button` 重载 modal，几乎必然触发重绘）期间再点 → 可能触发第二次 `createList`，自动建出下一个序号的**多余清单**。
- **建议修法**：busy 状态提升为插件级 Map（按 `base` 或 `listId`）而非 DOM dataset，重绘后由 `buildMergedRow` 读取并恢复；或在 `_renderListPanel` 重建前保留 `groupElement.dataset.jhsBusy`。操作期间对合并行设置真实 `disabled` 并加 `aria-busy`。

### P2-5｜P2｜`src/plugins/detail-page-button/dpb-list-merge-ui.ts:531-554`

- **证据**：`for (const member of containing) { if (member.listId === keep.listId) continue; setNativeCheckbox(member.listId, false); await sleep(SERIAL_CHANGE_GAP_MS); } ... plugin._showListPanelNotice(panel, '已整理：当前影片仅保留在「${keep.name}」');` —— `setNativeCheckbox` 返回值被丢弃。
- **问题与触发路径**：`setNativeCheckbox` 在原生 checkbox 不存在时返回 `false`（`dpb-list-merge-ui.ts:152-158`），而 `reflowGroup` 不检查、不收集失败项，末尾**无条件提示“已整理”**。容器重建/分页未载入（成员未解析）时，点「整理」会实际什么都没移除，却告诉用户已收敛。同时该按钮直接对服务器做多清单移除，**无确认、无撤销**（对比 `quickBlock`/`filterOne` 均有确认）。
- **建议修法**：与 `removeFromGroup` 对齐：优先 `cancelMemberAssociation`（含服务端兜底），收集 `failed` 并如实提示；失败时不显示成功文案。按钮点击加一次确认（或至少在通知中说明“从 N 个清单移出”）。

### P2-6｜P2｜`src/plugins/detail-page-button/dpb-subtitle.tsx:86-96`

- **证据**：`downloadBtn.addEventListener('click', async (_event: unknown) => { ... const content = await gmHttp.get(subUrl); utils.download(content as BlobPart, subFilename); });`
- **问题与触发路径**：async 监听器内无 `try/catch`。字幕 CDN 失败/超时/跨域拒绝时产生 **unhandled rejection**，界面无任何 toast，用户只看到点了没反应（且同一层的“预览”按钮失败是有错误提示的，行为不一致）。
- **建议修法**：`try { ... } catch (e) { show.error('字幕下载失败: ' + ...); }`（遵守 show.error 传字符串规则），或复用 `previewSubtitle` 的 catch 写法。

### P2-7｜P2｜`src/plugins/want-and-watched-videos-plugin.tsx:148-151`

- **证据**：`error: function (request: { message?: string }) { clog.error(request); show.error('加载下一页失败:' + request.message); }`
- **问题与触发路径**：jQuery `$.ajax` 的 `error` 回调首参是 `jqXHR`，其标准字段为 `status/statusText/responseText`，**没有 `message`**（`message` 属于 `Error`）。因此该 toast 恒为 `加载下一页失败:undefined`，用户得不到任何有效原因。任何一页翻页失败都会触发。
- **建议修法**：改用 `request.statusText || ('HTTP ' + request.status)`，或把签名改为 `(jqXHR, textStatus, errorThrown)` 并输出 `errorThrown`。

### P2-8｜P2｜`src/plugins/want-and-watched-videos-plugin.tsx:137-152`（关联 `79-92`、`src/core/util/util-async.ts:13-19`）

- **证据**：`$.ajax({ url: nextPageHref, method: 'GET', success: (responseHtml) => { ... this.parseMovieList($parsedDom); }, error: ... });` —— `success` 内**未 `return`/未 `await`** 递归调用；`parseMovieList` 发出 ajax 后立即返回；`importWantWatchVideos` 的 `withLoading(async () => { await this.parseMovieList(); })` 随即结束并关闭 loading 遮罩。
- **问题与触发路径**（`featureFlags.wantWatchBatchImport=false` 的 legacy 路径）：第一页处理完、ajax 已发出但后续页还没回来时，**全屏 loading 提前消失**，导入仍在后台继续；用户可再次点击「导入至 JHS」触发第二次完整导入，两条翻页链并发、提示相互叠加。批量路径（`parseMovieListBatch`）已正确 `await`，两条路径行为不一致。
- **建议修法**：让递归返回 Promise（`return new Promise((resolve, reject) => $.ajax({ success: async ... }))` 并在 success 中 `await this.parseMovieList(...)` 后 resolve），或直接把 legacy 路径改为调用批量路径的公共翻页函数。

### P2-9｜P2｜`src/plugins/want-and-watched-videos-plugin.tsx:122,138,154,170`（关联 `src/core/toast.ts:72` 默认 `duration: 1000`）

- **证据**
  - 第 122 行（逐条）：`show.info(`${carNum} 已存在, 跳过`);`
  - 第 138 行（逐页）：`show.info('发现下一页，正在解析:', nextPageHref);`
  - 第 170 行（批量逐页）：`show.info(`正在处理第 ${this.currentPage} 页...`);`
  - `toast.ts` 未设置 `maxToasts`/`preventDuplicates`，Toastify 默认无限叠加。
- **问题与触发路径**：导入一个已存在 300 条的“已观看”列表时，legacy 路径会连续弹出 300 条 1 秒 toast 叠在同一位置；批量路径每 200ms 一条分页 toast，20 页 4 秒内连续弹 20 条。中心位置 `offset: calc(50vh - 150px)` 全部重叠，视觉噪声且遮挡页面。
- **建议修法**：改为计数汇总（“已跳过 N 条，新增 M 条”），仅在开始/结束/失败时提示；分页进度改用页面内状态或 `loading` 文案，不逐页 toast。

### P2-10｜P2｜`src/plugins/rating-display/rating-display-plugin.ts:273-281,323-343,413-423`

- **证据**
  - 273-281：缓存命中项 `delete item.dataset.jhsrdLoaded; delete item.dataset.jhsrdFromCache;`（注释：首次悬停自动重新抓取以验证评分是否变化）。
  - 329-333：悬停处理 `if (item.dataset.jhsrdLoaded === 'true') return;` 之后 `const tag = item.querySelector('.jhs-user-rating.is-placeholder') as HTMLElement | null; if (!tag) return;`
  - `rating-renderer.tsx:76-95`：缓存命中走 `showRating`，标签带 `is-rated`，**不是 `is-placeholder`**；`visibilitychange`（418-423）也只是删 `jhsrdLoaded`。
- **问题与触发路径**：所有缓存命中的已评分卡片都是 `is-rated` → 悬停时 `tag` 为 `null` 直接 return → **“首次悬停验证评分”永远不会发生**（archetype 原脚本同样如此，但机制注释与实现不符）。评分缓存永久不过期（`rating-config.ts:22` 注释），因此用户在 JavDB 原生页改分、或其他端写入新分后，列表页会**一直显示旧评分**，只能通过 GM 菜单“清空当前页/所有缓存”手动恢复。
- **建议修法**：悬停/可见性复验对 `is-rated` 也生效（去掉 `.is-placeholder` 限定，或改为“命中缓存且本次页面会话未验证过”），验证期间给标签加 `is-loading` 而不移除旧分；或为缓存加 TTL（如 24h）后再回源。

### P2-11｜P2｜`src/components/dpb/rating-bar-html.tsx:43-49`

- **证据**：`<span key={n} className="jhs-star" data-score={n}>★</span>` —— 5 个评分项是**不可聚焦的 `<span>`**，无 `role`、`tabindex`、`aria-label`/`aria-pressed`；点击事件由 `dpb-rating.tsx:86-100` 以 `addEventListener('click')` 挂载。
- **问题与触发路径**：键盘用户无法聚焦/触发星级评分（Tab 顺序跳过，Enter/Space 无响应）；读屏器只读出连续的“★★★★★”文本，无法得知当前分数与可操作性。当前“已评分”状态只通过 `.is-active` 的**金色**表达（`rating-bar.css:59-61`），无 `aria-pressed`、无文字数字。
- **建议修法**：改为 `<button type="button" aria-label="评为 N 星" aria-pressed={…}>★</button>`（或用 `role="radio"` 组 + `aria-checked`），并补键盘支持（button 自带）；`_syncRatingBar` 同步 `aria-pressed`。这同时满足“状态至少两种手段表态”。

### P2-12｜P2｜`src/components/want-watched/want-watched-import-button.tsx:34`

- **证据**：`<a className={cls} id="wantWatchBtn" style={{ padding: '10px' }}>导入至 JHS</a>` —— 无 `href`、无 `role="button"`、无 `tabindex`。
- **问题与触发路径**：无 `href` 的 `<a>` 不在 Tab 序列中、无 button 语义，**键盘用户无法触发导入**；读屏器也不会把它当控件。该按钮是该页面唯一的主操作入口。
- **建议修法**：改为 `<button type="button" className={cls} style={{ padding: '10px' }}>`（`dpb-want-watched-videos-plugin` 的 `$('#wantWatchBtn').on('click')` 无需改动）；若必须保留 `<a>`，补 `role="button" tabindex="0"` 与 Enter/Space 处理。

---

## 三、P3（35 条）

### P3-1｜P3｜`src/plugins/detail-page-button/dpb-review-sync.tsx:225-264`（关联 `src/core/util/esc-layer.ts:236`）

- **证据**：`confirmReviewConflict` 只注册了 `cancel: () => { settle(null); }`；注释称“关闭钮 / ESC（layer 包装自动挂 setupEscClose）/ 遮罩关闭 → 视为取消”。但 `esc-layer.ts:236` 的全局 ESC 处理是 `layer.close(layerIdx)` 直接关闭，**不调用 `cancel` 回调**；`layer-wrapper.ts:69-74` 包裹的 `layer.close` 也不触发 `cancel`。
- **问题与触发路径**：冲突弹窗出现后用户按 ESC → 弹窗关闭但 `settle(null)` 不执行 → `autoSyncReviewState` 的 `await confirmReviewConflict(...)` 永挂（异步函数不结束），`_autoSyncChecked` 已为 true 本次不再重试。无数据副作用，但属悬空 Promise 与“注释承诺的取消语义未实现”；此外该弹窗自动弹出时未移动焦点、无 `aria-modal`，键盘用户可能不知弹窗已出现。
- **建议修法**：`layer.open` 增加 `end: () => settle(null)`（`end` 在任意关闭后触发，`settled` 已有幂等保护）；`success` 中把焦点移到第一个选项按钮。

### P3-2｜P3｜`src/plugins/detail-page-button/dpb-review-sync.tsx:95-124`

- **证据**：`const server = readServerReviewState(); const carRecord = await storageManager.getCar(carNum); ...` —— 服务器状态在 `await` **之前**读取，之后不再重读。
- **问题与触发路径**：1200ms 延迟后自动校验启动，若用户在 `getCar` 的 await 间隙点击评分条（写本地 + 排队推送），恢复后仍用旧 `server` 快照：可能把用户刚写入的本地状态判为冲突（弹窗展示旧服务器状态），或方向 2 用旧服务器状态 `saveCar` 覆盖刚写入的本地记录。窗口很小（getCar 通常毫秒级），但属“await 后未重读状态”。
- **建议修法**：`await getCar` 之后重读 `readServerReviewState()` 再比较；或先 `await withRatingVideoLock` 再统一读两端（与 `enqueuePush` 的写法一致）。

### P3-3｜P3｜`src/plugins/rating-display/rating-net.ts:100-112`

- **证据**：`if (res.status !== 200) { item.dataset.jhsrdLoaded = 'true'; return; } ... } else { /* 已看但不评分：保持占位，不标 loaded（下次悬停可重试） */ } item.dataset.jhsrdLoaded = 'true';`
- **问题与触发路径**：`jhsrdLoaded='true'` 写在 if/else **之外**，注释声称“未评分不标 loaded 可重试”，实际无论“非 200”还是“已看未评分”都会被标记已加载 → 悬停不再重试。5xx/登录跳转/Cloudflare 拦截页一次即让该卡片永久停留“已看”占位，需刷新页面才能恢复（原脚本同样如此）。
- **建议修法**：把 `loaded='true'` 移入 `if (rating !== null)` 分支；非 200 时保留可重试（或记一个带退避的失败计数）。

### P3-4｜P3｜`src/plugins/rating-display/rating-cache.ts:42-48,157-173,204-222`

- **证据**：`openIdb()` 每次 `indexedDB.open(RATING_CONFIG.IDB_NAME)` 后**从不 `db.close()`**；`_syncToIdb()` 每次把整个 `this._data` `put` 到同一个键；`set()` 每次调用 `save()`。
- **问题与触发路径**：`loadAll` 加载 100 张卡片 → 100 次评分写入 → 100 次全量 blob 写入 + 100 个未关闭的 IDB 连接（依赖 GC 回收）。列表页停留越久、缓存越大，写放大越明显；频繁 `openIdb` 也没有 `onblocked` 处理。
- **建议修法**：模块内缓存 `IDBDatabase` 单例（`versionchange` 时关闭重置），或用 `storageManager` 的同一连接；`save()` 加 300-500ms 防抖合并批量写入。

### P3-5｜P3｜`src/plugins/detail-page-button/dpb-rating.tsx:200-207`

- **证据**：`storageManager.getCar(carNum).then((carRecord) => { if (carRecord && carRecord.status === FILTER_ACTION) { blockBtn.classList.add('is-active'); } });` —— 无 `.catch`，且异步回填发生在函数清空状态类之后。
- **问题与触发路径**：IDB 读失败 → unhandled rejection；两次 `_syncRatingBar` 并发（Rails 重绘 + 用户操作）时，**较早发起的 `getCar` 可能较晚 resolve**，在状态已变为非 filter 之后仍给「拉黑」加 `is-active`，产生错误高亮直到下一次同步。
- **建议修法**：加 `.catch(err => clog.error(...))`；用递增序号/Abort 判断回调是否过期（或把 `getCar` 结果并入统一的同步函数，先 `await` 再一次性写状态类）。

### P3-6｜P3｜`src/plugins/detail-page-button/dpb-list-panel.tsx:349-354`（关联 `dpb-list-panel-fetch.ts:11,83-105`）

- **证据**：`const pagesStatus = nativeContainer.dataset.jhsPagesStatus; if (!pagesStatus || pagesStatus === 'loading') { plugin._showListPanelLoading(panel); plugin._loadAllListPages(panel, nativeContainer); return; }` —— 在聚合完成前面板只显示骨架；`fetchAllListPageEntries` 最多串行抓 50 页。
- **问题与触发路径**：清单页数多（每个 30 条、几十个清单）的用户，打开详情页后清单面板会**长时间停留在骨架**（串行请求，每页单飞 + 8s 超时），期间无法勾选第一页已有的清单；无进度提示，也看不到首屏可用内容。对照 `partial` 状态只在请求失败后才出现。
- **建议修法**：先渲染已加载的第一页（`pagesStatus='partial'` + 覆盖提示），后台聚合完成后再全量重绘；或在骨架里显示“正在载入清单 x/y 页”。

### P3-7｜P3｜`src/plugins/detail-page-button/dpb-list-panel.tsx:290-297`

- **证据**：`: input.disabled && count !== null && count >= 501 && !input.checked ? 'full' : input.disabled ? 'unavailable' : null`
- **问题与触发路径**：影片已在该满员清单中（`checked=true`）且站点将 checkbox 禁用（ajax 进行中或满员）时，落到 `'unavailable'` 分支显示“不可用”，而实际状态是“已含/已满”。用户会误判为清单不可加入。
- **建议修法**：`full` 判断去掉 `!input.checked`，或 `checked` 优先显示“已含”。

### P3-8｜P3｜`src/plugins/detail-page-button/dpb-list-panel.tsx:357-386`

- **证据**：`const activeElement = document.activeElement; ... itemsContainer.replaceChildren(...buildListPanelRows(plugin, entries)); ... restoredInput?.focus({ preventScroll: true });` —— 只恢复 checkbox 焦点。
- **问题与触发路径**：每次原生 change/站点更新都会 48ms 后整块重建行。焦点在「展开明细」「整理」或合并行 checkbox 上时（非 `input[data-list-id]`，或 group checkbox 无 `data-list-id`），焦点丢失到 `body`；`replaceChildren` 还让 `aria-live` 汇总区反复播报整段文本，键盘操作被打断。
- **建议修法**：按 `data-list-id`/`data-list-group` 记录并恢复**任意**焦点元素（含 `[data-list-panel-retry]`、`.jhs-list-group__toggle/.reflow`）；或增量更新而非整块重建。

### P3-9｜P3｜`src/plugins/detail-page-button/dpb-list-panel-fetch.ts:67`

- **证据**：`console.warn('详情页清单分页聚合失败，将显示当前已加载内容', error);`
- **问题与触发路径**：该文件是项目自有代码（非集成脚本的 `${LOG}`/`%c` devtools 跟踪），按 AGENTS §9.2 应走 `clog.warn`；当前只刷 devtools，页内日志面板无记录，用户上报问题时缺少上下文。
- **建议修法**：改为 `clog.warn('[JHS] 清单分页聚合失败', error)`。

### P3-10｜P3｜`src/plugins/detail-page-button/dpb-helpers.ts:12-64`

- **证据**：`waitForDomChange` / `waitForEl` 仅被 `detail-page-button-plugin.tsx:403-404` 透传暴露；全 `src/` 无调用方。且 `waitForDomChange` 超时分支 `if (Date.now() - start > ms) { resolve(cur); return; }` 在“元素未变化”时也会 resolve 元素，与“变化后的元素或 null”的注释语义不符。
- **问题与触发路径**：死代码（对外可达的插件方法）增加维护面；若未来有人按注释使用，会把超时误判为“已变化”。
- **建议修法**：删除这两个方法与插件透传；或超时 resolve `null` 并补充使用方。

### P3-11｜P3｜`src/plugins/detail-page-button/dpb-want-watched.ts:25-35`

- **证据**：`const container = document.querySelector(REVIEW_BUTTONS_SELECTOR) ... if (container.__jhsObserved) return; container.__jhsObserved = true; observer.observe(container, ...)` —— 观察器绑定首次找到的 `.review-buttons` 元素；`ensure` 只执行一次。
- **问题与触发路径**：若站点（Vue/Rails-UJS 局部刷新）**整段替换** `.review-buttons` 容器而非仅改 innerHTML，新容器没有 `__jhsObserved` 也不会再被 `ensure` 观察 → 原生「想看/看過」点击不再同步到 JHS，且无任何提示，直到刷新页面（属疑似，需实测站点是否替换容器）。
- **建议修法**：观察 `nav` 或更稳定的父级并以选择器过滤；或把 observer 保存到插件字段，在 `refreshWantWatchedBaseline` 时检测 `container.isConnected === false` 后重新绑定。

### P3-12｜P3｜`src/plugins/detail-page-button/dpb-list-panel.tsx:363-364`

- **证据**：`.filter((child) => !/[预預][设設]清[单單]/.test(child.textContent || ''))` —— 用整段文本正则排除站点预置清单。
- **问题与触发路径**：用户自建清单名含“预设清单”四个字（如“我的预设清单2”）会被整体过滤，不出现在面板中，用户无法勾选，且无提示。属边界误伤。
- **建议修法**：改为按站点预置清单的稳定标识（`data-list-id` 白名单/特定 class/名称完全等于“预设清单”）排除。

### P3-13｜P3｜`src/plugins/detail-page-button/dpb-list-merge-ui.ts:224-227`

- **证据**：`const allKnown = members.length > 0 && members.every((m) => m.count !== null); const total = members.reduce((sum, m) => sum + (m.count ?? 0), 0); countElement.textContent = allKnown ? String(total) : '—'; countElement.title = allKnown ? `组内共 ${total} 部影片` : '部分清单数量未知';`
- **问题与触发路径**：`liveMembers` 把“原生 checkbox 查不到”的成员放入 `unresolved` 并从 `members` 排除（119-143）。当存在 `unresolved` 且其余成员数量已知时，`allKnown` 为 true，合并行数量只统计**已解析成员**，title 却写“组内共 N 部影片”，少算且误导（虽然 checkbox 会设 indeterminate）。
- **建议修法**：`unresolved.length > 0` 时同样显示 `'—'` 或 `N+`，title 改为“部分清单未载入”。

### P3-14｜P3｜`src/plugins/detail-page-button/dpb-list-merge-ui.ts:516-519`

- **证据**：`if (groupElement.dataset.jhsBusy === '1') { refreshMergedRowDisplay(groupElement); return; }`
- **问题与触发路径**：合并行处理中用户再次点击（或键盘 Space）→ 勾选态被静默回滚，无 toast/状态说明；用户可能反复点击确认“是不是坏了”。
- **建议修法**：回滚同时 `_showListPanelNotice(panel, '该清单组正在处理中，请稍候')`；更彻底的做法是操作期间设 `disabled`（见 P2-4）。

### P3-15｜P3｜`src/plugins/detail-page-button/dpb-list-merge-ui.ts:481-484`

- **证据**：`if (containing.length === 0 && unresolvedContained.length === 0) { refreshMergedRowDisplay(groupElement); return; }`
- **问题与触发路径**：用户取消勾选一个“当前影片并不在组内任何清单”的合并行（常见于显示器与原生状态短暂不同步）→ 勾选框弹回、无任何解释。
- **建议修法**：提示“该影片当前不在该清单组中，状态已刷新”。

### P3-16｜P3｜`src/components/dpb/review-conflict-dialog.tsx:62-79`（关联 `src/styles/detail-page-button/review-conflict.css`）

- **证据**：`<button ... style={{ borderLeftColor: TONE_COLOR[local.tone] }}>` / `borderLeftColor: TONE_COLOR[server.tone]`；CSS 中为 3px 单边彩色描边（doc/79 设计：按钮直显状态 + 3px 状态色条）。
- **问题与触发路径**：属“新元素不得 >1px 单边彩色描边”设计规则的**边界判断项**（doc/79 刚重设计，色条承担状态色语义）。按任务口径不作为确定违规，提交裁决：若严格执行规则，需改为 1px 描边 + 图标/文字双手段；若视为“状态承载”则保留。
- **建议修法**：保留 3px 但补文本/图标第二手段（当前已有 emoji + 文案，实际两手段已具备，建议明确豁免）；或降为 1px。

### P3-17｜P3｜`src/components/want-watched/want-watched-hint-span.tsx:34-42`

- **证据**：`style={{ marginLeft: '8px', color: '#888', fontSize: '12px' }}`，文案为“（JHS 现已在详情页自动同步"想看"，本页按钮仅用于初始补录）”。
- **问题与触发路径**：#888 在白色背景上的对比度约 3.5:1，低于 WCAG AA 对小字文本 4.5:1 的要求；这属于信息性说明文本（不是占位/禁用/时间戳），按设计规则应使用 `#475569` 一类深灰（字面色值未令牌化属已登记债务，但此处是**对比度不达标**而非仅令牌化问题）。
- **建议修法**：改用 `#475569`（或 `var(--jhs-color-text-muted)` 等现有令牌），字号保持 12px。

### P3-18｜P3｜`src/plugins/detail-page-button/dpb-subtitle.tsx:129`

- **证据**：`const ext = url.split('.').pop()!.toLowerCase(); if (ext === 'ass' || ext === 'srt') { ... }`
- **问题与触发路径**：若字幕 URL 带查询串/片段（如 `https://cdn/x.ass?token=...`），`pop()` 得到 `ass?token=...` → 判定为不支持，“仅支持预览ASS和SRT字幕文件”误报；同时 `subFilename = carNum + '.' + rowData.ext` 用的是接口字段 `ext`，与 URL 判定口径不同。迅雷返回 URL 是否带签名参数需实测（疑似）。
- **建议修法**：用 `new URL(url, location.href).pathname.split('.').pop()` 取扩展名；扩展名统一以 `rowData.ext` 为准。

### P3-19｜P3｜`src/plugins/detail-page-button/dpb-subtitle.tsx:139-152`

- **证据**：`const lines = (subtitleContent as string).split('\n'); let output = ''; lines.forEach((line, idx) => { output += jsxToString(<SubtitleLine ... />); }); ... content: jsxToString(<SubtitlePreviewDialog content={htmlContent} />)`
- **问题与触发路径**：长字幕（ASS 数万行）时逐行字符串拼接是 O(n²) 级别，且一次性把数万个 DOM 行塞进 layer，打开预览会明显卡顿/内存飙升；`SubtitleLine` 每行一个组件调用也放大开销。
- **建议修法**：`lines.map(...).join('')`；超过阈值（如 3000 行）时分页/虚拟滚动，或改为 `<pre>` 纯文本预览（ASS 本来也是文本）。

### P3-20｜P3｜`src/plugins/detail-page-button/dpb-subtitle.tsx:37-108`

- **证据**：`success: (_layero, index) => { new Tabulator('#xunlei-table-container', ...); utils.setupEscClose(index); }` —— 未保存实例，也未在 `end` 回调 `destroy()`。
- **问题与触发路径**：Tabulator 实例会注册 window resize 等内部监听；layer 关闭只移除 DOM，实例残留。反复打开字幕面板会累积实例（对照 `blacklist-plugin.tsx:162-164`、`history-plugin.tsx:182-184` 均显式 `tableObj.destroy()`，此处不一致）。
- **建议修法**：`const table = new Tabulator(...)` 并在 `layer.open({ end: () => table.destroy() })` 中销毁；或复用 `utils.setupEscClose` 同层的 `end` 钩子。

### P3-21｜P3｜`src/plugins/detail-page-button/dpb-subtitle.tsx:109-111`

- **证据**：`} else { show.error('迅雷中找不到相关字幕!'); }`
- **问题与触发路径**：“搜索成功但结果为空”是正常空态，却用红色 error 样式 + 1 秒消失；用户容易误认为搜索失败。与列表面板已有 `jhs-list-panel__empty` 空态设计不一致。
- **建议修法**：改为 `show.info('迅雷中未找到相关字幕')` 或空结果弹层（“没有找到字幕，可尝试 SubTitleCat”）。

### P3-22｜P3｜`src/plugins/detail-page-button/dpb-rating.tsx:128-133`

- **证据**：`blockBtn.addEventListener('click', async (e) => { e.preventDefault(); blockBtn.classList.add('is-popping'); setTimeout(...); await self.quickBlock(); });` —— 与星星/已读/收藏不同，**确认前不设 busy、不禁用按钮**。
- **问题与触发路径**：快速连点「拉黑」会叠加多个 `utils.q` 确认弹窗（每次点击新开一层），确认其一后其余仍在，用户可能重复执行拉黑流程（第二次因本地已 `filter` 走 `removeCar→saveCar`，仍有副作用并伴随多条 toast）。
- **建议修法**：点击后立刻 `_setRatingBusy(true)`（或对 blockBtn `disabled`），在确认框取消/完成时复位；`quickBlock` 内部已自行 `_setRatingBusy(true)`，可统一到外层。

### P3-23｜P3｜`src/plugins/detail-page-button/dpb-rating.tsx:214-217`（关联 `src/styles/rating-bar.css:141-144`）

- **证据**：`setRatingBusy` 只做 `bar.classList.toggle('is-busy', busy)`；CSS 为 `pointer-events: none; opacity: 0.6;`。
- **问题与触发路径**：`pointer-events:none` 只挡鼠标，**不挡键盘**（按钮仍可 Tab 聚焦、Enter 触发 click），也没有 `aria-busy`/`disabled`；读屏器不知道当前正在处理。忙时键盘可重复提交评分/收藏。
- **建议修法**：busy 时同时设置 `aria-busy="true"`，并对内部按钮设置 `disabled` 或 `tabindex="-1"`；或用 `inert` 属性（现代浏览器支持）。

### P3-24｜P3｜`src/plugins/detail-page-button/dpb-rating-api.tsx:72-76`

- **证据**：`const serverState = readServerReviewState(); if (serverState.watched && serverState.score === score) { show.ok(...评分未变化); return; }`
- **问题与触发路径**：拦截只看服务器。若本地 `car_list` **无记录**（清缓存/新设备/恢复备份后）而服务器已有同分，点击同分不会写本地 → 列表页不显示已看/评分标签，用户看到“评分未变化”却没有任何 JHS 记录（`autoServerSync` 关闭时必然复现；开启时通常已被方向 2 补齐）。属设计取舍，但会产生“提示与本地状态不一致”的困惑。
- **建议修法**：命中拦截时若本地缺失/不一致，补写本地记录并广播（不重复推送服务器）。

### P3-25｜P3｜`src/plugins/detail-page-button/dpb-review-sync.tsx:105-112`

- **证据**：方向 1 只处理 `localStatus === FAVORITE_ACTION` 与 `HAS_WATCH_ACTION`；`FILTER_ACTION` 不在补推范围（方向 3 的“以脚本为准”才会 `enqueuePush(..., 'review', 0)`）。
- **问题与触发路径**：本地已拉黑、服务器完全无评价（典型：列表页 `filterOne` 只写本地；或 `quickBlock` 的站点推送失败）时，打开详情页的自动校验**不会**把拉黑同步到服务器，下次仍可能在站点推荐/想看列表看到该片；只有等出现冲突弹窗才能推送。doc/234 只写了 favorite/hasWatch，属规格未覆盖，非明确缺陷（边界项）。
- **建议修法**：确认产品期望后，将 FILTER 纳入方向 1（映射为 watched 0 星，与 `quickBlock`/方向 3 语义一致），或在文档中明确排除。

### P3-26｜P3｜`src/plugins/detail-page-button-plugin.tsx:483-513`

- **证据**：`const videoEl = document.getElementById('preview-video') as HTMLVideoElement | null; if (videoEl) { ... if (videoEl.currentTime + 5 < videoEl.duration) { videoEl.currentTime += 5; } else { show.info('预览视频结束, 已回到开头'); videoEl.currentTime = 1; } }`；以及 `$container[0].click(); const videoEl = document.getElementById('preview-video'); if (videoEl) { videoEl.currentTime += 5; ... }`
- **问题与触发路径**：① 元数据未加载时 `duration` 为 `NaN`，`currentTime + 5 < NaN` 恒 false → 误走“预览结束”分支并把进度重置到 1s；② `.preview-video-container` 点击后才创建 `#preview-video`，紧接着 `getElementById` 可能为 null → 快进 5 秒静默失效（首次唤起预览时）。
- **建议修法**：`duration` 用 `Number.isFinite` 判定，非有限值只提示“加载中”；容器点击后用短轮询/`loadedmetadata` 再执行 `currentTime += 5`。

### P3-27｜P3｜`src/plugins/detail-page-button-plugin.tsx:411-478`

- **证据**：`async favoriteOne(): Promise<void> { ... await storageManager.saveCar({...}); ... }`、`async hasWatchOne()`、`async filterOne(event)` 均无 `try/catch`；`$('#favoriteBtn').on('click', () => this.favoriteOne())`（245 行）未接 `.catch`。
- **问题与触发路径**：`saveSingleCar` 对“已在收藏列表/已在屏蔽列表”会 `failWithToast` 后 **throw**（`car-list-ops.ts:131-142`）。用户重复点「收藏」/「屏蔽」→ toast 正常出现，但 async 监听器产生 unhandled rejection（console 报错），且 `refresh()/closePage()` 不执行。功能上可接受，但属错误处理缺口。
- **建议修法**：三个方法包 `try/catch`，失败时 `clog.error` + `show.error`（字符串）；或统一一个 `safeAction(fn)` 包装。

### P3-28｜P3｜`src/plugins/detail-page-button-plugin.tsx:254-265`

- **证据**：`storageManager.saveSettingItem('enableMagnetsFilter', NO);` / `saveSettingItem('enableMagnetsFilter', YES);` —— 未 `await`、未 `.catch`，且先切换了按钮文案与过滤状态。
- **问题与触发路径**：设置写入失败（存储异常/配额）时 UI 已显示“关闭/开启磁力过滤”但持久化未成功，刷新后状态回退，用户困惑；失败也无任何提示。
- **建议修法**：`void storageManager.saveSettingItem(...).catch(err => clog.error(...))`，失败时回滚文案并 toast。

### P3-29｜P3｜`src/plugins/rating-display/rating-display-plugin.ts:361-369`

- **证据**：`GM_registerMenuCommand('清空所有评分缓存', () => { RatingCache.clear(); this.refreshAll(); this.toast('所有评分缓存已清空'); });`
- **问题与触发路径**：清空全部缓存是范围较大的破坏性操作（可重新抓取，但数百张卡片需重新回源），菜单命令无二次确认；“清空当前页评分缓存”同样无确认但影响小。
- **建议修法**：`window.confirm('确定清空全部评分缓存？')` 后再执行，或先清当前页并提供撤销（缓存快照）。

### P3-30｜P3｜`src/plugins/rating-display/rating-display-plugin.ts:323-354`

- **证据**：`pointerout` 处理 `if (!item || item !== hoveredItem) return; hoveredItem = null; if (hoverTimer) clearTimeout(hoverTimer);` —— 鼠标在卡片**内部子元素间**移动时，`pointerout`（旧子元素）先触发并清空 `hoveredItem` 与计时器，随后 `pointerover`（新子元素）再重新计时。
- **问题与触发路径**：用户在卡片上持续微动（尤其是封面/标签区域间）会不断重置 500ms 计时，懒加载永不触发；只有完全静止 500ms 才生效。
- **建议修法**：`pointerout` 时判断 `e.relatedTarget` 是否仍在同一 `item` 内（`item.contains(e.relatedTarget)`），内部移动不取消计时；或用 `pointerenter/pointerleave`（不冒泡，天然只在进出卡片时触发）。

### P3-31｜P3｜`src/plugins/want-and-watched-videos-plugin.tsx:54-69`

- **证据**：`$('h3').append(jsxToString(<WantWatchedImportButton variant="want" />)); $('h3').append(...HintSpan...);`（watched 分支同）。
- **问题与触发路径**：`$('h3')` 选中页面**所有** h3（侧栏/分区标题等），按钮与提示会被复制到每个 h3，产生多个同 `id="wantWatchBtn"` 的按钮；`$('#wantWatchBtn').on('click')` 只绑定第一个，其余可见但点击无反应（疑似，取决于该页面 h3 数量，需实测）。
- **建议修法**：改为限定标题容器（如 `$('h3').first()` 或页面主标题选择器），或只插入一次。

### P3-32｜P3｜`src/plugins/want-and-watched-videos-plugin.tsx:161-169`

- **证据**：`const movieList = container.find(this.getSelector().itemSelector); if (movieList.length === 0) { show.ok('导入结束!'); refresh(); return; }`；以及第 208-211 行无下一页时同样 `show.ok('导入结束!')`。
- **问题与触发路径**：首页选择器不匹配（站点改版）或翻页返回登录页/错误页（HTTP 200 无条目）时，直接提示“导入结束!”并 `refresh()`，用户会认为**全部导入成功**（实际 0 条或中断）。`saveCarList` 失败也只 `clog.error` 后继续翻页。
- **建议修法**：首页就 0 条时提示“未找到影片条目，请确认页面结构”；统计成功/失败数并在结束时报告；失败页停止翻页并提示。

### P3-33｜P3｜`src/components/dpb/detail-menu-buttons.tsx:130-183`

- **证据**：`<a id="enable-magnets-filter" className="jhs-toolbar-menu-btn" style={{...}}><span id="magnets-span">关闭磁力过滤</span></a>`，`#xunLeiSubtitleBtn`、`#search-subtitle-btn`、`#magnetSearchBtn` 同为无 `href` 的 `<a>`。
- **问题与触发路径**：这些是详情页右侧工具行**可见且可点**的控件，但无 `href` → 不可 Tab 聚焦、无 button 语义，键盘用户无法开启/关闭磁力过滤或打开字幕搜索。对照 `.jhs-menu-status-row` 已整体隐藏，不受影响。
- **建议修法**：改为 `<button type="button" className="jhs-toolbar-menu-btn">`（jQuery 绑定不变），并补 `:focus-visible` 样式。

### P3-34｜P3｜`src/components/dpb/rating-bar-html.tsx:45`（关联 `src/styles/rating-bar.css:40-49`）

- **证据**：`.jhs-star { font-size: 26px; line-height: 1.2; padding: 2px 4px; }` → 单个星星约 34×36px；5 星总宽尚可，但单星高度/宽度均 < 44px。
- **问题与触发路径**：移动端（CSS 未给星星做 <768px 的放大，rating-bar.css 只有清单面板有移动端规则）点选 1-5 星时容易误触相邻星；与项目内清单面板已做的 44px 触控目标标准不一致。
- **建议修法**：`@media (width <= 768px)` 下增大星星 `font-size`/`padding` 使命中区 ≥44×44，或改用 44px 按钮。

### P3-35｜P3｜`src/plugins/detail-page-button/dpb-want-watched.ts:298-308`

- **证据**：`const strongEl = item.querySelector('a > div.video-title > strong'); if (!strongEl || strongEl.innerHTML !== carNum) continue;` —— 用 `innerHTML` 严格比较番号。
- **问题与触发路径**：卡片番号若含 HTML 实体（`&amp;`）、富文本包装或大小写与记录不一致（`carNum` 来源可能为规范化后的大写），严格比较会漏匹配 → 跨页广播后该卡片的 status-tag 不刷新；`carNumEquals(..., caseInsensitiveCarNum)` 已存在的宽松规则未被复用（疑似，取决于站点渲染）。
- **建议修法**：改 `strongEl.textContent?.trim()`，并用 `carNumEquals`（带 featureFlag）比较，与列表页一致。

---

## 四、维度覆盖声明

### UI/UX 维度

| 维度 | 结论 |
| --- | --- |
| hover/focus/active/disabled/loading 态缺失 | 有发现：P2-11（星星无 focus/active 语义）、P3-23（busy 仅 pointer-events）、P3-33（工具按钮无 focus 可达） |
| 移动端点击目标 <44px | 有发现：P3-34（星星约 34×36）、P2-12（导入按钮高度约 40px） |
| 仅图标控件无可访问名 | 有发现：P2-11（★ 无 aria-label）；其余图标（搜索 ⌕ 为 aria-hidden + input aria-label、清空 × 有 aria-label）无发现 |
| label 关联缺失 | 无发现（清单排序 `<label>` 包裹 select，清单项 `<label>` 包裹 checkbox，搜索有 `aria-label`） |
| 弹窗 ESC/焦点管理 | 有发现：P3-1（ESC 不触发 cancel、自动弹窗未移焦）；字幕表格弹层已 `setupEscClose`，无发现 |
| 破坏性操作无确认 | 有发现：P2-5（整理无确认）、P3-29（清空所有缓存无确认）；筛选/拉黑/导入均有确认 |
| 仅颜色表达状态 | 有发现：P2-11（星级仅金色） |
| 文本溢出 | 无发现（清单名 2 行截断 + title、组明细 ellipsis + title、按钮文案均短） |
| 按钮层级混乱 | 无发现（状态按钮行整体隐藏，评分条为主入口；工具行分级明确） |
| cursor affordance 缺失 | 无发现（星星/组按钮/工具按钮/清单项均有 cursor 样式） |
| toast 滥用 | 有发现：P2-9（导入逐条/逐页 1s toast 无限叠加） |
| 空态/错误态缺失 | 有发现：P3-21（字幕空结果用 error）、P3-32（导入假成功）；清单面板 skeleton/partial/error/empty 齐全，无发现 |
| 键盘不可达 | 有发现：P2-11、P2-12、P3-33 |
| 隐藏交互可发现性 | 无发现（`.jhs-menu-status-row` 隐藏为 doc 记录的有意设计，功能已由评分条承接） |

### 隐式 bug 维度

| 维度 | 结论 |
| --- | --- |
| 监听器/Observer/定时器未释放 | 有发现：P2-3（跨文件 destroy 缺口）、P2-2（无界轮询） |
| 异步竞态与过期闭包 | 有发现：P2-4（重绘丢失 busy 导致并发）、P3-2（await 间未重读 server）、P3-5（过期 getCar 回填）、P3-30（pointerout 重置计时） |
| 错误吞掉 | 有发现：P2-5（忽略 setNativeCheckbox 返回值）、P2-6（未捕获的下载失败）；其余空 catch 均有注释说明为有意（`dpb-review-sync.tsx:320`、`rating-cache.ts`、`dpb-want-watched.ts:267`），无发现 |
| null/undefined DOM 访问 | 无发现（各 DOM 查询均有空值守卫；首次唤起预览的时序问题见 P3-26） |
| jQuery 对象与 DOM 元素混用 | 无发现（jQuery 4 可迭代，`$()`/DOM 转换均正确；`dpb-review-sync` 的 `$layer.find` 与 `layerEl` 来源正确） |
| off-by-one/比较符错误 | 无发现（排序方向、501 阈值、`checkedBeforeMutation = !checked`、分页上限判断均正确） |
| floating Promise | 有发现：P3-5、P3-27、P3-28、P2-8、P3-1（悬空 await） |
| 缓存失效缺口 | 有发现：P2-10（评分缓存永不过期且验证路径失效）；`car_list` 缓存跨标签清理逻辑正确，其余无发现 |
| BroadcastChannel/GM 监听泄漏 | 有发现：P2-3（`broadcastSubscribe` 未传 signal；GM 监听无 teardown，core 文档已声明“页面级一次性”，但插件无 destroy 使其无法随生命周期释放） |
| MutationObserver 递归 | 无发现（已核对：评分徽标挂在 `.cover` 而非 `.tags.has-addons`，观察器分支只处理 `.tags.has-addons`；清单面板观察器只写展示区，不写被观察的 modal） |
| 锁释放路径 | 有发现：P1-1（busy 锁）、P2-4（busy dataset 丢失）、P3-23（busy 不具有语义互斥性） |
| 边界值（空数组/0/NaN） | 有发现：P3-6（50 页上限全量等待）、P3-18（URL 扩展名）、P3-26（NaN duration）、P3-13（unresolved 计数） |

### 明确豁免、未报告项

- 七个移植插件 CSS 的字面色值/字体、四组确认组件的 `#f40`：按任务豁免不报。
- `rating-display` 各模块与 `rating-persist` 的 `${LOG}`/`%c`/`[JHS-Rating]` console 跟踪：按 §9.2 例外不报。
- 固定宽度（520px 冲突弹窗、120/140/160px 菜单按钮）、TSX 内联 style、emoji 侧栏图标：已登记债务不报。
- `review-conflict.css` 的 3px 状态色条：仅以 P3-16 边界项提交裁决，不作确定违规。

---

## 五、疑似需实测清单（避免误判）

1. P2-4：操作期间 modal 观察器是否必然在 220ms 间隔内触发整块重绘（取决于 JavDB Stimulus 更新节点的方式）。
2. P3-11：站点是否整段替换 `.review-buttons` 容器。
3. P3-18：迅雷字幕 URL 是否携带查询串。
4. P3-31：`/want_watch_videos`、`/watched_videos` 页面 h3 数量是否 >1。
5. P3-35：卡片 `strong` 的 innerHTML 与规范化番号是否会出现实体/大小写差异。

---

## 六、已读文件清单（30 文件，全部全文读完）

- `src/plugins/detail-page-button/dpb-helpers.ts`（64 行）
- `src/plugins/detail-page-button/dpb-types.ts`（23 行）
- `src/plugins/detail-page-button/dpb-subtitle.tsx`（167 行）
- `src/plugins/detail-page-button/dpb-want-watched.ts`（312 行）
- `src/plugins/detail-page-button/dpb-list-panel-fetch.ts`（105 行）
- `src/plugins/detail-page-button/dpb-list-panel-render.tsx`（115 行）
- `src/plugins/detail-page-button/dpb-list-panel.tsx`（511 行）
- `src/plugins/detail-page-button/dpb-list-merge.ts`（326 行）
- `src/plugins/detail-page-button/dpb-list-merge-ui.ts`（582 行）
- `src/plugins/detail-page-button/dpb-rating-api.tsx`（343 行）
- `src/plugins/detail-page-button/dpb-rating.tsx`（229 行）
- `src/plugins/detail-page-button/dpb-review-sync.tsx`（323 行）
- `src/plugins/detail-page-button-plugin.tsx`（524 行）
- `src/plugins/detail-page-plugin.ts`（79 行）
- `src/plugins/want-and-watched-videos-plugin.tsx`（223 行）
- `src/plugins/rating-display/rating-display-plugin.ts`（443 行）
- `src/plugins/rating-display/rating-renderer.tsx`（123 行）
- `src/plugins/rating-display/rating-net.ts`（118 行）
- `src/plugins/rating-display/rating-cache.ts`（231 行）
- `src/plugins/rating-display/rating-utils.ts`（145 行）
- `src/plugins/rating-display/rating-config.ts`（61 行）
- `src/plugins/rating-display/rating-persist.ts`（95 行）
- `src/components/dpb/detail-menu-buttons.tsx`（187 行）
- `src/components/dpb/list-panel.tsx`（96 行）
- `src/components/dpb/rating-bar-html.tsx`（67 行）
- `src/components/dpb/quick-block-confirm-message.tsx`（43 行）
- `src/components/dpb/review-conflict-dialog.tsx`（94 行）
- `src/components/dpb/list-panel-skeleton-span.tsx`（30 行）
- `src/components/want-watched/want-watched-hint-span.tsx`（44 行）
- `src/components/want-watched/want-watched-import-button.tsx`（38 行）
---

### A.5 — G5 完整报告

# g05 — video-lists-tag 插件域全量深度审查

- 审查范围：`D:/monkey-jhs-disassemble/src/plugins/video-lists-tag/` 全部 29 个文件（含 `db/`、`server/` 子目录），共 5359 行，逐文件全文 Read，无抽样。
- 审查方式：只读审计，未修改仓库内任何文件。交叉验证读取了 `src/core/util/broadcast.ts`、`src/core/task-supervisor.ts`、`src/core/util/site/filter-chips.ts`、`src/plugins/detail-page-button/dpb-list-panel.tsx`（仅 grep 定位）、`src/styles/video-lists-tag.css`、`src/styles/filter-chip-base.css`、`vite.config.ts` match、`archetype/listsOptionSync.user.js`（toast 原实现对比），用于判定触发路径与移植偏差。
- 计数：**P1 = 1，P2 = 8，P3 = 19**，合计 28 条。
- 置信度标注：「确定」= 代码路径可直接推演；「疑似」= 需实测确认外部行为（站点响应 / 浏览器序列化 / 原生 Stimulus 绑定等）。

---

## P1（功能 bug / 严重影响使用）

### P1-1 溢出 toast 提升后仍带 `jdb-toast--stacked` 类，永久保持 10px 高 / 35% 不透明度，第 3 条起的通知实际不可见（确定，含移植偏差）

- 文件:行号：`src/plugins/video-lists-tag/vlt-toast.tsx:65-93`（promoteOverflow）、`:155-169`（showToast 溢出分支）；CSS 证据 `src/styles/video-lists-tag.css` `.jdb-toast--stacked { max-height: 10px; opacity: 0.35; transform: translateX(12px); }`
- 证据：
  ```ts
  // showToast 溢出分支（155-169）：只加类、入队，从不 appendChild
  toast.classList.add('jdb-toast--stacked');
  ...
  queue.overflow.push({ el: toast, msg, type, duration });

  // promoteOverflow（65-93）：只在 visible 队列里找 stacked（永远找不到），
  // 提升时不移除 next.el 自身的 stacked 类
  const stacked = queue.visible.find((v) => v.el.classList.contains('jdb-toast--stacked'));
  if (stacked) { stacked.el.classList.remove('jdb-toast--stacked'); }
  const next = queue.overflow.shift()!;
  container.appendChild(next.el);   // next.el 仍带 jdb-toast--stacked
  ```
- 问题与触发路径：任何一次产生 ≥3 条 toast 的操作（批量清单结算、自动对账 + 补推 + 回执叠加、连续勾选多清单）→ 第 3 条起进入 overflow → 前两条到期后 promoteOverflow 把溢出 toast 挂入容器，但 `jdb-toast--stacked` 类从未被移除 → 该 toast 以 10px 高、35% 透明度、右移 12px 的「堆叠条」形态显示整个生命周期，用户几乎无法看到内容，错误/失败回执被静默吞没。对照原脚本 `archetype/listsOptionSync.user.js` L132-162 / L245-249：原版溢出时 `container.appendChild(toast)`（堆叠条可见、可点击移除），提升时 `toast.classList.remove("jdb-toast--stacked")` 展开——本移植两处均偏离，属零偏差要求下的真实功能缺陷，非刻意保留。
- 建议修法：promoteOverflow 中对 `next.el` 执行 `classList.remove('jdb-toast--stacked')` 后再 append；溢出分支按原设计 `container.appendChild(toast)` 恢复堆叠条可见性，并把点击语义改回「移除自身」（见 P3-18 的死代码问题）。补一条队列 ≥3 场景的单测（现有 tests/ 无 vlt-toast 覆盖）。

---

## P2（明显体验缺陷 / 潜在 bug）

### P2-1 删除清单：`handleListDeletion` 无错误处理 + floating `.then()`，IDB 失败时用户停在「正在同步删除…」且本地/服务器分裂（确定）

- 文件:行号：`src/plugins/video-lists-tag/vlt-list-mgmt.ts:77`、`:179-207`
- 证据：
  ```ts
  handleListDeletion(listId, href).then();          // L77，无 catch
  ...
  const serverOk = await sendDeleteRequest(href, csrfToken);
  if (!serverOk) { showToast('✗ JavDB 删除清单失败，本地数据未改动', 'error'); return; }
  const idbResult = await VltDb.deleteList(listId); // 可 reject（IDB 异常/配额）
  ```
- 问题与触发路径：服务器删除成功后 `VltDb.deleteList` 若 reject（IndexedDB 事务中止、存储配额、库被占用），整个 async 函数抛出 → L77 `.then()` 无 catch → unhandled rejection；用户只看到 info toast「正在同步删除…」，无失败回执；服务器清单已删、本地 inventory/关联仍在 → 列表页标签继续显示已删清单，且后续对账以本地为准可能把已删清单关系补推回服务器（pushLocalOnlyAssociation）。
- 建议修法：`handleListDeletion` 内对 `VltDb.deleteList` 包 try/catch，失败时 `showToast('⚠ 服务器已删除，本地镜像清理失败：…', 'warning')` 并保留可重试入口；L77 改 `.catch(...)` 兜底。

### P2-2 删除请求把 `status < 400` 一律当成功，会话过期重定向到登录页会误删本地数据（疑似，需实测 Rails 过期会话响应）

- 文件:行号：`src/plugins/video-lists-tag/vlt-list-mgmt.ts:212-228`
- 证据：
  ```ts
  onload: (r) => resolve(r.status >= 200 && r.status < 400),
  ```
- 问题与触发路径：GM_xmlhttpRequest 默认跟随重定向，`r.status` 为最终状态码。会话过期时 Rails 对 remote DELETE 通常 302 → `/sign_in`（最终 200 HTML）→ `serverOk = true` → 本地 `VltDb.deleteList` + 广播 + 「✓ 清单已删除」，而服务器清单完好。与改名路径（校验 JSON `success`）和权威校验管线（校验 `success === true`）的严格程度不一致。
- 建议修法：校验响应内容（如最终 URL 非 sign_in、响应为预期 JS/JSON），或改用与 `postJavdbListMutation` 一致的 confirmed/rejected/unknown 三态；unknown 时不动本地。

### P2-3 清单删除后不清理该清单的 vltPending 恢复日志 → 孤儿日志永久滞留，每次详情页加载都空转权威查询（确定）

- 文件:行号：`src/plugins/video-lists-tag/vlt-list-mgmt.ts:179-207`（未触及 journal）；`server/vlt-server-recover.ts:43-44`、`:153-171`；`server/vlt-server-api.ts:176`
- 证据：
  ```ts
  // commitAuthoritativeState
  if (!authoritative.name) return 'failed';
  // fetchAuthoritativeCheckboxState：清单已删 → 遍历分页找不到 input
  if (!result.nextUrl) return { checked: false, count: null, name: null };
  // recoverPendingServerSyncs：outcome 'failed' → 不 removePendingJournal
  ```
- 问题与触发路径：用户在清单有未完成同步日志时删除该清单（本脚本删除或站点原生删除）→ 日志仍在 `vltPending` → 此后每次打开任意详情页，`recoverPendingServerSyncs` 都会为该日志走关联锁 + 拉取 `/users/simple_lists` 全部分页 → `name:null` → failed → 保留日志，永不收敛；`readPendingJournals` 也无过期淘汰。多删几个清单即形成每次加载的固定网络开销与面板 pending 闪烁。
- 建议修法：`handleListDeletion`（及收到 delete 广播时）按 listId 清理 `vltPending` 前缀日志；或在 recover 中识别「清单已不存在」（name:null 且 checked:false）时删除日志。

### P2-4 评分提取只匹配繁体「人評價」且缓存 0 分，sync 无条件覆盖 score → 简体 locale 用户评分被写成 0（疑似，需实测简体页面文案）

- 文件:行号：`src/plugins/video-lists-tag/vlt-helpers.ts:44-59`；`db/vlt-db-core.ts:298-310`
- 证据：
  ```ts
  const found = Array.from(spans).find((s) => s.textContent?.trim().endsWith('人評價'));
  if (!found) return 0.0;
  ...
  if (_cachedScore === undefined) _cachedScore = getScore();
  // sync：
  const score = movie.score != null ? Number(movie.score) : null;
  movies[designation] = { ...score: Number.isFinite(score) ? score : null... };
  ```
- 问题与触发路径：JavDB 简体 locale 详情页评价文案为「xxx人评价」→ `endsWith('人評價')` 不命中 → 返回 0 并被页面级缓存固化 → 每次勾选/取消清单 sync 都把该影片已有真实评分覆盖为 0（0 是 finite，不会被 null 兜底）。对账快照路径（`score ?? existing.score`）能保住旧值，但 checkbox 路径不能。评分是备份/跨站同步的数据字段，属静默数据劣化。
- 建议修法：匹配兼容简繁（`/人[评評][价價]/`）；提取失败返回 null 而非 0；sync 中 `score == null` 时保留 `previousMovie.score`。

### P2-5 新建清单返回 unknown 后表单仍可立即重试 → 可能重复创建同名清单（确定）

- 文件:行号：`src/plugins/video-lists-tag/vlt-create-list-api.ts:196-202`；`vlt-create-list-ui.tsx:114-127`
- 证据：
  ```ts
  showToast(`⚠ 清单「${listName}」可能已新建，请刷新页面确认`, 'warning');
  return 'unknown';
  // ui：finally 解除 busy；result !== 'created' 仅 input.focus()，保存按钮恢复可用
  ```
- 问题与触发路径：多级兜底全部失败（网络慢、重载未命中）时服务器很可能已创建成功；toast 提示「可能已新建」，但表单未锁定、名称保留、按钮立即可点 → 用户自然反应是再点「新建」→ 第二次 POST 创建同名清单（JavDB 允许重名，`fetchListIdByName` 的重名拒绝逻辑反证了这一点）→ 后续按名定位全部失效。
- 建议修法：unknown 态禁用保存按钮并提供「回查确认」动作（先 `fetchListIdByName` / 权威接口确认是否已存在，存在则直接走关联），或至少二次确认「可能已创建，仍要再次新建？」。

### P2-6 筛选芯片刷新 `innerHTML = ''` 全量重建 → 键盘焦点丢失、横向滚动位置归零（确定）

- 文件:行号：`src/plugins/video-lists-tag/vlt-filter-bar.ts:67-93`（refreshChips）、`:150-156`（updateFilterBar）
- 证据：
  ```ts
  const savedStates = collectChipStates(...);
  chipsContainer.innerHTML = '';
  ... // 全部重新 createElement
  ```
- 问题与触发路径：芯片是 `role="button" tabIndex=0` 的键盘可达控件（core/util/site/filter-chips.ts:109-110），且支持 Enter/Space。批量清单操作、跨标签页同步、推荐晚填都会经 `updateFilterBar → refreshChips` 高频重建芯片 → 正在用 Tab/方向键操作芯片的用户焦点被丢回 body，每次同步都打断键盘流；容器 scrollLeft 也随清空归零。
- 建议修法：按 value 做增量 diff（复用已有芯片节点、只更新计数与状态类），或重建后把焦点恢复到同 value 的新芯片。

### P2-7 toast 容器无 `role="status"` / `aria-live` → 读屏用户完全收不到清单操作结果（确定）

- 文件:行号：`src/plugins/video-lists-tag/vlt-toast.tsx:54-62`（getToastContainer）
- 证据：
  ```ts
  el = document.createElement('div');
  el.id = 'jdb-toast-container';
  document.body.appendChild(el);   // 无 role / aria-live / aria-atomic
  ```
  （已核对 `components/misc/vlt-toast-content.tsx` 与 CSS，均无 aria 属性。）
- 问题与触发路径：本域所有操作反馈（成功/失败/上限/补推/校准）都只经 showToast；容器非 live region，读屏不会播报 → 视障用户勾选清单后得不到任何结果通知，失败也无从知晓。
- 建议修法：容器加 `role="status" aria-live="polite"`（错误类可考虑 assertive 或单独 live 区）。

### P2-8 自行打开的编辑弹窗无焦点管理 / ESC 关闭 / 焦点圈定（疑似，需实测原生 Stimulus 是否兜底）

- 文件:行号：`src/plugins/video-lists-tag/vlt-list-mgmt.ts:152-171`
- 证据：
  ```ts
  function openEditModal(listId, listName) {
    ...
    modal.classList.add('is-active');
    document.documentElement.classList.add('is-clipped');
  }  // 无 focus()、无 keydown ESC、无 focus trap；closeEditModal 仅保存/同名路径调用
  ```
- 问题与触发路径：doc/215 为瀑布流条目自行打开 `#modal-edit-list`。打开后焦点仍留在弹窗外的「修改」按钮上；键盘用户需盲目 Tab 进弹窗；若该条目未被原生 Stimulus 绑定（正是 doc/215 的前提），ESC 与取消按钮可能都无效，用户只能点保存或刷新。
- 建议修法：openEditModal 后 `nameInput.focus()`；绑定 ESC → closeEditModal（随监听器生命周期回收）；关闭时焦点还原到触发按钮。

---

## P3（轻微改进）

### P3-1 floating `.then()` 模式散布多处，残余 unhandled rejection 面（确定）

- 文件:行号：`vlt-plugin.ts:168-169`（`refreshAllTags().then()`）、`:201`（`handleNewItems(...).then()`）；`vlt-checkbox.ts:206`（`autoFavoriteIfPendingUpdate(...).then()`）；`vlt-server.ts:238`（`enqueueServerCheckboxMutation(...).then()`）；`server/vlt-create-confirm.ts:287`（`handleCheckboxChange(...).then()`）；`vlt-reconcile.ts:336`（`runAutomaticReconciliation(...).then()`）
- 证据：`this.vltTags?.refreshAllTags().then()` 等——`.then()` 无参不吞 rejection，等价于未处理。
- 问题与触发路径：各函数内部大多有 try/catch，但 catch 之外的 DOM/广播异常（如 renderTags 期间节点被外部移除、broadcastSyncComplete 序列化异常）会成为 unhandled rejection，仅落到全局异常捕获，无业务回执。`enqueueServerCheckboxMutation` 的 `.finally` 不吞错，perform 内部 catch 已覆盖主路径，残余面小。
- 建议修法：统一改 `.catch((e) => clog.error(...))` 或 `void` + 内部全量兜底；至少给 refreshAllTags/handleNewItems 两处补 catch。

### P3-2 一批监听器 / Observer / 轮询定时器未纳入 supervisor，destroy 不回收（确定，当前仅 beforeunload 触发 destroy，影响有限）

- 文件:行号：
  - `vlt-server.ts:206-241`：document capture `change` 监听，无 signal、无移除；
  - `vlt-list-mgmt.ts:55/85/105`：三个 document capture `click` 监听，同样无回收；
  - `vlt-reconcile.ts:340-352`：`attach()` 每 250ms 无限重试直到 `#modal-save-list` 出现；`new MutationObserver(schedule)` 创建后无引用、永不 disconnect；
  - `vlt-create-list-ui.tsx:31`：`setTimeout(setupCreateListButton, 400)` 无限重试；`:57-65` 两个 MutationObserver 无 disconnect；
  - `server/vlt-create-confirm.ts:26-28`：pollForNewCheckboxes 100ms 轮询不可取消，弹窗提前关闭仍跑满 timeout；
  - `vlt-helpers.ts:347-354`：flashListPanelResult 的 setTimeout 模块级持有，不随 destroy 清理。
- 问题与触发路径：`VideoListsTagPlugin.destroy()` 只 abort supervisor + destroy VltTags；上述资源全部漏网。当前 destroy 仅在 beforeunload 调用，页面即将卸载，实际泄漏窗口小；但 `attach`/`setupCreateListButton` 的无限轮询在面板永不出现时（其他插件失败/页面变体）会永久空转，且与项目「12 个资源密集型插件用 TaskSupervisor 管理」的架构约定不一致。
- 建议修法：detail 路径监听与轮询统一接 `supervisor.signal` / `supervisor.setTimeout`；attach 与 setupCreateListButton 加最大重试次数或 abort 信号；pollForNewCheckboxes 接受 signal。

### P3-3 初始化 IDB 失败后无用户可见错误态，筛选栏也不构建（确定）

- 文件:行号：`vlt-tags.ts:331-340`（initExistingItems catch）、`vlt-plugin.ts:205-207`
- 证据：
  ```ts
  } catch (err) { clog.error('获取标签数据失败:', err); this.tagsCache = {}; return; }
  ```
- 问题与触发路径：IDB 打开/读取失败 → 仅页内日志面板可见（clog 不写 console）→ 不 renderTags、不 buildFilterBar；筛选栏只能等后续任意 DOM 变更触发 observer 重试。静态页面上用户看到「标签与筛选栏整轮消失」，无任何提示。
- 建议修法：catch 中仍 buildFilterBar（空态芯片）并 showToast 一次性警告；或渲染「标签加载失败」占位。

### P3-4 列表页用 `strong.innerHTML` 作番号键，与详情页 `dataset.clipboardText` 纯文本口径不一致（疑似，特殊番号才触发）

- 文件:行号：`vlt-tags.ts:141/210/324/372`、`vlt-tag-renderer.ts:121`
- 证据：`const designation = strongEl.innerHTML;` vs `vlt-helpers.ts:90` `dataset.clipboardText`。
- 问题与触发路径：番号含 HTML 特殊字符（如 `&`）或 strong 内有标记时，innerHTML 带实体/标签 → 与 IDB 键（纯文本）不匹配 → 该卡片标签永远查不到。常规字母数字番号不受影响。
- 建议修法：统一 `textContent`（或 siteSelector 统一提取函数）。

### P3-5 评分页面级缓存不随用户评分更新（确定）

- 文件:行号：`vlt-helpers.ts:52-59`
- 证据：`if (_cachedScore === undefined) _cachedScore = getScore();`
- 问题与触发路径：用户在详情页评分后（评分条 AJAX 更新 DOM），再操作清单 → sync 仍写入加载时的旧评分。与 P2-4 叠加放大评分失真。
- 建议修法：评分写入事件后失效缓存，或每次 sync 重读。

### P3-6 refreshListPanel 兜底克隆路径丢失 live checked 属性（确定，但主路径恒存在，兜底近似死代码）

- 文件:行号：`vlt-helpers.ts:299-307`
- 证据：`items.appendChild(child.cloneNode(true));`
- 问题与触发路径：cloneNode 只复制 checked **属性**，不复制用户点击/程序赋值后的 live **属性值**；`manuallyBuildCheckbox`/`resolveAuthoritativeCreatedCheckbox` 都只设 `input.checked = true`（property）。若走兜底克隆，面板勾选态与 modal 脱节。已核对 `dpb-list-panel.tsx:84` 面板创建时恒挂 `__jhsRefresh`，故兜底仅在面板存在而钩子缺失时到达，概率极低。
- 建议修法：兜底克隆后逐 input 同步 `checked` property；或删除兜底、缺钩子时直接 return。

### P3-7 manuallyBuildCheckbox 取 label 内第一个 span 当计数 span（疑似）

- 文件:行号：`server/vlt-create-confirm.ts:237-247`
- 证据：`const countSpan = label.querySelector('span') as HTMLElement | null;`
- 问题与触发路径：原生 label 若含其他 span（图标/名称 span），第一个 span 未必是计数 → 计数文本写错位置。当前原生结构计数 span 唯一时不触发。
- 建议修法：优先 `.jhs-list-item__count`，再按 `/\(\d+\)/` 文本匹配定位。

### P3-8 updateDetailPageCheckboxLabel 对 `nextSibling` 直接赋 textContent；removeDetailPageCheckbox 只删首个匹配（确定）

- 文件:行号：`vlt-list-mgmt.ts:357-362`、`:322-335`
- 证据：
  ```ts
  if (inputEl && inputEl.nextSibling) { inputEl.nextSibling.textContent = `…${newName}…`; }
  // remove：querySelector 单数，panel/modal 各只删第一处
  ```
- 问题与触发路径：nextSibling 若是 Element（如名称 span），textContent 赋值会清空其子节点再写入带 `\u00A0\n    ` 的文本，破坏结构；同一 listId 存在多个 checkbox（聚合清单合并行等）时删除广播只移除第一处，残留可点。
- 建议修法：判断 nodeType 再赋值；删除用 querySelectorAll 全量移除（与 matchingListCheckboxes 口径一致）。

### P3-9 applyFilter 跳过分支不清理自身残留隐藏标记（疑似）

- 文件:行号：`vlt-filter-apply.ts:84-87`
- 证据：
  ```ts
  if (!scope && (htmlItem.hasAttribute('data-hide') || isHiddenByUnknownScript(htmlItem))) return;
  ```
- 问题与触发路径：卡片先被本筛选隐藏（带 TAG_HIDDEN_ATTR），随后被基础屏蔽/外部脚本接管 → 之后筛选选择变化时该卡被跳过，旧 TAG_HIDDEN_ATTR 滞留；外部隐藏解除且对方未调 reconcileFilterVisibility 时，卡片被过期标记继续隐藏。清空全部选择的路径会统一清标记，可自愈。
- 建议修法：跳过前 `removeAttribute(TAG_HIDDEN_ATTR)`（交还所有权）。

### P3-10 标签条 wheel 处理未处理 deltaMode（确定，Firefox 线模式体验差）

- 文件:行号：`vlt-tag-renderer.ts:151-166`
- 证据：`container.scrollLeft += e.deltaY;`
- 问题与触发路径：Firefox 滚轮 deltaMode=1（行），deltaY≈3 → 每格只横滚 3px，标签多时几乎滚不动；deltaMode=2（页）同理。
- 建议修法：按 deltaMode 换算（行×16、页×clientWidth）。

### P3-11 标签徽章移动端点击目标约 20px、新窗口无提示、占位符无语义（确定）

- 文件:行号：`vlt-tag-renderer.ts:67-98`、`:139-147`；CSS `.jhs-vlt-tag-link { padding: 0.35em 0.65em; font-size: 0.75em; line-height: 1; }`
- 问题与触发路径：徽章为可点链接（新标签页打开清单），实际高度约 20px，远小于 44px 移动端目标；`target="_blank"` 无「在新窗口打开」的可访问提示；无标签占位「—」无 aria-label/title，读屏只读出一个破折号。
- 建议修法：移动端媒体查询增大 padding；链接加 visually-hidden 后缀或 title；占位加 `aria-label="未加入任何清单"`（或 aria-hidden + 卡片级说明）。

### P3-12 占位符 #6c757d 配 #e9ecef 对比度约 4.05:1，低于 4.5（确定，设计规则）

- 文件:行号：`vlt-tag-renderer.ts:143-144`
- 证据：`placeholder.style.backgroundColor = '#e9ecef'; placeholder.style.color = '#6c757d';`
- 问题与触发路径：设计规则明确「#6c757d 只在白底达标，浅灰底信息性文本应 #475569」；占位符表达「无清单」属信息性文本，灰底对比不足。字面色值本身属已登记债务（触碰即迁移），此条按设计规则报对比度而非令牌化。
- 建议修法：文字改 #475569（随迁移一并令牌化）。

### P3-13 style 缺失时随机回退配色，重渲染颜色跳变（确定）

- 文件:行号：`vlt-tag-renderer.ts:33-40`、`:88-95`
- 证据：`getRandomBootstrapColor()` 每次渲染随机取色。
- 问题与触发路径：迁移导入等场景 style 缺失的标签，每次增量刷新颜色随机变化，用户无法用颜色稳定识别清单。
- 建议修法：按清单名哈希取色，保证同名同色。

### P3-14 broadcastListMgmt / broadcastWantWatchedSync 的 `onError: () => {}` 静默吞掉通道失败（确定）

- 文件:行号：`vlt-broadcast.ts:49-51`、`:102`
- 证据：`broadcastSend(LIST_MGMT_KEY, payload, { onError: () => {} });`
- 问题与触发路径：GM/localStorage 写入失败（配额、隐私模式）时删除/改名广播静默丢失，其他标签页清单 checkbox/标签不更新，无任何日志；同文件 broadcastSyncComplete 却有逐通道 console.warn，口径不一致。
- 建议修法：至少 clog.warn 记录失败通道。

### P3-15 createPendingJournal 被取代/写入失败时已落盘日志不回滚；意图记录损坏直接抛错阻塞该关联（确定，可自愈/极端边界）

- 文件:行号：`server/vlt-server-api.ts:48-71`；`server/vlt-intent.ts:15`
- 证据：
  ```ts
  await writePersistentValueAndWait(...);   // 已落盘
  publishListIntent(...);
  if (!isCurrentListIntent(...)) throw new Error('清单操作已被较新意图取代');
  } catch { return null; }                  // 日志未删
  // intent：
  const value = typeof raw === 'string' ? JSON.parse(raw) : raw;  // 损坏字符串 → SyntaxError
  ```
- 问题与触发路径：前者产生孤儿日志，下次加载 recover 会识别并删除（自愈，但期间多一次空转）；后者 GM 值一旦损坏（外部写入/截断），该 video+list 的所有操作与恢复全部抛错，无自修复。
- 建议修法：catch 中 removePendingJournal；readCurrentListIntent 对 JSON.parse 包 try/catch，损坏时清除并按无记录处理。

### P3-16 sync 对 existed/unchanged 无变更也 bump revision（确定，性能/冲突噪音）

- 文件:行号：`db/vlt-db-core.ts:346`
- 证据：`bumpListRevision(meta, listId);` 位于所有分支之后。
- 问题与触发路径：重复勾选已存在关联、取消未关联清单都递增修订号 → 跨标签页缓存失效与对账守卫冲突重试被无谓触发（fingerprint 未变但 revision 变 → conflict）。
- 建议修法：仅关联/数量/名称实际变化时 bump。

### P3-17 硬编码 `https://javdb.com` 与其余 `window.location.origin` 口径不一（确定，当前 match 仅 javdb.com，无实际触发）

- 文件:行号：`server/vlt-create-confirm.ts:129`（fetchListIdByName）、`vlt-list-mgmt.ts:251`（update_list）、`server/vlt-create-request.ts:7`（默认 origin，`vlt-create-list-api.ts:94` 未传第三参）
- 问题与触发路径：当前 userscript match 仅 `https://javdb.com/*`，origin 恒等，无现实影响；但同域内三种写法并存，未来扩 match（镜像/www）时这三处会带错 CSRF/cookie 静默失败。
- 建议修法：统一 `window.location.origin`。

### P3-18 toast 溢出点击处理器为死代码且语义错误；promoteOverflow 在 visible 队列找 stacked 永不命中（确定，P1-1 的同源残留）

- 文件:行号：`vlt-toast.tsx:159-167`、`:68-72`
- 证据：
  ```ts
  // 溢出 toast 从未 appendChild → 该 click 监听不可达；若可达：
  queue.overflow.splice(i, 1);   // 移除被点击者
  promoteOverflow();             // 却提升队首另一条 → 被点击消息永久丢失
  ```
- 问题与触发路径：当前不可达（元素不在 DOM），无用户影响；但注释宣称「点击堆叠 toast 立即提升」，与代码语义、原脚本（点击=移除自身）均不符，修复 P1-1 恢复 appendChild 后此 handler 会立刻变成真 bug。
- 建议修法：随 P1-1 一并改回「点击移除自身 + 动画」，删除 visible 队列找 stacked 的无效分支。

### P3-19 受保护关键词无法表达「空集」，清空输入仍回退默认（确定）

- 文件:行号：`vlt-checkbox.ts:33-35`；`vlt-plugin.ts:120-125`
- 证据：
  ```ts
  if (keywords.length > 0) protectedKeywords = keywords;   // 空数组不覆盖
  String(settings.protectedListKeywords || '值得复盘')      // 空串也回退默认
  ```
- 问题与触发路径：用户在设置中删光关键词，期望「没有任何受保护清单」（收藏后全部自动移出），实际仍按「值得复盘」保护，且无任何提示——设置行为与用户意图相反。
- 建议修法：区分「未设置」（undefined → 默认）与「显式空」（'' → 空集），或设置面板明示「留空=默认值得复盘」。

---

## 已核查、无发现的子维度（显式声明）

- 破坏性操作无确认：清单删除有原生 `confirm(confirmMsg)`（vlt-list-mgmt.ts:74-75）——无发现。
- 仅颜色表达状态：筛选芯片排除态有 line-through + aria-pressed="mixed" + data-filter-state（filter-chip-base.css / filter-chips.ts）——无发现。
- z-index 散落字面量：本域 CSS 使用 `var(--jhs-z-page)`——无发现。
- show.error 直传 Error 对象：本域统一走自建 showToast（字符串拼接），未使用 show.error——无发现。
- MutationObserver 递归：setupItemObserver / 对账 observer 的 DOM 写入均收敛（插入物不含 .item；计数更新后下一轮巡检一致即停）——无发现。
- 锁释放路径：enqueueAssociationTask 经 KeyedQueue + withExclusiveLock，perform 的 finally 清 busy，enqueue 的 finally 清 pending，recover 用 withListPanelPending 包裹——无发现。
- BroadcastChannel/GM 监听泄漏（订阅侧）：subscribeTagSync / setupListMgmtBroadcastListener 均接 supervisor.signal，broadcastSubscribe 支持 abort 卸载——无发现（发送侧见 P3-14）。
- 意图日志覆盖/竞态：publishListIntent 的 explicit/时间序规则、recover 最新优先 + 锁内复核、reconcileListSnapshot 守卫 + canApply 锁内意图复核，链路自洽——无发现（孤儿日志见 P2-3/P3-15）。
- 空数组/0/NaN 边界：setAutoReconcileDelay 校验 NaN、normalizeMeta 兜底 epoch、getCheckboxCount 校验 SafeInteger、queryMoviesLists 空数组返回空映射——无发现。
- jQuery 对象与 DOM 混用：本域全部原生 DOM API——无发现。
- 集成脚本 console.* 跟踪、七个 plugin.css 字面色值/字体、#f40 四组件、emoji 侧栏、TSX 内联 style 惯用法等豁免/已登记债务：按规则未报告。

---

## 已读文件清单（29/29，全文 Read）

1. src/plugins/video-lists-tag/vlt-plugin.ts（210 行）
2. src/plugins/video-lists-tag/vlt-create-list.tsx（11 行）
3. src/plugins/video-lists-tag/vlt-lock-queue.ts（24 行）
4. src/plugins/video-lists-tag/vlt-sync.tsx（27 行）
5. src/plugins/video-lists-tag/vlt-helpers.ts（419 行）
6. src/plugins/video-lists-tag/vlt-checkbox.ts（333 行）
7. src/plugins/video-lists-tag/vlt-server.ts（249 行）
8. src/plugins/video-lists-tag/vlt-tags.ts（405 行）
9. src/plugins/video-lists-tag/vlt-db.ts（91 行）
10. src/plugins/video-lists-tag/db/vlt-db-core.ts（445 行）
11. src/plugins/video-lists-tag/db/vlt-db-reconcile.ts（142 行）
12. src/plugins/video-lists-tag/db/vlt-db-migrate.ts（52 行）
13. src/plugins/video-lists-tag/vlt-broadcast.ts（103 行）
14. src/plugins/video-lists-tag/vlt-sync-listener.ts（150 行）
15. src/plugins/video-lists-tag/vlt-remote-sync.ts（52 行）
16. src/plugins/video-lists-tag/server/vlt-server-api.ts（184 行）
17. src/plugins/video-lists-tag/server/vlt-server-recover.ts（175 行）
18. src/plugins/video-lists-tag/server/vlt-intent.ts（63 行）
19. src/plugins/video-lists-tag/server/vlt-create-request.ts（61 行）
20. src/plugins/video-lists-tag/server/vlt-create-confirm.ts（309 行）
21. src/plugins/video-lists-tag/server/vlt-reconcile-snapshot.ts（169 行）
22. src/plugins/video-lists-tag/vlt-reconcile.ts（353 行）
23. src/plugins/video-lists-tag/vlt-list-mgmt.ts（366 行）
24. src/plugins/video-lists-tag/vlt-create-list-api.ts（203 行）
25. src/plugins/video-lists-tag/vlt-create-list-ui.tsx（152 行）
26. src/plugins/video-lists-tag/vlt-filter-apply.ts（107 行）
27. src/plugins/video-lists-tag/vlt-filter-bar.ts（156 行）
28. src/plugins/video-lists-tag/vlt-tag-renderer.ts（178 行）
29. src/plugins/video-lists-tag/vlt-toast.tsx（170 行）
---

### A.6 — G6 完整报告

# G06 审计报告：列表页 / 压实 / 推荐域（33 文件全量深读）

- 项目：D:\monkey-jhs-disassemble（JavDB Power Tools）
- 范围：src/plugins/list-page/（20 文件，含 batch-lists/）、src/plugins/list-page-plugin.tsx、src/plugins/list-reflow/（8 文件）、src/components/list-page/（3 文件）、src/components/list-reflow/（1 文件），共 33 文件 5808 行，全部用 Read 逐行读完。
- 性质：只读审计，未修改仓库内任何文件。
- 计数：**P1 × 2 ｜ P2 × 12 ｜ P3 × 28**（共 42 条）。
- 判定标注：〔确定〕= 代码路径可直接推演；〔疑似〕= 需实测/依赖外部条件。
- 豁免遵守：集成脚本 console.* 跟踪、七 plugin.css 移植冻结色值、#f40 四组件、已登记色彩/宽度/emoji 债务、z-index 令牌均未报告。CSS 文件不在本次指定范围，凡依赖 CSS 才能判定的维度（44px 点击目标、cursor、文本溢出、z-index 字面量、焦点环样式）在下文「维度覆盖说明」中显式标注无法判定，不臆测。

---

## 一、P1（功能 bug / 严重影响使用）

### P1-1〔确定〕压实「续传」把旧会话下标套在全新生成的计划上，无计划身份绑定 → 静默漏搬/错搬
- 文件:行号：src/plugins/list-reflow/lr-panel.tsx:367-384（resume 分支）、249-283（runExecution）；src/plugins/list-reflow/lr-journal.ts:18-37（JournalEntry 无计划指纹）
- 证据：
  ```ts
  // lr-panel.tsx resume 点击
  const journal = loadJournal();
  if (!plan) { setStatus('请先生成整理计划再续传', 'is-error'); return; }
  utils.q(null, `…从第 ${journal.nextIndex + 1} 步继续？`, () => {
      void runExecution(plan!, journal.nextIndex);   // plan 是本次新生成的
  });
  // runExecution → executeCompactionPlan(thePlan, { startIndex: journal.nextIndex, … })
  ```
  JournalEntry 只有 `{sessionId, base, totalMoves, nextIndex, completed, failed, …}`，没有 moves 数组哈希或会话与计划的绑定；resume 也不校验 `journal.base === plan.base`、`journal.totalMoves === plan.moves.length`。
- 问题与触发路径：续传前被强制要求「先生成整理计划」，而 runPlanPreview 会**重新枚举当前清单内容**生成新 moves。上次会话已部分执行（这正是产生暂停日志的原因），清单内容已变 → 新 plan.moves 与旧计划完全不同。`startIndex = 旧 nextIndex` 直接跳过新计划的前 N 条（这些是**从未执行过**的搬运），只执行尾部；结果报告「完成」，实际压实不完整、重复影片残留。更糟：在另一个 base 组的清单页续传（journal.base 不校验）会把 A 组下标套到 B 组计划上。doc/204 承诺「日志指针不准也不会重复/出错」依赖的是逐 move 权威态预读跳过，但 executeMove 并未实现该预读（直接 POST），且「跳过未执行 move」不在幂等保护范围内。
- 建议修法：journal 增加计划指纹（moves 的规范化哈希或完整 moves 快照）；续传时校验指纹一致才允许按下标续跑，不一致则提示「清单已变化，将从头重新规划执行」（幂等保证安全）；至少校验 base 与 totalMoves；或按 doc/204 原设计在 executeMove 前读权威态、以「目标归属是否已达成」判定跳过，使下标失真无害化。

### P1-2〔确定〕undoSession 完全不校验 postJavdbListMutation 返回 kind，rejected/unknown 一律计为撤销成功
- 文件:行号：src/plugins/list-reflow/lr-execute.ts:298-311
- 证据：
  ```ts
  for (const listId of entry.removedFrom) {
      await postJavdbListMutation(entry.videoId, listId, true);   // 返回值被丢弃
  }
  if (entry.addedTo) {
      await postJavdbListMutation(entry.videoId, entry.addedTo, false); // 同上
  }
  undone++;   // 只要不 throw 就计成功
  ```
  已核实 vlt-server-api.ts:107-137：`postJavdbListMutation` 对「无 CSRF token」「success:false」「非 2xx」返回 `{kind:'rejected'}` 而**不抛错**；超时/网络异常返回 `{kind:'unknown'}`。同文件 executeMove（101-137 行）对每种 kind 都有分流校验，undoSession 却没有。
- 问题与触发路径：①会话失效/未登录（getCsrfToken 为空）→ 每一步都 rejected，但报告「撤销完成：成功 N，失败 0」，数据纹丝未动；②压实把影片从满员（501）源清单搬出后，撤销要加回该满员清单 → 服务器拒绝加入 → rejected 被计成功，影片仍留在目标清单，用户以为已还原；③unknown（超时）未做权威回查即计成功。撤销是数据恢复的最后一道防线，虚报成功直接误导用户判断数据状态。
- 建议修法：与 executeMove 同口径处理每种 kind——rejected 记 errors/failed；unknown 走 fetchAuthoritativeCheckboxState 复核后再判定；全部完成后可选清 rollback 日志。

---

## 二、P2（明显体验缺陷 / 潜在 bug）

### P2-1〔确定〕ListPagePlugin 的 BroadcastChannel 匿名创建、destroy 不关闭，且消息回调无销毁守卫
- 文件:行号：src/plugins/list-page-plugin.tsx:123-145（创建）、97-102（destroy）
- 证据：
  ```ts
  new BroadcastChannel('channel-refresh').addEventListener('message', async (event) => {
      … await this.doFilter(); … this.getBean('HistoryPlugin') …
  });
  // destroy() 只有：$(document).off('.jhsListCard'); weeklyRecommend.destroy();
  // _destroyBatchToolbar(); this.supervisor.abort();
  ```
- 问题与触发路径：channel 无引用、无法 close，未纳入 supervisor；destroy 后若仍有 refresh 消息到达（跨标签页清缓存/刷新广播），回调继续对已销毁插件执行 doFilter、操作 DOM 与 getBean。beforeunload 场景影响有限，但属审计维度明列的「BroadcastChannel/GM 监听泄漏」，且 destroyAll 语义上应完全停止插件活动。
- 建议修法：channel 存为字段并用 supervisor 管理（或 destroy 中 close()）；回调首行加 `if (this.supervisor.aborted) return;`。

### P2-2〔疑似，触发即严重〕单张无法解析番号的卡片会中断整个 filterMovieList，进而使 handle 后续初始化全部跳过
- 文件:行号：src/plugins/list-page/lp-dom.ts:89-91（failWithToast 抛错）；src/plugins/list-page/lp-filter.tsx:165-168（Promise.all 内无守卫）；src/plugins/list-page-plugin.tsx:148-155（await doFilter 之后的初始化）
- 证据：
  ```ts
  // lp-dom.ts
  if (!carNum) { failWithToast('提取番号信息失败'); }  // core/toast.ts:138 → show.error + throw
  // lp-filter.tsx
  await Promise.all(itemEls.map(async (itemEl) => {
      const { carNum, title } = plugin.findCarNumAndHref($item);  // 无 try/catch
  // list-page-plugin.tsx handle
  await this.doFilter();        // 抛出 → 下面全部不执行
  this.initBatchToolbar(); this.bindClick().then(); … this.checkDom();
  ```
  已核实 core/toast.ts:138-141 `failWithToast` 返回 never（throw）。syncBatchCheckboxes 对同一函数有 try/catch 兜底（lp-batch.tsx:101-105），filterMovieList 没有。
- 问题与触发路径：任何一张卡片 strong 缺失且 `<date>` 全为日期格式（骨架卡、广告卡、站点改版）→ 整个 Promise.all reject → doFilter reject → handle 在 148 行中断：批量工具栏、卡片点击委托、DOM 监听、想看/观看同步全部不挂载，且每张坏卡各弹一个错误 toast。checkDom 回调里同样会跳过 syncBatchCheckboxes/sortItems/checkLoad。refreshRecommendationItems 专门预过滤骨架（list-page-plugin.tsx:290-295）证明此类卡片真实存在过；主列表是否会出现需实测。
- 建议修法：filterMovieList 的 map 回调内对 findCarNumAndHref 包 try/catch，坏卡跳过（与 syncBatchCheckboxes 同口径），不让单卡故障升级为整页功能失效。

### P2-3〔确定〕封面点击委托先 preventDefault 再解析番号，解析抛错时点击「死掉」且产生未处理 rejection
- 文件:行号：src/plugins/list-page/lp-dom.ts:150-167
- 证据：
  ```ts
  $(document).on('click.jhsListCard', controlSelector('.cover'), async (event) => {
      event.preventDefault(); event.stopPropagation();
      …
      const { carNum, aHref } = plugin.findCarNumAndHref($item);  // 可 throw
      … utils.openPage(aHref, carNum, true, event);
  ```
- 问题与触发路径：坏卡（同 P2-2 条件）上点击封面：默认跳转已被阻止，解析抛错后 async 处理器 reject（jQuery 不接管 promise）→ 用户点击无任何反应（既不开弹窗也不跳转），控制台 unhandled rejection + 错误 toast。标题点击处理器（178-189 行）同样会抛错，但非 FC2 时未 preventDefault，原生跳转尚能兜底。
- 建议修法：解析包 try/catch，失败时回退 `window.open(aHref)`（aHref 已在解析前取得可先读 `$item.find('a').attr('href')`）或至少不阻止默认行为。

### P2-4〔确定〕renderItemStatusTag 无记录分支删除全部 .status-tag，连带抹掉关键词/演员屏蔽标签
- 文件:行号：src/plugins/list-page/lp-filter.tsx:55-57
- 证据：
  ```ts
  if (!tagConfig || !tagConfig.text) {
      $item.find('.status-tag').remove();
      return;
  }
  ```
  已核实 components/misc/status-tag-html.tsx:91 所有标签（含 IS_KEYWORD_FILTER/IS_ACTOR_FILTER/IS_ACTRESS_FILTER）共用 `status-tag` 类；AGENTS.md §3.5 明确单标签不变式「无记录时只清收藏/已观看/已屏蔽三类」。
- 问题与触发路径：卡片命中标题关键词黑名单或演员黑名单（有标签）但 car_list 无记录（或记录被删）→ 跨标签页/详情弹窗的想看-观看同步触发增量 renderItemStatusTag → 关键词/演员标签被误删，直到下一次全量 filterMovieList 才恢复。与 stf 索引补齐路径的「只清三类」口径不一致。
- 建议修法：无记录分支只移除收藏/已观看/已屏蔽三类对应的标签（按 data-tip/文案或增补 data-kind 属性区分），保留关键词/演员标签。

### P2-5〔确定〕批量「拉黑」无二次确认即执行本地屏蔽 + 站点写入；与详情页快捷拉黑的确认口径不一致
- 文件:行号：src/plugins/list-page/lp-batch.tsx:255-257（handleBarAction 直达 runBatch）；src/plugins/list-page/lp-batch-actions.ts:29-35（filter 计划立即写入并入队站点推送）
- 证据：
  ```ts
  if (act !== 'favorite' && act !== 'watched' && act !== 'unwatch' && act !== 'filter') return;
  const score = Number(btn.dataset.score ?? 0);
  runBatch(plugin, act, isNaN(score) ? 0 : score).then();   // 无 utils.q/确认层
  ```
  对照 detail-page-button/dpb-rating-api.tsx:131-134：详情页快捷拉黑先弹 `QuickBlockConfirmMessage` 确认。批量拉黑一次作用于全部已选卡片（全选可达数十部），且站点侧等价「已读 0 星」写入（doc/38 口径），本地卡片随即被隐藏。
- 问题与触发路径：误点「🚫 拉黑」→ 数十部影片立即本地屏蔽 + 后台推送站点，无确认、无撤销入口（批量条没有 unwatch 按钮，见 P3-12）。破坏性批量操作无确认属审计维度明列项。
- 建议修法：filter（及未来 unwatch）动作前加 utils.q 确认，文案含数量与番号摘要；或提供批量撤销 toast 动作。

### P2-6〔确定〕批量清单进度窗每次 notify 全量重写 body.innerHTML：执行中焦点丢失、aria-live 区域被替换
- 文件:行号：src/plugins/list-page/batch-lists/dialog.tsx:180-183、195；src/components/list-page/batch-lists-dialog.tsx:95（role=status 在重建区内）
- 证据：
  ```ts
  const render = (running, error = '') => {
      view.body.innerHTML = jsxToString(<BatchListsProgress … />);
      view.updateFloating(…);
  };
  progress = await work((value) => { progress = value; render(true); }, …);
  ```
- 问题与触发路径：每部视频结算都触发 render。键盘用户 Tab 到「停止执行」按钮后，下一次进度刷新把按钮节点整个替换 → 焦点落回 dialog/body，需重新 Tab；执行中反复发生。同时 `role="status" aria-live="polite"` 的当前项段落随 innerHTML 一起被销毁重建，屏幕阅读器对「替换整个 live region」的播报不可靠。
- 建议修法：进度视图改为局部更新（textContent/属性 diff），或渲染后检测 activeElement 是否在被替换区内并按 data-list-act 恢复焦点；live region 节点保持常驻只改文本。

### P2-7〔确定〕试运行后的「继续剩余」确认层被 ESC 关闭时两个回调都不触发，执行 UI 永久卡死
- 文件:行号：src/plugins/list-reflow/lr-panel.tsx:249-257（按钮态前置）、306-347（utils.q 双回调）；core/util/util-popup.ts:15-51（q 实现）
- 证据：
  ```ts
  // runExecution 开头：execButton.disabled=true; execButton.hidden=true;
  // abortButton.hidden=false; resumeButton.hidden=true;
  utils.q(null, `试运行完成…继续剩余 N 个？`,
      () => { …继续执行… },
      () => { setStatus('试运行后取消…'); finishExecution(trial); });
  ```
  utils.q 用 layer.confirm，onCancel 只绑定在「取消」按钮上；项目全局 ESC 关闭器直接 layer.close，不触发 btn2 回调。
- 问题与触发路径：执行整理 → 试运行切片跑完 → 弹确认 → 用户按 ESC（常见键盘操作）→ 确认层消失，onConfirm/onCancel 均未执行：execButton 保持 hidden+disabled，abortButton 可见但无任务在跑（点「中止」只把信号置位、状态停在「正在中止…」），resumeButton 隐藏。重新「生成整理计划」只会把 execButton 取消隐藏但 disabled 仍为 true → 执行入口永久失效，只能刷新页面。
- 建议修法：utils.q 增加 layer `cancel`/关闭兜底回调（或 lr-panel 在确认层关闭后统一 finishExecution(trial)）；ESC 路径必须复位按钮态。

### P2-8〔确定〕试运行后续跑的 merged.status 把 suspended 映射成 done，剩余任务被误报「完成」
- 文件:行号：src/plugins/list-reflow/lr-panel.tsx:325-340
- 证据：
  ```ts
  const merged: ExecuteResult = {
      status: rest.status === 'aborted' ? 'aborted' : 'done',   // suspended → done
      …
  };
  setStatus(merged.status === 'aborted' ? '已中止…' : `完成：成功 X，失败 Y`, …);
  finishExecution(merged);   // 隐藏 resumeButton
  ```
- 问题与触发路径：续跑段触发连续失败暂停（rest.status='suspended'，journal 记 paused、nextIndex 停在中间）→ UI 显示「完成」并隐藏续传按钮，用户以为全部跑完；实际还有未执行 move，只能刷新页面才能再看到续传入口。
- 建议修法：merged.status 保留 suspended 分支，文案显示「连续失败暂停，剩余 N 条」，并显示 resumeButton（配合 P2-9 修复）。

### P2-9〔确定〕suspended 分支先显示 resumeButton 又被 finishExecution 立即隐藏，暂停后无续传入口
- 文件:行号：src/plugins/list-reflow/lr-panel.tsx:290-294 与 235-247
- 证据：
  ```ts
  if (trial.status === 'suspended') {
      setStatus(…); resumeButton.hidden = false;
      finishExecution(trial);      // 内部 resumeButton.hidden = true;
      return;
  }
  ```
- 问题与触发路径：连续失败 ≥ maxRetry 暂停后，journal 状态 paused（hasResumableJournal 为真），但续传按钮被 finishExecution 无条件隐藏；用户必须刷新页面才能续传。与「可中止可恢复」设计目标直接冲突。
- 建议修法：finishExecution 增加参数或按 result.status/journal 可续传性决定是否隐藏 resumeButton；suspended/paused 且 journal 可续传时保留入口。

### P2-10〔确定〕撤销中途 abort 仍报「撤销完成」并隐藏撤销按钮；结束后无条件 clearJournal 可能清掉别的会话
- 文件:行号：src/plugins/list-reflow/lr-panel.tsx:397-419；src/plugins/list-reflow/lr-execute.ts:293-294（abort 即 break）
- 证据：
  ```ts
  const result = await undoSession(lastSessionId!, { signal: execSignal, … });
  setStatus(`撤销完成：成功 ${result.undone}，失败 ${result.failed}`, …);
  undoButton.disabled = false; undoButton.hidden = true;
  abortButton.hidden = true;
  clearJournal();   // 清的是全局 'current' 键，不校验 sessionId
  ```
- 问题与触发路径：①撤销进行中点「中止」→ undoSession break 返回部分结果 → 文案仍是「撤销完成」，undoButton 隐藏，剩余回滚条目无法从 UI 继续撤销（rollback 日志还在但入口没了）；②clearJournal 删除的是 `jhs:reflow:journal` 单键，若另一标签页/另一组刚写入新的可续传日志，会被本页撤销收尾误删。
- 建议修法：undoSession 返回 aborted 标志，部分撤销时文案明示「已中止，剩余 N 条」并保留撤销按钮；clearJournal 前 loadJournal 校验 sessionId 匹配；撤销完成后 clearRollback(sessionId) 回收存储。

### P2-11〔确定〕executeMove 移除分支把权威回查 null（查询失败）当作「已移除」，假成功并写入失真回滚日志
- 文件:行号：src/plugins/list-reflow/lr-execute.ts:128-137
- 证据：
  ```ts
  } else {  // rm.kind === 'unknown'
      const auth = await fetchAuthoritativeCheckboxState(move.videoId, removeId);
      if (auth?.checked) { errors.push(…待清理); hasCleanup = true; }
      else { removedFrom.push(removeId); }   // auth === null 也走这里
  }
  ```
  已核实 vlt-server-api.ts:150-183：fetchAuthoritativeCheckboxState 在 fetch/解析异常时 catch → return null；分页循环异常也 return null。null 表示「状态未知」，不是「未勾选」。
- 问题与触发路径：限流/网络抖动导致移除 POST unknown 且回查失败（null）→ 计为已移除、completed++、回滚日志记录 removedFrom。实际影片可能仍在源清单（重复残留），报告却显示成功；后续撤销会按失真日志反向搬运。对照 batch-lists/site.ts:48-49 的严格口径（`!authoritative?.name → throw`），此处明显宽松。加入分支（110-114 行）对 null 是安全方向（跳过不删），移除分支方向反了。
- 建议修法：`auth === null` 时按「未确认（待清理）」处理（errors + hasCleanup），与 checked===true 同路；只有明确 `auth && !auth.checked` 才计 removedFrom。

### P2-12〔确定〕pendingCleanup 只收集不重试，doc/204 承诺的「批末/结束后统一重试」未实现
- 文件:行号：src/plugins/list-reflow/lr-execute.ts:165、231-233、271；src/plugins/list-reflow/lr-panel.tsx:79-81（仅展示）
- 证据：
  ```ts
  if (result.cleanup) { pendingCleanup.push(move.videoId); }
  … return { …, pendingCleanup };
  // lr-panel renderReport：lines.push(`⚠ 待清理重复：${…}`)  —— 全仓库无重试消费方
  ```
  docs/10-list-management.md:180（doc/204 方案）：「删失败→pending_cleanup 批末/结束后统一重试」。
- 问题与触发路径：移除 unknown 且权威态仍勾选的影片进入 pendingCleanup，执行结束后仅在报告里列一行文字；重复归属永久残留，用户无「重试清理」按钮，只能重新生成计划再跑一轮。
- 建议修法：执行收尾对 pendingCleanup 逐条重发移除 + 权威复核（限速同口径），或在报告区提供「重试清理」按钮消费该列表。

---

## 三、P3（轻微改进）

### P3-1〔确定〕rememberTagExpand 的 click 监听无命名空间，destroy 的 off('.jhsListCard') 清不掉；contentEl 闭包可能过期
- 文件:行号：src/plugins/list-page-plugin.tsx:159-177
- 证据：`expandBtn.on('click', function () { const isExpanded = !contentEl.hasClass('collapse'); … })`；destroy 只 off('.jhsListCard')。
- 问题与触发路径：演员页标签展开按钮监听未命名空间化，插件销毁后仍存活（beforeunload 场景影响小）；若站点替换 .actor-tags DOM，闭包里的 contentEl 指向旧节点，记忆的展开态失真。
- 建议修法：改 `expandBtn.on('click.jhsListCard', …)` 并在回调内重新查询 contentEl。

### P3-2〔确定〕floating Promise：`.then()` 空参不接 rejection
- 文件:行号：src/plugins/list-page-plugin.tsx:136（showNewVideoCount().then()）、150（bindClick().then()）
- 证据：`newVideoPlugin.showNewVideoCount().then();`、`this.bindClick().then();`
- 问题与触发路径：两处 promise 若 reject 成为 unhandled rejection（全局异常捕获会记日志，但无针对性处理）；`.then()` 空参等价于未处理。
- 建议修法：改 `.catch(err => clog.error(…))` 或 void + 明确错误路径。

### P3-3〔确定，移植继承〕showCarNumBox 匹配的 data-hide 值全仓库无写入方，历史删除后的「取消隐藏」永远不生效
- 文件:行号：src/plugins/list-page/lp-dom.ts:121-132
- 证据：`if ($matched.attr('data-hide') === `${carNum}-hide`)`；grep 全 src 与 archetype 均无写入 `<carNum>-hide` 的代码（filterMovieList 写的是 'yes'，见 lp-filter.tsx:217；原脚本 L9107 同样只有读取）。
- 问题与触发路径：history-plugin.tsx:318 删除记录后调用 showCarNumBox 期望立即显示被隐藏卡片，条件永不成立 → 卡片要等下一次全量过滤才恢复显示。属原样移植继承的真实功能缺陷（豁免条款允许报真实缺陷），影响轻微。
- 建议修法：与 filterMovieList 口径统一（检查 'yes' 并走 reconcileFilterVisibility），或确认该函数已无存在必要后随历史流程改调 doFilter。

### P3-4〔确定，移植继承〕revertTranslation 的 originalTitle 可能为 undefined，标题被写成字面量 "undefined"
- 文件:行号：src/plugins/list-page/lp-translate.ts:62-76
- 证据：`const originalTitle = $item.find('.box').attr('title') || $item.find('.video-title').attr('title') || $item.find('img').attr('data-title');` 三者皆空时 undefined 传入 replaceTitleTextNodes → `' ' + undefined + ' '`。原脚本同构（archetype L9225-9249）。
- 问题与触发路径：关闭「翻译标题」设置触发 revertTranslation；个别卡片三处 title 均缺失时标题显示 "undefined"。另 `.video-title` 的 title 已被 translate 写成译文，回退链第二优先级取到的是译文而非原文（正常卡片 .box title 存在，掩盖了该问题）。
- 建议修法：originalTitle 为空时跳过该卡；回退链优先取 a[title]（原始标题真正所在）。

### P3-5〔确定〕翻译缓存写入前重复请求：多次过滤 pass 对同一卡片并发发起 translateText
- 文件:行号：src/plugins/list-page/lp-translate.ts:40-58
- 证据：cache 命中检查在前，但 `plugin.cache[carNum]` 要等 translateText.then → writeQueue 串行写入后才填充；期间无 in-flight 去重。
- 问题与触发路径：checkDom 每次 DOM 变更都跑 doFilter → translate；首屏翻译未返回时又一次过滤（瀑布流/排序）→ 同番号重复网络请求与重复写入。
- 建议修法：增加 per-carNum in-flight Promise 表，命中则复用。

### P3-6〔确定〕跳页控件无上界校验，parseInt 容忍尾部垃圾字符
- 文件:行号：src/plugins/list-page/lp-jump-page.tsx:30-39
- 证据：`const pageNum = parseInt(String($pageInput.val()), 10); if (isNaN(pageNum) || pageNum < 1) {…}` 只校验下界。
- 问题与触发路径：输入 99999 直接导航到空页（站点返回空列表，用户需手动返回）；"3abc" 被解析为 3。
- 建议修法：读取分页栏最大页码做上界钳制；用 Number() 全量校验替代 parseInt。

### P3-7〔确定〕movieShowType 切换且 shouldHide===isHidden 时 data-movieShowType 不更新，每次过滤重复重置样式
- 文件:行号：src/plugins/list-page/lp-filter.tsx:199-236
- 证据：属性只在 `if (shouldHide !== isHidden)` 分支内写入（233-235 行）；模式切换但显隐结论相同的卡片永远停留在「attr 不匹配 → 重置 border/visibility/data-hide → reconcile」循环。
- 问题与触发路径：用户切换 hide/visibility 展示模式后，每次 DOM 变更触发的过滤都对大量卡片做无谓的样式重置与交集裁决。
- 建议修法：把 data-movieShowType 的同步移出 shouldHide!==isHidden 分支，重置后即写入。

### P3-8〔确定〕浮出操作条每次勾选变化整体 innerHTML 重建，焦点/悬停态被打断
- 文件:行号：src/plugins/list-page/lp-batch.tsx:312-327
- 证据：`barEl.innerHTML = jsxToString(<LpBatchToolbar count={selection.size} busy={busy} />);` 每次 toggleItem/select-all 都执行。
- 问题与触发路径：键盘用户在操作条上 Tab 到某按钮时勾选卡片（Space 触发 checkbox）→ 操作条重建 → 焦点丢失；鼠标悬停星星预览也被重置。
- 建议修法：只更新计数文本与 disabled 属性，结构不变时不重写 innerHTML。

### P3-9〔确定〕visibility 展示模式下「全选/反选」会选中视觉不可见卡片
- 文件:行号：src/plugins/list-page/lp-batch.tsx:213-223
- 证据：可见性判定仅 `offsetParent === null || getClientRects().length === 0`；movieShowType='visibility' 时被屏蔽卡片 visibility:hidden 但仍占布局 → 判定为可见。
- 问题与触发路径：设置「屏蔽展示方式=占位隐藏」后点全选 → 用户看不见的卡片被批量写入。
- 建议修法：补充 `getComputedStyle(item).visibility === 'hidden'` 判定（或沿祖先链检查）。

### P3-10〔确定〕星级按钮无可访问名（仅 "★"），键盘 focus 无预览
- 文件:行号：src/components/list-page/lp-batch-bar.tsx:118-129；src/plugins/list-page/lp-batch.tsx:339-352
- 证据：`<button className="jhs-star" data-act="watched" data-score={score}>★</button>` 无 aria-label/title；预览只绑 pointerover/pointerleave。
- 问题与触发路径：屏幕阅读器读出五颗相同的「star」，无法区分「已读 3 星」；键盘 Tab 到星星无 is-preview 反馈（鼠标有）。
- 建议修法：每颗星加 aria-label={`已读 ${score} 星`}；focus/blur 同步 is-preview。

### P3-11〔确定〕批量写入 busy 期间仅禁用按钮，无「执行中」文案/指示
- 文件:行号：src/plugins/list-page/lp-batch.tsx:361-375；src/components/list-page/lp-batch-bar.tsx:109-130
- 证据：busy=true 时 renderBatchToolbar 只把 disabled 置真，计数与文案不变。
- 问题与触发路径：大批量写入 + 入队期间操作条灰掉但无进度/加载提示，用户不知道发生了什么（结束才弹 toast）。
- 建议修法：busy 时计数区显示「执行中…」或 spinner。

### P3-12〔确定〕lp-batch 头注释宣称「取消已读」能力，但工具栏未渲染 unwatch 按钮，委托分支不可达
- 文件:行号：src/plugins/list-page/lp-batch.tsx:1-13、255（'unwatch' 分支）；src/components/list-page/lp-batch-bar.tsx:131-168
- 证据：工具栏只有 favorite/watched/filter/lists 四种 data-act；handleBarAction 的 'unwatch' 分支无 UI 触发方。
- 问题与触发路径：文档与实现漂移；用户无法从列表页批量取消已读（只能逐部进详情）。若属刻意裁剪应更新注释，否则补按钮（配合确认）。
- 建议修法：二选一——补 unwatch 按钮（带确认）或修正头注释与 dead 分支。

### P3-13〔确定〕悬浮任务按钮 aria-expanded 恒为 "false"，不随最小化/展开同步
- 文件:行号：src/components/list-page/batch-lists-dialog.tsx:125-134；src/plugins/list-page/batch-lists/dialog.tsx:103-111、138-145
- 证据：组件渲染 `aria-expanded="false"`；minimize/restore 流程只改 hidden/class，未更新该属性。
- 问题与触发路径：屏幕阅读器无法感知悬浮按钮与进度窗的展开关系。
- 建议修法：minimize 时置 true、restore 时置 false（或按 dialog 可见性同步）。

### P3-14〔确定〕选择窗关闭后 fetchBatchListChoices 仍在后台跑完
- 文件:行号：src/plugins/list-page/batch-lists/dialog.tsx:243-247
- 证据：`Promise.race([fetchBatchListChoices(items[0].videoId), view.closed.then(() => null)])` —— race 只决定渲染，不中止请求。
- 问题与触发路径：用户秒关选择窗，清单目录分页抓取仍继续到完（可能数十请求），浪费带宽且触发站点限流风险。
- 建议修法：fetchBatchListChoices 接受 AbortSignal，closed 时 abort。

### P3-15〔确定〕withStopPersistence 的 finally await pauseWrite 可能以暂停写错误覆盖工作结果/原始错误
- 文件:行号：src/plugins/list-page/batch-lists/service.ts:154-167
- 证据：`void pauseWrite.catch(() => undefined);` 只防 unhandled rejection；`finally { … if (pauseWrite) await pauseWrite; }` 仍会重新抛出同一 rejection。
- 问题与触发路径：停止时 GM/日志写入失败 → 上层收到的是暂停持久化错误而非执行结果或原始异常，错误文案失真。
- 建议修法：finally 中 `await pauseWrite.catch(err => clog.error(…))`，保留 work 的结果/错误。

### P3-16〔疑似，低概率〕组合评价 intent 停在 registered 而账本记录被清时，任务永久 pending、自动恢复反复开窗
- 文件:行号：src/plugins/list-page/batch-lists/ratings.ts:157-160；src/plugins/list-page/batch-lists/executor.ts:127-129
- 证据：`if (intent.phase === 'registered') return; // 已入账的身份不能因为记录暂不可读而重新创建`；drain 找不到记录 → total=0/failed=0 → ratingsComplete 要求 phase success/superseded → 永假。
- 问题与触发路径：用户手动清空操作同步账本（或极端容量淘汰）后，registered 身份既不重建也不推进 → 每轮恢复都判「评价尚未确认」，retryAt 封顶 5 分钟反复触发自动恢复窗。正常保留机制（releaseRetainedOpSync 前不淘汰）下概率低。
- 建议修法：registered 且账本无记录时给出显式终态（superseded + 错误说明）或提供人工裁决入口，避免无限重试。

### P3-17〔确定〕首页推荐骨架等待 10 秒超时后静默放弃，无重试/空态提示
- 文件:行号：src/plugins/list-page/weekly-recommend.tsx:30-45
- 证据：`this.supervisor.setTimeout(() => { observer.disconnect(); this.waiting = false; }, 10000);` 超时后无入口、无提示。
- 问题与触发路径：弱网下推荐区 10 秒后才渲染 → 「每周推荐」入口永不出现，用户无从知晓功能存在。
- 建议修法：超时后保留低频重试（如 30 秒一次）或在侧栏显示禁用态入口+提示。

### P3-18〔疑似，理论〕weekly-recommend destroy 在锚点失联时直接丢弃原生推荐内容
- 文件:行号：src/plugins/list-page/weekly-recommend.tsx:174-191
- 证据：`if (this.anchor?.isConnected) {…还原…}` 否则跳过还原，随后 `this.panel?.remove()` 把已移入 panel 的原生 heading/卡片一并删除。
- 问题与触发路径：站点脚本在销毁前替换了推荐容器（锚点 Comment 被移除）→ 原生内容无法还原且随 panel 删除。正常 JavDB 页面不会发生，标注理论。
- 建议修法：锚点失联时把 nodes 追加回 document.body 原容器选择器兜底，而非直接丢弃。

### P3-19〔确定〕计划预览脚注仍写「期1 仅预览，不执行任何写入」，与同面板的执行/撤销按钮矛盾
- 文件:行号：src/plugins/list-reflow/lr-plan.ts:100-102
- 证据：`div('jhs-reflow-plan__note', '期1 仅预览，不执行任何写入；搬运顺序优化与执行为期2 内容。')`
- 问题与触发路径：期2 已上线（执行整理/中止/续传/撤销按钮俱在），预览仍声明不写入，误导用户对下方按钮行为的判断。
- 建议修法：更新为「预览不写入；点击执行整理后先试运行再确认」之类与现状一致的文案。

### P3-20〔确定〕清单枚举 MAX_PAGES=200 静默截断，超大规模组基于不完整数据规划
- 文件:行号：src/plugins/list-reflow/lr-data.ts:13、71-93、147-165
- 证据：`for (let page = 0; url && page < MAX_PAGES; page++)` 达上限直接退出，无警告。
- 问题与触发路径：单清单 >200 页（约 4000+ 部）或 /users/lists >200 页时枚举不全 → 压实计划把未枚举影片视为不存在，目标分布失真（执行本身不丢片，但结果与预览承诺不符）。
- 建议修法：达上限时 setStatus 警告并在计划中标注「数据可能不完整」，或允许用户提高上限。

### P3-21〔确定〕reflow 运行参数 `Number(x) || 默认` 把显式 0 当未设置
- 文件:行号：src/plugins/list-reflow/lr-panel.tsx:259-263、398-399
- 证据：`const interval = Number(settings.reflowInterval) || 400;`（trialCount/batchSize/maxRetry 同型）。
- 问题与触发路径：用户在设置里填 0（如想要无间隔试运行）→ 实际回落 400/10/20/3，与输入不符且无提示。
- 建议修法：用 `Number.isFinite(n) && n > 0 ? n : 默认` 显式校验，或在设置侧禁止 0 并说明。

### P3-22〔确定〕执行完成后 execButton 重新可用且计划不失效，可重复执行已完成的 stale 计划
- 文件:行号：src/plugins/list-reflow/lr-panel.tsx:235-247、350-359
- 证据：finishExecution 把 execButton.disabled=false/hidden=false；plan 变量不更新不清空。
- 问题与触发路径：完成后再次点「执行整理」→ 对已执行 moves 重放（服务端幂等 no-op），报告却按全量搬运计数，用户误以为又搬了一遍；若期间清单已变化，stale 计划与现状不符。
- 建议修法：完成后将 execButton 文案改「重新生成计划后执行」或禁用直至重新生成计划。

### P3-23〔确定〕执行限速 sleep 不感知 abort，中止响应最长延迟 currentInterval（退避 ×8）
- 文件:行号：src/plugins/list-reflow/lr-execute.ts:80-82、260
- 证据：`if (i + 1 < end && !signal.aborted) await sleep(currentInterval);` sleep 为纯 setTimeout。
- 问题与触发路径：退避档 3 时 interval=400×8=3.2 秒，点「中止」后最多 3.2 秒才停（状态已显示「正在中止…」）。
- 建议修法：sleep 改为可被 signal 唤醒（参照 executor.ts:193-198 的 abort-listener 模式）。

### P3-24〔确定〕reflow 恢复日志单键 'current'：新执行静默覆盖旧会话；rollback 日志从不清理
- 文件:行号：src/plugins/list-reflow/lr-journal.ts:48-57、78-95；src/plugins/list-reflow/lr-panel.tsx:418
- 证据：saveJournal 固定写 ('reflowJournal','current')；clearRollback 存在但全仓库无调用方（撤销后也不清）。
- 问题与触发路径：①存在 A 组暂停日志时在 B 组开始新执行 → A 的续传指针被覆盖丢失（rollback 仍在但无 journal 引导）；②每次执行/撤销后 rollback 列表永久累积，持久存储缓慢增长。
- 建议修法：开始新执行前检测既有可续传日志并提示；撤销完成/新会话确认后清理对应 rollback。

### P3-25〔确定〕ListReflowPlugin 无 destroy/TaskSupervisor，面板异步循环在插件销毁后继续
- 文件:行号：src/plugins/list-reflow/list-reflow-plugin.ts:26-58；src/plugins/list-reflow/lr-panel.tsx:119-423
- 证据：插件未覆写 destroy；initReflowPanel 的 fetchAllUserLists/runPlanPreview/executeCompactionPlan 均无中止接线，execSignal 只由面板按钮置位。
- 问题与触发路径：beforeunload destroyAll 时识别/枚举/执行循环仍在跑（页面卸载兜底，影响小）；与其余 12 个资源密集型插件的 supervisor 管理口径不一致。
- 建议修法：插件持 supervisor，destroy 时置 execSignal.aborted 并 abort 识别/枚举（需给 fetch 链路传 signal）。

### P3-26〔确定〕reflow 进度条无 role=progressbar/aria-valuenow，状态文本无 aria-live
- 文件:行号：src/components/list-reflow/reflow-panel.tsx:21-33
- 证据：进度为纯 div + span；`data-reflow-status` 无 role=status/aria-live。
- 问题与触发路径：屏幕阅读器用户得不到执行进度播报（对照 batch-lists-dialog.tsx:95-97 的 role=status + progress 元素，本面板缺失）。
- 建议修法：进度条加 role=progressbar + aria-valuemin/max/now（updateProgress 同步），状态区加 aria-live=polite。

### P3-27〔确定〕drainBatchRatings 的 onProgress total 估算随每轮重读波动，进度可能回跳
- 文件:行号：src/plugins/list-page/lp-batch-sync.ts:272、277、316
- 证据：`onProgress?.(result.succeeded + result.failed, result.total + records.length - 1, result.failed)` —— records 每轮重读，其他标签页新增/完成记录会改变 total。
- 问题与触发路径：批量清单进度窗的「视频处理 x/y」分母在执行中跳动（跨标签页并发时尤甚），观感不稳定。
- 建议修法：首轮固定 total 快照，后续只增不减（或标注「约」）。

### P3-28〔疑似，低概率〕checkDom 观察器在异步处理期间 disconnect，该窗口内新增的直接子节点变更被漏掉
- 文件:行号：src/plugins/list-page-plugin.tsx:258-271
- 证据：回调先 `observer.disconnect()`，await doFilter/sortItems 完成后才在 finally 重新 observe；期间容器直接子节点的 childList 变更不触发回调。
- 问题与触发路径：其他插件恰在过滤 await 间隙向列表容器插入/移除直接子卡片 → 这些卡片不被过滤/不补勾选框，直到下一次变更。防递归的刻意取舍，窗口短、概率低。
- 建议修法：重观察后补一次轻量 syncBatchCheckboxes/差异检测，或记录 disconnect 期间是否收到过 mutation（takeRecords）。

---

## 四、维度覆盖说明（含「无发现」声明）

- **hover/focus/active/disabled/loading 态**：发现 P2-6、P3-8、P3-10、P3-11、P3-26；批量清单选择窗/进度窗的 disabled/loading/空态/错误态本身完备（BatchListsPicker loading role=status、空态文案、error role=alert、fieldset disabled），该部分无发现。
- **移动端点击目标 <44px / cursor affordance / 文本溢出 / 焦点环样式 / z-index 字面量**：依赖 CSS 文件（lp-batch.css、batch-lists.css、weekly-recommend.css、list-reflow.css 等），均不在本次指定文件范围，**无法判定，未报告**（不臆测）。组件层面未见内联尺寸/光标声明。
- **仅图标控件无可访问名**：P3-10（星星）；勾选框（aria-label+title）、侧栏/工具栏文字按钮、悬浮按钮（title+文本）、推荐入口/关闭按钮（aria-label）均有可访问名，其余无发现。
- **label 关联**：BatchRatingControls/搜索框/progress 均 htmlFor 正确，checkbox 有 label 包裹，**无发现**。
- **弹窗 ESC/焦点管理**：批量清单原生 dialog 的 ESC 门闩、最小化/展开焦点、returnFocus、beforeunload 守卫设计完备（dialog.tsx），**该部分无发现**；问题集中在 P2-6（焦点被进度重建打断）、P2-7（layer 确认 ESC 卡死）、P3-13。每周推荐浮层 ESC/外点关闭/焦点归还完备，无发现。
- **破坏性操作无确认**：P2-5（批量拉黑）；批量清单执行/续传/撤销、reflow 执行/续传/撤销均有 utils.q 确认，**其余无发现**。
- **仅颜色表达状态**：勾选态白色对号+卡片描边、reflow「已满/裸名」文字旗标、进度 ✓/✗/⚠ 均双手段表态，**无发现**。
- **按钮层级混乱**：侧栏（不依赖选择）/浮出条（依赖选择）分层清晰，a-primary/a-normal 层级一致，**无发现**。
- **toast 滥用**：P2-2/P2-3 的坏卡 toast 连带问题；reportResult/finish 的汇总 toast 口径合理，**其余无发现**。
- **空态/错误态缺失**：P3-17（推荐超时无空态）；清单选择窗空态/错误态、reflow 状态行错误态完备，**其余无发现**。
- **键盘不可达**：P2-6、P2-7、P3-8、P3-10；勾选框原生 input 保留键盘可达，**其余无发现**。
- **隐藏交互可发现性**：星级有容器 title 说明；双击/右键芯片交互在 filter-chips（范围外），本域**无发现**。
- **监听器/Observer/定时器释放**：P2-1、P3-1、P3-25；batch-lists/recovery/weekly-recommend 的 supervisor 接线完备，**其余无发现**。
- **异步竞态/过期闭包**：P1-1、P2-2、P2-3、P3-5、P3-28；refreshRecommendationItems 串行链、drain 的修订号重读、executor 的 refresh/observePause 重读设计完备，**其余无发现**。
- **错误吞掉**：P3-2、P3-15；未发现空 catch 掩盖关键路径（enqueueIfServerSyncEnabled 的 catch 有注释说明默认口径），**其余无发现**。
- **null/undefined DOM 访问**：P2-11、P3-4；dialog/panel 的非空断言均有组件结构保证，**其余无发现**。
- **jQuery/DOM 混用**：replaceHdImg 对 jQuery/NodeList 双态处理正确（lp-dom.ts:106-110），**无发现**。
- **off-by-one/比较符**：lr-planner 容量分配、executor 计数、journal 校验逐条推演未见错误，**无发现**。
- **floating Promise**：P3-2；其余 async 委托均有 catch 或上层接管，**无发现**。
- **缓存失效缺口**：matchesLocal/localValue 每次清 carListCache 重读，**无发现**。
- **BroadcastChannel/GM 监听泄漏**：P2-1；recovery 的 window/online/visibilitychange 经 supervisor 释放，**其余无发现**。
- **MutationObserver 递归**：weekly-recommend 快照只比身份/href/日期、attributeFilter 避开脚本自写属性，checkDom disconnect 防递归，**无发现**（P3-28 是漏报方向而非递归）。
- **锁释放路径**：execution/journal/group/association/rating 锁序一致（execution→group→association→journal），withStopPersistence/withBatchListExecutionLock 异常路径均释放，**无发现**（P3-15 是错误覆盖而非泄漏）。
- **边界值（空数组/0/NaN）**：P3-6、P3-21；score NaN 守卫（lp-batch.tsx:257）、空选择守卫、progress max=Math.max(total,1) 均到位，**其余无发现**。
- **筛选交集与显隐裁决**：P2-4、P3-7、P3-9；hide 模式统一 reconcileFilterVisibility、weekly-recommend-filters.destroy 清标记后裁决，**其余无发现**。

---

## 五、已读文件清单（33 文件，全文 Read，无抽样）

1. src/plugins/list-page-plugin.tsx（379 行）
2. src/plugins/list-page/lp-batch.tsx（412 行）
3. src/plugins/list-page/lp-batch-actions.ts（125 行）
4. src/plugins/list-page/lp-batch-state.ts（212 行）
5. src/plugins/list-page/lp-batch-sync.ts（403 行）
6. src/plugins/list-page/lp-dom.ts（190 行）
7. src/plugins/list-page/lp-filter.tsx（299 行）
8. src/plugins/list-page/lp-jump-page.tsx（47 行）
9. src/plugins/list-page/lp-translate.ts（76 行）
10. src/plugins/list-page/weekly-recommend.tsx（192 行）
11. src/plugins/list-page/weekly-recommend-filters.ts（92 行）
12. src/plugins/list-page/batch-lists/dialog.tsx（306 行）
13. src/plugins/list-page/batch-lists/directory.ts（32 行）
14. src/plugins/list-page/batch-lists/execution-state.ts（39 行）
15. src/plugins/list-page/batch-lists/executor.ts（213 行）
16. src/plugins/list-page/batch-lists/groups.ts（166 行）
17. src/plugins/list-page/batch-lists/journal.ts（220 行）
18. src/plugins/list-page/batch-lists/ratings.ts（217 行）
19. src/plugins/list-page/batch-lists/recovery.ts（32 行）
20. src/plugins/list-page/batch-lists/service.ts（181 行）
21. src/plugins/list-page/batch-lists/site.ts（122 行）
22. src/plugins/list-reflow/list-reflow-plugin.ts（58 行）
23. src/plugins/list-reflow/lr-data.ts（167 行）
24. src/plugins/list-reflow/lr-execute.ts（316 行）
25. src/plugins/list-reflow/lr-journal.ts（100 行）
26. src/plugins/list-reflow/lr-panel.tsx（423 行）
27. src/plugins/list-reflow/lr-plan.ts（138 行）
28. src/plugins/list-reflow/lr-planner.ts（142 行）
29. src/plugins/list-reflow/lr-types.ts（84 行）
30. src/components/list-page/batch-lists-dialog.tsx（147 行）
31. src/components/list-page/lp-batch-bar.tsx（171 行）
32. src/components/list-page/weekly-recommend-panel.tsx（22 行）
33. src/components/list-reflow/reflow-panel.tsx（85 行）

辅助查证（非审计对象，仅用于确认语义）：src/core/toast.ts、src/core/util/util-popup.ts、src/core/util/util-status-tag.tsx、src/components/misc/status-tag-html.tsx、src/plugins/video-lists-tag/server/vlt-server-api.ts、src/plugins/detail-page-button/dpb-rating-api.tsx、src/plugins/history-plugin.tsx、src/plugins/setting/setting-form-binder.ts、src/types/batch-lists.ts、src/core/task-supervisor.ts、docs/10-list-management.md、archetype/jhs.user.js（L9107/L9225-9249 对照）、tests/lr-execute.test.ts。
---

### A.7 — G7 完整报告

# JavDB Power Tools 设置/同步面板域 深度审计报告（g07）

- **审计对象**：`src/plugins/setting/`（18 文件）、`src/plugins/setting-plugin.tsx`、`src/components/setting/`（15 文件）、`src/components/setting-panels/`（11 文件），共 45 文件 / 6205 行。
- **方法**：逐文件 Read 全文（不抽样、不以 grep 代读）；对可疑点交叉只读核对 `src/main.tsx`、`src/plugins/base-plugin.ts`、`src/core/storage-manager.ts`、`src/core/backup-extra-storage.ts`、`src/core/util/util-async.ts`、`src/plugins/list-page/lp-batch-sync.ts`、`src/plugins/video-lists-tag/vlt-db.ts`、`src/styles/setting-plugin.css`、`src/components/misc/keyword-label.tsx`、`tests/`、`docs/`（44/54/55）。这些交叉核对仅用于确认触发路径，不属审计范围。
- **只读约束**：未修改仓库内任何文件；仅写本报告。
- **严重度**：P1=功能 bug 或严重影响使用；P2=明显体验缺陷或潜在 bug；P3=轻微改进。标注「疑似」者为需实测/外部依赖才能最终定性的问题；已排除豁免清单（集成脚本 console 跟踪、移植保真冻结、已登记债务、z-index 令牌、doc/55 已修复的开关命中区与 TipIcon 收敛）。

---

## 一、P1（1 条）

### P1-01 第二次及以后打开设置弹窗时，「收藏同步」面板四个按钮全部失效

- **文件:行号**：`src/plugins/setting/jhs-sync/fav-sync-bind.ts:23-24`、`:81-88`；调用方 `src/plugins/setting/setting-form-bind.ts:159-160`；`src/plugins/setting-plugin.tsx:302-317`。
- **证据**：
  ```ts
  // fav-sync-bind.ts:23-24
  /** 是否已绑定（防重复绑定）。 */
  let bound = false;
  // fav-sync-bind.ts:82-87
  export function bindFavSyncPanel(): void {
      if (bound) return;
      bound = true;
      onSyncChange((session) => refreshUi(session));
      $('#fav-sync-start-btn').on('click', ...);   // 其余 resume/pause/reset 同
  ```
  ```ts
  // setting-form-bind.ts:159-160（每次打开弹窗都会执行）
  // 收藏同步面板（doc/214：独立页 + 引擎驱动）
  bindFavSyncPanel();
  ```
  ```ts
  // setting-plugin.tsx:302-310
  layer.open({ type: 1, title: '设置', content: dialogHtml, ...,
      success: (layerEl, layerIndex) => { ... this.loadForm(); this.bindClick(); ... } });
  ```
- **问题与触发路径**：`bindClick()` 在每次 `openSettingDialog` 成功回调中执行，而 `layer.open` 每次都以 `content: dialogHtml` 字符串重建全新 DOM；`bound` 是模块级一次性守卫，导致「开始同步 / 继续同步 / 暂停 / 重置」的 click 处理器只绑定在**第一次**创建的弹窗 DOM 上。第一次关闭弹窗后旧 DOM 被销毁、处理器随之消失；第二次及以后打开，`bindFavSyncPanel()` 直接 return，新 DOM 上的四个按钮点击无任何反应（进度条/统计仍会因首次注册的 `onSyncChange` 订阅而刷新，造成「看起来在动、按钮却全死」的迷惑现象）。同时 `:136-141` 的「有可恢复会话则恢复状态显示」逻辑也只在第一次执行，重开弹窗后暂停中的会话既不显示进度也不显示可恢复状态，直到引擎下一次 emit（若已暂停则永远不 emit）。
- **建议修法**：删除模块级 `bound` 守卫，改为每次 `bindFavSyncPanel()` 都绑定（DOM 每次都是新的，不存在重复绑定）；仅对 `onSyncChange` 订阅保留一次性守卫（用一个独立 `subscribed` 标志），并在每次绑定时调用一次 `refreshUi(getSession())` 恢复当前进度/报告/按钮态。若担心弹窗内其他重复挂载，可用 `$(document).off('.jhsFavSync').on('click.jhsFavSync', '#fav-sync-start-btn', ...)` 事件命名空间 + 委托写法。

---

## 二、P2（16 条）

### P2-01 「总占用」把 DMM 伴生缓存重复计入（缓存面板与清理确认的体积均虚高）

- **文件:行号**：`src/plugins/setting/cache-management.ts:86-98`（`:95-97`）、`:150-158`；`src/plugins/setting-plugin.tsx:110-114`。
- **证据**：
  ```ts
  // cache-management.ts:88-97
  for (const item of plugin.cacheItems) {
      const stats = getCacheStats(item.key);
      totalSize += stats.size;
      ...
  }
  // 联动缓存 jhs_other_site_dmm 的体积也计入总量
  totalSize += getCacheStats('jhs_other_site_dmm').size;
  $('#cache-total-size').text(`总占用 ${formatSize(totalSize)}`);
  ```
  ```ts
  // setting-plugin.tsx:110-114（cacheItems 已包含该键）
  { key: 'jhs_other_site_dmm', text: '🌍 DMM 预览伴生缓存', ... },
  ```
- **问题与触发路径**：`cacheItems` 自 v? 起已包含 `jhs_other_site_dmm`，`refreshAllCacheStats` 的循环已累加一次，随后又无条件再加一次；`handleCleanAllCache`（`:153-158`）同样重复累加。打开「缓存管理」面板，「总占用 X」比真实值多出整个 DMM 伴生缓存体积；点「清理全部缓存」时确认框里的「约 X」同样虚高，误导用户判断代价。条目数（totalCount）未重复，只有体积重复。
- **建议修法**：删除 `:96` 与 `:158` 的补偿累加行（或改为 `if (!plugin.cacheItems.some(i => i.key === 'jhs_other_site_dmm')) totalSize += ...` 的防御写法并注释原因）。

### P2-02 缓存面板头部容器缺少 `display:flex`，`space-between`/`gap` 全部不生效

- **文件:行号**：`src/components/setting-panels/cache-panel.tsx:32-53`。
- **证据**：
  ```tsx
  <div
      style={{
          justifyContent: 'space-between',
          alignItems: 'baseline',
          gap: '12px',
          marginBottom: '12px'
      }}
  >
      <span id="cache-total-size" ... />
      <button id="clean-all" ...>🧨 清理全部缓存</button>
  </div>
  ```
- **问题与触发路径**：该 div 没有 `display: 'flex'`（也没有对应 CSS 类），`justify-content`/`align-items`/`gap` 对块级容器无效。实际渲染是行内 span 与 inline-flex 按钮紧贴排列：总占用与「清理全部缓存」不会被推到两端，也没有 12px 间距；面板头部视觉与其注释意图（左右分置）不符。
- **建议修法**：补 `display: 'flex'`（或抽成带 class 的样式），保留现有 `justifyContent/alignItems/gap`。

### P2-03 侧栏 tab 的 `aria-selected`/roving `tabindex` 不随切换更新（鼠标与方向键均不同步）

- **文件:行号**：`src/components/setting/setting-dialog.tsx:67-195`（初始值）；`src/plugins/setting/setting-form-bind.ts:39-69`（click 切换）、`:73-88`（键盘切换）。
- **证据**：
  ```ts
  // setting-form-bind.ts:39-45 —— click 只改 class 与显隐
  $('.side-menu-item').on('click', function () {
      $('.side-menu-item').removeClass('active');
      $(this).addClass('active');
      $('.content-panel').hide();
      const panelName = $(this).data('panel');
      $('#' + panelName).show();
  ```
  ```ts
  // setting-form-bind.ts:85-87 —— 键盘只改 tabindex，且未改 aria-selected
  $items.attr('tabindex', '-1');
  $next.attr('tabindex', '0');
  $next.trigger('focus').trigger('click');
  ```
  初始渲染（setting-dialog.tsx:83-194）按 `panelName` 给出 `aria-selected` 与 `tabIndex`，但运行时从不更新。
- **问题与触发路径**：打开设置（默认「数据备份」）后用鼠标点「基础配置」，黄色高亮切到基础配置，但读屏软件仍把「数据备份」报告为 selected；再按 Tab，焦点回到「数据备份」而不是当前激活项（roving tabindex 仍是初始值）。用方向键切换同样只移动焦点/tabindex，不更新 `aria-selected`。另外 tab 未设置 `aria-controls`，面板虽有 `role="tabpanel"` + `aria-labelledby`，但双向关联不完整。
- **建议修法**：把「切换面板」收敛为一个函数：同步 `active` 类、`display`、两个 tab 的 `aria-selected`（字符串 'true'/'false'）与 roving `tabindex`；click 与 keydown 都调用它。为每个 tab 增加 `aria-controls="<panelId>"`，面板增加 `tabindex="-1"` 以便聚焦内容。

### P2-04 设置弹层无初始焦点、无焦点陷阱（ESC 已处理，键盘焦点仍留在遮罩后的页面）

- **文件:行号**：`src/plugins/setting-plugin.tsx:302-317`（`:308-316` 的 success 回调）。
- **证据**：
  ```ts
  success: (layerEl: HTMLElement, layerIndex: number) => {
      $(layerEl).find('.layui-layer-content').css('position', 'relative');
      this.loadForm();
      this.bindClick();
      utils.setupEscClose(layerIndex);
      if (callback) callback();
  }
  ```
- **问题与触发路径**：success 回调只做 CSS、表单加载、事件绑定与 ESC 注册，没有把焦点移入弹层、没有限制 Tab 在弹层内循环、关闭后也不恢复触发元素焦点。纯键盘用户打开设置后，焦点仍在导航栏的「设置」链接上，按 Tab 会继续遍历遮罩后的页面元素（可误操作背景），无法可靠到达弹层内的侧栏与表单。
- **建议修法**：打开时聚焦当前 `role=tab` 的侧栏项（`tabIndex=0` 的那个）或弹层容器；在弹层根节点上实现 Tab 首尾焦点循环（keydown 捕获 Tab）；关闭回调恢复打开前的 `document.activeElement`。可抽为通用 `utils.setupModalFocus(layerEl)`。

### P2-05 除开关行外，设置行标签均未与控件关联；关键词输入框完全无可访问名

- **文件:行号**：`src/components/setting/setting-row.tsx:22-27,34-43`（`controlId` 可选）；未传 `controlId` 的代表性调用：`src/components/setting-panels/base-panel.tsx:39-41`（waitCheckCount）、`:42-47`（tagPosition）、`:48-56`（movieShowType）、`:65-72`（videoQuality）、`:73-81`（reviewCount）、`:98-100`（httpTimeout）、`:101-103`（httpRetryCount）、`:114-119`（enableClog）、`:120-122`（clogMsgCount）；`backup-panel.tsx:57-72`（webDavUrl/Username/Password/backupPassword）、`:86-104`（gitApiUrl/Repo/Branch/Token）、`:127-133`（credentialIdDisplay）；`domain-panel.tsx:31-36`；`list-manager-panel.tsx:45-50`、`:71-83`、`:95-118`、`:152-157`；`preload-panel.tsx:44-61`；`filter-panel.tsx:33-38`（`.keyword-input` 无 id、无 label）；`list-manager-panel.tsx:57-62`、`:133-138`（同类输入框）。
- **证据**：
  ```tsx
  // setting-row.tsx:37-40
  <span className="setting-label">
      {controlId ? <label htmlFor={controlId}>{label}</label> : label}
      {tooltip ? <TipIcon tip={tooltip} /> : null}
  </span>
  ```
  ```tsx
  // base-panel.tsx:39-41 —— 未传 controlId
  <SettingRow label="打开待鉴定|已收藏 窗口数:">
      <SettingInput id="waitCheckCount" type="number" min="1" max="20" />
  </SettingRow>
  ```
- **问题与触发路径**：doc/55 只给开关类行补了 `controlId`（SettingToggle 与 batchOperationConcurrency），其余文本框/下拉/颜色/数字输入全部是纯文本标签：点「服务地址:」不会聚焦输入框，读屏软件把输入框读成「编辑框」而没有任何名称。关键词输入框（屏蔽词、不参与合并清单名、受保护关键词）连 id 都没有，仅靠 placeholder，读屏与表单自动填充均无名称。`SettingCheckbox` 自包裹 label，不受影响。
- **建议修法**：给每个输入/下拉分配已有 id 并传 `controlId={id}`；关键词输入框加 `id` + 可见 label 或 `aria-label`（如 `aria-label="屏蔽关键词"`）。可在 `SettingRow` 内提供 `label` 包裹式渲染选项，减少逐处改动。`SettingColorRow`（两个控件）给数值框与颜色框加 `aria-label`（如「边框宽度」「边框颜色」）。

### P2-06 面板操作按钮全部是「无 href 的 `<a>`」，键盘不可达且禁用语义缺失

- **文件:行号**：`src/components/setting/setting-button.tsx:26-31`；`src/components/setting/cache-item-html.tsx:57-91`；`src/components/setting-panels/filter-panel.tsx:39-42`；`src/components/setting-panels/list-manager-panel.tsx:63-66`、`:139-142`；禁用态实现 `src/plugins/setting/jhs-sync/fav-sync-bind.ts:72-78`。
- **证据**：
  ```tsx
  // setting-button.tsx:27-30
  <a id={id} className={`jhs-btn jhs-btn--${color}`}>
      {children}
  </a>
  ```
  ```ts
  // fav-sync-bind.ts:73-78 —— 用 pointer-events + opacity 充当禁用
  $('#fav-sync-start-btn').css({ 'pointer-events': running ? 'none' : '', opacity: running ? '0.5' : '' });
  ```
- **问题与触发路径**：无 `href` 的 `<a>` 不在 Tab 序列中，也没有 `role="button"`/`tabindex`/Enter-Space 处理，因此「导入数据 / 导出数据 / 查看备份 / 备份数据 / 开始同步 / 继续 / 暂停 / 重置 / VLT 导入导出 / MissAV 三个按钮 / 缓存卡片三按钮 / 添加关键词标签」全部只能用鼠标操作。`pointer-events:none` 的禁用态对键盘/读屏不可见（无 `disabled`/`aria-disabled`），若未来补上 Tab 可达会出现「看起来禁用却可激活」的问题。
- **建议修法**：把 `SettingButton` 改为 `<button type="button">`（CSS 已按 .jhs-btn 适配，`text-decoration:none` 与子 span 继承色不受影响）；行内/卡片按钮同样改 `<button>`；禁用态统一用 `disabled` 属性（或 `aria-disabled` + 处理器内 return），样式继续复用 `.jhs-btn:disabled`。

### P2-07 弹窗打开后「保存设置」立即可点，而 `loadForm()` 未被 await —— 加载窗口内保存会用空值覆盖真实设置

- **文件:行号**：`src/plugins/setting-plugin.tsx:308-316`；`src/plugins/setting/setting-form-load.ts:194-273`（读取侧 `:196-212`、`:237-244`）。
- **证据**：
  ```ts
  success: (layerEl, layerIndex) => {
      ...
      this.loadForm();     // async，未 await，也无 rejection 处理
      this.bindClick();    // 保存按钮立即绑定
      ...
  }
  ```
  ```ts
  // saveForm 无任何「表单已加载」守卫，直接读 DOM
  settings.waitCheckCount = $('#waitCheckCount').val();
  settings.highlightedTagNumber = $('#highlightedTagNumber').val();
  ```
- **问题与触发路径**：`loadForm` 需要 await `storageManager.getSetting()`、`OtherSitePlugin.getMissAvUrl()/getSupJavUrl()`、`getTitleFilterKeyword()` 等多段异步；弹窗 DOM 渲染完成时输入框尚无值（数字框空、下拉为第一项）。若用户在加载完成前点「保存设置」（快速连点、低端设备/慢存储时窗口可达数百毫秒），`saveForm` 会把空字符串/首项值写回 settings（例如 waitCheckCount=''、highlightedTagNumber=''、videoQuality=首个画质），造成真实配置丢失。`loadForm` 若 reject（如 getSetting 失败），后半段表单与关键词容器绑定永不执行，且无任何错误提示。
- **建议修法**：`success` 中 `await this.loadForm()` 后再 `bindClick()`，保存按钮初始 `disabled`、加载完成后启用；给 `loadForm` 加 `.catch` + `show.error`；`saveForm` 内对空值做兜底（空字符串不覆盖原值）。

### P2-08 数值设置全部以原始字符串保存，min/max 不校验、空值/0/负数可落库，读取侧靠 `||` 静默漂移

- **文件:行号**：`src/plugins/setting/setting-form-load.ts:196-212`（`:200-206` 等）、`:237-244`、`:251-269`；对照读取侧 `:62-76`、`:134-136`、`:151-160`；`src/plugins/setting/setting-form-bind.ts:144-153`。
- **证据**：
  ```ts
  // saveForm:196-206 —— 原样存 .val()
  settings.videoQuality = $('#videoQuality').val();
  settings.reviewCount = $('#reviewCount').val();
  settings.waitCheckCount = $('#waitCheckCount').val();
  settings.highlightedTagNumber = $('#highlightedTagNumber').val();
  settings.httpTimeout = $('#httpTimeout').val();
  settings.httpRetryCount = $('#httpRetryCount').val();
  settings.clogMsgCount = $('#clogMsgCount').val();
  // saveForm:242-244 —— 预加载同样是字符串
  settings.preloadDebounce = $('#preloadDebounce').val();
  settings.preloadConcurrency = $('#preloadConcurrency').val();
  settings.preloadCacheTTL = $('#preloadCacheTTL').val();
  ```
  ```ts
  // loadForm:74-75 —— 读取侧用 || 兜底，0 被当成缺省
  $('#httpTimeout').val(settings.httpTimeout || 5000);
  $('#httpRetryCount').val(settings.httpRetryCount || 3);
  // loadForm:136 —— ?? 不会兜住空字符串
  $('#preloadCacheTTL').val(settings.preloadCacheTTL ?? 0);
  ```
- **问题与触发路径**：HTML `min/max` 只约束数字微调按钮，手动输入可越界；清空数字框会存 `''`。触发路径一：清空「请求超时时间」保存 → 存 `''` → 下次打开显示 5000（`||` 兜底），用户以为保存的是「无/默认」，实际值被静默改写。触发路径二：`preloadCacheTTL` 存 `''` 时 `?? 0` 不生效，`''` 原样进入预加载 TTL 判断（`''` 参与数值比较为 0/false，行为取决于消费方，存在语义偏差）。触发路径三：`highlightedTagNumber=''` 时 `updateBorder` 拼出 `px solid ...` 无效 CSS，预览边框不变且无反馈。触发路径四：`waitCheckCount`/`clogMsgCount` 等被存为字符串，任何直接 `settings.x` 参与算术的消费方会得到字符串运算或 NaN。
- **建议修法**：saveForm 内对每个数值项统一 `const n = Number(v)`，再 `clamp` 到面板 min/max（与 HTML 属性同源常量），非法输入阻止保存并 `show.error` 指明字段；把 `preloadCacheTTL` 读取改为 `?? 0` 前先归一（`Number.isFinite`）；`SettingColorRow` 的宽度框加 `min/max/step`。

### P2-09 WebDav/Git 手动备份在 `try` 之外 await 数据构造——失败时无提示、按钮像「没反应」

- **文件:行号**：`src/plugins/setting/webdav-operations.ts:73-89`（`:76-78` 在 try 外）；`src/plugins/setting/git-operations.ts:98-114`（`:101-104` 在 try 外）；绑定方 `src/plugins/setting/setting-form-bind.ts:91-94`。
- **证据**：
  ```ts
  // webdav-operations.ts:73-84
  export async function backupDataByWebDav(plugin: SettingPlugin): Promise<void> {
      const creds = getWebDavCredentials();
      if (!creds) return;
      const settings = await storageManager.getSetting();          // ← try 外
      const fileName = utils.getNowStr('_', '_') + '.json';
      const exportText = JSON.stringify(await buildBackupPayload(settings)); // ← try 外
      try {
          await withLoading(async () => { ... show.ok('备份完成'); });
      } catch (err) { ... show.error(String(err)); }
  }
  ```
  ```ts
  // setting-form-bind.ts:91-94 —— 返回值被忽略
  $('#webdavBackupBtn').on('click', () => backupDataByWebDav(plugin));
  $('#gitBackupBtn').on('click', () => backupDataByGit(plugin));
  ```
- **问题与触发路径**：`getSetting` / `buildBackupPayload`（内部还会 `storageManager.exportData()` + `flushPersistentData()`）一旦 reject（IndexedDB 配额、迁移失败、持久数据 flush 失败），错误发生在 try 之外，绑定方的箭头函数不消费 Promise → unhandled rejection，用户看到的是：点击「备份数据」没有任何 loading、没有任何 toast，疑似按钮失效；错误只留在 devtools。
- **建议修法**：把 `getSetting`/`buildBackupPayload` 移入 try（或把整个函数体包进 try/catch），统一 `show.error('备份失败: ' + ...)`；绑定处补 `.catch`（或直接 `void fn().catch(...)`）。

### P2-10 旧版 `settings.backupPassword` 迁移后未被清除——备份口令会以明文随每次导出/云备份外发

- **文件:行号**：`src/plugins/setting/setting-form-load.ts:78-88`（`:81` 读取旧值并迁移到 GM）、`:223-226`（只删除 WebDav 三项）；`src/core/storage-manager.ts:373-381`；`src/plugins/setting/webdav-operations.ts:76-78`；`src/plugins/setting/git-operations.ts:101-104`。
- **证据**：
  ```ts
  // loadForm:81 —— 读旧字段并回填（说明旧格式确实存在于 settings）
  const backupPwd = GM_getValue(GM_KEY_BACKUP_PASSWORD, '') || settings.backupPassword || '';
  ...
  // saveForm:223-226 —— 只清了 WebDav 三件套
  // 清除旧凭据字段（一次性迁移）
  delete settings.webDavUrl;
  delete settings.webDavUsername;
  delete settings.webDavPassword;
  // settings.backupPassword 漏删
  ```
  ```ts
  // storage-manager.ts:373-381 —— 导出遍历全部 forage 键
  async exportData(): Promise<Record<string, unknown>> {
      const data: Record<string, unknown> = {};
      await this.forage.iterate((value: unknown, key: string) => { data[key] = value; });
  ```
- **问题与触发路径**：老版本把「备份口令」存在 settings 里；`loadForm` 会把它迁移到 GM 私有存储，但 `saveForm` 的「清除旧凭据字段」只删了 WebDav 三项，未删 `settings.backupPassword`。此后每次 `exportData()` / `buildBackupPayload()` / WebDav / Git 备份都会把该口令原样带入备份 JSON（WebDav/Git 手动备份是明文上传），形成「加密口令随加密/明文备份一起外发」的凭据泄漏；同时 `settings` 里长期保留明文口令。
- **建议修法**：在 saveForm 的迁移块补 `delete settings.backupPassword;`（并加一次性迁移校验：GM 已存在才删除），或在 storage 迁移中统一清除。

### P2-11 「收藏同步」面板隐藏了保存按钮，但面板内的「同步请求间隔」只能靠保存按钮落库——修改后必然丢失

- **文件:行号**：`src/components/setting-panels/fav-sync-panel.tsx:40-45`（输入框）；`src/plugins/setting/setting-form-bind.ts:53-58`（隐藏 saveBtn）；`src/plugins/setting/setting-form-load.ts:155`（回填）、`:259`（仅在 saveForm 中读取）。
- **证据**：
  ```ts
  // setting-form-bind.ts:55-58
  } else if (panelName === 'fav-sync-panel') {
      $('#saveBtn').hide();
  }
  ```
  ```ts
  // setting-form-load.ts:259 —— 唯一的落库路径在 saveForm
  settings.jhsSyncInterval = Number($('#favSyncInterval').val()) || 500;
  ```
- **问题与触发路径**：面板自身没有任何 change 即时保存绑定（不像快捷设置面板逐项 `saveSettingItem`），而切换面板时 `#saveBtn` 被隐藏；用户在本面板改完「同步请求间隔」后关闭弹窗，值未保存，重开即恢复旧值。只有「切到基础配置 → 保存设置」这条隐藏路径能落库，属于设置项保存路径断裂。
- **建议修法**：给 `#favSyncInterval` 增加 change 即时保存（与快捷面板一致），或在本面板显示保存按钮；二选一，避免「可编辑但不可保存」的表单。

### P2-12 同步引擎进入 `error` 终态后不可恢复：一次瞬时抓取失败即报废整个会话，只能重置从头开始

- **文件:行号**：`src/plugins/setting/jhs-sync/sync-engine.ts:289-297`；`src/plugins/setting/jhs-sync/sync-session.ts:113-120`；`src/plugins/setting/jhs-sync/fav-sync-bind.ts:74-77`、`:109-118`；`src/plugins/setting/jhs-sync/sync-common.ts:14-32`。
- **证据**：
  ```ts
  // sync-engine.ts:289-297
  } catch (err) {
      session.phase = 'error';
      session.errorMsg = err instanceof Error ? err.message : String(err);
      saveSession(session);
      emit();
      stopTimer();
  }
  ```
  ```ts
  // sync-session.ts:114-119
  export function isResumable(session: SyncSession): boolean {
      return session.phase !== 'idle' && session.phase !== 'done' && session.phase !== 'error';
  }
  ```
- **问题与触发路径**：`execute` 阶段逐条 catch（单条失败只记 failed），但 `fetch-want`/`fetch-watched` 阶段任何一次 `requestSite` 失败（15s 超时、偶发 5xx、Cloudflare 瞬时拦截）都会让 phase 变 `error` 并停表；而 `isResumable` 明确排除 `error`，「继续同步」按钮保持禁用，用户只能「重置」（清空会话）再从第 1 页重抓。对宣称支持 5 万+ 条目、几百页抓取的场景，一次瞬时失败即全部作废，体验与可靠性都严重受损。
- **建议修法**：抓取阶段的单页请求加有限重试（指数退避，3 次）后再进 error；或允许从 `error` 恢复（`isResumable` 不排除 error，继续时重试当前页），并在报告里区分「可重试错误」与「致命错误」。

### P2-13 SYNC_PAGE_LIMIT 达到 200 页时静默切换阶段，不提示截断，"同步完成"可能建立在不完整的远端列表上

- **文件:行号**：`src/plugins/setting/jhs-sync/sync-common.ts:34-35`；`src/plugins/setting/jhs-sync/sync-engine.ts:216-235`、`:236-255`；文案 `:364-375`。
- **证据**：
  ```ts
  // sync-common.ts:34-35
  /** 抓取 want/watched 列表的最大页数保护。 */
  export const SYNC_PAGE_LIMIT = 200;
  ```
  ```ts
  // sync-engine.ts:220-224
  if (session.wantPage >= SYNC_PAGE_LIMIT) {
      session.phase = 'fetch-watched';
      saveSession(session);
      emit();
      break;
  }
  ```
- **问题与触发路径**：命中 200 页上限时只是静默跳到下一阶段，不记录任何「截断」标记，`getPhaseLabel`/完成报告也不提示。当用户收藏/已看列表超过 200 页（面板文案宣称「支持 5 万+ 条目」），`javdbWant/javdbWatched` 只含前 200 页：方向 3/4 漏掉远端条目（不会被拉回本地）；方向 1/2 把远端已有条目误判为「网站无」而重复推送。最终仍显示「同步完成」，用户无从得知结果不完整。（每页条数取决于站点，截断行为本身已由代码确认；「200 页是否覆盖 5 万+」需按站点实际分页实测。）
- **建议修法**：命中上限时在 `session` 记录 `truncated: true`（或 conflicts/warnings），完成报告与阶段文案明确提示「列表超过上限，仅同步前 N 页」；或改为跟随 `nextUrl` 直到无下一页（上限只作安全阀并在触发时告警）。

### P2-14 Git 备份列表对每个文件单独请求 commit 时间（N+1、无并发上限），文件多时易触发限流/长时间等待

- **文件:行号**：`src/plugins/setting/git-backup-client.ts:298-308`（`fetchLastCommitDate` 见 `:247-261`）。
- **证据**：
  ```ts
  const items = await Promise.all(
      files.map(async (entry) => ({
          fileId: entry.name,
          name: entry.name,
          size: entry.size,
          createTime: await this.fetchLastCommitDate(folder, entry.name)   // 每文件一次 commits API
      }))
  );
  ```
- **问题与触发路径**：`getBackupList` 先取 contents 列表，再对**每个文件**并发发一次 `/repos/.../commits?path=...`。手动备份按天累积后（自动备份只覆盖一个文件，但手动备份会堆叠），几十个文件会瞬间打出几十个并发请求：GitHub 二级限流（429/403）风险高，失败时 `fetchLastCommitDate` 静默返回空串（日期列显示当前时间），列表打开也会明显变慢；加载期间全局 loading 一直挂着。
- **建议修法**：限制并发（如 3–5 个 worker），或直接用 contents 响应无法给出 commit 时间时改为「按文件名时间」显示（备份文件名本身含时间戳），仅在用户展开某行时再查；对 403/429 给出明确提示而不是静默空串。

### P2-15 「操作同步」表格对 success/running 行也显示重试/取消；对成功行点重试会重新入队推送

- **文件:行号**：`src/components/setting/op-sync-table.tsx:109-126`；`src/plugins/setting/setting-form-bind.ts:124-132`、`:180-201`；`src/plugins/list-page/lp-batch-sync.ts:383-387`（`retryOpSync` 不看状态直接入队）。
- **证据**：
  ```tsx
  <td className="op-sync-ops">
      <button ... data-act="retry" title="重新入队推送该操作到网站">↻ 重试</button>
      <button ... data-act="cancel" title="取消该条同步记录（不回滚本地状态）">✕ 取消</button>
  </td>
  ```
  ```ts
  export async function retryOpSync(record): Promise<boolean> {
      return await enqueueBatchPush([record], toBatchPushKind(record.kind), record.score, {...}) > 0;
  }
  ```
- **问题与触发路径**：每行无论 `state` 是 pending/running/success/failed/cancelled 都渲染两个按钮。对 `success` 行点「重试」会再次入队并重放远端写（收藏为幂等 POST，但「已读」是创建评价的 POST，重复提交可能产生第二条评价或被服务端拒绝 → 记录被改成 failed，反而丢失成功状态）；对 `cancelled` 行点「重试」语义也自相矛盾。对 `running` 行点「取消」会从内存队列移除并置 cancelled，但已发出的请求无法撤回（回执可能随后覆盖或产生不一致）。
- **建议修法**：按状态渲染动作：`failed`（及 pending 且未在队列）→ 重试；`pending/running` → 取消；`success` → 只显示状态/隐藏按钮；处理函数里对 `success`/`cancelled` 的 retry 做显式拒绝或二次确认。服务端是否会重复创建评价需实测确认（疑似）。

### P2-16 「清理已结束」一键删除失败记录且无确认；失败记录本是容量淘汰刻意保留的恢复线索

- **文件:行号**：`src/plugins/setting/setting-form-bind.ts:119-123`；`src/plugins/setting/jhs-sync/op-sync-records.ts:60-67`（`TERMINAL_STATES` 含 failed）、`:188-209`（淘汰只清 success/cancelled）、`:382-397`；按钮文案 `src/components/setting-panels/op-sync-panel.tsx:49-51`。
- **证据**：
  ```ts
  // op-sync-records.ts:66-67
  const TERMINAL_STATES: readonly OpSyncState[] = ['success', 'failed', 'cancelled'];
  // :388-397
  export function clearOpSyncTerminal(): number {
      const records = refreshOpSyncRecords();
      const next = records.filter((r) => r.retained || !TERMINAL_STATES.includes(r.state));
  ```
  ```ts
  // setting-form-bind.ts:119-123 —— 无 utils.q 确认
  $('#op-sync-clear-btn').on('click', async () => {
      const removed = await withRatingStateLock(() => clearOpSyncTerminal());
      plugin.refreshOpSync();
      show.ok(removed > 0 ? `已清理 ${removed} 条已结束记录` : '没有已结束的记录');
  });
  ```
- **问题与触发路径**：按钮名「清理已结束」在用户理解中接近「清理成功记录」，实际会把 `failed` 一并删除；`persist()` 的容量淘汰故意只删 success/cancelled（注释「失败仍需恢复，不可自动丢弃」），说明失败记录是有意保留的恢复线索，但这里单击即永久删除且无确认、无撤销。误点后用户失去「哪些操作失败、失败原因」的唯一持久痕迹。
- **建议修法**：对「清理已结束」加 `utils.q` 确认并写明「将删除 X 条成功/Y 条失败记录」；或把失败记录从本按钮排除，另设「清理失败记录」并二次确认。

---

## 三、P3（32 条）

### P3-01 主操作按钮高度 34px，低于移动端 44px 命中区建议

- **文件:行号**：`src/components/setting/setting-button.tsx:26-31`（渲染 `.jhs-btn`）；支撑证据 `src/styles/setting-plugin.css:274-283`（`height: 34px`）。
- **证据**：`.jhs-btn { height: 34px; padding: 6px 16px; ... }`。
- **问题与触发路径**：设置弹窗在移动端以 90% 高度打开，内部导入/导出/备份/同步按钮均为 34px 高，触控命中区偏小；紧凑变体更小。非本轮新引入，但属体验改进项。
- **建议修法**：移动端媒体查询下将 `.jhs-btn` 提到 44px（或增大上下 padding），保持桌面 34px。

### P3-02 收藏同步统计数字使用 18px 字号，超出项目字号刻度（11/12/13/14/16）

- **文件:行号**：`src/components/setting-panels/fav-sync-panel.tsx:105`、`:109`、`:113`、`:117`。
- **证据**：`<div id="fav-sync-stat-synced" style={{ fontSize: '18px', fontWeight: 700, color: '#16a34a' }}>0</div>`。
- **问题与触发路径**：doc/54 之后新增的收藏同步面板（doc/214）引入 18px，令牌化/刻度之外的第四种数字层级；后续设计系统若收敛字号会漏掉该面板。
- **建议修法**：改为 16px（与统计卡尺寸匹配）或把「统计数字」纳入设计令牌。

### P3-03 收藏同步统计卡标签 `#6c757d` 落在浅色底（对比度约 4.4:1，低于 4.5）

- **文件:行号**：`src/components/setting-panels/fav-sync-panel.tsx:104-119`（标签文本 `:106`、`:110`、`:114`、`:118`；底色 `#f0fdf4/#fef2f2/#f8fafc/#fffbeb`）。
- **证据**：`<div style={{ color: '#6c757d' }}>成功</div>` 位于 `background: '#f0fdf4'` 等浅色卡片内。
- **问题与触发路径**：设计规则明确 `#6c757d` 只在纯白底达标，浅底信息性文本应 `#475569`。四个统计卡的标签文字属于信息性文本，在浅绿/浅红/浅灰/浅黄底上对比度不足。
- **建议修法**：四个标签统一改 `#475569`（或 `var(--jhs-color-text-secondary)` 若其值为深一档）。

### P3-04 收藏同步进度条无 `role="progressbar"`/`aria-valuenow`

- **文件:行号**：`src/components/setting-panels/fav-sync-panel.tsx:64-85`；驱动方 `src/plugins/setting/jhs-sync/fav-sync-bind.ts:33-38`。
- **证据**：`<div id="fav-sync-progress-bar" style={{ height: '100%', width: '0%', ... }} />`，仅以宽度表达进度。
- **问题与触发路径**：读屏用户只能听到阶段文本，无法获知百分比；进度本身也仅以颜色（绿/红）区分成功与错误。
- **建议修法**：给外层容器 `role="progressbar"` + `aria-valuemin/max/now`（`refreshUi` 同步更新 `aria-valuenow`），错误态补 `aria-valuetext="失败"`。

### P3-05 快捷面板「触底加载」分段控件仅用 class/颜色表达选中，无 `aria-pressed`

- **文件:行号**：`src/components/setting/simple-setting-panel.tsx:106-126`；切换逻辑 `src/plugins/setting/setting-form-binder.ts:178-192`。
- **证据**：
  ```tsx
  <div id="autoPageLoadMode" className="jhs-qs-seg" role="group" aria-label="触底加载方式">
      <button type="button" className="jhs-qs-seg-btn" data-value="auto">自动</button>
      <button type="button" className="jhs-qs-seg-btn" data-value="click">点按钮</button>
  </div>
  ```
  选中态仅 `.is-active` class（`:186-187`）。
- **问题与触发路径**：读屏无法区分当前是「自动」还是「点按钮」；状态只靠颜色表达，违反「至少两种手段表态」。容器是 `role=group` 而非 `radiogroup`，语义也不足以表达互斥选择。
- **建议修法**：改用 `role="radiogroup"` + 两个 `role="radio"`/`aria-checked`，或给按钮维护 `aria-pressed`；选中态同时加视觉标记（如左侧对勾/加粗边框）。

### P3-06 禁用复选组上的 `data-tip` 在禁用控件上可能永远不显示（疑似需实测）

- **文件:行号**：`src/plugins/setting/setting-form-binder.ts:148-158`。
- **证据**：
  ```ts
  $filterCheckboxes.prop('disabled', isChecked);
  if (isChecked) {
      $filterCheckboxes.attr('data-tip', '请先关闭显示所有才可点击');
      $('#jhs-qs-filter-group').addClass('is-disabled');
  }
  ```
- **问题与触发路径**：被判定的提示挂在 `disabled` 的 checkbox 上；浏览器对 disabled 表单控件不派发 mouseenter/mouseover，`.is-disabled` 若再设 `pointer-events:none`，tooltip 代理完全收不到事件，用户只看到一组灰掉且无法点击的开关，不知道原因。提示文案因此很可能不可见（需在真实浏览器验证 tooltip 代理的事件绑定方式）。
- **建议修法**：把 `data-tip` 放到包裹容器或组标题上（不禁用/不拦截指针），或在禁用时显示一行可见说明文字。

### P3-07 「开始同步」会静默丢弃已有可恢复会话，确认文案未提示

- **文件:行号**：`src/plugins/setting/jhs-sync/sync-engine.ts:302-310`；`src/plugins/setting/jhs-sync/fav-sync-bind.ts:95-105`。
- **证据**：`startSync()` 内 `session = createSession()` 直接覆盖旧会话；确认框文案只说「将分页抓取…支持暂停/继续」。
- **问题与触发路径**：存在可恢复会话时点「开始同步」而非「继续同步」→ 旧进度被无提示清空。用户可能以为「开始」会自动续接。
- **建议修法**：确认框中检测 `hasResumableSession()` 并追加「将清除现有 N% 进度」；或按钮文案改为「重新开始」。

### P3-08 `resumeSync` 先 emit 后设 timer，短暂窗口内按钮状态与实际运行不符

- **文件:行号**：`src/plugins/setting/jhs-sync/sync-engine.ts:313-321`。
- **证据**：`session = saved; emit(); timer = setInterval(...)`。
- **问题与触发路径**：emit 时 `isRunning()` 仍为 false，`refreshUi` 把「开始」显示为可用、「暂停」显示为禁用；下一次 emit 要等首个 tick（默认 500ms）。在这 ≤500ms 内点「开始同步」会 `startSync()` 覆盖刚恢复的会话（进度丢失）。
- **建议修法**：先设 timer 再 emit。

### P3-09 抓取阶段每页都全量序列化整个会话，5 万+ 条目时是 O(n²) 写放大

- **文件:行号**：`src/plugins/setting/jhs-sync/sync-engine.ts:226-233`、`:246-253`；`src/plugins/setting/jhs-sync/sync-session.ts:102-106`。
- **证据**：每抓一页执行 `session.javdbWant.push(...entries); ... saveSession(session);`，`saveSession` 对含全部累积映射的整个对象 `JSON.stringify` 后写持久存储。
- **问题与触发路径**：n 页 × 每页序列化 O(n) 数据 → 总写入量 O(n²)；几百页、数万条时写入延迟与存储压力明显，可能拖慢 tick、触发配额。
- **建议修法**：增量落库（按页追加到独立命名空间）或降低 checkpoint 频率（每 N 页一次），并在恢复时容忍少量重抓。

### P3-10 文件头注释「每次 tick 后保存 checkpoint」与执行阶段「每 10 条保存」不一致

- **文件:行号**：`src/plugins/setting/jhs-sync/sync-engine.ts:5-8` vs `:277-281`。
- **证据**：头注释「中途退出：每次 tick 后保存 checkpoint」；代码 `if (session.queueDone % 10 === 0 || ...) saveSession(session);` 并有注释「每 10 条保存一次 checkpoint」。
- **问题与触发路径**：中途关页最多丢 9 条执行进度，恢复后这 9 条会被重放（收藏/想看重放基本幂等，「已读」重放可能重复创建评价，需实测）。注释与实现不一致会误导后续维护者按「每 tick 已保存」做安全假设。
- **建议修法**：统一注释为实际策略，并评估执行阶段逐条落库的成本（或对非幂等操作用 revision 防重）。

### P3-11 抓取页解析为空即视为列表结束，站点改版/半渲染时会静默抓空并产出「完成」

- **文件:行号**：`src/plugins/setting/jhs-sync/sync-engine.ts:77-96`（选择器）、`:229-230`、`:249-250`。
- **证据**：
  ```ts
  const { entries, nextUrl } = await fetchOnePage(startUrl);
  session.javdbWant.push(...entries);
  session.wantPage++;
  if (!nextUrl || entries.length === 0) session.phase = 'fetch-watched';
  ```
- **问题与触发路径**：选择器 `.movie-list .item` / `.video-title strong` 一旦因站点改版不匹配，`entries` 为空，逻辑直接判定「没有下一页」，随即进入 compare 并以空远端列表完成「同步」——方向 3/4 什么也不做，方向 1/2 全部按「网站无」重推。无任何异常/告警。（疑似：需真实站点页面验证当前选择器。）
- **建议修法**：首页解析为空且 HTTP 200 时抛错或记录 warning；区分「空列表（合法）」与「结构未匹配」（如检查 `.movie-list` 是否存在）。

### P3-12 抓取阶段进度条封顶 10%，页数多时长时间停在同一数值

- **文件:行号**：`src/plugins/setting/jhs-sync/sync-engine.ts:346-352`。
- **证据**：`case 'fetch-want': return Math.min(10, session.wantPage * 0.5);`（watched 同理 `10 + min(10, ...)`）。
- **问题与触发路径**：`wantPage*0.5` 意味着 20 页就到达 10% 上限；实际列表可能上百页，进度条在 10% 长时间不动，用户误以为卡死（阶段文案仍显示页数，但进度条不反映）。
- **建议修法**：进度按「页数/上限」比例分配，或在无总数时用不定态进度条（indeterminate）+ 阶段文案。

### P3-13 `SettingPlugin` 未覆写 `destroy()`：window 监听、弹窗定时器、回到顶部按钮均无释放路径

- **文件:行号**：`src/plugins/setting-plugin.tsx:95-96`（`simpleSettingHideTimer`）、`:169-183`（schedule/cancel）、`:211-218`（`$(window).resize`）、`:220-237`（委托 mouseenter/leave）、`:241-265`（scroll + 追加到 body 的按钮）；基类 `src/plugins/base-plugin.ts:92`（`destroy(): void {}`）。
- **证据**：类内无 `destroy()` 覆写；`simpleSettingHideTimer` 只在 hide 回调里置空，未在销毁时 `clearTimeout`；`$(window).on('scroll', ...)` 无命名空间/无移除。
- **问题与触发路径**：当前 `beforeunload → destroyAll` 后页面即卸载，泄漏影响小；但一旦插件被动态卸载/重载（或未来改 SPA 路由），监听与定时器会在旧 DOM 上继续执行，且 `scheduleSimpleSettingHide` 可能在弹窗已销毁后访问 DOM。`TaskSupervisor` 管理的其他插件有一致清理约定，本插件是例外。
- **建议修法**：覆写 `destroy()`：清理定时器、`$(window).off('resize.jhsSetting scroll.jhsSetting')`、解绑委托（用命名空间）、移除回到顶部按钮；长期可把 window 监听纳入 TaskSupervisor。

### P3-14 项目自有代码仍用 `console.error/log/warn`（§9.2 要求 clog）

- **文件:行号**：`src/plugins/setting/data-import-export.ts:163-166`（`console.error(err)`）；`src/plugins/setting-plugin.tsx:397`、`:399-402`、`:411`、`:413-416`（`console.log/warn('[JHS 自动备份] ...')`）。
- **证据**：`} catch (err) { console.error(err); show.error('导出数据时出错: ' ...); }`；`console.log('[JHS 自动备份] WebDav 通道完成')` / `console.warn('[JHS 自动备份] WebDav 通道失败:', ...)`。
- **问题与触发路径**：同文件其他分支已用 `clog.error`，此处混用；这些日志不带 `${LOG}`/`%c` 模板、也不属于集成脚本的 devtools 跟踪豁免，面板日志里看不到，devtools 被刷屏。autoBackup 的失败属恢复路径，按 §9.2 应进 clog。
- **建议修法**：导出失败改 `clog.error`；自动备份通道结果改 `clog.log/clog.warn`（保留单行摘要即可）。

### P3-15 `formatSize` 只有 B/KB/MB 三档，GB 级缓存显示为上千 MB

- **文件:行号**：`src/plugins/setting/cache-management.ts:64-69`。
- **证据**：`if (bytes < 1024 * 1024) return \`${(bytes / 1024).toFixed(1)} KB\`; return \`${(bytes / 1024 / 1024).toFixed(1)} MB\`;`。
- **问题与触发路径**：外站预加载缓存在取消上限后可持续增长，2GB 会显示「2048.0 MB」；缓存管理总占用与清理确认文案同样受影响，可读性差。
- **建议修法**：扩展 GB/TB 档（参考 `openFileListDialog` 的 units 循环）。

### P3-16 「查看缓存内容」展开后无关闭入口，只能通过清理动作隐藏

- **文件:行号**：`src/plugins/setting/cache-management.ts:181-188`；容器 `src/components/setting-panels/cache-panel.tsx:73-89`。
- **证据**：`$display.show(); $pre.text(...)`；隐藏只出现在 `handleCleanCache`/`handleCleanAllCache`。
- **问题与触发路径**：点「查看」后 JSON 区域一直显示，再次点另一项会替换内容，但没有「收起」按钮；要收起必须清理某项缓存（副作用），或关闭弹窗。长 JSON 会把面板推长。
- **建议修法**：给 `#cache-data-display` 加「收起」按钮（或再次点「查看」切换显隐）。

### P3-17 单个缓存「清理」无确认，与「清理全部」的确认策略不一致

- **文件:行号**：`src/plugins/setting/cache-management.ts:125-140`（单清）vs `:150-178`（全清，含 `q()` 确认）。
- **证据**：`handleCleanCache` 直接清理并 `show.ok`，无确认；`handleCleanAllCache` 有确认且有「不可撤销」文案。
- **问题与触发路径**：评分缓存单清后需重新发起大量请求重建（全清文案自己也说明了这一代价），单清误点无任何拦截。面板说明「可安全清理」降低了警惕。
- **建议修法**：对 `jdb:rating_cache_v2` 与 `jhs_other_site` 两类大缓存单清时加轻量确认，或提供撤销/重建提示。

### P3-18 关键词添加无去重，重复关键词会生成重复标签并重复落库

- **文件:行号**：`src/plugins/setting/setting-tag-ops.ts:61-69`；读取侧 `src/plugins/setting/setting-form-load.ts:43-57`。
- **证据**：`if (keyword) { addLabelTag(containerSelector, keyword, noun); $input.val(''); }` 未检查 `.keyword-label[data-keyword=...]` 是否已存在。
- **问题与触发路径**：连续两次输入同一屏蔽词/清单名 → 两个标签；保存时 `readKeywordLabels` 产出重复数组，后续过滤/合并逻辑出现重复匹配项，且用户需逐条删除。
- **建议修法**：添加前按 `data-keyword` 精确（或归一化）查重，重复时 focus 已有标签或 toast 提示。

### P3-19 关键词移除确认只显示按空格截断后的第一个词

- **文件:行号**：`src/plugins/setting/setting-tag-ops.ts:46-57`（`:50-53`）。
- **证据**：`const removeKeyword = ($removeBtn.closest('.keyword-label').attr('data-keyword') ?? '').split(' ')[0];` 然后 `utils.q(event, \`是否移除${noun} ${removeKeyword}?\`, ...)`。
- **问题与触发路径**：关键词含空格（如「無修正 合集」）时，确认框只显示「無修正」，用户可能误删同前缀的另一关键词（实际删除的是被点的那条，但文案具有误导性）。
- **建议修法**：不要 `split(' ')[0]`，直接使用完整 `data-keyword`（必要时截断显示用 CSS ellipsis）。

### P3-20 `readKeywordLabels` 会删掉关键词内的 `×` 并折叠空白，保存时可能改写用户输入

- **文件:行号**：`src/plugins/setting/setting-form-load.ts:42-57`。
- **证据**：`.text().replace('×','').replace(/[\r\n]+/g,' ').replace(/\s{2,}/g,' ').trim()`。
- **问题与触发路径**：关键词本身含 `×`（如「A×B」）或连续空格时，读回再保存即被静默改写；这是标签文本→数据的反解析路径，缺一个「删除按钮独立取文本」的隔离（`KeywordLabel` 的 `×` 与关键词同在一个节点内）。
- **建议修法**：从 `.keyword-label` 的 `data-keyword` 属性读值（与写入同源），而不是从渲染文本反推；或读取时 clone 后移除 `.keyword-remove` 再取 text。

### P3-21 备份文件列表弹层固定 `800px` 宽，窄屏/移动端横向溢出

- **文件:行号**：`src/plugins/setting/webdav-operations.ts:131-136`。
- **证据**：`layer.open({ ..., area: ['800px', '70%'], ... })`（设置弹层用了 `utils.getResponsiveArea`，此处未用）。
- **问题与触发路径**：手机上打开「查看备份」，800px 弹层超出视口（layer 不会自动缩），文件名/操作列不可见。
- **建议修法**：改用 `utils.getResponsiveArea(['800px', '70%'])` 或 `['92%', '70%']`。

### P3-22 Git API 请求未设置超时，网络黑洞时全局 loading 永久停留

- **文件:行号**：`src/plugins/setting/git-backup-client.ts:180-211`。
- **证据**：`GM_xmlhttpRequest({ method, url, headers, data, onload, onerror })` —— 无 `timeout`/`ontimeout`。
- **问题与触发路径**：`withLoading` 包裹的「备份/查看备份/下载/删除/导入」在请求悬挂时 loading 蒙层不会关闭，用户只能刷新页面。
- **建议修法**：统一加 `timeout: 30000` 与 `ontimeout` 拒绝（错误信息提示超时）。

### P3-23 WebDav 凭据与 Git Token 不做 trim，复制粘贴常带尾随空白/换行

- **文件:行号**：`src/plugins/setting/webdav-operations.ts:40-57`；`src/plugins/setting/git-operations.ts:43-65`（`:51` token）。
- **证据**：Git 的 `apiUrl/repo/branch` 都 `.trim()`，唯独 `const token = ($('#gitToken').val() as string) || GM_getValue(...)` 不 trim；WebDav 三项均不 trim。
- **问题与触发路径**：从密码管理器/网页复制 Token 常带末尾换行，请求头带 `\n` 会被服务端拒绝（401），用户看到「Token 无效」却找不到原因。
- **建议修法**：所有凭据读取统一 `.trim()`（token 例外地保留内部字符，仅去首尾空白）。

### P3-24 「恢复完成」提示用右上角 X 关闭不会触发刷新，内存态保持导入前状态

- **文件:行号**：`src/plugins/setting/data-import-export.ts:73-80`。
- **证据**：
  ```ts
  layer.alert(`备份恢复并校验成功：... 点击确定刷新页面。`, { title: '恢复完成', icon: 1 },
      (index) => { layer.close(index); location.reload(); });
  ```
- **问题与触发路径**：layer 的 yes 回调只在点「确定」时触发；点 X（或遮罩，若可关）关闭时不会 reload，而 IndexedDB/设置已被替换，当前页面仍用旧内存缓存（列表、状态标签、设置均为旧值），用户会以为导入未生效或继续操作产生混合状态。（按 layer 语义推断，需实测确认 X 是否触发 yes。）
- **建议修法**：改为不可关闭（`closeBtn: 0`, `shadeClose: false`）只留「刷新」按钮，或在 alert 关闭回调（end/cancel）里同样 reload。

### P3-25 主数据已写入后附加数据失败，仍提示「导入失败」且不回滚、不刷新

- **文件:行号**：`src/plugins/setting/data-import-export.ts:101-123`。
- **证据**：
  ```ts
  const extras = stripBackupExtras(parsedData);
  await storageManager.importData(parsedData);   // 主数据已覆盖
  await applyBackupExtras(extras);               // 失败则进 catch
  ...
  } catch (error) {
      show.error('导入失败：' + ...);           // 主数据其实已替换
  }
  ```
- **问题与触发路径**：`applyBackupExtras` 失败（GM/localStorage 写失败、部分键非法）时，用户的数据库已被覆盖，页面却提示「导入失败」并保持旧内存态——失败提示与实际状态相反，用户可能再次导入或继续操作。
- **建议修法**：错误文案区分「主数据已恢复但附加数据失败」，并引导刷新；或先校验 extras 可写再执行主数据导入。

### P3-26 导入用临时 `<input type=file>` 1 秒后从 DOM 移除，选择耗时超过 1 秒时可能被取消（疑似，移植代码）

- **文件:行号**：`src/plugins/setting/data-import-export.ts:137-139`。
- **证据**：`document.body.appendChild(fileInput); fileInput.click(); setTimeout(() => document.body.removeChild(fileInput), 1000);`
- **问题与触发路径**：用户在系统文件选择器中浏览超过 1 秒时，input 已被移除。部分浏览器会因宿主元素被移除而关闭/取消选择器，导致导入无反应（浏览器行为不一致，需实测；该写法带「对应原 L10245-10291」移植标记）。即使不取消，事件目标也是脱离文档的节点，后续逻辑虽能跑但属脆弱写法。
- **建议修法**：改为页面常驻的隐藏 file input（与 VLT/MissAV 导入一致，`#vlt-file-input` 模式），`click()` 触发、`change` 后 `value=''` 复用。

### P3-27 VLT 数据导入没有覆盖确认，而主数据导入有确认（疑似：取决于 VltDb.importData 是否覆盖）

- **文件:行号**：`src/plugins/setting/data-import-export.ts:171-203`；对照 `:101-107`。
- **证据**：`handleVltFileChange` 直接 `await VltDb.importData(data)`，无 `layer.confirm`；主数据导入有「确定是否要覆盖导入？」。
- **问题与触发路径**：若 `VltDb.importData` 是覆盖/合并语义，用户误选文件即直接写入清单关联库；导入成功后 1.5 秒自动刷新页面，来不及反应。未能在本次只读范围内确认 `importData` 的合并/覆盖语义，故标疑似。
- **建议修法**：补与主数据导入一致的确认框（写明合并/覆盖语义与影响条数），成功后的自动刷新改为提示后由用户确认。

### P3-28 压实执行参数标注「期2b 生效」但仍以正式设置项呈现

- **文件:行号**：`src/components/setting-panels/list-manager-panel.tsx:101-118`；落库 `src/plugins/setting/setting-form-load.ts:156-160`、`:260-264`。
- **证据**：`tooltip="断点续传的检查点粒度（每搬运这么多部存一次进度，期2b 生效）"`、`tooltip="连续失败达到该次数后暂停并提示（期2b 自适应退避生效）"`。
- **问题与触发路径**：功能未生效的参数与已生效参数混在同一分区，用户调参后无任何效果，且无视觉区分（仅有 tooltip 一行小字）。
- **建议修法**：未生效项加「未启用」徽标/禁用态，或折叠到「即将支持」分组。

### P3-29 注释称已删除 `jhs_screenShot` 死 key，实际仍在缓存清单中

- **文件:行号**：`src/plugins/setting-plugin.tsx:98` vs `:130-134`。
- **证据**：注释「可管理的缓存项清单。对应原 L9433-9464（已删除 jhs_screenShot 死 key）。」；清单内仍有 `{ key: 'jhs_screenShot', text: '🖼️ 截图墙缓存', ... }`，且 `cache-management.ts:31` 仍映射 `jhs_screenShot: 'screenShot'`。
- **问题与触发路径**：注释与实现矛盾，后续维护者若按注释「已删除」处理会误删真实缓存项。说明该 key 后来随截图墙功能恢复，但注释未更新。
- **建议修法**：更新注释为现状（或删除过时说明）。

### P3-30 多处浮动 Promise：`.then()` 无 rejection 处理、`saveSettingItem` 未 await

- **文件:行号**：`src/plugins/setting-plugin.tsx:163`（`this.applyImageMode().then()`）、`:189`（`this.initSimpleSettingForm().then()`）；`src/plugins/setting/setting-form-binder.ts:82`（`storageManager.saveSettingItem('containerWidth', ...)` 未 await，同函数 `:69` 的 columns 分支有 await）、`:222`（`.loadOtherSite().then()`）。
- **证据**：`plugin.getBean('OtherSitePlugin').loadOtherSite().then();` —— 空 `.then()` 仅返回新 Promise，拒绝仍为 unhandled；宽度滑块的保存未 await，失败无感知。
- **问题与触发路径**：存储/网络失败时产生 unhandled rejection（devtools 噪声、无用户提示）；`initCss`/`openSimpleSetting` 中的 fire-and-forget 属移植注释明确的控制流，但同样无 catch。横向看同一文件内 await 风格不一致。
- **建议修法**：统一 `void fn().catch(err => clog.error(err))`；宽度保存对齐 columns 的 await；若坚持移植零偏差，至少补 catch 避免 unhandled。

### P3-31 `#op-sync-status` 是永不写入的死元素（含配套死 CSS）

- **文件:行号**：`src/components/setting-panels/op-sync-panel.tsx:54`（`<div id="op-sync-status" className="op-sync-status" />`）；全仓检索仅 `src/styles/setting-plugin.css:837` 引用该类，无任何脚本写入。
- **证据**：`<div id="op-sync-status" className="op-sync-status" />`；`refreshOpSync` 只写 `#op-sync-content` 与 `#op-sync-summary`。
- **问题与触发路径**：面板底部永远空白；维护者会误以为有状态输出区域。属死代码/死样式。
- **建议修法**：删除该元素与对应 CSS，或让刷新/重试动作把结果写到这里（替代 toast）。

### P3-32 缓存统计每次刷新都对每个缓存全量 `JSON.stringify` 计算体积，大缓存时面板切换卡顿

- **文件:行号**：`src/plugins/setting/cache-management.ts:51-57`、`:86-98`；触发入口 `src/plugins/setting/setting-form-bind.ts:47-49`、`:135`。
- **证据**：`const size = new Blob([JSON.stringify(value)]).size;`，`refreshAllCacheStats` 对 9 个键逐个执行，且每次切入缓存面板都重算。
- **问题与触发路径**：外站预加载缓存取消上限后可达数十 MB；每次打开缓存面板都要序列化所有缓存（含 IndexedDB 读出的大对象）来算字节数，可能造成数百毫秒卡顿；`refreshPreloadCacheStats` 还会对同一缓存再读一次。
- **建议修法**：按条目估算（键数×均值）或缓存体积结果并随写入失效；`refreshPreloadCacheStats` 复用同一次读取。

---

## 四、维度覆盖说明

### UI/UX 维度（逐子项）

| 子项 | 结论 |
| --- | --- |
| hover/focus/active/disabled/loading 态缺失 | 有发现：P2-06（禁用语义）、P3-05（选中态）、P2-04（焦点）；hover/active/loading 已有（`.jhs-btn:hover/active`、`withLoading`），无额外发现 |
| 移动端点击目标 <44px | 有发现：P3-01 |
| 仅图标控件无可访问名 | 无发现（按钮均带文字；侧栏 emoji 为 `aria-hidden` 且按钮有文本） |
| label 关联缺失 | 有发现：P2-05 |
| 弹窗 ESC/焦点管理 | ESC 已由 `utils.setupEscClose` 处理；焦点有发现：P2-04 |
| 破坏性操作无确认 | 有发现：P2-16、P3-17；重置/删除备份/导入主数据均有确认，无额外发现 |
| 仅颜色表达状态 | 有发现：P3-03、P3-04、P3-05；op-sync 行、校验状态均「符号+颜色」双表达 |
| 文本溢出 | 无发现（标签 `flex-wrap`、报告 `pre-wrap`、Tabulator `responsiveLayout:'collapse'`） |
| 按钮层级混乱 | 无发现（doc/249 已把「清理全部缓存」收回面板内，底栏只剩保存） |
| cursor affordance 缺失 | 无发现（`.jhs-btn` cursor:pointer、提示图标 cursor:help、禁用 cursor:default） |
| toast 滥用 | 无发现（刷新类按钮的 toast 均为用户主动操作） |
| 空态/错误态缺失 | 无发现（op-sync 空态、缓存「空」、查看「无数据」、fav-sync 报告空态隐藏均存在） |
| 键盘不可达 | 有发现：P2-06（另有 P2-03 的 roving tabindex 漂移） |
| 隐藏交互可发现性 | 无发现（「更多设置/常见问题」显式按钮；悬浮面板亦有 click 入口） |
| 设置项保存反馈 | 有发现：P2-08（静默兜底）、P2-11（无法保存）；正常保存有 `show.ok('保存成功')` + 刷新 |

### 隐式 bug 维度（逐子项）

| 子项 | 结论 |
| --- | --- |
| 监听器/Observer/定时器未释放（对照 destroy） | 有发现：P3-13；MutationObserver：无发现（本域未使用） |
| 异步竞态与过期闭包 | 有发现：P2-07、P3-07、P3-08；await 后未重读状态：无发现（引擎以内存 session 为权威并逐 tick 更新） |
| 错误吞掉（空 catch/`.catch(()=>{})`） | 有发现：P2-09、P3-30、P3-14；`op-sync-records` 非严格模式的空 catch 属显式降级设计，无额外发现 |
| null/undefined DOM 访问 | 无确定发现（`find(...)!` 断言仅在自产 `data-key` 不匹配时理论触发，概率极低，按纪律不报） |
| jQuery 对象与 DOM 元素混用 | 无发现（Tabulator formatter 内部用原生 DOM、jQuery 侧统一 `$()`，边界清晰） |
| off-by-one/比较符错误 | 无发现（`wantPage+1` 分页、`>= SYNC_PAGE_LIMIT` 边界均正确） |
| floating Promise | 有发现：P2-09、P3-30 |
| 缓存失效缺口 | 无发现（设置写入走 `storageManager` 的既有修订/广播机制；fav-sync 以引擎内存会话为权威） |
| BroadcastChannel/GM 监听泄漏 | 无发现（本域无直接 BroadcastChannel；`onSyncChange` 订阅被 `bound` 守卫限制为一次——注意修复 P1 时需保留「订阅只一次、绑定每次都做」的拆分） |
| MutationObserver 递归 | 无发现（本域无 MutationObserver） |
| 锁释放路径 | 无发现（`withLoading` finally 关闭蒙层；`withRatingStateLock`/`withExclusiveLock` 封装完整） |
| 边界值（空数组/0/NaN） | 有发现：P2-08、P2-13、P3-11、P3-15、P3-19、P3-20 |
| 表单读写与保存路径 | 有发现：P2-05、P2-07、P2-08、P2-10、P2-11、P3-20 |

---

## 五、已读文件清单（45/45，均为全文逐行阅读）

- `src/components/setting/cache-item-html.tsx`（95 行）
- `src/components/setting/op-sync-table.tsx`（153 行）
- `src/components/setting/setting-button.tsx`（32 行）
- `src/components/setting/setting-checkbox.tsx`（27 行）
- `src/components/setting/setting-color-row.tsx`（49 行）
- `src/components/setting/setting-dialog.tsx`（273 行）
- `src/components/setting/setting-input.tsx`（54 行）
- `src/components/setting/setting-mount-box.tsx`（83 行）
- `src/components/setting/setting-row.tsx`（44 行）
- `src/components/setting/setting-section.tsx`（36 行）
- `src/components/setting/setting-select.tsx`（31 行）
- `src/components/setting/setting-toggle.tsx`（33 行）
- `src/components/setting/simple-setting-panel.tsx`（190 行）
- `src/components/setting/tip-icon.tsx`（27 行）
- `src/components/setting/video-quality-option.tsx`（36 行）
- `src/components/setting-panels/backup-panel.tsx`（137 行）
- `src/components/setting-panels/base-panel.tsx`（126 行）
- `src/components/setting-panels/cache-panel.tsx`（93 行）
- `src/components/setting-panels/diagnostics-panel.tsx`（43 行）
- `src/components/setting-panels/domain-panel.tsx`（40 行）
- `src/components/setting-panels/fav-sync-panel.tsx`（140 行）
- `src/components/setting-panels/filter-panel.tsx`（47 行）
- `src/components/setting-panels/list-manager-panel.tsx`（196 行）
- `src/components/setting-panels/op-sync-panel.tsx`（57 行）
- `src/components/setting-panels/preload-panel.tsx`（107 行）
- `src/components/setting-panels/sync-panel.tsx`（98 行）
- `src/plugins/setting/backup-provider.ts`（33 行）
- `src/plugins/setting/cache-management.ts`（201 行）
- `src/plugins/setting/data-import-export.ts`（325 行）
- `src/plugins/setting/git-backup-client.ts`（393 行）
- `src/plugins/setting/git-operations.ts`（133 行）
- `src/plugins/setting/setting-form-bind.ts`（201 行）
- `src/plugins/setting/setting-form-binder.ts`（248 行）
- `src/plugins/setting/setting-form-load.ts`（284 行）
- `src/plugins/setting/setting-keys.ts`（21 行）
- `src/plugins/setting/setting-tag-ops.ts`（69 行）
- `src/plugins/setting/webdav-operations.ts`（318 行）
- `src/plugins/setting/jhs-sync/fav-sync-bind.ts`（142 行）
- `src/plugins/setting/jhs-sync/index.ts`（21 行）
- `src/plugins/setting/jhs-sync/op-sync-records.ts`（413 行）
- `src/plugins/setting/jhs-sync/rating-locks.ts`（18 行）
- `src/plugins/setting/jhs-sync/sync-common.ts`（143 行）
- `src/plugins/setting/jhs-sync/sync-engine.ts`（375 行）
- `src/plugins/setting/jhs-sync/sync-session.ts`（120 行）
- `src/plugins/setting-plugin.tsx`（500 行）

**合计：45 文件 / 6205 行，全部读完。**
---

### A.8 — G8 完整报告

# g08 审计报告：跨站同步 / MissAV 域

- 范围：任务指定的 23 个文件（car-status-sync 14 · missav-status-filter 3 · missav-video-preview 2 · missav-auto-page 3 · missav-quick-copy-plugin 1），共 5769 行，全部逐文件全文阅读，未抽样。
- 方式：只读审计；必要时查 tests/、docs/ 与相邻 core 模块（car-num、car-list-ops、pagination-state、sync-queue、missav-paths、task-supervisor）核对意图，未修改仓库任何文件。
- 计数：P1 = 3，P2 = 13，P3 = 23。
- 标注约定：「确定」= 代码路径可直接证明；「疑似」= 依赖真实站点 DOM/浏览器行为，需实测确认。

---

## P1 — 功能 bug 或严重影响使用

### P1-1 状态删除后 MissAV 卡片徽标不移除（跨站删除不生效）

- 位置：`src/plugins/car-status-sync/missav-renderer.ts:92-101`、`:77`；`src/plugins/car-status-sync/missav-status-tag-plugin.ts:450`
- 证据：
  ```ts
  const record = carMap.get(normalized);
  if (!record) continue;            // 记录不存在 → 直接跳过，旧徽标原样保留
  const existing = item.querySelector('.missav-status-tag');
  if (existing) {
      if (existing.dataset.status === record.status) continue;
      existing.remove();            // 只有当"新记录存在且状态不同"才移除
  }
  ```
  ```ts
  const badgeRes = map.size > 0 ? renderBadges(container, map) : { total: 0, matched: 0 };
  ```
- 问题与触发路径（确定）：JavDB 端取消收藏/已读/屏蔽 → 增量 delete 应用于本地 IDB（记录被删）→ `processAll()` → `renderBadges` 对已删除番号取不到 record 直接 `continue`，卡片右上角旧 `.missav-status-tag` 永久残留（全量对账删除同路径）。当整页状态全部删空时 `map.size === 0`，连 `renderBadges` 都不调用，残留更彻底。残留徽标还会被 `mstf-collect.ts:getItemStatus` 读取 → MissAV 状态筛选芯片计数与筛选结果同步失真，只有刷新页面才自愈。JavDB 侧对应逻辑（doc/76「状态标签以 car_list 为权威，补缺失 + 清过期」）已实现清理，MissAV 消费侧缺同款清理，属跨站一致性缺口。
- 建议修法：在 `renderBadges` 中增加删除分支——`record` 不存在时移除已有的 `.missav-status-tag` 并计入 total；`queryAndRender` 去掉 `map.size > 0` 的短路（或在短路时单独执行一遍"移除所有无记录徽标"）。补一条单测：先渲染徽标，再用不含该番号的 map 调用 `renderBadges`，断言徽标被移除。

### P1-2 增量删除未做番号大写归一化，大小写不一致的删除永远落空

- 位置：`src/plugins/car-status-sync/missav-status-tag-plugin.ts:627-630`；对照写入侧 `src/plugins/car-status-sync/car-status-db.ts:238`、`:111-127`
- 证据：
  ```ts
  // 写入：normalizeLocalRecord 内 normalizeCarNum(record.carNum, 'upper')
  carNum: normalizeCarNum(record.carNum, 'upper'),
  // 删除（update 路径）：
  const carNums = delta.items.map((item) => item.carNum.trim());  // 仅 trim，不 upper
  await deleteLocalCars(carNums);
  // deleteLocalCars：store.delete(cn) 原样作主键
  ```
- 问题与触发路径（确定）：IDB 主键由 upsert 统一规范为大写（`normalizeCarNum(...,'upper')`），删除却用原始大小写。领域文档（`core/domain/car-num.ts` 头注）明确"页面原文不归一，写作 CAR-123 还是 car-123 随页面"，且 `caseInsensitiveCarNum` 默认 true 允许小写番号在 car_list 中长期存在 → JavDB 端删除该记录时 delta 携带小写 → 删除键匹配不到 → 记录永久留在 MissAV IDB、徽标不消失（与 P1-1 叠加）。`withSyncRevision` 仍会把修订号标记为已应用，不会重试；`deleteLocalCars` 删不存在的键也不报错，故障完全静默。回滚路径 `readLocalCarsSelection` 反而做了大写归一化（car-status-db.ts:471-473），进一步证明删除路径漏了同款归一化。
- 建议修法：delete 分支 `delta.items.map(i => normalizeCarNum(i.carNum, 'upper'))`，或让 `deleteLocalCars` 入口统一归一化（与 `readLocalCarsSelection` 同口径）；补单测覆盖小写 carNum 删除。

### P1-3 「加载全部」失败后的重试按钮是死按钮（永不重试）

- 位置：`src/plugins/missav-auto-page/missav-auto-page-plugin.ts:175-204`、`:212-216`；`src/plugins/missav-auto-page/map-fetch.ts:49`；`src/core/pagination-state.ts:20,43-45`
- 证据：
  ```ts
  // loadAllPages：全流程没有任何 pagination.retry()
  async loadAllPages(): Promise<void> {
      if (this.isLoadingAll || !this.pagination.hasMore) return;
      ...
      while (this.pagination.hasMore && this.nextUrl) {
          await fetchNextPage(this);      // 失败后 phase='error'，canLoad=false → 直接 return
  ```
  ```ts
  get canLoad(): boolean { return this._phase === 'idle' && this._hasMore; }
  loadError(): void { this._phase = 'error'; }   // _hasMore 保持 true
  ```
- 问题与触发路径（确定）：加载全部途中一次请求失败 → `loadError()` → phase=`error`、hasMore=true → 按钮变为「加载失败，点击重试」；点击后 `loadAllPages` 通过入门检查，但 `fetchNextPage` 因 `canLoad === false` 立即返回，无进展 → break → 又显示「加载失败，点击重试」。该按钮从此永远无效（loader 的点击处理器有 `retry()`，但「加载全部」按钮路径没有）。用户唯一出路是手动滚到底部点 loader。
- 建议修法：`loadAllPages` 进入循环前 `if (this.pagination.phase === 'error') this.pagination.retry();`（与 loader 点击逻辑一致），或在 `loadAllPages` 的失败分支调用 `retry()` 后再退出，让按钮下一次点击可真正重试。补一条状态机级单测。

---

## P2 — 明显体验缺陷或潜在 bug

### P2-1 空 car_list 无法发布全量快照，清空/大批量删除永远同步不到 MissAV

- 位置：`src/plugins/car-status-sync/car-status-publish.ts:122-130`
- 证据：
  ```ts
  if (carList.length === 0) {
      return { ok: false, reason: 'empty', count: 0, revision: null };
  }
  ```
- 问题与触发路径（确定）：删除全部记录或多选删除 >500 条时，`pushDeltaAsync` 走「超限 → syncFullCarStatus」，读到的 car_list 为空 → `publishFullSnapshot` 拒绝发布。每日兜底同样读到空 → 同样拒绝。消费端 `replaceLocalCars` 明确支持空快照清库（car-status-db.ts:530 注释「空数组是合法快照」），`applyFull` 也接受 `count===0 && ready===true`，唯独发布侧拒绝，导致 MissAV 本地残留全部旧状态且无自愈路径（只能清浏览器数据/手动导入）。对照清单协议 `vlt-sync-protocol.ts:68-69` 显式允许空快照清空，两套协议行为不一致。
- 建议修法：允许 `carList.length === 0` 发布 `count: 0, mode:'snapshot', ready:true` 的合法全量（toColumnar 空结果、gzip 空列存即可），把 'empty' 仅用于「GM 读取失败」而非空数组；消费端已有空快照保护（严格校验 + 修订号门控），无需放宽。

### P2-2 MissavStatusTagPlugin 的 DOM 观察与重试定时器绕过 TaskSupervisor，destroy 不完整

- 位置：`src/plugins/car-status-sync/missav-status-tag-plugin.ts:525-582`（原始 MutationObserver + 原始 setTimeout）、`:101-103`（destroy 只 abort supervisor）、`:226-267`（3 个 GM 监听从未移除）
- 证据：
  ```ts
  let retries = 0;
  const tryProcess = (): void => { ... setTimeout(tryProcess, 500); };
  let debounceTimer: ... = null;
  const observer = new MutationObserver(...);   // 非 supervisor.observe
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['alt'] });
  // destroy(): 仅 this.supervisor.abort();
  ```
- 问题与触发路径（确定，影响受限于页面卸载前窗口）：插件类已持有 `supervisor`，但最重的全页 observer、500ms×30 重试链、300ms 防抖都没有走 supervisor；`destroy()` 不 disconnect observer、不清 timer，3 个 `GM_addValueChangeListener` 也未通过 `GM_removeValueChangeListener` 注销。页面卸载前 destroy 后，observer 仍会在每次 DOM 变更时触发 `processAll`（全页扫描 + 3 次 IDB 查询）。与 AGENTS「资源密集型插件用 TaskSupervisor 管理 Observer/定时器」的约定直接冲突，测试环境重复实例化时更明显。
- 建议修法：`observer` 改用 `this.supervisor.observe(...)`；`tryProcess`/防抖改用 `this.supervisor.setTimeout`；handle 里保存 3 个监听返回值，destroy 时逐个 `GM_removeValueChangeListener`。

### P2-3 MissavQuickCopyPlugin 的 MutationObserver 无 destroy、非播放页永久空转

- 位置：`src/plugins/missav-quick-copy-plugin.tsx:280-331`
- 证据：
  ```ts
  this.observer = new MutationObserver(() => {
      const menuBar = document.querySelector(MENU_BAR_SELECTOR);
      if (menuBar) { this.observer?.disconnect(); this.observer = null; insertButtons(menuBar); }
  });
  this.observer.observe(document.body, { childList: true, subtree: true });
  ```
  类中无 `destroy()` 覆写；BasePlugin 默认 destroy 不触碰该字段。
- 问题与触发路径（确定）：插件在 missav 全站注册。列表页/收藏页上 `MENU_BAR_SELECTOR` 永远不命中 → observer 整个页面生命周期常驻，瀑布流每追加一批卡片都触发一次复杂选择器查询；页面卸载前 `destroyAll` 也不会断开它。非播放页的空转成本是持续的（列表页 DOM 变更频繁）。
- 建议修法：覆写 `destroy()` 做 `this.observer?.disconnect(); this.observer = null;`；更优：handle 里先用 URL/页面类型守卫（如 `isVideoDetailPath`）再决定是否创建 observer，减少不必要的常驻监听。

### P2-4 瀑布流下一页识别只认两种文本，繁中/图标分页会提前判定「已经到底了」

- 位置：`src/plugins/missav-auto-page/map-selectors.ts:15-22`
- 证据：
  ```ts
  return text === '下一页' || text === 'Next';
  ```
  对照同域 `missav-saved-sync.ts:137-146`：先查 `a[rel="next"]`，再匹配 `下一页/Next/下一頁/›/»`。
- 问题与触发路径（确定，站点文案为唯一变量）：MissAV 支持多语言（`missav-paths.ts` 语言段含 `tw`）；切成繁体时下一页文本为「下一頁」，图标式分页文本为「›/»」，均不命中 → `findNextUrl` 返回 null → `pagination.init(false)` → loader 直接显示「已经到底了」，瀑布流与「加载全部」都不可用。同项目另一个模块已处理这些变体，证明文案变体真实存在；`tests/missav-auto-page.test.ts:55-63` 只锁定了 cn/en 两种。
- 建议修法：与 `findSavedNextPageUrl` 对齐（先 `a[rel="next"]`，再四种文本），抽成共享纯函数放在 `core/util/site/`，两处共用；补繁中/图标分页测试。

### P2-5 瀑布流去重口径折叠同番号不同版本，且只查首条、不过滤重复项

- 位置：`src/plugins/missav-auto-page/map-fetch.ts:57-69`；`src/plugins/missav-auto-page/map-selectors.ts:28-33`
- 证据：
  ```ts
  const carNums = collectCarNums(thumbs);            // normalizeCarNum(alt,'path') → 折叠变体后缀
  if (carNums.length > 0 && plugin.loadedCarNums.has(carNums[0])) {
      plugin.nextUrl = null;                          // 首条重复 → 整个瀑布流停止
  }
  carNums.forEach((c) => c && plugin.loadedCarNums.add(c));
  ...
  thumbs.forEach((t) => fragment.appendChild(t));     // 未按番号过滤，重复卡片照常追加
  ```
  `tests/missav-auto-page.test.ts:12,87-92` 证实 `a[alt]` 携带完整 slug（含版本后缀），经 `'path'` 归一化后折叠为同一番号。
- 问题与触发路径（确定）：MissAV 列表常见「有码 / 流出 / 字幕」同番号多条；`'path'` 口径（JavDB 匹配用）会折叠它们。若下一页首条恰是已加载番号的另一版本 → 误判重复 → 后续页面永不加载；若重复项不在首条（列表动态插新导致页边界漂移），重复卡片会被原样追加。注释「番号去重防重复追加」与实现不符。
- 建议修法：去重键改用 `extractMissavSlug`（保留版本后缀，与 `missav_saved` 主键同口径）；追加前按 slug 过滤 `thumbs`（逐条丢弃已加载项）；去掉「首条重复即终止」的粗粒度判断，改为「本页零新增才终止」。

### P2-6 收藏页自动校对在分页启发式失效时执行权威替换，可能清掉本地其余收藏索引

- 位置：`src/plugins/car-status-sync/missav-saved-sync.ts:315-334`
- 证据：
  ```ts
  const pageNum = Number(searchParams.get('page') || '1');
  const nextUrl = findSavedNextPageUrl(document, window.location.href);
  if (pageNum === 1 && !nextUrl) {
      const { written } = await replaceMissavSaved(items);   // 用当前页 12 条做全量替换
  ```
- 问题与触发路径（疑似，需真实站点实测）：`pageNum===1 && !nextUrl` 同时成立才做权威替换，安全性完全依赖 `findSavedNextPageUrl` 的两种启发式（rel=next / 四种文本）。若收藏页改版为纯图标分页或结构变化导致 next 链接识别失败，浏览第 1 页会自动把本地 `missav_saved` 全库替换成当前页 12 条，页面其余已收藏卡片徽标全部消失，直到下次全量同步。全量同步 `syncAllMissavSavedPages` 有逐页 `/saved` 校验兜底，而这条自动路径没有同等保护，破坏面（本地索引）与触发门槛（一次页面访问）不对称。
- 建议修法：权威替换前增加一致性护栏，例如「当前页条数 < 每页容量（12）才允许视为单页」或「nextUrl 为空且页面出现分页容器/总页数指示」；或把自动校对降级为只增不删（仅 upsert），把权威对账留给显式同步入口。

### P2-7 收藏全量同步 500 页硬上限触发截断后仍执行权威替换

- 位置：`src/plugins/car-status-sync/missav-saved-sync.ts:37`、`:241-294`
- 证据：
  ```ts
  const MAX_SAVED_PAGES = 500;   // 每页 12 条，约 6000 条
  while (currentUrl && pages < MAX_SAVED_PAGES) { ... }
  ...
  const { written, deleted } = await replaceMissavSaved(allItems);  // 截断后的集合仍做全量替换
  ```
- 问题与触发路径（确定，边界值）：收藏超过 6000 条的重度用户，循环到 500 页直接退出，`replaceMissavSaved` 用截断集合对账 → 超出 500 页的本地收藏记录被删，且函数返回 `ok:true` 不提示截断。本意是防异常分页死循环，却对合法大数据生效。
- 建议修法：`pages >= MAX_SAVED_PAGES` 时返回 `ok:false, reason:'truncated'` 并**跳过** replace（保留旧数据），或把「分页循环」检测与「数据量上限」分开（用 `visited` 判环即可，总量上限提高到合理值并在超限时拒绝写入）。

### P2-8 详情页收藏按钮监听：状态先改后写库、写库失败静默且不重试

- 位置：`src/plugins/car-status-sync/missav-saved-sync.ts:355-381`
- 证据：
  ```ts
  const commitState = async (nextState, fromClick) => {
      if (nextState) { await upsertMissavSaved([{ slug, carNum }]); ... }
      else if (fromClick) { await deleteMissavSaved([slug]); ... }
  };
  ...
  if (current === lastKnownState) return;
  lastKnownState = current;          // 先更新已知状态
  void commitState(current, fromClick);   // 浮空 Promise，无 catch
  ```
- 问题与触发路径（确定）：IDB 写失败（锁异常、配额、事务中止）时 `commitState` reject，但 `void` + 无 catch → 仅全局兜底日志；`lastKnownState` 已推进，observer 后续读到同状态直接 return，**不会重试**；父窗口广播与 `onLocalChange` 均未发出，界面（Alpine 已切换的按钮态）与本地库、父页卡片三态不一致。用户看到按钮已收藏，但卡片底部无收藏徽标。
- 建议修法：`void commitState(...).catch(err => logErr(...))` 并在 catch 中回退 `lastKnownState = null`（允许下一轮 observer 重试），或把 commit 串到 `supervisor` 能感知的链上记录失败。

### P2-9 CarListReaderPlugin 定时器与回调无 destroy 清理

- 位置：`src/plugins/car-status-sync/car-list-reader-plugin.ts:138-140`、`:149-151`、`:156-165`、`:192`、`:330`
- 证据：`setTimeout(() => { void this.syncFullCarStatus(); }, 2000)`、`setTimeout(..., 2500)`、`vltPublishTimer`、两处 `setTimeout(() => void this.syncVltLists(), 0)` 全部为裸定时器；类中无 `destroy()`；`storageManager.setCarListChangeCallback` / `VltDb.setChangeCallback` 未提供注销。
- 问题与触发路径（确定，影响受限于卸载前窗口）：`destroyAll` 时定时器与回调仍持有插件实例，延时同步可能在卸载竞态中继续发起 GM 写入；`vltPublishTimer` 在 destroy 后才触发会执行一次无意义发布。与项目 Supervisor 约定不一致。
- 建议修法：改用 `TaskSupervisor` 管理五处定时器，`destroy()` 中 `abort()`；回调在 destroy 时置空（若 storageManager/VltDb 无注销 API，补一个 setter 传 null 或提供 unset）。

### P2-10 deleteLocalCars 吞掉事务错误且缺 onabort，失败被当成成功

- 位置：`src/plugins/car-status-sync/car-status-db.ts:111-127`
- 证据：
  ```ts
  tx.oncomplete = () => resolve();
  tx.onerror = () => resolve();       // 错误被吞，Promise 仍成功
  // 无 tx.onabort
  ```
- 问题与触发路径（确定 + 低概率挂起）：删除事务失败时调用方无从得知，`applyDelta` 照常 `markApplied` + `clearIntent`，该删除永久丢失（不会重试）；纯 abort（无 error 事件）场景下 Promise 永不 settle，`withSyncRevision` 的 Web Lock 持有到页面关闭。对照同文件其他事务函数（均有 `reject(tx.error)` + onabort），此处明显不一致。
- 建议修法：`tx.onerror = () => reject(tx.error || new Error('删除失败'))`，补 `tx.onabort` reject；调用侧已有 catch 日志。

### P2-11 toColumnar 不合并大小写变体重复，消费端却整包拒绝 → 存量数据全量同步永久失败

- 位置：`src/plugins/car-status-sync/car-status-columnar.ts:95-116`（按原始 carNum 分组）对照 `:341-355`（按 upper 判重，重复即整包拒绝）
- 证据：
  ```ts
  groups[status].set(item.carNum, ...);        // 分组键=原始大小写
  ...
  const normalizedCarNum = normalizeCarNum(carNum, 'upper');
  if (seenCarNums.has(normalizedCarNum)) return { ok: false, reason: `快照包含重复番号：${carNum}` };
  ```
- 问题与触发路径（疑似，需存量数据）：`caseInsensitiveCarNum` 默认 true 后写入侧已折叠变体，但历史数据（该开关引入前，或手工导入）可能同时存在 `abc-123` 与 `ABC-123`。发布侧两者都进快照 → 消费侧判重整包拒绝 → 每次全量同步都失败，只有增量可用；发布侧日志只有「全量同步未完成」，用户难以定位。对照清单协议 `buildVltSnapshot` 明确「同归一化番号自动合并」，车号协议缺同款合并，两套协议口径不一致。
- 建议修法：`toColumnar` 分组改以 `normalizeCarNum(item.carNum,'upper')` 为键（后写覆盖），与消费端/写入侧统一；或至少发布前按 upper 去重并保留一条。

### P2-12 iframe 预览弹窗内焦点在 iframe 时 ESC 无法关闭父层弹窗

- 位置：`src/plugins/missav-video-preview/missav-video-preview-plugin.ts:95-107`
- 证据：`layer.open({ type: 2, content: url, ... })` 打开 iframe 层；无任何 keydown/ESC 转发或 iframe 内关闭桥接代码。
- 问题与触发路径（疑似，需实测 layer 行为）：layer 的 ESC 监听挂在父文档；用户点击 iframe 内任意位置后焦点进入 iframe 文档，父文档收不到 keydown → ESC 不关闭预览，只能点遮罩/关闭按钮。列表页不断开新预览时该路径高频出现，属弹窗焦点管理的典型缺口。
- 建议修法：实测确认后，在父页面注册 capture 阶段 `keydown`（layer 打开期间）检测 Escape 并 `layer.close`；或向 iframe 注入同源消息桥（同源可用 `postMessage`），iframe 内 Escape 时通知父层关闭。

### P2-13 瀑布流「点击加载下一页 / 加载全部」为 div，键盘完全不可达

- 位置：`src/plugins/missav-auto-page/missav-auto-page-plugin.ts:89-92`、`:158-167`
- 证据：
  ```ts
  const loader = document.createElement('div');  loader.className = 'jhs-map-loader';
  const btn = document.createElement('div');     btn.className = 'jhs-map-load-all-btn';
  // 二者均只 bind click，无 role/tabindex/键盘处理
  ```
- 问题与触发路径（确定）：两处交互控件为纯 div（CSS 有 `cursor:pointer` 与 hover），无 `role="button"`、无 `tabindex="0"`、无 Enter/Space 处理，键盘与读屏用户无法触发分页；与项目其余筛选芯片（`role=button` + Enter/Space）无障碍基线不一致。
- 建议修法：改用 `<button type="button">`（样式类不变），或补 `role="button"` + `tabindex="0"` + keydown Enter/Space 转发 click；禁用态用 `aria-disabled` 同步（当前只用 class 表示）。

---

## P3 — 轻微改进

### P3-1 IDB 批量查询错误静默降级为空结果，徽标整体消失且无日志

- 位置：`src/plugins/car-status-sync/car-status-db.ts:96-99`（queryLocalCars 单条 onerror 直接 resolve）、`src/plugins/car-status-sync/missav-saved-db.ts:221-222`、`src/plugins/car-status-sync/missav-vlt-db.ts:219-220`（tx.onerror/onabort resolve 空集合）
- 问题：事务级错误被当作「无数据」，页面所有状态/收藏/清单徽标同时消失，无任何日志，用户与开发者都无法区分「真空数据」与「读取失败」。触发：IDB 被其他标签页 versionchange 阻塞、配额异常等偶发场景。
- 建议：至少 `logWarn` 记录一次；或让查询 reject、调用方保留上次渲染结果。

### P3-2 showToast 的 `zIndex: '9999'` 为裸露字面量

- 位置：`src/plugins/missav-quick-copy-plugin.tsx:102`
- 问题：违反 §9.4「z-index 只用 --jhs-z-page / --jhs-z-top 令牌」；移植来源注释不覆盖 z-index 豁免清单。数值恰等于 `--jhs-z-page`，迁移零视觉差异。
- 建议：改为 `var(--jhs-z-page)`；若该样式在无 token 的早期注入时序执行，确认 design-tokens.css 已先注入（main.tsx 首注入，成立）。

### P3-3 extractCode 重复实现番号领域规则且口径更窄

- 位置：`src/plugins/missav-quick-copy-plugin.tsx:61-66`
- 证据：`filename.split('-')`，只处理连字符、不处理下划线、不统一大写、FC2 原样返回。
- 问题（疑似）：`core/domain/car-num.ts` 头注明确「任何新增归一化需求都在此扩展，禁止插件内复制实现」。对下划线型番号（如 `010123_001` 类 slug），本函数产出 `010123_001-<尾段>` 的错误串，复制与 JavDB 搜索都会失败。
- 建议：改用 `normalizeCarNum(slug,'path')`（与域内单源一致）后按需小写展示；补一条下划线格式用例。

### P3-4 复制/JavDB 按钮 `focus:outline-none` 无补偿焦点样式

- 位置：`src/plugins/missav-quick-copy-plugin.tsx:157-158`
- 问题：Tailwind `focus:outline-none` 移除了键盘焦点可见性，且无 `focus-visible` 替代；虽然与站点原生按钮 class 对齐（移植对齐），但违反项目焦点环基线（2px #5d87c2 offset 2px），键盘用户看不到当前焦点。
- 建议：追加 `focus-visible:outline focus-visible:outline-2`，或不加 outline-none 类（站点原生样式容忍度内）。

### P3-5 移动端点击目标小于 44px（清单胶囊 / 工具栏按钮）

- 位置：`src/plugins/car-status-sync/missav-card-meta.ts:71-98`（胶囊渲染，CSS `min-height:22px`）；`src/plugins/missav-quick-copy-plugin.tsx:154-167`（`text-sm leading-4`、无内边距，高约 16px）
- 问题：清单胶囊是链接、快速复制按钮是按钮，触屏下命中区 16–22px，低于 44px 基线。桌面为主场景、且与 JavDB 侧胶囊尺寸刻意一致，故仅 P3。
- 建议：用透明外扩 `padding`/`::before` 扩大命中区而不改变视觉高度（触屏媒体查询下生效）。

### P3-6 菜单「同步 MissAV 自身收藏」以成功 toast 表达进行中且无进度

- 位置：`src/plugins/car-status-sync/missav-status-tag-plugin.ts:510-519`
- 问题：`show.ok('正在同步 MissAV 收藏列表...')` 用成功态表达进度；最多 500 页 × 400ms ≈ 3 分钟，菜单路径无进度、无取消，用户只能等待；对照筛选栏按钮路径有逐页进度文案。
- 建议：进行中改用 `show.info`/loading 态，并给 `syncAllMissavSavedPages(onProgress)` 接同一进度回调（菜单路径也可复用）；长任务补取消入口或至少提示预计耗时。

### P3-7 快速复制 toast 固定落点，连续点击时相互重叠

- 位置：`src/plugins/missav-quick-copy-plugin.tsx:89-111`
- 问题：所有 toast 固定 `bottom:20px; left:50%`，连续点两个按钮时新 toast 覆盖旧 toast，前一条看不到完整时长。
- 建议：维护单例 toast（复用同一节点 + 重置计时）或简单纵向堆叠偏移。

### P3-8 MissAV 三栏筛选计数为页面绝对值，不随其他栏显隐收缩

- 位置：`src/plugins/missav-status-filter/mstf-collect.ts:25-96`
- 问题：`collectStatusCounts/collectMissavSavedCounts/collectVltTagCounts` 均对全页卡片计数，未排除被其他栏隐藏的卡片；JavDB 侧对预加载栏有跨栏重算语义（AGENTS §3.5），MissAV 三栏间无交集感知，选「已收藏」后「清单:」栏计数仍含未收藏卡片。
- 建议：与产品确认口径；若需对齐 JavDB，传入当前其他栏的选中集合，计数时按交集过滤（共享引擎已有选中态读取能力）。

### P3-9 颜色校验正则接受非法 5/7 位 hex

- 位置：`src/plugins/car-status-sync/vlt-sync-protocol.ts:38`、`:120-121`
- 问题：`/^#[0-9a-fA-F]{3,8}$/` 允许 `#12345`、`#1234567`，二者不是合法 CSS 颜色；样式通过校验后浏览器丢弃背景色，胶囊可能变成「透明底 + 用户字色」，可读性受损。发布侧目前只产生站点预设色，触发面小。
- 建议：改为 `(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})`。

### P3-10 normalizeJavdbListUrl 不限制主机，与车号链接校验口径不一致

- 位置：`src/plugins/car-status-sync/vlt-sync-protocol.ts:93-109`
- 问题：只校验协议 http/https，任意外部主机均放行并渲染为可点击胶囊；对照 `normalizeJavdbUrlPath`（car-status-db.ts:214-216）强制 `https://javdb.com`。载荷来自用户自己的 VltDb，风险低，但消费端校验注释声称「链接安全性」，实际只做了协议级防护。
- 建议：消费端校验 hostname 为 javdb.com（或允许配置域），与车号路径校验同口径。

### P3-11 getMissavGridCell 依赖父级 class 含 `grid-cols`，站点改类名会整格误隐藏

- 位置：`src/plugins/missav-status-filter/mstf-apply.ts:79-85`
- 问题（疑似）：若 grid 容器不再含 `grid-cols` 字样（Tailwind 改版/换组件），直接子卡片的父级被当作 cell → 隐藏一张卡会隐藏整个 grid。当前依赖 Camoufox 实测结论，无第二判据。
- 建议：增加结构判据（如 `children.length >= 8` 或 `display` 计算值含 grid）再决定是否上溯，或对「父级包含全部 .thumbnail.group」的情况强制返回 item。

### P3-12 筛选栈被站点重渲染移除后不会重建

- 位置：`src/plugins/missav-status-filter/missav-status-filter-plugin.ts:91-99`、`:404-424`
- 问题（疑似）：`this.filterStack` 引用保留，但 DOM 被 Alpine 重渲染移除后，`startObserving` 回调里 `if (!this.filterStack) this.tryBuild()` 因引用非空而跳过 → 筛选栈永久消失，后续 debounce 只往游离节点渲染。
- 建议：回调里用 `this.filterStack?.isConnected` 判断，断开则置空并 `tryBuild()`。

### P3-13 renderBadges 状态未变但 URL 变化时 href 不更新；thumbDiv 缺失时旧徽标已删且不补

- 位置：`src/plugins/car-status-sync/missav-renderer.ts:96-116`
- 问题：`existing.dataset.status === record.status` 直接跳过，记录 URL 变更（如番号被合并/修正）后徽标仍指向旧地址；另一分支先 `existing.remove()`、`total++`，随后 `div.relative` 找不到就 `continue`，卡片从「有徽标」变「无徽标」直到下次重渲染。
- 建议：比较 `existing` 的 href 与 `createBadge` 目标 URL，不一致时重建；把 `thumbDiv` 查找提前到删除之前。

### P3-14 GM_KEY_CAR_LIST_REV 为非原子读改写，跨标签页并发可能丢一次递增

- 位置：`src/plugins/car-status-sync/car-list-reader-plugin.ts:297`
- 问题（理论，低概率）：`GM_setValue(key, GM_getValue(key,0)+1)` 不在 `JAVDB_SYNC_LOCK_NAME` 锁内，两个 JavDB 标签页同时收尾会丢递增 → 版本门控可能误判「已同步」。每日兜底与 journal 能覆盖，后果有限。
- 建议：把递增移进 `allocateRevision`/`appendDeltaJournal` 的锁内，或改用 `GM_KEY_CAR_STATUS_REVISION` 复用修订号做门控。

### P3-15 无 url 的存量记录会让整条增量载荷被消费端拒收

- 位置：`src/plugins/car-status-sync/car-list-reader-plugin.ts:251-254`；`src/plugins/car-status-sync/car-status-journal.ts:46-52`
- 问题（疑似，存量数据）：`normalizeUrl('')` 返回空 code；`isDeltaPayload` 要求 upsert 项 `url_path` 非空 → 单条空 url 使整个批次被判无效，消费端 `忽略无效增量载荷`，同批其他变更一起丢失。当前写入口要求 url，触发面限于历史数据/导入数据。
- 建议：发布侧过滤空 url 项（或降级为 delete），避免单条坏数据污染整批；消费端对 upsert 批改为逐条跳过无效项。

### P3-16 isVideoDetailPath 形态判断偏宽，带连字符的列表路由会禁用筛选/瀑布流

- 位置：`src/plugins/missav-status-filter/missav-status-filter-plugin.ts:85`；`src/plugins/missav-auto-page/missav-auto-page-plugin.ts:78`（共同调用 `core/util/site/missav-paths.ts:24-31`）
- 问题（疑似）：末段形如 `xxx-yyy` 即判为详情页，系列/标签类列表路由若带连字符会被误判 → 筛选栈与瀑布流都不注入，且无日志。util 注释已承认「泛化更宽」。
- 建议：结合页面结构（是否存在 `.thumbnail.group` 网格、分页链接）二次判定，或对已知列表路由前缀（series/genres 等）白名单排除。

### P3-17 findDetailUrl 取卡片内首个 a[href]，可能命中注入的 JavDB 徽标链接

- 位置：`src/plugins/missav-video-preview/mv-selectors.ts:16-19`
- 问题（疑似，低概率）：正常 DOM 中原生封面链接在前；若某卡片原生链接无 href（懒渲染/异常卡片），首个 a[href] 可能是本插件注入的状态徽标或清单胶囊 → 预览弹窗打开 JavDB 页面。
- 建议：优先 `a[alt][href]`/封面容器内链接，只在无原生链接时回退到任意 a[href]。

### P3-18 openLocalDB 的 onblocked 拒绝后连接仍会建立且不关闭

- 位置：`src/plugins/car-status-sync/car-status-db.ts:53-56`
- 问题（理论，极低概率）：`onblocked` reject 后若阻塞解除，`onsuccess` 仍触发，resolve 已被忽略，`request.result` 的连接无人 close，泄漏一个 IDB 连接。
- 建议：onsuccess 内检查 Promise 已 settle 则 `request.result.close()`。

### P3-19 加载全部循环不感知 destroy/abort

- 位置：`src/plugins/missav-auto-page/missav-auto-page-plugin.ts:180-185`
- 问题：`loadAllPages` 的 while 循环无 abort 检查，卸载前 destroy 后仍会继续抓取并 append（无 UI 副作用，但浪费请求）。影响仅限卸载竞态窗口。
- 建议：循环条件加 `this.supervisor.signal.aborted` 判断（TaskSupervisor 暴露 signal 即可）。

### P3-20 `fromClick` 采用 5 秒时间窗归因，误把非点击状态变化当点击删除

- 位置：`src/plugins/car-status-sync/missav-saved-sync.ts:370`
- 问题（疑似）：`Date.now() - lastClickAt <= 5000` 且当前读数为 false 即执行本地删除；若点击后 5 秒内 Alpine 因水合/重渲染短暂回到未收藏态（或用户点了别处），会被误删本地记录。窗口偏大。
- 建议：缩短到 1–2 秒或改为「点击后仅接受一次状态翻转」的显式标记（点击时记录 pending 期望值，消费一次即清）。

### P3-21 MissavStatusTagPlugin 前三个菜单命令未做 top-frame 守卫，iframe 预览中重复注册

- 位置：`src/plugins/car-status-sync/missav-status-tag-plugin.ts:109-140`、`:154-222`
- 问题：同文件 `:143` 对「同步自身收藏」显式加了 `window.self === window.top` 守卫并注释「避免 iframe 重复注册」，但「刷新标签 / 强制重新同步 / 诊断」三处没有守卫；详情预览 iframe 中获得焦点时 Tampermonkey 菜单出现重复项。
- 建议：三个菜单统一加 top-frame 守卫（强制重同步/诊断本就只对 top 有意义）。

### P3-22 收藏页自动校对的浮空 Promise 无 catch

- 位置：`src/plugins/car-status-sync/missav-status-tag-plugin.ts:285`
- 问题：`void reconcileCurrentSavedPage().then(() => this.processAll())` 无 catch；`replaceMissavSaved/upsertMissavSaved` reject 时产生未处理拒绝（仅全局兜底），且该轮渲染被跳过。
- 建议：`.catch(err => logErr('收藏页自动校对失败', ...))`。

### P3-23 subscribeMissavSavedEvent 在未传 signal 时不释放频道（API 默认不安全）

- 位置：`src/plugins/car-status-sync/missav-saved-sync.ts:184-219`
- 问题（潜在）：`signal` 可选，未传时创建的 BroadcastChannel 永不 close；当前唯一调用方传了 `supervisor.signal`，但 API 形态允许未来调用方漏传造成泄漏。
- 建议：signal 改为必填，或返回 unsubscribe 函数并在无 signal 时要求调用方使用。

---

## 无发现的维度（显式声明）

- label 关联缺失：无发现（筛选栏用 `role=group` + `aria-label`，标签为可见文本；胶囊/徽标均有文本或 title）。
- 仅图标控件无可访问名：无发现（心形 SVG `aria-hidden`，容器有 `aria-label`+文本；剪贴板/JavDB 图标旁均有文字标签）。
- 仅颜色表达状态：本域内无发现（状态徽标为 emoji+文字双通道；MissAV 收藏为图标+「MissAV」文字；筛选芯片含 aria-pressed 与计数）。
- cursor affordance 缺失：无发现（相关 CSS 已有 `cursor:pointer`，卡片与胶囊可点击性一致）。
- 文本溢出：无发现（清单胶囊横向滚动 + 溢出边渐隐 + mask，长清单名可滚轮浏览）。
- 破坏性操作无确认：本域内无发现（强制重同步仅清水位线后重放数据，可恢复，不构成数据破坏；发现同步的清库风险已并入 P2-6）。
- Nord 暗色适配：按豁免 5 处理，未计入发现。
- 移植冻结项（七份 plugin.css 字面值、#f40 四组件、`#999` 登记用途、字面色值未令牌化、固定宽度、emoji 侧栏、TSX 内联 style 惯用法）：按豁免 2/3 未计入；P3-2 仅针对 z-index 字面量这一未登记项。

---

## 已读文件清单（23/23，全文逐行）

1. `D:/monkey-jhs-disassemble/src/plugins/car-status-sync/car-list-reader-plugin.ts`（348 行）
2. `D:/monkey-jhs-disassemble/src/plugins/car-status-sync/car-status-columnar.ts`（416 行）
3. `D:/monkey-jhs-disassemble/src/plugins/car-status-sync/car-status-config.ts`（159 行）
4. `D:/monkey-jhs-disassemble/src/plugins/car-status-sync/car-status-db.ts`（647 行）
5. `D:/monkey-jhs-disassemble/src/plugins/car-status-sync/car-status-journal.ts`（98 行）
6. `D:/monkey-jhs-disassemble/src/plugins/car-status-sync/car-status-logger.ts`（48 行）
7. `D:/monkey-jhs-disassemble/src/plugins/car-status-sync/car-status-publish.ts`（156 行）
8. `D:/monkey-jhs-disassemble/src/plugins/car-status-sync/missav-card-meta.ts`（211 行）
9. `D:/monkey-jhs-disassemble/src/plugins/car-status-sync/missav-renderer.ts`（129 行）
10. `D:/monkey-jhs-disassemble/src/plugins/car-status-sync/missav-saved-db.ts`（254 行）
11. `D:/monkey-jhs-disassemble/src/plugins/car-status-sync/missav-saved-sync.ts`（430 行）
12. `D:/monkey-jhs-disassemble/src/plugins/car-status-sync/missav-status-tag-plugin.ts`（763 行）
13. `D:/monkey-jhs-disassemble/src/plugins/car-status-sync/missav-vlt-db.ts`（225 行）
14. `D:/monkey-jhs-disassemble/src/plugins/car-status-sync/vlt-sync-protocol.ts`（340 行）
15. `D:/monkey-jhs-disassemble/src/plugins/missav-status-filter/missav-status-filter-plugin.ts`（458 行）
16. `D:/monkey-jhs-disassemble/src/plugins/missav-status-filter/mstf-apply.ts`（134 行）
17. `D:/monkey-jhs-disassemble/src/plugins/missav-status-filter/mstf-collect.ts`（96 行）
18. `D:/monkey-jhs-disassemble/src/plugins/missav-video-preview/missav-video-preview-plugin.ts`（118 行）
19. `D:/monkey-jhs-disassemble/src/plugins/missav-video-preview/mv-selectors.ts`（31 行）
20. `D:/monkey-jhs-disassemble/src/plugins/missav-auto-page/map-fetch.ts`（86 行）
21. `D:/monkey-jhs-disassemble/src/plugins/missav-auto-page/map-selectors.ts`（54 行）
22. `D:/monkey-jhs-disassemble/src/plugins/missav-auto-page/missav-auto-page-plugin.ts`（236 行）
23. `D:/monkey-jhs-disassemble/src/plugins/missav-quick-copy-plugin.tsx`（332 行）

辅助核对（非审计目标，仅用于判定意图/口径）：`src/core/domain/car-num.ts`、`src/core/storage/car-list-ops.ts`（节选）、`src/core/pagination-state.ts`、`src/core/sync/sync-queue.ts`、`src/core/util/site/missav-paths.ts`、`src/core/util/site/filter-chips.ts`（节选）、`src/core/task-supervisor.ts`（节选）、`tests/missav-auto-page.test.ts`、`tests/car-status-consume.test.ts`（检索）、`docs/74`、`docs/75`、`docs/76`、`docs/11`（检索）。
---

### A.9 — G9 完整报告

# G09 深度审计报告：外站 / 预加载 / 预览 / 翻页域

- 审计对象：JavDB Power Tools（D:\monkey-jhs-disassemble）
- 审计方式：33 个指定文件全部全文逐行阅读（不抽样、不以 grep 代替阅读），核心依赖（TaskSupervisor / AsyncTaskQueue / PaginationStateMachine / persistent-data-store / selectors / util-dom / page-context / list-page-plugin / fc2-plugin）与 CSS 交叉核实
- 只读审计：未修改仓库内任何文件；本报告为唯一写入
- 结论：P1 × 3、P2 × 9、P3 × 50
- 免责声明：标注「疑似需实测」的条目为静态推理成立、但依赖站点 DOM 变体或时序，建议实测确认后再修

---

## P1（功能 bug / 严重影响使用）

### P1-1 「恢复原始顺序」把瀑布流新加载的卡片整体排到列表最前

- 严重度：P1
- 位置：`src/plugins/page-sort-plugin.ts:255-259`、`370-374`；关联 `src/plugins/page-sort-plugin.ts:314`、`src/plugins/list-page-plugin.tsx:196-198`
- 证据：

```ts
// page-sort-plugin.ts:255-259（仅注入时给首屏项打标）
$items.each(function (this: HTMLElement, i: number) {
    if (!this.hasAttribute('data-original-index')) {
        this.setAttribute('data-original-index', String(i));
    }
});
// page-sort-plugin.ts:314（用户点击排序时主动删除 jhs_sortMethod）
localStorage.removeItem('jhs_sortMethod');
// list-page-plugin.tsx:196-198（无该键直接 return，不再补标新项）
const sortMethod = localStorage.getItem('jhs_sortMethod');
if (!sortMethod) {
    return;
}
// page-sort-plugin.ts:370-374（缺失属性按 0 处理）
const ai = parseInt(a.getAttribute('data-original-index') || '0') || 0;
const bi = parseInt(b.getAttribute('data-original-index') || '0') || 0;
return ai - bi;
```

- 问题与触发路径：`applySort()` 每次重查 `this.$container.children('.item')`，但只有注入时的那批首屏卡片带 `data-original-index`；瀑布流（AutoPagePlugin）后续 append 的卡片永远不会被本插件补标，也不会被 `ListPagePlugin.sortItems()` 补标（用户一旦点过本插件按钮，`jhs_sortMethod` 已被删除，`sortItems` 直接 return）。因此恢复原始顺序时，所有新卡片 `data-original-index` 缺失 → `parseInt(... || '0')` → 0，稳定排序后它们全部排在首屏第 0 项之前。
  触发：选中任一排序 → 滚到底触发瀑布流加载 1 页以上 → 再次点击当前选中项（取消选中、恢复原始顺序）→ 新加载的整页卡片跳到列表最顶部，原始顺序被打乱且无提示。
- 建议修法：在 `applySort()` 内先对当前 DOM 中所有无 `data-original-index` 的项按现序补写连续序号（从 `max(现有) + 1` 起，或维护独立的插入序号计数器）；`sortMethod === null` 的恢复分支不要用 `|| 0` 兜底缺失值，缺失项应保留其当前相对顺序并排在已标记项之后（或按首次出现顺序生成稳定序号）。

### P1-2 「加载全部」在自动加载进行中会误报「✓ 已全部加载」并提前移除按钮

- 严重度：P1
- 位置：`src/plugins/auto-page/ap-scroll.ts:165-193`；关联 `src/plugins/auto-page/ap-fetch.ts:22-24`
- 证据：

```ts
// ap-scroll.ts:170-175
while (plugin.pagination.hasMore && plugin.nextUrl) {
    const before = plugin.pageItems.length;
    await plugin.loadNextPage();
    if (plugin.pageItems.length === before) break;
    plugin.updateLoadAllBtn(`加载中...（第 ${plugin.currentPage} 页）`, true);
}
// ap-fetch.ts:22-24
if (!plugin.pagination.canLoad || !plugin.nextUrl) {
    return;
}
// ap-scroll.ts:184-192（无进展且 loader 非 error → 当作全部加载完）
} else {
    plugin.updateLoadAllBtn('✓ 已全部加载', false);
    plugin.supervisor.setTimeout(() => { ...remove... }, 2000);
}
```

- 问题与触发路径：`loadAllPages()` 只判断 `isLoadingAll` 与 `hasMore`，不判断 `pagination.isLoading`。auto 模式下滚到底会触发 `checkLoad → loadNextPage()` 在途；此时用户点「加载全部」：`canLoad` 为 false（phase=loading）→ 第一次 `loadNextPage()` 立即 return → `pageItems.length === before` → break → loader 此刻是 `waterfall-loading`，不是 `waterfall-error` → 走 else 显示「✓ 已全部加载」并在 2 秒后把按钮淡出移除。在途请求完成后页面继续追加，但按钮已消失，用户被明确告知「已全部加载」却是错的。
- 建议修法：break 前区分离场原因：若 `plugin.pagination.isLoading` 为真，等待状态机回到 idle（或 await 在途 Promise）后继续循环；只有「不在加载中且确实无进展」才判定完成。也可以让 `loadNextPage()` 在 `!canLoad` 时返回明确结果（`'busy' | 'done' | 'loaded'`）供循环判断。

### P1-3 预告片工具栏每次打开都向 body 挂一个右键委托，右键盘「快进」会重复触发屏蔽确认

- 严重度：P1
- 位置：`src/plugins/preview-video/video-toolbar.tsx:109-143`（关键 135 行）；关联 `src/core/util/util-dom.ts:108-133`、`src/plugins/preview-video-plugin.tsx:65-73`
- 证据：

```ts
// video-toolbar.tsx:132-143（每次 build 都执行）
$('#speed-btn').on('click', () => { ...speedVideo(); });
utils.rightClick(document.body, '#speed-btn', (event: MouseEvent) => {
    plugin.getBean('DetailPageButtonPlugin').filterOne(event);
});
$('#video-filterBtn').on('click', ...);
$('#video-favoriteBtn').on('click', ...);
// util-dom.ts:124-129（委托直接 addEventListener，无去重、无解绑句柄）
(el as HTMLElement).addEventListener('contextmenu', (event: MouseEvent) => {
    const target = (event.target as HTMLElement).closest(targetSelector);
    if (target) handler(event, target);
});
```

- 问题与触发路径：`handle()` 在 `.preview-video-container` 上绑点击 → 每次打开 fancybox 都走 `handleVideo() → buildVideoToolbar()`，而 `buildVideoToolbar` 没有「已构建」守卫，并且 `rightClick(document.body, '#speed-btn', ...)` 把委托挂在 document.body 上、永不解绑（PreviewVideoPlugin 没有 `destroy()`，是 `BasePlugin.destroy()` 空实现）。每打开一次预告片净增一个 body 级 contextmenu 监听。打开 N 次后右键「快进」→ `filterOne` 被调用 N 次 → `utils.q` 弹出 N 个堆叠的「是否屏蔽」确认层，确认后写 N 次 `FILTER_ACTION`；`$('#speed-btn').on('click')` 同样按文档级 id 选择，若旧工具栏仍在文档中也会叠加 speedVideo。
  触发：详情页打开预告片弹窗 → 关闭 → 再打开 → 右键「快进」（该交互本身也无任何提示，见 P3-27）。
- 建议修法：`buildVideoToolbar` 先检查 `#video-bottom-toolbar` 已存在则直接 return（幂等）；所有绑定改为 `$toolbar.on(...)` / `$videoWrap.on(...)` 内的作用域委托，或在构建前清理旧的 `#video-bottom-toolbar` 及其监听；移除 `document.body` 级 `rightClick`，并入 `$toolbar` 的 contextmenu 委托；PreviewVideoPlugin 补 `destroy()`（supervisor 或 AbortController）统一解绑。

---

## P2（明显体验缺陷 / 潜在 bug）

### P2-1 FC2 与 123av 页面的第三方站点按钮完全失去样式

- 严重度：P2
- 位置：`src/plugins/other-site-plugin.tsx:151-153`、`67`；关联 `src/plugins/plugin-manager.ts:63-68`、`src/core/page-context.ts:76-86`、`src/plugins/fc2-plugin.tsx:201`、`src/components/fc2/fc2-detail-dialog.tsx:77`
- 证据：

```ts
// other-site-plugin.tsx:151-153
get pageTypes(): PageType[] { return ['detail', 'list', 'home']; }
// other-site-plugin.tsx:67（CSS 只经 initCss 注入）
import otherSiteCssRaw from '../styles/other-site-plugin.css?raw';
// plugin-manager.ts:64-68（按 pageType 精确过滤）
private matchesPage(plugin: BasePlugin): boolean {
    const types = plugin.pageTypes;
    if (!types || types.length === 0) return true;
    return types.includes(pageContext.pageType);
}
// page-context.ts:76-86：advanced_search?type=3/100 → pageType='fc2'
// fc2-plugin.tsx:201：弹窗内仍直接调用 loadOtherSite
this.getBean('OtherSitePlugin')?.loadOtherSite(carNumWithoutPrefix, carNum).then();
// fc2-detail-dialog.tsx:77：弹窗包含 .movie-panel-info，按钮会真的被注入
<div className="movie-panel-info fc2-movie-panel-info" ...>
```

- 问题与触发路径：FC2/123av 页（`advanced_search?type=3|100`）的 `pageType` 是 `'fc2'`，而 OtherSitePlugin 的 `pageTypes` 不含 `'fc2'` → `processCss()` 跳过 `initCss()`（`other-site-plugin.css`、`preload-status-badge.css` 均未注入），但 FC2 弹窗仍直接调用 `loadOtherSite()` 注入按钮。结果：`.site-btn` 的灰底白字、圆角、`min-width` 全丢，退化为默认蓝色链接；`.site-tag`（多结果角标）失去 `position:absolute`，变成链接后的行内文字。
  触发：JavDB FC2 列表 → 打开任一 FC2 影片详情弹窗（或 type=100）。
- 建议修法：把 `'fc2'` 加入 `pageTypes`（handle 内已有 `window.isDetailPage`/列表分支判断，不会误触发其余逻辑），或把 other-site 的静态 CSS 提升到 main.tsx 的全局 `injectCss()`（该 CSS 无页面强依赖）；若担心 handle 副作用，可把 CSS 拆为「详情按钮基础样式」后在 FC2 页面由 FC2 插件一并注入。

### P2-2 预加载成功后被误判为失败（宿主卡片在请求期间脱离 DOM）

- 严重度：P2
- 位置：`src/plugins/other-site/osp-preload.tsx:209-218`；关联 `443-449`、`src/plugins/other-site/osp-preload-items.ts:21-31`
- 证据：

```ts
await preloadSite(plugin, carNum, siteConfig, $item);
// 结果已由 doPreloadSite 写入徽标，据此同步注册表
const badge = itemEl ? getItemPreloadStatus(itemEl) : '';
if (badge === 'success' || !itemEl) {
    plugin.preloadTasks.remove(key);
} else {
    plugin.preloadTasks.setStatus(key, 'failed');
}
```

- 问题与触发路径：`updatePreloadStatus()` 会通过 `findRelatedPreloadItems()` 把结果写到「同番号的当前展示卡片」。若请求期间原宿主卡片被移出 DOM（瀑布流重排 / 分页替换 / 推荐浮层关闭），而页面上仍有另一张同番号卡片（主列表 + 推荐浮层同番号是常态），`renderPreloadStatus` 只更新仍连接的兄弟卡片，原 detached `itemEl` 上的徽标停留在 `requesting`。请求成功后 `getItemPreloadStatus(itemEl)` 读到 `'requesting'` → 注册表被判为 `failed`，面板出现虚假失败行与「重试」，重试还会再发一次本可跳过的请求。
  触发：自动翻页/列表重排发生在某张卡片的预加载请求窗口内；该番号同时存在于推荐浮层或另一张卡。
- 建议修法：`doPreloadSite` 返回明确结果（`'success' | 'miss' | 'failed'`），任务闭包按返回值写注册表，不要回读可能已脱离宿主节点的徽标；或仅在 `itemEl.isConnected` 时读徽标，否则以缓存有效性（`isCacheEntryValid`）判定。

### P2-3 请求列表「取消」在途任务实际无效，状态会回弹

- 严重度：P2
- 位置：`src/plugins/other-site/osp-preload.tsx:185-218`、`251-260`；关联 `src/core/async-task-queue.ts`（cancel 仅 `markCancelled`）
- 证据：

```ts
// osp-preload.tsx:186-190（只在开工前自检一次）
if (handle.isCancelled()) { plugin.preloadTasks.setStatus(key, 'cancelled'); ... return; }
// 然后 await preloadSite(...)，此后不再检查取消位
await preloadSite(plugin, carNum, siteConfig, $item);
const badge = itemEl ? getItemPreloadStatus(itemEl) : '';
if (badge === 'success' || !itemEl) plugin.preloadTasks.remove(key);
// osp-preload.tsx:251-260：取消时立刻把记录改为 cancelled 并清除徽标
plugin.preloadQueue.cancel(key);
plugin.preloadTasks.setStatus(key, 'cancelled');
... clearPreloadStatus(...)
```

- 问题与触发路径：`AsyncTaskQueue.cancel()` 对 running 任务只能置取消位，任务闭包只在 `await preloadSite()` 之前检查一次。用户在请求在途时点「取消」：徽标被 `clearPreloadStatus` 删除、记录变 `cancelled`；请求完成后 `doPreloadSite` 又把成功徽标写回，闭包按徽标把记录删除（或改成 failed）。用户看到「取消成功 → 徽标消失 → 徽标又变成功 / 行又变失败」，取消语义被无声撤销。
- 建议修法：`preloadSite` 之后再次检查 `handle.isCancelled()`（或记录取消集合），取消态优先：不写成功徽标/不覆盖 `cancelled` 记录；`clearPreloadStatus` 改到确认取消之后（`await` 返回且已取消时再清），并让 `doPreloadSite` 接受 `isCancelled` 回调跳过徽标与注册表写入。

### P2-4 被 Cloudflare 拦截的站点在新卡片上永久显示「排队中」

- 严重度：P2
- 位置：`src/plugins/other-site/osp-preload-observer.ts:37-45`；关联 `src/plugins/other-site/osp-preload.tsx:124-125`
- 证据：

```ts
// osp-preload-observer.ts:40-44
} else if (!item.find(`[data-site-id="${site.id}"]`).length) {
    const active = plugin.preloadTasks.get(`${carNum}_${site.id}`);
    render(plugin, item, site.id, active?.status === 'requesting' ? 'requesting' : 'queued');
}
// osp-preload.tsx:124-125（调度侧直接跳过被拦截站点）
if (plugin.blockedSiteIds.has(siteConfig.id)) continue;
```

- 问题与触发路径：某站点本轮因 Cloudflare 被加入 `blockedSiteIds` 后，`preloadListPage` 不再为它入队；但瀑布流新增卡片触发 `schedule() → syncBadges()` 时，`syncPreloadBadges` 并不知道 `blockedSiteIds`，照旧为无徽标的卡片渲染 `queued`。这些「排队中」永远不会被执行，筛选栏「排队中」计数虚高且无法消除（只能刷新页面）。
  触发：预加载过程中某站点返回 403/Just a moment → 继续滚动加载新卡片。
- 建议修法：`syncPreloadBadges` 过滤 `plugin.blockedSiteIds`（或在 `render` 前判断），对被拦截站点渲染 `failed` 或直接不渲染徽标；`blockedSiteIds` 变化时主动 `refreshFilterBar`。

### P2-5 请求列表面板每次状态刷新都重建 innerHTML，丢失滚动位置与键盘焦点

- 严重度：P2
- 位置：`src/plugins/other-site/osp-preload-panel.tsx:144-155`、`56-62`；关联 `src/styles/other-site/preload-queue-panel.css:193`（`.jhs-pqp-list { overflow-y: auto }`）
- 证据：

```ts
// osp-preload-panel.tsx:148-154
el.innerHTML = jsxToString(
    <PreloadQueuePanel rows={collectPanelRows(plugin)} counts={plugin.preloadTasks.counts()} ... />
);
// 每 120ms 防抖、每个任务状态变化都会触发
```

- 问题与触发路径：队列并发 >1 或大量任务时，面板几乎持续刷新。`.jhs-pqp-list` 是内滚动容器：用户滚到中段查看失败项，下一次状态变化后 `innerHTML` 重建 → 滚动回到顶部；键盘用户 Tab 到某行「重试/取消」后，刷新把焦点节点删除 → 焦点掉回 body，继续 Tab 需从头开始。这也是每 120ms 一次的全量 DOM 重建开销。
  触发：打开请求列表 → 滚到列表中部 → 等待任一任务状态变化（入队/开始/完成）。
- 建议修法：刷新前记录 `list.scrollTop` 与 `document.activeElement` 的 `data-act`+`data-key`，重建后恢复；或改为按行 diff/复用节点（最小改动：只更新发生变化行）。面板打开期间可临时降低刷新频率（如 300ms）。

### P2-6 面板关闭按钮「×」没有可访问名

- 严重度：P2
- 位置：`src/components/other-site/preload-queue-panel.tsx:79-81`
- 证据：

```tsx
<button type="button" className="jhs-pqp-btn jhs-pqp-close" data-act="close">
    ×
</button>
```

- 问题与触发路径：纯图标控件，无 `aria-label`/`title`，屏幕阅读器读作「times」或「乘号」，无法获知是关闭面板；同时 `title` 缺失也让鼠标用户无 tooltip。触发：任意打开请求列表面板后的读屏导航。
- 建议修法：加 `aria-label="关闭预加载请求列表"`（或 `title` + `aria-label`），保持 `type="button"`；若坚持纯符号视觉，可加 `<span aria-hidden="true">×</span>` 并用 aria-label 提供名称。

### P2-7 请求列表面板全部操作按钮高 24px，低于 44px 移动端点击目标

- 严重度：P2
- 位置：`src/styles/other-site/preload-queue-panel.css:147`（`.jhs-pqp-btn { height: 24px }`）、`184`（`.jhs-pqp-close`）；组件见 `src/components/other-site/preload-queue-panel.tsx:63-81`、`96-132`
- 证据：

```css
.jhs-pqp-btn { height: 24px; padding: 0 8px; ... }
.jhs-pqp-close { padding: 0 7px; font-size: var(--jhs-font-size-lg); }
```

- 问题与触发路径：面板的「全部重试 / 清空已结束 / × / 置顶 / 取消 / 重试 / 移除」全部 24px 高，行内按钮间距仅 `--jhs-space-xs`；移动端误触率高，且小目标之间容易点错（取消 vs 重试语义相反）。触发：移动端打开请求列表面板批量操作。
- 建议修法：移动端媒体查询下给 `.jhs-pqp-btn` 提升到 `min-height: 44px`（或整体改为 32px + 触控补偿内边距），并加大行内按钮间距；桌面可保持紧凑。

### P2-8 重复 `#otherSiteBox` 场景下只有第一份按钮会被探测更新

- 严重度：P2（条件触发）
- 位置：`src/plugins/other-site-plugin.tsx:271-272`；关联 `src/plugins/other-site/osp-probe.tsx:32-36`、`src/components/other-site/other-site-btn.tsx:13-17`
- 证据：

```ts
// other-site-plugin.tsx:271-272：同一份 HTML 追加到两个容器
$('.movie-panel-info').append(boxHtml);
$('.container .info').append(boxHtml);
// osp-probe.tsx:32：按 id 取按钮（重复 id 只命中第一个）
const buttonEl = $(`#${siteConfig.id}`);
// other-site-btn.tsx:14-15（组件注释自述重复 append 会产生重复 id）
```

- 问题与触发路径：`loadOtherSite()` 每次执行都把同一份含 `id="otherSiteBox"`、`id="missAvBtn"` 等固定 id 的 HTML append 到两个容器；当两个选择器同时命中（或 `loadOtherSite` 被重复调用而旧盒未清除）时，页面上出现多份同 id 节点。`probeSite` 用 `#missAvBtn` 只更新文档中第一个副本，其余副本的按钮永远没有 `href`、没有成功/失败配色与「多结果」角标，成为死链；`renderSettingsArea` / `getElementById('settingsArea')` 同样只命中第一份。`osp-visit-count` 的注释与 `data-site-id` 设计已承认「重复 id」是预期场景，但探测侧没有跟进。
  触发：详情页在设置开关「外部网站」关闭→开启后再次 `loadOtherSite`（旧盒未被移除的路径）、或 `.movie-panel-info` 与 `.container .info` 同时存在。
- 建议修法：`probeSite` 改为 `$('[data-site-id="' + id + '"]')` 遍历所有副本更新；`loadOtherSite` 追加前先按容器定位并移除已有 `#otherSiteBox`（或给容器加类名而非 id）；`renderSettingsArea`/`setupEventListeners` 改用 `data-*` 定位（见 P3-26）。

### P2-9 预告片工具栏无「已构建」守卫，异步完成后不校验宿主是否仍连接

- 严重度：P2
- 位置：`src/plugins/preview-video/video-toolbar.tsx:33-55`、`108`；关联 `src/plugins/preview-video-plugin.tsx:61-91`
- 证据：

```ts
const $video = $('#preview-video');
if (!$video.length) return;               // 仅入口检查一次
...
const videoMap = await fetchDmmPreviewVideo(carNum);   // 网络等待，无取消
...
$videoWrap.append($toolbar);              // 不校验 $videoWrap 是否仍在文档
$('#speed-btn').on('click', ...);         // 文档级 id 选择
```

- 问题与触发路径：`fetchDmmPreviewVideo` 可能耗时数秒（DMM API + 播放页）。等待期间用户关闭 fancybox（或关闭后重开另一部影片）→ 续体仍向已脱离的 `$videoWrap` append 工具栏，并按文档 id 绑定 `#speed-btn/#video-filterBtn/#video-favoriteBtn`：若新弹窗已打开，绑定落到新弹窗的按钮上（重复处理）；若尚未打开，绑定到不存在节点（静默丢失）。`buildVideoToolbar` 也没有 `#video-bottom-toolbar` 存在性判断，重复调用会叠加工具栏 DOM。
  触发：打开预告片 → DMM 解析未完成时立即关闭 → 再打开同一/另一部影片。
- 建议修法：`await` 后重新校验 `$video.isConnected` 与 `#preview-video` 仍为同一元素，否则放弃构建；构建前若 `#video-bottom-toolbar` 已存在先移除/直接返回；绑定用 `$videoWrap` 作用域委托，并在 fancybox 关闭（`afterClose`）时清理。

---

## P3（轻微改进）

### P3-1 画质切换失败后 src 已变、active 高亮未变

- 严重度：P3
- 位置：`src/plugins/preview-video/video-toolbar.tsx:113-129`
- 证据：先在 `try` 内 `$video.attr('src', src); videoEl.load(); videoEl.currentTime = currentTime; await videoEl.play();`，`play()` reject 后只 `console.error`，`removeClass('active').css(...)` 与 `$btn.addClass('active')` 位于 await 之后未执行。
- 问题与触发路径：自动播放策略/解码失败/切换瞬间再次点击都会让 `play()` reject：视频源已经换掉，但按钮高亮仍指向旧画质，用户看到「点了没反应」且找不到真实播放状态。触发：弱网或快速连点两个画质按钮。
- 建议修法：`await play()` 之前先提交按钮态（或失败时回滚 `src` 与按钮态），失败走 `show.error` 提示（字符串），不要只 console。

### P3-2 画质切换失败使用 `console.error`，不符合项目日志分层

- 严重度：P3
- 位置：`src/plugins/preview-video/video-toolbar.tsx:127-129`
- 证据：`} catch (err) { console.error('切换画质失败:', err); }`（无 `${LOG}`/`%c` 跟踪模板，不属于集成脚本例外）
- 问题与触发路径：项目自有代码错误路径应按 `AGENTS.md §9.2` 用 `clog.error` 进入页内面板；当前错误只在 devtools 可见，用户与诊断面板都看不到。
- 建议修法：改为 `clog.error('切换画质失败:', err)`。

### P3-3 DMM 解析失败提示可能渲染成 `[object Object]`

- 严重度：P3
- 位置：`src/plugins/preview-video/dmm-resolver.tsx:327-332`
- 证据：

```ts
const first = errors[0];
const firstMsg = first instanceof Error && first.message ? first.message : first;
clog.error(`解析失败: ${firstMsg}`, errors);
if (this.showErrorMessages) {
    show.error(`解析失败: ${firstMsg}`);
}
```

- 问题与触发路径：`_extractTrailerLinks` 内部 `gmHttp.get` 的拒绝值不保证是 `Error`（GM 的失败回调常为对象/字符串），`Promise.any` 的 `errors` 可能包含非 Error；`firstMsg` 直接回退为对象 → `show.error` 收到 `"解析失败: [object Object]"`。这正是 §9.3 禁止的 `e.message || e` 形态。
- 建议修法：按统一写法 `first instanceof Error ? first.message : String(first)`；对非 Error 拒绝值再兜底为「未知错误」。

### P3-4 重复请求同番号会重复追加「多结果」角标

- 严重度：P3
- 位置：`src/plugins/preview-video/dmm-resolver.tsx:160-174`
- 证据：`_searchContentIds` 命中多结果时每次 `$fanzaBtn.append(jsxToString(<SiteResultTag />));`，无「已存在则跳过」判断；`fetchVideo` 只在成功时写缓存，失败后 `buildVideoToolbar` 会再次调用 `fetchDmmPreviewVideo` 重走搜索。
- 问题与触发路径：首次 DMM 解析失败（未缓存）→ 用户点开预告片 → 第二次 `_searchContentIds` 再次命中多结果 → `#fanzaBtn` 上叠加第二个「多结果」角标。触发：`#fanzaBtn` 已存在且第一次解析失败后重试打开预览。
- 建议修法：append 前判断 `$fanzaBtn.find('.site-tag').length`；或把「多结果」标记做成幂等的 set/remove。

### P3-5 `VIDEO_QUALITY_LIST` 重复 id 生成重复 DOM id

- 严重度：P3
- 位置：`src/components/preview-video/preview-video-quality-btn.tsx:43`；关联 `src/constants/video-quality.ts:16-40`（多个选项共用 `id: 'video-mhb'`）
- 证据：`id={opt.id}`，而常量里 `video-mhb` 出现 5 次、`video-mmb`/`video-hmb` 等各自重复；多个画质有链接时同时渲染多个相同 id 的 `<button>`。
- 问题与触发路径：HTML id 唯一性被破坏；后续任何 `$('#video-mhb')`、`document.getElementById`、label/for、aria 关联都会只命中第一个，埋下难查的选择器 bug。当前代码用 class 委托未触发，但属潜在坑。
- 建议修法：按钮 id 改为 `video-${opt.quality}`（quality 唯一），或去掉 id 只保留 `data-quality`。

### P3-6 键盘翻页插件的 window 监听未纳入生命周期管理

- 严重度：P3
- 位置：`src/plugins/key-page-turning-plugin.ts:71-99`
- 证据：`window.addEventListener('keydown', ...)`、`window.addEventListener('keyup', ...)` 直接绑定，插件未定义 `destroy()`、未用 supervisor；`lockLeft/lockRight` 为实例字段。
- 问题与触发路径：`destroyAll()` 时无法解绑（`BasePlugin.destroy` 为空实现），诊断/热重载或未来页面内重建插件时监听会重复叠加，方向键一次翻两页。当前仅在 beforeunload 销毁，影响有限。
- 建议修法：改用 `TaskSupervisor` 并在 `destroy()` 中 abort；或将处理器存为字段提供显式解绑。

### P3-7 排序插件观察器与事件绑定无销毁路径；等待容器的 observer 失败时永久观察

- 严重度：P3
- 位置：`src/plugins/page-sort-plugin.ts:210-228`、`262-278`、`303-340`
- 证据：`waitForContainer()` 的 `new MutationObserver(...).observe(document.body, { childList: true, subtree: true })` 仅在 `createSortSelector()` 成功时 `disconnect()`；失败时每个 body 子树变更都会重跑 `createSortSelector()` 并 `console.warn`。`sortGuard` 保存在字段但无 `destroy()`；`$buttons.on`、`$('#sort-toggle-btn').on` 均为直绑。
- 问题与触发路径：非列表布局（如 `.toolbar` 选择器不匹配的改版页）会长期保留 body 级 observer，DOM 频繁变更时持续做查询并刷 console 警告；插件销毁后 sortGuard 仍存活（页面卸载前）。
- 建议修法：插件改为 supervisor 管理 observer/监听；`waitForContainer` 增加退避/最大尝试次数并在成功或放弃后 disconnect；补 `destroy()`。

### P3-8 与 jhs 排序系统的互斥绑定指向从不存在的元素（死代码）

- 严重度：P3
- 位置：`src/plugins/page-sort-plugin.ts:332-340`
- 证据：`$('#sort-toggle-btn').on('click', () => { this.activeSort = null; ... });`；全仓 grep 只在 `hit-show-plugin.tsx:70`、`top250-plugin.tsx:86` 看到 `$('#sort-toggle-btn').remove()`，`list-page-plugin.tsx:184-186` 明确注释「从已删除的 ListPageButtonPlugin 迁入（原『排序切换』按钮随之删除）」，**没有任何地方创建该按钮**。
- 问题与触发路径：互斥逻辑实际永远不会触发；文件头与 332 行注释描述的协调契约已过期，后续维护者可能据此误判。清理 jhs 排序的历史数据（`jhs_sortMethod`）仍靠点击本插件按钮完成，行为上无影响。
- 建议修法：删除该死绑定与相关注释，或改为监听真实存在的排序入口；`sortItems` 的兼容分支可保留（历史用户数据）。

### P3-9 排序守卫 5 次上限后在瀑布流加载中静默停止跟随排序

- 严重度：P3
- 位置：`src/plugins/page-sort-plugin.ts:262-278`
- 证据：`if (this.sortGuardRetries >= this.MAX_GUARD_RETRIES) { console.warn(...); return; }`，计数器只在用户点击排序按钮时清零（311 行）。
- 问题与触发路径：开启排序后连续加载 ≥5 个瀑布流页（每次 append 都触发守卫重排并 +1），第 6 页起不再自动重排，新卡片以原始顺序堆在尾部，用户看到的排序突然"失效"且只有 console 提示；再次点击排序按钮才恢复。属文件头注释承认的「重试上限」权衡，但缺少用户可见反馈。
- 建议修法：把「外部修改」与「瀑布流 append」区分计数（append 不算异常重入，可不计上限），或达到上限时在按钮组旁给出可见提示并提供「重新应用」入口。

### P3-10 排序按钮是 `<span class="button is-small">`，键盘不可达

- 严重度：P3（继承原脚本结构）
- 位置：`src/plugins/page-sort-plugin.ts:112-117`、`298-300`
- 证据：`return $('<span>', { text: text, class: 'button is-small' });`，点击委托绑定 `.button.is-small`；span 无 `tabindex`/`role="button"`。
- 问题与触发路径：外观是按钮但 Tab 无法聚焦、Enter/Space 无法触发，纯键盘用户无法使用排序。触发：键盘导航列表页。
- 建议修法：改为原生 `<button type="button" class="button is-small">`（Bulma 对 button 同样生效），或补 `role="button" tabindex="0"` 与 Enter/Space 处理。

### P3-11 瀑布流错误重试的 loader 是 click-only div，键盘不可达（两处）

- 严重度：P3
- 位置：`src/plugins/auto-page-plugin.ts:165-174`、`src/plugins/list-waterfall-plugin.ts:203-207`
- 证据：`this.supervisor.addEventListener(loader, 'click', () => { ... retry ... });`，loader 由 `document.createElement('div')` 创建，无 `role`/`tabindex`/`aria-label`。
- 问题与触发路径：加载失败后状态条显示「加载失败，点击重试」，但键盘用户无法聚焦触发；读屏也不会播报这是可操作控件。触发：瀑布流请求失败后用键盘操作。
- 建议修法：错误态时给 loader 加 `role="button" tabindex="0"` 并处理 Enter/Space（或内部渲染一个真正的 `<button>`）。

### P3-12 清单瀑布流 GM 菜单文案在切换后不刷新

- 严重度：P3
- 位置：`src/plugins/list-waterfall-plugin.ts:156-159`、`166-177`
- 证据：`GM_registerMenuCommand(`${isEnabled() ? '✓' : '✗'} 清单瀑布流自动翻页`, ...)` 只在 handle 时计算一次；`toggleEnabled` 只改存储并 confirm 刷新页面。
- 问题与触发路径：用户切换后选择「不刷新」→ 菜单仍显示旧勾选状态，与真实开关不一致；再点一次会反向切换，容易误操作。触发：菜单切换后取消刷新。
- 建议修法：切换后 `GM_unregisterMenuCommand` 旧命令并重新注册（ID 稳定），或菜单标题动态读取（部分管理器支持函数标题）；至少在 console 之外给出 toast 提示当前状态。

### P3-13 清单瀑布流 `currentPage += 1` 与滚动同步存在竞争

- 严重度：P3
- 位置：`src/plugins/list-waterfall/lw-fetch.ts:148-153`；关联 `src/plugins/list-waterfall/lw-scroll.ts:27-39`
- 证据：`plugin.currentPage += 1;` 基于共享字段自增，而 `updateCurrentPageFromScroll` 在每次滚动时按 `pageItems` 重写 `currentPage`。
- 问题与触发路径：加载请求在途时用户上滚 → `currentPage` 被同步回较小页码 → 响应返回后 `currentPage += 1` 得到错误页码，压入 `pageItems` 的 `page` 也错位；后续 MAX_PAGES 保护与日志页码随之漂移（地址栏已不同步，故无用户可见严重后果）。触发：加载下一页期间快速上滚。
- 建议修法：加载成功时用 `pageItems[pageItems.length-1].page + 1` 或独立计数器（如 `loadedPages`）记录真实页序，不要把「滚动当前页」与「已加载页数」共用同一字段。

### P3-14 清单瀑布流去重只看下一页第一项

- 严重度：P3（继承原脚本）
- 位置：`src/plugins/list-waterfall/lw-fetch.ts:120-131`
- 证据：`if (newLis.length > 0 && (newLis[0] as HTMLElement).id && plugin.loadedIds.has((newLis[0] as HTMLElement).id))`。
- 问题与触发路径：下一页与当前页部分重叠（首项新、后续重复）或 li 无 id 时会重复 append；分页边界漂移时列表出现重复清单。触发：站点分页数据在两个请求之间变化。
- 建议修法：对 `newLis` 全量按 id 过滤（`loadedIds.has(id)` 则跳过），并只把新增项计入页码判断。

### P3-15 自动翻页对 `$dom.find()` 的返回值做了错误的 null 判断

- 严重度：P3
- 位置：`src/plugins/auto-page/ap-fetch.ts:92-93`
- 证据：

```ts
const nextLinkEl = $dom.find(selectorConfig.nextPageSelector);
plugin.nextUrl = nextLinkEl == null ? undefined : nextLinkEl.attr('href');
```

- 问题与触发路径：jQuery `.find()` 永远返回 jQuery 对象（无匹配为空集合，不是 null），`== null` 恒为 false；实际依赖空集合 `.attr('href')` 返回 `undefined` 才碰巧正确。后续若有人把 `nextUrl` 改成需要区分「空 href」与「无链接」，该判断会误导。属「jQuery 对象与 DOM 元素混用」类。
- 建议修法：`plugin.nextUrl = nextLinkEl.length ? nextLinkEl.attr('href') : undefined;`（`auto-page-plugin.ts:179-182` 对 DOM 元素用 `nextLinkEl == null` 是正确的，别混用两种写法）。

### P3-16 「重复数据」错误态点击后无任何反馈（重试死路）

- 严重度：P3
- 位置：`src/plugins/auto-page-plugin.ts:165-174`；关联 `src/plugins/auto-page/ap-fetch.ts:73-81`
- 证据：重复数据分支 `plugin.nextUrl = null; plugin.pagination.loadError(); plugin.setState('waterfall-error', '翻页内容出现重复数据...');`；loader 点击时 `pagination.retry(); loadNextPage()`，而 `loadNextPage` 因 `!plugin.nextUrl` 立即 return，状态类保持 `waterfall-error`。
- 问题与触发路径：错误态下 loader 可点，但点击不改变任何文案/状态，用户会反复点击以为没反应。触发：触发 JavDB 页码上限后点击 loader。
- 建议修法：点击前判断错误类型（重复数据时直接忽略点击或改为「已停止」态），或把该文案改为非交互状态（移除 error 类、禁止重试）。

### P3-17 「加载全部」的禁用只是加 class，没有真正 disabled

- 严重度：P3
- 位置：`src/plugins/auto-page/ap-scroll.ts:207-215`
- 证据：`plugin.loadAllBtn.classList.add('jhs-load-all-disabled')`，未设置 `disabled` 属性/`aria-disabled`；点击处理靠 `if (!plugin.isLoadingAll)` 防重入。
- 问题与触发路径：读屏与键盘用户无法感知按钮已禁用（仍可聚焦、可点击），视觉上若 CSS 只改颜色则仅一种手段表达状态。触发：加载全部进行中。
- 建议修法：同时设置 `btn.disabled = disabled`（真实禁用）与 `aria-busy`；进行中 `aria-live` 通报进度。

### P3-18 「加载全部」进行中关闭瀑布流不会停止加载

- 严重度：P3
- 位置：`src/plugins/auto-page/ap-scroll.ts:106-110`、`165-198`
- 证据：`hideLoadAllBtn` 只 `remove` 按钮并把 `loadAllBtn` 置 null；`loadAllPages` 循环条件只有 `pagination.hasMore && nextUrl`，不检查按钮/功能开关；`updateLoadAllBtn` 对 null 跳过。
- 问题与触发路径：用户在「加载全部」循环中关闭瀑布流（设置面板即时生效）→ 按钮消失但循环继续逐页抓取并 append，直到页码上限/重复检测，期间无任何 UI 与取消入口。触发：加载全部进行中切换设置。
- 建议修法：循环条件加入 `plugin.loadAllBtn`（或独立的 `loadAllEnabled` 标志），`hideLoadAllBtn` 时置 false 让循环在下一页边界退出并清理 loader 状态。

### P3-19 「加载全部」进度文案使用滚动页码而非已加载页码

- 严重度：P3
- 位置：`src/plugins/auto-page/ap-scroll.ts:174`
- 证据：`plugin.updateLoadAllBtn(`加载中...（第 ${plugin.currentPage} 页）`, true);`，`currentPage` 由 `checkScrollPosition` 按滚动位置同步。
- 问题与触发路径：用户点「加载全部」时停留在底部，`currentPage` 落后于真实加载页，文案长期显示「第 3 页」而实际已加载到第 8 页，进度显示失真。触发：加载全部期间不滚动。
- 建议修法：用 `plugin.pageItems.length`（已加载页数）或最后一个 `pageItems[].page` 显示进度。

### P3-20 预加载相关 MutationObserver 在每次 DOM 变更时同步全量重算

- 严重度：P3（性能）
- 位置：`src/plugins/other-site/osp-preload-observer.ts:54-63`、`67-84`
- 证据：`schedule()` 内同步执行 `syncBadges(); ensureFilterBar(plugin); refreshFilterBar(plugin);`，防抖只作用于 `preload()`；body 级 `subtree: true` 观察器每次回调都 `document.querySelectorAll(weeklyRecommendItem)` 并 `.some(item.matches(preloadItem))`，随后 `mutations.some(...node.querySelector...)` 全量扫描。
- 问题与触发路径：瀑布流追加、徽标注入、筛选栏重建都会触发主容器 observer；页面繁忙时每帧多次全列表 `findCarNumAndHref` + 持久化读取（`readPersistentMap` 每次重建对象），长列表上可感知卡顿。触发：连续滚动加载瀑布流。
- 建议修法：把 `syncBadges/ensureFilterBar/refreshFilterBar` 一并纳入同一个 150-300ms 防抖；body observer 的推荐区域检测缓存最近结果，或在 `mutation.target` 层面先做 cheap 判断再 querySelectorAll。

### P3-21 请求列表面板每次打开/关闭都向 supervisor 追加监听且不回收

- 严重度：P3
- 位置：`src/plugins/other-site/osp-preload-panel.tsx:43-47`、`95-142`
- 证据：每次 `togglePreloadQueuePanel` 打开都 `plugin.supervisor.addEventListener(el, ...)` 共 5 个（click/pointerdown/move/up/cancel）+ drag 闭包；关闭时 `el.remove()` 但 supervisor 的 entries 只在 `abort()` 时清理，`TaskSupervisor` 对 listener 条目没有单项移除 API。
- 问题与触发路径：反复开关面板 N 次 → supervisor entries 累积 5N 条并持有 detached `el` 引用（内存不释放，直到页面关闭/插件 destroy）。触发：频繁打开查看队列。
- 建议修法：`destroyPreloadQueuePanel` 中用保存的 AbortController 或显式 `removeEventListener` 解绑（或在 supervisor 增加按 target 清理）；更简单：面板容器只创建一次并 `display:none` 切换显隐。

### P3-22 请求列表面板无 ESC 关闭与打开后焦点管理

- 严重度：P3
- 位置：`src/plugins/other-site/osp-preload-panel.tsx:35-50`
- 证据：`togglePreloadQueuePanel` 只 append + 绑 click/pointer，不处理 `keydown Escape`，不把焦点移入面板。
- 问题与触发路径：浮动面板虽非模态，但用户习惯 Esc 关闭浮层；打开后焦点仍在页面原处，键盘用户需大量 Tab 才能到达面板按钮。触发：键盘打开「请求列表」入口。
- 建议修法：面板打开时聚焦关闭按钮（或标题），监听 `keydown` Esc 关闭并把焦点还给触发按钮；关闭按钮 `aria-label` 见 P2-6。

### P3-23 「清空已结束」无确认，误点丢失重试入口

- 严重度：P3
- 位置：`src/components/other-site/preload-queue-panel.tsx:71-78`；处理 `src/plugins/other-site/osp-preload-panel.tsx:217-219`
- 证据：`data-act="clear-terminal"` 直接 `plugin.preloadTasks.clearTerminal()`，无二次确认；该操作会抹掉失败任务的「重试」入口（缓存未写入，需重新滚动/刷新才会再次入队）。
- 问题与触发路径：失败任务较多时想点「全部重试」误点相邻的「清空已结束」→ 失败记录清空，无法再重试，只能刷新页面重新预加载。触发：密集按钮行（24px 高，见 P2-7）误触。
- 建议修法：终态记录 >N 时二次确认（可用 utils.q）；或把「清空」放到面板底部/菜单内降低误触。

### P3-24 `getEnabledSites` 不校验持久化 JSON 是否为数组

- 严重度：P3
- 位置：`src/plugins/other-site/osp-enabled-sites.ts:12-18`
- 证据：

```ts
const stored = localStorage.getItem(ENABLED_SITES_KEY);
if (stored) {
    try { return JSON.parse(stored) as string[]; } catch { /* 损坏回退默认 */ }
}
return plugin.siteConfigs.map((siteConfig) => siteConfig.id);
```

- 问题与触发路径：`JSON.parse('null')`/`'{}'`/`'123'` 均解析成功，返回非数组；`enabled.includes(...)` / `.filter` 会抛 TypeError（null 直接崩），异常沿 `handle()/syncPreloadBadges` 冒泡成 unhandled rejection，预加载与筛选栏整体失效。触发：用户手工改 localStorage、旧版本写入非数组格式、或浏览器扩展写坏键值。
- 建议修法：解析后 `Array.isArray(parsed) ? parsed.filter(x => typeof x === 'string') : 默认`；顺带过滤已不存在的 siteId。

### P3-25 站点启用设置区为死代码（`#settingsArea`/`#siteCheckboxes` 全仓无创建方）

- 严重度：P3
- 位置：`src/plugins/other-site-plugin.tsx:377-428`；关联 `src/components/other-site/other-site-checkbox.tsx`（唯一使用方）
- 证据：`renderSettingsArea()` / `setupEventListeners()` 分别查 `document.getElementById('siteCheckboxes')`、`document.getElementById('settingsArea')`；全仓 grep（除本文件）无任何创建这两个 id 的代码；`setupEventListeners` 的 change 委托与 `saveEnabledSites` 实际不会被触发。`loadOtherSite` 每次仍 `await` 完探测后执行这两个空操作。
- 问题与触发路径：站点启停现在由设置弹窗的「外部网站」面板承担，残留方法每次 `loadOtherSite` 都做一次无效 DOM 查询；`OtherSiteCheckbox` 组件成为无人使用的死代码，后续维护者容易误以为详情页仍有勾选开关。
- 建议修法：删除 `renderSettingsArea` / `setupEventListeners` / `OtherSiteCheckbox`（及 `saveEnabledSites` 若无其他入口），保留 `getEnabledSites` 读取旧数据；若产品仍需页内启停，明确迁移到设置面板并删除旧 id 逻辑。

### P3-26 `probeSite` 的 `initUrl` 分支在 try 之外 await，且操作的是可能已被替换的按钮引用

- 严重度：P3
- 位置：`src/plugins/other-site/osp-probe.tsx:32-37`
- 证据：

```ts
const buttonEl = $(`#${siteConfig.id}`);
if (siteConfig.initUrl) {
    buttonEl.attr('href', await siteConfig.initUrl(carNum));
    buttonEl.css('backgroundColor', plugin.warnBackgroundColor);
}
```

- 问题与触发路径：`initUrl` 内会 `await getSettingCache()`（可能失败）；失败时异常不在本函数 catch 内，由 `loadOtherSite` 的 `Promise.all` 拒绝 → `loadOtherSite().then()` 无 catch → unhandled rejection，且本次 `loadOtherSite` 后续的 `renderSettingsArea/setupEventListeners` 不再执行。另外 await 期间若设置切换重建了按钮，`buttonEl` 指向旧节点，href 写在已脱离的 DOM 上。
- 建议修法：把整个函数体（含 initUrl 分支）纳入统一 try/catch，await 后重新 `$('#id')` 取当前节点；`loadOtherSite().then()` 补 `.catch`（见 P3-27）。

### P3-27 多个入口的浮动 Promise 无 catch

- 严重度：P3
- 位置：`src/plugins/other-site-plugin.tsx:186`、`223-224`；`src/plugins/preview-video-plugin.tsx:74-76`、`70`、`83`
- 证据：`this.loadOtherSite().then();`、`preloadListPage(this).then();`、`this.initDmm().then();`、`this.handleVideo().then();`、`setupEventListeners` 内 `this.handleSite(carNum, siteConfig).then();`——`.then()` 不带 rejection handler，不会"吞掉"错误，反而是制造 unhandled rejection 的典型写法。
- 问题与触发路径：上述任一异步路径抛错（存储读取失败、站点配置缺失、设置 API 拒绝）都会在控制台留下 unhandled rejection，且用户无任何反馈；`loadOtherSite` 中断时设置区/事件绑定也不会执行。触发：网络/存储异常。
- 建议修法：统一 `void fn().catch((e) => clog.error('...失败:', e))`；或让这些入口函数内部完整 try/catch 后返回 `Promise<void>`（当前注释已声称「不抛出」但实际不成立）。

### P3-28 预加载缓存整体替换存在跨标签页丢失更新

- 严重度：P3（多标签页场景）
- 位置：`src/plugins/other-site/osp-preload.tsx:376-382`；关联 `src/core/storage/persistent-data-store.ts`（`replaceNamespace`）
- 证据：

```ts
const cache = readPersistentMap<unknown>('otherSite', storageKey);  // 本页内存镜像快照
const cacheKey = carNum + '_' + siteConfig.id.replace('Btn', '');
cache[cacheKey] = { ...resultData, ts: Date.now() };
replacePersistentMap('otherSite', storageKey, cache);              // 整 namespace 替换
```

- 问题与触发路径：同页内读写是同步的、不会互相踩；但 `replaceNamespace` 会用本页快照覆盖后端整个 namespace。两个标签页同时预加载/探测时，A 页的整表写入会抹掉 B 页刚写入的缓存条目（不丢已有条目的场景除外），表现为部分番号缓存"消失"、下次重复请求。触发：同一账号开两个列表页并都触发预加载。
- 建议修法：写入改为 `writePersistentEntry('otherSite', key, cacheKey, value)` 单条 upsert（持久层 `set()` 是逐条写、无整表替换）；若必须整表替换，先 `await persistentDataStore.refreshNamespace('otherSite')` 再改。

### P3-29 `retryPreloadTask` 在「推荐宿主已关闭」等提前返回路径仍报告成功

- 严重度：P3
- 位置：`src/plugins/other-site/osp-preload.tsx:230-239`、`170-178`
- 证据：`enqueuePreloadTask` 在 `itemEl?.matches(weeklyRecommendItem) && (!itemEl.isConnected || !itemEl.matches(preloadItem))` 时直接 `return key`（不入队）；`retryPreloadTask` 无条件 `return true`。
- 问题与触发路径：面板点「重试」时，若同番号只存在于已关闭的推荐浮层（`findListItemByCarNum` 返回推荐项且 `preloadItem` 不匹配），或同键任务仍在队列，入队被跳过但面板仍重建、记录仍在，用户以为已重试；实际没有新任务。触发：推荐浮层关闭后从面板重试其番号。
- 建议修法：让 `enqueuePreloadTask` 返回是否真正入队（或 `{key, enqueued}`），`retryPreloadTask` 据此返回；面板对未入队给出提示或移除记录。

### P3-30 评分解析只接受带小数点的分数，整数评分被当作 0

- 严重度：P3
- 位置：`src/plugins/page-sort-plugin.ts:97-104`
- 证据：`const match = text.match(/(\d+\.\d+)/); if (!match) return 0;`
- 问题与触发路径：若某卡片评分显示为整数（如「8分」）或全角/千分位格式，`getScore` 返回 0，评分排序把它排到最前（升序）或最后（降序），与真实评分不符。触发：站点某类卡片评分无小数。
- 建议修法：正则放宽为 `/(\d+(?:\.\d+)?)/` 并 `Number(match[1])`；无评分单独标记（如 `NaN`/`-1`）参与排序时置底。

### P3-31 详情页第三方按钮在探测完成前不可聚焦、无指针反馈、无 loading 态

- 严重度：P3
- 位置：`src/components/other-site/other-site-btn.tsx:49-67`；关联 `src/styles/other-site-plugin.css:1-12`（`.site-btn` 未定义 `cursor`）、`src/plugins/other-site/osp-probe.tsx:54-77`
- 证据：初始 `<a target="_blank" class="site-btn" id=... data-site-id=...>` 无 `href`；探测开始后才 `buttonEl.attr('href', searchUrl)`。无 href 的 `<a>` 不进入 Tab 序列、无默认 pointer 光标；探测在途时按钮既不可点也无「查询中」提示。
- 问题与触发路径：详情页加载后约数百毫秒到数秒内，第三方按钮是"死"的，键盘用户无法聚焦，鼠标用户点了没反应（首次点击可能落在探测完成前的空锚点上）。触发：慢网打开详情页立即点按钮。
- 建议修法：探测开始即设置 `href=searchUrl` 并加 `aria-busy`/`jhs-probing` 样式（如透明度+`cursor:progress`）；CSS 给 `.site-btn` 补 `cursor: pointer`；未解析前点击直接去搜索页（与失败回退一致）。

### P3-32 `videoEl.play()` 的浮动 Promise（自动播放被拦截时 unhandled rejection）

- 严重度：P3
- 位置：`src/plugins/preview-video/video-toolbar.tsx:47`、`69`；`src/plugins/preview-video-plugin.tsx:125`
- 证据：`videoEl.play();` 两处、`videoEl.play();`（initDmm 内）均为未处理的 Promise；仅画质切换处的 `await videoEl.play()` 有 catch。
- 问题与触发路径：浏览器自动播放策略（非静音、无用户手势）下 `play()` reject `NotAllowedError` → 控制台 unhandled rejection；用户看到黑屏第一帧且无提示。触发：首次打开预告片且未保存静音状态。
- 建议修法：`void videoEl.play().catch(() => { /* 等待用户手势或提示点击播放 */ })`；可考虑 `videoEl.muted = true` 后自动播放并显示取消静音按钮。

### P3-33 `volumechange` 监听每次构建都挂到视频元素上（疑似累积）

- 严重度：P3（疑似需实测）
- 位置：`src/plugins/preview-video/video-toolbar.tsx:44-46`
- 证据：`videoEl.addEventListener('volumechange', () => { localStorage.setItem(VIDEO_MUTED_KEY, ...) });` 无解绑；`videoEl` 来自 `$('#preview-video')`，若 fancybox 复用同一内联元素（inline content 常被移动而非克隆），多次打开会叠加监听。
- 问题与触发路径：若元素复用，每次打开多一个监听（重复写 localStorage，幂等但无意义）；若克隆则随元素销毁无影响。触发：反复打开/关闭预告片。
- 建议修法：监听改挂 `$video` 的 `.on('volumechange')` 并在构建前 `.off`，或检查 `#video-bottom-toolbar` 已存在时直接返回（与 P2-9 同一修复）。

### P3-34 `initDmm` 的容器点击绑定可能对同一批 `.preview-video-container` 重复绑定（疑似需实测）

- 严重度：P3（疑似需实测）
- 位置：`src/plugins/preview-video-plugin.tsx:65-73`、`131-141`
- 证据：`handle()` 对已有 `.preview-video-container` 绑定一次 click→loopDetector→handleVideo；`initDmm()` 在无 `#preview-video` 时 prepend 新容器后又对 `$('.preview-video-container')`（含已有容器）绑定一次。若页面原生存在 `.preview-video-container` 而 `#preview-video` 不存在，同一容器会有两个点击处理器 → 两个 loopDetector → `handleVideo` 执行两次 → 重复工具栏（叠加 P2-9 的后果）。
- 问题与触发路径：取决于站点是否存在原生 `.preview-video-container`（当前代码路径暗示可能存在）。触发：点击原生预告片入口打开弹窗。
- 建议修法：`initDmm` 只对新 prepend 的容器绑定（`$container.last().on(...)` 或给新容器一个一次性标记 class 后 `$('.preview-video-container:not(.jhs-bound)')`），并在 `handleVideo` 内做幂等守卫。

### P3-35 清单瀑布流 loader 的 click 回调在销毁后仍可能触发（无 isLoading 检查）

- 严重度：P3
- 位置：`src/plugins/list-waterfall-plugin.ts:203-207`、`src/plugins/list-waterfall/lw-fetch.ts:96-102`
- 证据：`if (this.loader!.classList.contains('error')) this.loadNextPage();` — `loadNextPage` 自身有 `isLoading` 守卫，但 loader 在 `destroy()` 后仍留在 DOM（supervisor 只解绑事件，不移除节点）；若页面内重建插件（当前无此路径），旧 loader 的监听随 supervisor 一起失效，无实际残留。风险主要在 `this.loader!` 非空断言与错误态判断。
- 问题与触发路径：低概率；仅在未来支持插件重建时可能。
- 建议修法：无需紧急修；若引入重建能力，`destroy()` 中移除 loader/按钮节点。

### P3-36 自动翻页在 `getSelector()` 抛错时 loader 永久停留「加载中」

- 严重度：P3
- 位置：`src/plugins/auto-page/ap-fetch.ts:25-28`、`src/plugins/auto-page/ap-scroll.ts:224-227`
- 证据：`plugin.pagination.startLoading(); plugin.setState('waterfall-loading', '加载中...'); const selectorConfig = plugin.getSelector();` — `getSelector()` 在 `try` 之外；一旦抛错，异常直接冒出 `loadNextPage`（`checkLoad` 里 `.then()` 无 catch），`pagination` 停在 loading，之后所有加载被 `canLoad` 挡住，瀑布流冻结到刷新。
- 问题与触发路径：选择器配置缺失/站点适配异常时（开发期或改版页）触发；当前 `getSelector()` 不太可能抛，故为 P3。
- 建议修法：把 `getSelector()` 移入 try，或在调用前用 `try { ... } catch { loadError(); return; }` 兜底；`checkLoad` 的 `loadNextPage().then()` 补 catch。

### P3-37 `loadAllPages` 的空 catch 吞掉错误

- 严重度：P3
- 位置：`src/plugins/auto-page/ap-scroll.ts:194-196`
- 证据：`} catch { plugin.updateLoadAllBtn('加载失败，点击重试', false); }` — 无 `clog.error`，异常对象被丢弃。
- 问题与触发路径：循环中若 `updateLoadAllBtn`/`loadNextPage` 抛错（如 DOM 被移除后写按钮），诊断面板与控制台都看不到原因，只能看到按钮文案变化。
- 建议修法：`catch (err) { clog.error('加载全部失败:', err); ... }`。

### P3-38 瀑布流 `waterfall()` 先绑滚动监听、后读 `autoPageLoadMode`

- 严重度：P3
- 位置：`src/plugins/auto-page-plugin.ts:175-189`
- 证据：scroll 监听在 `await storageManager.getSetting('autoPageLoadMode', 'auto')` 之前注册，`loadMode` 默认 `'auto'`。
- 问题与触发路径：设置读取期间（存储慢/首次迁移）用户滚到底 → `checkLoad` 以默认 auto 模式直接触发一页加载，违背用户已保存的 click 模式设置。触发：慢存储 + 页面加载即滚动。
- 建议修法：先读设置再绑监听；或在 `loadModeReady` 之前让 `checkLoad` 直接 return。

### P3-39 `renderPreloadStatus` 仅在「已有徽标」分支刷新筛选栏计数

- 严重度：P3
- 位置：`src/plugins/other-site/osp-preload.tsx:461-479`
- 证据：徽标不存在时 `$bar.append(...); return;`，`refreshFilterBar(plugin)` 在函数末尾只覆盖「更新已有徽标」路径。
- 问题与触发路径：首次为某站点创建徽标（queued）后筛选栏计数不立即更新，需等下一次状态变化或观察器回调；表现为筛选芯片计数短暂滞后（通常 <300ms）。触发：列表首次渲染后立刻看筛选栏。
- 建议修法：创建分支也调用 `refreshFilterBar(plugin)`，或把刷新移到函数末尾统一执行。

### P3-40 预加载筛选栏计数包含被自身筛选隐藏的卡片（与注释口径不一致）

- 严重度：P3
- 位置：`src/plugins/other-site/osp-filter-bar.ts:170-184`、`44-50`
- 证据：`collectPreloadCounts` 只跳过 `OTHER_HIDDEN_ATTRS`，不跳过 `PRELOAD_HIDDEN_ATTR`；函数注释写「计数只反映实际可见卡片」。
- 问题与触发路径：选中「成功匹配」后，其他芯片仍显示全量计数（含被本栏隐藏的卡片）。若按注释预期应只统计可见卡片，则当前实现不符；若按分面筛选惯例（自身条件不参与自身计数）则注释误导。属口径问题，非崩溃。
- 建议修法：明确口径：要么计数时跳过 `data-preload-hidden`，要么改注释说明「计数为切换该条件后的候选数」。

### P3-41 预加载面板拖拽位置不持久化、窗口缩放后可能出视口

- 严重度：P3
- 位置：`src/plugins/other-site/osp-preload-panel.tsx:95-142`
- 证据：`enablePanelDrag` 只在 pointermove 时按 `window.innerWidth/innerHeight` 夹取；关闭重开回到 CSS 默认居中；`resize` 无重新夹取。
- 问题与触发路径：用户把面板拖到右下角后缩小窗口，面板部分出视口且无自动回归；重开不记忆位置。触发：拖动后调整窗口大小/重开面板。
- 建议修法：监听 `resize` 重新夹取 left/top；可将位置写入 sessionStorage 记忆（可选）。

### P3-42 外站访问计数在捕获阶段统计「意图点击」，默认行为被阻止/被拦截时仍计数

- 严重度：P3
- 位置：`src/plugins/other-site/osp-visit-count.ts:67-79`、`103-109`
- 证据：document 捕获阶段 `click/auxclick` 即 `recordExternalSiteVisit`，不校验事件是否被后续 `preventDefault()`、弹窗拦截或 CSP 阻止导航；`handleVisitClick` 只认 `href` 非空非 `#`。
- 问题与触发路径：其他插件/站点脚本阻止了默认跳转、或浏览器拦截弹窗时，统计仍 +1；反之键盘回车（click）能计。触发：与外站按钮同区域存在阻止默认行为的监听器。属统计口径偏差，用户可见为「访问次数比实际多」。
- 建议修法：改为在 `click` 冒泡末端检查 `event.defaultPrevented` 后再计数（捕获阶段延后到微任务/`setTimeout 0` 判断），或接受口径并在 tooltip 说明「点击次数」。

### P3-43 拒绝接受的 `localStorage.setItem` 异常未处理（启用站点持久化）

- 严重度：P3
- 位置：`src/plugins/other-site/osp-enabled-sites.ts:25-27`
- 证据：`localStorage.setItem(ENABLED_SITES_KEY, JSON.stringify(siteIds));` 无 try/catch（隐私模式/配额满会抛 `QuotaExceededError`）。
- 问题与触发路径：设置在隐私模式或存储已满时无法保存，异常冒泡到 change 处理器（jQuery 事件回调）→ 控制台报错，用户以为已保存。触发：无痕窗口/存储配额满。
- 建议修法：包 try/catch 并用 `show.error('保存站点启用状态失败: ' + String(e))` 提示（字符串）。

### P3-44 详情页重复调用 `loadOtherSite` 时旧 `#otherSiteBox` 未清理，设置区副本与监听累积

- 严重度：P3（与 P2-8 同源）
- 位置：`src/plugins/other-site-plugin.tsx:271-289`、`406-428`
- 证据：`$('.movie-panel-info').append(boxHtml)` 每次追加新盒；`setupEventListeners` 每次给 `#settingsArea` 绑新的 change 监听（旧监听未解绑、旧元素被新盒覆盖后仍由 supervisor 持有）。设置开关关闭时 `setting-form-binder` 只 `$('#otherSiteBox').remove()`（id 选择器只删第一个副本）。
- 问题与触发路径：多次开关外部网站后，页面上可能残留旧盒（第二副本）与旧监听；每次 `loadOtherSite` 还会多注册一个 change 委托。触发：反复切换「外部网站」设置。
- 建议修法：`loadOtherSite` 开头移除已有 `#otherSiteBox`（及所有按类名标记的副本），或改用固定容器复用；`setupEventListeners` 用事件命名空间 `.off('.otherSite').on('change.otherSite', ...)`。

### P3-45 预加载筛选栏初始化 observer 在 10s 定时器与 50 次重试后放弃，后续仅靠其它路径兜底

- 严重度：P3
- 位置：`src/plugins/other-site/osp-filter-bar.ts:62-81`
- 证据：`if (tryBuildFilterBar(plugin) || ++retries > 50) { disconnect(); }`，并有 `setTimeout(..., 10000)` 强制断开。
- 问题与触发路径：列表容器/筛选栈在 10s 后才出现（慢网、SPA 延迟渲染）时筛选栏不会自动出现，只能依赖后续 DOM 变更触发 `ensureFilterBar`（由预加载观察器调用）；若观察器也未触发，用户永远看不到筛选栏。触发：极慢页面或容器延迟挂载。
- 建议修法：把 10s 上限改为「直到 `ensureFilterStack()` 可用」或监听 `PRELOAD_FILTER_READY_EVENT` 等就绪事件；重试计数改为按真实尝试间隔而非 mutation 次数。

### P3-46 `handleSite` 缺少站点配置存在性保护

- 严重度：P3
- 位置：`src/plugins/other-site-plugin.tsx:415-417`（`this.siteConfigs.find(...)!`）、`src/plugins/other-site/osp-probe.tsx:27-37`
- 证据：`const siteConfig = this.siteConfigs.find((config) => config.id === siteId)!;` 后直接 `this.handleSite(carNum, siteConfig)`；`probeSite` 内 `siteConfig.initUrl`/`siteConfig.getBaseUrl` 无空值判断。
- 问题与触发路径：change 事件的 `data-site-id` 若缺失或不匹配（DOM 被篡改、未来配置删减而旧 DOM 残留），`find` 返回 `undefined`，`siteConfig.initUrl` 抛 TypeError，change 处理器异常被 jQuery 吞进控制台。触发：配置与 DOM 不一致的边界。
- 建议修法：`const siteConfig = ...; if (!siteConfig) return;`；`probeSite` 入口加 `if (!siteConfig) return;`。

### P3-47 预览视频 DMM 排除分支设置了误导性按钮文案

- 严重度：P3
- 位置：`src/plugins/preview-video/dmm-resolver.tsx:297-305`
- 证据：无码/VR 番号走 `throw new Error('无码番号类型, 取消dmm解析')`，catch 里把 `#fanzaBtn` 指向 DMM 搜索页并设 title「未查询到, 点击前往搜索页」、背景标红。
- 问题与触发路径：DMM 本来就不收录无码/VR，按钮却显示「未查询到」并引导去搜索一个必然无结果的站点，用户会以为解析失败而不是"此类型不支持"。触发：打开无码/VR 影片详情（若渲染了 fanza 按钮）。
- 建议修法：区分「类型不支持」与「未查询到」的文案/配色（如灰色「DMM 不提供该类型」），或对这两类直接隐藏按钮。

### P3-48 `fetchVideo` 的番号类型正则冗余

- 严重度：P3
- 位置：`src/plugins/preview-video/dmm-resolver.tsx:286-293`
- 证据：`/^(n\d+|\d+(-\d+)*)$/` 已覆盖 `/^n\d+$/`，第二个正则永远不可能是唯一命中条件。
- 问题与触发路径：无功能影响，属可读性问题；后续维护者可能误以为两者语义不同而分别修改。
- 建议修法：删除冗余的 `/^n\d+$/.test(carNumLower)` 条件。

### P3-49 跨域 `<a target="_blank">` 未加 `rel="noopener"`（现代浏览器默认已隔离，仅提示）

- 严重度：P3
- 位置：`src/components/other-site/other-site-btn.tsx:52-58`
- 证据：`<a target="_blank" className="site-btn" ...>` 无 `rel`。
- 问题与触发路径：Chrome 88+/Firefox 79+ 对 `target=_blank` 隐式 `noopener`，当前无实际风险；旧内核（部分国产浏览器/WebView）仍可能让外站通过 `window.opener` 操作原页。触发：旧内核打开第三方站点。
- 建议修法：补 `rel="noopener noreferrer"`（成本为零）。

### P3-50 预加载筛选栏的「请求列表」入口事件监听随 `buildFilterBar` 单次绑定，重建栏后失效风险

- 严重度：P3
- 位置：`src/plugins/other-site/osp-filter-bar.ts:111-117`
- 证据：`queueToggleBound` WeakSet 以 plugin 为键，只在 `!scope` 首次构建时绑定 `PRELOAD_QUEUE_TOGGLE_EVENT`；监听用 `plugin.supervisor`，若插件实例被销毁重建（当前无路径）WeakSet 仍含旧实例，新实例可重新绑定；但若筛选栏被外部移除后 `buildFilterBar` 再次执行，监听不会重复绑定（正确）。真正的问题是事件名来自 `lp-batch`，栏未构建时点击入口无反应。
- 问题与触发路径：左侧常驻竖排的「请求列表」入口按钮由 ListPagePlugin 提供，若本插件筛选栏因页面类型/开关未构建（如 `preloadStatusEnabled=false`），点击入口不会打开面板且无提示。触发：关闭预加载状态显示但点击请求列表入口。
- 建议修法：入口按钮在 `preloadStatusEnabled=false` 时隐藏或点击时 `show.info('预加载状态功能已关闭')`（字符串）；或把入口显隐与 `preloadStatusEnabled` 联动。

---

## 维度覆盖说明

- **UI/UX 维度：有发现**。覆盖 hover/focus/active/disabled/loading 态、移动端触控目标、图标控件可访问名、弹窗 ESC/焦点管理、破坏性确认、文本溢出、按钮层级、cursor affordance、空态/错误态、键盘可达、隐藏交互可发现性。
  - 已核对未发现的问题：label 关联缺失（`OtherSiteCheckbox` 的 `for` 正确关联，虽为死代码）；toast 滥用（本域无 toast）；仅颜色表达状态（预加载徽标均为「色点 + 文字 + class」，达标；画质按钮的 active 仅颜色属移植冻结，不报）；空态缺失（面板 `jhs-pqp-empty` 有；loader 三态齐全）；文本溢出（面板 `.jhs-pqp-car/site` 未见长文本截断配置，但 CSS 不在审计范围且风险低）。
  - 触控目标另见：`.video-control-btn`（`src/styles/preview-video-plugin.css:1-2` 由组件 `minWidth:40px` 与 CSS `min-width:120px` 叠加）高度约 20-24px，同样低于 44px，属同一类问题（P2-7 只列面板；预览画质按钮为移植冻结 UI，标注不单独计）。
- **隐式 bug 维度：有发现**。覆盖监听器/Observer/定时器释放、异步竞态与过期闭包、错误吞掉、null/undefined DOM、jQuery/DOM 混用、比较符、floating Promise、缓存失效、MutationObserver 递归、锁/队列取消、边界值、分页边界。
  - 已核对未发现的问题：BroadcastChannel/GM 监听泄漏（本域无新增）；MutationObserver 递归（排序守卫有 disconnect/takeRecords 保护，未发现无限递归）；锁释放路径（本域无显式锁；队列 cancel 语义见 P2-3）；`map/reduce` 空数组边界（`collectPreloadCounts`、`orderItemsByPreloadPriority` 处理正确）。
- **未报告（豁免/已登记债务）**：移植冻结的 `page-sort-plugin.css`/`list-waterfall-plugin.css` 等七套 plugin.css 字面色值与字体；`other-site-plugin.css` 的 `#938585` 等字面色；`*_LOG` 模板与 `%c` console 跟踪（`osp-preload`、`osppanel`、`lv` 等）；`clog` 无 `.info()`；散落 z-index（本域未发现，均为令牌或移植样式）；`#999`/灰阶等已登记用途；TSX 内联 style 惯用法（`OtherSiteBox`/`OtherSiteBtn`/`PreviewVideo*` 的内联几何样式）。

---

## 已读文件清单（33/33，每文件一行）

| # | 文件 | 行数 | 结论 |
|---|------|------|------|
| 1 | src/plugins/other-site/osp-enabled-sites.ts | 27 | P3-24、P3-43 |
| 2 | src/plugins/other-site/osp-filter-bar.ts | 265 | P3-40、P3-45、P3-50 |
| 3 | src/plugins/other-site/osp-helpers.ts | 58 | 无发现（TTL/导航头实现正确） |
| 4 | src/plugins/other-site/osp-preload-items.ts | 31 | 无发现 |
| 5 | src/plugins/other-site/osp-preload-observer.ts | 85 | P2-4、P3-20 |
| 6 | src/plugins/other-site/osp-preload-order.ts | 43 | 无发现（纯函数边界正确） |
| 7 | src/plugins/other-site/osp-preload-panel.tsx | 237 | P2-5、P3-21、P3-22、P3-23、P3-41 |
| 8 | src/plugins/other-site/osp-preload-tasks.ts | 172 | 无发现（prune/list 语义正确） |
| 9 | src/plugins/other-site/osp-preload.tsx | 489 | P2-2、P2-3、P3-28、P3-29、P3-39 |
| 10 | src/plugins/other-site/osp-probe.tsx | 161 | P2-8 关联、P3-26 |
| 11 | src/plugins/other-site/osp-types.ts | 22 | 无发现 |
| 12 | src/plugins/other-site/osp-visit-count.ts | 122 | P3-42 |
| 13 | src/plugins/other-site-plugin.tsx | 435 | P2-1、P2-8、P3-25、P3-27、P3-44、P3-46 |
| 14 | src/plugins/preview-video/dmm-resolver.tsx | 354 | P3-3、P3-4、P3-47、P3-48 |
| 15 | src/plugins/preview-video/quality-selector.ts | 32 | 无发现（顺序与回退正确） |
| 16 | src/plugins/preview-video/video-toolbar.tsx | 144 | P1-3、P3-1、P3-2、P3-32、P3-33 |
| 17 | src/plugins/preview-video-plugin.tsx | 157 | P2-9 关联、P3-34 |
| 18 | src/plugins/auto-page/ap-fetch.ts | 112 | P1-2 关联、P3-15、P3-36 |
| 19 | src/plugins/auto-page/ap-scroll.ts | 227 | P1-2、P3-17、P3-18、P3-19、P3-37 |
| 20 | src/plugins/auto-page-plugin.ts | 304 | P3-11、P3-16、P3-38 |
| 21 | src/plugins/list-waterfall/lw-fetch.ts | 182 | P3-13、P3-14 |
| 22 | src/plugins/list-waterfall/lw-scroll.ts | 39 | 无发现（注释与实际不符属文档小疵，不单列） |
| 23 | src/plugins/list-waterfall-plugin.ts | 279 | P3-11、P3-12 |
| 24 | src/plugins/page-sort-plugin.ts | 403 | P1-1、P3-7、P3-8、P3-9、P3-10、P3-30 |
| 25 | src/plugins/key-page-turning-plugin.ts | 130 | P3-6 |
| 26 | src/components/other-site/other-site-box.tsx | 72 | 无发现（重复 id 风险归入 P2-8） |
| 27 | src/components/other-site/other-site-btn.tsx | 68 | P2-8 关联、P3-31、P3-49 |
| 28 | src/components/other-site/other-site-checkbox.tsx | 67 | P3-25 关联（死组件） |
| 29 | src/components/other-site/preload-queue-panel.tsx | 142 | P2-6、P2-7、P3-23 |
| 30 | src/components/other-site/site-result-tag.tsx | 29 | 无发现 |
| 31 | src/components/preview-video/preview-video-action-btn.tsx | 31 | 无发现（缺 tooltip 归入 P1-3 附注） |
| 32 | src/components/preview-video/preview-video-container.tsx | 42 | 无发现 |
| 33 | src/components/preview-video/preview-video-quality-btn.tsx | 56 | P3-5 |

> 行数列按 `wc -l` 输出记录，33 个文件合计 5017 行，与任务给定规模一致。
---

### A.10 — G10 完整报告

# g10 深度审计报告 —— 筛选 / 屏蔽 / 新作品域（34 文件，4659 行）

- 审计方式：逐文件全文 Read（不抽样、不以 grep 代替阅读），共 34 文件 4659 行；仅交叉查阅 tests/docs/核心模块用于判断意图，未修改仓库任何文件。
- 严重度：**P1** = 功能 bug 或严重影响使用；**P2** = 明显体验缺陷或潜在 bug；**P3** = 轻微改进。
- 计数：P1 × 1，P2 × 18，P3 × 36（共 55 条：UX 22 + BUG 33）。
- 重要前提（可达性）：`docs/52-list-page-button-removal.md` 已（经用户确认）移除列表页「打开待鉴定 / 打开已收藏 / 新作品检测 / 演员黑名单 / 加入黑名单 / 排序切换」六个入口。当前 `openBlacklistDialog()`、`NewVideoPlugin.openDialog()`、`addBlacklist()` 在 `src/` 内**无任何调用方**，这些 UI 相关发现目前为**潜伏缺陷**（恢复入口即触发），已在对应条目中标注；`status-tag-filter`、`site-tag-filter`、`list-reading-status` 为现役可达功能。
- 已按豁免执行：`status-tag-filter-plugin.css` 等冻结样式字面值、`#f40` 四组件、集成脚本 `${LOG}` devtools 跟踪、三态交互本身、`--jhs-z-*` 令牌、字面色值未令牌化等一律不报。

---

## 一、UI/UX 维度

### UX-01｜P2｜`src/components/blacklist/blacklist-action-cell.tsx:34`
- 证据：`<a className="a-danger delete-btn"> <span>✂️ 删除</span> </a>`（无 `href`、无 `role`、无 `tabindex`）。
- 问题与触发路径：`<a>` 无 `href` 不在 Tab 序列内，键盘用户无法把焦点移到「删除」上，因而无法触发 `blacklist-tabulator.tsx:151` 的删除确认；该行只能鼠标操作。
- 建议修法：改为 `<button type="button" class="a-danger delete-btn">`（沿用既有 CSS），或在渲染后补 `role="button" tabindex="0"` 并绑定 Enter/Space。

### UX-02｜P2｜`src/plugins/list-reading-status/lrs-filter.ts:131-167`
- 证据：`const chip = document.createElement('span'); chip.className = 'list-filter-chip';` + `plugin.supervisor.addEventListener(chip, 'click', ...)`。
- 问题与触发路径：清单页「已读完/未读完/有评分/无评分/N星」芯片是纯 `<span>` 点击，无 `role`、无 `tabindex`、无 `keydown`、无 `aria-pressed`，键盘与读屏用户完全无法操作阅读/评分筛选（对比共享引擎 `filter-chips.ts:103-113` 会给 span 补 `role=button/tabIndex`）。
- 建议修法：复用 `initFilterChip`/`setChipState`（或至少补 `role="button" tabIndex=0 aria-pressed` + Enter/Space keydown）。

### UX-03｜P2｜`src/plugins/list-reading-status/lrs-render.ts:38-70`
- 证据：`const svg = document.createElementNS(NS, 'svg'); ... plugin.supervisor.addEventListener(svg, 'click', ...)`；悬停预览仅 `mouseenter`；无障碍信息只有容器 `title='评分 1-5 星，再次点击取消评分'`。
- 问题与触发路径：星级评分是仅图标控件且不可聚焦、无 `role`/`aria-label`/`aria-checked`，读屏无法得知当前评分与分值；键盘用户无法评分；`mouseenter` 预览无 focus 等价物。CSS 冻结的星形点击目标通常远小于 44px。
- 建议修法：每颗星改为 `<button type="button" aria-label="N 星">`（或 `role="radiogroup"`+`role="radio"`），补 `focus` 预览与 `aria-checked`，并保证触控目标 ≥44px。

### UX-04｜P2｜`src/plugins/list-reading-status/lrs-toolbar.ts:137-151`
- 证据：`const reset = document.createElement('a'); reset.className = 'list-toolbar-reset'; reset.textContent = '重置筛选';`（无 `href`）。
- 问题与触发路径：无 `href` 的 `<a>` 不可聚焦，键盘用户无法重置排序与筛选（键盘不可达控件）。
- 建议修法：改 `<button type="button">` 或补 `href="#"` + `preventDefault` + 焦点样式。

### UX-05｜P2｜`src/components/blacklist/blacklist-dialog.tsx:51-89`
- 证据：`<div style={{ display: 'flex', justifyContent: 'space-between' }}>` 内并列 3 个 `minWidth:'150px'` 的 `<select>` + 搜索框 + 重置链接；外层容器 `style={{ padding:'10px 20px', height:'100%', overflow:'hidden' }}`，行容器无 `flexWrap`。
- 问题与触发路径：窄屏/移动端（<约 800px）5 个控件横向溢出，被外层 `overflow:hidden` 裁切，右侧「重置」或搜索框不可见、不可点。需实机确认（`utils.getResponsiveArea` 只缩弹窗，不参与行内换行）。
- 建议修法：行容器加 `flexWrap:'wrap'` 与 `rowGap`，或 `overflowX:'auto'`；窄屏时用两行布局。

### UX-06｜P2｜`src/plugins/new-video/edit-actress.tsx:61`
- 证据：`area: ['500px', '750px'],`（同类弹窗 `openDialog` 用 `utils.getResponsiveArea(['80%','90%'])`）。
- 问题与触发路径：固定 750px 高度在高度 <750px 的手机/小窗下超出视口，底部「备注/保存」可能不可达（layer 内容无内部滚动配置）。需实机确认。
- 建议修法：改用 `utils.getResponsiveArea(['500px','750px'])`，或给内容区 `maxHeight` + `overflowY:'auto'`。

### UX-07｜P3｜`src/plugins/blacklist-plugin.tsx:113-169`
- 证据：`layer.open({ type:1, ..., success: async (_layerEl) => { await this.loadTableData(); ... } })`，success 内未把焦点移入弹窗。
- 问题与触发路径：弹窗打开后焦点仍在页面背景，键盘用户需 Tab 穿过整页才能进入弹窗；ESC 已由 `layer-wrapper.ts:106` 统一挂载（故不报 ESC 缺失）。未提供 `role="dialog"`/`aria-modal`（layer 原生行为）。
- 建议修法：success 内对首个筛选控件 `.focus()`，并考虑 `focusin` 简单约束。

### UX-08｜P3｜`src/components/blacklist/blacklist-dialog.tsx:54-84`
- 证据：三个 `<select>` 与 `<input id="searchValue" placeholder="搜索演员">` 均无 `<label>`/`aria-label`；`--检测状态--`、`--屏蔽类型--` 只是首个 option。
- 问题与触发路径：读屏无法获知「性别角色/检测状态/屏蔽类型」字段含义（视觉用户靠首项伪标签也能看，但程序化名称缺失）。
- 建议修法：补 `aria-label`（如 `aria-label="性别角色筛选"`）或可见 `<label for>`。

### UX-09｜P3｜`src/components/blacklist/blacklist-dialog.tsx:85-87`
- 证据：`<a id="cleanQueryBtn" className="a-info" style={{ marginLeft: '0' }}> 重置 </a>`（无 `href`）。
- 问题与触发路径：同 UX-04，无 href 的锚点不可聚焦；重置筛选只能鼠标完成（另有下拉可替代，故降为 P3）。
- 建议修法：改 `<button type="button">`。

### UX-10｜P3｜`src/plugins/status-tag-filter/stf-ui.ts:125-133`（配合 `stf-score.ts:10-11,35-37`）
- 证据：`formatScoreLabel(score)` 返回 `` `${score}星` ``；`getScore` 对「已读但 car_list/RatingCache 均无评分」返回 `0`。
- 问题与触发路径：芯片显示「0星」，而 0 的语义是「已读未评分」（源码注释明确）；用户会把「0星」理解为「打了 0 分」，无法预期它等价于未评分筛选。
- 建议修法：0 档文案改为「未评分」或「未评分(0星)」，并加 `title` 说明。

### UX-11｜P3｜`src/plugins/status-tag-filter/stf-ui.ts:91-104,153-158`
- 证据：`refreshChips` 无条件渲染「无状态标签」芯片（`count: countNoStatusItems(scope)`），`doBuild` 无条件挂载；对比 `stgf-ui.ts:99-104` 会在无标签且无选择时移除空栏。
- 问题与触发路径：列表页首屏/空列表/加载中会先出现「状态: 无状态标签 0」空栏（site-tag 栏此时不出现），两栏空态策略不一致且制造视觉噪音。
- 建议修法：计数为 0 且无任何标签、无激活节点时不挂载/移除；或与 site-tag 栏一致。

### UX-12｜P3｜`src/plugins/status-tag-filter/stf-ui.ts:87-89`
- 证据：`chipsContainer.setAttribute('role','group')` 与 `aria-label` 只在 `stgf-ui.ts:85-86` 出现，状态栏的 chips 容器没有。
- 问题与触发路径：状态栏读屏只听到一串孤立按钮，缺组名；与标签栏无障碍行为不一致。
- 建议修法：补 `role="group" aria-label="影片状态筛选"`（含星级）。

### UX-13｜P3｜`src/plugins/status-tag-filter/stf-ui.ts:95,141-148`；`src/plugins/site-tag-filter/stgf-ui.ts:128`
- 证据：`chipsContainer.innerHTML = ''` / `chipsContainer.replaceChildren(fragment)` 在 `onChange` 触发的 `refreshChips` 中整体重建芯片。
- 问题与触发路径：键盘用户用 Enter 切换芯片后，若命中「存在未激活零计数芯片」分支（如某标签从页面消失后取消选择），所有芯片被替换，焦点落回 `<body>`，后续方向键/Enter 失效，需重新 Tab 定位。
- 建议修法：刷新时按 `data-value` 增量更新（保留同值节点）或在重建后把焦点还给同值芯片。

### UX-14｜P3｜`src/plugins/new-video/avatar-search.tsx:105-115`
- 证据：`$images.on('click', ...)` 直接给 `<img>` 绑定点击；图片由 `AvatarSelectDialog` 渲染（img 不可聚焦）。
- 问题与触发路径：头像选择只能鼠标点击图片，键盘/读屏用户无法完成头像回填；无「当前选中」的无障碍状态（仅 `.is-selected` 类）。
- 建议修法：让每张图包在 `<button>`/`<a>` 内并给 `alt`/`aria-pressed`，或给容器加方向键导航。

### UX-15｜P3｜`src/plugins/new-video/actress-card-renderer.tsx:152-153`
- 证据：删卡成功后调用 `plugin.loadData();`，而 `loadData()` 内 `this.currentPage = 1`（`new-video-plugin.tsx:117-120`）。
- 问题与触发路径：在第 N 页删除一位女优后整表跳回第 1 页，用户需重新翻页。
- 建议修法：删除后保持当前页并按剩余总数夹取 `Math.min(currentPage, maxPage)`。

### UX-16｜P3｜`src/plugins/new-video/actress-card-renderer.tsx:173`
- 证据：每次渲染末尾 `show.ok('加载完成');`。
- 问题与触发路径：翻页、切换类型筛选、刷新按钮都会弹一次「加载完成」toast，连续翻页时 toast 刷屏。
- 建议修法：仅首次加载或显式「刷新」时提示；翻页静默。

### UX-17｜P3｜`src/plugins/list-reading-status/lrs-toolbar.ts:79-90`
- 证据：`['visited-desc', '最近访问 ↓'], ['visited-asc', '最久访问 ↓']`——升序项也标 ↓；`['default','默认']` 无方向说明。
- 问题与触发路径：同类排序里仅「最近访问/最久访问」两个方向都显示 ↓，用户无法从文案判断升/降序（其余项均按 ↓/↑ 区分）。
- 建议修法：`visited-asc` 改为「最久访问 ↑」。

### UX-18｜P3｜`src/plugins/blacklist-plugin.tsx:131-152`
- 证据：`#searchValue` 同时绑定 `focusout` 与 `keydown Enter` 触发 `reloadTable()`；`#cleanQueryBtn` 点击前先触发输入框 focusout。
- 问题与触发路径：点「重置」会先因 focusout 全量重载一次、再因 click 重载一次（两次 `getTableData` + 重建 `#dataType`）；仅 Tab 离开搜索框也会触发一次全量重载，产生无意义开销与下拉选项闪烁。
- 建议修法：focusout 加「值是否变化」判断；重置按钮点击前 `blur` 或让 focusout 与 click 共享去抖。

### UX-19｜P3｜`src/plugins/blacklist/blacklist-data.tsx:60-63`
- 证据：`(dataType ? item.role === dataType : (urlType !== 'hasT' || ...) && (urlType !== 'noT' || ...))`。
- 问题与触发路径：选择「男演员/女演员」后，界面上仍可选的「屏蔽类型」被静默忽略（无禁用、无提示），用户以为两条件同时生效。
- 建议修法：按所选性别禁用 `#urlType` 或改为 AND 组合，并给出提示。

### UX-20｜P3｜`src/plugins/blacklist/blacklist-scraper.tsx:69-79,99-102`
- 证据：逐页递归 `show.info('请不要关闭窗口, 正在解析下一页:' + nextPageLink)` + 固定 500ms 延时；全屏 loading 无取消入口。
- 问题与触发路径：几十页的演员抓取耗时可达分钟级，用户无法中止；一旦误点只能刷页面（可能丢失已抓取进度）。
- 建议修法：loading 内提供「停止」按钮（置 abort 标志，在递归处检查），或至少显示页码进度。

### UX-21｜P3｜`src/plugins/list-reading-status/lrs-render.ts:134-152`
- 证据：已存在 `uriLink` 时仅执行 `uriLink.href = lastUri.path;`，日期与 query 文案只在创建时写入。
- 问题与触发路径：另一标签页访问该清单后，本页（经观察器重跑 `ensureWidgets`）链接 href 更新但显示仍是旧日期/旧筛选串，用户看到过期信息。
- 建议修法：把日期/query 文案抽成函数，每次更新时同步重写 `textContent`。

### UX-22｜P3｜`src/plugins/status-tag-filter/stf-ui.ts:51-65`；`src/plugins/site-tag-filter/stgf-ui.ts:43-58`
- 证据：两处 `createFilterChip` 只写 `textContent` 与 `dataset.value`，无 `title`/提示文案；三态交互（左键包含/右键排除/双击单选）在 UI 上无任何说明。
- 问题与触发路径：新用户只看到可点击的计数芯片，不知道右键排除与双击单选的存在（doc/71 的刻意交互不报，但「可发现性辅助缺失」成立）。
- 建议修法：给芯片加 `title="左键包含 / 右键排除 / 双击单选本栏"`，或首次挂载时显示一次可关闭的说明。

---

## 二、隐式 bug 维度

### BUG-01｜P1｜`src/plugins/blacklist/blacklist-add.tsx:83-106`（配合 `blacklist-scraper.tsx:97-101,122-125`）
- 证据：
  - `blacklist-add.tsx:83-93`：`` show.ok(`屏蔽结束,是否跳转到最后一页: ${plugin.lastPageLink}`, { onClick: () => { ... window.location.href = plugin.lastPageLink!; } }) ``
  - `blacklist-scraper.tsx:97-101`：`const { nextPageLink } = await parseAndSaveFilterInfo(...); plugin.nextPageLink = nextPageLink; if (nextPageLink) { plugin.lastPageLink = nextPageLink; ... }`
  - `blacklist-plugin.tsx:78`：`lastPageLink: string | undefined;`（初值 undefined）
- 问题与触发路径：`lastPageLink` 只在存在「下一页」时赋值。触发①：演员作品只有 1 页（无下一页）→ 成功提示文案含 `undefined`，点击提示执行 `window.location.href = undefined`，浏览器跳到相对路径 `/undefined`（404）。触发②：同一页面实例内第二次加入黑名单且本次单页 → 沿用上一次的 `lastPageLink`，点击跳到**上一个演员**的最后一页。错误分支（`blacklist-add.tsx:96-106`）同理：若 `storageManager.addBlacklistItem` 在抓取前抛错，`plugin.nextPageLink` 为 undefined/上次残留，点击跳到无效或错误页。
  - 可达性：入口已随 doc/52 移除，当前为潜伏缺陷；恢复入口（或任何插件/控制台调用 `addBlacklist`）即触发。
- 建议修法：`addBlacklist` 开始时重置 `plugin.nextPageLink = undefined; plugin.lastPageLink = undefined;`；toast 仅在目标链接存在时提供「跳转」动作（否则纯成功提示）；错误分支同理，无链接时改为「复制/展示失败页码」。

### BUG-02｜P2｜`src/plugins/blacklist/blacklist-add.tsx:52`
- 证据：`const notFirstPageByQuery = currentHref.includes('page') && !currentHref.includes('page=1');`
- 问题与触发路径：子串判定把 `page=10`～`page=19`、`page=100`～`page=199` 等全部误判为「第一页」（`'page=12'.includes('page=1') === true`），确认弹窗不再显示「当前页面非第一页，屏蔽数据将从此页面开始」警告；用户在 12 页加入黑名单时误以为会从第 1 页开始全量抓取。附带：任何路径/参数含 `page` 字样也会命中前半条件。
- 建议修法：`new URL(currentHref).searchParams.get('page')` 解析后 `Number(page) > 1`。

### BUG-03｜P2｜`src/plugins/blacklist/blacklist-data.tsx:57,62-63`；`src/plugins/blacklist/blacklist-tabulator.tsx:96`；`src/plugins/blacklist/blacklist-add.tsx:80`
- 证据：
  - `getTableData`：`(!searchValue || !!item.name!.includes(searchValue))`、`(urlType !== 'hasT' || !!item.url!.includes('t='))`、`(urlType !== 'noT' || !item.url!.includes('t='))`
  - 屏蔽类型列 formatter：`const hasTag = cell.getData().url.includes('t=');`
  - `BlacklistItem` 类型 `name?: string; url?: string;`（`src/core/storage/blacklist-ops.ts:13-30`）；`addBlacklist` 传 `url: blacklistUrl ?? undefined`，而 `ActressInfo.blacklistUrl: string | null`；`addBlacklistItem` 对已存在记录执行 `existing.url = url;`（可用 undefined 覆盖旧值）。
- 问题与触发路径：任一条记录缺 `url`（历史/导入数据、`getActressPageInfo()` 返回 null、或已被一次 `url=undefined` 覆盖）时：①用户在弹窗选「屏蔽类型」→ `getTableData` 抛 `TypeError` → `reloadTable` 拒绝（无 catch），表格停留在旧数据且无提示；②表格渲染「屏蔽类型」列（JavDB 可见）→ formatter 抛错，单元格渲染失败/表格异常；③搜索框输入时 `name` 缺失则同样抛错。附注：即使 `url` 存在，`'t='` 子串也会误命中任何以 `t=` 结尾的参数（如 `sort=`、`offset=`），分类判断不可靠。
- 建议修法：统一 `String(item.url ?? '')` / `String(item.name ?? '')`；`addBlacklist` 不把 `null` 转 `undefined` 传给已有记录（`addBlacklistItem` 内 `if (url !== undefined) existing.url = url;`）；用 `new URL(url).searchParams.has('t')` 替代子串判定。

### BUG-04｜P2｜`src/plugins/blacklist/blacklist-scraper.tsx:154-159,122-125`
- 证据：`if (nextPageHref && items.length === 0) { return { nextPageLink: undefined, lastPublishTime: null }; }`；调用方 `if (nextPageLink) { ... } else { show.ok('执行结束!'); refresh(); }`
- 问题与触发路径：某页「有下一页链接但解析不到任何 item」（反爬/错误页/页面结构变化）时被当作正常结束：显示绿色「执行结束!」并刷新，实际只抓了前 N 页，后续番号全部漏抓且无任何告警。对比 `filterAllVideo:44-46` 同样场景调用 `failWithToast`（会抛出）。
- 建议修法：该分支抛出错误（带失败页 URL），由上层 `addBlacklist` 的错误 toast 提供「跳转到失败页重试」；不要以成功文案结束。

### BUG-05｜P2｜`src/plugins/blacklist/blacklist-tabulator.tsx:151-172`（配合 `src/core/util/util-popup.ts:36-41`）
- 证据：`utils.q(event, \`是否移除对 ${name} 的屏蔽?\`, async () => { await storageManager.removeBlacklistCarList(starId); await storageManager.deleteBlacklistItem(starId); show.info('操作成功'); plugin.reloadTable().then(); });`；`q()` 内 `if (onConfirm) { onConfirm(); }` 不接收/不等待返回的 Promise。
- 问题与触发路径：IndexedDB 写入失败/配额不足/`starId` 异常时，async 回调拒绝成为未处理拒绝：无 toast、无日志、表格不刷新，用户看到「点击删除后什么都没发生」。`reloadTable().then()` 同样丢弃 `getTableData` 的拒绝。
- 建议修法：回调内 `try/catch`，失败 `show.error('删除失败: ' + (e instanceof Error ? e.message : String(e)))`；`await plugin.reloadTable()` 或 `.catch` 记录。

### BUG-06｜P2｜`src/plugins/blacklist-plugin.tsx:122-123,175-181`
- 证据：`success: async (_layerEl) => { await this.loadTableData(); ... }`；`reloadTable()` 内 `const data = await this.getTableData(); this.tableObj.setData(data);`——两处均无 try/catch。
- 问题与触发路径：`getTableData` 因 BUG-03 抛错时，`openBlacklistDialog` 的 success 回调拒绝：layer 弹窗已打开但表格永初始化、无错误提示；`reloadTable` 同样静默（表格保留旧数据）。
- 建议修法：两处包 try/catch，展示错误态（如 `#table-container` 内文字 + `show.error`）。

### BUG-07｜P2｜`src/plugins/new-video/actress-card-renderer.tsx:65-137`
- 证据：`let favoriteActresses = (await storageManager.getFavoriteActressList()) ...` → `const javDbUrl = await plugin.getBean('OtherSitePlugin').getJavDbUrl();` → `const ruleTimeHours = (await storageManager.getSetting(...)) || 8760;` → `$container.html(cardsHtml);`，全程无请求代次/中止判断；`loadData()`（`new-video-plugin.tsx:117-120`）与 `#paramActressType` change 都会再次调用。
- 问题与触发路径：连续切换类型筛选或连点刷新时两次渲染并发，较慢的旧请求可能后完成并覆盖新结果（页面显示与下拉不符），并重复 `show.ok('加载完成')`。
- 建议修法：插件内维护 `renderToken`（自增），每个 await 后比对 token，不一致即放弃写入；或加载期间禁用筛选控件。

### BUG-08｜P2｜`src/plugins/new-video/actress-card-renderer.tsx:145-158`
- 证据：`const response = await gmHttp.post(uncollectUrl, undefined, { 'x-csrf-token': csrfToken });`——无 try/catch；外层 `utils.q` 不接 Promise。
- 问题与触发路径：断网、403、CSRF 失效时请求拒绝 → 未处理拒绝，确认框已关闭、无任何提示，用户无法判断取消收藏是否成功（且 `(response as string).includes('removeClass')` 假定返回字符串）。
- 建议修法：`try/catch` + `show.error` 字符串化错误；校验 `typeof response === 'string'`。

### BUG-09｜P2｜`src/plugins/new-video-plugin.tsx:93-97`；`src/plugins/new-video/actress-card-renderer.tsx:60-64,137`
- 证据：`success: async (...) => { this.loadData(); this.bindClick(); ... }`（`loadData` 返回 void，内部 `this.renderActressCards().then()`）；render 开头仅 `if (!$container.length) return;`，无 try/catch 与错误/空态提示（空态由 `ActressPagination` 展示，但加载失败时容器保持空白）。
- 问题与触发路径：`getFavoriteActressList`/`getJavDbUrl`/`getSetting` 任一拒绝 → 未处理拒绝、容器空白、无重试提示；用户只看到空弹窗。
- 建议修法：`loadData` 返回 Promise 并由调用方 `.catch`；render 出错时在 `#actress-card-container` 渲染错误文案 + 重试按钮，并 `show.error`。

### BUG-10｜P2｜`src/plugins/new-video/edit-actress.tsx:150-156`
- 证据：`if (await storageManager.updateFavoriteActress(actress as unknown as FavoriteActress)) { show.error('修改失败'); } else { ... show.ok(...); layer.close(layerIndex); }`；实际契约（`src/core/storage/favorite-actress-ops.ts:155-204`）：仅在记录不存在时 `return false`，成功路径无返回（undefined），**从不返回 true**。
- 问题与触发路径：判断按「truthy=失败」设计，但实现是「false=失败、void=成功」→ 失败分支永远不可达；当记录不存在（并发删除/数据异常）时走 else，提示「女优信息已更新」并关闭弹窗，但实际上什么都没保存。
- 建议修法：改为 `if ((await storageManager.updateFavoriteActress(...)) === false) { show.error('修改失败'); return false; }`，成功路径照旧。

### BUG-11｜P2｜`src/plugins/list-reading-status/lrs-render.ts:167`（调用方 `list-reading-status-plugin.ts:159-173`）
- 证据：`ensureHeaderWidgets` 开头无条件 `saveLastUri(listId);`；而该函数由 `document.body` 的 `childList+subtree` MutationObserver 在**任意** DOM 变化时调用（详情页分支）。
- 问题与触发路径：清单详情页上其他插件的异步注入（标签、预览图、tooltip、瀑布流）每次触发观察器 → `saveLastUri` → `GM_setValue(LAST_URI_KEY)` + `syncToIndexedDB()`（打开 IDB、写回 readingStatus/ratings/lastUris 全量三表）。长驻页面产生大量重复写入，且把「最近访问时间」不断刷新为最后一次 DOM 变动时间（语义漂移）。属写入放大/性能与数据语义问题。
- 建议修法：详情页仅在首次进入（或 path 变化）时保存；观察器路径只刷新控件，不写 lastUri；至少加 1–2s 去抖并比较 path 是否变化。

### BUG-12｜P2｜`src/plugins/list-reading-status-plugin.ts:159-173`（配合 `lrs-sort.ts:38-56`、`lrs-filter.ts:98-122`）
- 证据：`this.supervisor.observe(document.body, () => { ... this.processAllItems(); ... }, { childList: true, subtree: true });`（无防抖）；`compareLi` 每次比较调用两次 `getListMeta`（内部 `getRating`+`getLastUri`，每次 `GM_getValue`+`JSON.parse` 整表）；`countFilterStats` 每个 li 调 `isRead`+`getRating`。
- 问题与触发路径：任意 DOM 变动 → 全量 li 遍历 + 全量排序（O(n log n) 次比较，每次多次 JSON.parse 全量映射）。100 条清单 ≈ 每轮数百至上千次同步 GM 读取/解析；页面越长、其他插件越活跃越卡顿（主线程同步阻塞）。
- 建议修法：观察器 150–300ms 去抖；单轮处理内把 `getReadSet/getRatingMap/getLastUriMap` 解析一次并缓存（或让函数接受快照参数）；排序 key 预计算（Schwartzian transform）。

### BUG-13｜P3｜`src/plugins/list-reading-status-plugin.ts:176-225,266-268`
- 证据：`GM_addValueChangeListener(STORAGE_KEY, () => {...})` 等 5 处均未保存返回 ID；`destroy() { this.supervisor.abort(); }`；回调内部无 `supervisor.aborted` 判断。
- 问题与触发路径：destroy 后 GM 监听仍注册（闭包持有插件实例），回调继续执行 `processAllItems/restoreToolbarUI/applySortAndFilter` 的 DOM 操作；重复注册/销毁会累积。当前 destroy 只在 beforeunload 调用，故实际影响有限（P3），但属监听器泄漏且 `grant` 未含 `GM_removeValueChangeListener`。
- 建议修法：保存监听 ID 并在 destroy 中 `GM_removeValueChangeListener`（补 grant）；或在回调首行 `if (this.supervisor.aborted) return;`。

### BUG-14｜P3｜`src/plugins/list-reading-status/lrs-filter.ts:68-82`
- 证据：`const hiddenByOther = htmlLi.style.display === 'none' && !htmlLi.hasAttribute(LRS_HIDDEN_ATTR); if (hiddenByOther) return;`；命中时 `htmlLi.style.display = '';`
- 问题与触发路径：仍以易变的 `style.display` 判定「他人隐藏」（doc/48 已论证其不可靠）。触发：其他脚本在 LRS 打标后把该 li 以内联 `display:none` 隐藏（无属性标记）→ LRS 清除筛选时移除自己的标记并置 `display:''`，覆盖他人隐藏。
- 建议修法：与列表页筛选统一用属性标记 + `reconcileFilterVisibility` 式交集裁决；至少清理时仅在自身标记存在且当前未被他人标记时恢复。

### BUG-15｜P2｜`src/plugins/status-tag-filter/stf-collect.ts:13`（配合 `src/core/util/util-status-tag.tsx:133-153`）
- 证据：`export const STATUS_TAG_SELECTOR = '.tags.has-addons .tag.is-success.status-tag';`；`injectStatusTag` 的优先级为 `.tags` → `.item-tag` → `.photo-info > span > div` → 兜底 `.tags.has-addons.jhs-status-tags`。
- 问题与触发路径：当卡片没有 `.tags`、但有 `.item-tag` 或 `.photo-info > span > div` 时，状态标签被注入到**不含 `.tags.has-addons`** 的容器中 → `collectStatusTagCounts`/`countNoStatusItems`/`applyFilter` 的 `STATUS_TAG_SELECTOR` 均匹配不到：该卡被当成「无状态标签」，标签芯片计数漏算，按「已收藏」筛选也筛不到它（而 `stf-render` 的清理用宽泛 `.status-tag`，两侧口径不一致）。需实机确认此形态卡片（无 `.tags` 的卡片）在列表/首页推荐中确实存在。
- 建议修法：统一选择器（如卡片内 `.status-tag`，并排除站点原生标签），或在注入时给标签加 `data-jhs-status-tag` 语义属性，筛选/计数只认该属性。

### BUG-16｜P3｜`src/plugins/status-tag-filter/stf-collect.ts:35-45,56-65`；`src/plugins/site-tag-filter/stgf-collect.ts:42-51,59-66`
- 证据：两处计数仅 `if (item.hasAttribute(JHS_HIDE_ATTR)) return;`；而 `stf-apply.ts:52-53` / `stgf-apply.ts:51` 同时跳过 `isHiddenByUnknownScript(htmlItem)`（`display:none` 且无任何已知标记）。
- 问题与触发路径：被第三方脚本以纯内联 `display:none` 隐藏的卡片会计入芯片计数，但筛选永远不会处理它 → 计数与实际可筛选卡片数不一致（注：与其他筛选列的交叉计数属既有设计，不在本条）。
- 建议修法：计数与筛选共用同一「可见卡片」判定（如抽 `isItemEligible`），或至少同样跳过 `isHiddenByUnknownScript`。

### BUG-17｜P3｜`src/plugins/status-tag-filter/stf-apply.ts:41-47`
- 证据：无选择分支 `queryFilterItems(scope, scope ? '' : \`[${HIDDEN_ATTR}]\`)` → 对 scope 模式**所有**卡片 `reconcileFilterVisibility(htmlItem)`；`reconcileFilterVisibility` 对无标记元素置 `style.display = ''`（`filter-scope.ts:34-36`）。对比 `stgf-apply.ts:42` 始终只取带自身标记的卡片。
- 问题与触发路径：首页推荐浮层内清除状态筛选时，若某卡被未知脚本以内联 `display:none`（无标记）隐藏，会被本分支恢复显示，违反 doc/71「绝不误恢复未知脚本隐藏」的声明。需 scope 模式下存在第三方隐藏才触发，概率低。
- 建议修法：scope 模式也仅遍历带 `HIDDEN_ATTR` 的卡片再 reconcile。

### BUG-18｜P3｜`src/plugins/status-tag-filter/stf-render.ts:68-74,92`
- 证据：反向清理与重写均只 `tagEl.remove()`，不清理由 `injectStatusTag` 末段创建的 `div.tags.has-addons.jhs-status-tags` 兜底容器（`util-status-tag.tsx:147-151`）。
- 问题与触发路径：标签被移除后卡片里残留空的 `.tags.has-addons` 容器；Bulma `.tags` 带有 `margin-bottom`，空容器可能在卡片上留下多余空白（其余插件不识别该容器，site-tag 已显式排除）。需实机确认视觉影响。
- 建议修法：移除最后一个 `.status-tag` 后，若父容器是 `.jhs-status-tags` 且无其他子元素，则一并移除。

### BUG-19｜P3｜`src/plugins/status-tag-filter-plugin.ts:149-159,346-351`
- 证据：`storageRevision.onRemoteChange(() => {...})`（`storage-revision.ts:161` 返回 void，无取消接口）；`destroy()` 仅 `this.supervisor.abort();`。
- 问题与触发路径：销毁后订阅仍存在；回调虽检查 `supervisor.aborted` 而不动作，但闭包长期持有实例，且若插件被重新注册（同一页面生命周期内）会再次订阅、旧闭包永不释放。属订阅泄漏（当前 destroy 仅在 beforeunload，影响有限）。
- 建议修法：为 `storageRevision` 提供返回取消函数的订阅 API，destroy 时调用。

### BUG-20｜P3｜`src/plugins/status-tag-filter/stf-score.ts:99-105`
- 证据：`export function hasScoreIndex(): boolean { ... }`，全仓库无调用（`stf-ui.ts` 直接用 `visibleScoreChips(countWatchedByScore(scope), selectedKeys)` 判定）。
- 问题与触发路径：注释声明「无已读时不应生成星级芯片」，但该函数从未被使用；当前由计数为 0 自然不渲染，行为恰好等价，属死代码。
- 建议修法：删除该导出，或在 `refreshChips` 中用其短路以明确意图。

### BUG-21｜P3｜`src/plugins/status-tag-filter/stf-score.ts:117-141`
- 证据：`getScore` 的 JSDoc 出现两份（117-122 行的孤儿块后面紧跟 `let scoreFallbackResolver...`，141-148 行才是真正的函数注释）。
- 问题与触发路径：注释错位易误导维护者（第一份注释实际描述的是 `getScore`，却挂在模块变量上方）。
- 建议修法：删除孤儿注释块。

### BUG-22｜P3｜`src/plugins/list-reading-status/lrs-storage.ts:213-221`
- 证据：`localRatings[id] = rating as number;`（来自云端 `data.ratings`，未校验类型）；`getRating` 返回 `getRatingMap()[listId] || 0`。
- 问题与触发路径：备份被外部脚本/旧版本写入非数值（字符串/对象）时，会进入本地映射；`countFilterStats` 的 `r >= 1 && r <= 5` 为 false，`stars[r-1]` 不计数但 `rated++`，排序/筛选也按字符串比较，统计失真。
- 建议修法：合并时 `typeof rating === 'number' && Number.isFinite(rating)` 校验并按 0–5 归一化。

### BUG-23｜P3｜`src/plugins/list-reading-status/lrs-storage.ts:152-172`
- 证据：`openJhsDB().then((db) => { const tx = db.transaction(...); ... }).catch(() => {});` 与 `try { ... } catch { /* 静默失败 */ }`。
- 问题与触发路径：注释声明静默失败为有意设计（可接受），但若 `db.transaction(...)` 同步抛错（store 缺失/连接已关闭），`.catch` 吞掉后 **db 未 close**，连接泄漏；反复调用会累积连接。属可观测性与资源释放缺口。
- 建议修法：`.then` 内 `try/finally` 保证 `db.close()`，`.catch` 至少 `clog.debug` 一次。

### BUG-24｜P3｜`src/plugins/list-reading-status/lrs-storage.ts:152-172`
- 证据：每次 `saveRatingMap/saveReadSet/saveLastUri` 都新建一次 `openJhsDB()` 并在回调里写整包快照；打开连接是异步的，事务创建顺序与调用顺序不保证一致。
- 问题与触发路径：连续写入（点赞、标记已读、访问记录）可能乱序落地，旧快照覆盖新快照（恢复侧有并集/本地优先/时间戳兜底，损失有限）。
- 建议修法：串行化写入队列（单一 Promise 链）或复用同一个 DB 连接。

### BUG-25｜P3｜`src/plugins/list-reading-status/lrs-sort.ts:18`
- 证据：`const clicksMatch = metaTxt.match(/點擊了\s*([\d,]+)/);`
- 问题与触发路径：仅匹配繁体「點擊了」。若站点按简中渲染为「点击了」，点击数恒为 0，「点击数 ↓/↑」排序退化为按原始顺序（静默错误）。需实机按站点语言确认（JavDB 支持简/繁）。
- 建议修法：`/點擊了|点击了/` 或改用与语言无关的结构选择器。

### BUG-26｜P3｜`src/plugins/list-reading-status/lrs-toolbar.ts:64-66,98-101`
- 证据：`if (document.querySelector('.list-toolbar')) { return document.querySelector('.list-toolbar') as HTMLElement; }`——直接复用已存在工具栏，但 `sortSelect` 的 change 与「重置筛选」监听只在首次构建时绑定。
- 问题与触发路径：若插件销毁后被重新注册（或站点软导航保留旧工具栏 DOM），复用的工具栏控件无监听，排序/重置点击无反应（当前 destroy 仅 beforeunload，概率低）。
- 建议修法：复用前检查/重新绑定监听，或销毁时移除工具栏 DOM。

### BUG-27｜P3｜`src/plugins/list-reading-status/lrs-toolbar.ts:169-193`
- 证据：`readHost.innerHTML = ''` / `ratingHost.innerHTML = ''` 后重建 9 个芯片，每个芯片 `plugin.supervisor.addEventListener(chip, 'click', ...)`；`TaskSupervisor` 的 listener 条目只在整个 abort 时清理。
- 问题与触发路径：每次 `refreshChips`（任意 li 数量变化、跨标签页同步）都会向 supervisor 追加 9 条监听清理项并持有已移除的芯片元素；长会话中数组持续增长（内存滞留）。
- 建议修法：芯片改用事件委托（容器级一次监听）或复用 chip 节点只更新文本。

### BUG-28｜P3｜`src/plugins/new-video-plugin.tsx:65-73`
- 证据：`$('#newVideoCount').text(\`${totalCount}\`);`；全仓库无任何元素创建 `#newVideoCount`（按钮组随后续 doc/52 删除）。
- 问题与触发路径：`handle()` 在每次页面加载时读取全部收藏女优并写入一个不存在的节点，纯无效开销；该插件现无可见计数展示。
- 建议修法：随入口一并移除 `showNewVideoCount` 调用（或恢复入口时同步恢复菜单节点）。

### BUG-29｜P3｜`src/plugins/new-video-plugin.tsx:57-59`
- 证据：`async handle(): Promise<void> { await this.showNewVideoCount(); }`，未覆写 `pageTypes`（默认全页面）。
- 问题与触发路径：收藏女优数量大时，任意 javdb 页面（含详情/设置页）都会全量读取 `favorite_actresses` 只为写入不存在的计数节点。
- 建议修法：声明 `pageTypes: ['list','home']` 或与 BUG-28 一并移除。

### BUG-30｜P3｜`src/plugins/new-video/edit-actress.tsx:101-120`
- 证据：`const selectedValue = String($('input[name="cdn-source"]:checked').val() ?? ''); const selectedIndex = parseInt(selectedValue, 10);` 之后 `GFRIENDS_SOURCES[selectedIndex].name`；`CdnSelectDialog` 仅在 `index === currentIndex` 时 checked（`cdn-select-dialog.tsx:79`）。
- 问题与触发路径：`getCurrentCdnSource().index` 越界（CDN 源清单变更后 localStorage 旧索引超出新数组长度）时无任何单选被选中 → `parseInt('') = NaN` → `GFRIENDS_SOURCES[NaN]` 为 undefined → `.name` 抛 TypeError，`layer` 的 yes 回调静默失败（弹窗不关、无提示）。概率低但真实。
- 建议修法：`Number.isInteger(selectedIndex) && GFRIENDS_SOURCES[selectedIndex]` 校验后再使用；越界时回退 0 并提示。

### BUG-31｜P3｜`src/plugins/new-video/edit-actress.tsx:125-157`
- 证据：`yes: async (layerIndex) => { ... if (await storageManager.updateFavoriteActress(...)) ... }`，保存期间无 loading/禁用，`layer.close` 在成功后才调用。
- 问题与触发路径：双击「保存」会并发两次更新与两次 toast；`plugin.renderActressCards().then()` 丢弃拒绝。
- 建议修法：加 `saving` 标志/禁用按钮，完成后释放；`renderActressCards().catch(...)`。

### BUG-32｜P3｜`src/plugins/list-reading-status/lrs-render.ts:52-59,94-101`；`list-reading-status-plugin.ts:176-225`
- 证据：评分/阅读状态写入只调 `setRating/markAsRead`（GM_setValue），随后仅更新控件；计数与筛选的刷新**完全依赖** `GM_addValueChangeListener` 是否对本地写入回调（远程/本地行为因管理器而异），观察器只监听 `childList`（`data-status` 属性改动不触发）。
- 问题与触发路径：若目标脚本管理器只对跨标签页变更回调（部分管理器/版本如此），本地打星或切换已读后：`data-status` 属性变更不触发观察器 → 筛选未重应用、芯片计数不更新，直到下一次无关注释 DOM 变动。TM 本地也会以 `remote=false` 回调（大概率不触发），但仍属跨管理器脆弱点，建议实测确认。
- 建议修法：在 `setRating/markAsRead` 之后显式调用 `plugin.applySortAndFilter()` 与 `refreshChips`，不依赖 GM 事件。

### BUG-33｜P3｜`src/plugins/blacklist/blacklist-tabulator.tsx:174-193`（配合 `src/components/blacklist/blacklist-action-cell.tsx:33`）
- 证据：`const keywordBtn = cell.getElement().querySelector('.keyword-btn'); if (keywordBtn != null) { keywordBtn.addEventListener('click', () => { ... console.log(sortedPrefixes); }); }`；但组件中该按钮被注释：`{/* <a class="a-normal keyword-btn"> ... </a>*/}`。
- 问题与触发路径：`keywordBtn` 永远为 null，整段「提取屏蔽词」统计为不可达死代码，且含无前缀的裸 `console.log`（不属 `${LOG}`/`%c` devtools 跟踪豁免）。
- 建议修法：删除该死分支或恢复按钮并接上真实功能（展示前缀统计）。

---

## 已读文件清单（34/34，全文）

1. src/plugins/status-tag-filter/stf-apply.ts（88 行）
2. src/plugins/status-tag-filter/stf-collect.ts（66 行）
3. src/plugins/status-tag-filter/stf-render.ts（104 行）
4. src/plugins/status-tag-filter/stf-score.ts（226 行）
5. src/plugins/status-tag-filter/stf-ui.ts（164 行）
6. src/plugins/status-tag-filter-plugin.ts（352 行）
7. src/plugins/site-tag-filter/site-tag-filter-plugin.ts（140 行）
8. src/plugins/site-tag-filter/stgf-apply.ts（67 行）
9. src/plugins/site-tag-filter/stgf-collect.ts（66 行）
10. src/plugins/site-tag-filter/stgf-ui.ts（163 行）
11. src/plugins/list-reading-status/lrs-filter.ts（170 行）
12. src/plugins/list-reading-status/lrs-render.ts（220 行）
13. src/plugins/list-reading-status/lrs-sort.ts（73 行）
14. src/plugins/list-reading-status/lrs-storage.ts（254 行）
15. src/plugins/list-reading-status/lrs-toolbar.ts（213 行）
16. src/plugins/list-reading-status/lrs-types.ts（32 行）
17. src/plugins/list-reading-status-plugin.ts（269 行）
18. src/plugins/blacklist/blacklist-add.tsx（119 行）
19. src/plugins/blacklist/blacklist-data.tsx（97 行）
20. src/plugins/blacklist/blacklist-scraper.tsx（187 行）
21. src/plugins/blacklist/blacklist-tabulator.tsx（226 行）
22. src/plugins/blacklist-plugin.tsx（277 行）
23. src/plugins/new-video/actress-card-renderer.tsx（212 行）
24. src/plugins/new-video/avatar-search.tsx（119 行）
25. src/plugins/new-video/edit-actress.tsx（159 行）
26. src/plugins/new-video-plugin.tsx（154 行）
27. src/components/blacklist/blacklist-action-cell.tsx（40 行）
28. src/components/blacklist/blacklist-confirm-message.tsx（85 行）
29. src/components/blacklist/blacklist-data-type-options.tsx（51 行）
30. src/components/blacklist/blacklist-dialog.tsx（93 行）
31. src/components/blacklist/blacklist-name-cell.tsx（42 行）
32. src/components/blacklist/blacklist-pagination-counter.tsx（49 行）
33. src/components/blacklist/blacklist-status-cell.tsx（43 行）
34. src/components/blacklist/blacklist-url-type-cell.tsx（39 行）

## 维度覆盖声明

- UI/UX 维度：22 条（UX-01～UX-22），非「无发现」。
- 隐式 bug 维度：33 条（BUG-01～BUG-33），非「无发现」。
- 交叉验证来源（不计入审计范围）：`src/core/util/site/filter-chips.ts`、`filter-scope.ts`、`src/core/storage-revision.ts`、`src/core/task-supervisor.ts`、`src/core/util/util-popup.ts`、`src/core/layer-wrapper.ts`、`src/core/storage/favorite-actress-ops.ts`、`src/core/storage/blacklist-ops.ts`、`src/core/storage/storage-migrations.ts`、`src/core/util/util-status-tag.tsx`、`docs/52-list-page-button-removal.md`、`docs/71-filter-interaction-and-always-on-vlt-sync.md`。
---

### A.11 — G11 完整报告

# G11 审计报告：历史 / FC2 / 磁链 / 演员域

- 项目：JavDB Power Tools（`D:\monkey-jhs-disassemble`）
- 范围：指定 33 个文件（约 4972 行），全部用 Read 逐文件全文读完，未抽样、未以 grep 代替阅读。
- 性质：只读审计，未修改仓库任何文件。本文件是唯一写入。
- 方法：全文精读 + 跨文件事实核验（`car-list-ops.ts`、`screenshot-plugin.tsx`、`task-supervisor.ts`、`base-plugin.ts`、`actress-links.ts`、`selectors.ts`、`common-toolbar.css`、`feature-flags.ts`、`archetype/jhs.user.js`、docs/14、docs/21）以确认触发路径与意图。
- 严重度：P1=功能 bug 或严重影响使用 / P2=明显体验缺陷或潜在 bug / P3=轻微改进。
- 置信标注：「确定」=代码逻辑可证；「疑似需实测」=逻辑成立但触发依赖站点真实 DOM/运行时，未实测。

## 计数

- P1：1
- P2：15
- P3：43
- 合计：59

---

## 一、历史域（history-plugin / history/* / components/history）

### H1【P1｜确定】编辑弹窗提供「屏蔽」状态，但保存必然失败
- 文件:行号：`src/plugins/history-plugin.tsx:369-425`（根因在范围外 `src/core/storage/car-list-ops.ts:242-253`）
- 证据：
  ```ts
  // editRecord 的 statusOptions 含 FILTER_ACTION
  const statusOptions = [
      { value: FILTER_ACTION, text: BLOCK_TEXT },   // 'filter'
      { value: FAVORITE_ACTION, text: FAVORITE_TEXT },
      { value: HAS_WATCH_ACTION, text: WATCHED_TEXT }
  ];
  // yes 回调
  const status = $('#edit-status').val();
  const updated = { ...record, actionType: status, ... };
  await storageManager.updateCarInfo(updated);   // 无 try/catch
  this.tableObj.setData();
  layer.close(index);
  ```
  而 `updateCarInfoUnlocked` 的 switch 只有 `case FAVORITE_ACTION` / `case HAS_WATCH_ACTION`，`default` 走 `failWithToast('actionType错误, 请联系作者更正: ' + actionType)`（show.error + throw）。`FILTER_ACTION='filter'`（constants/status.ts:10 已确认）。
- 问题与触发路径：
  1. 对一条「已屏蔽」记录点「编辑」（操作列 editBtn 对每行都渲染），状态 dropdown 选中 `filter`；用户改备注/演员后点「保存」→ `actionType='filter'` → updateCarInfo 抛错 → 弹「actionType错误」toast，`setData()`/`layer.close()` 不执行，弹窗不关、记录未更新。即**编辑任何已屏蔽记录都无法保存**。
  2. 用户主动把状态改成「屏蔽」再保存 → 同样失败。
  3. `status='hasDown'`（FC2 已下载遗留态）或 `''` 的记录：dropdown 无匹配项，浏览器默认选中首项「-- 请选择 --」(value='')，保存 → `actionType=''` → default 抛错。
  4. yes 回调无 try/catch，抛错成为 unhandled rejection。
- 移植说明：原脚本 `archetype/jhs.user.js` 同样提供 filter 选项（`l=[{value:d,text:m}...]`，d=FILTER_ACTION）且 updateCarInfo 同样 default 抛错——属移植保真的**真实功能缺陷**（豁免条款允许报告真实功能缺陷）。
- 建议修法：二选一并与产品确认——① 从 editRecord 的 statusOptions 移除 FILTER_ACTION（编辑不承担屏蔽语义，屏蔽走专用按钮）；② 让 updateCarInfo 支持 FILTER_ACTION。同时给 yes 回调加 try/catch + `show.error('保存失败: ' + ...)`，失败不关弹窗。

### H2【P2｜确定】FC2 详情分支对缺失 url 无守卫，parseMovieId 崩溃
- 文件:行号：`src/plugins/history-plugin.tsx:331-333`
- 证据：
  ```ts
  if (carInfo.carNum.includes('FC2-')) {
      const movieId = this.parseMovieId(carInfo.url!);   // url 可能 undefined
      this.getBean('Fc2Plugin')?.openFc2Dialog(movieId, carInfo.carNum, carInfo.url!);
  } else {
      if (!carInfo.url) { window.open('/search?q=' + ...); return; }  // 非 FC2 有守卫
      ...
  }
  ```
  `parseMovieId(url)` = `url.split('/').pop()!.split(/[?#]/)[0]`（base-plugin.ts:233）。`CarRecord.url?: string`（可空）。
- 问题与触发路径：FC2 记录若 url 为 undefined（历史/导入数据、saveCar 时 data-href 缺失），`undefined.split` 抛 TypeError；非 FC2 分支有 `!carInfo.url` 回退搜索，FC2 分支没有。经 `.then()`（line 250）fire-and-forget → unhandled rejection，「详情页」按钮表现为点了没反应。
- 建议修法：FC2 分支同样先判 `!carInfo.url` → 回退 `window.open('/search?q='+encodeURIComponent(carNum))`；或 parseMovieId 入参做空值兜底。

### H3【P2｜确定】单条状态变更 applyAction 无错误处理 + floating Promise
- 文件:行号：`src/plugins/history-plugin.tsx:228-251`
- 证据：
  ```ts
  const applyAction = async (actionType: string) => {
      await storageManager.saveCar({ carNum: carNum ?? '', url: href, names: undefined, actionType });
      refresh();
      await this.reloadTable();
  };
  ... applyAction(FAVORITE_ACTION).then();   // 无 catch
  ... utils.q(event, `是否屏蔽${carNum}?`, () => applyAction(FILTER_ACTION));  // 回调返回 Promise 未被 await
  ```
  `saveCar`→`saveSingleCar` 对 url 空/番号空会 `failWithToast`（toast+throw），真实存储异常（IndexedDB 失败/锁）也 throw。
- 问题与触发路径：收藏/已观看/屏蔽单条操作时若 saveCar 抛错，`.then()` 无 catch → unhandled rejection。校验类错误有 toast，但真实存储失败静默无反馈、表格不刷新，用户以为点击无效。
- 建议修法：applyAction 内 try/catch，`show.error('操作失败: ' + (e instanceof Error ? e.message : String(e)))`；调用处 `.catch(...)` 或让 q 回调吞错并提示。

### H4【P2｜确定】历史/FC2 弹窗操作控件均为无 href 的 `<a>`，键盘不可达
- 文件:行号：`src/components/history/history-dialog.tsx:104-145`、`history-action-buttons.tsx:86-155`、`history-nav-button.tsx:47-72`
- 证据：`<a id="clearSearchbtn" className="a-info">重置</a>`、`<a className="jhs-toolbar-menu-btn multiple-history-deleteBtn">…</a>`、`<a className="… sub-btns-toggle">变更</a>`、`<a id="historyBtn" className="navbar-link nav-btn">鉴定记录</a>` 均无 href、无 role/tabindex。
- 问题与触发路径：无 href 的 `<a>` 默认不可聚焦，键盘用户无法 Tab 到重置/批量/行内操作/导航入口，也无法 Enter 触发。`.jhs-toolbar-menu-btn` 有 `cursor:pointer`（鼠标 affordance OK），但 common-toolbar.css/history-plugin.css 无 `:focus` 样式，即便聚焦也无焦点环。
- 建议修法：改用 `<button type="button">` 或加 `role="button" tabindex="0"` + keydown(Enter/Space)；补 2px #5d87c2 offset 2px 焦点环。

### H5【P3｜确定】HistoryPlugin 全局监听未纳入 supervisor / 无 destroy
- 文件:行号：`src/plugins/history-plugin.tsx:120-122,202-260`
- 证据：`$(window).resize(...)`、`document.addEventListener('click', ...)`、`$(document).on('click', '.history-*', ...)`、`$(document).on('click', '.multiple-history-*', ...)` 均直接绑定；类无 `destroy()` 覆写。
- 问题与触发路径：这些监听不经 TaskSupervisor，destroyAll（beforeunload）不会解绑。因仅在页面卸载时销毁，实际影响极小，但与项目「监听纳入 supervisor」契约不一致。
- 建议修法：改用 `this.supervisor.addEventListener`，或覆写 destroy 解绑。

### H6【P3｜确定】编辑弹窗固定 500px 宽，窄屏溢出
- 文件:行号：`src/plugins/history-plugin.tsx:387`
- 证据：`area: ['500px', '650px']`（未用 utils.getResponsiveArea）。
- 问题与触发路径：<500px 视口（手机）弹窗超出屏幕，保存/取消按钮可能不可达。主历史弹窗用了 getResponsiveArea，编辑弹窗没有。
- 建议修法：`area: utils.getResponsiveArea(['500px', '650px'])`。

### H7【P3｜确定】搜索词归一化边界：纯后缀词静默匹配全部
- 文件:行号：`src/plugins/history/history-data.ts:63-77`
- 证据：
  ```ts
  const normalizedSearch = searchText.toLowerCase().replace('-c','').replace('-uc','').replace('-4k','');
  filtered = filtered.filter(row => row.carNum.toLowerCase().includes(normalizedSearch) || ...);
  ```
- 问题与触发路径：`replace` 只去首个匹配；行侧 carNum/names 不归一化。搜索 "-4k"/"-c" 等纯后缀词 → normalizedSearch='' → `includes('')` 恒真 → 返回全部记录，筛选看似失效。
- 建议修法：normalizedSearch 为空时按原始词处理或提示；考虑双侧归一化。

### H8【P3｜确定】批量删除确认文案语义不当
- 文件:行号：`src/plugins/history/history-batch-ops.ts:46-48`
- 证据：`当前已勾选${selectedRows.length}条数据, 是否全标记为 ${actionLabel}?`，delete 分支 actionLabel='移除'。
- 问题与触发路径：删除是破坏性操作，文案「全标记为 移除」语义别扭（删除≠标记）。
- 建议修法：delete 分支单独文案「是否移除已勾选的 N 条记录?」。

### H9【P3｜确定】reloadTable 无 tableObj 空守卫 + floating Promise
- 文件:行号：`src/plugins/history-plugin.tsx:192-195`、`history-batch-ops.ts:68-69`
- 证据：`async reloadTable(){ this.tableObj.deselectRow(); this.tableObj.setPage(1); }`；调用处 `plugin.reloadTable().then()`。
- 问题与触发路径：`utils.q` 的确认框 `shade:0`（不阻塞页面，util-popup.ts 已确认），用户可先关闭历史弹窗（tableObj 置 null）再点确认 → `null.deselectRow()` TypeError → unhandled rejection（数据已改但无刷新）。
- 建议修法：reloadTable 加 `if (!this.tableObj) return;`；调用处补 catch。

### H10【P3｜确定】来源列长 URL 无 tooltip
- 文件:行号：`src/plugins/history/history-tabulator.tsx:112-130`
- 证据：来源列 `width: 80`，非 javdb 时 `ColoredTextCell text={url}`（完整 url）。
- 问题与触发路径：80px 列放不下完整 URL，被裁剪且无 title tooltip，用户看不到完整来源地址。
- 建议修法：加 title 属性或 ellipsis+tooltip。

### H11【P3｜确定】筛选控件无 label / 可访问名
- 文件:行号：`src/components/history/history-dialog.tsx:84-103`
- 证据：`<select id="dataType">` 与 `<input id="searchCarNum" placeholder="搜索番号|演员">` 无关联 `<label>`/aria-label。
- 问题与触发路径：屏幕阅读器无可访问名；select 首项「所有」非 label。
- 建议修法：加 aria-label 或关联 label。

### H12【P3｜确定】行内下拉菜单无 ESC / aria / 焦点管理
- 文件:行号：`src/plugins/history-plugin.tsx:202-217` + `history-action-buttons.tsx:85-145`
- 证据：`.sub-btns-toggle` 点击 toggle `.show`，外部点击关闭；无 keydown(ESC)、无 aria-haspopup/aria-expanded、菜单项不可聚焦。
- 问题与触发路径：键盘用户无法打开/关闭/导航行内变更菜单。
- 建议修法：补 ESC 关闭、aria-expanded、菜单项 tabindex 与方向键导航。

### H13【P3｜疑似需实测】批量栏出现时表格底部可能被裁剪
- 文件:行号：`src/components/history/history-dialog.tsx:76-153`
- 证据：外层 `height:100%; overflow:hidden`；`#table-container height:calc(100% - 50px)`；`#allSelectBox` 选中时 display 由 none 变可见（约 40px+margin）。
- 问题与触发路径：filterBox(~32px)+allSelectBox(~45px)+table(100%-50px) 总和 >100%，overflow:hidden 可能裁掉表格底部分页条。需实测真实高度。
- 建议修法：table 高度改用 flex 自适应或动态减去批量栏高度。

---

## 二、访问记录域（visit-history-plugin）

### V1【P3｜确定】每次 hover 新增 supervisor 定时器条目，entries 无限增长
- 文件:行号：`src/plugins/visit-history-plugin.ts:372-373`（+ `task-supervisor.ts:68-76`）
- 证据：`clearInterval(this.tooltipTimer); this.tooltipTimer = this.supervisor.setInterval(update, TICK_MS);`。supervisor.setInterval 每次 `this.entries.push(...)`，从不剔除；裸 clearInterval 不移除条目。
- 问题与触发路径：每次 hover 都 push 一个 interval 条目（含闭包），旧条目虽已 clear 但仍留在 entries 数组，长会话大量 hover 下数组持续增长，仅 destroy 时清理。慢速内存泄漏。
- 建议修法：复用单一定时器或用 supervisor 的可取消句柄；或定期 prune 已 clear 条目。

### V2【P3｜确定】软导航重注入累积旧 host 监听
- 文件:行号：`src/plugins/visit-history-plugin.ts:262-291`
- 证据：`injectMetaLinkTooltips` 用 `host.__jhsVisitDelegated` 去重，但 turbo:load/popstate 替换 DOM 后新 host 未标记 → 经 supervisor 再绑 mouseover/mouseout；旧 detached host 的监听仍被 supervisor 持有。
- 问题与触发路径：若站点触发 turbo 软导航，长会话下 supervisor 累积多个 detached host 的监听与 DOM 引用。
- 建议修法：软导航先解绑旧 host，或改 document 级委托。

### V3【P3｜确定】软导航不隐藏 tooltip / 清定时器
- 文件:行号：`src/plugins/visit-history-plugin.ts:195-203`
- 证据：`onSoftNavigate` 调 recordVisit/refreshHistory/injectMetaLinkTooltips，但不调 hideVisitTooltip。
- 问题与触发路径：hover 中点击链接软导航后，mouseout 未必触发，tooltip 残留、interval 继续对 detached el  tick，直到 scroll/下次 hover。
- 建议修法：onSoftNavigate 内先 hideVisitTooltip()。

### V4【P3｜确定】tooltip 仅 hover 触发，键盘不可达
- 文件:行号：`src/plugins/visit-history-plugin.ts:275-290`
- 证据：仅 `mouseover`/`mouseout` 委托，无 focusin/focusout。
- 问题与触发路径：键盘用户聚焦元数据链接时看不到「最近打开时间」。
- 建议修法：补 focusin/focusout 等价委托。

> 无发现：`lookupVisitTime`（精确优先+同 pathname 回退+结尾斜杠归一+边界防误匹配）与 `describeVisitAge`（时间分级+⚠非颜色线索）逻辑与 doc/14 意图一致，tests/visit-history-lookup 覆盖，未发现缺陷。

---

## 三、FC2 域（fc2-plugin / fc2-by-123av / fc2-123av/* / components/fc2）

### F1【P2｜确定】时长渲染 `duration + ' m' || '无'` 优先级错误
- 文件:行号：`src/components/fc2/fc2-movie-detail.tsx:104`
- 证据：`{detail.duration + ' m' || '无'}`。
- 问题与触发路径：字符串拼接恒 truthy，`duration` 为 undefined 时渲染 "undefined m"，回退 '无' 永不触发。
- 建议修法：`{detail.duration ? detail.duration + ' m' : '无'}`。

### F2【P2｜确定】长图占位在无截图/出错时永久残留 + loopDetector 超时仍触发
- 文件:行号：`src/plugins/fc2-plugin.tsx:254-268`、`src/plugins/fc2-123av/fc2-detail.tsx:112-128`（+ `screenshot-plugin.tsx:115-125`）
- 证据：handleLongImg 先 prepend ScreenLoadingPlaceholder（`a.tile-item.screen-container`「正在加载缩略图」），再 `getScreenshot`；`addImg(title,imgUrl)` 仅 `if(imgUrl)` 时替换 `.screen-container`，null 时什么都不做。fc2-plugin 版 getScreenshot 无 try/catch；loopDetector `callOnTimeout` 默认 true（util-dom.ts）。
- 问题与触发路径：
  1. 影片无长图（getScreenshot 返回 null，常见）→ 占位「正在加载缩略图」永久留在剧照区。
  2. fc2-plugin 版 getScreenshot 网络错误 → unhandled rejection + 占位残留。
  3. 详情加载失败（无 .movie-gallery）时 loopDetector 10s 超时仍触发 onSuccess，向全局 `.movie-gallery .image-list` prepend 占位（可能污染另一弹窗）并发起截图请求。
- 建议修法：null/出错时移除占位或渲染 fallback；getScreenshot 加 catch；loopDetector 传 callOnTimeout=false。

### F3【P2｜确定】异步结果用全局选择器回填，无 dialog 身份校验 → 跨弹窗污染
- 文件:行号：`src/plugins/fc2-plugin.tsx:234,296`、`src/plugins/fc2-123av/fc2-detail.tsx:96,101,105`
- 证据：`$('.movie-info-container').html(...)`、`$('#magnets-content').html(...)` 均为全局选择器，fetch 回调无「弹窗是否仍开/是否同一弹窗」检查。
- 问题与触发路径：快速关闭弹窗 A 再开弹窗 B，A 的迟到响应回填到 B 的容器 → B 显示 A 的影片信息/磁力。
- 建议修法：success 时捕获 dialog 根元素引用，回填限定该根；或加 seq/弹窗 id 守卫。

### F4【P2｜确定】FC2 四个 saveCar 处理器无错误处理
- 文件:行号：`src/plugins/fc2-plugin.tsx:109-165`
- 证据：favoriteBtn/filterBtn/hasDownBtn/hasWatchBtn 的 `await storageManager.saveCar(...)` 均无 try/catch。
- 问题与触发路径：存储写入失败 → unhandled rejection，无错误提示，弹窗不关，用户可能重复点击。
- 建议修法：统一 try/catch + `show.error('操作失败: ' + ...)`。

### F5【P2｜确定】123av 弹窗按钮在 loadData 完成后才绑定，加载期点击无响应
- 文件:行号：`src/plugins/fc2-123av/fc2-detail.tsx:33-47`
- 证据：`success: async () => { await loadData(...); handleLongImg(...); $('#filterBtn').on('click',...); ... }`。loadData 含 3 个串行网络请求。
- 问题与触发路径：加载期间（数秒）骨架按钮已可见但未绑定，点击无响应且无 disabled/loading 态。
- 建议修法：先绑定按钮再 loadData，或加载期 disable 按钮。

### F6【P2｜确定】123av 搜索框 Enter 不触发搜索
- 文件:行号：`src/plugins/fc2-123av/fc2-browse.tsx:23-27` + `src/components/fc2/fc2-browse-page.tsx:67-76`
- 证据：仅 `$('#fc2-123av-search').on('click',...)`；input 无 form 包裹、无 keydown。
- 问题与触发路径：用户在关键词框按 Enter 无反应，必须鼠标点「搜索」。
- 建议修法：input 加 keydown(Enter) 触发，或包 form 绑 submit。

### F7【P2｜疑似需实测】parseCards 选择器分支重叠 → 卡片重复 + 半数无效链接
- 文件:行号：`src/plugins/fc2-123av/fc2-browse.tsx:132`
- 证据：`$dom.find('.card, .movie-list .item, .box').each(...)`。javdb 式结构 `.movie-list .item > a.box` 下，`.movie-list .item` 与 `.box` 命中同一卡片的两个元素。
- 问题与触发路径：从 a.box 解析时 `$el.find('a')` 无后代锚点 → href='' → id=number → 渲染 `/v/FC2-xxx` 无效链接 → 列表每片重复两份，第二份点开错误弹窗。123av 为 javdb 镜像站（渲染容器即 movie-list cols-4、点击委托 `.item a.box`），重叠概率高，但需实测 123av 真实 DOM 确认。
- 建议修法：按 href/id 去重，或收窄选择器避免嵌套重叠。

### F8【P2｜疑似需实测】FC2 磁力「複製」按钮无项目侧绑定，依赖宿主 clipboard.js
- 文件:行号：`src/components/fc2/fc2-magnet-item.tsx:91-97`
- 证据：`<button className="… copy-to-clipboard" data-clipboard-text={magnetUri}>`；注释称「委托绑定由全局脚本持有」，但全 src grep 无任何 `.copy-to-clipboard` 点击绑定（仅组件自身）。原脚本 archetype 同样无绑定。
- 问题与触发路径：复制依赖 javdb 宿主 clipboard.js。若宿主用直接绑定（非委托），动态注入的弹窗按钮不被覆盖 → 複製按钮死。需实测宿主绑定方式。
- 建议修法：项目侧补委托绑定（utils.copyToClipboard），不依赖宿主。

### F9【P3｜确定】123av 分页锚点无 href，键盘不可达 + 触摸目标过小
- 文件:行号：`src/plugins/fc2-123av/fc2-browse.tsx:56-64`
- 证据：`<a className="button is-small" data-page={p}>` 无 href。
- 问题与触发路径：键盘不可聚焦；is-small 高度约 28px < 44px 移动端触摸目标。
- 建议修法：改 `<button>` 或加 tabindex/role；移动端增大命中区。

### F10【P3｜确定】每次查询弹 show.info toast，列表无内联 loading
- 文件:行号：`src/plugins/fc2-123av/fc2-browse.tsx:91`
- 证据：`show.info('正在加载 123Av FC2...')` 每次 handleQuery 触发；列表区无 loading 占位（旧卡片保留）。
- 问题与触发路径：快速翻页/切排序 toast 堆叠；列表本身无加载反馈。
- 建议修法：内联 loading 或 toast 去抖。

### F11【P3｜确定】FC2- 前缀剥离规则不一致（PPV 形番号截图查错）
- 文件:行号：`src/plugins/fc2-123av/fc2-detail.tsx:35 vs 77`
- 证据：handleLongImg 用 `carNum.replace(/^FC2-/,'')`；loadData 用 `carNum.replace(/^FC2-?(PPV-?)?/i,'')`。
- 问题与触发路径：番号形如 FC2-PPV-xxx 时，截图查询用 "PPV-xxx"（错），详情用 "xxx"。
- 建议修法：统一剥离规则。

### F12【P3｜确定】collection_codes 缺参数时白屏无提示
- 文件:行号：`src/plugins/fc2-plugin.tsx:70-79`
- 证据：`$('section').html('')` 后 `if (movieId && carNum && url) openFc2Dialog(...)`，无 else。
- 问题与触发路径：手工构造/参数丢失的 URL → 页面清空后无任何渲染，白屏。
- 建议修法：缺参数渲染错误占位。

### F13【P3｜确定】openFc2Page 的 javdbUrl 可能 undefined 拼出无效 URL
- 文件:行号：`src/plugins/fc2-plugin.tsx:310-317`
- 证据：`const javdbUrl = await otherSite?.getJavDbUrl(); window.open(`${javdbUrl}/users/collection_codes?...`)`。
- 问题与触发路径：OtherSitePlugin 缺失/返回空 → `undefined/users/...` 被当相对路径 → 404。
- 建议修法：javdbUrl 空时回退当前 origin。

### F14【P3｜疑似需实测】剧照链接无 target / 项目无 fancybox 初始化
- 文件:行号：`src/components/fc2/fc2-movie-detail.tsx:146-152`
- 证据：`<a href={img} data-fancybox="movie-gallery">` 无 target；全 src 无 fancybox 初始化（仅 detail-page-plugin 绑缩略图开关）。
- 问题与触发路径：若宿主 fancybox 不覆盖动态注入节点，点击剧照在当前页导航到图片 URL，丢失页面状态。需实测。
- 建议修法：加 target="_blank" 或项目侧 viewer 绑定。

### F15【P3｜确定】123av 发布日空回退悬空 + 海报无 alt
- 文件:行号：`src/components/fc2/fc2-123av-movie-info.tsx:83,86`
- 证据：`发布日: {info.releaseDate || ''}`；`<img src={info.poster} …>` 无 alt。
- 问题与触发路径：缺字段显示「发布日: 」悬空标签；海报无可访问替代文本。
- 建议修法：回退「未知」；alt=carNum。

### F16【P3｜确定】123av 域名硬编码，无镜像配置
- 文件:行号：`src/plugins/fc2-by-123av-plugin.tsx:51-55`
- 证据：`getBaseUrl` 恒返回 `https://123av.com/ja`（注释承认 getAv123Url 从未实现）。
- 问题与触发路径：123av 换域名/被墙时整体失效，仅错误 toast，用户无法配置镜像。
- 建议修法：接入外部网站域名配置或回退镜像。

### F17【P3｜疑似】两类 FC2 弹窗共享全局按钮 id，共存时交叉绑定
- 文件:行号：`src/components/fc2/fc2-123av-detail-dialog.tsx:92-106` + `fc2-detail-dialog.tsx:82-138`
- 证据：两组件都用 `#filterBtn/#favoriteBtn/#hasDownBtn/#hasWatchBtn/#magnetSearchBtn/#magnets-content`。
- 问题与触发路径：若两弹窗共存，`$('#…')` 命中第一个 → 绑定/回填到错误弹窗。模态堆叠下共存概率低，标疑似。
- 建议修法：选择器限定 layer content 作用域。

---

## 四、磁链域（magnet-hub-plugin / highlight-magnet / components/magnet-hub）

### M1【P2｜确定】复制委托 handler 累积 → 「已复制」卡死 + 多次写剪贴板
- 文件:行号：`src/plugins/magnet-hub-plugin.tsx:233-252`
- 证据：`displayResults` 每次 `$container.on('click', '.copy-btn', function(){…})`，无 `.off`。`$container`（$resultsContainer）跨 tab 切换持久存在；searchEngine 每次搜索/切 tab 都调 displayResults。
- 问题与触发路径：切引擎/重搜 N 次后容器挂 N 个委托 handler。点一次复制触发 N 次：第 k 个 showCopied 捕获的 originalText 已被前面改成「已复制」，2s 后最后一个 timeout 把文本恢复成「已复制」→ 按钮永久显示「已复制」（直到下次重渲染），且剪贴板被写 N 次。
- 建议修法：绑定移到 createMagnetHub 一次性，或 `.off('click','.copy-btn').on(...)`。

### M2【P2｜确定】searchEngine 解析错误 catch 缺 seq 守卫 → 过期错误覆盖新结果
- 文件:行号：`src/plugins/magnet-hub-plugin.tsx:181-189`
- 证据：成功路径有 `if (seq !== this._searchSeq) return;`（line 179），但 onload 的 catch 块直接 `$container.html(<MagnetHubError …>)` 无 seq 检查。
- 问题与触发路径：快速切引擎，旧请求解析异常 → catch 把错误写进同一容器，覆盖新引擎已显示的正常结果。
- 建议修法：catch 内同样加 `if (seq !== this._searchSeq) return;`。

### M3【P3｜确定】onload 不检查 HTTP status，错误页被当「无结果」
- 文件:行号：`src/plugins/magnet-hub-plugin.tsx:169-180`
- 证据：onload 直接 parseHtml，不判 response.status。
- 问题与触发路径：403/500/Cloudflare 挑战页解析出 0 条 → 显示「没有找到相关结果」，误导（应为错误态）。
- 建议修法：status>=400 走错误态。

### M4【P3｜确定】剪贴板回退路径无条件 showCopied（假成功）
- 文件:行号：`src/plugins/magnet-hub-plugin.tsx:243-251`
- 证据：`navigator.clipboard` 缺失时 `utils.copyToClipboard('磁链', magnet); showCopied();`。copyToClipboard 内部 writeText 异步且可能失败（util-clipboard.ts）。
- 问题与触发路径：复制实际失败仍显示「已复制」。
- 建议修法：按复制结果给反馈。

### M5【P3｜确定】sessionStorage 缓存无 TTL
- 文件:行号：`src/plugins/magnet-hub-plugin.tsx:153-161`
- 证据：`cacheKey=engine.name_keyword`，命中即 displayResults，无过期。
- 问题与触发路径：同一会话内新磁链不可见（除非换引擎/关键词）。
- 建议修法：加时间戳过期。

### M6【P3｜确定】结果标题 ellipsis 截断但无 title tooltip
- 文件:行号：`src/components/magnet-hub/magnet-result-card.tsx:54`（+ magnet-hub-plugin.css:19）
- 证据：`<a href={magnet}>{title}</a>` 无 title；CSS `.magnet-title{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`。
- 问题与触发路径：长磁链名被截断，无法看全名。
- 建议修法：加 `title={title}`。

### M7【P3｜确定】引擎 tab 为 div，键盘不可达
- 文件:行号：`src/components/magnet-hub/magnet-hub-tab.tsx:40`
- 证据：`<div className="magnet-tab" data-engine={engineId}>` 无 role/tabindex。
- 问题与触发路径：键盘无法切换引擎（cursor:pointer 仅鼠标）。
- 建议修法：role=tab + tabindex + keydown。

### M8【P3｜确定】空态复用错误样式，错误态无重试
- 文件:行号：`src/components/magnet-hub/magnet-hub-status.tsx:61-63` + `magnet-hub-plugin.tsx:217`
- 证据：「没有找到相关结果」用 MagnetHubError（`.magnet-error` 红字）。
- 问题与触发路径：空态与错误态同样式，用户无法区分「无结果」与「失败」；错误态无重试入口。
- 建议修法：独立空态组件；错误态加 retry。

### M9【P3｜疑似需实测】keyword 子串过滤丢弃番号变形标题
- 文件:行号：`src/plugins/magnet-hub-plugin.tsx:264`
- 证据：`if (!title.toLowerCase().includes(keyword.toLowerCase())) return;`。
- 问题与触发路径：标题番号变形（ABC123 vs ABC-123）被静默丢弃 → 假「无结果」。需实测。
- 建议修法：双侧归一化（去分隔符）再比较。

### M10【P3｜确定】#targetBox 全局 id，多 hub 更新第一个
- 文件:行号：`src/plugins/magnet-hub-plugin.tsx:126`
- 证据：切 tab 时 `$('#targetBox').attr('href',…)` 全局。
- 问题与触发路径：多 hub 共存时更新到第一个（概率低）。
- 建议修法：`$container.find('#targetBox')` 作用域化。

### M11【P3｜疑似｜移植】高画质 marker 子串误判隐藏其他行
- 文件:行号：`src/plugins/highlight-magnet-plugin.ts:55-62`
- 证据：`highQualityMarkers=['4k','-c','-u','-uc']`，`nameText.includes(marker)`。
- 问题与触发路径：标题含 "-u" 的任意词（如 "-ultra"）被误判高画质 → 隐藏其余全部磁链行。移植保真（对应原 L3935-3963），标疑似。
- 建议修法：后缀边界匹配（如 `/-(c|u|uc|4k)\b/`）。

> 无发现：`showAll`（恢复 .item 显示）与 handleDb 的 .magnet-row 三级父定位在 Fc2MagnetItem/javdb 结构下一致；magnet-hub-containers / mount-box / target-link 为纯静态容器，未发现缺陷。

---

## 五、演员域（actress-info / favorite-actresses / components/actress）

### A1【P2｜确定】searchInfo 体重无 '/' 抛错丢全部信息；身高缺失渲染 "cm"
- 文件:行号：`src/plugins/actress-info-plugin.tsx:221-231`
- 证据：
  ```ts
  const height = $parsed.find('tr:has(a[title="身長"]) td').text().trim().split(' ')[0] + 'cm';
  let weight = $parsed.find('tr:has(a[title="体重"]) td').text().trim().split('/')[1].trim();
  ```
- 问题与触发路径：维基页无体重行（无 '/'）→ `split('/')[1]` 为 undefined → `.trim()` TypeError → searchInfo 抛错被调用方 catch → 整条演员信息丢失（演员主页分支仍活跃）。无身高行 → height='cm' 垃圾文本。
- 建议修法：字段级容错（optional chaining + 空串回退），单字段缺失不拖垮整体。

### A2【P2｜确定】`if (!actressNames)` 数组恒 truthy，守卫失效存 undefined 名
- 文件:行号：`src/plugins/favorite-actresses-plugin.tsx:196`
- 证据：`const actressNames: string[] = []; … if (!actressNames) { clog.error(…); return; } const firstName = actressNames[0];`
- 问题与触发路径：`![]` 恒 false，守卫永不触发。名称提取失败（空数组）时 firstName=undefined → 收藏记录 name:undefined（卡片名空白）。
- 建议修法：`if (!actressNames.length)`。

### A3【P3｜已登记 doc/21】.female 弃置但仍注册 + 设置项仍暴露
- 文件:行号：`src/plugins/actress-info-plugin.tsx:91-94`
- 证据：`$('.female').prev().map(...)` 旧读法；actress-links.ts 与 doc/21 实测新版详情页 `.female`=0、`a.actor-female`=11。main.tsx:328 仍无条件 `manager.register(ActressInfoPlugin)`，设置面板仍暴露 enableLoadActressInfo（默认 YES）。
- 问题与触发路径：doc/21 §4 已登记「该插件已弃置，保持原样，本次不修不删」。残留问题是**弃置但仍注册 + 设置项仍暴露**：详情页分支永久失效，用户开关设置无任何效果。非新发现，仅提示残留不一致。
- 建议修法：要么真正下线（flag/不注册 + 隐藏设置项），要么迁移到 queryActressLinks。需产品决策。

### A4【P3｜疑似需实测】插入锚点仅繁体「演員」
- 文件:行号：`src/plugins/actress-info-plugin.tsx:123`
- 证据：`$('strong:contains("演員")').parent().after(html)`。
- 问题与触发路径：doc/21 实测繁体页命中 1；简体（演员）/英文（Actress）UI 未测，可能不渲染。
- 建议修法：跨语言选择器注册表。

### A5【P3｜疑似】英文 UI 影片计数行污染演员名
- 文件:行号：`src/plugins/actress-info-plugin.tsx:152`
- 证据：`$(".section-meta:not(:contains('影片'))")`。
- 问题与触发路径：英文 UI 计数行（"Videos"）不被排除 → 数字被当演员名查维基并回填缓存。favorite 插件已迁移 queryActorMetaNameRows，此处未迁移。
- 建议修法：改用 queryActorMetaNameRows。

### A6【P3｜确定】每次全量回写缓存条目
- 文件:行号：`src/plugins/actress-info-plugin.tsx:124-126,189-191`
- 证据：`for (const [name,value] of Object.entries(cache)) if (value) writePersistentEntry(...)`。
- 问题与触发路径：每次页面加载即便无新信息也写 N 条持久数据。
- 建议修法：仅写新增/变更条目。

### A7【P3｜确定】actressUserSelectAll 死 flag
- 文件:行号：`src/components/actress/actress-info-detail-segment.tsx:67-72`（+ feature-flags.ts:42,76）
- 证据：注释称「由 featureFlags.actressUserSelectAll 控制…关 flag 时插件传入 plainName=true 回退」，但组件无条件 `userSelect:'all'`，无 plainName prop；全 src grep 该 flag 仅定义无消费。
- 问题与触发路径：关 flag 无任何效果（死 flag），注释与代码漂移。
- 建议修法：实现 flag 消费或移除 flag 并修正注释。

### A8【P3｜确定】空字段仍渲染空胶囊 / 悬空标签
- 文件:行号：`src/components/actress/actress-info-detail-segment.tsx:79-87` + `actress-info-star-page-html.tsx:57-69`
- 证据：`{info.birthday} {info.age}` 等无条件渲染；star 页 `出生日期: {info.birthday}`。
- 问题与触发路径：字段空时渲染空 info-tag 胶囊或「出生日期: 」悬空。
- 建议修法：非空字段条件渲染。

### A9【P3｜确定】头像 url 引号归一化比较永不相等
- 文件:行号：`src/plugins/favorite-actresses-plugin.tsx:258-260`
- 证据：`cssUrl=url('${avatar}')`（单引号）vs `$avatar.css('background-image')`（浏览器计算值双引号 url("…")）比较。
- 问题与触发路径：比较永不相等 → 「与目标一致时跳过写入」优化失效，每次都写。
- 建议修法：比较前归一化引号。

### A10【P3｜确定】重复收藏误报「失败」
- 文件:行号：`src/plugins/favorite-actresses-plugin.tsx:215-219`
- 证据：`if ((await addFavoriteActressList([actressData])) === 1) clog.log(成功) else clog.log(失败)`。
- 问题与触发路径：重复收藏返回 0 → 误报「收藏演员失败」（仅面板日志）。
- 建议修法：区分重复与失败。

### A11【P3｜确定】卡片图标按钮无 href，键盘不可达
- 文件:行号：`src/components/actress/actress-card.tsx:165-178`
- 证据：`<a title="编辑" className="card-btn btn-edit-actress" dangerouslySetInnerHTML={editSvg}>` 无 href。
- 问题与触发路径：编辑/取消收藏键盘不可聚焦（title 提供弱可访问名）。
- 建议修法：改 button 或加 tabindex/role。

### A12【P3｜确定】停更年数长小数
- 文件:行号：`src/components/actress/actress-card.tsx:145`（+ actress-card-renderer.tsx:125）
- 证据：`停更${ruleTimeYears}年以上`，ruleTimeYears=ruleTimeHours/24/365 无取整。
- 问题与触发路径：设置为非整数年时显示「停更2.13749…年以上」长小数。
- 建议修法：toFixed(1) 或 Math.floor。

### A13【P3｜确定】分页当前页仅颜色区分，无 aria-current
- 文件:行号：`src/components/actress/actress-pagination.tsx:97-104`
- 证据：当前页 `background:#007bff;color:white` + .active 类，无 aria-current/非颜色线索。
- 问题与触发路径：违反「状态至少两种手段表态」；屏幕阅读器无当前页提示。
- 建议修法：aria-current="page" + 加粗/下划线。

> 无发现：actress-pagination 的页码窗口计算（rangeStart/rangeEnd 回填）经边界核验（totalPages=0/3/5、page 首/尾）正确；favorite-actress-avatar-column 为纯静态占位，未发现缺陷。

---

## 六、系统性

### S1【P3｜确定】移动端触摸目标普遍 <44px
- 文件:行号：`src/components/fc2/*`、`src/components/history/*`、`src/components/magnet-hub/*`（消费 common-toolbar.css:18-33）
- 证据：`.jhs-toolbar-menu-btn` padding 7px×2 + font 12px×1.3 ≈ 30px；Bulma `is-small` 按钮 ≈ 28px；`.magnet-hub-btn` padding 4px×2 ≈ 26px。
- 问题与触发路径：移动端所有弹窗操作按钮触摸目标 <44px，易误触。
- 建议修法：移动端媒体查询增大命中区（min-height 44px 或 padding 扩展）。

---

## 七、无发现维度汇总（显式）

- 访问记录查询/时间分级（lookupVisitTime / describeVisitAge）：无发现（与 doc/14 一致，测试覆盖）。
- highlight-magnet showAll / .magnet-row 定位：无发现。
- magnet-hub-containers / mount-box / target-link：无发现（纯静态）。
- favorite-actress-avatar-column：无发现。
- actress-pagination 窗口计算：无发现（边界核验正确）。
- history-data 排序/分页切片：无发现（空值排序置底、slice 边界正确；仅搜索归一化见 H7）。
- fc2-by-123av-plugin 主体（注册/导航注入/seq 守卫）：无发现（除 F16 域名硬编码）。
- UI 维度「仅颜色表达状态」：访问记录分级已加 ⚠ 非颜色线索（合规）；分页当前页见 A13。
- 隐式 bug 维度「BroadcastChannel/GM 监听泄漏」：指定文件内未发现新增泄漏（refresh 经 main.tsx 全局 channel，list-page 侧监听不在本域）。

---

## 已读文件清单（33 个，全文 Read）

1. src/plugins/history/history-data.ts（120 行）
2. src/plugins/history/history-batch-ops.ts（78 行）
3. src/plugins/history/history-tabulator.tsx（243 行）
4. src/plugins/history-plugin.tsx（431 行）
5. src/plugins/visit-history-plugin.ts（390 行）
6. src/plugins/fc2-123av/fc2-browse.tsx（165 行）
7. src/plugins/fc2-123av/fc2-detail.tsx（207 行）
8. src/plugins/fc2-plugin.tsx（319 行）
9. src/plugins/fc2-by-123av-plugin.tsx（170 行）
10. src/plugins/magnet-hub-plugin.tsx（278 行）
11. src/plugins/highlight-magnet-plugin.ts（92 行）
12. src/plugins/actress-info-plugin.tsx（254 行）
13. src/plugins/favorite-actresses-plugin.tsx（268 行）
14. src/components/history/history-dialog.tsx（156 行）
15. src/components/history/history-action-buttons.tsx（158 行）
16. src/components/history/history-nav-button.tsx（78 行）
17. src/components/fc2/fc2-detail-dialog.tsx（150 行）
18. src/components/fc2/fc2-movie-detail.tsx（164 行）
19. src/components/fc2/fc2-123av-detail-dialog.tsx（115 行）
20. src/components/fc2/fc2-123av-movie-info.tsx（106 行）
21. src/components/fc2/fc2-browse-page.tsx（92 行）
22. src/components/fc2/fc2-magnet-item.tsx（104 行）
23. src/components/magnet-hub/magnet-hub-containers.tsx（45 行）
24. src/components/magnet-hub/magnet-hub-mount-box.tsx（30 行）
25. src/components/magnet-hub/magnet-hub-status.tsx（63 行）
26. src/components/magnet-hub/magnet-hub-tab.tsx（44 行）
27. src/components/magnet-hub/magnet-hub-target-link.tsx（47 行）
28. src/components/magnet-hub/magnet-result-card.tsx（67 行）
29. src/components/actress/actress-card.tsx（188 行）
30. src/components/actress/actress-info-detail-segment.tsx（102 行）
31. src/components/actress/actress-info-star-page-html.tsx（87 行）
32. src/components/actress/actress-pagination.tsx（123 行）
33. src/components/actress/favorite-actress-avatar-column.tsx（38 行）

合计 4972 行，与任务声明一致。
---

### A.12 — G12 完整报告

# G12 全量深度审查报告 —— 其余插件与组件（79 文件）

- 项目：D:\monkey-jhs-disassemble（JavDB Power Tools，v1.53.5）
- 审查日期：2026-12-04
- 审查方式：Read 逐文件全文读完全部指定文件（插件 11 + 组件 68 = 79 个实际文件；任务书标称 71，以 find 实测为准），不抽样、不以 grep 代替阅读。grep/archetype/docs 仅用于交叉验证疑似点。
- 只读审计：未修改仓库内任何文件。本报告是唯一写入文件。
- 严重度：P1 = 功能 bug 或严重影响使用；P2 = 明显体验缺陷或潜在 bug；P3 = 轻微改进。
- 每条标注「确定」或「疑似需实测」；移植自 archetype 且原脚本同样存在的缺陷标注「继承」——按豁免规则，移植保留项仅在有真实功能缺陷（含键盘可达性等功能性无障碍缺陷）时报告，纯继承性视觉偏好不报。

## 豁免应用说明（已核对，不作为发现）

- 集成脚本 `${LOG}`/`%c` console.* devtools 跟踪（modal-list-disabler-plugin.ts:115 等）——豁免。
- top250-plugin.tsx:149 `console.error(response)`：archetype 主脚本自身大量使用 console.error（L1380/1597/2630/7409 等），属主脚本移植保真，非集成脚本跟踪例外问题——不报。
- confirm-warn.tsx / log-colored.tsx 的 #f40、七个 plugin.css 字面色值、TSX 内联 style 惯用法、存量字号阶（help-dialog 22px、avatar-select 15px、login-dialog 15px）、#999 占位/时间戳用途（related-item/review-item 序号与创建时间）、字面色值未令牌化债务——豁免。
- z-index：指定文件内无散落 9999/99999999 字面量（全量 grep 验证为空）；status-tag-html.tsx:86 `zIndex:10` 为卡片内局部堆叠，非页面级令牌管辖——无发现。
- help-dialog.tsx 仅 3 个区块（原 4 个）与第 2 条文案精简：docs/04 doc/89/90（右键划词屏蔽删除）与 doc/96（115 残留清理）明确记录的有意删除——非缺陷。
- jsxToString 已全属性 escapeAttr + href/src sanitizeUrl（core/jsx-to-string.ts:105-129/214-215，doc/151 加固）；多个组件头部「属性值不做转义」注释为过时描述，实际行为安全——据此排除一批属性注入疑似点。
- vlt-create-list-form.tsx 静态 aria-expanded="false"：调用方 vlt-create-list-ui.tsx:91 / vlt-create-confirm.ts:304 有同步更新——排除。
- reviewCount 字符串存储疑似点：storage-manager.ts getSetting 对数字字符串做 Number() 归一（L288-309）——排除。
- top250 加载期间 cnsub 点击竞态：withLoading 全屏蒙层（core/loading.ts）阻断交互——排除。
- 增强榜单页重复 .movie-list 疑似点：宿主 /search_advanced?handleTop=1 无原生结果容器（doc/69 现场样本仅表单 .box，hookPage 已移除）——排除。

---

## P1（2 条）

### F1｜P1｜src/plugins/hit-show-plugin.tsx:54 + src/components/hit-show/hit-show-tool-bar.tsx:42,49,56｜热播榜入口与日/周/月切换全部导航到已证实 404 的旧路径

证据：
```ts
// hit-show-plugin.tsx:51-55
$('a[href*="rankings/playback"]').on('click', (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
    window.location.href = '/advanced_search?handlePlayback=1&period=daily';
});
// hit-show-tool-bar.tsx:42（49/56 同构）
href={'/advanced_search?handlePlayback=1&period=daily'}
```
问题与触发路径：项目自己的 doc/69-top250-host-route.md（v1.49.6，受管 Chrome 真实 GET）证实 `/advanced_search?handleTop=1&…` 返回 **HTTP 404「頁面未找到」**，现行承载路由是 `/search_advanced`；docs/javdb-site-structure.md §9 亦记录导航 FC2 链接指向 /advanced_search 返回 404。Top250 已在 v1.49.6 改用 `TOP250_HOST_PATH='/search_advanced'`（constants/top250.ts:2），但热播插件与工具栏仍拼旧路径，CHANGELOG 与 docs 中无任何热播路径修正记录（已检索确认）。用户点击「播放排行」入口 → 整页跳到 404；即使手动到达含 handlePlayback=1 的页面，日/周/月切换按钮也全部跳 404。**热播功能整体不可用**。404 页 URL 仍含 handlePlayback=1，handlePlayback 会在 404 页上空跑（contentBox 为空，append/html 均 no-op），不产生任何可见补救。
确定（404 事实有项目内双重实测证据；代码路径确定）。
建议修法：三处 href 与跳转统一改用 `/search_advanced`（复用 constants/top250.ts 的承载常量或新增共享常量，避免再次漂移）；handlePlayback 的激活守卫可继续按 handlePlayback=1 参数判定。补一条与 tests/top250-navigation.test.ts 同型的路由契约测试覆盖热播入口。

### F2｜P1｜src/components/nav/nav-search-box.tsx:68｜导航自定义检索框「進階檢索」入口指向 404 旧路径

证据：
```tsx
<a href="/advanced_search?noFold=1" title="進階檢索" …><span>...</span></a>
```
问题与触发路径：同 F1 证据（doc/69 实测 404、site-structure §9）。用户在任意页面点击导航检索框的「...」（進階檢索）按钮 → 404 页面，高级检索入口完全失效；noFold=1 参数（fold-category-plugin.tsx:183 消费）也随之失去意义。
确定。
建议修法：href 改为 `/search_advanced?noFold=1`，与 F1 共用同一承载路径常量。

---

## P2（11 条）

### F3｜P2｜src/plugins/review-plugin.tsx:166-188 + src/plugins/related-plugin.tsx:146-168｜「加载更多」失败后重试会永久跳过失败页（页码状态机缺陷）

证据：
```ts
let page = 1;
loadMoreBtn.on('click', async () => {
    loadMoreBtn.text('加载中...').prop('disabled', true);
    page++;                                   // ← 先自增
    try { moreReviews = await fetchMovieReviews(movieId, page, limit); }
    catch (err) { clog.error('加载更多评论失败:', err); }
    finally { loadMoreBtn.text('加载失败, 请点击重试').prop('disabled', false); }
    …
});
```
问题与触发路径：第 2 页请求失败 → 按钮变「加载失败, 请点击重试」→ 用户点击重试 → `page++` 再次执行 → 实际请求第 3 页。**第 2 页评论/清单被永久跳过**，楼层序号（floorIndex++）随之错位，用户看到的内容缺页且无任何提示。related-plugin.tsx:151-157 完全同构。继承（archetype L7441/L10894 同样先 `i++`/`a++` 再 try），但属真实数据丢失功能缺陷，按豁免规则应报。
确定（代码路径必然；触发需一次网络失败，常见）。
建议修法：请求成功后再 `page++`（或失败分支回滚 `page--`）；重试文案期间保持目标页不变。两处同修。

### F4｜P2｜src/plugins/review-plugin.tsx:203-206 + src/components/review/review-link-content.tsx:52-90｜链接化正则在原始 HTML 上替换，会撕裂评论正文中已有 <a> 标签的属性

证据：
```ts
const content = review.content.replace(
    /ed2k:\/\/…|magnet:\?…|https?:\/\/[^\s"'<>`…]+/g,
    (match) => jsxToString(<ReviewLinkContent match={match} />)
);
// 随后 ReviewItem 内 safeReviewNodes(content) 用 DOMParser 解析
```
问题与触发路径：review.content 是 API 返回的 **HTML**（review-item.tsx:18-22 注释明确其含 `<a class="a-primary">` 等可信锚点）。正则会匹配到 **href 属性值内部**的 URL（如 `<a href="https://x.com/a">`），把属性值替换成整段 `<a href="…" …>…</a>` 标记 → 原锚点属性被截断、产生嵌套锚点 → DOMParser 解析出破碎树，原有链接渲染错乱（文字重复、链接失效或样式丢失）。ed2k 分支替换进属性时同理。继承（原脚本同样对原始 content 做 replace），但属真实渲染功能缺陷。
确定（代码路径）；线上触发频率取决于 API 正文含 HTML 链接的比例（疑似需实测）。
建议修法：链接化只作用于文本节点——先 safeReviewNodes 解析，再对文本段做 URL 切分（参照 logger-log-entry.tsx linkifySafe 的做法）；或替换前用 DOMParser 遍历，跳过属性内匹配。

### F5｜P2｜src/plugins/translate-plugin.tsx:76-88｜译文/缓存经裸 .html() 注入，未转义（与错误路径的 jsxToString 转义不一致）

证据：
```ts
if (carNum && cache[carNum]) {
    $loadingElement.html(showCarNum ? carNum + '&nbsp;&nbsp;&nbsp;' + cache[carNum] : cache[carNum]);
    return;
}
…
$loadingElement.html(showCarNum && carNum ? carNum + '&nbsp;&nbsp;&nbsp;' + translatedText : translatedText);
// 对比错误路径（100-102）：jsxToString(<TranslatedTitle error>{message}</TranslatedTitle>) —— 已转义
```
问题与触发路径：translatedText 来自外部翻译 API 响应，carNum 来自页面 DOM；两者未经 escapeText 直接拼进 .html()。影片标题若含 HTML 特殊字符（如 `<img src=x onerror=…>` 字面文本），翻译服务回显或缓存命中后即被解析为标记——存储型注入面（缓存写入 jhs_translate 后每次命中都执行）。项目其余渲染路径均已 jsxToString 转义（doc/151），此处是遗漏的裸注入点。
确定（转义缺口）；可利用性取决于翻译 API 是否原样回显标记（疑似需实测）。
建议修法：`escapeText(carNum) + '&nbsp;…' + escapeText(translatedText)`，或整体改为 JSX 组件渲染（&nbsp; 用 U+00A0 字符表达），缓存读写同改。

### F6｜P2｜src/plugins/fold-category-plugin.tsx:166-195 + src/components/nav/fold-category-toolbar.tsx:31 + src/components/nav/fold-category-section-button.tsx:39｜重复 id=foldCategoryBtn：第二个折叠按钮空白且无事件（死按钮）

证据：
```tsx
// fold-category-toolbar.tsx:31
<a className="jhs-toolbar-menu-btn  main-tab-btn" id="foldCategoryBtn" …><span></span><i …></i></a>
// fold-category-section-button.tsx:39
<div id="foldCategoryBtn"><a className="jhs-toolbar-menu-btn" …><span></span><i …></i></a></div>
// fold-category-plugin.tsx:177-186
const foldBtnEl = $('#foldCategoryBtn');   // ID 选择器只命中文档序第一个
foldBtnEl.find('span').text(label).end().find('i').attr('class', iconClass);
foldBtnEl.on('click', …);
```
问题与触发路径：列表页存在 h2.section-title 时（createFoldBtn:169-173）两个按钮同时注入。`$('#foldCategoryBtn')` 只取第一个：另一个按钮 span/i 永远为空（红色空块）、无 click 绑定——用户看到一个无文案、点击无反应的按钮，且两处折叠状态不同步。继承（archetype L4330/4335/4342 同样重复 ID + 单元素选择），真实功能缺陷。
确定。
建议修法：两处改用不同 id（或统一 class 选择器 `$('.jhs-fold-category-btn')` 批量绑定/批量更新文案图标），保持两处状态一致。

### F7｜P2｜src/plugins/fold-category-plugin.tsx:105-108｜高亮标签名未转义拼入 :contains 选择器 + 子串过度匹配

证据：
```ts
highlightedTags.forEach((tagName: string) => {
    $(`#tags a.tag:contains(${tagName})`).addClass('highlighted');
    $(`.tags a.tag:contains(${tagName})`).addClass('highlighted');
});
```
问题与触发路径：① tagName 来自持久化存储（点击时从标签文本提取，仅剥离尾部 `(\d+)`）。标签名含选择器元字符（如 `巨乳 (大)`、引号、逗号、方括号）时 Sizzle 解析抛错 → async IIFE 内 forEach 中断 → **该标签及其后所有标签的高亮标记全部静默失效**（未捕获拒绝）。② `:contains` 是子串匹配：收藏短标签名（如 `S`、`女优`）会把所有包含该子串的其他标签一并误标/highlighted，与点击时按整名存取（136-144）的口径不对称。
确定（代码路径）；触发取决于用户收藏的标签名形态。
建议修法：改用 `.filter((_, el) => $(el).text().trim().replace(/\s*\(\d+\)$/, '') === tagName)` 精确匹配，杜绝选择器注入与子串误标。

### F8｜P2｜src/plugins/image-recognition-plugin.tsx:135-141,154-169,178-211｜「取消」不中止在途上传：图片仍被公开上传到 Imgur，且状态回写复活

证据：
```ts
$cancelBtn.on('click', () => {
    this.currentImageUrl = null;
    $previewArea.hide(); $uploadArea.show(); $searchResults.hide(); $fileInput.val('');
});
// 但 searchByImage 的 GM_xmlhttpRequest 无中止手段，完成后：
if (resp?.data?.link) { this.currentImageUrl = resp.data.link; }   // 取消后仍回写
// handleImageFile 的 .then() 还会 $('#search-results').show() + renderSiteButtons(...)
```
问题与触发路径：选择大图 → 自动上传 Imgur（匿名、公开图床）→ 上传期间点「取消」→ 请求继续完成，图片**照样被公开托管**（用户以为已撤销，隐私语义被破坏）；currentImageUrl 被回写为公网链接，UI 状态与数据状态不一致（预览已隐藏但数据复活，后续点击「搜索图片」会用已取消的图）。
确定（无中止/代际校验机制）。
建议修法：引入请求代际号（cancel 时递增，onload 回写前比对）或 AbortController/GM abort；取消后丢弃结果并提示「已取消，但图片可能已上传」如需彻底撤销可调用 Imgur deletehash（当前响应未保留 deletehash，至少应阻断状态复活）。

### F9｜P2｜src/plugins/screenshot-plugin.tsx:49-53,69-72,115-126｜缩略图缓存无失效机制 + 图片加载失败无回退（永久破图）

证据：
```ts
const cacheData = readPersistentMap<string>('screenShot', 'jhs_screenShot');
if (cacheData[carNum]) { return cacheData[carNum]; }   // 命中即返回，无 TTL
…
cacheData[carNum] = imgUrl; writePersistentEntry(…);    // 永久缓存
// addImg 仅渲染 <img>，无 onerror；重试链接只存在于「抓取失败」fallback
```
问题与触发路径：javstore 图床 URL 失效（删图/换路径/防盗链）后，缓存命中直接渲染破图；**没有任何重试入口**（retry-link 只在 getScreenshot 抛错/返回 null 时出现，图片 onload 失败不走该路径），用户对该番号永远看到裂图。另 getScreenshot:65-68 仅当 URL 含 `https://` 才截取，若解析出 http:// 地址会原样缓存，在 https 站点被混合内容拦截，同样永久破图。
确定（机制缺口）；远端失效频率疑似需实测。
建议修法：ScreenShotImage 增加 onerror → 删除该 carNum 缓存条目并切换 ScreenShotFallback（复用现有重试链路）；缓存可加 TTL 或版本键。

### F10｜P2｜src/plugins/screenshot-plugin.tsx:80-98｜javstore 番号匹配用归一化子串 includes，前缀番号会误匹配更长番号

证据：
```ts
const tempCarNum = carNum.toLowerCase().replace(/fc2-(ppv-)?/g, '').replace(/-/g, '');
…
if (href.toLowerCase().replace(/fc2-(ppv-)?/g, '').replace(/-/g, '').includes(tempCarNum)) {
    detailPageUrl = new URL(href, 'https://javstore.net').href; break;
}
```
问题与触发路径：`ABP-123` 归一为 `abp123`，会命中搜索结果中 `ABP-1234`（`abp1234`）的链接——取第一个命中即 break，**拿到错误影片的截图并写入永久缓存**（叠加 F9 无法自愈）。项目已有 video-identity 领域规则（doc/46）规范番号匹配口径，此处未复用。
确定（子串逻辑）；实际误配频率取决于 javstore 搜索返回排序（疑似需实测）。
建议修法：从 href 中提取番号段做归一化**全等**比较（或边界校验：匹配位置前后不得为字母/数字），复用 domain/car-num 的匹配口径。

### F11｜P2｜src/components/nav/nav-search-box.tsx:41,64｜检索输入框与类型下拉 outline:none 移除焦点指示且无替代（键盘焦点不可见）

证据：
```tsx
<select id="search-type" style={{ …, outline: 'none' }}>
<input id="search-keyword" type="text" style={{ …, outline: 'none' }} … />
```
问题与触发路径：键盘用户 Tab 进入检索框/类型下拉时**没有任何可见焦点指示**（outline 被移除，无 :focus 替代样式），无法判断当前焦点位置；违反项目焦点环规则（2px #5d87c2 offset 2px）。继承（原内联 style 原样保留），但属功能性无障碍缺陷。
确定。
建议修法：移除 outline:none，或补 `:focus-visible { outline: 2px solid #5d87c2; outline-offset: 2px; }`（nav-bar-plugin.css）。

### F12｜P2｜系统性：大量可点击元素为无 href 的 <a>/纯 div/span，键盘完全不可达（无 tabindex/role/keydown）

证据与位置（均为 click-only 伪链接，Tab 无法聚焦、Enter 无法触发）：
- src/components/shared/section-header.tsx:53-67 —— 评论区/相关清单「折叠/展开」开关 `<a id={foldId}>` 无 href；
- src/components/shared/section-error-message.tsx:36-46 —— 「重试」`<a id={retryId}>` 无 href（仅 cursor:pointer）；
- src/components/top250/top250-tool-bar.tsx:93-116 —— 「含中字磁鏈/无字幕/重置」三个 `<a data-cnsub-value>` 无 href；
- src/components/nav/nav-search-box.tsx:83-98,99-113 —— 「识图」「检索」`<a>` 无 href（检索尚可经输入框 Enter 间接触发，识图无任何键盘路径）；
- src/components/nav/fold-category-toolbar.tsx:31-34 / fold-category-section-button.tsx:40-43 —— 折叠按钮 `<a>` 无 href；
- src/components/image-recognition/image-recognition-dialog.tsx:68 —— 「全部打开」`<a id="openAll">` 无 href；
- src/components/dialogs/new-video-dialog.tsx:84-90 —— 「刷新」`<a id="reLoad">` 无 href；
- src/components/misc/backup-action-cell.tsx:35-36 —— 云备份「删除/下载/导入」三个 `<a>` 无 href（删除为破坏性操作，键盘不可达）；
- src/components/subtitle/subtitle-action-cell.tsx:36 —— 字幕「预览/下载」`<a>` 无 href；
- src/components/misc/table-link-param.tsx:37 —— 记录表格番号/演员点击片段 `<a>` 无 href；
- src/components/misc/keyword-label.tsx:41,48 —— 关键词删除 `×` span 不可聚焦（link 变体整块是跳转链接，键盘用户无法删除）；
- src/components/misc/back-to-top-button.tsx:30 —— 回到顶部为 `<div title="回到顶部">`，无 role/tabindex；
- src/plugins/screenshot-plugin.tsx:120-124 + src/components/screen/screen-loading-placeholder.tsx:45 —— 缩略图容器 `<a class="tile-item screen-container">` 无 href，点击查看大图仅鼠标可达。
问题与触发路径：键盘/读屏用户无法折叠评论区、无法重试失败加载、无法切换中字过滤、无法打开识图/刷新/备份操作/删除关键词/查看大图等。这些是核心交互而非装饰。继承（archetype 同构），但属功能性无障碍缺陷，按豁免规则应报；集中列出以便一次性治理。
确定。
建议修法：统一治理——交互元素改 `<button type="button">`（表格单元格内可用 button 重置样式），或补 `role="button" tabindex="0"` + keydown(Enter/Space) 触发；折叠开关补 aria-expanded。可先在 shared/ 与高频入口（fold/retry/cnsub/检索）落地。

### F13｜P2｜src/plugins/nav-bar-plugin.tsx:151-166｜featureFlags.imageRecognitionPlugin 关闭时，站点原生「以图识图」按钮被克隆解绑后成为死按钮

证据：
```ts
const clonedEl: Node = searchImageEl.cloneNode(true);
searchImageEl.parentNode!.replaceChild(clonedEl, searchImageEl);   // 无条件剥离原有事件
$('#button-search-image').attr('data-tooltip', '以图识图');
if (featureFlags.imageRecognitionPlugin) {
    $('.search-image').on('click', …open…);                        // 仅 flag 开时重绑
}
```
问题与触发路径：flag 关闭路径下，克隆已把按钮原有事件解绑，又不重绑、也不隐藏 → 页面上保留一个可见但点击无反应的「以图识图」按钮。对比同文件 hookSearch:140-142 对 #search-img-btn 在 flag 关时执行 `.hide()`，处理不一致。
确定（代码路径）；按钮原生行为是否依赖被解绑的事件疑似需实测（若站点按钮本为 href 导航则克隆保留 href，影响减轻）。
建议修法：flag 关闭时与 hookSearch 一致——隐藏该按钮，或不执行克隆（保留站点原生行为）。

---

## P3（26 条）

### F14｜P3｜src/plugins/hit-show-plugin.tsx:84-85 + src/components/hit-show/hit-show-tool-bar.tsx:41｜period 缺省时拉取日榜但工具栏无高亮

证据：`const period = new URLSearchParams(…).get('period'); this.toolBar(period);` 而抓取用 `period ?? 'daily'`；组件高亮判定 `period === 'daily'`。
问题与触发路径：直接访问 `/…?handlePlayback=1`（无 period）→ 内容为日榜，但日/周/月三个按钮均无 is-info，状态与内容不一致。继承。确定。
建议修法：`this.toolBar(period ?? 'daily')`，高亮与数据源共用同一归一值。

### F15｜P3｜src/plugins/fold-category-plugin.tsx:174｜`if (!tagsEl)` 对 jQuery 对象恒假，空守卫无效

证据：`tagsEl = $('section > div > div.box'); … if (!tagsEl) { return; }`。
问题与触发路径：jQuery 对象永远 truthy，应判 `!tagsEl.length`。当前空集上 hide()/show() 为 no-op 未造成可见故障，但守卫形同虚设，后续若在其后追加逻辑会踩空。继承（archetype L4341 同）。确定（代码事实）。
建议修法：改 `if (!tagsEl.length) return;`。

### F16｜P3｜src/plugins/fold-category-plugin.tsx:73｜advanced_search 排除守卫随站点路由更名失效

证据：`if (!currentHref.includes('advanced_search')) { … }`。
问题与触发路径：站点现行高级检索路径为 `/search_advanced`（doc/69、site-structure §9），不含子串 `advanced_search` → 守卫恒真，插件在高级检索结果页（isListPage 由 .movie-list 命中）也会执行，违背「非高级搜索」的声明意图。实际影响小（无 #tags 时 createFoldBtn 提前返回）。确定（守卫失效）；影响程度疑似需实测。
建议修法：守卫改为同时排除 `/search_advanced`（或复用 page-context 的页面类型判定）。

### F17｜P3｜src/plugins/nav-bar-plugin.tsx:60,127｜`includes('/search')` 子串匹配把 /search_advanced 也当作检索结果页

证据：`if (window.location.href.includes('/search')) { …回填… }` 与点击分支 `if (window.location.href.includes('/search')) { window.location.href = … } else { window.open(…, '_blank') }`。
问题与触发路径：在高级检索页/增强榜单页（/search_advanced?handleTop=1 等）使用导航检索 → 走「当前页替换」分支而非新开标签，丢失榜单/检索上下文；其他页面则新开标签——行为不一致。继承（原脚本同样子串匹配）。确定。
建议修法：用 `new URL(href).pathname === '/search'`（或精确前缀 + 边界）判定。

### F18｜P3｜src/plugins/nav-bar-plugin.tsx:59｜window resize 监听未纳入 destroy 释放

证据：`$(window).resize(this.toggleOtherNavItem);`，插件无 destroy 覆写。
问题与触发路径：beforeunload → destroyAll 不会解绑该监听。MPA 下随页面卸载消亡、无累积（每次整页加载仅绑一次），实际影响极小；但与项目「资源密集型插件用 TaskSupervisor 管理」的约定不一致。确定（事实）；影响可忽略。
建议修法：命名空间化 `resize.jhsNav` 并在 destroy() 中 off，或交 TaskSupervisor 管理。

### F19｜P3｜src/plugins/mod-my-list-open-way-plugin.ts:74-86｜空列表 lis[0] 无守卫 + id 参数缺失时生成 /lists/null 死链

证据：
```ts
if (isListsPage && page < 2) { (lis[0] as HTMLElement).style.display = 'none'; }
…
const id = new URL(a.href).searchParams.get('id');
a.href = `/lists/${id}`;
```
问题与触发路径：① `#lists > ul` 存在但无子元素时 `lis[0]` 为 undefined → TypeError（handle 抛出，后续链接改写全部中断）；② 任一清单链接缺 id 参数（站点改版/已是 RESTful 链接）→ href 变 `/lists/null` 死链。继承（原脚本同构）。疑似需实测（取决于站点标记）。
建议修法：`if (lis.length === 0) return;`；`if (id) a.href = …` 否则保留原 href。

### F20｜P3｜src/plugins/screenshot-plugin.tsx:65-68,112｜URL 清洗用 indexOf('https://') 截取与 replace('.th','') 首次出现替换，边界易误伤

证据：`imgUrl = imgUrl.substring(httpsIndex);` 与 `return String(imgUrl).replace('.th', '');`。
问题与触发路径：`.th` 若出现在路径其他位置（如 `…/theme/…`、`x.thumbs/…`）会被误删导致 404；非 https 开头但内嵌 https:// 的怪值会被截成错误 URL。低概率边界。确定（逻辑）；触发疑似需实测。
建议修法：用 `new URL()` 规范化协议；`.th.jpg` 后缀用锚定正则 `/\.th(?=\.jpg$)/` 或 endsWith 判定替换。

### F21｜P3｜src/components/screen/screen-shot-fallback.tsx:44｜「前往确认」href 未 encodeURIComponent(carNum)，与点击处理器口径不一致

证据：组件 `href={`https://javstore.net/search?q=${carNum}`}`；插件处理器（screenshot-plugin.tsx:151）`window.open(…encodeURIComponent(carNum)…)`.
问题与触发路径：左键点击被处理器拦截（编码正确），但中键/右键新标签打开走原始 href——carNum 含 `&`/`#`/空格时查询串被截断。低概率（番号多为字母数字连字符）。确定（不一致）。
建议修法：href 同样 encodeURIComponent。

### F22｜P3｜src/plugins/translate-plugin.tsx:49-53｜标题选择器兜底 $('h3') 可能翻译/注入到无关元素

证据：`let $titleElement = $('.origin-title'); if (!length) $('.current-title'); if (!length) $('h3');`。
问题与触发路径：详情页/FC2 弹窗（fc2-plugin.tsx:240、fc2-detail.tsx:102 外部调用）若不存在前两类标题节点，全文档第一个 h3（可能是区块标题）被当作影片标题翻译，并在其后注入 .translated-title。疑似需实测（取决于弹窗 DOM）。
建议修法：兜底限定在调用上下文容器内查找，或找不到标题时静默返回（不 show.error 打扰）。

### F23｜P3｜src/components/review/review-item.tsx:53,113,161-163｜safeReviewNodes 保留 <p> 导致 p 嵌套 p，浏览器解析重排结构

证据：`SAFE_INLINE_TAGS` 含 P；`<p className="review-content">{safeReviewNodes(content)}</p>`。
问题与触发路径：API 正文含 `<p>` 时输出 `<p class="review-content"><p>…</p></p>`——HTML 非法嵌套，浏览器自动闭合外层 p，正文被拆成兄弟段落，review-content 的样式/间距只作用于空壳。疑似需实测（取决于正文是否含 p 标签）。
建议修法：白名单中的 P 降级为 span（保留 class/style），或在注入前把外层改为 div。

### F24｜P3｜src/plugins/image-recognition-plugin.tsx:126-134,171-177｜Imgur 上传期间无 loading 反馈，isUploading 守卫静默吞点击

证据：`async searchByImage(…) { if (this.isUploading) return; … }`；handle-btn 点击后无禁用/文案变化；选图自动搜索同样无指示。
问题与触发路径：大图上传数秒内界面无任何变化，用户重复点击「搜索图片」被守卫静默返回（看似按钮坏了）；上传中点击还会短暂渲染「图片尚未获得公网 URL，请重试搜索」误导提示。继承。确定（体验缺口）。
建议修法：上传期间 handle-btn 置 disabled + 文案「上传中…」，完成/失败恢复；守卫命中时给出 toast 而非静默。

### F25｜P3｜src/plugins/modal-list-disabler-plugin.ts:107｜取 label 中第一个 (数字) 作为清单编号，名称含括号数字时误判

证据：`const match = span.innerHTML.match(/\((\d+)\)/);`。
问题与触发路径：清单名本身含 `(2024)` 等字样且出现在计数 `(501)` 之前 → 匹配到 2024 ≠ 501 → 目标清单漏禁用（功能静默失效）。继承。低概率边界。
建议修法：取最后一个 `(\d+)` 匹配（计数在尾部），或匹配 `（?\(501\)\s*$` 锚定尾部。

### F26｜P3｜src/components/dialogs/cdn-select-dialog.tsx:70｜sources[currentIndex].name 无越界/空数组守卫

证据：`请选择头像数据源 (当前: {sources[currentIndex].name}):`。
问题与触发路径：currentIndex 为 -1/越界或 sources 为空时 jsxToString 渲染期 TypeError → 弹窗内容生成失败（调用方 layer.open 拿到异常）。边界加固项；正常调用路径（getCurrentCdnSource）下不触发。疑似。
建议修法：`sources[currentIndex]?.name ?? '未知'`。

### F27｜P3｜src/components/related/related-item.tsx:71-92 + src/components/review/review-item.tsx:147-157｜绝对定位角标在窄屏/长文本下与正文重叠

证据：`position:absolute; top:5px; right:10px`（#序号）与 `bottom:5px; right:10px`（创建时间）；正文 `wordBreak:break-word` 无右侧留白。
问题与触发路径：移动端窄容器下清单名/评论首行换行延伸至右上角标区域，文字叠压；底部创建时间与末行正文同理。继承布局。疑似需实测。
建议修法：正文 padding-right 预留角标宽度，或角标改为流式布局（flex 行内）。

### F28｜P3｜src/components/dialogs/login-dialog.tsx:42-96｜登录表单无 Enter 提交、无 autocomplete、仅 placeholder 无 label

证据：两个 input 仅 placeholder（「用户名 | 邮箱」「密码」），无 label/aria-label、无 autocomplete；无 form 包裹，openLoginDialog 也未绑 keypress。
问题与触发路径：密码框按 Enter 不提交（需 Tab 到按钮再 Enter）；密码管理器无法识别用户名/密码字段自动填充；读屏无正式名称。继承。确定（体验缺口）。
建议修法：补 aria-label + autocomplete="username"/"current-password"；输入框 keydown Enter 触发 #loginBtn.click()。

### F29｜P3｜src/components/dialogs/edit-actress-dialog.tsx:106,154,168,174,195,201 + edit-record-dialog.tsx:104,114,120,140,144 + new-video-dialog.tsx:67-83｜label 未与控件关联（无 for/htmlFor），下拉无名称

证据：`<label style={LABEL_STYLE}>头像链接:</label>` 后随 `<input id="edit-actress-avatar">`，label 无 htmlFor；paramActressType select 无 label/aria-label。
问题与触发路径：点击 label 不聚焦对应控件；读屏无法把名称与控件关联。对比 vlt-create-list-form.tsx:55-60 已用 htmlFor + 视觉隐藏 label 的正确做法。继承。确定。
建议修法：label 补 htmlFor（jsxToString 已支持 htmlFor→for，见 jsx-to-string.ts:197-199）；select 补 aria-label。

### F30｜P3｜src/components/nav/nav-search-box.tsx:71-110 + src/components/misc/jump-page-control.tsx:53-60｜移动端点击目标约 33-37px，低于 44px 基线

证据：导航按钮 `padding:'6px 16px'` + fontSize 14 → 约 33px 高；跳页按钮 `padding:'9px 8px'` + 14px → 约 35px。
问题与触发路径：移动端触摸误触率升高。继承内联样式。确定（尺寸事实）。
建议修法：移动端媒体查询下提升 padding/min-height 至 44px（桌面保持原样）。

### F31｜P3｜src/plugins/fold-category-plugin.tsx:111-125 + src/components/misc/highlight-button.tsx:31-37｜标签高亮 ★ 仅 hover 时存在，触摸/键盘用户不可发现、不可用

证据：hover-in 才 append HighlightButton，hover-out 即 remove；无 focus 等价路径。
问题与触发路径：移动端无 hover → 永远看不到 ★，标签高亮功能整体不可用；键盘用户同理。继承。确定。
建议修法：触摸设备改为长按/常驻小按钮，或 focusin 时同样注入 ★；至少在标签上提供可聚焦入口。

### F32｜P3｜src/plugins/top250-plugin.tsx:133-136｜空数据仅 toast「无数据」，列表区无持久空态

证据：`if (movies.length === 0) { show.error('无数据'); return; }`。
问题与触发路径：toast 消失后页面只剩空列表与工具栏，用户无法区分「无数据」「加载失败」「还在加载」。继承。确定（体验缺口）。
建议修法：movieListEl 渲染持久空态组件（可复用 Top250ErrorMessage 结构，文案「该分类暂无数据」）。

### F33｜P3｜src/components/dialogs/avatar-select-dialog.tsx:61-78｜头像选择仅图片 click，无键盘路径且 alt 为空

证据：`<img alt="" src={url} className="gfriends-selectable-img" …>`，选中逻辑在调用方 success 回调绑定 click。
问题与触发路径：键盘/读屏用户无法选择头像（img 不可聚焦、无名称）；网格无 role/aria。继承。确定。
建议修法：每项包一层 button（或 tabindex=0 + keydown），alt 用「头像候选 {index+1}」。

### F34｜P3｜src/components/shared/section-header.tsx:53-61｜折叠开关无 cursor:pointer（无 href 的 a 默认光标），点击 affordance 缺失

证据：anchor 内联 style 仅 marginLeft/color/textDecoration/display/alignItems，无 cursor。
问题与触发路径：鼠标悬停「折叠/展开」显示文本光标而非手型，可点击性不可发现（对比 section-error-message 的重试链接有 cursor:pointer）。继承（archetype L7365 同样无 cursor）。确定。
建议修法：补 cursor:pointer（与 F12 的 button 化一并处理）。

### F35｜P3｜src/components/nav/nav-other-dropdown.tsx:27-28｜「其它」下拉 navbar-link 无 href，Bulma is-hoverable 仅 hover 展开，键盘不可达

证据：`<a className="navbar-link">其它</a>` + `has-dropdown is-hoverable`。
问题与触发路径：键盘用户无法聚焦/展开「其它」菜单，反饍/ThePornDude 入口不可达；触摸设备依赖 Bulma 的 hover 模拟。继承。确定。
建议修法：navbar-link 补 href="#"（或 role=button+tabindex）+ focus/点击展开（is-active 切换），与站点原生下拉行为对齐。

### F36｜P3｜src/plugins/image-recognition-plugin.tsx:182-200｜GM_xmlhttpRequest 上传无 timeout，挂起请求可致 isUploading 永久锁死（理论）

证据：Promise 仅 onload/onerror，无 ontimeout/timeout 参数。
问题与触发路径：网络半开等极端情况下请求永不回调 → isUploading 恒 true → 后续所有搜索被守卫静默拒绝，需刷新页面。极低概率理论问题，标注备查。
建议修法：加 timeout + ontimeout reject（复用项目 httpTimeout 设置口径）。

### F37｜P3｜src/plugins/image-recognition-plugin.tsx:86-99,154-168｜拖拽投放不校验文件类型；dragleave 子元素闪烁

证据：drop 分支 `if (files?.[0]) this.handleImageFile(files[0]);` 无 type 检查（file input 有 accept="image/*" 但 drop 绕过）；dragover/dragleave 直接加/删 highlight。
问题与触发路径：拖入非图片文件 → readAsDataURL 得 data:text/plain → searchByImage 的 `^data:image\/\w+` 前缀剥离失败 → 把整段 dataURL 当 base64 上传 → Imgur 报错「图片上传失败」，用户得不到「请拖入图片」的明确指引。dragleave 在进入子元素时触发 → 高亮闪烁。确定（逻辑）；体验影响轻微。
建议修法：drop/paste 统一校验 `file.type.startsWith('image/')`，否则 toast 提示；dragleave 用 relatedTarget 包含判断或计数器防闪烁。

### F38｜P3｜src/plugins/image-recognition-plugin.tsx:142-151 + src/components/image-recognition/image-recognition-site-button.tsx:44｜跨域 window.open/target=_blank 未带 noopener（与项目其余口径不一致）

证据：`window.open(site.url.replace(…), '_blank')`（无第三参）；`<a … target="_blank">`（无 rel）。
问题与触发路径：Google/Yandex 获得 window.opener 引用（反向 tabnabbing 面；目标为可信大站，实际风险低）。项目其余外链普遍 `noopener,noreferrer`（nav-bar-plugin.tsx:130、screenshot-plugin.tsx:151 等），此处不一致。确定（事实）。
建议修法：window.open 补 'noopener,noreferrer'；站点按钮补 rel="noopener noreferrer"。

### F39｜P3｜src/components/log/diagnostics-table.tsx:103,112,196,232｜#94a3b8 浅灰用于信息性文本（「全部」/行号），浅底对比度不足

证据：`<span style={{ color: '#94a3b8', fontSize: '11px' }}>全部</span>`（空声明语义=所有页面/站点）、行号列 `color:'#94a3b8'`。
问题与触发路径：#94a3b8 在白/浅灰底对比度约 2.6-2.9:1，11px 小字远低于 4.5:1；「全部」是承载语义的信息性文本而非纯占位（占位「-」可豁免）。新代码（诊断面板为升级新增），按设计规则浅底信息性文本应 #475569。确定（对比度事实）。
建议修法：「全部」与行号改 #475569（或令牌化语义灰）；纯占位「-」可保留浅色。

---

## 维度覆盖与「无发现」声明

UI/UX 维度：
- hover/focus/active/disabled/loading 缺失：F11、F24、F34（hover 态本身：jhs-toolbar-menu-btn 有 :hover/:active，common-toolbar.css:37/43，无发现）
- 移动端点击目标 <44px：F30
- 仅图标控件无可访问名：F33（alt 空）；back-to-top 有 title（弱名称，并入 F12 治理）——其余图标控件（识图/刷新/检索）均有文本或 title，无独立发现
- label 关联缺失：F28、F29
- 弹窗 ESC/焦点管理：ESC 由全局 setupLayerWrapper 统一处理（docs/04 doc/84-87），指定文件内无独立缺陷——**无发现**（焦点陷阱缺失属 layer 全局基础设施，不在指定文件范围）
- 破坏性操作无确认：指定文件内无法核实调用方确认链路（backup-action-cell 删除/keyword-label 删除的确认在 setting-plugin/vlt 调用方，超出范围）——**无发现**（范围内证据不足，不臆断）
- 仅颜色表达状态：preload-status-badge（色+文案）、diagnostics-table（图标+文案+色）、status-tag-html（色+文案）、vlt-toast-content（异形图标+色）均双手段——**无发现**
- 文本溢出：F27；diagnostics-table 错误列有 ellipsis+title 全文（209-230）——该处无发现
- 按钮层级混乱：**无发现**（范围内按钮层级基本沿用 Bulma/原站语义）
- cursor affordance 缺失：F34
- toast 滥用：F32（空态仅 toast）；其余 show.error 均为合理错误提示——无独立发现
- 空态/错误态缺失：F9（破图无回退）、F32；hit-show 重试耗尽仅 clog.error 无用户可见错误态属继承移植保留（archetype 同构，非功能缺陷）——按豁免不报
- 键盘不可达：F12、F31、F33、F35
- 隐藏交互可发现性：F31（hover-only ★）、F35（hover-only 下拉）

隐式 bug 维度：
- 监听器/Observer/定时器未释放：F18（resize）；modal-list-disabler 的 Observer 有 supervisor.abort（destroy 完备）——该处无发现；hit-show loadScore 的 setTimeout 轮询为继承刻意控制流且自终止（元素缺失即 return）——按豁免不报
- 异步竞态/过期闭包：F8（取消后回写）；top250 cnsub 与首载竞态被 loading 蒙层阻断——无发现；loadScore 双循环并发由 appendScoreHtml 空检查兜底，仅重复请求无可见错误——不报
- 错误吞掉：translate-plugin.tsx:71-73 空 catch 为番号提取的有意降级、review-item parseInlineStyle catch 返回 undefined 为设计兜底——**无恶意吞错发现**
- null/undefined DOM 访问：F19、F26；screenshot/review 的 jQuery 空集操作均 no-op 安全——无其他发现
- jQuery 对象与 DOM 元素混用：F15（truthiness）；其余 this 标注/包装一致——无其他发现
- off-by-one/比较符：F3（页码状态机）；hit-show-score 星级边界（NaN/>5）依赖 API 良构，理论问题不报
- floating Promise：范围内 fire-and-forget（.then()）均为继承控制流且内部有 catch——**无发现**
- 缓存失效缺口：F9、F10（错误结果入缓存）
- BroadcastChannel/GM 监听泄漏：指定文件未注册 BC/GM 值监听——**无发现**
- MutationObserver 递归：modal-list-disabler 仅 childList+subtree，disabled 属性写入不触发自身；与 ListPanel sync 的克隆链路收敛——**无发现**
- 锁释放路径：指定文件无锁原语——**无发现**
- 边界值（空数组/0/NaN）：F19、F26；reviewCount=0/getSetting falsy 回退依赖设置选项域（20/50/100），理论不报
- show.error 直传 Error 对象：全部调用点均为字符串（top250:297、image-recognition:208 等已用 instanceof 归一）——**无发现**
- 散落 9999 z-index 字面量：全量 grep 为空——**无发现**
- 新增字号/渐变/backdrop-filter/单边彩描边违规：范围内新增组件（diagnostics-table 等）字号 11/12/13/14 合规；渐变分隔线为继承移植；diagnostics th 2px 底边为中性分隔线非彩色装饰描边——**无发现**

## 交叉验证引用（非审计对象，仅证据）

- archetype/jhs.user.js：L4320-4360（fold 重复 ID/死守卫）、L7365-7462（review 头/加载更多）、L10887-10915（related 加载更多）、L5024-5032（hookOldSearch 原貌）、L10267（帮助四区块原文）、L4580/4725（movie-list 容器）
- docs/69-top250-host-route.md（/advanced_search 404 实测、/search_advanced 现行路由）
- docs/javdb-site-structure.md §9（FC2 导航链接 404 记录）
- docs/04-upgrade-and-cleanup.md（doc/89/90 帮助文案精简、doc/96 115 区块删除——有意行为）
- CHANGELOG.md v1.49.6（Top250 路径修正，热播未修）
- src/core/jsx-to-string.ts（escapeAttr/sanitizeUrl/htmlFor 支持）、src/core/loading.ts（全屏蒙层）、src/core/storage-manager.ts:288-309（getSetting 数字归一）、src/core/toast.ts:138（failWithToast 抛错）、src/plugins/setting/setting-form-load.ts:197（reviewCount 字符串存储）、src/plugins/video-lists-tag/vlt-create-list-ui.tsx:91 / server/vlt-create-confirm.ts:304（aria-expanded 更新）、src/constants/api.ts:199-227（fetchMovieDetail）、src/constants/top250.ts（承载常量）

---

## 已读文件清单（79 个，全文 Read）

### 插件（11）
1. src/plugins/top250-plugin.tsx（303 行）
2. src/plugins/hit-show-plugin.tsx（203 行）
3. src/plugins/related-plugin.tsx（199 行）
4. src/plugins/review-plugin.tsx（221 行）
5. src/plugins/nav-bar-plugin.tsx（199 行）
6. src/plugins/fold-category-plugin.tsx（197 行）
7. src/plugins/image-recognition-plugin.tsx（232 行）
8. src/plugins/screenshot-plugin.tsx（154 行）
9. src/plugins/translate-plugin.tsx（105 行）
10. src/plugins/mod-my-list-open-way-plugin.ts（89 行）
11. src/plugins/modal-list-disabler-plugin.ts（133 行）

### components/top250（5）
12. src/components/top250/top250-error-message.tsx
13. src/components/top250/top250-nav-link.tsx
14. src/components/top250/top250-pagination.tsx
15. src/components/top250/top250-tool-bar.tsx
16. src/components/top250/top250-year-button.tsx

### components/hit-show（3）
17. src/components/hit-show/hit-show-movie-item.tsx
18. src/components/hit-show/hit-show-score.tsx
19. src/components/hit-show/hit-show-tool-bar.tsx

### components/related（1）
20. src/components/related/related-item.tsx

### components/review（3）
21. src/components/review/review-item.tsx
22. src/components/review/review-link-content.tsx
23. src/components/review/review-star-icon.tsx

### components/nav（4）
24. src/components/nav/fold-category-section-button.tsx
25. src/components/nav/fold-category-toolbar.tsx
26. src/components/nav/nav-other-dropdown.tsx
27. src/components/nav/nav-search-box.tsx

### components/image-recognition（3）
28. src/components/image-recognition/image-recognition-dialog.tsx
29. src/components/image-recognition/image-recognition-hint.tsx
30. src/components/image-recognition/image-recognition-site-button.tsx

### components/screen（4）
31. src/components/screen/screen-loading-placeholder.tsx
32. src/components/screen/screen-reloading.tsx
33. src/components/screen/screen-shot-fallback.tsx
34. src/components/screen/screen-shot-image.tsx

### components/dialogs（8）
35. src/components/dialogs/avatar-select-dialog.tsx
36. src/components/dialogs/backup-file-dialog.tsx
37. src/components/dialogs/cdn-select-dialog.tsx
38. src/components/dialogs/edit-actress-dialog.tsx
39. src/components/dialogs/edit-record-dialog.tsx
40. src/components/dialogs/help-dialog.tsx
41. src/components/dialogs/login-dialog.tsx
42. src/components/dialogs/new-video-dialog.tsx

### components/misc（18）
43. src/components/misc/back-to-top-button.tsx
44. src/components/misc/backup-action-cell.tsx
45. src/components/misc/confirm-warn.tsx
46. src/components/misc/highlight-button.tsx
47. src/components/misc/javdb-icon.tsx
48. src/components/misc/jump-page-control.tsx
49. src/components/misc/keyword-label.tsx
50. src/components/misc/new-video-dialog-title.tsx
51. src/components/misc/page-count-table.tsx
52. src/components/misc/preload-cache-stats-text.tsx
53. src/components/misc/preload-status-badge.tsx
54. src/components/misc/scroll-top-icon.tsx
55. src/components/misc/status-tag-html.tsx
56. src/components/misc/style-block.tsx
57. src/components/misc/table-link-param.tsx
58. src/components/misc/translated-title.tsx
59. src/components/misc/vlt-create-list-form.tsx
60. src/components/misc/vlt-toast-content.tsx

### components/log（4）
61. src/components/log/diagnostics-table.tsx
62. src/components/log/diagnostics-wrapper.tsx
63. src/components/log/log-colored.tsx
64. src/components/log/logger-log-entry.tsx

### components/shared（7）
65. src/components/shared/colored-text-cell.tsx
66. src/components/shared/section-containers.tsx
67. src/components/shared/section-end-message.tsx
68. src/components/shared/section-error-message.tsx
69. src/components/shared/section-header.tsx
70. src/components/shared/section-load-more.tsx
71. src/components/shared/section-status-message.tsx

### components/subtitle（4）
72. src/components/subtitle/subtitle-action-cell.tsx
73. src/components/subtitle/subtitle-line.tsx
74. src/components/subtitle/subtitle-preview-dialog.tsx
75. src/components/subtitle/subtitle-table-dialog.tsx

### components/image-preview（1）
76. src/components/image-preview/temporary-image-container.tsx

### components/movie（3）
77. src/components/movie/movie-error.tsx
78. src/components/movie/movie-list-wrapper.tsx
79. src/components/movie/ranking-containers.tsx

（全文读完，无遗漏、无抽样。）

---

### A.13 — G13 完整报告

# G13 全量深度审查报告 — 样式 / 常量 / 类型（62 文件）

> 审计范围：`src/styles/` 全部 47 个 CSS、`src/constants/` 全部 7 文件、`src/types/` 全部 8 文件，共 62 文件 7112 行，全部用 Read 逐文件全文读完（清单见文末）。
> 只读审计，未修改仓库内任何文件。本文件是唯一写入产物。
> 佐证性 grep/read 仅用于消费方交叉验证（main.tsx、style-injector.ts、toast.ts、若干插件/组件），不计入已读清单。
> 宿主基线参考 `docs/javdb-site-style.md`。
> 对比度按 WCAG 相对亮度公式计算（sRGB 线性化），数值保留两位小数；白底正文阈值 4.5:1、大字（≥24px 或 ≥18.66px bold）3:1、非文本 UI 组件 3:1。
> 豁免已执行：7 个移植保真冻结文件（page-sort / list-waterfall / image-recognition / magnet-hub / list-reading-status / video-lists-tag / status-tag-filter-plugin）只读不报；已登记债务（字面色值、灰阶近重复、固定宽度、存量字号阶与圆角阶、backdrop-filter 两处例外、help-content 4px / side-menu-item.active 3px / logger borderLeft 单边描边、emoji 侧栏图标）不报；平台回退字体不报；accessibility.css 既有 reduced-motion 策略不重复报告（仅报其载体清单缺口）。
> 严重度：P1=功能 bug 或严重影响使用；P2=明显体验缺陷或潜在 bug；P3=轻微改进。每条标注「确定」或「疑似需实测」。

## 总计

- **P1：0 条（无发现）**
- **P2：27 条**
- **P3：49 条**
- 合计 76 条。

---

## 一、P2 发现（27 条）

### P2-01 MissAV 瀑布流「加载中」黑字暗底，状态文本不可见
- 文件:行号：`src/styles/missav-auto-page/missav-auto-page.css:13-16`
- 证据：`.jhs-map-loader.jhs-map-loading { color: #000; cursor: default; }`；消费方 `src/plugins/missav-auto-page/map-fetch.ts:51` `plugin.setLoader('jhs-map-loading', '加载中...')`。
- 问题与触发路径：MissAV 恒为暗色宿主（本项目 `filter-chip-base.css:17-18` 注释自证「missav 是 Tailwind nord 暗色主题」，页面底色约 #111827–#2e3440）。#000 对 #111827 对比度 ≈1.05:1、对 #2e3440 ≈1.68:1，「加载中...」文本实际不可见。新插件（doc/220）从 JavDB 亮底 auto-page 照搬了 `color:#000`。每次瀑布流翻页加载均触发。**确定**。
- 建议修法：loading 态改亮色（如 nord4 `#d8dee9`，对 #2e3440 ≈9.3:1），与同文件 load-all 按钮的 Nord 用色一致。

### P2-02 JavDB 暗色主题下瀑布流「加载中」黑字不可见
- 文件:行号：`src/styles/auto-page-plugin.css:7-9`
- 证据：`.jhs-scroll.waterfall-loading { color: #000; }`
- 问题与触发路径：JavDB `:root[data-theme=dark]` 时 body 背景 #0a0a0a（docs/javdb-site-style.md §3.4），黑字对比度 ≈1.05:1。亮色主题正常。移植遗留（该文件不在冻结清单）。**确定**（暗色路径）。
- 建议修法：补 `:root[data-theme='dark'] .jhs-scroll.waterfall-loading { color: #f5f5f5; }`；若判定属零偏差冻结范围则登记裁决。

### P2-03 瀑布流错误 / 没有更多状态文本对比度不足（亮底）
- 文件:行号：`src/styles/auto-page-plugin.css:11-18`
- 证据：`.waterfall-error { color: #f44336; }`、`.waterfall-no-more { color: #4caf50; }`，字号 14px（`.jhs-scroll`）。
- 问题与触发路径：白底 #f44336 = **3.68:1**、#4caf50 = **2.78:1**，均 <4.5。加载失败重试提示与「没有更多」终态是用户决策依据。任务基线要求危险文字浅底 #dc2626 级（4.83）。**确定**（计算值）。
- 建议修法：error → `#dc2626`；no-more → `#157347`（白底 ≈5.0）或 `#198754`（4.53）。

### P2-04 MissAV「点击加载下一页」暗底对比度不足，hover 反向加深几乎不可见
- 文件:行号：`src/styles/missav-auto-page/missav-auto-page.css:29-38`
- 证据：`.jhs-map-click { color: #1976d2; }`，`:hover { color: #0d47a1; }`
- 问题与触发路径：暗底（#111827）上 #1976d2 = **3.85:1**（<4.5），hover #0d47a1 = **2.06:1**——暗色宿主上 hover 应提亮却照搬亮底「加深」逻辑，主操作入口 hover 后几乎消失。**确定**（计算值，按 #111827；#2e3440 底更差）。
- 建议修法：默认 nord frost `#81a1c1`（暗底 ≈6.6），hover `#d8dee9`。

### P2-05 主色令牌 #5d87c2 承载白字系统性不达标（3.67:1）
- 文件:行号：`src/styles/design-tokens.css:7`；消费点 `src/styles/auto-page-plugin.css:60-79`（is-docked 加载全部，12px 白字）、`src/styles/setting-plugin.css:316-318`（.jhs-btn--primary）、`src/styles/missav-status-filter/missav-status-filter.css:137-143`（active 芯片）、`src/styles/setting-plugin.css:675-679`（seg 激活渐变 #5d87c2→#4a90d9，白字 3.67→**3.34**）
- 证据：`--jhs-color-primary: #5d87c2;` + 各处 `color: #fff` / `var(--jhs-color-bg)`。
- 问题与触发路径：白对 #5d87c2 = **3.67:1**、对 #4a90d9 = **3.34:1**，12–13px 文本全部 <4.5。主色作为焦点环/描边（非文本 3:1）合格，作为「白字实底」不合格。**确定**（计算值）。
- 建议修法：白字实底统一改用 `--jhs-color-primary-hover #4a73b0`（白字 4.80:1，site-tag-filter.css 已验证此配法达标）；主色保留给描边/焦点环/浅底文字以外的场景。

### P2-06 设置统一按钮系统 jhs-btn 全部实语义色白字不达标（最低 1.82:1）
- 文件:行号：`src/styles/setting-plugin.css:316-342`（success/danger/pink/mint/neutral/muted）、`347-351`（danger-ghost 默认态）
- 证据：`.jhs-btn { color:#fff }` + `--success:#22c55e / --danger:#ef4444 / --pink:#d25a88 / --mint:#85d0a3 / --neutral:#b2bec0 / --muted:#448cc2`；`--danger-ghost { background:#fff; color:#ef4444 }`。
- 问题与触发路径：白字对比度 success **2.28**、danger **3.76**、pink **3.78**、mint **1.82**、neutral **1.90**、muted **3.63**；danger-ghost 红字白底 **3.76**（hover 态 #b91c1c on #fee2e2 = 5.29 反而达标）。设置面板/缓存卡片全部动作按钮标签可读性差，mint/neutral 几乎不可读。doc/248 新收敛代码。**确定**（计算值）。
- 建议修法：实心背景整体加深至白字 ≥4.5（如 success→#15803d 级、danger→#dc2626、muted→#2f6ea0）；mint/neutral 浅底改深色文字（#1a1a1a）；danger-ghost 文字→#dc2626。

### P2-07 帮助提示图标白色字形在浅灰底上几乎不可见（1.48–1.61:1）
- 文件:行号：`src/styles/setting-plugin.css:26-38`（.tooltip-icon）、`151-165`（.jhs-tip-icon）
- 证据：`.tooltip-icon { background-color:#ccc; color:white; font-size:12px }`；`.jhs-tip-icon { background:#cbd5e1; color:#fff; font-size:10px }`
- 问题与触发路径：白对 #ccc = **1.61:1**、白对 #cbd5e1 = **1.48:1**。「?」图标是 tooltip 的唯一可见入口，字形不可辨等于功能入口隐藏。doc/55 收敛后的新实现。**确定**（计算值）。
- 建议修法：深底白字（#64748b 底，白字 ≈4.8）或浅底深字（#475569 字形）。

### P2-08 语义色令牌直接用作白底文本色，操作同步状态行全部不达标
- 文件:行号：`src/styles/setting-plugin.css:874-888`；令牌 `src/styles/design-tokens.css:12-15`
- 证据：`.op-sync-row--pending .op-sync-site { color: var(--jhs-color-warning) }`（#d7a80c）、`--running → --jhs-color-info`（#25b1dc）、`--success → --jhs-color-success`（#64bb69）。
- 问题与触发路径：13px 文本白底对比度 warning **2.21**、info **2.50**、success **2.37**，均 <4.5（failed #de3333 = 4.54 勉强达标）。这些令牌按「徽标底色」设计，被复用为「文本色」后语义通道失效；注释声称「颜色+文案符号双重表态」，但颜色通道实际不可辨。**确定**（计算值）。
- 建议修法：为文本用途增设深色阶（warning→#946c00、info→#0e7490、success→#1f6b3b），或状态行改用「浅底+深字」徽标式。

### P2-09 预加载卡片徽标：5% 黑洗底把全部状态文字拉到 4.5 以下
- 文件:行号：`src/styles/preload-status-badge.css:23-80`
- 证据：`.jhs-preload-status { background-color: rgb(0,0,0,0.05); font-size:11px }`；`.jhs-ps-name{color:#9b9b9b}`、`queued #8a8a8a`、`requesting #d97706`、`success #198754`、`failed #dc2626`。
- 问题与触发路径：白卡上洗底合成 ≈#f2f2f2，11px 文本对比度 name **2.48**、queued **3.08**、requesting **2.85**、success **4.05**、failed **4.31**——连 #dc2626 都被洗底拉下 4.5。徽标是列表页预加载状态的唯一常驻指示。**确定**（计算值）。
- 建议修法：去掉洗底（纯白底）或文字色整体加深一档（failed→#b91c1c 等）；站点名 →#6c757d。

### P2-10 预加载筛选芯片激活态白字不达标（queued 3.45 / requesting 3.19）
- 文件:行号：`src/styles/preload-status-badge.css:123-133`
- 证据：`.preload-filter-chip.active[data-value='queued'] { background:#8a8a8a; color:#fff }`、`requesting { background:#d97706; color:#fff }`
- 问题与触发路径：12px semibold 白字对 #8a8a8a = **3.45**、对 #d97706 = **3.19**（success #198754 = 4.53、failed #dc2626 = 4.83 达标）。选中态芯片文字可读性差。**确定**（计算值）。
- 建议修法：queued 激活底 →#6b7280 级（白字 ≥4.6）、requesting →#b45309（白字 ≈4.5+）。

### P2-11 请求列表面板把「徽标底色」当「白底文本色」复用，状态列不达标
- 文件:行号：`src/styles/other-site/preload-queue-panel.css:13-19,220-234`
- 证据：`--jhs-pqp-queued:#8a8a8a; --jhs-pqp-requesting:#d97706; --jhs-pqp-cancelled:#9b9b9b;`，注释「与卡片徽标 .jhs-ps-* 保持一致」；`.jhs-pqp-st-* { color: var(...) }` 作用于白底面板。
- 问题与触发路径：12px semibold 白底对比度 queued **3.45**、requesting **3.19**、cancelled **2.78**（failed #dc2626 4.83 达标）。与 P2-09 同根源：同一组颜色在「洗底徽标」与「白底文本」两条路径都不达标。**确定**（计算值）。
- 建议修法：面板文本色独立加深（queued→#5f6b7a、requesting→#946c00、cancelled→#6c757d），徽标色另行处理。

### P2-12 侧栏按钮 / 筛选入口 / 面板按钮 hover 态文字对比度劣化至 3.15:1
- 文件:行号：`src/styles/list-page/lp-batch.css:118-122`；`src/styles/other-site/preload-queue-panel.css:54-58,164-168`
- 证据：`:hover { border-color: var(--jhs-color-primary); background-color: var(--jhs-color-primary-light); color: var(--jhs-color-primary); }`
- 问题与触发路径：#5d87c2 对 #e8eef6 = **3.15:1**（12px/11px semibold）。默认态 #6c757d 白底 4.69 达标，hover 反而跌破 AA——「悬停提亮」变成「悬停变糊」。注意 primary-hover #4a73b0 对 #e8eef6 也只有 4.11，仍不达标。**确定**（计算值）。
- 建议修法：hover 文字改更深主色（≈#38598c，对 #e8eef6 ≈6.0），或 hover 只变边框/底色、文字保持 #475569。

### P2-13 清单整理面板「停止 / 撤销」按钮文字不达标（undo 2.15:1）
- 文件:行号：`src/styles/list-reflow/list-reflow.css:267-285`
- 证据：`.jhs-reflow-panel__abort-btn { border-color:#f14668; color:#f14668 } :hover { background:#f14668; color:#fff }`；`__undo-btn` 同构用 `#ff9800`。
- 问题与触发路径：12px bold：#f14668 白底 **3.61**、白字 #f14668 底 **3.61**；#ff9800 白底 **2.15**、白字 #ff9800 底 **2.15**。停止/撤销是执行期关键操作，undo 标签几乎不可读。doc/202 新代码。**确定**（计算值）。
- 建议修法：abort → #dc2626 系（4.83）；undo → 深琥珀文字 #946c00（白底 ≈5.9）或深底白字。

### P2-14 详情页「已读」激活按钮白字对 #48c774 仅 2.16:1
- 文件:行号：`src/styles/rating-bar.css:117-121`
- 证据：`.jhs-read-btn.is-active { background:#48c774; border-color:#48c774; color:#fff }`（14px）。
- 问题与触发路径：白对 #48c774 = **2.16:1**。激活态是「已读」状态的唯一颜色表态（文字内容不变），对比度失效即状态难辨。fav #3273dc 4.55 / block #de3333 4.54 达标，read 独差。**确定**（计算值）。
- 建议修法：read 激活底 →#1f6b3b 级深绿（白字 ≥5），或浅绿底深字。

### P2-15 卡片个人评分徽标白字对渐变底 1.63–2.70:1
- 文件:行号：`src/styles/rating-display.css:14,25-32`
- 证据：`.jhs-user-rating { color:#fff; font-size:13px; font-weight:700 }`；`.is-placeholder { background: linear-gradient(145deg,#48c78e,#2fb972) }`；`.is-rated { background: linear-gradient(145deg,#ffc107,#f57c00) }`
- 问题与触发路径：白字对 #48c78e **2.13** / #2fb972 **2.53** / #ffc107 **1.63** / #f57c00 **2.70**。13–14px bold 评分数字在金色端几乎不可读；text-shadow 不计入 WCAG 对比度。列表卡片常驻元素。**确定**（计算值）。
- 建议修法：改深色文字（#1a1a1a 对金/绿底 ≥7）或深色实底白字；同时消除装饰渐变（见 P3-18）。

### P2-16 演员卡片三个动作图标对按钮底非文本对比度全部 <3:1（编辑 1.23）
- 文件:行号：`src/styles/new-video-plugin.css:98-153`
- 证据：`.card-btn { background: linear-gradient(145deg,#e0e0e0,#f7f7f7) }`；`.btn-check-actress svg path{fill:#4caf50}`、`.btn-edit-actress{fill:#ffc107}`、`.btn-delete-actress{fill:#f44336}`。
- 问题与触发路径：图标对 #e0e0e0 底：check **2.10**、edit **1.23**、delete **2.79**（非文本阈值 3:1）。编辑图标几乎隐形，三个功能按钮无法靠颜色/形状区分；hover 色（#388e3c 3.11 / #ffb300 1.36 / #d32f2f 3.77）中 edit 仍不达标。**确定**（计算值）。
- 建议修法：默认 fill 直接用深色阶（#388e3c / #b45309 / #d32f2f），edit 必须换深琥珀。

### P2-17 演员卡片角标白字对 #ff4757 仅 3.34:1
- 文件:行号：`src/styles/new-video-plugin.css:57-75`
- 证据：`.card-tag { background-color:#ff4757; color:white; font-size:14px; font-weight:bold }`
- 问题与触发路径：14px bold 未达大字阈值（需 ≥18.66px bold），白对 #ff4757 = **3.34:1** <4.5。新片角标文字可读性差。**确定**（计算值）。
- 建议修法：底色加深至 #d6304a 级（白字 ≥4.5）或深字浅底。

### P2-18 预览视频控制按钮激活态白字对 #1890ff 仅 3.24:1
- 文件:行号：`src/styles/preview-video-plugin.css:12-17`
- 证据：`.video-control-btn.active { background-color:#1890ff; color:white; font-weight:bold; border:2px solid #096dd9 }`（12px）。
- 问题与触发路径：白对 #1890ff = **3.24:1** <4.5。激活态文字（如「播放中」）难辨；边框色 #096dd9 白字反而有 5.0。**确定**（计算值）。
- 建议修法：激活底改用既有边框色 #096dd9。

### P2-19 外站按钮默认灰底白字 3.53:1
- 文件:行号：`src/styles/other-site-plugin.css:1-12`
- 证据：`.site-btn { color:white !important; background-color:#938585; }`
- 问题与触发路径：白对 #938585 = **3.53:1** <4.5。默认/未探测态是常驻状态（探测结果色经内联覆盖，另当别论）。**确定**（默认路径计算值）。
- 建议修法：默认底加深至 #6f6262 级（白字 ≥4.6）或默认态深字浅底。

### P2-20 标签高亮 ★ 按钮白字对绿/橙底 2.78 / 3.16:1
- 文件:行号：`src/styles/fold-category-plugin.css:6-28`
- 证据：`.highlight-btn { background-color:#4caf50; color:white; font-size:14px }`；`.highlighted .highlight-btn { background-color:#ff5722 }`
- 问题与触发路径：白对 #4caf50 = **2.78**、对 #ff5722 = **3.16**，均 <4.5。★ 字形是收藏高亮的操作入口。移植遗留（不在冻结清单）。**确定**（计算值）。
- 建议修法：深字形（#1a1a1a）或深底；若判定零偏差冻结则登记裁决。

### P2-21 帮助弹窗章节标题 #3498db 白底 3.15:1
- 文件:行号：`src/styles/help-dialog.css:13-18`
- 证据：`.help-section summary { font-size:18px; color:#3498db; cursor:pointer }`
- 问题与触发路径：18px 常规字重未达大字阈值（24px / 18.66px bold），白底 **3.15:1** <4.5。可点击章节标题是可读性重点。**确定**（计算值）。
- 建议修法：→#2471a8 级（白底 ≈5.3）。

### P2-22 日志控制台过滤按钮全状态文字不达标
- 文件:行号：`src/styles/logger.css:143-160,163-181`
- 证据：`.console-logger-filter { background:#ecf0f1; color:#7f8c8d; font-size:12px }`；`.active { background:#3498db; color:white }`；`.console-logger-scroll-to-bottom { background:#3498db; color:white } :hover{background:#2980b9}`。
- 问题与触发路径：默认 #7f8c8d 对 #ecf0f1 = **3.03**；激活白字对 #3498db = **3.15**；滚动按钮白字 3.15（hover #2980b9 = **4.29** 仍差）。12px 过滤标签是日志面板主操作。**确定**（计算值）。
- 建议修法：默认文字 →#5f6b7a（对 #ecf0f1 ≈4.9）；激活/滚动底 →#2471a8。

### P2-23 演员信息标签 #409eff 对 #ecf5ff 仅 2.53:1
- 文件:行号：`src/styles/actress-info-plugin.css:1-13`
- 证据：`.info-tag { background-color:#ecf5ff; color:#409eff; font-size:12px }`
- 问题与触发路径：Element-UI 亮蓝直接用作浅蓝底文字，**2.53:1** 严重不达标，信息标签内容难读。**确定**（计算值）。
- 建议修法：文字 →#0369a1 级（对 #ecf5ff ≈6.2）。

### P2-24 MissAV 筛选芯片激活态白字不达标（3.61–3.67）
- 文件:行号：`src/styles/missav-status-filter/missav-status-filter.css:137-151`
- 证据：`.missav-status-filter-chip.active, .missav-vlt-filter-chip.active { background: var(--jhs-color-primary); color:#fff }`；`.missav-saved-filter-chip.is-saved.active { background:#f14668; color:#fff }`
- 问题与触发路径：12px semibold 白字对 #5d87c2 = **3.67**、对 #f14668 = **3.61**。选中态是筛选生效的核心表态。同文件 no-status.active（#1a1a1a 对 #8fbcbb = 8.36）与排除态（#fecaca 对 22% 红洗底 ≈7.7）均达标，仅这两处激活色失败。**确定**（计算值）。
- 建议修法：与 P2-05 联动改 primary-hover；saved 激活底 →#dc2626（白字 4.83）或保留玫瑰红改深字。

### P2-25 标题翻译块强制浅底却不设文字色，暗色主题下浅字浅底不可读
- 文件:行号：`src/styles/translate-plugin.css:8-15`
- 证据：`.translated-title { background:#fbfcfd; border:1px solid #e2e8f0; font-size:14px }`（无 color 声明）。
- 问题与触发路径：JavDB 暗色主题（`:root[data-theme=dark]`）宿主文本为亮色（#f5f5f5 系，docs/javdb-site-style.md §3.4），翻译块继承亮字却自带近白底 → 对比度 ≈1.1:1，整块翻译不可读。该文件是「有意偏差」重写的新样式（文件头自述），重写时遗漏了 color 锁定。**确定**（级联推断；建议暗色实测确认继承色）。
- 建议修法：显式 `color: var(--jhs-color-text)`，并补 `:root[data-theme='dark']` 深底浅字变体。

### P2-26 卡片批量勾选框触控热区 20×20，粗指针下无放大
- 文件:行号：`src/styles/list-page/lp-batch.css:22-49`
- 证据：`.jhs-lp-batch-item { width:20px; height:20px }`；原生 checkbox 1×1 opacity 0，「标签即热区」= 20px 盒子；全文件无 `@media (pointer: coarse)`。
- 问题与触发路径：20px 低于 WCAG 2.2 AA 最小目标 24px，更远低于项目令牌 44px；同项目芯片在 coarse 下放到 32px（filter-chip-base.css:276-291），勾选框却无对应处理。触屏点卡片角落易误触打开视频。**确定**。
- 建议修法：coarse 下热区扩到 ≥32（视觉可保持 20，用透明 padding/::after 扩热区，参照 jhs-toggle::after 手法）。

### P2-27 详情页评分星为 <span>，键盘不可达（批量条已修、详情页未修）
- 文件:行号：`src/styles/list-page/lp-batch.css:188-208`（注释证据）+ `src/styles/rating-bar.css:40-65`
- 证据：lp-batch.css 注释「参照实现（rating-bar.css）里星是 <span>（无 UA 装饰）；本项目用 <button> 换取键盘可达」；rating-bar.css 的 `.jhs-star` 只有 cursor:pointer 与 :hover，无任何 focus 规则。
- 问题与触发路径：详情页快捷评分条的星星无按钮语义/tabindex → 键盘用户无法评分，全局 :focus-visible 也永不命中；批量操作条已改 button，详情页参照实现未同步。UI/UX 一致性缺陷。**确定**（注释+CSS 证据；DOM 属性建议实测复核）。
- 建议修法：详情页星与三态按钮同批量条改 <button>（属 TSX 改动，超出本审计文件范围，登记待办）。

---

## 二、P3 发现（49 条）

### P3-01 散落 z-index 字面量（5 处，令牌规则 §9.4）
- 文件:行号与证据：
  - `src/styles/javdb-site.css:4` `.navbar { z-index: 12345679 !important }`
  - `src/styles/common-toolbar.css:14` `.menu-box { z-index: 1000 }`
  - `src/styles/fold-category-plugin.css:22` `.highlight-btn { z-index: 999 }`
  - `src/styles/history-plugin.css:16` `.sub-btns-menu { z-index: 100 }`（值恰等于 --jhs-z-dropdown，应引 var）
  - `src/styles/setting-plugin.css:480` `.simple-setting { z-index: 10000 }`（高于 --jhs-z-page 9999，语义未登记）
- 问题与触发路径：均非令牌值。navbar 12345679 介于 page(9999) 与 layer(19891014) 之间，功能上有意（导航压住页面浮层）但未令牌化/未注释例外；其余为局部浮层，冲突风险低但违反「令牌才合法」。**确定**（规则违反；堆叠后果低风险）。
- 建议修法：引入 var(--jhs-z-*) 或为 navbar 增设登记令牌/例外注释；simple-setting 明确与 page 层的关系。

### P3-02 评分 Toast z-index:20000 字面量，低于 layer 弹窗基线
- 文件:行号：`src/styles/rating-display.css:70`
- 证据：`.jhs-rd-toast { z-index: 20000 }`
- 问题与触发路径：违反令牌规则；layer.js 弹窗 z-index 从 19891014 起递增，20000 远低于任何打开的 layer——若 toast 触发时有 layer 弹窗（如设置窗开着时后台评分完成），toast 被完全遮盖。常见路径（卡片直接评分）无弹窗，故降为 P3。**字面量确定；遮盖路径疑似需实测**。
- 建议修法：改 `var(--jhs-z-top)`（与 toast.ts 内联 zIndex 999999999 同层）。

### P3-03 宿主 tabs overflow-x:hidden 连带 overflow-y 计算为 auto，焦点环可能被裁
- 文件:行号：`src/styles/javdb-site.css:47-58`
- 证据：`.main-tabs, .tabs { overflow-x: hidden; flex-wrap: wrap; }`
- 问题与触发路径：CSS 规范中一轴 hidden 会使另一轴 visible 计算为 auto；tab 链接焦点环（outline-offset 2px）贴边时可能被裁或诱发意外滚动条。**疑似需实测**。
- 建议修法：改 `overflow: visible` 或给容器留 2px+ padding 补偿。

### P3-04 下拉菜单 overflow:hidden 裁剪首尾项焦点环
- 文件:行号：`src/styles/history-plugin.css:8-19`
- 证据：`.sub-btns-menu { overflow: hidden; border-radius: 4px; padding: 10px }`
- 问题与触发路径：菜单项 :focus-visible 环 offset 2px，首/尾项贴近容器边时环被裁（padding 10px 可缓解多数位置，贴边项仍可能裁）。**疑似需实测**（几何推断）。
- 建议修法：overflow: visible（圆角由子项承担）或确认 padding 足够。

### P3-05 侧栏项 display:flex 使 text-overflow:ellipsis 失效
- 文件:行号：`src/styles/setting-plugin.css:733-756`
- 证据：`.side-menu-item { display:flex; white-space:nowrap; overflow:hidden; text-overflow:ellipsis }`
- 问题与触发路径：ellipsis 只作用于块容器行内内容；flex 容器中文本成为匿名 flex item，超长标签被硬裁而无省略号。现有 9 个侧栏标签均短（140px 内），未触发。**疑似需实测**（长标签/翻译场景）。
- 建议修法：文本包一层 `<span style="min-width:0;overflow:hidden;text-overflow:ellipsis">`。

### P3-06 访问记录 tooltip nowrap + max-width 无溢出处理
- 文件:行号：`src/styles/visit-history-tooltip.css:16-17`
- 证据：`white-space: nowrap; max-width: 600px;`（无 overflow/text-overflow）
- 问题与触发路径：内容超 600px 时文字溢出背景盒外（背景只到 600px）。现有文案短，未触发。**疑似需实测**。
- 建议修法：允许换行（white-space: normal）或加 overflow:hidden + ellipsis。

### P3-07 a-* 药丸按钮两个 hover 态对比度 4.47，差 0.03 达标
- 文件:行号：`src/styles/a-normal-buttons.css:28-30,48-50`
- 证据：`.a-primary:hover { background:#bae6fd }`（文字 #0369a1）；`.a-danger:hover { background:#fecaca }`（文字 #b91c1c）。
- 问题与触发路径：计算值均 **4.47:1** <4.5（边界）。默认态 5.17 / 5.29 达标。**确定**（计算值，边界项）。
- 建议修法：hover 底再浅一档（如 #e0f2fe 保持）或文字加深一档。

### P3-08 a-* 药丸按钮族缺 :active 与 disabled 态
- 文件:行号：`src/styles/a-normal-buttons.css:1-80`（全文件）
- 证据：仅 :hover 规则；无 :active、[disabled]/.is-disabled。
- 问题与触发路径：作为动作按钮（jsxToString 渲染的 <a>/<button>）无按压反馈；若调用方置 disabled 属性，视觉无任何表态（违反「状态至少两种手段」）。**确定**（规则缺失；是否实际用到 disabled 需查调用方）。
- 建议修法：补 :active（亮度/位移）与 disabled（opacity+cursor）。

### P3-09 默认芯片描边对白纸底 1.27:1，轮廓几乎不可见
- 文件:行号：`src/styles/filter-chip-base.css:129`
- 证据：`border: 1.5px solid #dee2e6; background: var(--jhs-color-bg)`
- 问题与触发路径：#dee2e6 对 #fff = **1.27:1**（非文本阈值 3:1）。芯片识别靠文字与药丸形，边界感弱；激活/排除态有填色不受影响。**确定**（计算值；可用性影响轻）。
- 建议修法：默认描边 →#868e96 级（≈3.2:1）或接受现状登记。

### P3-10 触控目标 <44px 普查（多处，含无 coarse 放大的高频控件）
- 文件:行号与实测尺寸（估算=字号×行高+padding+border）：
  - `src/styles/common-toolbar.css:18-35` jhs-toolbar-menu-btn ≈30px；`:52-57` main-tab-btn 30px
  - `src/styles/layer-fix.css:21-29` layer 关闭钮 close1 **16×16**；`:40-50` close2 30×30（且悬在弹窗外 -28px）
  - `src/styles/fold-category-plugin.css:14-15` highlight-btn 24×24
  - `src/styles/logger.css:13-15` console-logger-toggle 40×30
  - `src/styles/other-site/preload-queue-panel.css:27,147` 入口/面板按钮 **24px**，无 coarse 放大
  - `src/styles/rating-bar.css:40-49` 星 ≈34×35；`:518-536` 组 toggle/reflow ≈21px（768px 媒体查询未覆盖）
  - `src/styles/list-reflow/list-reflow.css:126-142,241-259` 动作按钮 ≈30px，无 coarse
  - `src/styles/setting-plugin.css:274-293` jhs-btn 34px / compact ≈33px，无 coarse
  - `src/styles/preview-video-plugin.css:1-10` ≈30px
  - `src/styles/other-site-plugin.css:1-12` site-btn ≈34px
  - `src/styles/a-normal-buttons.css:10` ≈31px
  - `src/styles/filter-chip-base.css:119,288` 芯片 26px（coarse 32px）；`src/styles/missav-status-filter/missav-status-filter.css:94,262` 同
  - `src/styles/car-status-sync/missav-card-meta.css:125-140` 清单胶囊 ≈21px（可点链接），无 coarse
  - `src/styles/list-page/lp-batch.css:96-101` 侧栏按钮桌面 32px（移动 44 ✓）
- 问题与触发路径：项目令牌 --jhs-touch-target:44px；上述控件均低于 44。26/32px 芯片满足 WCAG 2.2 AA 最小 24px，属密集筛选行的合理权衡；**16px 关闭钮、21px 组按钮、24px 面板按钮低于 24px 最小线**，触屏误触率高。批量弹窗/清单面板/周推荐已做移动 44 放大，其余未跟进，标准不一。**确定**（尺寸计算）。
- 建议修法：优先把 <24px 的（close1、组 toggle、pqp 按钮、胶囊）用透明热区扩到 ≥24/44；其余按 coarse 媒体查询统一放大，或登记「密集行例外」。

### P3-11 返回顶部 hover 白图标对橙底 2.45:1（非文本 <3）
- 文件:行号：`src/styles/back-to-top-button.css:33-40`
- 证据：`:hover { background-color:#ff8400; color:#fff }`（svg fill currentcolor）。
- 问题与触发路径：白对 #ff8400 = **2.45:1** <3（图形对象阈值）。默认态 #e0e0e0 对深底达标，hover 反而变糊。#ff8400 是宿主导航强调色（子系统保真），但白图标配法不达标。**确定**（计算值）。
- 建议修法：hover 图标改深色（#1a1a1a 对 #ff8400 ≈8.6）或底加深。

### P3-12 焦点环 outline-offset:1px 违反「offset 2px」规则（2 处）
- 文件:行号：`src/styles/list-page/lp-batch.css:204-208`（.jhs-star:focus-visible）；`src/styles/setting-plugin.css:681-684`（.jhs-qs-seg-btn:focus-visible）
- 证据：`outline: 2px solid ...; outline-offset: 1px;`
- 问题与触发路径：设计规则焦点环 2px #5d87c2 offset 2px；两处新代码用 1px。**确定**（规则违反，视觉影响轻）。
- 建议修法：统一 offset 2px。

### P3-13 侧栏焦点环 offset:-2px 内缩（合理 workaround，登记例外）
- 文件:行号：`src/styles/setting-plugin.css:758-761`
- 证据：`.side-menu-item:focus-visible { outline-offset: -2px }`（配合 overflow:hidden）。
- 问题与触发路径：外环会被 overflow:hidden 裁掉，内缩是务实做法，但偏离 offset 2px 规则且无注释说明。**确定**（边界项）。
- 建议修法：补注释登记例外，或去 overflow 改 P3-05 方案后恢复外环。

### P3-14 新代码字号 off-scale（10px / 12.5px / 0.85rem）
- 文件:行号：
  - `src/styles/list-reflow/list-reflow.css:78,97,105`（num/count/flag 10px，doc/202 新代码）
  - `src/styles/rating-bar.css:430,581,600,608`（状态 pill / 组成员 num/count/flag 10px，doc/41 新代码）
  - `src/styles/setting-plugin.css:161`（jhs-tip-icon 10px，doc/55 收敛新代码）
  - `src/styles/setting-plugin.css:635`（subcard label **12.5px** 小数）
  - `src/styles/rating-display.css:68-71`（toast 0.85rem=13.6px、padding 0.5/0.9rem、bottom 2.5rem、radius 0.5rem）
- 问题与触发路径：规则「新增字号只 11/12/13/14/16px」。存量 10px 阶已登记，但上述文件是新代码/新收敛，不应再产 10px；12.5px 与 rem 小数完全 off-scale。**确定**（规则违反）。
- 建议修法：10→11px；12.5→12 或 13px；toast 改 13px + 令牌间距。

### P3-15 整理进度条填充对轨道 1.76:1（非文本 <3）
- 文件:行号：`src/styles/list-reflow/list-reflow.css:310-325`
- 证据：轨道 `background:#e2e8f0`，填充 `background:#48c774`。
- 问题与触发路径：#48c774 对 #e2e8f0 = **1.76:1**，进度填充与轨道难区分（有进度文本双通道，故 P3）。**确定**（计算值）。
- 建议修法：填充 →#1f6b3b 级深绿（对轨道 ≈4.6）或轨道加深。

### P3-16 整理进度 width 过渡 0.3s 超两档，且 reduced-motion 下位移动画残留
- 文件:行号：`src/styles/list-reflow/list-reflow.css:319-325`
- 证据：`transition: width 0.3s ease;`（注释论证了 width 过渡必要性，但时长/减动未处理）。
- 问题与触发路径：300ms 不在 150/250 两档；width 属位移，accessibility.css 收窄清单未含该载体，reduce 用户仍看 0.3s 宽度动画（策略「摘位移动效」缺口）。**确定**。
- 建议修法：250ms ease；并把该选择器加入 accessibility.css 收窄清单（reduce 时 width 立即到位）。

### P3-17 清单整理面板无暗色适配（同级新组件均有）
- 文件:行号：`src/styles/list-reflow/list-reflow.css:2-13`（全文件）
- 证据：`background:#fff` 硬编码，无 `:root[data-theme=dark]` 规则。
- 问题与触发路径：filter-chip-base / weekly-recommend / missav 系均做暗色适配，reflow 面板暗色主题下保持白底（自带深字可读，但风格突兀、与宿主暗色画布冲突）。**确定**（一致性缺陷，非可读性 bug）。
- 建议修法：补暗色变量组（面板底 #1a1a1a、边框 #333、文字 #f5f5f5 系）。

### P3-18 新代码装饰性渐变（3 处，违反「不新增装饰性渐变」）
- 文件:行号与证据：
  - `src/styles/rating-display.css:26,31` `linear-gradient(145deg,#48c78e,#2fb972)` / `(145deg,#ffc107,#f57c00)`（doc/29 升级新插件）
  - `src/styles/setting-plugin.css:675-679` seg 激活 `linear-gradient(135deg,#5d87c2,#4a90d9)`——与同文件 721-722 注释「主按钮的渐变底已去除：PRODUCT.md 明确拒绝装饰性渐变」直接矛盾，收敛漏网
  - `src/styles/auto-page-plugin.css:44` 加载全部浮态 `linear-gradient(to right,#5d87c2,#4a90d9)`（docked 新态已改实底，浮态残留）
- 问题与触发路径：规则违反；渐变同时制造 P2-05/15 的对比度问题。**确定**。
- 建议修法：全部改实底（语义深色阶），一并解决对比度。

### P3-19 移植遗留装饰渐变（边界项，供裁决）
- 文件:行号：`src/styles/new-video-plugin.css:108-111`（card-btn  neumorphic 渐变+双向阴影）；`src/styles/loading.css:18,39,45`（loading 三色彩渐变）
- 证据：见左；两文件均无零偏差冻结头声明，但内容源自原脚本。
- 问题与触发路径：按「新代码」规则属违反，按「移植保真」属冻结——两文件不在豁免清单，身份 ambiguous。loading 渐变还承担品牌识别。**确定**（规则边界）。
- 建议修法：裁决是否补入冻结清单；若解冻则扁平化（loading 可保留单色循环条）。

### P3-20 动效时长/缓动偏离 150ms/250ms ease 两档（普查）
- 文件:行号（新代码部分）：
  - `src/styles/missav-auto-page/missav-auto-page.css:54-59`（0.2s/0.5s，doc/220 新）
  - `src/styles/rating-display.css:17`（0.25s✓/0.2s/0.3s）、`:73`（toast-in 0.22s）
  - `src/styles/rating-bar.css:68,138`（star-pop 0.3s ease）
  - `src/styles/setting-plugin.css:288`（jhs-btn transform **0.1s**）、`:578`（qs-row 0.12s）
  - `src/styles/list-reflow/list-reflow.css:324`（0.3s，已单列 P3-16）
- 文件:行号（移植遗留，不在冻结清单，登记裁决）：
  - `a-normal-buttons.css:16`（0.2s）、`common-toolbar.css:29`（0.3s）、`avatar-select-dialog.css:29-31,43`（0.2s）、`back-to-top-button.css:20-27`（0.3s cubic-bezier）、`fc2-plugin.css:83`（0.3s）、`auto-page-plugin.css:50`（0.5s/0.2s）、`setting-plugin.css:18,180,204,746`（0.2s）、`logger.css:23,34,54-58,101,151,171`（0.3s）、`new-video-plugin.css:112-120`（0.3s cubic-bezier）
- 问题与触发路径：两档规则收敛不彻底；无限循环动画（spinner/pulse/skeleton/flash）按功能性循环豁免不计。**确定**（规则违反）。
- 建议修法：新代码统一 150/250ms ease；遗留部分裁决「补冻结」或批量收敛。

### P3-21 prefers-reduced-motion 位移收窄清单缺口（4 载体）
- 文件:行号：
  - `src/styles/back-to-top-button.css:19-27`（show/hide 的 translateY+scale 过渡未收窄）
  - `src/styles/missav-auto-page/missav-auto-page.css:62-67`（hover translateY(-2px) 未收窄；JavDB 版 .jhs-load-all-btn 在清单内，MissAV 版遗漏）
  - `src/styles/rating-bar.css:46-53`（.jhs-star hover scale 过渡；清单含 .list-rating-star 却不含 .jhs-star）
  - `src/styles/logger.css:50-58`（窗口 width/height/transform 折叠过渡未收窄）
- 问题与触发路径：accessibility.css「减少而非抹平」策略要求摘位移动效，上述载体在 reduce 下仍有位移过渡。**确定**（清单比对）。
- 建议修法：把 4 个选择器补入 accessibility.css:37-47 收窄清单。

### P3-22 scroll-timeline 渐隐提示可能被全局 reduced-motion 规则打断
- 文件:行号：`src/styles/car-status-sync/missav-card-meta.css:84-110` + `src/styles/accessibility.css:29-35`
- 证据：`animation-timeline: scroll(self inline)` 驱动 mask 渐隐；全局 reduce 规则 `animation-duration: 0.01ms !important; animation-iteration-count: 1 !important`。
- 问题与触发路径：进度型时间线动画被强制 0.01ms 时长后，滚动渐隐 affordance 可能失效（滚动能力提示丢失，非位移动效，本不该被抹）。**疑似需实测**（scroll-driven animation 与 duration 覆盖的交互行为）。
- 建议修法：reduce 块内对该载体豁免 duration 覆盖，或改静态两侧渐隐。

### P3-23 disabled 态与 hover 位移反馈矛盾（加载全部按钮，两站）
- 文件:行号：`src/styles/auto-page-plugin.css:54-57,88-91`；`src/styles/missav-auto-page/missav-auto-page.css:62-72`
- 证据：浮态 `:hover { transform: translateY(-2px) }` 无 disabled 排除；`.jhs-load-all-disabled { opacity:.6; cursor:wait }`（docked 版 hover 有 :not 排除 ✓，浮态没有；MissAV 版 hover 同样无排除）。
- 问题与触发路径：加载中（disabled）按钮 hover 仍抬升+阴影，「不可点」与「可点抬升」两种表态打架。**确定**。
- 建议修法：浮态 hover 加 `:not(.jhs-load-all-disabled)` / `:not(.jhs-map-load-all-disabled)`。

### P3-24 fc2 .movie-error 危险色被同文件后置同名规则覆盖为灰
- 文件:行号：`src/styles/fc2-plugin.css:90-112`
- 证据：`:98 .movie-error { color:#f56c6c }` 被 `:107-112 .movie-not-found, .movie-error { color:#666 }` 覆盖；注释自认「.movie-error 的色值被下方第三条同名规则覆盖为 #666」。
- 问题与触发路径：错误正文实际渲染灰色（h3 仍红），危险语义只剩标题通道。移植级联原样保留（零偏差），但作为 CSS 冲突覆盖事实登记。**确定**（级联计算）。
- 建议修法：裁决保持零偏差或把 .movie-error 专色规则移到最后。

### P3-25 fc2 #f56c6c 白底 2.90:1（h3 大字边缘 / 50px 图标均 <3）
- 文件:行号：`src/styles/fc2-plugin.css:99,114-128`
- 证据：`.movie-error h3 { color:#f56c6c }`、`.icon-error { font-size:50px; color:#f56c6c }`。
- 问题与触发路径：白底 **2.90:1**：h3 ≈18.7px bold 恰在大字阈值边缘（按 3:1 也差 0.1）；50px 图标按非文本 3:1 不达标。**确定**（计算值）。
- 建议修法：→#dc2626（4.83）。

### P3-26 移植状态色白字不达标（零偏差边界项，供裁决）
- 文件:行号：`src/constants/status.ts:26-46` + `src/styles/common-toolbar.css:23`
- 证据：`FAVORITE_COLOR '#25b1dc'`、`WATCHED_COLOR '#d7a80c'`、`HAS_DOWN_COLOR '#7bc73b'` 经 detail-menu-buttons.tsx / fc2-detail-dialog.tsx 内联 backgroundColor 消费，`.jhs-toolbar-menu-btn { color:white !important }`。
- 问题与触发路径：白字对 #25b1dc = **2.50**、#d7a80c = **2.21**、#7bc73b = **2.08**（BLOCK #de3333 = 4.54 达标）。原脚本同色，受零偏差契约约束，不可擅改。**确定**（计算值；处置属裁决）。
- 建议修法：登记为移植保真债务；若裁决允许偏差，文字改深色或底加深。

### P3-27 关键词高亮纯红白底 4.0:1
- 文件:行号：`src/styles/nav-bar-plugin.css:1-11`
- 证据：`.highlight-red { color: red !important; font-weight: bold }`；实际消费为影片标题/演员名关键词（nav-bar-plugin.tsx:75-88，白底卡片），非导航黑底。
- 问题与触发路径：纯红 #f00 白底 = **4.0:1** <4.5（bold 12.8px 标题）；若在黑底导航则 4.95 达标，但实际用途是白底。**确定**（计算值+消费方佐证）。
- 建议修法：→#dc2626（4.83）或 #d32f2f（4.5+）。

### P3-28 Viewer 关闭钮半透明红底，图标对比度随底图波动
- 文件:行号：`src/styles/viewer.css:5-11`
- 证据：`.viewer-close { background: rgb(255,0,0,0.6) !important } :hover { 0.8 }`
- 问题与触发路径：白 × 图标对「60% 红 + 底图」合成色的对比度随图片亮度变化，亮图下可能 <3:1；纯红也 off-token。**疑似需实测**。
- 建议修法：不透明深底（如 rgb(0,0,0,0.6)）或图标加描边。

### P3-29 快捷面板副标题 #94a3b8 对 #f8fafc 2.45:1
- 文件:行号：`src/styles/setting-plugin.css:535-539`
- 证据：`.jhs-qs-sub { font-size:11px; color:#94a3b8 }`（header 底 #f8fafc）。
- 问题与触发路径：辅助说明文本（非占位/禁用/时间戳豁免类），**2.45:1** 难读。**确定**（计算值）。
- 建议修法：→#64748b（对 #f8fafc 4.55）。

### P3-30 分段按钮未选中态文字 3.75:1
- 文件:行号：`src/styles/setting-plugin.css:650-668`
- 证据：`.jhs-qs-seg-btn { color:#64748b; background:transparent }`（容器底 #e2e8f0，12px semibold）。
- 问题与触发路径：#64748b 对 #e2e8f0 = **3.75:1** <4.5。未选中选项标签可读性差。**确定**（计算值）。
- 建议修法：→#475569（≈6.4）。

### P3-31 主色用作白底文本（章节标题 / 滑块数值）3.67:1
- 文件:行号：`src/styles/setting-plugin.css:246-254`（.jhs-setting-section-title 14px）、`:702-709`（.jhs-qs-range-val 12px bold）
- 证据：`color:#5d87c2`。
- 问题与触发路径：与 P2-05 同根源的文本路径，**3.67:1** <4.5。**确定**（计算值）。
- 建议修法：文本用 #4a73b0（白底 4.80）。

### P3-32 侧栏 hover/active 文字对主色洗底 ≈3.3–3.4:1
- 文件:行号：`src/styles/setting-plugin.css:768-778`
- 证据：`:hover { background: rgb(93,135,194,0.08); color:#5d87c2 }`；`.active { background: rgb(93,135,194,0.12); color:#5d87c2 }`
- 问题与触发路径：合成底 ≈#f4f7fb / #eef3f9，文字对比度 ≈**3.41 / 3.31**。active 有 3px 色条+字重双通道（故 P3），但文字本身不达标。**确定**（计算值）。
- 建议修法：active/hover 文字 →#38598c 级。

### P3-33 请求列表面板并发信息 #999 对 #fbfcfd 2.78:1
- 文件:行号：`src/styles/other-site/preload-queue-panel.css:133-135`
- 证据：`.jhs-pqp-concurrency { color: var(--jhs-color-text-muted) }`（header 底 bg-secondary）。
- 问题与触发路径：「并发: N」是常驻配置信息，非占位/禁用/时间戳豁免类，**2.78:1**。<3 故按 P2 标准本应升级，但属三级辅助信息且面板有主状态通道，定 P3 供裁决。**确定**（计算值）。
- 建议修法：→#6c757d（对 #fbfcfd 4.57）。

### P3-34 review-conflict 3px 状态色条（任务指定边界项）
- 文件:行号：`src/styles/detail-page-button/review-conflict.css:31`
- 证据：`border-left-width: 3px`（色条由组件内联注入，文件头注释说明）。
- 问题与触发路径：doc/79 新增元素，是否违反「新元素不得 >1px 单边彩色描边」属边界判断（任务明示可报供裁决）。**确定**（规则边界）。
- 建议修法：裁决保留（状态语义通道）或改 1px+填色。

### P3-35 清单组详情 2px 单边中性描边（边界项）
- 文件:行号：`src/styles/rating-bar.css:549-557`
- 证据：`.jhs-list-group__detail { border-left: 2px solid #e0e5eb }`
- 问题与触发路径：>1px 单边描边，但为中性结构缩进线而非状态彩条，是否落入规则射程属边界。**确定**（规则边界）。
- 建议修法：裁决；若收紧改 1px 或 padding 缩进。

### P3-36 review-conflict hover 态次级文字 4.30:1
- 文件:行号：`src/styles/detail-page-button/review-conflict.css:39-52`
- 证据：`:hover { background: var(--jhs-color-bg-hover) }`（#f5f5f5）+ `__source { color: var(--jhs-color-text-secondary) }`（#6c757d，12px）。
- 问题与触发路径：#6c757d 对 #f5f5f5 = **4.30:1** <4.5（默认白底 4.69 达标，hover 跌破）。**确定**（计算值）。
- 建议修法：hover 底改 #fbfcfd（4.57）或次级文字加深。

### P3-37 滚动条 .jhs-scrollbar 挂载缺口（6 个滚动容器）
- 文件:行号（CSS 侧）与组件佐证：
  - `src/styles/other-site/preload-queue-panel.css:192-197` .jhs-pqp-list（preload-queue-panel.tsx:87 无 jhs-scrollbar）
  - `src/styles/list-reflow/list-reflow.css:199-211` .jhs-reflow-plan__moves（lr-plan.ts:78 无）
  - `src/styles/list-reflow/list-reflow.css:343-357` .jhs-reflow-panel__report-text（lr-panel.tsx:94 无）
  - `src/styles/rating-bar.css:314-322` .jhs-list-panel__items（list-panel.tsx:83 无）
  - `src/styles/logger.css:135-141` .console-logger-filter-group（logger-panel.tsx:69 无）
  - `src/styles/setting-plugin.css:832-835` .op-sync-content（op-sync-panel.tsx:53 无）
- 问题与触发路径：main.tsx generateScrollbarCss 的选择器列表（.jhs-scrollbar/.content-panel/.tabulator-tableholder/.has-navbar-fixed-top/.layui-layer-content）不含上述类，组件也未挂 .jhs-scrollbar → 原生系统滚动条，与项目 6px 圆角滚动条风格不一致（暗色下尤突兀）。**确定**（className 比对）。
- 建议修法：组件补挂 .jhs-scrollbar，或把 6 个类加入选择器列表（单点）。

### P3-38 浮层 max-height 仅 vh 无 dvh 回退（2 处）
- 文件:行号：`src/styles/other-site/preload-queue-panel.css:80`（min(70vh,560px)）；`src/styles/setting-plugin.css:515`（min(78vh,560px)）
- 证据：见左；同项目 weekly-recommend.css:35-36、batch-lists.css:5 已用「vh 声明 + dvh 覆盖」双写法。
- 问题与触发路径：移动端地址栏收展改变可视高度，vh 面板可能超出可视区底部。一致性缺口。**确定**（模式比对）。
- 建议修法：补 dvh 覆盖行。

### P3-39 fetchTopMovies 查询参数未编码（与同文件其他函数不一致）
- 文件:行号：`src/constants/api.ts:313`
- 证据：`...type=${type}&type_value=${typeValue}&...`（fetchMovieReviews/fetchMovieDetail/fetchRelatedCollections 均用 encodeURIComponent）。
- 问题与触发路径：typeValue 含 `&`/空格/`#` 时查询串被截断或注入额外参数。现调用方传受控值（榜单类型/年份），未触发。**疑似**（潜在，低概率）。
- 建议修法：统一 encodeURIComponent。

### P3-40 旧版签名缓存分支可能返回 null 断言为 string
- 文件:行号：`src/constants/api.ts:60-63`
- 证据：`if (now - cachedTs <= 20) return localStorage.getItem(SIGNATURE_VALUE_KEY) as string;`
- 问题与触发路径：TS key 存在而 VALUE key 缺失（部分清理/写中断）时返回 null，请求头 jdsignature 携 null → 服务端 401。flag 关（旧路径）才走此分支，低概率。**确定**（逻辑路径；触发概率低）。
- 建议修法：取值为 null 时落到重建分支。

### P3-41 站点判定子串匹配过宽（移植保真，登记）
- 文件:行号：`src/constants/site.ts:13,16`
- 证据：`isJavdbSite = currentHref.includes('javdb')`；`isMissavSite = /missav\.(ws|live|com|ai)/.test(currentHref)`（无锚定）。
- 问题与触发路径：URL 任意位置含 javdb/missav 即命中（如查询参数、形似域名 notmissav.com）；@match 已限制注入面，实际风险低。原脚本同逻辑（零偏差）。**确定**（逻辑事实；处置属裁决）。
- 建议修法：裁决是否收紧为 hostname 解析；保持现状则登记。

### P3-42 字体栈与宿主基线漂移（2 文件）
- 文件:行号：`src/styles/help-dialog.css:2`、`src/styles/logger.css:6`
- 证据：`font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif`
- 问题与触发路径：宿主主栈为 Helvetica Neue/Luxi Sans/…（docs/javdb-site-style.md §2），两处自造栈造成字形/字宽漂移；不在平台回退豁免清单（ui-monospace/-apple-system 等）内。**确定**（基线比对）。
- 建议修法：改 inherit 或宿主栈。

### P3-43 头像选择 wrapper 可点但无键盘焦点样式
- 文件:行号：`src/styles/avatar-select-dialog.css:23-35`
- 证据：`.gfriends-image-item-wrapper { cursor:pointer }`，全文件无 :focus-visible/:active 规则。
- 问题与触发路径：若组件为 div+click 且无 tabindex，键盘不可达（全局焦点环只作用于可聚焦元素）；选中态有 border+shadow 双通道 ✓。**疑似需实测**（需查 TSX 语义）。
- 建议修法：button 语义或 tabindex+焦点环。

### P3-44 评分星形非文本对比度低（空星 1.54 / 金星 1.85）
- 文件:行号：`src/styles/rating-bar.css:45,55-65`
- 证据：空星 `color:#d0d0d0`、激活/预览 `#f5b301`（白底）。
- 问题与触发路径：非文本阈值 3:1，空星 **1.54**、金星 **1.85**。宿主星级 #fb0 同样偏低（子系统保真权衡），但空星轮廓过淡影响「可点」识别。**确定**（计算值）。
- 建议修法：加描边（参照 list-reading-status 的 stroke #d97706 手法）或空星 →#94a3b8。

### P3-45 预加载徽标暗色主题下 success/failed 文本不达标
- 文件:行号：`src/styles/preload-status-badge.css:64-80`
- 证据：success #198754、failed #dc2626，无暗色覆盖；洗底 rgb(0,0,0,0.05) 在暗卡上几乎不可见。
- 问题与触发路径：暗卡（≈#1a1a1a）上 success **3.85**、failed **3.61** <4.5（亮底问题见 P2-09）。**疑似需实测**（宿主暗卡底色取值）。
- 建议修法：暗色下 success→#4ade80 级、failed→#f87171 级亮色阶。

### P3-46 error 令牌 #de3333 在浅灰底跌破 4.5
- 文件:行号：`src/styles/design-tokens.css:14`
- 证据：`--jhs-color-error: #de3333`
- 问题与触发路径：白底 **4.54** 勉强达标；#f8fafc 底 **4.34**、#f1f5f9 底 **4.14**、#e2e8f0 底 **3.62** 不达标。任务基线要求危险文字浅底 #dc2626 级（白底 4.83 / #f8fafc 4.61）。凡 error 令牌用于浅灰底文本即失败（如 P2-09 洗底徽标）。**确定**（计算值）。
- 建议修法：令牌 →#dc2626；更深洗底场景用 #b91c1c。

### P3-47 移动端结果悬浮按钮与批量操作条可能重叠
- 文件:行号：`src/styles/list-page/batch-lists.css:45-49`（floating bottom:140px）+ `src/styles/list-page/lp-batch.css:251-257`（操作条 bottom:60px）
- 证据：见左；操作条移动端可换行（flex-wrap），高度可超 160px。
- 问题与触发路径：结果窗最小化悬浮按钮（占 140–184px 高度带）与勾选操作条（60px 起向上延伸）在窄屏换行后区域相交，同 z-page 层按 DOM 序覆盖。需「结果未读 + 重新勾选」并存才触发。**疑似需实测**。
- 建议修法：floating 定位改为相对操作条实际高度动态让位，或统一底部堆叠管理。

### P3-48 批量弹窗移动端 44px 放大清单漏掉搜索框
- 文件:行号：`src/styles/list-page/batch-lists.css:330-342`
- 证据：≤768px 放大列表含 select/label/choice/recovery/footer button，不含 `input[type='search']`（桌面 36px，:180-191）。
- 问题与触发路径：移动端同表单内 select 44px、搜索框 36px，触控标准不一致。**确定**。
- 建议修法：把 search input 加入放大列表。

### P3-49 标签高亮 ★ 仅 hover 出现，触控设备不可达（移植）
- 文件:行号：`src/styles/fold-category-plugin.css:21`（display:none）+ 消费方 fold-category-plugin.tsx:112-124（jQuery .hover 注入/fadeIn）
- 证据：CSS 默认 display:none，仅 hover-in 时 append+fadeIn。
- 问题与触发路径：触屏无 hover，★ 按钮永不出现 → 触控用户无法收藏高亮标签。原脚本同行为（零偏差）。**确定**（交互路径）。
- 建议修法：裁决是否补触控路径（长按/常显）；保持零偏差则登记。

---

## 三、各维度「无发现」声明

- **transition: all 反模式**：47 个 CSS 全文扫描，**无发现**（与 AGENTS §3.6「已清理」一致）。
- **CSS 占位符与替换串一致性**：`__HIDENAV2__`/`__HIDE_COVER_SIZE__`（javdb-site.css:1,67）、`__SCROLLBAR__`（common-toolbar.css:119）与 style-injector.ts:21-25 标记逐字一致，main.tsx:138-165 替换链路完整；`__HIGHLIGHTED_TAG_NUMBER__`/`__HIGHLIGHTED_TAG_COLOR__`（fold-category-plugin.css:35）由 fold-category-plugin.tsx:60-61 与 favorite-actresses-plugin.tsx:69-70 替换（缺省 1/#ce2222）；`__CSS_TEXT__`（setting-plugin.css:2）由 setting-plugin.tsx:165 替换。**无发现**（有 tests/css-placeholder.test.ts 门禁）。
- **选择器拼写/层级错误致规则永不命中**：逐文件核对，**无发现**（fc2 .movie-error 为同文件级联覆盖而非永不命中，已列 P3-24；.highlight-btn display:none 由 jQuery fadeIn 激活，非死规则）。
- **单位错误**：**无发现**（missav-card-meta @property 0px 显式单位有 stylelint 豁免注释，正确）。
- **常量值与消费方不一致**：**无发现**。注：video-quality.ts 多条 id 重复（'video-mhb'×6），但消费方（setting-plugin.tsx:287-292、quality-selector.ts、dmm-resolver.tsx）只用 quality/text/canSelect，id 为死字段，无运行时影响，不计发现。
- **类型声明与运行时不符**：**无发现**。GM_info 已在 vite.config.ts grant（:67）；batch-lists.ts 状态联合（pending/success/superseded）与 executor.ts 实际写入一致（失败=pending+error，'cancelled' 比较属 ratings.ts 另一类型）；loading 声明与 core/loading.ts 返回 {close} 一致；jquery/layui-layer/tabulator shim 的模块级 declare 与全局声明不冲突。
- **同名类跨样式表冲突声明**：**无发现**（.jhs-list-panel 在 rating-bar.css 与 video-lists-tag.css 为互补规则非冲突；.menu-btn 已按 §9.5 拆分；唯一同名覆盖在 fc2 同文件内，列 P3-24）。
- **!important 滥用与覆盖链**：**无发现**。逐处核对均有功能理由：layer-fix（IE hack 丢失还原）、common-toolbar .toastify-center（lightningcss 误删修复，doc/32）、javdb-site（宿主覆盖）、setting .jhs-toggle 锁宽/.maximized/.collapsed（媒体查询顺序与状态优先级）、logger .maximized（压移动端媒体规则）。
- **cursor affordance**：**无发现**（可点元素均有 pointer；.jhs-missav-card-meta cursor:default 正确；disabled 用 wait/not-allowed 区分）。
- **prefers-reduced-motion 既有策略**：按任务要求不重复报告 accessibility.css 已做部分；仅报载体缺口（P3-16/21/22）。
- **P1 级**：**无发现**（候选 fetchMovieDetail 空 data 崩溃经核实 failWithToast 返回 never 必抛，安全；批量日志类型与运行时一致；占位符链路完整）。

---

## 四、已读文件清单（62 文件，全部全文 Read）

### src/styles/（47）
1. src/styles/a-normal-buttons.css（80 行）
2. src/styles/accessibility.css（48 行）
3. src/styles/actress-info-plugin.css（13 行）
4. src/styles/auto-page-plugin.css（95 行）
5. src/styles/avatar-select-dialog.css（72 行）
6. src/styles/back-to-top-button.css（56 行）
7. src/styles/car-status-sync/missav-card-meta.css（180 行）
8. src/styles/common-toolbar.css（119 行）
9. src/styles/design-tokens.css（64 行）
10. src/styles/detail-page-button/review-conflict.css（97 行）
11. src/styles/fc2-plugin.css（132 行）
12. src/styles/filter-chip-base.css（291 行）
13. src/styles/fold-category-plugin.css（36 行）
14. src/styles/help-dialog.css（38 行）
15. src/styles/history-plugin.css（29 行）
16. src/styles/image-recognition-plugin.css（40 行，冻结豁免）
17. src/styles/javdb-site.css（67 行）
18. src/styles/layer-fix.css（54 行）
19. src/styles/list-page/batch-lists.css（342 行）
20. src/styles/list-page/lp-batch.css（264 行）
21. src/styles/list-page/weekly-recommend.css（128 行）
22. src/styles/list-reading-status-plugin.css（207 行，冻结豁免）
23. src/styles/list-reflow/list-reflow.css（357 行）
24. src/styles/list-waterfall-plugin.css（48 行，冻结豁免）
25. src/styles/loading.css（60 行）
26. src/styles/logger.css（236 行）
27. src/styles/magnet-hub-plugin.css（25 行，冻结豁免）
28. src/styles/missav-auto-page/missav-auto-page.css（75 行）
29. src/styles/missav-status-filter/missav-status-filter.css（265 行）
30. src/styles/nav-bar-plugin.css（11 行）
31. src/styles/new-video-plugin.css（153 行）
32. src/styles/other-site-plugin.css（61 行）
33. src/styles/other-site/preload-queue-panel.css（261 行）
34. src/styles/page-sort-plugin.css（22 行，冻结豁免）
35. src/styles/preload-status-badge.css（145 行）
36. src/styles/preview-video-plugin.css（17 行）
37. src/styles/rating-bar.css（719 行）
38. src/styles/rating-display.css（80 行）
39. src/styles/setting-image-mode-horizontal.css（16 行）
40. src/styles/setting-plugin.css（901 行）
41. src/styles/site-tag-filter/site-tag-filter.css（38 行）
42. src/styles/status-tag-filter-plugin.css（25 行，冻结豁免）
43. src/styles/tooltip.css（21 行）
44. src/styles/translate-plugin.css（15 行）
45. src/styles/video-lists-tag.css（252 行，冻结豁免）
46. src/styles/viewer.css（11 行）
47. src/styles/visit-history-tooltip.css（70 行）

### src/constants/（7）
48. src/constants/api.ts（317 行）
49. src/constants/batch-operations.ts（10 行）
50. src/constants/site.ts（34 行）
51. src/constants/status.ts（59 行）
52. src/constants/top250.ts（13 行）
53. src/constants/video-quality.ts（87 行）
54. src/constants/weekly-recommend.ts（8 行）

### src/types/（8）
55. src/types/backup-restore.ts（7 行）
56. src/types/batch-lists.ts（101 行）
57. src/types/filter-scope.ts（6 行）
58. src/types/globals.d.ts（86 行）
59. src/types/jquery-shim.d.ts（11 行）
60. src/types/layui-layer-shim.d.ts（9 行）
61. src/types/list-intent.ts（17 行）
62. src/types/tabulator-shim.d.ts（11 行）

> 补记：setting-image-mode-horizontal.css（16 行）已全文读完，内容为横排图片模式的 .cover 67% padding-top 宽高比 hack 与 JavBus .masonry 卡片 object-fit 覆盖（均带 !important，仅 object-position: top 一处不带，无功能影响），无发现。
> 冻结豁免 7 文件均已全文读完，按任务要求不产出发现。