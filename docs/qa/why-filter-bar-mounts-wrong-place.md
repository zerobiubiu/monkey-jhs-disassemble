# 为什么首页清单标签筛选栏不显示，或筛选栏跑到卡片网格里？

> **记录日期**：2026-12-17
> **来源**：实机反馈与 DOM 检查（首页 `/`、导演/片商/番号列表页）
> **关联变更文档**：[`10-list-mount-anchor.md`](../changes/04-refactor-cleanup/10-list-mount-anchor.md)、[`11-mount-point-position.md`](../changes/04-refactor-cleanup/11-mount-point-position.md)、[`12-filter-bar-order.md`](../changes/04-refactor-cleanup/12-filter-bar-order.md)、[`06-list-mount-below-toolbar.md`](../changes/09-filter-shell/06-list-mount-below-toolbar.md)
> **状态**：✅ 已修复（v1.48.1–v1.48.3、v2.10.5）

## 问题

1. 首页是列表页、卡片与状态下筛选栏都在，但「清单标签筛选栏」不显示；
2. 修完回退后首页布局错乱：筛选栏被插进卡片网格里；
3. 导演/片商/番号等列表页的筛选框跑到了 `div.toolbar` 上方；
4. 三根筛选栏有时顺序与预期不一致。

## 简短回答

**挂载锚点不在所有页面都满足结构式选择器，而各插件各自维护的回退链不一致**：

- 清单标签栏只认结构式一条链 `body > section > div > div.tabs.is-boxed`，首页实测该元素存在但不在该层 → 命中 0 静默返回；
- 宽松回退找到了 `.tabs.is-boxed` 但插入方位错误，掉进卡片网格；
- 导演/片商/番号页的候选锚点高于 `div.toolbar`；
- 顺序问题来自三根筛选栏各自挂载，先后顺序不确定。

## 根因与证据

| 问题 | 证据 / 根因 | 修复 |
| :--- | :--- | :--- |
| 首页清单标签栏不显示（doc/48） | 实测首页：`stfBar: true / vltBar: false`；`.tabs.is-boxed` 计数 1，但 `body > section > div > div.tabs.is-boxed` 计数 0；`stf-ui` 有兜底链，`vlt-filter-bar` 只有结构式一条 | 新增共享单点 `src/platform/site/list-mount.ts`（`findListMountTarget`）：演员页标签区 → 结构式 → 宽松式 → 内层容器首子元素；列表变更时重试挂载 |
| 修饰后布局错乱（doc/49） | 宽松回退把插入点带进卡片网格；`doBuild` 里还有一份重复方位判断 | 抽 `applyListMountPoint` 单点决定方位：结构式标签栏之后 / 影片列表之前 / 容器顶部；用例断言方位与同层性 |
| 筛选框高于工具栏（doc/104） | 导演/片商/番号等页面候选锚点在 `div.toolbar` 之上 | `findListMountPoint` 保证候选锚点始终不高于 `listToolbar` |
| 三栏顺序不定（doc/50） | 三根筛选栏各自挂载、并发先后不确定 | 统一 `jhs-filter-stack` 容器 + `FILTER_BAR_PRIORITY`（筛选 10 / 状态 20 / 预加载 30）+ `mountFilterBar()` |

## 结论与后续

- 站点注入不要为每个插件各写一套挂载链；锚点查询与方位规则必须单点化（现为 `src/platform/site/list-mount.ts` + `arch` 注册表选择器）。
- 排序类问题用「统一容器 + 显式优先级」解决，不用「先挂完再搬」的补丁。
