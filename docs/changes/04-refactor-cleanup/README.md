# 变更档案 · 重构清理与挂载顺序

> **分类**：历史变更档案（不可变正文）
> **目录序号**：04（`changes/` 层一套序号） · **文档序号**：本目录 `01`–`18`（本目录自主维护，共 18 篇）
> **主题**：缓存失效、诊断探针、死代码清理与挂载/筛选顺序（v1.47.1–v1.48.5；v2.22.4–v2.22.7）
> **上级索引**：[changes/README.md](../README.md)；写作与新增流程见 [guides/writing-docs.md](../../guides/writing-docs.md)

## 文档清单

| 文档 | 类型 | 版本 / 阶段 | 内容概览 |
| :--- | :--- | :--- | :--- |
| [`01-cache-invalidation-split-by-write-kind.md`](01-cache-invalidation-split-by-write-kind.md) | 变更 | v1.47.1 | 「打开新视频弹窗要等旧视频操作落库」的根因：`lp-dom` 打开路径 `await getSetting('dialogOpenDetail')` 本应命中内存缓存，但 `main.tsx` 的 `onRemoteChange` 对**任何**远程变更都清设置缓存 → 详情页 iframe 每写一次 car_list 就把父页设置缓存清掉 → 下次点卡片的设置读取落到 **IndexedDB**，而同源 IDB 读写串行、排在写事务之后。修法：修订号拆为「数据 / 设置」两条（`incrementSettings()`），新增 `invalidateCachesFor(kind)` 分流失效（数据不带设置、设置不带数据）；附带发现 `clean_cacheSettingObj` 广播无监听者。新增 4 用例 |
| [`02-builtin-cache-probe.md`](02-builtin-cache-probe.md) | 变更 | v1.47.2 | 内置缓存诊断探针：油猴沙箱下由 GM 菜单两条命令执行（①记录快照 ②检查是否被数据写入连带清空；OK/BAD/WARN 判据 → 日志面板 + 剪贴板）；只读 `cacheSettingObj`，不写任何数据。新增 7 用例（34 文件 / 349 用例） |
| [`03-merged-row-uncheck-fix.md`](03-merged-row-uncheck-fix.md) | 变更 | v1.47.3 | 合并行「取消」静默失败修复（承接 `13`）：原生派发失败重试一次、仍失败走 VLT 服务端管线兜底（未解析成员按本地关联纳入取消范围）；未知成员保持半选、不再伪装成已取消；加入路由与本地 `VltDb` 关联交叉校验，防「塞进同组第二个清单」。新增 13 用例（35 文件 / 362 用例） |
| [`04-release-notes-and-version-hygiene.md`](04-release-notes-and-version-hygiene.md) | 变更 | v1.47.3 | 发布链路与版本治理：`release.yml` 提取改为「止于下一个 `## v`」（修复 34 版本 / 243 行吞噬）；清理空 `## v1.46.9` 标题与 v1.13.3 双标题；`package.json` version 与 `userscript.version` 对齐 + 新增 `bun run check:version` 门禁；补写欠档 `docs/33`；README 索引补 40–42 行 |
| [`05-dead-module-cleanup.md`](05-dead-module-cleanup.md) | 变更 | v1.47.4 | 无引用模块清理：按 import 图（规格化说明符）核实并删除 7 个零引用文件（`core/image-preview.tsx` 及其两个专属组件与样式表、`core/list-dom-bus.ts`、`components/misc/url-auto-link.tsx`、`components/setting-panels/hr-style.ts`）；同步 catalog/AGENTS 计数、选择器棘轮基线、版本与 CHANGELOG。构建 + 362 用例通过，产物被删符号零残留 |
| [`06-leftover-deadcode-adjudication.md`](06-leftover-deadcode-adjudication.md) | 决策 | v1.47.4 | 遗留死件裁决（承接 `43`）：对 6 项疑似死件（jhs-sync barrel、外站设置区 no-op 方法与其孤儿组件、`resetBtnTip` 空实现、`dpb-helpers` 死方法、Beyond60 死分支、`HAS_DOWN_TEXT`/`HAS_DOWN_STATUS`）做调用点/创建者/消费方/档案四查，全部裁决**保留**并给出依据与复核触发条件；本轮无 `src/` 改动 |
| [`07-external-site-visit-count.md`](07-external-site-visit-count.md) | 变更 | v1.47.5 | 详情页外部站点访问次数统计：只对**真实外跳**计数（点击时、仅已解析出 href、左键/中键/Ctrl+点击）；`document` 委托幂等绑定 + `WeakSet` 事件去重（`loadOtherSite` 会反复重建按钮）；新 namespace `externalVisit` 单条写入（预加载共用 `otherSite` 键空间故不复用）；`#otherSiteBox` 汇总行 + 按钮计数徽标，0 值不占位、读取失败降级为零且不覆盖；新增 8 用例（36 文件 / 370 用例） |
| [`08-domain-refactor-video-identity.md`](08-domain-refactor-video-identity.md) | 变更 | v1.47.6 | 领域驱动重构（试点：番号身份共享内核）：实测依赖图（386 文件 / 6 处环，95 文件巨型 SCC **全部是类型层环**）、领域闭环与规则重复盘点；新增 `src/core/domain/car-num.ts` 作为番号归一化/等价判定/西方格式的**单点权威**（8 处实现收敛为 1），`normalizeCode`/`normalizeVisitCarNum`/`_formatWesternCar` 及 missav 归一化导出删除并迁移 11 个调用方；`BasePlugin` 不再承载业务规则；棘轮收紧（删 4 条过期 file-ceiling，dir-ceiling 下调）；新增 18 用例（37 文件 / 388 用例）+ 100,023 次迁移等价模糊比对 0 差异 |
| [`09-carnum-match-and-home-filter.md`](09-carnum-match-and-home-filter.md) | 变更 | v1.48.0 | 番号匹配口径统一（`updateCarInfo`/`removeCar`/`batchRemoveCars` 三处改为跟随 `caseInsensitiveCarNum`，消除「能读到却删不掉」，7 用例）；**跨站全量载荷唯一构造点** `car-status-publish.publishFullSnapshot`（面板同步不再缺 `revision`/`mode`/`ready`，8 用例）；**JavDB 首页显示过滤/筛选组件**（历史复核为「一直显示」，新增页面类型 `home` 确定性放行，4 用例）；遗留项收敛：CSRF 5 份→1、`isVideoDetailPath` 归位共享模块、`STATUS_LIST` 单源、补 `jhs_external_visit` 迁移缺口；核心模块 64→66、测试 40 文件/407 用例 |
| [`10-list-mount-anchor.md`](10-list-mount-anchor.md) | 变更 | v1.48.1 | 列表页筛选栏挂载锚点单点化：首页实测 `stfBar:true / vltBar:false`（`.tabs.is-boxed` 计数 1 但不在结构式层）→ 根因是清单标签栏只认结构式一条链；新增 `core/util/site/list-mount.ts`（结构式→宽松式→容器首子元素）+ 注册表 3 键 + 列表变更时重试挂载；顺带修正 `list-page-plugin.checkDom()` 遗留的 `window.isListPage` 守卫并降噪日志；新增 5 用例（41 文件/412 用例），选择器基线收紧至 268 |
| [`11-mount-point-position.md`](11-mount-point-position.md) | 变更 | v1.48.2 | 挂载点（目标+方位）修复首页布局错乱：v1.48.1 的宽松式回退把插入点带进卡片网格 → 规则收成 `applyListMountPoint` 一处（结构式标签栏之后 / **影片列表之前** / 容器顶部），删除 `tabsBoxedLoose` 与 `doBuild` 里重复的方位判断；用例改为断言方位与同层性（41 文件/413 用例） |
| [`12-filter-bar-order.md`](12-filter-bar-order.md) | 变更 | v1.48.3 | 三根筛选栏顺序权威：统一栈容器 `jhs-filter-stack` + `FILTER_BAR_PRIORITY`（筛选 10 / 状态 20 / 预加载 30）+ `mountFilterBar()`，顺序与并发挂载先后无关；删除预加载栏重复的挂载链与「搬到状态栏之后」逻辑；新增 3 条顺序用例（41 文件/416 用例） |
| [`13-home-dom-consolidation.md`](13-home-dom-consolidation.md) | 变更 | v1.48.4 | 首页两处 DOM 收敛：隐藏站点原生「大封面/小封面」（注册表键 + 按页面 CSS 占位符，不动站点 DOM）；我方按钮组（新作品检测/黑名单）加 `isHomePage` 守卫不在首页显示；抽出 `isJavdbHomePath()` 统一首页判定；报告按钮组在其它列表页的覆盖面（未删组件） |
| [`14-list-page-button-removal.md`](14-list-page-button-removal.md) | 变更 | v1.48.5 | 删除列表页按钮组组件（`ListPageButtonPlugin` + 模板组件）：引用盘点零残留；`sortItems()` 迁入 `list-page-plugin` 保留排序能力、选择器改走注册表；`waitCheckCount`/`.jhs-toolbar-menu-btn` 仍有消费者故保留；插件 44→43、组件 140→139、选择器基线收紧至 258 |
| [`15-batch1-decoupled-dead-code-cleanup.md`](15-batch1-decoupled-dead-code-cleanup.md) | 变更 | v2.22.4 | 第一批零耦合死代码与冗余中间过程清理（含后续有耦合项解耦前置路线图）：删除 `diagnostics-wrapper.tsx`/`movie-list-wrapper.tsx`、`Beyond60Plugin` 死路径、8 文件死 CSS 与 20+ 处零引用方法/重复中间开销，修复 `logger.ts` 空引用、`favorite-actresses` 恒真守卫等 Bug；产物 2,312.09→2,297.91 kB，全量 1627 测试与门禁全绿 |
| [`16-batch2-4-decoupling-and-bugfixes.md`](16-batch2-4-decoupling-and-bugfixes.md) | 变更 | v2.22.5 | P1/P2 解耦、缺陷修复与轮询消除：`osp-preload` 解除徽标反读、`missav-quick-copy`/`rating-display` 补守卫与销毁、`rating-cache` 仅迁移写 IDB、`lp-translate` 串行与 `carNum`、`ReviewItem` 去 `DOMParser` 往返、事件解耦 `#otherSiteBox`/`#miniHistoryBtn`、`stf-ui` 单次遍历、`ap-cross-sort` 预采集排序、`parseSiteSearchResult` 去重、`dpb-menu` 状态驱动、`lrs-render` 日期更新、`lr-data` 日志合规 |
| [`17-batch5-cleanup-unified-bus-and-selectors.md`](17-batch5-cleanup-unified-bus-and-selectors.md) | 变更 | v2.22.6 | 统一跨标签通道、选择器迁移、备份补齐与薄转发规整：清理 4 个死开关/`wantWatchBatchImport` 旧分支/`window.isFc2Page`/`jhs_sortMethod`/`setCarListChangeCallback`，合并 CSS 注入，删 JavDB 第五栏 UI，合并 `channel-refresh` 至 `storageRevision` 并修复同标签 `saveSetting` 缓存，补齐 `jhs_external_visit` 与偏好备份缺口，迁移 30+ 插件选择器（226→113）并规整 33 个薄转发方法 |
| [`18-modal-list-disabler-and-lrs-idb-backup.md`](18-modal-list-disabler-and-lrs-idb-backup.md) | 变更 | v2.22.7 | 满员清单禁用与清单阅读进度 IDB 备份修复：`modal-list-disabler` 复用 `LIST_FULL_THRESHOLD(501)` 并锚定尾部 `(\d+)` 正则；`StorageManager` 新增 `getAppData`/`setAppData`，`lrs-storage` 移除无版本号 `openJhsDB()` 统一走 `localforage` 连接，补 `clog.warn` 并修复缺 `readingStatus` 时跳过恢复 `ratings`/`lastUris` 的隐患；新增 4 用例 |

## 维护约定

- 本目录文档为已执行变更档案：正文不回改，后续变化新建后继文档并标注替代关系；仅修复相对链接。
- 本目录新增文档序号取本目录当前最大序号 + 1（仅本目录内连续，不跨主题目录累计编号）；同时更新本目录清单与 [`changes/README.md`](../README.md)。
- 相关问答与排障记录见 [`qa/README.md`](../../qa/README.md)。
