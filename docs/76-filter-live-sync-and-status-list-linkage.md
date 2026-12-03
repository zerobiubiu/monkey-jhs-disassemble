# 76. 筛选实时联动与收藏/已看↔清单联动优化

> **文档类型**：🧾 变更记录
> **文档状态**：✅ 已执行
> **影响范围**：列表页/首页四栏筛选栈（筛选 / 状态 / 预加载 / 标签）、`filterMovieList` 显隐裁决、详情页状态标签增量刷新、详情页清单面板联动、`car_list` 单条查询
> **前置文档**：`48-list-mount-anchor.md`、`49-mount-point-position.md`、`50-filter-bar-order.md`、`71-filter-interaction-and-always-on-vlt-sync.md`、`74-missav-filter-sync-and-nord-layout.md`
> **替代文档**：无
> **生效版本**：v1.53.1

## 1. 背景

两处联动在实测中不稳定：

1. **筛选联动**：筛选状态只在部分路径下刷新，部分路径下会被冲掉或丢失。
   - 状态栏芯片依赖 `car_list` 索引（`stf-score.carIndex`），而该索引只在初始化与列表页批量操作后重建；详情弹窗（iframe）/其他标签页写入收藏、已看、评分后，卡片标签变了，星级芯片计数与星级筛选仍是旧值。
   - 状态筛选 observer 只处理 `addedNodes`：取消收藏/取消已读时站点标签被**移除**而无新增，芯片计数与显隐不刷新；基础屏蔽开关改写 `data-hide` 同样不触发（只在原生标签栏监听了该属性）。
   - `stf-ui.refreshChips` 只在浮层作用域把「已选/已排」的芯片并入重建集合：主页面某状态计数归零后芯片被删，包含/排除条件随之静默丢失。
   - 预加载栏计数排除「被其他栏隐藏」的卡片，但主页面没有监听 `jhs-filter-change`，其他栏切换后计数不重算（推荐浮层已有该监听）。
   - `filterMovieList` 在 `data-movieShowType` 重置分支直接 `$item.show()`，会把状态/清单/原生标签/预加载筛选栏设置的 `display:none` 冲掉；`shouldHide/isHidden` 切换分支的 `hide()/show()` 同样绕过了交集裁决。

2. **详情页 收藏/已看 ↔ 清单联动**：
   - `removeFromNonProtectedListsOnWatch`（收藏→已读时移出非保护清单）在清单面板尚未渲染时**空轮询 15 × 200ms ≈ 3 秒**才走服务端兜底。
   - `getCar` 每次调用都经 `getCarList` 对整表做 `JSON.parse(JSON.stringify(...))` 深拷贝；跨标签页同步一次要刷新所有匹配卡片，等于按卡片数重复复制整表。
   - `renderItemStatusTag` 先移除旧标签、再 `await` 设置读取后才注入新标签，中间存在「无标签」空档，observer 会捕获到抖动。
   - 清单自动收藏依赖 `.jhs-fav-btn` 存在（评分条可能因 Rails 替换/慢加载尚未注入），缺失时联动静默跳过。
   - 程序化推送（星级/收藏/自动校验）会改写 `.review-buttons`，但观察器在 `_wantWatchedSyncing` 期间刻意跳过且不更新 `_lastWantState` 基线，用户下一次点击原生「想看/看过」会以过期基线比对而漏判。

## 2. 方案与设计决策

- **保持既有「先回查网站再提交本地」契约**：本次不调整清单变更的服务端确认与权威回查顺序（`doc/63`/`doc/234` 的不变量），只消除无谓等待与重复开销。
- **筛选状态保活为主页面通用规则**：与清单栏、原生标签栏对齐，选中/排除的芯片即使计数归零也保留；未选中的零计数芯片仍按原规则清理。
- **状态标签以 `car_list` 索引为权威，并维持单标签不变式**：远程 `car_list` 写入（修订号）触发的刷新同时做「补缺失 + 清过期」；无状态记录时只清理由 `car_list` 派生的 `已收藏 / 已观看 / 已屏蔽` 标签（黑名单派生的关键词/演员标签保留），有记录且需重写标签时清空该卡片全部 `.status-tag` 再注入优先级标签，与 `filterMovieList` / `renderItemStatusTag` 输出一致。
- **显隐唯一裁决点**：`hide` 模式统一走 `reconcileFilterVisibility`（已知隐藏标记交集），`visibility` 模式保持原有语义不变。

## 3. 实施清单

