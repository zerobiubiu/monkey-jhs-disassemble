# 158 修复 gmRequest 默认参数导致的 X-JD v2 无效签名

> **文档类型**：🧾 变更记录 / 修复
> **文档状态**：✅ 已执行
> **影响范围**：移动端 App API 全部请求（评论区、相关清单、FC2、热播、Top250、登录验证码）
> **前置文档**：[`157-javdb-app-api-xjd-v2.md`](157-javdb-app-api-xjd-v2.md)
> **替代文档**：无
> **生效版本**：v2.19.4

## 1. 背景

v2.19.3 迁移 X-JD v2 后，Bun 直连真实接口验证通过（当时用自定义 `gmHttp` 替身转发 fetch），
但真实浏览器安装构建后详情页仍显示「获取评论失败 / 获取清单失败」。

复现：改用项目真实 `GmHttp` 类（`src/platform/net/gm-http.ts`）并接到 `GM_xmlhttpRequest` 模拟器
发现服务端对设备登记返回 `InvalidAppKey`（「无效的签名」）：

```text
GM REQ POST https://jdforrepam.com/api/v2/devices data={} ...
GM RESP 200 {"success":0,"action":"InvalidAppKey","message":"无效的签名","data":null}
```

根因在 `GmHttp.gmRequest` 的参数默认值：

```ts
async gmRequest(method, url, data: ... = {}, queryParams = {}, headers = {}, ...) {
    const requestData = data || undefined;
    GM_xmlhttpRequest({ ..., data: requestData });
}
```

`javdb-app-api.ts` 的 `sendOnce` 对无请求体的调用传了 `undefined`，被默认参数接住变成 `{}`；
`{}` 为 truthy，`requestData` 保留为对象并被 Tampermonkey 作为请求体/参数发出（`[object Object]`）。
而签名按空串计算 `sha256(body)`，实际发送内容与签名不一致，服务端一律判 `InvalidSignature` /
`InvalidAppKey`，插件 catch 后展示「获取评论失败 / 获取清单失败」。

## 2. 方案

`sendOnce` 调用 `gmHttp.gmRequest` 时第三参数显式传 `body ?? null`：`null` 不会被默认参数改写，
且 `data || undefined` 将其归一为 `undefined`，GET 无 body、设备登记 POST 无 body 均与签名一致。

## 3. 实施（修改文件清单）

| 文件 | 变更 |
| --- | --- |
| `src/platform/net/javdb-app-api.ts` | `sendOnce` 的 `gmRequest` 第三参数由 `body` 改为 `body ?? null`，并注释默认参数陷阱 |
| `tests/fc2-app-auth.test.ts` | 断言设备登记与 GET 调用传给 `gmRequest` 的 `data` 为 `null` |
| `vite.config.ts`、`package.json`、`CHANGELOG.md` | 版本 v2.19.4 与变更日志 |
| `docs/README.md` | 新增本文档索引 |

## 4. 执行验证记录

### 执行环境

2026-12-17，Windows，仓库现有 Bun 1.4.5 / TypeScript 6 / Vite 8 / Vitest 4 / ESLint / Stylelint。
真实网络探测仅访问 `jdforrepam.com` 公开接口（设备登记 / 评论 / 相关清单 / 验证码），未登录账号。

### 真实 GmHttp 联调（修复后）

将真实的 `src/platform/net/gm-http.ts` `GmHttp` 实例挂到全局，`GM_xmlhttpRequest` 用 fetch 模拟，
加载修复后的 `javdb-app-api.ts`（临时副本绕过 Bun 模块缓存）实跑：

| 请求 | 结果 |
| --- | --- |
| `POST https://jdforrepam.com/api/v2/devices` | `data=undefined`（不再发出 `{}`），登记成功 |
| `appGet('/api/v1/movies/QVv4n/reviews', { page: 1, sort_by: 'hotly', limit: 20 })` | `success=1`，返回 2 条评论 |
| `appGet('/api/v1/lists/related', { movie_id: 'QVv4n', page: 1, limit: 20 })` | `success=1`，返回 20 个相关清单 |
| `appPostForm('/api/v1/auth/captcha', {})` | `success=1`，`captcha_type=image`（请求体为编码后的表单串） |

### 命令与实际输出

| 命令 | 实际输出或关键摘录 | 结论 |
| --- | --- | --- |
| `bun run build` | `641 modules transformed`；`dist/monkey-jhs-disassemble.user.js 2,191.12 kB │ gzip: 541.15 kB`；产物 `@version 2.19.4` | 通过 |
| `bun run lint` / `bun run lint:css` | 无输出，退出码 0 | 通过 |
| `bunx vitest run tests/fc2-app-auth.test.ts` | 1 文件 / 10 用例通过 | 定向通过 |
| `bun run test` | `Test Files 137 passed (137)`；`Tests 1497 passed (1497)` | 全量通过 |
| `bun run check:structure` | `OK (493 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| `bun run check:arch` | `OK (569 modules, 493 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)` | 通过 |
| `bun run check:alias` | `OK (8 个架构别名在三处一致)` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 98 core files)`；`check-doc-links: OK (192 个文档链接有效; 157 个编号文档已入索引; 分类目录 README 齐备)` | 通过 |
| `bun run check:version` | `OK (userscript 2.19.4 = package.json 2.19.4)` | 通过 |
| `bun run check:selectors` | `OK (79 files, 235 literals; 0 file(s) below baseline)` | 通过 |
| 最终真实 GmHttp 联调 | `reviews=1/2`、`related=1/20`、`captcha=1/image` | 通过 |

### 已知限制

- 真实浏览器 Tampermonkey 内的最终验收需重新安装 v2.19.4 构建产物后确认；
- 仍需登录令牌的端点未用真实账号复测（同 doc/157）。
