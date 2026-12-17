# 列表筛选与每周推荐（跨域流程）

> **类型**：架构细则（跨域流程） · **状态**：✅ 当前
> **上级**：[`../../ARCHITECTURE.md`](../../ARCHITECTURE.md) §3.4.1
> **相关域**：[`list-page.md`](../modules/list-page.md)、[`filter-surface.md`](../modules/filter-surface.md)、[`status-tag-filter.md`](../modules/status-tag-filter.md)、[`site-tag-filter.md`](../modules/site-tag-filter.md)、[`other-site.md`](../modules/other-site.md)、[`missav-status-filter.md`](../modules/missav-status-filter.md)、[`video-lists-tag.md`](../modules/video-lists-tag.md)

## 首页「每周推荐」与列表筛选

首页「每周推荐」由 `ListPagePlugin` 在首个异步操作前初始化 `list-page/weekly-recommend.tsx`：
原生标题到 `#recommend-container` 的连续兄弟节点移入默认收起的非模态浮层；入口仅在首页显示，
停靠于 `.jhs-lp-batch-side` 最上方，与加载全部及选择操作用间距和细线分隔，按钮控制开关，
销毁时按注释锚点还原。推荐复用普通卡片的状态、评分、清单标签、翻译和点击处理，主列表排序、
翻页、批量选择和筛选统计仍保持独立；推荐预加载仅在浮层打开时调度，同番号任务与徽标共享。
推荐卡片身份或原生番号/链接变化触发增量处理，标签与徽标更新不反复触发；标题只展示推荐名称与更新周期。
浮层复用清单、状态/星级、预加载及站点原生标签四套筛选组件，以 `FilterScope` 分别维护挂载点、卡片范围、计数和选中状态；
默认主页面查询排除局部范围控件，主列表与浮层均通过 `filter-scope` 隐藏标记组成多栏交集，并通过 `filter-chips` 共享左键包含/右键排除/四栏独立双击单选与栈容器空白双击清空；清单标签跨标签页实时同步永久开启并按番号合批刷新。原生「收起到下次更新」链接在浮层标题内隐藏。

状态/星级筛选以 `car_list` 索引为权威：跨标签页或详情弹窗写入后按远程修订号重建索引并按索引补齐/清理卡片状态标签（维持单标签不变式：无记录时只清收藏/已观看/已屏蔽三类，有记录需重写时清空该卡全部 `.status-tag` 再注入优先级标签）；已包含/已排除的芯片在计数归零后保活，未选中的零计数仍清理；其他栏变化会重算预加载栏计数；`filterMovieList` 的 hide 模式显隐统一走 `reconcileFilterVisibility` 交集裁决，不得用 `show()/hide()` 覆盖筛选标记。

列表页筛选栈默认顺序由 `FILTER_BAR_PRIORITY` 单点权威决定：状态（含星级）→ 视频清单 → 预加载 → 网站标签 → MissAV 收藏，主列表、推荐浮层与 MissAV 三栏统一接入 `platform/site/filter-shell` 方案 A 壳层（默认收起为单行紧凑工具条 + 维度 Popover + 已选摘要条 + 命中计数 + 一键重置 + 点击排除模式，可一键「展开全部」切回 `subgrid` 全览面板并支持芯片搜索与五栏拖放排序持久化）。
