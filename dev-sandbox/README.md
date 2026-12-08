# dev-sandbox —— 本地开发验证服务

用 `dev-sandbox/fixtures/*.html`（纯净脱敏结构夹具）加最新 `dist/monkey-jhs-disassemble.user.js`，在**完全不接触真实站点、不请求外网 CDN** 的前提下跑通增强层。

服务实现：`scripts/dev-sandbox.ts`（Bun.serve）。夹具本身不会被修改，分页偏移与脚本注入只发生在内存响应里。

## 启动

```bash
bun run scripts/dev-sandbox.ts          # 默认端口 4179
SANDBOX_PORT=4199 bun run scripts/dev-sandbox.ts
```

打开：

- JavDB：<http://javdb.localhost:4179/>
- MissAV：<http://missav.ws.localhost:4179/dm247/cn>

`*.localhost` 由浏览器直接解析到回环地址，不需要改 hosts。直接访问 `http://localhost:4179/` 会 302 到 `javdb.localhost`（发行版按 href 含 `javdb` 判定站点，裸 `localhost` 不会注册 JavDB 插件）。若因环境只能用 `127.0.0.1`，可用 `?site=javdb|missav` 或路径前缀 `/__javdb/...`、`/__missav/...` 兜底（此模式下页面内相对链接会丢失 `site` 参数，属已知限制）。

## 路由

| 站点 | 路径 | 夹具 |
| --- | --- | --- |
| JavDB | `/` | `javdb-home.html` |
| JavDB | `/tags`、`/search`、`/top250` | `javdb-list.html` |
| JavDB | `/v/*` | `javdb-detail.html` |
| JavDB | `/actors/*` | `javdb-actor.html` |
| JavDB | `/lists/*` | `javdb-self-list.html` |
| MissAV | `/`、`/cn`、`/dm247/cn` | `missav-home.html` |
| MissAV | `/dm278/cn/chinese-subtitle` | `missav-chinese-subtitle.html` |
| MissAV | `/dm301/cn/today-hot` | `missav-today-hot.html` |
| MissAV | `/cn/saved` | `missav-saved.html` |
| MissAV | `/cn/*`（如 `/cn/demo-001`） | `missav-detail.html` |

- `?page=N`（N≥2）：列表夹具里的 `DEMO-001..008` / `demo-001..008` / `/v/DEMO01..08` 偏移为 `…101..108`；下一页链接指向 N+1，第 3 页起移除下一页链接，用于验证 `missav-auto-page` 瀑布流终止。夹具内根相对链接在响应里补成绝对 URL，避免 DOMParser 解析下一页时基准歧义。
- 库：`/__libs/<name>`（jquery、tabulator、layer、md5、toastify、localforage、viewer 及 layer/toastify/viewer css），全部来自本机 `node_modules`。
- 产物：`/__dist/monkey-jhs-disassemble.user.js`（`no-store`，始终读最新文件）。

## 注入内容（插在 `</body>` 前）

1. `/__sandbox/gm-shim.js`：内联初始 GM 快照（服务端生成），提供 `GM_getValue` / `GM_setValue` / `GM_deleteValue` / `GM_listValues` / `GM_addValueChangeListener` / `GM_removeValueChangeListener` / `GM_registerMenuCommand` / `GM_openInTab` / `GM_xmlhttpRequest` / `GM_addStyle` / `GM_info` / `unsafeWindow`；并用 SSE 接收跨子域变更（`remote=true`）。
2. 7 个 `@require` 库脚本（顺序与 `tests/e2e/run-userscript-smoke.ts` 一致）。
3. `dist/monkey-jhs-disassemble.user.js`。
4. `/__sandbox/console.js`：左下悬浮控制台（`position:fixed`，不影响页面主体 DOM）。

夹具的 `body > section > div` 等结构不做任何改写。

## GM 存储桥

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/__gm/all` | 全部键值（CORS `*`） |
| POST | `/__gm/set` | `{ key, value, clientId? }`，写入并 SSE 广播 |
| POST | `/__gm/delete` | `{ key, clientId? }`，删除并广播 |
| GET | `/__gm/events?client=<id>` | SSE 事件流（`client` 用于跳过发送者自己的回声） |
| POST | `/__gm/seed` | 灌入标准演示数据 |
| POST | `/__gm/reset` | 清空 |

默认纯内存；设置 `SANDBOX_GM_STATE=<文件>` 可落盘持久化。

`/__gm/seed` 写入：

- `jhs_car_status_data`：v3 列存快照（gzip+base64）——`DEMO-001` 4 星已看、`DEMO-002` 明确 0 星已看、`DEMO-003` 未知评分已看（`-1`）、`DEMO-004` 收藏、`DEMO-006` 5 星已看、`DEMO-008` 屏蔽；每次 seed 取新的 `Date.now()` 修订号，避免被消费侧水位线静默跳过；
- `jhs_car_status_delta`、`jhs_car_list_rev`、`jhs_car_status_synced_rev`、`jhs_car_status_last_sync`；
- `jhs_missav_saved_data`：`DEMO-001 → demo-001 / demo-001-chinese-subtitle`、`DEMO-004 → demo-004`，以及修订号。

## 控制台

- 一键跳转 JavDB / MissAV 各页面；
- 切亮/暗主题（`document.documentElement.dataset.theme`，持久化在 `localStorage`）；
- **注入演示数据**：先 POST `/__gm/seed`，再向当前源写入 `JAV-JHS/appData` 的 `car_list` 与 `jhsRatingDisplay_data`（含 `DEMO-001` 4 星、`DEMO-006` 5 星），随后自动刷新；
- **设置弹窗**：优先点 `#setting-btn`，否则派发 `Alt+S`（快捷键插件仅 JavDB 注册）；
- **清空 GM** 并重载；
- 已注册的油猴菜单项实时列出、可直接点击执行。

## 已知限制

- 夹具只覆盖增强层依赖的最小 DOM，不覆盖真实站点全部形态；
- `GM_xmlhttpRequest` 走页面 `fetch`，受同源/CORS 限制，不代理外网；
- MissAV 站点没有设置入口（快捷键插件只在 JavDB 注册）；
- 沙箱不替代 `bun run test` 与真实站点人工验收。

## 自检

```bash
bunx tsc --noEmit -p scripts/tsconfig.json
SANDBOX_PORT=4199 bun run scripts/dev-sandbox.ts   # 另开终端
curl -s -o /dev/null -w '%{http_code}\n' http://javdb.localhost:4199/
curl -s -o /dev/null -w '%{http_code}\n' 'http://missav.ws.localhost:4199/dm278/cn/chinese-subtitle?page=2'
curl -s -o /dev/null -w '%{http_code}\n' http://javdb.localhost:4199/__gm/all
```