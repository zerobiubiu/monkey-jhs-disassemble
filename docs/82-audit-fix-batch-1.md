# 82 — 按 doc/81 审计修复第一批（22 条 P1 全部 + P2 行为类）

> **文档类型**：🧾 变更记录
> **文档状态**：✅ 已执行
> **影响范围**：路由迁移、资源生命周期、存储/修订号、结算与编辑、跨站/瀑布流、对比度与无障碍（78 个源文件）
> **前置文档**：`81-uiux-implicit-bug-audit.md`（审计清单）
> **替代文档**：无（剩余 P2/P3 见 doc/81，留待后续批次）
> **生效版本**：v1.53.7

## 1. 背景

用户授权按 doc/81 审计清单直接修复（「不需要分批……按顺序修复完」，并明确「确保项目不要崩溃，不是让你乱改」）。本轮为**第一批**：全部 22 条去重后 P1 + 行为类 P2 + 安全的小 P3；修复完成后用 3 个独立代理对全部改动文件做回归复核（r1/r2/r3），复核发现的问题已一并修复。

## 2. 修复清单（按批次）

### 2.1 批次 A：旧路由迁移（P1-21/22 + 同源 9 处）

站点已把 `/advanced_search` 改为 `/search_advanced`（doc/69 实测旧路径 404），此前只迁移了 Top250。

| 文件 | 改动 |
|------|------|
| `hit-show-plugin.tsx`、`hit-show-tool-bar.tsx` | 热播入口与日/周/月切换迁移到 `/search_advanced`（修复热播整体不可用） |
| `nav-search-box.tsx` | 「進階檢索」入口迁移；输入框/下拉恢复可见焦点环 |
| `fc2-plugin.tsx`、`fc2-by-123av-plugin.tsx` | FC2/123Av 导航 href、页面识别、tabs 判重迁移；识别改用 `pathname + URLSearchParams.get('type')` 精确匹配（避免 `type=30` 误命中） |
| `auto-page-plugin.ts` | 自动翻页白名单迁移 |
| `fold-category-plugin.tsx`、`list-page-plugin.tsx` | 增强页排除守卫迁移 |
| `nav-bar-plugin.tsx` | `/search` 判定改为 `pathname === '/search'`（不再把 `/search_advanced` 当检索结果页） |
| `page-context.ts` | 保留旧路由匹配并注释原因（不并入现行路由：增强榜单页会被误归为 list，导致列表插件越界执行） |

### 2.2 批次 C：资源生命周期与提示可见性

- `task-supervisor.ts`：定时器条目记录注册 ID，`removeEntry` 按 ID 精确移除（原用函数源码文本匹配，只增不减）。
- `logger.tsx`：面板折叠时也执行容量淘汰；淘汰上限归一为正整数（复检发现负值会死循环，已修）。
- `util-dom.ts`：`rightClick` 按「容器 + 选择器」幂等（原每次预览累积委托→右键 N 次屏蔽确认）。
- `vlt-toast.tsx`：溢出 toast 提升时移除 `--stacked` 类并 append 到容器；点击溢出项提升被点项；容器补 `role=status`/`aria-live`。
- `fav-sync-bind.ts`：引擎订阅一次、DOM 绑定每次以命名空间重绑；二次打开设置弹窗后按钮仍可用。
- `list-page-plugin.tsx`：`channel-refresh` BroadcastChannel 存字段并在 destroy 关闭。

### 2.3 批次 E：跨站与瀑布流状态

- `car-status-db.ts`：删除主键与 upsert 同口径（`normalizeCarNum(...,'upper')`）；删除事务失败改为 reject（不再吞错推进修订号）。
- `missav-renderer.ts` + `missav-status-tag-plugin.ts`：记录不存在时移除残留徽标、整页空 map 也执行渲染；增量应用后立即重渲染；卡片观察器/防抖定时器纳入 destroy 清理。
- `missav-auto-page-plugin.ts` / `ap-scroll.ts`：「加载全部」先等在途加载落地、失败态先 `retry()`；修复死重试与误报「已全部加载」。
- `page-sort-plugin.ts`：「恢复原始顺序」把无索引的新卡按 DOM 顺序追加在已标记项之后并补打索引（不再整页新卡跳到最前）。

### 2.4 批次 D：结算与编辑正确性

