# 18 · 本地「MissAV 收藏清单」平滑随机限流与滚动配额

> **状态**：已执行
> **生效版本**：v2.23.3
> **影响范围**：`src/plugins/car-status-sync/javdb-saved/missav-saved-list-rate-limit.ts`、`missav-saved-list-page.ts`、`src/components/car-status-sync/missav-saved-list.tsx`

## 背景

v2.23.1 的 `1.8–2.5s` 串行 + 「每 10 次休息 6–8s」在真实登录态下仍请求过快、节奏偏固定（请求一波歇一波），导致用户账号触发封禁/风控。同时打开清单页即自动开跑也增加了误触发风险。

## 方案

1. **默认零自动请求**：`start()` 与 `updateIndex()` 改为 `rebuildPageView(false)`，打开页面仅展示本地缓存（依赖 v2.23.2 浏览时实时收集）；只有用户显式点击「开始补查」等动作才发起网络请求。
2. **平滑随机单次间隔（取消波浪模式）**：移除 `batchSize` / `batchPauseMs`，每条请求后按 `[currentGapMs, currentGapMaxMs]` **均匀随机**采样间隔（默认 **`8–15s`**，平均约 5 次/分钟），并将 `nextLaunchAt` 持久化至 `localStorage`（`jhs_msl_next_launch_at`），跨刷新/跨翻页继续等待剩余间隔。
3. **滚动时间窗硬配额**（持久化 `jhs_msl_request_log`，仅保留近 1 小时时间戳）：
   - 近 1 分钟上限 **`6` 次**：达到上限平滑等待最旧请求滑出 60s 窗口；
   - 近 1 小时上限 **`40` 次**：达到上限直接停机保护账号。
4. **更保守的 429/503 处理**：
   - 默认仅允许 **1 次**长退避自动重试（`60s + 0~30s` 随机抖动；若有 `Retry-After` 则取 `max(30s, retryAfterMs)`，超过 `180s` 直接停机）；
   - 命中限流时间隔按 `×1.8` 拉大（上限 **`30–60s`**），连续成功 `15` 次才缓慢恢复；
   - 连续 **2 次**限流即停机并写入 **`10 分钟`** 冷却保护（`jhs_msl_cooldown_until`）。
5. **透明 UI**：工具栏实时展示 `串行 · 随机 8–15s · 近1分 X/6 · 近1时 Y/40`，并提示页面不再自动发起请求。

## 实施（改动文件清单）

- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-rate-limit.ts`
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`
- `src/components/car-status-sync/missav-saved-list.tsx`
- `tests/missav-saved-list.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md`

## 执行验证记录

- **执行环境**：Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1`
- **验证命令与实际输出**：见最终回复（覆盖定向单测、`lint`、`lint:css`、`check:selectors`、`check:docs`、`check:version`、`check:arch`、`check:structure`、`build`）。
- **已知限制**：默认 `8–15s` 随机间隔、6 次/分、40 次/时仍为保守经验值，不能保证平台永不风控；强烈建议优先靠平时正常浏览实时收集缓存，少用主动补查。
