# 降低 MissAV 收藏全量同步并发与请求速率

> **文档类型**：变更记录
> **文档状态**：✅ 已执行
> **影响范围**：`src/plugins/car-status-sync/missav-saved-sync.ts`、`tests/missav-vlt-and-saved.test.ts`
> **前置文档**：[`04-missav-sync-speed-badge-tooltip-and-filter-dnd.md`](04-missav-sync-speed-badge-tooltip-and-filter-dnd.md)、[`09-missav-saved-wipeout-guard-and-variant-priority.md`](09-missav-saved-wipeout-guard-and-variant-priority.md)
> **替代文档**：无（收紧 04 的并发同步速率参数）
> **生效版本**：v2.22.14

## 1. 背景

v2.9.2 引入 6 路并发抓取且并发池内无启动间隔（0ms 突发），用户反馈 MissAV 收藏全量同步过快会触发站点拦截/限流。

## 2. 方案与参数变更

| 参数 | 变更前 | 变更后 | 说明 |
| :--- | ---: | ---: | :--- |
| `SAVED_FETCH_CONCURRENCY` | `6` | `2` | 默认并发上限，减少同时在途 HTML 请求 |
| `RATE_LIMIT_CONCURRENCY` | `2` | `1` | 命中 `429`/`503` 立即退回串行 |
| `DEFAULT_REQUEST_GAP_MS` | 无（`0ms`） | `350ms` | 并发池相邻两次请求启动最小间隔，可通过 `options.requestGapMs` 覆盖 |
| `RATE_LIMIT_REQUEST_GAP_MS` | 无 | `800ms` | 命中 `429`/`503` 后后续发包 / 串行间隔下限（受 `retryDelayMs` 封顶） |
| `DEFAULT_RETRY_DELAY_MS` | `600ms` | `1500ms` | 线性退避基数（第 1/2 次重试分别等待 `1.5s` / `3.0s`） |
| `SERIAL_FETCH_DELAY_MS` | `60ms` | `350ms` | 无总页数线索或末页续抓的串行页间节流，与并发启动间隔对齐 |

此外将 `onRateLimited` 回调统一接入首页与串行尾页，保证任何阶段命中 `429`/`503` 都会收紧剩余请求速率。

## 3. 耗时估算

按历史实测约 46 页估算：45 个后续分页受 `350ms` 启动间隔限制，理论请求发出耗时约 16–20s（叠加真实网络 RTT；若触发 `429`/`503` 则自动降至串行并按 `1.5s / 3.0s` 退避），仍在 `progressToast` 的 `120s` 显示窗口内。

## 4. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/car-status-sync/missav-saved-sync.ts` | 收紧并发与节流常量，新增 `requestGapMs`、`nextLaunchAt` 发包间隔控制与全阶段 `onRateLimited` 联动，同步更新注释与 JSDoc |
| `tests/missav-vlt-and-saved.test.ts` | 原并发测试断言改为严格上限 `2`；现有快速替身用例显式传 `requestGapMs: 0`；新增发包最小间隔与命中 `429` 降为串行收敛 2 条回归用例 |

## 5. 执行验证记录

- `vitest run tests/missav-vlt-and-saved.test.ts`：33/33 通过。
- `bun run build`：通过（`dist/monkey-jhs-disassemble.user.js` `@version 2.22.14`）。
- `bun run lint`：通过。
- `check:version`：通过（`userscript 2.22.14 = package.json 2.22.14`）。
- `check:docs`：通过（`271` 链接、`23` 目录 README、`15` 主题目录 / `199` 编号文档）。
- `check:structure` / `check:arch` / `check:alias`：全部通过（503 文件 / 99 目录 / 581 模块 / 0 违规 / 8 别名一致）。
- 残余风险：未在真实登录态 MissAV 线上环境实测 WAF/限流阈值，后续若仍被拦截可通过 `DEFAULT_REQUEST_GAP_MS` 或 `SAVED_FETCH_CONCURRENCY` 进一步下调（改为纯串行）。
