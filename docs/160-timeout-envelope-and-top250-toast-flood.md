# 160 修复超时错误误判为业务信封与 Top250 打开时吐司洪泛

> **文档类型**：🧾 变更记录 / 修复
> **文档状态**：✅ 已执行
> **影响范围**：`javdb-app-api` 错误判定、Top250 增强页 DOM 清理与列表过滤并发路径
> **前置文档**：[`157-javdb-app-api-xjd-v2.md`](157-javdb-app-api-xjd-v2.md)、[`158-gmrequest-null-body-fix.md`](158-gmrequest-null-body-fix.md)、[`159-app-api-endpoint-audit-and-hit-show-auth.md`](159-app-api-endpoint-audit-and-hit-show-auth.md)
> **替代文档**：无
> **生效版本**：v2.19.6

## 1. 背景与两个问题

### 1.1 超时原文被渲染进 Top250，且不重试

用户截图显示 Top250 页出现两处 `请求超时: https://jdforrepam.com/api/v1/movies/top?...` 文本。
链路分析：

1. `gmHttp.gmRequest` 超时 `reject(new Error('请求超时: ' + url))`；
2. `sendOnce` 的 catch 用 `isAppResponse(error)` 判断是否是业务信封；原实现含 `'message' in value`，而 `Error` 实例自带 `message` → 被当成 `AppResponse` 返回；
3. `requestApp` 拿到 Error 对象（`success` 为 `undefined`、`action` 为 `undefined`）不再进入重试分支；
4. Top250 拿到 `success !== 1` 走 else，把 `response.message`（超时原文）当业务 message 渲染进 `<h3>` 并置 `success = true` 结束外层重试；两个 `.movie-list` 同时渲染所以出现两次。

用户重新登录 app 账号后 Top250 已恢复；实测各端点匿名响应耗时 282–626 ms（reviews 357 / related 466 / top 282 / playback 395 / v4 325 / magnets 626），说明当时是一次真实超时，但客户端把超时错误错误地吞成业务消息。

### 1.2 刚打开 Top250 弹出一堆「提取番号信息失败」

`ListPagePlugin` 比 `Top250Plugin` 先注册。`processPlugins` 用 `Promise.all` 并发调用各插件 `handle()`：
`ListPagePlugin.handle` → `doFilter()` 是异步函数，进入后**同步**执行 `itemEls = $('.movie-list .item').toArray()` 拍下站点
`/search_advanced` 原生结果卡片快照，随后在 `filterMovieList` 的存储读取处让出；接着 `Top250Plugin.handle` 同步执行
`hookPage()`：原选择器 `$('.section .container .box').remove()` 会匹配**每张原生卡片内部的 `<a class="box">`**（标题 DOM 在其内部），
把快照里的卡片逐张拆空，随后 `.html('')` 移除原生节点。异步过滤恢复后对快照里每张拆空卡片调用
`findCarNumAndHref` → `carNum` 为空 → `failWithToast('提取番号信息失败')` 抛错；`Promise.all` 一次触发 N 个 toast。
同时 `.movie-list` 选择器命中站点原生容器和插件新增容器，`.html(html)` 会向两个容器写入相同卡片。

## 2. 方案

- **`isAppResponse`**：只认上游 JSON 信封必有的 `success` / `action` 字段并排除 `Error` 实例，不再凭 `message` 判定；超时/网络
  Error 正常抛出，由 `requestApp` 按 `httpRetryCount` 重新生成 ts/nonce/签名重试（已测每次重试 nonce 不同），最终抛给调用方走错误分支。
- **`filterMovieList`**：`processItem` 开头跳过 `!itemEl.isConnected` 的旧快照卡片——不解析番号、不计入当前页统计。
- **`Top250Plugin.hookPage`**：只移除 `.section .container > .box`（直接子级内容盒/检索表单），不触碰卡片内部 `a.box`；
  渲染前显式移除站点原生 `.movie-list`，保证页面只保留插件新建的列表容器；已拍快照的卡片内部结构保持完整，
  异步过滤解析成功、不再弹 toast，也不再重复渲染。

