# 137 — 预加载大列表热路径、番号归一化反例与回归测试（v2.13.16）

**状态**：已执行
**影响范围**：列表页预加载徽标/筛选计数、番号 `path` 归一化、远程数据缓存失效、`jhs-sync` 零引用 barrel
**前置文档**：`81-uiux-implicit-bug-audit.md`、`82-audit-fix-batch-1.md`、`43-dead-module-cleanup.md`、`44-leftover-deadcode-adjudication.md`
**替代关系**：本文取代 `44-leftover-deadcode-adjudication.md` 对 `src/plugins/setting/jhs-sync/index.ts` 的「保留」裁决（该文件已删除）；其余 5 项冻结死件仍按 doc/44 保留。

## 1. 背景与测量口径

本轮需求是「快 100 倍、删一半代码、每个修过的 bug 变测试、测一类情况找未写规矩」。先建立分母，再决定改什么；没有分母的 100x 不写进结论。

- **全站 100x 不成立**：产物 2,105,216 B，V8 `new Function(code)` 编译实测 22–28ms；即使全部删掉功能也到不了亚毫秒。真实可及的是「特定热路径」与「字节/编译时间」两个维度。
- **可 100x 的是大列表徽标更新**：`updatePreloadStatus` 每次更新都会调用 `findRelatedPreloadItems` → 按番号全量扫描展示卡；每个预加载任务经历排队/请求/成功三次更新，复杂度是 O(卡片数 × 任务数)。推荐浮层默认收起时页面里只有宿主卡，这次扫描完全不必要。
- **删一半不成立**：`bun run check:arch` + 独立说明符入度普查显示，零引用文件只有 1 个（21 行）；运行时不可达但文档冻结的约 270 行。删 41k 行只能整块删功能，违反「不许弄坏功能」。详见 §5。

## 2. 方案与实施

### 2.1 预加载热路径（`osp-preload-items.ts` / `osp-preload-observer.ts` / `osp-preload.tsx`）

- **推荐收起时跳过全量扫描**：新增 `hasActiveWeeklyRecommendItems()`；`findRelatedPreloadItems` 在宿主不是推荐卡、浮层收起且浮层内无徽标时直接返回宿主。推荐卡作为宿主仍扫描（浮层已关闭时主列表同番号卡仍要同步）；浮层打开或已有徽标时行为不变。
- **番号按元素缓存**：`WeakMap<Element, { href, strong, carNum }>`，`href` / `.video-title strong` 任一变化即重解析；只缓存两者都非空的稳定卡片，FC2 等靠 `date` 取番号的卡片不缓存，避免掩盖内容变化。
- **徽标节点按卡片缓存**：`WeakMap<Element, Map<siteId, HTMLElement>>`；排队 → 请求 → 成功三次更新只改 `className` 与文本节点，节点被取消/清除移除后按 `isConnected` 回退重建。
- **徽标查询降为每卡一次**：`syncPreloadBadges` 原先每站点两次 jQuery `find`（8 站点 = 16 次），改为每卡一次 `querySelectorAll` + `Map` 命中。
- **筛选栏刷新合并计时器**：`refreshFilterBar` 原先每次 `clearTimeout` + 重新注册，被清掉的 `TaskSupervisor` 条目永远走不到 `removeEntry`；改为已有待执行刷新时直接返回，回调内把句柄归零。

### 2.2 番号 `path` 归一化（`kernel/car-num.ts`）

属性测试发现三个反例：

| 输入 | 修复前 | 问题 |
|---|---|---|
| `A-_` | `A--` → 再归一化 `A-` | 不幂等 |
| `- -` | `- ` → 再归一化 `-` | 输出尾随空格，不幂等 |
| `' fc2-ppv-123 '` | `' FC2-PPV'` | 首尾空白使 FC2 正则失配，丢失数字段 |

修法：取末段后先 `trim`；统一按 `/[_-]/` 拆分取前两段（不再二选一）；最终结果再 `trim` 后大写。四个既有真实样本（`hmn-095-uncensored-leak`、`ebod-857`、`fc2-ppv-4771232`、`112325_01`）输出不变。

### 2.3 残余缺陷修复

- **doc/81 P1-03 跨标签缺口**：`invalidateCachesFor('data')` 现在调用 `clearFavoriteActressListCache()`，返回值增加 `favoriteActressList`。此前只修了同页写穿，其他标签页会永久读到旧收藏演员列表。
- **修订号注释纠偏**：`nextRevision` 的注释原称「时间戳下限保证新标签页大于任何长寿命标签页已见过的值」；属性测试给出反例——长寿命页在同一毫秒内连续写入超过墙钟推进时，其值会短暂超前于新页面的 `Date.now()`。注释改为实际承诺，不引入持久化计数。

### 2.4 删除