- `src/core/storage/car-list-ops.ts`：`getCar` 缓存命中时直接查找，只返回命中记录浅拷贝。
- `src/plugins/status-tag-filter/stf-ui.ts`：`refreshChips` 无条件保活已包含/已排除芯片。
- `src/plugins/status-tag-filter/stf-render.ts`：`renderMissingStatusTags` → `syncStatusTagsWithCarList`（补缺失 + 清过期，按卡片计数变更）。
- `src/plugins/status-tag-filter-plugin.ts`：observer 覆盖移除节点与 `data-hide` 属性；订阅 `storageRevision.onRemoteChange` 防抖重建索引并校准标签。
- `src/plugins/other-site/osp-filter-bar.ts`：主页面在筛选栈监听 `FILTER_CHANGE_EVENT`，其他栏变化时重算预加载计数。
- `src/plugins/list-page/lp-filter.tsx`：`renderItemStatusTag` 先读记录判定标签类型，需要注入时才读设置，全部读取完成后再一次性替换标签；`filterMovieList` 在 hide 模式改用 `reconcileFilterVisibility`。
- `src/plugins/video-lists-tag/vlt-checkbox.ts`：已读后移出清单不再空轮询，DOM 不可用时按 `VltDb` 关联直接服务端移除并即时置灰勾选框；评分条缺失时派发 `jhs:convert-to-fav` 兜底。
- `src/plugins/detail-page-button/dpb-want-watched.ts`、`dpb-rating-api.tsx`、`dpb-review-sync.tsx`、`detail-page-button-plugin.tsx`：新增 `refreshWantWatchedBaseline` 并在推送/自动校验结束后重取基线；监听 `jhs:convert-to-fav` 走 `quickConvertToFav`。
- `src/constants/status.ts`：新增 `DETAIL_CONVERT_TO_FAV_EVENT`。
- 测试：新增 `tests/filter-live-sync.test.ts`（4 项）、`tests/lp-filter-compose.test.ts`（2 项）、`tests/vlt-watch-removal.test.ts`（2 项）；`tests/car-list-ops-match.test.ts` 增 1 项；`tests/dpb-rating-revision.test.ts` 测试替身补 `refreshWantWatchedBaseline`。
- 元数据：`vite.config.ts` / `package.json` 版本、`CHANGELOG.md`、`docs/README.md`。

## 4. 后续验证建议

1. 真实登录态列表页：选中某状态/星级芯片后触发瀑布流加载或跨页刷新，确认芯片与选中态保留、计数更新。
2. 详情页弹窗内切换收藏/已读，返回列表页确认卡片状态标签、状态芯片计数与星级计数同步变化；另一标签页操作同样生效。
3. 详情页清单面板未加载时点「已读」，确认非保护清单在一跳内被服务端移除且勾选框置灰，不再有明显 3 秒停顿。
4. 在清单勾选一部无状态视频，确认自动收藏生效（含评分条尚未注入的早期时刻）。

## 5. 执行验证记录

### 执行环境
Windows x64、Bun 1.4.5、Vite 8.2.1、Vitest 4.1.10、ESLint 10.8.1、Stylelint 17.14.1、TypeScript 6。未安装新依赖。

### 验证命令
1. `bunx tsc -b`
2. `bun run lint && bun run lint:css`
3. `bunx vitest run`（定向：filter-live-sync / lp-filter-compose / vlt-watch-removal / car-list-ops-match / filter-chip-interactions / site-tag-filter / weekly-recommend-* / vlt-live-sync / dpb-rating-revision / stf-score* / list-mount / storage-cache-invalidation）
4. `bun run build`
5. `bun run check:structure && bun run check:selectors && bun run check:docs && bun run check:version`
6. `NODE_OPTIONS="--localstorage-file=<temp>" bun run test`（全量回归）

### 实际输出
- `tsc -b`：通过（无输出）。
- `lint` / `lint:css`：通过，0 errors / 0 warnings。
- 定向测试：18 个文件 / 132 项通过（含新增 9 项）。
- 全量测试：**83 个文件 / 987 项中 985 项通过**；仅 `tests/setting/backup-extra-restore.test.ts` 2 项失败，为 doc/70、doc/71 已记录的 Node v26 原生 `localStorage` 与 `Storage.prototype.setItem` spy 差异（与本轮改动无关，`backup-extra-storage.ts` 未修改）。
- `build`：通过，`dist/monkey-jhs-disassemble.user.js` 约 1.51 MB（gzip ≈ 387 kB）；仅第三方 `layer.css` 既有 IE hack 告警。
- `check:structure`：OK（431 files, 72 dirs）；`check:selectors`：OK（241 literals）；`check:docs`：OK（44 plugins / 70 core files）；`check:version`：OK（1.53.1 = 1.53.1）。

### 验证结论
静态检查、构建与定向回归全部通过，可投入真实站点验收。

### 已知限制
1. 未在真实登录态浏览器做像素级验证；需按 §4 在实站确认。
2. 清单变更「服务端确认 → 权威回查 → 本地提交」的顺序按既有契约保留，因此该链路的网络往返数未变；本轮只去除了空等待与重复数据复制。