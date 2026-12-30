# 28 · 调整本地清单补查默认限流参数

> **状态**：已执行
> **生效版本**：v2.25.7
> **影响范围**：`plugins/car-status-sync/javdb-saved/missav-saved-list-rate-limit.ts`、`missav-saved-list-page.ts`

## 背景

用户确认原默认限流（`8–15s` 随机间隔、`6/分`、`40/时`）补查等待过久，要求调整为：`1–3s` 随机间隔、每分钟上限 `20` 次、取消每小时上限。

## 方案

- `MSL_BASE_GAP_MS`：`8_000` → **`1_000`**，`MSL_BASE_GAP_MAX_MS`：`15_000` → **`3_000`**；
- `MSL_MAX_REQUESTS_PER_MINUTE`：`6` → **`20`**；
- `MSL_MAX_REQUESTS_PER_HOUR`：`40` → **`0`**（`computeQuotaState()` 与顶部展示均已按 `> 0` 门控）；
- 保留 429/503 降速（`× 1.8`，封顶 `30–60s`）、单次退避重试（`60s + 0~30s`）、连续 2 次停机冷却 `10 分钟` 与硬拦截零重试停止机制。

## 实施（改动文件清单）

- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-rate-limit.ts`
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`
- `tests/missav-saved-list.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md`

## 执行验证记录

- **执行环境**：Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1`
- **验证命令与实际输出**：见最终回复。
