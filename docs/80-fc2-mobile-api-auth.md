# 80 — FC2 弹窗「账号未登录」红色提示修复与移动端接口登录共享

> **文档类型**：🧾 变更记录
> **文档状态**：✅ 已执行
> **影响范围**：FC2 详情弹窗 / Top250 登录 / 移动端 API 请求（`constants/api`）、热播评分错误提示
> **前置文档**：`11-missav-and-finale.md` §6.2（FC2 弹窗早期实现无独立文档，迁移自未删减版 L4162-4439）
> **替代文档**：无
> **生效版本**：v1.53.6

## 1. 背景

用户反馈：打开 FC2 视频页面时会弹一个红色窗口，显示「账号未登录」；瀑布流中打开的 iframe 弹窗必现，独立打开页面则没有。用户怀疑是「两套体系」，要求排查并优化 FC2 页面（「他是我抓取的其他接口的信息，不是 web 页直接打开的」）。

## 2. 排查结论（先给根因）

### 2.1 红色窗口是什么

FC2 详情弹窗的数据**全部来自 JavDB 移动端 API**（`jdforrepam.com`），与 JavDB 网页 DOM 无关：

| 数据 | 接口 | 代码位置 |
|------|------|----------|
| 详情（标题/演员/剧照/评分） | `GET /api/v4/movies/{id}` | `constants/api.ts` `fetchMovieDetail` |
| 磁力 | `GET /api/v1/movies/{id}/magnets` | `fc2-plugin.tsx` `handleMagnets` |
| 评论 | `GET /api/v1/movies/{id}/reviews` | `constants/api.ts` `fetchMovieReviews` |
| 相关 | `GET /api/v1/lists/related` | `constants/api.ts` `fetchRelatedCollections` |

红色窗口是 **Toastify 错误 toast**（`#EF4444 → #FCA5A5` 渐变）：`fetchMovieDetail` 在响应缺 `data` 时执行
`failWithToast('获取视频详情失败: ' + resp.message)`，服务器 message 为「账号未登录」时用户看到即红窗。
同时 catch 分支又把同一消息渲染为弹窗内「加载失败: 获取视频详情失败: …」，形成**双份错误展示**。
全仓检索确认「账号未登录」不存在于代码中——它来自服务器响应（`{message}` 信封），不是本地文案。

### 2.2 为什么网页已登录仍提示未登录（两套体系，确认）

移动端 API 使用**独立的 app 令牌**（localStorage `jhs_appAuthorization`，经 `/v1/sessions` 用户名/密码换取，
原仅由 Top250 登录弹窗写入），与浏览器网页会话完全是两套账号体系。而 FC2 的四类请求**从不携带该令牌**
（沿袭原脚本形态，原脚本 V 函数同样只带 `jdSignature`），服务器按未认证返回「账号未登录」。
同一 `fetchMovieDetail` 还被热播插件逐片调用——热播页会**连续弹出多条红窗**。

### 2.3 为什么 iframe 弹窗更明显

- 项目内 FC2 的全部入口（列表卡片 / 历史记录 / collection_codes 页面）都走 `openFc2Dialog` 的 **type:1 内容弹窗**，项目代码本身没有把 FC2 详情塞进 iframe。
- 「独立打开页面」不触发移动端 API（普通 JavDB 详情页走网页 DOM），因此看不到红窗；移动端接口只有在 FC2 弹窗/增强榜单才被调用——这正是用户观察到的「两套体系」。
- iframe 侧还有一个放大器：**同源 iframe 共享 localStorage，跨源/分区存储的 iframe 读不到 `jhs_appAuthorization`**（Chrome 第三方存储分区），令牌视为不存在 → 必现「账号未登录」。无论同源与否，根因一致：移动端接口令牌缺失且未向用户解释。

> 说明：未能对 API 做在线探测（网络请求被中止），上述结论来自代码路径与响应信封逻辑；「Bearer 是否被该接口接受」留待实机确认（见 §6 已知限制）。

## 3. 方案

1. **携带 app 令牌**：移动端 API 四类请求在本地有令牌时统一附加 `authorization: Bearer <token>`（无令牌时不附加，保持原脚本形态）。令牌键、读取/清除、登录态失效文案判定收敛到 `constants/api.ts` 单点。
2. **不再裸抛服务器错误**：`fetchMovieDetail` 缺 `data` 时只抛出服务器 message，不再在请求层弹 toast（FC2 弹窗与热播评分共用同一函数，逐条弹窗会刷屏；热播侧原本就有 catch 记日志）。
3. **可操作的登录入口**：新增 `Fc2AuthNotice` 组件——说明「此页数据来自移动端接口，与网站登录是两套体系」并给出「登录移动端接口」按钮；登录成功后**原地重试数据加载，不刷新页面**；登录态失效时先清掉可能过期的令牌。
4. **登录弹窗单点实现**：把原先只存在于 Top250 的登录弹窗抽取为 `core/auth/app-auth.tsx` 的 `openAppLoginDialog({ notice?, onSuccess? })`，Top250 与 FC2 共用（§10.3 禁止重复实现）；Top250 行为不变（成功回调仍刷新页面）。
5. **样式**：`fc2-plugin.css` 末尾新增 `.fc2-auth-notice`（白底卡片 + 主色按钮，全部走 `--jhs-*` 令牌）。

## 4. 实施（改动文件清单）

