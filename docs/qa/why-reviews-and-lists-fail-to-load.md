# 为什么评论区和相关清单突然加载不出来，是接口坏了吗？

> **记录日期**：2026-12-17
> **来源**：用户反馈（「检查一下为什么评论和清单加载不出了了，是不是接口出问题了」）+ 实测排查
> **关联变更文档**：[`157`](../changes/14-app-api/01-javdb-app-api-xjd-v2.md)、[`158`](../changes/14-app-api/02-gmrequest-null-body-fix.md)、[`159`](../changes/14-app-api/03-app-api-endpoint-audit-and-hit-show-auth.md)、[`160`](../changes/14-app-api/04-timeout-envelope-and-top250-toast-flood.md)
> **状态**：✅ 已有结论（v2.19.3–v2.19.6 完成）

## 问题

详情页「评论区」和「相关清单」加载失败（显示「获取评论失败 / 获取清单失败」），怀疑接口异常或网络问题。

## 简短回答

不是网络问题，是**上游 JavDB App API 升级为 X-JD v2 协议**：旧的 `jdSignature` 请求一律被拒为 `UpgradeRequired`（「請更新 App 到最新版本後再試」）。迁移到 v2 后又连续暴露 `gmRequest` 默认参数导致无效签名、需登录端点返回 `JWTVerificationError`、超时 `Error` 被误判为业务信封等三个问题。

## 根因与证据

1. **协议升级（doc/157，v2.19.3）**
   - 实测旧签名请求：`/v1/movies/{id}/reviews`、`/v1/lists/related`、`/v4/movies/{id}`、`/v1/rankings/playback`、`/v1/movies/top` 及镜像主机 `apidd.czssdgz.com`、`apidd.spthgb.com` 全部返回 `{"success":0,"action":"UpgradeRequired",...}`。
   - 新协议：`POST /api/v2/devices` 登记设备，使用 `device_id` / `device_secret` + HMAC-SHA256 签名与一次性 nonce；迁移后评论与相关清单匿名可读（`success:1`）。
   - 影响面：评论、详情、相关清单、热播、Top250、FC2 磁力全部迁移到 `src/platform/net/javdb-app-api.ts`；登录改为图形验证码流程。
2. **Bun 直连通过但真实浏览器仍失败（doc/158，v2.19.4）**
   - 真实 `GmHttp` 下设备登记返回 `InvalidAppKey`（「无效的签名」）。
   - 根因：`GmHttp.gmRequest` 参数默认值 `data = {}` 把 `undefined` 变成空对象，Tampermonkey 把它当请求体发出（`[object Object]`），与签名时按空串计算的 `sha256(body)` 不一致。
   - 修复：`sendOnce` 显式传 `body ?? null`；协议测试断言第三参数为 `null`。
3. **端点核查与登录态（doc/159，v2.19.5）**
   - 公开端点（评论区、相关清单、startup、图形验证码）`success=1`；需登录端点（`/v4/movies`、`/magnets`、`/rankings/playback`、`/movies/top`）通过协议校验后返回 `JWTVerificationError`。
   - 热播榜补充登录态处理：识别登录态错误 → 清旧令牌 → 弹验证码登录框，不再无效重试。
4. **超时信封与 Top250 吐司洪泛（doc/160，v2.19.6）**
   - `isAppResponse` 原以 `'message' in value` 判定，超时 `Error` 自带 `message` 被当业务信封 → 不重试并渲染超时原文。
   - Top250 `hookPage` 选择器误删原生卡片里的 `a.box`，并发过滤旧快照卡片时每张弹「提取番号信息失败」。

## 结论与后续

- 评论区与相关清单恢复加载；需 App 登录的端点按现有设计弹登录提示与验证码弹窗。
- 相关源码入口：`src/platform/net/javdb-app-api.ts`、`src/platform/net/gm-http.ts`、`src/constants/api.ts`。
