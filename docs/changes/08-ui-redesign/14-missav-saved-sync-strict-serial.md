# MissAV 收藏全量同步改为严格串行与 403 提示增强

> **文档类型**：变更记录
> **文档状态**：✅ 已执行
> **影响范围**：`src/plugins/car-status-sync/missav-saved-sync.ts`、`src/plugins/car-status-sync/missav-status-tag-plugin.ts`、`tests/missav-vlt-and-saved.test.ts`
> **前置文档**：[`13-missav-saved-sync-rate-limit.md`](13-missav-saved-sync-rate-limit.md)
> **替代文档**：无（进一步收紧 13 的并发度与间隔）
> **生效版本**：v2.22.15

## 1. 背景

用户诊断确认单次 `fetch('https://missav.ws/cn/saved')` 正常返回 `200`（`server: 'cloudflare'`、`cfMitigated: null`），但连续抓页时曾出现 `HTTP 403` 且报错未说明页码。为降低 Cloudflare 频率拦截概率并提升故障可定位性，用户要求改为严格串行。

## 2. 方案与参数变更

| 参数 / 行为 | v2.22.14 | v2.22.15 | 说明 |
| :--- | ---: | ---: | :--- |
| `SAVED_FETCH_CONCURRENCY` | `2` | `1` | 默认严格串行（至多 1 个请求在途） |
| `DEFAULT_REQUEST_GAP_MS` | `350ms` | `1000ms` | 相邻分页请求启动最小间隔（稳定 ≤ 1 req/s） |
| `RATE_LIMIT_REQUEST_GAP_MS` | `800ms` | `1500ms` | 命中 `429`/`503` 后后续请求间隔下限（受 `retryDelayMs` 封顶） |
| `DEFAULT_RETRY_DELAY_MS` | `1500ms` | `2000ms` | 线性退避基数（`2.0s` / `4.0s`） |
| `SERIAL_FETCH_DELAY_MS` | `350ms` | `1000ms` | 串行兜底 / 末页续抓页间节流 |
| HTTP 失败文案 | 无页码 | 带页码 | 如 `第 2 页请求收藏页失败（HTTP 403）` |
| `403` + `cf-mitigated` | 通用 403 | 安全校验提示 | 明确中止不重试、不绕过，引导刷新过校验或手动翻页补录 |
| 进度 Toast 超时 | `120s` | `300s` | 适配 46+ 页严格串行耗时（仍于 `finally` 立即关闭） |

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/car-status-sync/missav-saved-sync.ts` | 收紧默认值至严格串行与 `1000ms` 间隔；`fetchSavedPageSnapshot` 新增 `pageLabel` 与 `cf-mitigated` 安全校验提示 |
| `src/plugins/car-status-sync/missav-status-tag-plugin.ts` | 同步进度 Toast 超时由 `120_000` 调整为 `300_000` |
| `tests/missav-vlt-and-saved.test.ts` | 12 页测试断言默认峰值并发 `1`；新增 `403` + `cf-mitigated` 不重试/带页码/不清空本地库回归用例 |

## 4. 执行验证记录

- `vitest run tests/missav-vlt-and-saved.test.ts`：34/34 通过。
- `bun run build`：通过（`dist/monkey-jhs-disassemble.user.js` `@version 2.22.15`）。
- `bun run lint`：通过。
- `check:version`：通过（`userscript 2.22.15 = package.json 2.22.15`）。
- `check:docs`：通过（`272` 链接、`23` 目录 README、`15` 主题目录 / `200` 编号文档）。
- `check:structure` / `check:arch` / `check:alias`：全部通过（503 文件 / 99 目录 / 581 模块 / 0 违规 / 8 别名一致）。
- 残余风险：若目标站因 IP/会话触发 Cloudflare 校验，脚本不会绕过反爬，需用户刷新通过校验或手动翻页自动补录。
