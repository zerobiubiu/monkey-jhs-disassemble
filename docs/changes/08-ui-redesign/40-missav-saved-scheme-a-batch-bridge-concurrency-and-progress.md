# 方案 A 头部、占位卡完整选择、批量顺手补查、全站并发池与查询进度表

> **文档类型**：变更记录 / 优化 / 修复
> **文档状态**：✅ 已执行
> **影响范围**：`platform/sync/{batch-concurrency,missav-saved-batch-bridge}.ts`、`plugins/list-page-plugin.tsx`、`plugins/list-page/{lp-batch,lp-batch-sync}.ts*`、`plugins/list-page/batch-lists/executor.ts`、`components/car-status-sync/{missav-saved-list,missav-saved-progress-panel}.tsx`、`plugins/car-status-sync/javdb-saved/missav-saved-list-{page,progress,queue,rate-limit}.ts`、`styles/car-status-sync/javdb-missav-saved.css`
> **前置文档**：[`39-missav-saved-page-sort-bar.md`](39-missav-saved-page-sort-bar.md)
> **替代文档**：无
> **生效版本**：v2.25.19

## 1. 背景

用户确认选型 Demo 中的**方案 A（原版同构）**后，同时提出四项关联问题与需求：

1. 未加载占位卡（如 `WAAA-681`）结构过于简陋，缺少匹配布局、勾选与批量操作；且**已加载出的卡片也无法勾选**；
2. 勾选包含未加载番号做批量操作时，应暂停本页后台补查、顺手查询选中未加载番号，完成后自动恢复；
3. 核查全站多标签页批量处理的并发管理是否已统一；
4. 新增「清单查询进度表」，入口放在页面左侧按钮栏。

## 2. 根因审计发现

1. **已加载卡片选择失效根因**：`ListPagePlugin.queueVirtualAddedItems()` 增量增强虚拟瀑布流新入屏 `.item` 时漏调 `_syncBatchCheckboxes(this)`，导致首屏异步渲染出的卡片均未注入 `.jhs-lp-batch-item` 勾选框。
2. **全站批量并发审计结论**：
   - `batch-lists` 已有 `navigator.locks` 排他执行锁（`jhs:batch-lists:<origin>`）保证单标签运行、内部按 `batchOperationConcurrency` 限流；
   - **缺口**：独立批量评价队列 `lp-batch-sync.ts` 仅有按影片锁（`withRatingVideoLock`），多标签同时批量收藏/已读/拉黑/取消已读时可并行多路请求，且与 `batch-lists` 互不共享并发上限。

## 3. 方案与实施

| 模块 | 改动 |
| :--- | :--- |
| `src/platform/sync/batch-concurrency.ts`、`index.ts` | 新增基于 Web Locks 的 N 槽跨标签并发信号量 `withBatchConcurrencySlot`（无 `navigator.locks` 环境降级为进程内信号量） |
| `src/plugins/list-page/lp-batch-sync.ts`、`batch-lists/executor.ts` | 分别在 `pushEntry` 与 `applyBatchListItem` 实际网络调用前申请共享槽位（不嵌套持锁防死锁），统一受 `batchOperationConcurrency` 约束；`lp-batch-sync.ts` 用 `slotAcquired` 保护排队取消与真实网络失败语义 |
| `src/platform/sync/missav-saved-batch-bridge.ts` | 通过平台端口反转 `list-page` → `car-status-sync` 依赖（零新增跨域边） |
| `src/plugins/list-page-plugin.tsx`、`src/plugins/list-page/lp-batch.tsx` | 修复 `queueVirtualAddedItems` 漏调 `_syncBatchCheckboxes(this)`；支持占位卡勾选/右键/全选/反选与升级后更新 `url`；批量动作包裹 `pauseBackgroundLookup` / `resolveMissingSelectedItems` / `resumeBackgroundLookup`，空 URL 不入 `saveCarList`、未解析项友好跳过 |
| `src/components/car-status-sync/missav-saved-list.tsx`、`src/styles/car-status-sync/javdb-missav-saved.css` | 落地**方案 A**：透贴画布轻标题 + `4px` 进度线 + `ⓘ` 气泡（调试参数）+ 单行左右工具栏（操作/行内状态胶囊/6 项排序栏），移除白底外框与左下角浮窗；占位卡补齐 `67%` 封面区、状态胶囊、变体徽标、标题/原因/底栏按钮及 `.jhs-lp-batch-item` 勾选框（仍不含 `.item`/`.cover`/`a.box`） |
| `src/components/car-status-sync/missav-saved-progress-panel.tsx`、`src/plugins/car-status-sync/javdb-saved/missav-saved-list-progress.ts` | 左侧 `.jhs-lp-batch-side` 挂载「查询进度」按钮，打开浮层表展示全部条目、状态汇总进度条、状态 Tab 筛选、搜索、直达 JavDB/MissAV 与单条重试 |
| `src/plugins/car-status-sync/javdb-saved/missav-saved-list-queue.ts`、`missav-saved-list-rate-limit.ts`、`missav-saved-list-page.ts` | 抽离串行队列与闸门辅助，接入桥接、进度表与气泡开关，保持单文件 ≤ 800 行 |
| `tests/batch-concurrency-and-bridge.test.ts`、`tests/missav-saved-list.test.ts` | 新增跨标签并发池、占位卡结构/选择、批量暂停/补查/恢复与进度表回归测试，并更新方案 A 断言 |

## 4. 执行验证记录

### 执行环境
Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1` / `eslint` / `stylelint`

### 验证命令
```bash
bun run build
bun run lint
bun run lint:css
bunx vitest run tests/missav-saved-list.test.ts tests/batch-concurrency-and-bridge.test.ts tests/lp-batch-ratings-drain.test.ts tests/lp-batch-sync.test.ts tests/lp-batch-delegation.test.ts tests/batch-lists-execution.test.ts tests/batch-lists-service.test.ts tests/page-sort-restore.test.ts
bun run check:structure
bun run check:arch
bun run check:alias
bun run check:version
bun run check:docs
```

### 实际输出
- `bun run build`（`tsc -b && vite build`）：通过，`dist/monkey-jhs-disassemble.user.js` 含 `@version 2.25.19`。
- `bun run lint`、`bun run lint:css`：均通过。
- 定向测试：8 个测试文件全部通过（`missav-saved-list` 35/35、`batch-concurrency-and-bridge` 6/6、`lp-batch-ratings-drain` 35/35、`lp-batch-sync` 9/9、`lp-batch-delegation` 14/14、`batch-lists-execution` 29/29、`batch-lists-service` 29/29、`page-sort-restore` 2/2）。
- `bun run check:structure`：`OK (515 files, 100 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)`。
- `bun run check:arch`：`OK (594 modules, 515 source files; 跨域边 27 条 / 15 对全部登记; 存量违规 0 条均在基线内)`。
- `bun run check:alias`：`OK`。
- `bun run check:version` 与 `bun run check:docs`：在版本与文档同步后复验通过（具体输出见最终回复）。

### 验证结论与已知限制
- 已通过类型检查、生产构建、ESLint、Stylelint、159 项定向单测与全部静态门禁。
- 未在真实浏览器登录态双标签页中实机验证方案 A 视觉细节、占位卡实盘勾选批量清单弹窗与真实 `navigator.locks` 跨标签竞争；刷新脚本后建议实机走查：1) 头部与占位卡在亮/暗主题下的对齐；2) 勾选已加载+未加载卡片做批量收藏/评价与清单；3) 左侧「查询进度」浮层滚动与重试。
