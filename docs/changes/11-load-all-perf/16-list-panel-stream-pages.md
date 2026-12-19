# 详情页「加入清单」面板改为流式分页显示

> **文档类型**：变更记录 / 修复
> **文档状态**：✅ 已执行
> **影响范围**：`src/plugins/detail-page-button/dpb-list-panel-fetch.ts`、`dpb-list-panel.tsx`、`detail-page-button-plugin.tsx`、`tests/dpb-list-panel-stream.test.ts`
> **前置文档**：[`docs/changes/06-filter-stack-audit/11-uiux-implicit-bug-audit.md`](../06-filter-stack-audit/11-uiux-implicit-bug-audit.md) P3-6
> **替代文档**：无
> **生效版本**：v2.20.3

## 1. 背景

用户反馈：加载全部页面 item 时不应等全部分页加载完才一次性显示，应该流式地加载一页就显示一页。

详情页「加入清单」面板（`.jhs-list-panel`）此前由 `loadAllListPages` 调用 `fetchAllListPageEntries`，
先把 `/users/simple_lists` 的全部分页聚合进数组，等所有页完成后才一次性追加进隐藏 modal 容器并整块重绘面板。
聚合期间面板只显示骨架「正在读取…」，清单页数多时首屏已载入的清单也无法操作（对应审计 P3-6）。

## 2. 方案

- `fetchAllListPageEntries(videoId, onPage?)`：每页解析出条目后立即回调 `onPage(entries, page)`；
  回调返回 `false` 时提前停止后续分页请求（用于站点替换容器后放弃旧请求）。
- `loadAllListPages` 改为流式：
  - 开始即把容器标记为 `jhsPagesStatus='streaming'` 并重绘，原生 ajax 已载入的首屏条目立即显示（仅旧容器分页任务仍在途时先显示骨架）；
  - 每页到达后按 `data-list-id` 与容器内现有条目的并集去重，缺失条目 `importNode` 后立刻追加并重绘；
  - 全部分页完成后置 `complete`；中途失败保留已载入页并置 `partial`，显示原有「部分清单未载入」提示；
  - 每次写入前校验 `_listPanelPaginationGeneration` 与当前容器引用，站点替换 modal 容器后旧分页停止追加，
    不污染新容器。
- 展示层：`applyListPanelView` 在 `streaming` 时汇总追加 ` · 正在读取…`；`renderListPanel` 在 `streaming` 时
  保持 `aria-busy=true`，`complete/partial` 时置 `false`；搜索/排序可作用于已显示条目；
  `data-list-coverage` 仅在 `complete` 时为 `complete`，新建清单按钮仍等到全部载入后才可用。
