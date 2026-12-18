# 变更档案 · 存储 IO 与跨站同步性能

> **分类**：历史变更档案（不可变正文）
> **目录序号**：15（`changes/` 层一套序号） · **文档序号**：本目录 `01`–`04`（本目录自主维护，共 4 篇）
> **主题**：IndexedDB / GM 存储 IO 与跨站同步性能优化
> **上级索引**：[`changes/README.md`](../README.md)；写作与新增流程见 [`guides/writing-docs.md`](../../guides/writing-docs.md)

## 文档清单

| 文档 | 类型 | 版本 / 阶段 | 内容概览 |
| :--- | :--- | :--- | :--- |
| [`01-gm-snapshot-small-keys-and-io-scheduling.md`](01-gm-snapshot-small-keys-and-io-scheduling.md) | 优化 | v2.19.8 | GM 快照 schema/修订号小键替代 MB 级整包读取；VLT 存在性与修订号小键；页面加载全量同步改为仅 schema 升级 / 24h 兜底 |
| [`02-persistent-lazy-car-list-chunk-vlt-io.md`](02-persistent-lazy-car-list-chunk-vlt-io.md) | 优化 | v2.20.0 | PersistentData lazy namespace 按需加载与单键读取；`car_list` 超 1000 条自动 32 桶迁移与桶级读写；VLT 按字段读写与内容指纹发布去重；`removeNewVideoList` 去深拷贝；脚本内存储 IO 诊断菜单 |
| [`03-car-list-full-read-raw-idb.md`](03-car-list-full-read-raw-idb.md) | 性能修复 | v2.20.1 | 实机诊断发现分桶全表读回退（161.7ms）；改为单事务原始 IndexedDB 批量读取、零重建解析与线性 `seq` 顺序恢复；诊断增加 manifest 摘要/单桶样本/真实桶写基准 |
| [`04-other-site-home-batch-single-key-read.md`](04-other-site-home-batch-single-key-read.md) | 性能优化 | v2.20.2 | 首页/列表页 `otherSite` 预加载缓存检查改为按可见卡片 × 启用站点批量主键读取（单事务），不再全量加载 12,843 条 / 0.99MB 的 `otherSite` namespace；新增 `getRecords`/`readEntries`/`readPersistentEntries` 与页面级正/负缓存复用；按 §10.1 拆分 `osp-preload` 与 `persistent-data-store` |

## 维护约定

- 本目录文档为已执行变更档案：正文不回改，后续变化新建后继文档并标注替代关系；仅修复相对链接。
- 本目录新增文档序号取本目录当前最大序号 + 1；同时更新本目录清单与 [`changes/README.md`](../README.md)。
- 相关问答与排障记录见 [`qa/README.md`](../../qa/README.md)。
