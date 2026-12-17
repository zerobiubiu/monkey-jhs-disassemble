# 159 App API 全端点核查与热播榜登录态处理

> **文档类型**：🧾 变更记录 / 接口核查
> **文档状态**：✅ 已执行
> **影响范围**：JavDB 移动端 App API 全部端点（评论、相关清单、FC2 详情/磁力、热播榜、Top250、登录验证码）
> **前置文档**：[`157-javdb-app-api-xjd-v2.md`](157-javdb-app-api-xjd-v2.md)、[`158-gmrequest-null-body-fix.md`](158-gmrequest-null-body-fix.md)
> **替代文档**：无
> **生效版本**：v2.19.5

## 1. 背景

v2.19.4 修复 `gmRequest` 默认参数问题后，用户确认详情页「评论区」与「相关清单」恢复正常，并要求核查其余接口是否也都正常。

## 2. 全端点实测结果

环境：2026-12-17，全新 `bun` 进程加载真实 `GmHttp`（`GM_xmlhttpRequest` 模拟转发真实 `fetch`）与
`src/platform/net/javdb-app-api.ts`，首次自动完成 `POST /api/v2/devices` 设备登记后，逐一请求
`https://jdforrepam.com`：

| 端点 / 脚本功能 | 无 token | 伪造失效 token | 结论 |
| --- | --- | --- | --- |
| `GET /api/v1/movies/QVv4n/reviews`（评论区） | `success=1`，2 条评论 | `success=1`，2 条评论 | 正常（公开端点，忽略无效 token） |
| `GET /api/v1/lists/related?movie_id=QVv4n`（相关清单） | `success=1`，20 条清单 | `success=1`，20 条清单 | 正常（公开端点） |
| `GET /api/v1/startup`（协议参考） | `success=1` | `success=1` | 正常（脚本未直接使用） |
| `POST /api/v1/auth/captcha`（登录验证码） | `success=1`，`captcha_type=image` | `success=1` | 正常 |
| `GET /api/v4/movies/QVv4n`（FC2 详情 / 热播评分） | `JWTVerificationError`「请登录帐号」 | `JWTVerificationError`「帐号不存在」 | 协议校验通过，需 app 登录（与 doc/80 一致） |
| `GET /api/v1/movies/QVv4n/magnets`（FC2 磁力） | 同上 | 同上 | 需 app 登录 |
| `GET /api/v1/rankings/playback?filter_by=high_score&period=daily`（热播榜） | 同上 | 同上 | 新协议下需 app 登录；`all/weekly` 结果一致 |
| `GET /api/v1/movies/top?start_rank=1&type=all&type_value=&ignore_watched=false&page=1&limit=5`（Top250） | 同上 | 同上 | 需 app 登录（Top250 已有登录弹窗） |
| `GET /api/v1/rankings?type=0&period=daily`（公开排行，脚本未用） | 同上 | 同上 | 需 app 登录 |

字段与参数核对（对照 javapi 接口文档）：

- `/api/v4/movies/{id}`：`data.movie` 含 `preview_images` / `actors` / `duration` / `origin_title` / `number` / `score` / `release_date` / `watched_count`，与 `fetchMovieDetail` 映射一致；
- `/api/v1/movies/{id}/magnets`：`data.magnets[]` 字段 `name/hash/size/cnsub/hd/files_count/created_at` 与 `Fc2MagnetData` 一致；
- `/api/v1/rankings/playback`：`data.movies[]` 返回 `id/number/origin_title/cover_url/release_date` 等字段；
- `/api/v1/movies/top`：请求参数 `start_rank/type/type_value/ignore_watched/page/limit` 与 `type=all|video_type|year`、`type_value=0..3|年份` 取值均匹配上游（javdb-cli `BuildTop250Params` 同形）。

## 3. 发现的问题与修复

- **热播榜无登录态时静默失败**：`HitShowPlugin.handlePlayback` 遇到 `/api/v1/rankings/playback` 的登录态错误会重试 3 次后只写日志，页面空白且不提示登录。改为：捕获到登录态错误时 `clearAppAuthToken()` + `openAppLoginDialog`（提示「热播榜依赖移动端接口，请先完成登录」，成功后刷新当前页），并 `break` 停止无效重试。
- **失效账号令牌文案**：新版服务器对无效 token 返回 `帐号不存在`，原 `isAppAuthErrorMessage` 未覆盖，导致 FC2 弹窗不会进入登录提示。正则补充 `帐号不存在|账号不存在`。

## 4. 实施（修改文件清单）

| 文件 | 变更 |
| --- | --- |
| `src/plugins/hit-show-plugin.tsx` | `handlePlayback` 识别登录态错误：清令牌、弹共享登录框并停止重试；更新注释 |
| `src/platform/net/javdb-app-api.ts` | `isAppAuthErrorMessage` 增加「帐号不存在 / 账号不存在」 |
| `tests/hit-show-navigation.test.ts` | 新增热播榜鉴权失败回归用例（清令牌 + 弹登录框 + 不重试） |
| `tests/fc2-app-auth.test.ts` | 新增「帐号不存在」判定断言 |
| `vite.config.ts`、`package.json`、`CHANGELOG.md`、`docs/README.md` | 版本 v2.19.5、变更日志与索引 |

## 5. 执行验证记录

### 执行环境

2026-12-17，Windows，仓库现有 Bun 1.4.5 / TypeScript 6 / Vite 8 / Vitest 4 / ESLint / Stylelint。
真实网络探测仅访问 `jdforrepam.com` 公开与需登录端点，未使用真实账号凭据。

### 命令与实际输出

| 命令 | 实际输出或关键摘录 | 结论 |
| --- | --- | --- |
| 真实 GmHttp 全端点探测 | 见 §2 表格（reviews/lists 成功；需登录端点返回 `JWTVerificationError`） | 协议全部正常 |
| `bunx tsc -b --pretty false` | 无输出，退出码 0 | 类型通过 |
| `bunx vitest run tests/hit-show-navigation.test.ts tests/fc2-app-auth.test.ts` | 2 文件 / 14 用例通过 | 定向通过 |
| `bun run build` | `641 modules transformed`；`dist/monkey-jhs-disassemble.user.js 2,191.45 kB │ gzip: 541.30 kB`；产物 `@version 2.19.5` | 通过 |
| `bun run lint` / `bun run lint:css` | 无输出，退出码 0 | 通过 |
| `bun run test` | `Test Files 137 passed (137)`；`Tests 1498 passed (1498)` | 通过 |
| `bun run check:structure` | `OK (493 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| `bun run check:arch` | `OK (569 modules, 493 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)` | 通过 |
| `bun run check:alias` | `OK (8 个架构别名在三处一致)` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 98 core files)`；`check-doc-links: OK (193 个文档链接有效; 158 个编号文档已入索引; 分类目录 README 齐备)` | 通过 |
| `bun run check:version` | `OK (userscript 2.19.5 = package.json 2.19.5)` | 通过 |
| `bun run check:selectors` | `OK (79 files, 235 literals; 0 file(s) below baseline)` | 通过 |

### 已知限制

- 需 app 登录态的端点（详情/磁力/热播/Top250）仅验证了协议与未登录/失效令牌的错误响应，未用真实账号令牌验证成功路径；用户完成验证码登录后应实测 FC2 弹窗、热播榜、Top250。
- 现有旧版 `jhs_appAuthorization` 令牌若仍有效可直接使用；若服务器判为失效（`帐号不存在` / `请登录帐号`），脚本会清理并弹出登录框。
