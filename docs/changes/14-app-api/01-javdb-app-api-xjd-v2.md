# JavDB App API 迁移 X-JD v2（修复评论区与相关清单加载失败）

> **文档类型**：🧾 变更记录 / API 协议
> **文档状态**：✅ 已执行
> **影响范围**：详情页评论区、相关清单、FC2 详情/磁力、热播榜、Top250 与移动端登录弹窗
> **前置文档**：[`10-fc2-mobile-api-auth.md`](../06-filter-stack-audit/10-fc2-mobile-api-auth.md)
> **替代文档**：无
> **生效版本**：v2.19.3

## 1. 背景与根因

用户反馈详情页「评论区」与「相关清单」加载不出来，怀疑接口异常。实测确认是 **上游 App API
协议升级**，不是网络或脚本逻辑回归：

| 探测请求（2026-12-17） | 结果 |
| --- | --- |
| `GET https://jdforrepam.com/api/v1/movies/QVv4n/reviews?page=1&sort_by=hotly&limit=20`（旧 `jdSignature` 头） | HTTP 200，`{"success":0,"action":"UpgradeRequired","message":"請更新 App 到最新版本後再試","data":null}` |
| `GET https://jdforrepam.com/api/v1/lists/related?movie_id=QVv4n&page=1&limit=20`（同上） | 同上 `UpgradeRequired` |
| `GET /api/v4/movies/QVv4n`、`/api/v1/rankings/playback`、`/api/v1/movies/top`（同上） | 同上 `UpgradeRequired` |
| 镜像主机 `apidd.czssdgz.com`、`apidd.spthgb.com`（同上） | 同上 `UpgradeRequired`（三个主机一致） |
| 旧版 `POST /api/v1/sessions` 登录（无验证码） | `UpgradeRequired`；带验证码后返回 `InvalidCaptcha`（验证码错误） |

旧代码 `src/constants/api.ts` 的 `reBuildSignature()` 仍生成 `timestamp.lpw6vgqzsp.md5(...)`
并作为 `jdSignature` 头发送。JSON 信封中 `data` 为 `null`，`fetchMovieReviews` /
`fetchRelatedCollections` 访问 `data.reviews` / `data.lists` 失败，插件 catch 后展示
「获取评论失败 / 获取清单失败」与重试按钮——与用户现象一致。

同期公开客户端（javdb-cli 2026-12 主分支、JHS 7.0.2）已切换 **X-JD v2** 签名与设备登记：
`POST /api/v2/devices` 登记设备后用 `device_id` / `device_secret` 做请求签名，不再使用
`jdSignature`。按该协议实测：新签名请求可匿名读取评论与相关清单（`success:1`）。

## 2. 方案

### 2.1 X-JD v2 客户端（新增 `src/platform/net/javdb-app-api.ts`）

- **设备登记**：`POST /api/v2/devices`（空请求体），请求头 `X-JD-Key: zgderkluz0`，签名密钥为
  应用密钥；返回 `data.device_id` / `data.device_secret`，连同随机 `device_uuid` 存入
  localStorage `jhs_app_device`（本机凭证，不随备份迁移，同页并发共享一次登记）。
- **公共参数**：每个业务请求附带并按 key 排序进入查询串（POST 进表单体）：
  `app_channel=official`、`app_version=1.9.44`、`app_version_number=10944`、`platform=android`、
  `system_version=13`、`device_model=Pixel 6`、`device_name=Pixel`、`device_uuid`。
- **请求签名**：每次请求（含重试）生成新的 `X-JD-Ts` / `X-JD-Nonce` 与 `X-JD-Sign`；
  待签串为 8 行（`\n` 连接、末尾无换行）：
  `JD2` / method / path（含 `/api` 前缀）/ urlencoded query / `sha256hex(body)` / ts / nonce / device_id；
  使用 WebCrypto 做 SHA-256 与 HMAC-SHA256。实测同一 nonce 重放会返回 `ReplayedRequest`，
  故禁止复用签名头重试。