## 3. 实施（修改文件清单）

| 文件 | 变更 |
| --- | --- |
| `src/platform/net/javdb-app-api.ts` | `isAppResponse` 排除 `Error`，仅按 `success` / `action` 判定业务信封 |
| `src/plugins/list-page/lp-filter.tsx` | `processItem` 跳过已脱离文档的旧快照卡片 |
| `src/plugins/top250-plugin.tsx` | `hookPage` 收窄 `.box` 选择器为直接子级；渲染前移除原生 `.movie-list` |
| `tests/fc2-app-auth.test.ts` | 新增：`gmRequest` reject `Error` 不被当信封，按 3 次重试且 nonce 各不相同后抛出 |
| `tests/lp-filter-compose.test.ts` | 新增：detached 快照卡片不解析番号、不参与过滤 |
| `tests/top250-navigation.test.ts` | 新增：`hookPage` 移除原生 `.box` 与 `.movie-list`，快照卡片内部结构完整且仅剩一个列表容器 |
| `vite.config.ts`、`package.json`、`CHANGELOG.md`、`docs/README.md` | 版本 v2.19.6、变更日志与索引 |

## 4. 执行验证记录

### 执行环境

2026-12-17，Windows，仓库现有 Bun 1.4.5 / TypeScript 6 / Vite 8 / Vitest 4 / ESLint / Stylelint。
真实网络探测仅访问 `jdforrepam.com` 公开接口（无账号凭据）。

### 命令与实际输出

| 命令 | 实际输出或关键摘录 | 结论 |
| --- | --- | --- |
| `bunx tsc -b --pretty false` | 无输出，退出码 0 | 类型通过 |
| `bunx vitest run tests/top250-navigation.test.ts tests/lp-filter-compose.test.ts tests/weekly-recommend-card-processing.test.ts tests/fc2-app-auth.test.ts` | 4 文件 / 44 用例通过 | 定向通过 |
| `bun run build` | `641 modules transformed`；`dist/monkey-jhs-disassemble.user.js 2,191.53 kB │ gzip: 541.32 kB`；产物 `@version 2.19.6` | 通过 |
| `bun run lint` / `bun run lint:css` | 无输出，退出码 0 | 通过 |
| `bun run test` | `Test Files 137 passed (137)`；`Tests 1501 passed (1501)` | 通过 |
| `bun run check:structure` | `OK (493 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| `bun run check:arch` | `OK (569 modules, 493 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)` | 通过 |
| `bun run check:alias` | `OK (8 个架构别名在三处一致)` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 98 core files)`；`check-doc-links: OK (194 个文档链接有效; 159 个编号文档已入索引; 分类目录 README 齐备)` | 通过 |
| `bun run check:version` | `OK (userscript 2.19.6 = package.json 2.19.6)` | 通过 |
| `bun run check:selectors` | `OK (79 files, 235 literals; 0 file(s) below baseline — 可下调基线)` | 通过 |

### 端点耗时实测（新协议、无 token）

| 端点 | 耗时 | 结果 |
| --- | --- | --- |
| `/api/v1/movies/QVv4n/reviews` | 357 ms | `success=1` |
| `/api/v1/lists/related` | 466 ms | `success=1` |
| `/api/v1/movies/top`（`type_value=` 空） | 282 ms | `JWTVerificationError`（需登录） |
| `/api/v1/movies/top`（`type_value=all`） | 599 ms | `JWTVerificationError`（需登录） |
| `/api/v1/rankings/playback` | 395 ms | `JWTVerificationError`（需登录） |
| `/api/v4/movies/QVv4n` | 325 ms | `JWTVerificationError`（需登录） |
| `/api/v1/movies/QVv4n/magnets` | 626 ms | `JWTVerificationError`（需登录） |

### 已知限制

- 用户浏览器内的 Top250 实际渲染与 toast 消失需更新到 v2.19.6 后确认（本机无法复现登录态原生 DOM）；
  根因已用代码执行顺序（并发 handle + 同步快照 + 选择器拆空）与回归夹具锁定。
