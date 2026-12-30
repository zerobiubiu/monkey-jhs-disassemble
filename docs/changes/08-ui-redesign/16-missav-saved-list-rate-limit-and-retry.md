# 16 · 本地「MissAV 收藏清单」限流保护与自动重试加固

> **状态**：已执行
> **生效版本**：v2.23.1
> **影响范围**：`src/plugins/car-status-sync/javdb-saved/missav-saved-list-search.ts`、`missav-saved-list-page.ts`、`src/components/car-status-sync/missav-saved-list.tsx`、`src/styles/car-status-sync/javdb-missav-saved.css`

## 背景

真实登录态实测（189 部 / 第 1 页命中 17 部后）触发 `HTTP 429` 自动暂停。排查发现两处放大风控的问题：

1. `missav-saved-list-page.ts` 原为并发 `2`、间隔 `600ms`；
2. `missav-saved-list-search.ts` 复用 `fetchJavdbPageHtml`，而该函数内部对 `429/502/503/504` 会以 `400ms / 800ms` 立即连发 3 次重试，且不解析 `Retry-After`，导致单条触发 429 后 1.2s 内又补打 3 次。

## 方案

1. **单次可中止请求 + 细化拦截语义**（`missav-saved-list-search.ts`）：
   - 改为单次同源 `fetch('/search?q=<番号>&f=all', { credentials: 'include', cache: 'no-store', signal })`，不在底层快重试；
   - 新增 `parseRetryAfterMs()`（兼容秒数与 HTTP 日期）；
   - HTTP `429` / `503` 返回 `{ status: 'rate-limited', retryAfterMs?, reason }`；
   - HTTP `403` / `401` / `cf-mitigated` / Cloudflare 挑战 / 登录页 / 未识别 HTML 返回硬拦截 `{ status: 'blocked', reason }`，绝不自动重试、绝不写入 `miss` 缓存；
   - 其余网络异常 / HTTP 5xx 返回 `{ status: 'error', reason }`。
2. **严格串行限流与自适应降速**（`missav-saved-list-page.ts`）：
   - 并发上限收紧为 `1`（严格串行）；
   - 基础请求间隔 `1800ms + 0~700ms` 随机抖动；
   - 每连续发出 `10` 次网络请求强制休息 `6~8s`（防均匀高频）；
   - 命中 `429` / `503` 时间隔按 `×1.5` 升档（上限 `8s`），连续成功 `10` 次后才按 `×0.85` 缓慢恢复至基础间隔。
3. **自动退避重试与账号保护停机**：
   - `429` / `503` 无 `Retry-After` 时按 `15s → 30s → 60s`（加 `0~3s` 随机抖动）倒计时自动重试；
   - 有 `Retry-After` 时取 `max(5s, retryAfterMs)`（加抖动）；若超过 `180s` 则直接暂停并提示服务端等待时长；
   - 连续 `4` 次触发限流（期间零成功）或单条退避次数耗尽时自动停机保护账号；
   - 瞬时网络 / 5xx 错误最多自动重试 2 次（`4s → 10s`）；
   - 冷却截止时间与当前降速间隔持久化到 `localStorage`（`jhs_msl_cooldown_until` / `jhs_msl_gap_ms`），刷新页面仍继续倒计时冷却；单卡「重试」统一复用 `startQueue`（运行中插队保并发 1、空闲时走冷却/间隔/`minRetryAfterMs` 钳位/停机保护），且 `retryMissesOnPage` / `refreshCurrentPage` / `handleClearCache` 在异步删缓存后复查 `supervisor.aborted`。
4. **倒计时与节奏透明化**（`missav-saved-list.tsx` / `javdb-missav-saved.css`）：
   - 工具栏显示 `串行 · 间隔 X.Xs`；
   - 冷却/批间休息期间展示实时秒级倒计时提示条，点「暂停查询」可立即中止。

## 实施（改动文件清单）

- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-search.ts`
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-rate-limit.ts`（新增：限流/退避常量与冷却持久化辅助，避免单文件超 800 行）
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`
- `src/components/car-status-sync/missav-saved-list.tsx`
- `src/styles/car-status-sync/javdb-missav-saved.css`
- `tests/missav-saved-list.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md`

## 执行验证记录

- **执行环境**：Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1`
- **验证命令与实际输出**：见本轮回复（覆盖 `vitest`、`lint`、`lint:css`、`check:selectors`、`check:docs`、`check:version`、`check:arch`、`check:structure`、`build`）。
- **已知限制**：
  1. 当前限流阈值（`1.8–2.5s` 串行 + 每 10 次休息 `6–8s` + `15/30/60s` 退避）为保守经验值，未在登录态 189 部全量场景复测是否还会命中 `429`；
  2. `OtherSitePlugin` 预加载请求仍独立运行，但不针对 JavDB 搜索页。

## 后续验证建议

1. 升级到 `v2.23.1` 后重新打开「MissAV 收藏」，观察第 1 页剩余 23 部是否平滑串行补齐、批间休息与遇到 `429` 时是否按倒计时自动重试并拉大间隔；
2. 若 189 部全量仍频繁触发 `429`，可将 `MSL_BASE_GAP_MS` 调升至 `2500–3500ms` 或减小 `MSL_BATCH_SIZE`。