- `car-list-ops.ts` + `history-plugin.tsx`：`updateCarInfo` 接受 filter/hasDown，空状态保留原值；编辑写失败提示且不关窗；移除残留 `console.log`。
- `util-retry.ts` + `base-panel.tsx`：重试次数归一为至少 1 次（原 0 次静默返回 undefined），设置输入 `min=1`。
- `dpb-rating-api.tsx`：快捷拉黑 busy 在成功（关页被拒）、失败、普通错误路径全部释放。
- `lr-journal.ts` / `lr-execute.ts` / `lr-panel.tsx`：恢复日志新增计划身份签名（续传校验、不一致拒绝）；续传沿用原会话 ID；撤销按 confirmed/rejected/unknown 与服务端回执结算；权威回查返回 null 不再当作已移除/已加回；merged 状态保留 suspended；连续失败暂停后恢复续传入口。
- `blacklist-add.tsx` / `blacklist-scraper.tsx`：分页链接仅在顶层入口重置（修掉复检发现的「多页后跳转链接为空」回归）；无链接时不弹 undefined/残留跳转；解析 0 条但存在下一页时抛错，避免静默漏抓。
- `blacklist-data.tsx`：`name/url` 缺省用空串（不再非空断言崩溃）。
- `new-video/edit-actress.tsx`：`updateFavoriteActress` 的 false/void 判定修正（原假成功/假失败颠倒）。
- `magnet-hub-plugin.tsx`：复制委托命名空间重绑；原始文案只记录一次（不再把「已复制」当原文）。
- `fc2-plugin.tsx` / `fc2-123av/fc2-detail.tsx`：长图占位在「插件缺失/抛错」时移除，成功/回退路径保留（`addImg` 的写入目标即占位容器，复检发现的 P1 回归已修）；磁力请求补 app Bearer 头。

### 2.5 批次 B：存储与修订号

- `storage-migrations.ts`：`|| []` 不再作用在 Promise 上（缺键时迁移链中断）。
- `storage-revision.ts`：修订号改为「时间戳下限 + 自增」单调值（修复长寿命页面丢弃新页面广播、跨会话不可比）。
- `favorite-actress-ops.ts` / `blacklist-car-list-ops.ts` / `keyword-ops.ts`：写路径回写本地缓存；修订号移至全部写入之后；前缀匹配与番号大小写开关同口径。
- `blacklist-ops.ts`：增删改加写锁；未提供的可选字段不再被覆盖成 undefined。
- `storage-manager.ts`：`getSetting` 支持读回显式假值（false/0/空串）；`saveSettingItem` 整份读改写加锁。
- `persistent-data-backend.ts`：打开失败不再永久缓存 rejected Promise；`persistent-data-store.ts`：`refreshNamespace` 回放刷新期间的本页写入/删除。
- `sync-intent-journal.ts`：意图日志等落盘再返回；调用方 await。
- `webdav.ts`：Basic 认证支持非 Latin-1 凭证；请求 30s 超时。
- `backup-restore.ts`：补偿比较把 undefined/null 归一后再比对。
- `car-num.ts` + `car-list-ops.ts`：保持「空白差异视为不同番号」的既有契约，改为清除已读路径不单方面 trim（消除键空间不对称）。

### 2.6 批次 F/G：交互、对比度与无障碍

- `lp-batch.tsx`：批量拉黑二次确认（带 pending 守卫）；确认逻辑拆分 `doRunBatch`。
- `tooltip.ts`：键盘 focusin/focusout 显示与隐藏；滚动清理游离提示。
- `viewer.ts`：空格不再关闭图片查看器（Escape 保留）。
- `util-popup.ts`：确认框视口钳制；ESC/关闭经 `end` 兜底补发 onCancel（修复依赖取消回调的流程卡死）。
- `util-clipboard.ts`：复制失败给出可见错误（不再「假已复制」）。
- `util-sort.ts`：两键均空时继续下一排序键；`nullsFirst` 方向与命名一致。
- `util-retry/gm-http`：分块下载仅接受 206；表单键值 URL 编码。
- `jsx-to-string.ts`：URL 协议校验去除内部空白/控制字符后再判定。
- `toast.ts`：消息按纯文本渲染（`escapeMarkup`）。
- `gfriends.ts`：错误以字符串提示；头像源 fetch 15s 超时。
- `base-plugin.ts`：无码判定兼容简体；`allName` 为空时 name 回退空串。
- `nav-bar-plugin.tsx` / `nav-search-box.tsx`：焦点可见性修复。
- `setting-plugin.css`：`.jhs-btn` 语义色白字对比度全部校准到 ≥4.5（primary #4a73b0 4.81 / success #15803d 5.02 / danger #dc2626 4.83 / pink #be185d 6.04 / muted #2f6f9f 5.39；mint/neutral 改深色文字 5.01/7.68），hover 改 `filter: brightness(0.92)`，危险描边改 `#dc2626`。
- `fc2-plugin.css`：登录卡按钮对比度 3.68→4.81；登录按钮绑定命名空间化。
- `dpb-rating.tsx`：评分星星 `role=button`/`tabindex`/`aria-label`/`aria-pressed` + Enter/Space 激活，且键盘激活尊重 busy 锁。
- `setting-form-load.ts` / `setting-form-bind.ts` / `setting-plugin.tsx`：保存前等待表单填充完成（`formReady`，失败被捕获）；侧栏切换同步 `aria-selected` 与 roving tabindex；保存时清除旧版明文 `backupPassword`。

