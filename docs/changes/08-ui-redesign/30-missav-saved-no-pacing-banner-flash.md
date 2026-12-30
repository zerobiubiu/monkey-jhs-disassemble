# 30 · 消除常规短间隔导致的「限流保护」提示条闪烁

> **状态**：已执行
> **生效版本**：v2.25.9
> **影响范围**：`plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`

## 背景

`v2.25.7` 将默认间隔调至 `1–3s` 后，每发一次请求就会调用 `waitWithCountdown()` 挂载蓝色「限流保护：平滑限流间隔中」提示条，1–2 秒后请求发出又立刻卸载，导致顶部提示条不断闪烁、并将下方整片瀑布流每 2 秒上下顶动约 `34px`。

## 方案

- `awaitCrossTabGates()` 对常规短间隔（`waitMs < 10_000`）改为静默 `await sleepAbortable(waitMs, signal)`（仍遵守跨标签 `jhs_msl_next_launch_at`），不挂载横幅、不每秒重建 header；
- 真正的冷却窗口、分钟配额等待、`429/503` 退避及 `>= 10s` 降速间隔仍保留倒计时提示条；
- 右侧常驻 `paceLabel` 继续显示 `串行 · 随机 1–3s · 近1分 X/20`。

## 实施（改动文件清单）

- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`
- `tests/missav-saved-list.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md`

## 执行验证记录

- **执行环境**：Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1`
- **验证命令与实际输出**：见最终回复。
