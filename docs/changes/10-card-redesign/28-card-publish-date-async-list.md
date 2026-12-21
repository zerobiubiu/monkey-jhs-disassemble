# 首页列表晚于 document-idle 挂载时补上发布日期高亮

> **文档类型**：变更记录 / 修复
> **文档状态**：✅ 已执行
> **影响范围**：JavDB 首页异步挂载的主列表 `.movie-list` 发布日期胶囊
> **前置文档**：[`27-card-publish-date-countdown.md`](27-card-publish-date-countdown.md)
> **替代文档**：无
> **生效版本**：v2.20.8

## 1. 背景

`initPublishDates` 此前只遍历初始化时已存在的 `.movie-list` 并绑定观察器。JavDB 首页列表可能晚于 `document-idle` 才挂载（`page-context.ts` 与 `tests/e2e/fixtures/javdb-home.html` 均明确支持该场景），此时不会绑定任何日期观察器，直到次日零点刷新前都不会出现日期胶囊。

## 2. 方案

- 初始化时先查询当前主列表：
  - 已存在：逐个 `bindList`，立即处理存量卡片并监听列表直接子节点的后续 `.item` 追加；
  - 不存在：在 `document.body`（兜底 `document.documentElement`）上用 `TaskSupervisor` 注册临时 `MutationObserver`（`childList + subtree`），只等待晚到的主列表。
- 临时观察器回调检查新增节点：节点本身匹配 `.movie-list:not(#recommend-container, #recommend-container *)`，或节点是包含该列表的包裹容器时，调用 `bindList`：
  - 立即遍历 `:scope > .item` 调用 `updatePublishDate`，存量卡片马上高亮；
  - 为列表注册直接 `childList` 观察器，后续追加卡片即时着色；
  - 一旦找到列表即 `disconnect()` 临时观察器，避免长期监听整页 DOM。
- `boundLists` 使用 `WeakSet` 防重复绑定；`TaskSupervisor.abort()`（插件销毁）会同时清理临时观察器与列表观察器。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/list-page/lp-publish-date.ts` | `initPublishDates` 支持无列表时等待容器挂载、绑定晚到列表并处理存量卡 |
| `tests/lp-publish-date-tone.test.ts` | 新增「无列表时等待晚到容器：处理首批卡片并继续监听新增，销毁后停止」与「晚到列表位于新增包裹容器内时也会绑定」2 条回归 |
| `vite.config.ts` / `package.json` | 版本递增至 2.20.8 |

### 大文件体积评估（AGENTS §10.1）

- `lp-publish-date.ts` 131 行、`lp-publish-date.css` 119 行，均远低于 500 行；`list-page-plugin.tsx` 474 行未超限。本次无需拆分。

## 4. 执行验证记录

### 执行环境

- Windows 10.0.26300 x64，Bun，Vitest 4.1.10，项目 `monkey-jhs-disassemble`。
- 界面验证：`dev-sandbox`（`SANDBOX_PORT=4199 bun run scripts/dev-sandbox.ts`）+ omp 托管无头 Chromium。

### 验证命令

| 命令 | 实际输出 | 结论 |
| :--- | :--- | :--- |
| `bunx --no-install vitest run ...（8 个受影响文件）` | `Test Files 8 passed (8)` / `Tests 68 passed (68)` | 通过 |
| `bun run build` | `648 modules transformed`；`2,258.63 kB / gzip 556.30 kB`，`@version 2.20.8` | 通过（既有 layui-layer lightningcss 警告保留） |
| `bunx --no-install stylelint src/styles/list-page/lp-publish-date.css`、`bunx --no-install eslint ...` | 退出码 0 | 通过 |
| `bun run check:structure`、`bun run check:arch`、`bun run check:selectors`、`bun run check:version` | 均通过；`userscript 2.20.8 = package.json 2.20.8` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 101 core files)`；`check-doc-links: OK (247 个文档链接有效; 23 个目录 README 齐备; 15 个主题目录 / 175 个编号文档按层级编号并已入索引)` | 通过 |

### 浏览器实机验证（延迟挂载夹具，Chromium）

- 路由 `/` 返回移除 `.movie-list` 的页面；页面内联脚本在 700ms 后插入带 8 张卡片的 `.movie-list`，500ms 后再追加 1 张 `.item`。
- 初始 `.movie-list .item` 数量为 0（确认脚本先于列表执行）；700ms 挂载后立即出现 7 枚胶囊（偏移 -1 的过去日期保持默认灰），偏移 0 卡片为 `今天`；再追加卡片即时显示 `+7天`、`tone=7`，计算色为 `oklch(0.45 0.155625 41.25)`；控制台错误 0 条。

### 验证结论与已知限制

- 首页主列表晚于 `document-idle` 挂载时，存量卡片立即获得日期胶囊，后续追加卡片即时更新，插件销毁后停止监听。
- 已知限制：真实 JavDB 首页需重装 v2.20.8 后刷新复测；本地验证使用延迟挂载夹具。

## 5. 后续验证建议

1. 在真实 JavDB 首页刷新，确认晚到的列表卡片出现日期胶囊，滚动加载/翻页追加卡片同样即时着色。
2. 在首页与列表页之间切换后确认无重复包裹与残留监听。