- 仍只写隐藏 modal 原生 checkbox，展示面板按 `data-list-id` 映射，不引入第二套写入链路。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/detail-page-button/dpb-list-panel-fetch.ts` | `ListPanelPageCallback` 类型；`fetchAllListPageEntries` 增加 `onPage` 逐页回调与提前停止；`loadAllListPages` 逐页去重追加、`streaming/complete/partial` 状态与容器替换守卫；失败日志改 `clog.warn` |
| `src/plugins/detail-page-button/dpb-list-panel.tsx` | `renderListPanel` 正常首屏进入直接流式渲染（仅旧分页任务在途时显示骨架）并按 `streaming` 设置 `aria-busy`；`applyListPanelView` 增加 `正在读取…` 汇总后缀与流式空态文案；导出 `ListPanelPageCallback` 类型 |
| `src/plugins/detail-page-button-plugin.tsx` | `_fetchAllListPageEntries` 委托透传可选 `onPage` 参数 |
| `tests/dpb-list-panel-stream.test.ts` | 新增 5 条 jsdom 用例：逐页追加与完成态、重复 listId 去重、中途失败保留已载入页、容器替换丢弃旧分页、`onPage` 提前停止与 streaming 汇总文案 |
| `vite.config.ts` / `package.json` | 版本 2.20.2 → 2.20.3 |
| `docs/modules/detail-page-button.md` | 补记专项测试文件 |

## 4. 执行验证记录

### 执行环境

Windows 10.0.26300 x64，Bun + Vitest 4.1.10，项目 `monkey-jhs-disassemble`；Chromium 无头浏览器（eval 路由夹具）。

### 验证命令与实际输出

| 命令 | 结果 |
| :--- | :--- |
| `bunx vitest run tests/dpb-list-panel-stream.test.ts` | 1 文件 / 5 用例通过（Duration 1.69s） |
| `bunx tsc -b --pretty false` | 退出码 0 |
| `bun run build` | 646 modules，`dist/monkey-jhs-disassemble.user.js` 2,250.17 kB / gzip 554.17 kB；`@version` 2.20.3 |
| `bun run test` | 141 文件 / 1554 用例通过（最终隔离复跑 Duration 23.80s） |
| `bun run lint` / `bun run lint:css` | 退出码 0 |
| `bunx eslint src/plugins/detail-page-button/dpb-list-panel-fetch.ts src/plugins/detail-page-button/dpb-list-panel.tsx src/plugins/detail-page-button-plugin.tsx tests/dpb-list-panel-stream.test.ts` | 退出码 0，无输出 |
| `bun run check:structure` | OK（498 files, 99 dirs；0 file-ceilings） |
| `bun run check:arch` | OK（574 modules, 498 source files；跨域边 26 条 / 15 对全部登记） |
| `bun run check:alias` | OK（8 个别名三处一致） |
| `bun run check:selectors` | OK（78 files, 233 literals；1 file below baseline） |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 101 core files)`；`check-doc-links: OK (242 个文档链接有效; 23 个目录 README 齐备; 15 个主题目录 / 170 个编号文档按层级编号并已入索引)` |
| `bun run check:version` | `check-version-sync: OK (userscript 2.20.3 = package.json 2.20.3)` |

### 浏览器实测（无头 Chromium，路由夹具）

在 `/v/DEMO01` 详情页夹具上注入与真实页面同构的 `nav`、`#otherSiteBox`、`#save-list-button`、
`#modal-save-list [data-list-target="listContainer"]`；模拟原生 ajax 200ms 后写入首页清单 `L1,L2`；
`/users/simple_lists` 分页路由每页延迟 1200ms：page1=`L1,L2`、page2=`L2,L3`、page3=`L4`。采样结果：

| 时刻 | `jhsPagesStatus` | `listCoverage` | `aria-busy` | 汇总 | 面板条目 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 中间态（page2 已到、page3 在途） | `streaming` | `streaming` | `true` | `已加入 0 / 3 · 正在读取…` | `L2,L1,L3` |
| 完成（page3 到达） | `complete` | `complete` | `false` | `已加入 0 / 4` | `L2,L1,L4,L3` |

modal 容器内 `input[data-list-id]` 为 `L1,L2,L3,L4`，重复的 `L2` 只保留一份；完成前后无报错日志。

### 验证结论与已知限制

- 面板按页流式显示：中间态已能展示并操作已到达页的清单条目，完成后提示消失；失败与容器替换路径由定向用例覆盖。
- 流式期间每页到达都会整块重建展示行（沿用现有 `renderListPanel` 同步模型），保留搜索/排序输入值与 checkbox 焦点；
  清单页数很多的极端情况下会出现行列表按页刷新，属预期行为。
- 页面夹具为隔离验证用路由注入，未在真实 JavDB 账号上复测；残余风险限于真实站点 modal 容器重建时序。

## 5. 后续验证建议

1. 真实详情页打开「加入清单」面板：清单跨多页时应先看到首页清单行与「正在读取…」，后续页陆续补入，结束后提示消失。
2. 流式中途勾选/取消某一项、使用搜索与排序，确认完成后状态一致、无重复行。
3. 流式中途让站点重建 modal 容器（如勾选触发局部刷新），确认旧分页不写入新容器。