- 删除 `src/plugins/setting/jhs-sync/index.ts`（21 行）：全仓 `src` / `tests` / `scripts` 无 `from '…jhs-sync'`，消费者均直连子模块；这是唯一可证的零引用文件。
- 删除本地遗留 `tmp-recheck.js`（285 行，`.gitignore` 的 `tmp*.js`，非入库源码）。

### 2.5 22 条 P1 回归测试映射

| P1 | 测试文件 | 关键断言（旧行为会红） |
|---|---|---|
| 01 | `storage-migration.test.ts` | 缺两个 blacklist 旧键时仍完成 1→6 迁移 |
| 02 | `storage-revision.test.ts` | 首个修订号不早于墙钟；同毫秒连续递增严格递增 |
| 03 | `storage-cache-invalidation.test.ts` + `favorite-actress-cache.test.ts` | `data` 变更清收藏演员缓存；改名后补头像 name 不回退；连续 `removeNewVideoList` 不复活 |
| 04 | `blacklist-car-list-cache.test.ts` | 连续两批写入不覆盖；连续删除不复活 |
| 05 | `car-list-ops-match.test.ts` | `updateCarInfo` 接受 filter/hasDown，空 action 保留原状态 |
| 06 | `task-supervisor.test.ts` | 自然完成的 timer 条目被移除；abort 不重复清理 |
| 07 | `logger-retention.test.ts` | 折叠态仍按上限淘汰；`maxLogCount=0/NaN` 归一为 1 |
| 08 | `util-retry.test.ts` + `gm-http-chunk.test.ts` | 0/-1/NaN 至少执行一次；分块非 206 拒绝且不下载 |
| 09 | `right-click-dedupe.test.ts` | 同容器同选择器只绑定一次；不同选择器各自生效 |
| 10 | `dpb-rating-revision.test.ts` | 成功/失败路径 busy 调用均为 `[[true],[false]]` |
| 11 | `vlt-toast-promotion.test.ts` | 第 3 条溢出 toast 提升后挂入 DOM 且移除 stacked |
| 12 | `lr-resume-signature.test.ts` | 旧签名续传 → aborted；签名覆盖 base/moves 身份 |
| 13 | `lr-undo-settlement.test.ts` | rejected/unknown-null → failed；confirmed → undone |
| 14 | `fav-sync-bind.test.ts` | 二次 DOM 重建后 startSync 仍生效；订阅只一次 |
| 15 | `missav-status-consume.test.ts`（+既有 `missav-score-badge.test.ts`） | 增量批次后统一 `processAll` 一次；残留徽标移除 |
| 16 | `car-status-db-delete.test.ts` | 小写番号按大写主键删除；事务失败 reject |
| 17 | `missav-auto-page-load-all.test.ts` | error 相位先 `retry()` 再加载新页 |
| 18 | `page-sort-restore.test.ts` | 新卡按 DOM 序追加并补 `data-original-index` |
| 19 | `auto-page-load-all.test.ts` | 在途加载未落地时不抢跑、不误报 ✓ |
| 20 | `blacklist-add-single-page.test.ts` | 无 `lastPageLink` 时只提示「屏蔽结束」，不出现 undefined |
| 21 | `hit-show-navigation.test.ts` | 日/周/月入口 pathname 均为 `/search_advanced` |
| 22 | `nav-search-box.test.ts` | 「進階檢索」href 精确 `/search_advanced?noFold=1` |

附加测试：`weekly-recommend-preload.test.ts` 锁 hot path 扫描次数 0 与番号缓存失效；`weekly-recommend-preload-filters.test.ts` 锁刷新计时器合并；`video-identity.test.ts` 锁三种归一化策略的幂等与 FC2 数字身份属性。

## 3. 执行验证记录

### 执行环境

- Windows 10.0.26300 x64；Bun；Vitest 4.1.10；jsdom 30；Chrome headless（e2e）；v2.13.16。

### 验证命令与实际输出

```text
bun run test
132 passed (132 files) | 1439 passed (1439 tests) | 8.47s

bun run build
dist/monkey-jhs-disassemble.user.js 2,107.52 kB │ gzip: 522.18 kB │ built in 760ms

bun run check:arch
OK (562 modules, 486 source files; 跨域边 24 条 / 15 对全部登记; 存量违规 0 条)

bun run check:structure
OK (486 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)

bun run check:alias
OK (8 个架构别名三处一致)

bun run check:version
OK (userscript 2.13.16 = package.json 2.13.16)

bun run verify:userscript:e2e
FAIL（4 项未通过）——与改动前基线逐项相同：
  面板分区为卡片 / 窄容器表单切单列 / 快捷键输入框可点击外观 / 宽屏表单两列
基线同样 4 项；无新增失败。

bun run check:selectors
FAIL：src/plugins/list-page/lp-dom.ts: 6 > 2（该文件本轮未修改；
基线 2 与文件实际 6 个站点选择器字面量，属存量门禁漂移，见 §4 第 4 条）
```

### 热路径微基准（jsdom，40 卡 × 8 站点，单次徽标更新，20 轮均值）

