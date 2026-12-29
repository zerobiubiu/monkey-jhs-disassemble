# MissAV 跨站与原生状态扩展（跨域流程）

> **类型**：架构细则（跨域流程） · **状态**：✅ 当前
> **上级**：[`../../ARCHITECTURE.md`](../../ARCHITECTURE.md) §3.4.3
> **相关域**：[`car-status-sync.md`](../modules/car-status-sync.md)、[`missav-status-filter.md`](../modules/missav-status-filter.md)、[`missav-card-group.md`](../modules/missav-card-group.md)、[`missav-video-preview.md`](../modules/missav-video-preview.md)、[`list-page.md`](../modules/list-page.md)

## MissAV 跨站与原生状态扩展

由 `car-status-sync/` 与 `missav-status-filter/` 协同完成：
`CarListReaderPlugin` 挂接 `VltDb.setChangeCallback`（含 JavDB iframe）经 `jhs_vlt_lists_data` 发布紧凑清单快照；
`MissAV-CarStatus` IndexedDB（v3）新增 `vlt_cars` 与按规范小写 `slug` 主键存储的 `missav_saved`；
`MissavStatusTagPlugin` 在 `.thumbnail.group` 底部独立渲染 `.jhs-missav-card-meta`（左侧 MissAV 原生心形徽标 + 右侧 JavDB 归属清单滚轮横向条，不覆盖封面，`MissavVideoPreviewPlugin` 放行点击），并在详情页与 iframe 预览弹窗内监听 `@click.prevent="toggleSave"` 按钮状态经同源 `BroadcastChannel` 实时刷新父页，同时支持同源 `fetch` 分页同步 `/{lang}/saved` 与浏览收藏页自动校对；
`MissavStatusFilterPlugin` 以 `.jhs-missav-filter-stack`（`状态:` / `MissAV:` / `清单:` 三栏无框 Nord `subgrid` 交集）统一接入 `filter-chips`；`MissAV:` 芯片区保持纯净，仅在收藏页（`/{lang}/saved`）筛选栈底部挂载「补齐 MissAV 收藏」快捷按钮（`.jhs-missav-sync-saved-btn`），与油猴菜单共用同一单飞全量同步链路（跨插件经 CustomEvent 通信）。

JavDB 侧由 `JavdbMissavSavedPlugin` 只读消费同一原生收藏镜像：列表/首页卡片渲染心形角标与内联直达标签，并挂载「MissAV 收藏」筛选（`car-status-sync/javdb-saved/`），快照更新后广播给每周推荐浮层的独立筛选范围；详情页（含 iframe 预览弹窗）在 `.movie-panel-info` 评价按钮区上方渲染独立的原生 `.panel-block` 收藏状态行（无快照不渲染、未收藏静默、单/多变体提供直达链接且显示 `×N` 汇总，不侵入 `#otherSiteBox`）；MissAV 侧 `MissavCardGroupPlugin` 在同一网格内按番号与标题兼容性折叠多版本卡片，控件全部嵌在封面左上角叠层胶囊（主卡 `+N`/`收起`、成员 `2/3` 静默角标）并在筛选栈末尾追加无框内联开关，另提供油猴菜单入口；与状态/收藏/清单筛选共享 `platform/site/missav-grid-cell` 的 cell 级显隐裁决，收藏页不启用。状态徽标固定在封面右上角、只承载状态文案；已观看评分独立渲染在封面右下角 `.jhs-missav-user-rating`（明确分值含 0 显 `★ N`，未知评分显 `已看`），与 JavDB 侧 `.jhs-user-rating` 同一展示口径。

## 跨站状态同步数据流

```text
javdb 端                              GM 存储                     missav 端
─────────                             ────────                    ─────────
saveCar → callback                    jhs_car_status_delta        GM_addValueChangeListener
  → pushDelta                         = journal 数组               → consumeDeltaJournal
  → nextRevision (Web Lock)           [{action,items,ts,rev}]       → applyDelta
  → appendDeltaJournal                                             → withSyncRevision (门控+回滚)
  → 超过阈值立即全量快照                                             → upsertLocalCars → IDB
页面加载 仅 schema 升级 / 24h 兜底      jhs_car_status_data          页面加载
  → syncFullCarStatus                 = 列存+gzip 快照              → consumeFull
  → publishSnapshot (修订号保护)       {data,count,revision,        → replaceLocalCars (对账)
  → journal 裁剪                       mode,ready}                  → processAll → renderBadges
```

- 发布侧小键：`jhs_car_status_schema`、`jhs_car_status_snapshot_rev`、`jhs_vlt_lists_snapshot_rev`、`jhs_vlt_lists_last_sync`。页面加载与发布门控只读这些 KB 级小键；升级前旧库缺小键时由 `migrateLegacySnapshotMetaKeys` / `migrateLegacyVltMetaKeys` 首次自动从旧整包迁移补写（小键已有值不覆盖，旧整包键保留不删除）。
- 增量 journal 是实时通道：页面加载只在 schema 升级或超过 24h 兜底时调度全量；单次增删 >500 条或 journal 计数 >256 条时立即触发全量快照，手动「全量同步」菜单保持原样。
- VLT 清单快照发布在构建紧凑快照后按规范化顺序（清单按 id、关联键排序）计算内容指纹并写入小键 `jhs_vlt_lists_content_hash`；非强制发布内容未变时跳过修订号分配、gzip 与整包 GM 写入并刷新 `jhs_vlt_lists_last_sync`（手动同步 `force: true` 仍强制重发）。VLT IndexedDB 热路径按字段读写：`readListSnapshot`/对账守卫不读取 2.7MB `vlt_movies`，删除/重命名清单不搬运 `vlt_movies`，未加载字段读取会显式报错。
