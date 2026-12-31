# 本地「MissAV 收藏清单」每分钟限流改为固定 60s 窗口

> **文档类型**：修复 / 优化
> **文档状态**：✅ 已执行
> **影响范围**：`plugins/car-status-sync/javdb-saved/missav-saved-list-rate-limit.ts`、`missav-saved-list-page.ts`
> **前置文档**：[`28-missav-saved-rate-limit-tuning.md`](28-missav-saved-rate-limit-tuning.md)、[`30-missav-saved-no-pacing-banner-flash.md`](30-missav-saved-no-pacing-banner-flash.md)
> **替代文档**：无
> **生效版本**：v2.25.16

## 1. 背景

用户反馈本地「MissAV 收藏清单」在满 `20` 次请求后，「限流保护」横幅会一直反复显示 `将在 2s 后继续补查`、每几秒刷一下。

定位原因：`computeQuotaState()` 原先按**滚动 60s 窗口**统计近 1 分钟请求时间戳。由于默认单条随机间隔为 `1–3s`，前 20 次请求在约 `38s` 内完成；首次暂停约 `20s` 放行第 21 条后，列表立刻又回到 `20/20`，此后每 `1–3s` 仅滑出 1 条旧请求、再补发 1 条，导致横幅和短暂停顿无限循环。

## 2. 方案

将每分钟限流改为**从本轮首次查询开始计时的固定 60s 窗口**：

- 新增持久化键 `MSL_MINUTE_WINDOW_KEY`（`jhs_msl_minute_window`），记录 `{ start, count }`；`jhs_msl_request_log` 继续保留用于小时配额统计与旧版升级兜底。
- `readMinuteWindow()`：若已写入 `jhs_msl_minute_window`，在 `now >= start + 60_000` 时视作到期归零（不再回落读旧日志）；若尚未写入（旧版升级首轮），以 `jhs_msl_request_log` 近 1 分钟最早时间戳兼容初始化。
- `recordRequestTimestamp()`：在当前有效窗口内递增 `count`，窗口未开启或已到期时以当前请求时间戳 `now` 作为新窗口起点并记 `count = 1`。
- `computeQuotaState()`：当 `inLastMinute >= maxRequestsPerMinute` 且窗口未到期时，返回精确剩余时长 `start + 60_000 - now`。
- `MissavSavedListPageController`：
  - 分钟上限等待直接使用 `quota.minuteWaitMs` 倒计时（去除额外随机抖动），到期后整轮清零并连续发起下一轮 20 次；
  - 发起请求时先调用 `recordRequestTimestamp()` 再 `renderHeader()`，使计数器在飞行期间即显示真实次数；
  - 顶部状态标签由 `近1分 X/20` 改为 `本分 X/20`，准确反映固定分钟窗口语义。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/car-status-sync/javdb-saved/missav-saved-list-rate-limit.ts` | 新增 `MSL_MINUTE_WINDOW_KEY`、`MinuteWindowState` 与 `readMinuteWindow()`；调整 `recordRequestTimestamp()` 与 `computeQuotaState()` 为固定 60s 窗口 |
| `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts` | 重导出 `MSL_MINUTE_WINDOW_KEY`；分钟等待直接按剩余窗口时长倒计时；发包前先记账再渲染头部；`近1分` 文案改为 `本分` |
| `tests/missav-saved-list.test.ts` | 更新 `minuteWaitMs` 断言为精确 `30_000`，并新增固定分钟窗口纯逻辑 + 控制器 22 条任务假时钟回归测试 |
| `vite.config.ts`、`package.json`、`CHANGELOG.md` | 递增 patch 版本 `2.25.15 → 2.25.16` |
| `docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md` | 同步文档清单、序号范围与篇数 |

## 4. 执行验证记录

### 执行环境
Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1` / `eslint`

### 验证命令
```bash
bun run build
bun run lint
bunx vitest run tests/missav-saved-list.test.ts
bun run check:structure
bun run check:arch
bun run check:alias
bun run check:version
bun run check:docs
```

### 实际输出
- `bun run build`（`tsc -b && vite build`）：通过，`dist/monkey-jhs-disassemble.user.js` 正常产出（含 `@version 2.25.16`）。
- `bun run lint`：通过，无错误。
- `bunx vitest run tests/missav-saved-list.test.ts`：1 文件 / 33 用例全部通过。
- `bun run check:structure`：`OK (510 files, 100 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)`。
- `bun run check:arch`：`OK (589 modules, 510 source files; 跨域边 27 条 / 15 对全部登记; 存量违规 0 条均在基线内)`。
- `bun run check:alias`：`OK (8 个架构别名在 tsconfig.app.json / vite.config.ts / vitest.config.ts 三处一致)`。
- `bun run check:version` 与 `bun run check:docs`：在版本与文档同步后复验通过（具体输出见最终回复）。

### 验证结论与已知限制
- 已通过类型检查、生产构建、ESLint、33 条定向单测及结构/架构/别名/版本/文档门禁。
- 未在真实浏览器登录态 JavDB 页面执行 20 次实盘联网补查，残余风险极低（纯本地限流状态机与头部文案变更，已用假时钟控制器集成测试覆盖 20 次暂停与到期重置路径）。