## 3. 复检（3 个独立代理，覆盖全部 78 个改动文件）

| 代理 | 结果 | 发现并已修复 |
|------|------|--------------|
| r1（core/存储/工具） | P1×1、P2×5、P3×20 | **P1**：`clogMsgCount` 负值使 `while(logs.length > limit)` 永不退出 → 上限归一为正整数；P2/P3 中与本次改动相关的项已处理 |
| r2（插件域） | P2×12、P3×16 | **回归**：黑名单分页重置递归导致多页后跳转链接为空 → 仅顶层重置；另修：删除请求登录重定向误判成功、`deleteLocalCars` 吞错、MissAV 加载全部未等在途、观察器/定时器清理、历史 FC2 缺 url 崩溃、历史更新无错误处理、批量确认 pending 守卫、建单超时归 unknown |
| r3（列表/设置/详情） | P1×1、P2×8、P3×16 | **P1**：FC2 缩略图占位被提前移除（`addImg` 写入目标即该占位）→ 成功/回退保留、仅抛错/插件缺失移占位；另修：FC2 磁力补 Bearer、`formReady` 捕获、VLT 权威回查 null 语义（执行与撤销）、`utils.q` ESC 取消兜底、筛选下拉焦点、星星 busy/aria、hover 过渡、FC2 登录按钮对比度 |

## 4. 执行验证记录

### 执行环境

Windows 11（win32 10.0.26300）、Git Bash、Bun 1.4.5、Node v26.14.0；基线 v1.53.7。

### 验证命令

- `bun run build`（tsc -b && vite build）
- `bun run lint` / `bun run lint:css`
- `bun run test`（全量 Vitest）
- `bun run check:structure` / `check:docs` / `check:selectors` / `check:version`
- 产物版本头核对；3 个独立复检代理（只读）

### 实际输出

- 构建：`✓ 441 modules transformed`，产物 `dist/monkey-jhs-disassemble.user.js`（gzip ≈394 kB），`@version 1.53.7`。
- ESLint / Stylelint：0 errors / 0 warnings。
- 全量测试：**87 文件通过 / 2 文件失败；994 用例通过 / 30 失败**——失败仍为 `backup-extra-restore` 与 `weekly-recommend-preload` 的存量 jsdom `localStorage` 环境问题（此前已用 HEAD 对照取证，与本次无关）；`car-list-write-lock` 的两处「精确 +2」断言已按时间戳修订号语义改为 ≥2 并全过。
- `check-structure: OK (433 files, 74 dirs)`；`check-doc-catalog: OK (44 plugins [5 flagged], 71 core files)`；`check-site-selectors: OK (81 files, 240 literals)`；`check-version-sync: OK (1.53.7 = 1.53.7)`。
- 复检：3 组共 2 个 P1 回归、约 25 条 P2/P3 与改动相关，均已修复并复跑构建/lint/定向测试通过。

### 验证结论

第一批修复范围内验证全部通过；P1 清零；复检未发现未修复的新 P1。

### 已知限制

1. 无浏览器自动化：登录后路由、跨站同步、压实恢复、FC2 弹窗等需实机复验（附录 r1/r2/r3 报告中的「疑似需实测」项）。
2. 修订号改为时间戳后，精确步长断言不再成立（已更新测试）；若外部依赖具体数值需另行确认（当前无）。
3. 仍未修复的 P2/P3（约 110 条 P2 + 400 条 P3）保留在 doc/81：
   - 设计决策类（暗色适配细项、徽标洗底对比度、op-sync 文本色、勾选框热区）；
   - 需真实响应/设备确认（VLT status<400 语义、简体评分文案、iframe ESC、MissAV 路径启发式）；
   - 移植保真冻结面；
   - 依赖较大重构的项（进度窗焦点保持、观察器 destroy 矩阵、Git 备份 N+1）。
4. FC2 缩略图回归未做真实浏览器复现（静态修复：成功路径保留占位容器）。

## 5. 后续验证建议

1. 热播页：从导航/热播入口进入，确认不再 404、日周月切换可用；「進階檢索」可打开。
2. FC2：弹窗缩略图正常显示（成功/失败回退/插件缺失三种路径）；磁力在登录移动端后可加载（Bearer）。
3. 批量拉黑：确认框只出现一次；确认后写入与刷新正常；取消不再叠加。
4. 设置：打开后立即保存不覆盖空值；关闭再打开「收藏同步」四个按钮均可用；侧栏键盘方向键与焦点环正常。
5. 跨站：在 JavDB 取消/删除状态后 MissAV 卡片徽标即时消失；「加载全部」失败后点击重试可继续。
6. 压实：计划变化后续传被拒绝并提示；执行/撤销中止时不再显示「完成」。