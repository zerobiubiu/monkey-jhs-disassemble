# 变更档案 · App API 与 Top250

> **分类**：历史变更档案（不可变正文）
> **目录序号**：14（`changes/` 层一套序号） · **文档序号**：本目录 `01`–`04`（本目录自主维护，共 4 篇）
> **主题**：JavDB App API X-JD v2 与 Top250/热播修复（v2.19.3–v2.19.6）
> **上级索引**：[changes/README.md](../README.md)；写作与新增流程见 [guides/writing-docs.md](../../guides/writing-docs.md)

## 文档清单

| 文档 | 类型 | 版本 / 阶段 | 内容概览 |
| :--- | :--- | :--- | :--- |
| [`01-javdb-app-api-xjd-v2.md`](01-javdb-app-api-xjd-v2.md) | 变更 / API 协议 | v2.19.3 | 上游 App API 切换 X-JD v2 签名与设备登记导致评论区/相关清单 `UpgradeRequired`；新增 `platform/net/javdb-app-api`（设备登记、HMAC 签名、一次性 nonce、DeviceExpired 重登记）、迁移全部端点与 FC2 磁力、登录改为验证码流程、删除旧 jdSignature 签名代码 |
| [`02-gmrequest-null-body-fix.md`](02-gmrequest-null-body-fix.md) | 变更 / 修复 | v2.19.4 | 修复 `gmHttp.gmRequest` 默认参数将 `undefined` 转为 `{}` 导致真实浏览器请求体与签名不一致（`InvalidSignature`）的缺陷；显式传 `null` 并补协议断言与真实 `GmHttp` 联调 |
| [`03-app-api-endpoint-audit-and-hit-show-auth.md`](03-app-api-endpoint-audit-and-hit-show-auth.md) | 变更 / 接口核查 | v2.19.5 | 实测全部 App API 端点：公开端点 `success=1`、需登录端点通过协议校验返回 `JWTVerificationError`；热播榜补充登录态处理（清令牌 + 弹验证码登录框 + 停止无效重试）；登录态文案兼容「帐号不存在」 |
| [`04-timeout-envelope-and-top250-toast-flood.md`](04-timeout-envelope-and-top250-toast-flood.md) | 变更 / 修复 | v2.19.6 | 修复 `isAppResponse` 把超时 `Error` 当业务信封导致不重试并把超时原文渲染进 Top250；修复 Top250 `hookPage` 用 `.box` 选择器拆空站点原生卡片、并发过滤旧快照逐张弹「提取番号信息失败」并重复渲染两个 `.movie-list` |

## 维护约定

- 本目录文档为已执行变更档案：正文不回改，后续变化新建后继文档并标注替代关系；仅修复相对链接。
- 本目录新增文档序号取本目录当前最大序号 + 1（仅本目录内连续，不跨主题目录累计编号）；同时更新本目录清单与 [`changes/README.md`](../README.md)。
- 相关问答与排障记录见 [`qa/README.md`](../../qa/README.md)。
