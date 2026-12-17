# 问题与回答档案（docs/qa）

> **分类**：问答与经验记录（一问一篇，持续追加）
> **上级入口**：[`docs/README.md`](../README.md) · 写作规范：[`guides/writing-docs.md`](../guides/writing-docs.md)

本目录记录开发与实测中**有意思的问题、踩过的坑、排障过程与最终结论**。每篇聚焦一个问题，给出可直接复用的简短回答、根因与证据，并链接到对应变更文档；不替代 `changes/` 的完整实施记录，而是作为「按问题查找」的快速入口。

## 记录清单

| 问答文档 | 问题 | 一句话结论 |
| :--- | :--- | :--- |
| [`why-module-docs-moved-to-docs.md`](why-module-docs-moved-to-docs.md) | 为什么模块声明卡最早在 `src/plugins/<domain>/MODULE.md`，后来又迁到 `docs/modules/`？ | v2.0.0 P8 按当时全局规范放在模块根目录（22 份，v2.9.4 增至 23 份）；v2.19.2 按“文档集中 `docs/`”新规范迁入 `docs/modules/`（决策 `module-declarations-in-docs.md`） |
| [`why-reviews-and-lists-fail-to-load.md`](why-reviews-and-lists-fail-to-load.md) | 为什么评论区和相关清单突然加载不出来，是接口坏了吗？ | 上游 App API 升级为 X-JD v2 签名与设备登记；旧签名一律 `UpgradeRequired`，随后还修了 `gmRequest` 默认 `{}` 造成的 `InvalidSignature` 等连锁问题 |
| [`why-cards-freeze-after-load-all.md`](why-cards-freeze-after-load-all.md) | 为什么「加载全部」到 500 卡后极度卡顿、连鼠标都不流畅？ | 首先是每卡勾选框 `backdrop-filter` 造成 500 个合成层；随后是逐页观察者 O(N²)、翻译请求、刷新长任务与分片屏障、加载途中点开预览的续页竞争 |
| [`why-load-all-stops-short.md`](why-load-all-stops-short.md) | 为什么清单有 500 部，加载全部却停在 300 / 489 部？ | 「发布时间排序」分页重叠触发整轮中止（只到 300）；该排序分页本身只到 489；中间版本还把 `carNum` 当判重键误丢 11 张合法卡片；改为 videoId 判重 + 跨排序补全 |
| [`why-video-dialog-waits-for-previous-op.md`](why-video-dialog-waits-for-previous-op.md) | 为什么关掉旧详情页再点下一个视频，弹窗仍要等旧操作落库？ | 关页曾等网络上传（后拆 `pendingJournal` / `pendingPush`）；点卡片路径又因远程写 `car_list` 清掉父页设置缓存而落到 IndexedDB 读，后按写入类型拆修订号 |
| [`why-cover-hover-double-scale.md`](why-cover-hover-double-scale.md) | 为什么鼠标移到封面边缘会先放大一次，移到图片上再放大第二次？ | 原站自带封面 `hover` 缩放未被压制；后续把热区与放大解耦为内缩热区，移出即快速缩回 |
| [`why-filter-bar-mounts-wrong-place.md`](why-filter-bar-mounts-wrong-place.md) | 为什么首页清单标签筛选栏不显示，或筛选栏跑到卡片网格里？ | 挂载链只认结构式选择器且无回退；宽松回退又把挂载点带进网格；最终收敛为共享 `list-mount` 单点与统一筛选栈顺序 |
| [`why-cloud-import-says-success-but-restores-nothing.md`](why-cloud-import-says-success-but-restores-nothing.md) | 为什么云端备份导入显示成功，数据却完全没恢复？ | localforage `iterate` 回调返回 Promise 导致遍历提前停止，只写了结构版本键，成功分支又无回读校验 |
| [`why-batch-buttons-stall.md`](why-batch-buttons-stall.md) | 为什么批量收藏/已读点下去后按钮长时间没反应？ | 本地写入后还 `await` 跨标签页 Web Lock 队列，队列内又逐条整表写 GM 键；改为本地优先 + 后台合并落盘 |
| [`why-docs-is-a-tree.md`](why-docs-is-a-tree.md) | 为什么 `docs/` 现在是分层的目录树，不再是 160 个文件平铺？ | 2026-12-17 重构：按职责分 7 个分类目录、`changes/` 再按主题分 14 个子目录；新文档规范与门禁同步落地 |
| [`why-numbering-is-per-level.md`](why-numbering-is-per-level.md) | 为什么 `changes/` 的序号改成「每层一套」，其它文档完全不用序号？ | 只有 changes 保留序号：主题目录 01–14 一层一套、每个主题目录内文档各自从 01 连续；其它目录一律纯语义名；旧 doc/NN 查 legacy-number-index.md |

## 如何新增一篇问答

1. 文件名 `why-<简短英文 slug>.md`，放在本目录。
2. 按 [`guides/writing-docs.md`](../guides/writing-docs.md) §4.3 模板：元数据 → 问题 → 简短回答 → 根因与证据 → 结论与后续。
3. 必须链接对应 `changes/` 变更文档（没有就先补写变更文档，或注明来源与日期）。
4. 在本文件「记录清单」表格补一行（否则 `bun run check:docs` 会失败）。

## 相关入口

- 文档写作规范：[`guides/writing-docs.md`](../guides/writing-docs.md)
- 历史变更档案：[`changes/README.md`](../changes/README.md)
- 站点事实参考：[`reference/README.md`](../reference/README.md)
