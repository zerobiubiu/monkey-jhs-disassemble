# 为什么云端备份导入显示成功，数据却完全没恢复？

> **记录日期**：2026-12-17
> **来源**：真实 IndexedDB 隔离核验 + 修复验收（v1.48.7 → v1.48.8）
> **关联变更文档**：[`04-backup-import-format-and-git-large-file.md`](../changes/05-audit-backup-recommend/04-backup-import-format-and-git-large-file.md)、[`05-cloud-import-effect-verification.md`](../changes/05-audit-backup-recommend/05-cloud-import-effect-verification.md)、[`06-backup-full-restore-and-verification.md`](../changes/05-audit-backup-recommend/06-backup-full-restore-and-verification.md)
> **状态**：✅ 已修复（v1.48.8）

## 问题

导入云端备份时点击绿色导入按钮，界面提示「导入成功!」并刷新，但影片和设置等业务数据完全没恢复（或看起来仍是旧值）。

## 简短回答

**主数据恢复依赖 localforage `iterate` 回调，而回调返回了一个 Promise → 遍历提前停止**：六键备份只写了 `__jhs_schema_version` 一个键，其余 `__meta`、`car_list`、`blacklist`、`favorite_actresses`、`setting` 全没写；成功分支又没有回读校验，所以仍弹「导入成功!」。

## 根因与证据

- 隔离 Chrome 真实 IndexedDB 实测（doc/57）：
  - 六键备份：只调用一次主库写入（键为 `__jhs_schema_version`）；`car_list` 仍是测试旧值 `OLD-001`，未变成备份中的 `NEW-001`；仍出现「导入成功!」并刷新。
  - 对照组（只有 `car_list` 一个键）：能正常恢复到 `NEW-001`。
  - 按钮事件会触发、会下载解析、会执行写入 —— 不是按钮没绑定或提示问题，而是遍历复制提前结束 + 无回读校验。
- 同链路还发现（doc/58）：附加存储错误被吞、迁移未完成仍可能成功、成功结果随刷新消失。

**修复（doc/58）**：

- 新增 `src/platform/storage/backup-restore.ts`：
  1. 记录本次涉及键的原值及是否存在（不清空备份未涉及的键）；
  2. 按 `Object.entries` 逐键写入并等待，不用迭代回调处理异步任务；
  3. 写完全部后回读每个键做 JSON 深比较（对象键顺序无关，数组顺序与类型严格）；
  4. 写入/读回/比较失败时逆序补偿已改键，原不存在的删除，补偿失败明确列出键名，不宣称全局原子性；
  5. 空主数据拒绝执行；最终结构版本未达当前版本明确失败。
- `StorageManager.importData` 使用 Web Locks 串行化导入，写后失效缓存并广播数据/设置修订；附加数据不能吞错。

## 结论与后续

- 写入类功能不能只信「操作没抛错」；跨多键的恢复必须有**回读校验**与**失败补偿**。
- doc/57 作为排查快照保留（已过期即可）；修复与验收见 doc/58。