- **设备失效恢复**：响应 `action === 'DeviceExpired'`（含 4xx 拒绝信封）时清除本机凭据、
  重新登记并重试一次；`gmHttp.gmRequest` 以 `retryCount=1` 调用，GET 重试由上层按
  `httpRetryCount` 重新签名发起，POST 仅发送一次。
- **鉴权**：保留 `jhs_appAuthorization` token，有值时附带 `authorization: Bearer <token>`；
  `isAppAuthErrorMessage` 新增匹配新版服务器文案「請登錄帳號 / 请登录帐号 / 请登录账号」。

### 2.2 端点迁移（`src/constants/api.ts`）

- `fetchMovieReviews` / `fetchMovieDetail` / `fetchRelatedCollections` / `fetchPlaybackRanking` /
  `fetchTopMovies` 全部改走 `appGet`；`response.data` 为空时抛出服务器 `message`（缺省回退
  原有失败文案）。
- `src/plugins/fc2-plugin.tsx` 的磁力请求改走 `appGet('/api/v1/movies/{id}/magnets')`。
- `TopMoviesResponse` 改为 `AppResponse<{ movies: RankingMovie[] }>`，Top250 对 `data`/`message`
  做空值兼容。

### 2.3 移动端登录改为验证码流程

上游 `/v1/sessions` 现要求图形验证码（缺验证码返回 `UpgradeRequired`）：

- `POST /api/v1/auth/captcha` 返回 `captcha_key` 与 base64 图片；登录弹窗新增 `#captcha` 输入、
  `#captchaRefresh` 获取/刷新按钮与 `#captchaImg` 验证码图片（点击图片也可刷新）。
- `POST /api/v1/sessions` 以表单体提交 `username` / `password` / `captcha_key` / `captcha`，
  兼容读取 `data.token` 与 `data.access_token`；失败时自动刷新验证码。

### 2.4 清理旧签名

- 删除 `constants/api.ts` 的 `reBuildSignature` / `withAppAuth` / 旧签名常量与 `API_BASE`。
- 删除 `util-misc.ts` 的 `reBuildSignature`、`common-util.ts` 的 `utils.reBuildSignature` 包装
  及 `featureFlags.upgradeSignature300s` 开关（仅门控已删除的旧签名缓存）。
- 删除评论/相关清单插件中已不可达的「簽名已過期」提示分支。

## 3. 实施（修改文件清单）

| 文件 | 变更 |
| --- | --- |
| `src/platform/net/javdb-app-api.ts` | **新增**：X-JD v2 签名、设备登记与凭据持久化、DeviceExpired 重登记、`appGet` / `appPostForm`、令牌辅助函数 |
| `src/constants/api.ts` | 端点函数迁至新客户端；删除旧签名代码；转出令牌辅助函数 |
| `src/platform/net/app-auth.tsx` | 登录改为验证码流程；验证码加载/刷新与错误处理 |
| `src/platform/ui/login-dialog.tsx` | 新增验证码输入、刷新按钮、验证码图片元素 |
| `src/plugins/fc2-plugin.tsx` | 磁力请求改用 `appGet`；移除旧签名导入 |
| `src/plugins/top250-plugin.tsx` | 适配 `AppResponse` 可空 `data`/`message`；更新注释 |
| `src/plugins/review-plugin.tsx`、`src/plugins/related-plugin.tsx` | 移除旧签名过期提示死分支 |
| `src/platform/util/util-misc.ts`、`src/platform/util/common-util.ts` | 删除旧的 `reBuildSignature` 与全局包装 |
| `src/platform/runtime/feature-flags.ts` | 删除 `upgradeSignature300s` |
| `src/platform/storage/backup-extra-storage.ts` | 注明 `jhs_app_device` 为不备份的本机凭据 |
| `tests/fc2-app-auth.test.ts` | 更新为 X-JD v2 协议契约测试（签名、设备复用、DeviceExpired、验证码结构） |
| `docs/plugin-catalog.md`、`ARCHITECTURE.md` | 平台模块 88→89、共享基座 97→98、net/ ui/ 条目说明 |
| `vite.config.ts`、`package.json`、`CHANGELOG.md` | 版本 v2.19.3 与变更日志 |

