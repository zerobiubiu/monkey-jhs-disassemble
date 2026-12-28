# 变更档案 · 视频流卡片重设计

> **分类**：历史变更档案（不可变正文）
> **目录序号**：10（`changes/` 层一套序号） · **文档序号**：本目录 `01`–`35`（本目录自主维护，共 35 篇）
> **主题**：视频流卡片重设计与悬停交互（v2.11.0–v2.13.15；v2.20.4–v2.20.11；v2.22.1–v2.22.2；v2.22.8–v2.22.9）
> **上级索引**：[changes/README.md](../README.md)；写作与新增流程见 [guides/writing-docs.md](../../guides/writing-docs.md)

## 文档清单

| 文档 | 类型 | 版本 / 阶段 | 内容概览 |
| :--- | :--- | :--- | :--- |
| [`01-javdb-card-redesign-and-open-behavior.md`](01-javdb-card-redesign-and-open-behavior.md) | 变更 | v2.11.0 | JavDB 视频流卡片重设计（等高对齐 + 顶部 32px 统一状态栏 + 隐藏原站封面右下角角标）、左键 iframe / 中键与 Ctrl+左键后台新标签打开，及修复站点原生 `[missing "en.more" translation]` |
| [`02-javdb-card-cover-position-fix.md`](02-javdb-card-cover-position-fix.md) | 变更 | v2.11.1 | 修复 v2.11.0 解除 `.cover` 相对定位导致封面图下移遮挡标题的问题：恢复 `.cover` 相对定位并用 `top: -27px` 将评分与 MissAV 胶囊精准定位至顶部 32px 状态栏 |
| [`03-javdb-card-topbar-polish-and-inline-missav-jump.md`](03-javdb-card-topbar-polish-and-inline-missav-jump.md) | 变更 | v2.11.2 | 精修 JavDB 卡片顶部 34px 状态栏底色与间距，将已读分值移至已观看左侧并恢复原版橙金渐变胶囊，保留底部原生标签栏 MissAV 内联标签并支持点击直达 MissAV 视频页 |
| [`04-javdb-card-fullbleed-visual-redesign.md`](04-javdb-card-fullbleed-visual-redesign.md) | 变更 | v2.11.3 | 重构 JavDB 卡片视觉：封面满幅出血去左右白边、32px 石板灰工具头 + 精致双层阴影，2 行深墨灰标题与紧凑元数据压缩 ~40% 白底文字区，消除满屏白花花感 |
| [`05-javdb-card-plan-b-clean-cover-redesign.md`](05-javdb-card-plan-b-clean-cover-redesign.md) | 变更 | v2.12.0 | 落地 JavDB 视频流卡片方案 B 大规模重构：移除顶部白条、封面满幅纯净、状态与原版橙金分值下置封面下第 1 行与番号同行、评分与日期合行、底部统一栏保留清单与 MissAV 双跳转 |
| [`06-status-filter-cover-selector-and-watched-badge-gap.md`](06-status-filter-cover-selector-and-watched-badge-gap.md) | 变更 | v2.12.1 | 修复 `STATUS_TAG_SELECTOR` 漏检 `.cover` 内状态标签导致状态筛选栏无筛选项的问题，并对齐已读评分与状态胶囊同高 22px、拉开呼吸间隙消除重叠 |
| [`07-javdb-card-polish-copy-status-and-missav-tag-merge.md`](07-javdb-card-polish-copy-status-and-missav-tag-merge.md) | 变更 | v2.12.2 | JavDB 卡片七项精修：上部 1/4 状态色带与微点、清透暖琥珀已读分值、番号旁纯图标复制按钮、MissAV 并入标签筛选行、MissAV 最右悬停动效、多清单与多标签全宽排版 |
| [`08-unified-watched-7-states-floating-cover-and-fixed-layout.md`](08-unified-watched-7-states-floating-cover-and-fixed-layout.md) | 变更 | v2.13.0 | 双站（JavDB + MissAV）底层已读 7 种子状态融合重构（未知评分 + 0–5 星均归属已观看）与筛选同步；JavDB 固定标题行高、蓝色番号、同高分割线、顶翼状态标记与悬停突破边框悬浮放大封面 |
| [`09-javdb-card-hover-inplace-bottom-tags-and-status-dot.md`](09-javdb-card-hover-inplace-bottom-tags-and-status-dot.md) | 变更 | v2.13.1 | 修复悬停封面弹出偏移改为原地突破边框放大、恢复底部原生标签栏贴底齐平，并拉满顶部状态底座色带与恢复右上角发光状态圆点 |
| [`10-shared-status-badge-component-and-cover-hover-polish.md`](10-shared-status-badge-component-and-cover-hover-polish.md) | 变更 | v2.13.2 | JavDB 与 MissAV 全面共用平台层视频状态融合组件并根治 JavDB 已观看漏融评星；封面仅悬停图片原地无圆角放大且 drop-shadow 消除非满幅矩形虚影、修齐顶部色带边角 |
| [`11-split-watched-pill-dot-transition-and-topbar-seam.md`](11-split-watched-pill-dot-transition-and-topbar-seam.md) | 变更 | v2.13.3 | 双站重设计已观看为一体双段 Split Pill、封面悬停时右上角圆点 200ms 同步缩小淡出，并修平顶部状态色带左右 1px 阶梯瑕疵 |
| [`12-javdb-batch-selection-rightclick-toolbar-and-missav-badge-ux.md`](12-javdb-batch-selection-rightclick-toolbar-and-missav-badge-ux.md) | 变更 | v2.13.4 | 去掉双色拼接改为纯色竖线融合已观看胶囊、卡片上方直角下方圆角与四边统一边框、批量选中强辨识+38px热区+右键切换+单行毛玻璃操作条、MissAV状态标签跳转动效 |
| [`13-javdb-cover-hover-zone-vlt-bottom-and-missav-arrow.md`](13-javdb-cover-hover-zone-vlt-bottom-and-missav-arrow.md) | 变更 | v2.13.5 | 收窄封面放大热区至图片本体并隔离状态胶囊与 checkbox 热区（加 90ms 防误触）、无原生标签时清单贴底齐平、移除 MissAV 状态标签右侧箭头图标 |
| [`14-javdb-cover-shrinkwrap-shadow-and-empty-tags-align.md`](14-javdb-cover-shrinkwrap-shadow-and-empty-tags-align.md) | 变更 | v2.13.6 | 预置同构透明 drop-shadow 实现封面阴影同步平滑渐显、收缩非满幅封面 img 盒模型精准限缩热区、修复原站空 `.tags.has-addons` 导致无标签卡片清单未贴底的问题 |
| [`15-suppress-native-cover-hover-double-scale.md`](15-suppress-native-cover-hover-double-scale.md) | 变更 | v2.13.7 | 压制 JavDB 原站自带的 `a:hover`/`.cover:hover` 封面缩放，根治正方形/窄幅封面移入两侧底色时先缩放一次、移入图片再缩放二次的问题 |
| [`16-javdb-cover-inset-hover-zone-and-fast-return.md`](16-javdb-cover-inset-hover-zone-and-fast-return.md) | 变更 | v2.13.8 | 封面注入独立于缩放的内缩热区 `.jhs-cover-hover-zone`（按真实图片比例收缩至 74%×74%），移出内缩区无需离开放大边界即 110ms 快速缩回 |
| [`17-javdb-card-unified-footer-well-vertical-center.md`](17-javdb-card-unified-footer-well-vertical-center.md) | 变更 | v2.13.9 | 卡片分割线下方重设计为贴底统一柔和底栏（Footer Well），单行清单/标签跨占底栏垂直居中，彻底消除单双行混排白洞断层 |
| [`18-javdb-card-dual-track-fixed-slots.md`](18-javdb-card-dual-track-fixed-slots.md) | 变更 | v2.13.10 | 落地卡片底部模式 2 · 双轨固定语义槽：固定上轨清单 + 下轨标签，空槽呈现纯 CSS 轻虚线「无清单 / 无标签」占位，双轨整排严格齐平 |
| [`19-detail-page-title-translation-hierarchy.md`](19-detail-page-title-translation-hierarchy.md) | 变更 | v2.13.11 | 优化详情页标题与译文显示：去除译文重复拼接番号，重构为「蓝色番号 → 中文主标题 → 日文原文副标题」三层清晰排版 |
| [`20-detail-page-title-inline-black-code.md`](20-detail-page-title-inline-black-code.md) | 变更 | v2.13.12 | 详情页番号恢复深黑并与中文主标题同行基线对齐，日文原文作为柔和副标题居于第二行 |
| [`21-javdb-card-cover-status-and-inline-tags.md`](21-javdb-card-cover-status-and-inline-tags.md) | 变更 | v2.13.13 | JavDB 卡片移除封面右上角圆点并替换为视频状态胶囊（保留封面浮起隐藏动画），原番号右侧承接 JavDB 标签、MissAV 收藏状态与无标签占位，底部收敛为纯视频归属清单轨 |
| [`22-javdb-card-status-zindex-and-checkbox-fix.md`](22-javdb-card-status-zindex-and-checkbox-fix.md) | 变更 | v2.13.14 | 修复封面状态标签被浮起封面瞬间遮挡看不到过渡动画（`z-index: 61 !important`）以及 `.tags.has-addons` 拦截包含块导致批量勾选框错位到标签上的问题 |
| [`23-javdb-card-soft-batch-selection-ring.md`](23-javdb-card-soft-batch-selection-ring.md) | 变更 | v2.13.15 | 柔和化卡片批量选中外框与阴影，消除连续选中时粗外环溢入间隙干扰相邻卡片的问题 |
| [`24-card-publish-date-tone.md`](24-card-publish-date-tone.md) | 变更 / UI | v2.20.4 | 视频流卡片发布日期按本地日历日着色：今天绿、第 5 天黄、第 9 天及以后红，中间日逐日 OKLCH 过渡；过去日期保持默认灰，亮/暗主题双套色板，跨天自动重算（样式由 25 增强） |
| [`25-card-publish-date-pill-style.md`](25-card-publish-date-pill-style.md) | 变更 / UI | v2.20.5 | 发布日期色阶可读性增强：未来日期改为加粗胶囊徽标（同色 18% 浅底 + 1.5px 描边），重调亮/暗 OKLCH 色板保证胶囊底色对比度 ≥ 4.5:1；样式拆分至 `lp-publish-date.css`（胶囊方案由 26 移除） |
| [`26-card-publish-date-bold-text.md`](26-card-publish-date-bold-text.md) | 变更 / UI | v2.20.6 | 移除胶囊徽标，改为纯文字方案：未来日期 13px/700 加大加粗并采用更深高饱和 OKLCH 色阶（亮色对比度 ≥ 5.5:1、暗色 ≥ 6.0:1），行高收窄维持 Row 3 高度 |
| [`27-card-publish-date-countdown.md`](27-card-publish-date-countdown.md) | 变更 / UI | v2.20.7 | 替代 26：日期浅底胶囊、OKLCH 逐日色点和独立的实际天数倒计时，兼容明暗主题和动态追加 |
| [`28-card-publish-date-async-list.md`](28-card-publish-date-async-list.md) | 变更 / 修复 | v2.20.8 | 修复首页列表晚于 document-idle 挂载时日期高亮不生效：无列表时临时观察 body，挂载后立即处理存量卡片并接入增量监听 |
| [`29-card-bottom-row-two-line-layout.md`](29-card-bottom-row-two-line-layout.md) | 变更 / UI | v2.20.9 | 卡片底部信息行重排：左评分双行居左不截断、右时间固定列宽居中；日期改为双行小圆角徽章（色点+倒计时上行、完整日期下行），过去日期纯文本同轴居中，统一信息行高度 |
| [`30-score-leading-space-alignment.md`](30-score-leading-space-alignment.md) | 变更 / 修复 | v2.20.10 | 修复真实站点评分文本前导 `&nbsp; ` 导致第二行首字比星级右缩进：移除 `.score > .value` 文本节点前导空白，可见文字左缘与星级严格对齐 |
| [`31-card-bottom-row-refinement.md`](31-card-bottom-row-refinement.md) | 变更 / UI | v2.20.11 | 底部信息行精修：评分 12px 常规字重、清除左缩进并首尾去空白；徽章减重（11px SemiBold 倒计时 + 10px Normal 日期、5px 色点、柔和描边/浅底、高度约 33px）；右侧固定列宽 88px 严格居中 |
| [`32-missav-group-saved-badge.md`](32-missav-group-saved-badge.md) | 变更 / UI | v2.22.1 | MissAV 视频流折叠组聚合显示 MissAV 收藏状态：多收藏显示 `×2`/`×3` 计数，不含暴露主卡时切换虚线模式，展开后还原各卡片原生状态且不污染筛选属性 |
| [`33-javdb-detail-missav-saved-row.md`](33-javdb-detail-missav-saved-row.md) | 变更 / UI | v2.22.2 | JavDB 视频详情页 `.movie-panel-info` 新增 MissAV 收藏状态行（独立于 `#otherSiteBox`），区分无快照/未收藏/单变体/多变体 `×N` 直达链接，支持亮暗双主题与实时刷新 |
| [`34-card-inline-tag-collapse.md`](34-card-inline-tag-collapse.md) | 变更 / UI | v2.22.8 | JavDB 卡片番号右侧标签区保持同行不增高：动态分配宽度并回补余量、超出折叠为 `+N`（含 MissAV 玫瑰提示态），点击/悬停展开单例全部标签浮层且零污染筛选采集 |
| [`35-card-tag-priority-order.md`](35-card-tag-priority-order.md) | 变更 / UI | v2.22.9 | 调整卡片标签展示与折叠优先级为 `MissAV > 中文 > 含磁链 > 其它`（排除否定标签，卡片与浮层 `order` 同步、DOM 采集顺序不变） |

## 维护约定

- 本目录文档为已执行变更档案：正文不回改，后续变化新建后继文档并标注替代关系；仅修复相对链接。
- 本目录新增文档序号取本目录当前最大序号 + 1（仅本目录内连续，不跨主题目录累计编号）；同时更新本目录清单与 [`changes/README.md`](../README.md)。
- 相关问答与排障记录见 [`qa/README.md`](../../qa/README.md)。
