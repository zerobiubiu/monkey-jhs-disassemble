# 变更档案 · 审计、备份与推荐

> **分类**：历史变更档案（不可变正文）
> **目录序号**：05（`changes/` 层一套序号） · **文档序号**：本目录 `01`–`18`（本目录自主维护，共 18 篇）
> **主题**：设计审计、备份恢复、每周推荐、批量清单与 Top250（v1.48.5–v1.50.0）
> **上级索引**：[changes/README.md](../README.md)；写作与新增流程见 [guides/writing-docs.md](../../guides/writing-docs.md)

## 文档清单

| 文档 | 类型 | 版本 / 阶段 | 内容概览 |
| :--- | :--- | :--- | :--- |
| [`01-setting-layer-polish.md`](01-setting-layer-polish.md) | 变更 | v1.48.5 | 设置弹层 `/impeccable polish` 独立复核：critique 快照两条 P1 经核实已由 doc/248（侧栏 tablist + 方向键导航）与 doc/249（危险动作回本面板）实现；本轮新修两处——`.jhs-qs-tip` 补 `role="img"` + `aria-label`（读屏不再只念「问号」）、`cache-panel` 两处信息性文本从 `ink-muted #999`（2.85:1）改 `--jhs-color-text-secondary`（4.69:1）；记录未做项（按钮/开关体系收敛属 distill、其余 13 处 `#999` 属项目级）。补写：原提交引用了本文但文档当时未落盘 |
| [`02-design-audit-src.md`](02-design-audit-src.md) | ⚠️ 已过期 | 审计快照，后续动作见 `55-impeccable-batch-closure.md` | undefined |
| [`03-impeccable-batch-closure.md`](03-impeccable-batch-closure.md) | 变更 | v1.48.6 | 六条命令收口：`document`（两条新 Named Rule + 存量实测写入设计系统、侧车重生成）· `adapt`（开关透明 `::after` 命中区 40×44 + 标签 `<label for>` 联动、问号提示留在 label 外）· `animate`（减动改「减少而非抹平」：停循环与 10 处位移动效、保留状态过渡）· `distill`（两套逐字相同的问号提示 CSS 收敛为 `tip-icon.tsx` + `.jhs-tip-icon`）· `polish`（信息性文本 `#999` 5 处、浅底危险文字 `#f40` 3 处；登记用途与移植保真豁免记录在案）；**顺带修复既有缺陷**：v1.28.15 注释格式化导致 `__HIDENAV2__`/`__SCROLLBAR__` 两处 CSS 注入静默失效（占位符单点声明 + 契约测试）；新增 2 个测试文件（9 用例），套件 43 文件/428 用例 |
| [`04-backup-import-format-and-git-large-file.md`](04-backup-import-format-and-git-large-file.md) | 变更 | v1.48.7 | 修复 Git 大文件 raw 返回元数据与明文误解密叠加问题；同 API 的 SHA blob 回退；本地导入/云端导入/下载统一解码明文/V1/V2；元数据与坏文件导入前拒绝；新增 41 用例（含 28.4 MB 合成正文与 15 项入口接线测试） |
| [`05-cloud-import-effect-verification.md`](05-cloud-import-effect-verification.md) | ⚠️ 已过期 | 排查记录，修复与验收见 `58-backup-full-restore-and-verification.md` | undefined |
| [`06-backup-full-restore-and-verification.md`](06-backup-full-restore-and-verification.md) | 变更 | v1.48.8 | 全键写入/回读/失败补偿；主数据、GM/localStorage/持久数据校验通过才报告成功；确认结果后刷新；505 项测试及 7 项真实 IndexedDB 验收（含 28.4 MB 备份） |
| [`07-home-weekly-recommend-floating-panel.md`](07-home-weekly-recommend-floating-panel.md) | 变更 | v1.48.9 | 首页每周推荐默认收起、按钮控制浮层；保留原生节点与销毁还原；推荐与主列表筛选、排序、翻页及预加载隔离；记录实时 Chrome 验收限制 |
| [`08-weekly-recommend-sidebar-dock.md`](08-weekly-recommend-sidebar-dock.md) | 变更 | v1.48.10 | 首页推荐入口停靠侧栏首位，与操作区增加间距和分隔；加载全部保持第二位，侧栏刷新保活；延续 doc/59 浮层行为 |
| [`09-weekly-recommend-card-processing.md`](09-weekly-recommend-card-processing.md) | 变更 | v1.48.11 | 推荐复用普通卡片状态/标签/评分/翻译/点击；预加载仅打开时调度，去重与多实例同步；标题隐藏更新时间；52 文件 / 588 用例通过，承接 59/60 |
| [`10-weekly-recommend-scoped-filters.md`](10-weekly-recommend-scoped-filters.md) | 变更 | v1.48.12 | 隐藏原生持久收起链接；复用清单/状态星级/预加载三栏，主流与推荐范围独立，多栏交集与异步数据刷新；56 文件 / 623 项通过 |
| [`11-batch-list-membership-and-recovery.md`](11-batch-list-membership-and-recovery.md) | 变更 | v1.49.0，评价范围、选择方式与手动停止由 64 修正 | 视频流批量加入/移出清单、持久预写与成功回查、阻塞进度、失败恢复及未完成评价补同步 |
| [`12-batch-list-groups-and-rating-scope.md`](12-batch-list-groups-and-rating-scope.md) | 变更 | v1.49.1 | 仅目标视频评价阻塞、其他视频后台；详情同款聚合选择、自动编号路由、满员续建、手动停止与明确继续 |
| [`13-batch-rating-and-list-composition.md`](13-batch-rating-and-list-composition.md) | 变更 | v1.49.2 | 清单窗口可选收藏/已读星级，一次开始执行评价与清单；稳定评价身份、独立阶段恢复及原快捷评价保留 |
| [`14-batch-video-concurrency-and-multi-lists.md`](14-batch-video-concurrency-and-multi-lists.md) | 变更 | v1.49.3 | 按视频合并评价与多选清单、可配置并发默认2、原子跨页恢复认领、v1日志迁移与真实双标签隔离验收 |
| [`15-batch-recovery-progress-minimize.md`](15-batch-recovery-progress-minimize.md) | 变更 | v1.49.4 | 仅恢复进度可最小化、保留执行与页面交互、结束闪烁提醒及展开查看结果 |
| [`16-top250-native-pagination.md`](16-top250-native-pagination.md) | 变更 | v1.49.5 | 原站榜单不再被增强入口劫持；区分主导航、原生分页与增强页，记录浏览器 GET 验收及项目文档口径修正 |
| [`17-top250-host-route.md`](17-top250-host-route.md) | 变更 | v1.49.6 | 更正 doc/68 增强入口的旧承载路由；记录线上 404 与登录重定向、真实 HTTP 导航回归及字幕筛选传递 |
| [`18-site-native-tag-filter.md`](18-site-native-tag-filter.md) | 变更 | v1.50.0 | 新增站点原生卡片标签筛选插件 `SiteTagFilterPlugin`：实时采集 `div.tags.has-addons` 原生 `span`（排除 `.status-tag`），不预设名单动态渲染，支持无标签筛选、瀑布流增量、推荐浮层与主列表四栏交集协同 |

## 替代与废弃说明

- [`02-design-audit-src.md`](02-design-audit-src.md)（已过期）：审计快照，后续动作见 [`03-impeccable-batch-closure.md`](03-impeccable-batch-closure.md)。
- [`05-cloud-import-effect-verification.md`](05-cloud-import-effect-verification.md)（已过期）：排查记录，修复与验收见 [`06-backup-full-restore-and-verification.md`](06-backup-full-restore-and-verification.md)。

## 维护约定

- 本目录文档为已执行变更档案：正文不回改，后续变化新建后继文档并标注替代关系；仅修复相对链接。
- 本目录新增文档序号取本目录当前最大序号 + 1（仅本目录内连续，不跨主题目录累计编号）；同时更新本目录清单与 [`changes/README.md`](../README.md)。
- 相关问答与排障记录见 [`qa/README.md`](../../qa/README.md)。