## 4. 执行验证记录

### 执行环境

2026-12-17，Windows，仓库现有 Bun 1.4.5 / TypeScript 6 / Vite 8 / Vitest 4 / ESLint / Stylelint。
未安装依赖；真实网络探测仅访问 `jdforrepam.com` 公开接口（评论/相关清单/验证码），未登录账号。

### 命令与实际输出

| 命令 | 实际输出或关键摘录 | 结论 |
| --- | --- | --- |
| `bun run build` | `641 modules transformed`；`dist/monkey-jhs-disassemble.user.js 2,191.11 kB │ gzip: 541.14 kB`；退出码 0；产物 `@version 2.19.3` | 构建通过 |
| `bun run lint` | 无输出，退出码 0 | ESLint 通过 |
| `bun run lint:css` | 无输出，退出码 0 | Stylelint 通过 |
| `bunx vitest run tests/fc2-app-auth.test.ts` | 1 文件 / 10 用例通过 | 定向协议测试通过 |
| `bun run test` | `Test Files 137 passed (137)`；`Tests 1497 passed (1497)` | 全量通过 |
| `bun run check:structure` | `OK (493 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| `bun run check:arch` | `OK (569 modules, 493 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)` | 通过 |
| `bun run check:alias` | `OK (8 个架构别名在三处一致)` | 通过 |
| `bun run check:version` | `OK (userscript 2.19.3 = package.json 2.19.3)` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 98 core files)`；`check-doc-links: OK (191 个文档链接有效; 156 个编号文档已入索引; 分类目录 README 齐备)` | 通过 |
| `bun run check:selectors` | `OK (79 files, 235 literals; 0 file(s) below baseline)` | 通过 |

### 新客户端真实接口验证

用 Bun 直接加载 `src/platform/net/javdb-app-api.ts`，将全局 `gmHttp.gmRequest` 接到
`fetch`、`localStorage` / `storageManager` 用内存替身，实跑新模块：

| 调用 | 实际响应 |
| --- | --- |
| `appGet('/api/v1/movies/QVv4n/reviews', { page: 1, sort_by: 'hotly', limit: 20 })` | `success=1`，返回 2 条评论（首条 `username=tinite456`）；首次调用自动完成 `/api/v2/devices` 登记并落盘 `jhs_app_device` |
| `appGet('/api/v1/lists/related', { movie_id: 'QVv4n', page: 1, limit: 20 })` | `success=1`，返回 20 个相关清单（首条「贵妇女王」） |
| `appPostForm('/api/v1/auth/captcha', {})` | `success=1`，`captcha_type=image`，`captcha_key` 长度 32，图片 base64 以 `R0lGODlh` 开头 |

### 已知限制

- 需要 app 令牌的端点（`/api/v4/movies/{id}`、`/api/v1/movies/{id}/magnets`、热播榜、Top250）
  本次只验证了无令牌时返回 `JWTVerificationError`（与登录态机制一致），未用真实账号令牌实测。
- 登录验证码弹窗完成 jsdom 结构测试与真实 `/v1/auth/captcha` 接口验证；未在真实浏览器登录账号。
- 协议常量（`app_version=1.9.44`、`app_version_number=10944`、AppKey 与设备画像）取自
  2026-12 上游客户端实现；上游再次升级时需同步更新这些常量。
- 设备凭据按浏览器本机保存，不同浏览器/清空 localStorage 后会重新登记（匿名接口可用，
  登录态仍由 `jhs_appAuthorization` 决定）。

## 5. 后续验证建议

1. 在真实 JavDB 详情页确认「评论区」与「相关清单」展开、加载更多与重试按钮正常。
2. 打开 FC2 弹窗并由登录入口输入账号/密码/验证码，确认登录成功后详情/磁力/评论/清单恢复。
3. 已登录状态下进入热播榜与 Top250，确认请求带 `authorization: Bearer` 且榜单渲染正常。
4. 清空 `jhs_app_device` 后刷新详情页，确认自动重新登记并加载成功。
