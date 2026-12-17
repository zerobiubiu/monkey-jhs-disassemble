# 变更档案 · 筛选壳层

> **分类**：历史变更档案（不可变正文）
> **目录序号**：09（`changes/` 层一套序号） · **文档序号**：本目录 `01`–`15`（本目录自主维护，共 15 篇）
> **主题**：筛选壳层重设计与双站同步（v2.10.0–v2.10.14）
> **上级索引**：[changes/README.md](../README.md)；写作与新增流程见 [guides/writing-docs.md](../../guides/writing-docs.md)

## 文档清单

| 文档 | 类型 | 版本 / 阶段 | 内容概览 |
| :--- | :--- | :--- | :--- |
| [`01-filter-shell-redesign.md`](01-filter-shell-redesign.md) | 变更 | v2.10.0 | 双站视频流筛选组件重新设计（方案 A）：JavDB 主列表/每周推荐浮层与 MissAV 三栏统一接入非侵入式筛选壳层（默认单行工具条 + 维度 Popover + 按需展开全览面板 + 已选摘要条 + 芯片搜索 + 显式排除模式 + 灰度优先芯片降噪） |
| [`02-filter-shell-palette-and-default-expand.md`](02-filter-shell-palette-and-default-expand.md) | 变更 | v2.10.1 | 校准筛选壳层配色回原站 Bulma / Nord 色板并恢复芯片来源色、去掉计数灰底胶囊与芯片内 `−` 符号，默认改为展开状态 |
| [`03-filter-shell-slim-toolbar.md`](03-filter-shell-slim-toolbar.md) | 变更 | v2.10.2 | 移除筛选壳层的排除模式按钮与芯片搜索框，并将展开态顶部横条与「收起」按钮缩窄弱化为无框轻文字样式 |
| [`04-filter-shell-transparent-and-chevron.md`](04-filter-shell-transparent-and-chevron.md) | 变更 | v2.10.3 | 筛选区改为透明无框复用宿主画布色；展开/收起统一为右上角旋转 SVG 三角标（零额外行高 + 过渡动画）；全部未选芯片去掉特殊背景色仅留外框/文字/图标 |
| [`05-filter-chip-uniform-neutral-bg.md`](05-filter-chip-uniform-neutral-bg.md) | 变更 | v2.10.4 | 全部未选中筛选标签统一为中性底色（JavDB 亮 `#fff` / 暗 `#242424` / MissAV Nord `#2e3440`），保留外层透明融入与芯片外框/文字/字符图标 |
| [`06-list-mount-below-toolbar.md`](06-list-mount-below-toolbar.md) | 变更 | v2.10.5 | 修复导演/片商/番号等列表页筛选框挂载高于 `div.toolbar` 的问题：`findListMountPoint` 保证候选锚点始终不高于 `listToolbar` |
| [`07-filter-chip-faithful-source-tone.md`](07-filter-chip-faithful-source-tone.md) | 变更 | v2.10.6 | 修复 `applyChipTone()` 对亮底黑字标签（黄底/青底等）误取黑色作边框和实色的问题，外框/未选字保留原色相、选中态忠实还原标签原底色与原字色 |
| [`08-filter-chip-pill-shape.md`](08-filter-chip-pill-shape.md) | 变更 | v2.10.7 | 筛选组件芯片、收起态维度按钮与已选摘要项统一改为全圆角胶囊样式（`border-radius: 9999px`） |
| [`09-filter-labels-and-score-badge-style.md`](09-filter-labels-and-score-badge-style.md) | 变更 | v2.10.8 | 清单筛选行标签 `筛选:` 改 `清单:`，状态栏 `无状态标签` 改 `无状态`，双站评星芯片改为 `★ N` 并对齐封面右下角橙金渐变徽标样式 |
| [`10-filter-count-display-and-cross-counting.md`](10-filter-count-display-and-cross-counting.md) | 变更 | v2.10.9 | 优化芯片数量细竖线分隔显示，并实现 JavDB 五栏与 MissAV 三栏多维交叉实时重算计数与原地更新 |
| [`11-filter-chip-flat-active.md`](11-filter-chip-flat-active.md) | 变更 | v2.10.10 | 移除筛选芯片选中/排除态的内阴影、渐变与文字投影，统一纯平扁平化设计 |
| [`12-filter-polish-alignment-and-strip-removal.md`](12-filter-polish-alignment-and-strip-removal.md) | 变更 | v2.10.11 | 移除底部「已生效」摘要条、预加载/MissAV 栏统一细竖线数量样式、首列固定最小宽防激活右移，并对齐芯片文字与数字水平中线 |
| [`13-filter-no-tag-jump-and-missav-badge-compare.md`](13-filter-no-tag-jump-and-missav-badge-compare.md) | 变更 | v2.10.12 | 标签行常驻「无标签 0」、MissAV 行未收藏置前且去心形、修复筛选激活导致 `.movie-list` 上移，并在卡片并存展示封面左下角胶囊与原生标签栏 MissAV 标签供对比 |
| [`14-missav-filter-sync-parity.md`](14-missav-filter-sync-parity.md) | 变更 | v2.10.13 | 将 JavDB 侧全部筛选优化同构同步至 MissAV：无状态/无清单置首常驻、MissAV 行未收藏置前去心形、三栏芯片接入来源色外框与纯平实色选中态 |
| [`15-missav-filter-drag-reorder.md`](15-missav-filter-drag-reorder.md) | 变更 | v2.10.14 | MissAV 三栏筛选同步接入 `filter-bar-order` 垂直拖拽排序、抓手 `⋮⋮` 与 Nord frost 落点指示，附属内联开关自动保持末尾 |

## 维护约定

- 本目录文档为已执行变更档案：正文不回改，后续变化新建后继文档并标注替代关系；仅修复相对链接。
- 本目录新增文档序号取本目录当前最大序号 + 1（仅本目录内连续，不跨主题目录累计编号）；同时更新本目录清单与 [`changes/README.md`](../README.md)。
- 相关问答与排障记录见 [`qa/README.md`](../../qa/README.md)。
