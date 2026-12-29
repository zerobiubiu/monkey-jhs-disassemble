# 变更档案 · UI 重设计与跨站收藏

> **分类**：历史变更档案（不可变正文）
> **目录序号**：08（`changes/` 层一套序号） · **文档序号**：本目录 `01`–`14`（本目录自主维护，共 14 篇）
> **主题**：跨站收藏、Shoelace 设置中心与筛选栈视觉（v2.8.0–v2.9.6；v2.22.10–v2.22.15）
> **上级索引**：[changes/README.md](../README.md)；写作与新增流程见 [guides/writing-docs.md](../../guides/writing-docs.md)

## 文档清单

| 文档 | 类型 | 版本 / 阶段 | 内容概览 |
| :--- | :--- | :--- | :--- |
| [`01-cross-site-missav-saved-score-and-group.md`](01-cross-site-missav-saved-score-and-group.md) | 变更 | v2.8.0 | MissAV 原生收藏反向镜像（独立 GM 键/修订号/发布锁，空快照也发布）→ JavDB 卡片/详情徽标与第五栏筛选；已读评分跨站透传（MissAV 徽标 `★N` + 星级筛选，协议 v2）；MissAV 同番号卡片折叠（版本优先级、展开还位、筛选联动、收藏页禁用）与 `platform/site/missav-grid-cell` 共享件；每周推荐浮层经 `filter-surface` 接入第五栏；插件 45→47、platform 83→84；106 文件 / 1228 用例、e2e 8 页面 / 89 项 |
| [`02-ui-redesign-shoelace-rating-filters-and-sandbox.md`](02-ui-redesign-shoelace-rating-filters-and-sandbox.md) | 变更 | v2.9.0 | 设置中心迁移 Shoelace（8 组件按需静态注册 + 主题作用域收窄 + 220px 图标侧栏/独立滚动主区/脏态底栏）；筛选栈改为状态 → 视频清单 → 紧凑行（预加载/网站标签/MissAV 收藏三栏同行），主列表与推荐浮层共用 `placeFilterBar`；MissAV 状态徽标右上角、评分独立右下角，同番号折叠改封面左上角叠层胶囊 + 栈内联静默开关 + GM 菜单；新增 `bun run dev:sandbox` 离线仿真站点；列存导入透传 `schemaVersion` 保留 v3 0 星；对 doc/72、doc/73 布局结论作补充更新 |
| [`03-missav-overlay-javdb-badge-fixed-filters-and-shortcut-ui.md`](03-missav-overlay-javdb-badge-fixed-filters-and-shortcut-ui.md) | 变更 | v2.9.1 | 修复 MissAV `.aspect-w-16 > *` 将评分与同番号折叠胶囊拉满整宽的缺陷并补齐沙盒夹具；JavDB MissAV 收藏角标升级高辨识度玫瑰红胶囊并支持捕获阶段点击直达 MissAV 详情页；筛选栈第三行改为确定性命名网格槽位（宽屏固定三列/中屏两行/窄屏三行）杜绝动态跳动；修复设置快捷键页标题居中漂移、旧绿开关残留、暗色适配与打开即误亮脏态 |
| [`04-missav-sync-speed-badge-tooltip-and-filter-dnd.md`](04-missav-sync-speed-badge-tooltip-and-filter-dnd.md) | 变更 | v2.9.2 | MissAV 收藏同步改为首页识总页后 6 路并发抓取（429/503 自动降速重试 + 单条进度提示 + 落库直发免回查 IDB + 防抖降至 50ms）；移除 JavDB 视频详情页 MissAV 收藏展示；JavDB 卡片左下角角标改为低亮度半透明纯心形圆标（保留点击直达）；根治状态标签悬停空白块（空 `data-tip=""` 防护）；JavDB 筛选栈支持顶层行垂直与紧凑行三槽水平拖放排序并持久化记忆 |
| [`05-filter-stack-five-rows-and-ui-refinement.md`](05-filter-stack-five-rows-and-ui-refinement.md) | 变更 | v2.9.3 | 将 JavDB 筛选栈「预加载 / 标签 / MissAV」重新展开为独立多行（五栏全部直属 `.jhs-filter-stack`、移除紧凑行包裹）；拖放排序收敛为五栏任意垂直重排并自动迁移旧版紧凑行配置；按 Refactoring UI 精修五栏 UI（克制工具表面、subgrid 列对齐、6px/1px 工具芯片、虚线次级无标签、五栏统一高对比实色激活态与生效行抓手点亮），完整保留全部既有筛选与推荐浮层能力 |
| [`06-filter-stack-javdb-native-palette.md`](06-filter-stack-javdb-native-palette.md) | ⚠️ 部分更新 | 芯片 Bulma 色板与 subgrid 仍有效；「去掉底板、透贴画布」由 `97-filter-stack-panel-background.md` 撤销 | undefined |
| [`07-filter-stack-panel-background.md`](07-filter-stack-panel-background.md) | 变更 | v2.9.5 | 筛选栈放回带底板的工具表面：亮 `#f8fafc` / 暗 `#1a1c20` 圆角框；芯片保持 Bulma 白底细框与 subgrid 列对齐；行标签改为 `#475569` 以在底板上达到 AA |
| [`08-filter-chip-source-colors.md`](08-filter-chip-source-colors.md) | 变更 | v2.9.6 | 筛选芯片改成按内容宽度、行内左对齐的凸起格，并按来源标签上色：站内标签抄卡片 `.tag`，状态用状态色，清单用标签 style，MissAV 已收藏用玫瑰，预加载用四态色 |
| [`09-missav-saved-wipeout-guard-and-variant-priority.md`](09-missav-saved-wipeout-guard-and-variant-priority.md) | 变更 / 修复 | v2.22.10 | 修复 MissAV 收藏被动校对/空页误清库、跨域名单条覆盖共享 GM 快照、最后一条取消后跳过补发空快照死角及站方全标「中文字幕」导致折叠主卡选错的问题，拆出 `missav-saved-parse.ts` 并补充 15 条回归测试 |
| [`10-missav-saved-sync-shortcut.md`](10-missav-saved-sync-shortcut.md) | 🚫 已替代 | v2.22.11 | 在 MissAV 顶层页面注册 `Alt+Shift+M` 键盘快捷键（已由 `11-missav-saved-sync-quick-button.md` 替代为页内快捷按钮） |
| [`11-missav-saved-sync-quick-button.md`](11-missav-saved-sync-quick-button.md) | 变更 | v2.22.12 | 替代 10：移除 `Alt+Shift+M` 键盘快捷键，在 MissAV 筛选栈底部新增「补齐 MissAV 收藏」快捷按钮并经事件桥接复用单飞同步链路，完成沙盒 Chrome 实测（挂载范围由 12 收窄至收藏页） |
| [`12-missav-saved-button-only-on-saved-page.md`](12-missav-saved-button-only-on-saved-page.md) | 变更 | v2.22.13 | 将 `.jhs-missav-sync-saved-btn` 收窄至仅在 `/{lang}/saved` 收藏页挂载，其余列表页与首页不显示 |
| [`13-missav-saved-sync-rate-limit.md`](13-missav-saved-sync-rate-limit.md) | 变更 | v2.22.14 | 收紧 MissAV 收藏全量同步并发（6→2）、发包最小间隔（0→350ms）、429 降速（→串行 1 / 间隔≥800ms / 退避 1.5s）及串行节流（60→350ms） |
| [`14-missav-saved-sync-strict-serial.md`](14-missav-saved-sync-strict-serial.md) | 变更 | v2.22.15 | 改为默认严格串行（并发 1 / 间隔 1000ms / 退避 2s），HTTP 失败带页码，识别 `403` `cf-mitigated` 并放宽进度 Toast 至 `300s` |

## 替代与废弃说明

- [`06-filter-stack-javdb-native-palette.md`](06-filter-stack-javdb-native-palette.md)（部分更新）：芯片 Bulma 色板与 subgrid 仍有效；「去掉底板、透贴画布」由 [`07-filter-stack-panel-background.md`](07-filter-stack-panel-background.md) 撤销。
- [`10-missav-saved-sync-shortcut.md`](10-missav-saved-sync-shortcut.md)（已替代）：用户澄清需要的是页内「快捷方式」按钮而非键盘快捷键，已由 [`11-missav-saved-sync-quick-button.md`](11-missav-saved-sync-quick-button.md) 替代。

## 维护约定

- 本目录文档为已执行变更档案：正文不回改，后续变化新建后继文档并标注替代关系；仅修复相对链接。
- 本目录新增文档序号取本目录当前最大序号 + 1（仅本目录内连续，不跨主题目录累计编号）；同时更新本目录清单与 [`changes/README.md`](../README.md)。
- 相关问答与排障记录见 [`qa/README.md`](../../qa/README.md)。