| 文件 | 改动 |
|------|------|
| `src/constants/api.ts` | 导出 `APP_AUTH_KEY` / `getAppAuthToken` / `clearAppAuthToken` / `isAppAuthErrorMessage`；新增 `withAppAuth` 并在详情/评论/相关/播放排行四类请求上附加 Bearer（有令牌时）；`fetchMovieDetail` 移除 `failWithToast`，缺 `data` 改为抛出服务器 message |
| `src/core/auth/app-auth.tsx` | **新增**：移动端登录弹窗共享入口（`openAppLoginDialog`），从 Top250 抽取，行为逐字保留（/v1/sessions 参数、focus/blur 装饰、错误提示），新增成功回调选项 |
| `src/components/fc2/fc2-auth-notice.tsx` | **新增**：移动端登录态提示块（两套体系说明 + 服务器 message + 登录按钮） |
| `src/plugins/fc2-plugin.tsx` | `handleMovieDetail` 增加登录态分支：清过期令牌 → 渲染登录提示 → 登录成功后 `loadData` 原地重试；普通错误仍走 `MovieError`；`handleMovieDetail` 增加 `carNum` 参数供重试 |
| `src/plugins/top250-plugin.tsx` | 删除私有登录弹窗实现与本地 `APP_AUTH_KEY`，改用 `openAppLoginDialog` / `getAppAuthToken` / `clearAppAuthToken`（行为不变） |
| `src/styles/fc2-plugin.css` | 新增 `.fc2-auth-notice` 系列规则（令牌化颜色/字号/圆角；hover/focus-visible） |
| `tests/fc2-app-auth.test.ts` | **新增 7 用例**：有/无令牌的授权头、缺 data 抛服务器 message 且不触发 Toastify、登录态文案判定、提示块渲染契约 |
| `docs/plugin-catalog.md` / `AGENTS.md` | 核心模块 70→71（新增 `auth/` 子目录）、组件 142→143、目录树补 `auth/` |
| `vite.config.ts` / `package.json` | 版本 1.53.5 → 1.53.6（patch） |
| `CHANGELOG.md` / `docs/README.md` | 新增 v1.53.6 条目与本文件索引 |

## 5. 执行验证记录

### 执行环境

Windows 11（win32 10.0.26300）、Git Bash、Bun 1.4.5、Node v26.14.0；
仓库 `D:\monkey-jhs-disassemble`（master）。

### 验证命令

- `bunx vitest run tests/fc2-app-auth.test.ts`
- `bun run test`（全量）
- `bun run build`（tsc -b && vite build）
- `bun run lint` / `bun run lint:css`
- `bun run check:structure` / `bun run check:docs` / `bun run check:selectors` / `bun run check:version`

### 实际输出

- 新增测试：**1 文件 / 7 用例全过**（授权头有/无、错误抛出与无 toast、文案判定、组件渲染）。
- 全量套件：89 文件中 87 过，**994 / 1024 用例过**；失败的 30 用例仍为
  `tests/setting/backup-extra-restore.test.ts` 与 `tests/weekly-recommend-preload.test.ts`
  的存量 jsdom `localStorage` 环境问题（此前已用 HEAD 对照工作树取证与本次改动无关）。
- 构建：`✓ 478 modules transformed`，产物 `dist/monkey-jhs-disassemble.user.js`
  1,526.07 kB（gzip 390.80 kB）。
- ESLint / Stylelint：0 errors / 0 warnings。
- `check-structure: OK (433 files, 74 dirs within limits)`；
  `check-doc-catalog: OK (44 plugins [5 flagged], 71 core files)`；
  `check-site-selectors: OK (81 files, 240 literals)`；`check-version-sync: OK (1.53.6)`。

### 前端或调用方验证

- 渲染契约由测试断言（提示块文案、登录按钮 id、两套体系说明）。
- 真实弹窗与登录流程需实机验证（见下）。

### 验证结论

范围性验证全部通过；存量 30 用例失败与本次改动无关（已取证）。

### 已知限制

1. **未做在线 API 探测**（网络请求被中止）：「服务端是否接受 Bearer 头」以实机验证为准；若不接受，用户仍会看到登录提示（不会比修复前更差），且登录后重试可确认。
2. 真实浏览器交互（红窗是否消失、登录后原地加载、Top250 登录行为回归）未在本轮实测，需用户构造 FC2 弹窗场景确认。
3. `isAppAuthErrorMessage` 采用关键词判定（未登录/未登入/請先登入/请先登录/JWT）；若服务器改用其他文案，会落到通用错误块（`MovieError`），不会误弹登录。
4. iframe 跨源存储分区导致令牌不可见属浏览器行为；修复通过「弹窗内登录」在 iframe 自身的分区 localStorage 写入令牌，未改动存储体系。

## 6. 后续验证建议

1. 打开 FC2 弹窗：未登录移动端接口时应看到白色提示卡而非红色 toast；点「登录移动端接口」完成登录后原地加载出详情/磁力/评论/相关，页面不刷新。
2. 已登录（Top250 登录过）用户的 FC2 弹窗应直接加载，不再出现「账号未登录」。
3. Top250 增强榜单回归：未登录时仍弹原登录框、登录成功后刷新进入榜单；JWT 失效时清令牌并重新弹登录。
4. 热播榜单页确认不再连续弹出红色「获取视频详情失败」toast，评分缺省时保持静默（控制台仍有 clog 错误）。