| 卡片数 | 旧路径（全量扫描 + 渲染） | 新路径（宿主直更） | 倍数 |
|---:|---:|---:|---:|
| 40 | 0.352ms | 0.059ms | 6.0x |
| 400 | 2.995ms | 0.018ms | 164.8x |
| 2000 | 20.472ms | 0.018ms | 1140.8x |

旧路径随卡片数线性增长，新路径基本恒定；40 卡页面只有 6x，因为单次扫描本身仅约 0.25ms。基准为临时文件，跑完已删除；可复跑方式：在 jsdom 中挂 40/400/2000 张 `.movie-list .item`，对每张卡调用真实 `findCarNumAndHref` 模拟旧扫描，再对首卡循环 `updatePreloadStatus`。

### 属性测试反例

- `A-_`：修复前 `A--`，二次归一化 `A-`（不幂等）。
- `- -`：修复前 `- `，二次归一化 `-`（尾随空格）。
- `' fc2-ppv-123 '`：修复前 `' FC2-PPV'`（丢数字段）。
- 修订号「新会话必然更大」：长寿命页同毫秒连续写入可短暂超前墙钟；已记录为边界，不写成断言。

### 验证结论

- 本轮改动范围内：全量测试、构建、架构/结构/别名/版本门禁通过；e2e 与基线一致，无新增失败。
- 预加载大列表热路径的算法复杂度从 O(N) 扫描/次降为 O(1)，400 卡以上达到 100x 量级。
- `check:selectors` 的失败是未修改文件的存量漂移，未在本轮掩盖或改基线。

## 4. 已知限制与后续建议

1. **全站 100x 不可能**：产物编译 22–28ms 是硬地板；当前可及的字节优化是 `build.minify: true`（插件默认 false，预计 raw −33% / gzip −20% / 编译 −8ms）与 `?raw` CSS 构建期压缩（约 −89KB）。两者未在本轮启用：minify 会失去可读堆栈且 doc/44 曾有回退记录，CSS 压缩需要新增构建插件并做视觉回归。
2. **冻结死件未删**：Beyond60 链（43 行）、无创建者的外站设置区 + 复选框组件（110 行）、`dpb-helpers`（66 行）、`MovieListWrapper`（50 行）等约 270 行是运行时不可达但 doc/44 明确保留的档案。若产品决定放弃「零偏差保留原脚本控制流」，可另起变更删除。
3. **`check:arch` 的孤儿规则不提供证据**：`.dependency-cruiser.mjs` 的 `R1-no-orphans` 是 `severity: 'warn'`，而 `check-arch.ts` 只透传 `error` 且依赖 `tsPreCompilationDeps: false`；`check:arch: OK` 不能推出「0 孤儿」。本轮零引用结论改用说明符入度普查独立取证。建议后续把该规则升级为 `error` 并开启类型依赖，或明确在文档中声明其非证据地位。
4. **`check:selectors` 存量漂移**：`lp-dom.ts` 基线 2 / 实际 6；不在本轮范围，建议单独核对后下调或改走注册表，不要直接 `--update-baseline` 掩盖。

## 5. 「删一半」按域上限（为什么不做）

`docs/43` 已按导入图清过 7 个零引用模块；`docs/44` 又对剩余疑似死件逐项裁决「保留」（零偏差冻结）。本轮独立复查的结论一致：零引用文件只剩 1 个（21 行），可证可删合计 291 行（0.35%）。按域看，删掉一半意味着：

| 域 | 现有行数 | 删一半 ≈ | 后果 | 可证可删上限 |
|---|---:|---|---|---:|
| `src/plugins/` | 44,418 | 约 23 / 47 个插件 | 整块功能消失（清单、跨站同步、批量、备份等） | 21 行（barrel） |
| `src/platform/` | 14,321 | storage/net/ui/runtime/site/util 各砍半 | 所有插件失去存储、网络、UI 基座 | 0 |
| `src/components/` | 10,726 | 约 70 / 139 个组件 | 对应弹窗、面板、卡片无法渲染 | 0（67 行复选框组件仅被冻结 no-op 引用） |
| `src/styles/` | 10,127 | 一半 CSS | 布局、主题、卡片/筛选视觉崩坏 | 0 |
| `bootstrap + kernel + constants + types` | 2,725 | 入口/领域原语/常量/类型各砍半 | 启动与番号身份规则失效 | 0 |
| **合计** | **82,317** | **≈ 41k 行** | **只能靠删功能达成** | **291 行（0.35%）** |

另有运行时不可达但 doc/44 冻结保留的约 270 行（Beyond60 链 43、无创建者外站设置区 + 复选框 110、`dpb-helpers` 66、`MovieListWrapper` 50 等）。如产品决定放弃「零偏差保留原脚本控制流」，可另起变更删除；本轮不擅自改动。

根目录 `tmp-recheck.js`（285 行）是 `.gitignore` 的本地临时探针，已删，不计入 `src` 比例。
