# 17 · 「MissAV 收藏卡片缓存」实时收集、备份与设置页缓存管理

> **状态**：已执行
> **生效版本**：v2.23.2
> **影响范围**：`persistent-data-store-core`、`backup-extra-storage`、`setting-plugin`、`setting/cache-management`、`car-status-sync/javdb-saved/*`

## 背景

此前 `JAV-JHS-MissavSavedCache` 仅在打开「MissAV 收藏」虚拟列表页时按页查询写入，既未随平时浏览提前积累卡片数据（导致初次打开易打满搜索频控），也不随 WebDAV / Git / 本地 JSON 备份同步，设置页「缓存管理」中也看不到统计或清理入口。

## 方案

1. **迁入统一持久数据存储并自动随备份同步**：
   - `src/platform/storage/persistent-data-store-core.ts` 新增懒加载命名空间 `missavSavedJavdb`（兼容键 `jhs_missav_saved_javdb_cache`）；
   - 自动被 `backup-extra-storage.ts` 的 `collectPersistentDataBackup()` / `applyBackupExtras()` 纳入导出与恢复校验，继续隔离 `vlt_inventory`；
   - `missav-saved-list-cache.ts` 内置 `migrateLegacyMissavSavedCacheIfNeeded()`：首次读取时检测旧版 `JAV-JHS-MissavSavedCache` 是否真实存在（避免创建空库），将记录无损迁入 `missavSavedJavdb` 后删除旧库。
2. **随浏览实时收集命中卡片**：
   - `missav-saved-list-search.ts` 导出 `parseMovieItem()`，抽取标题与标签时剔除扩展注入的复制按钮、`status-tag`、`.jhs-javdb-missav-inline-tag` 与 `.jhs-status-tags`；
   - 新增 `harvestMissavSavedCardsFromDom()`（列表/首页/搜索/榜单/推荐/瀑布流）与 `harvestMissavSavedDetailFromDom()`（`/v/<id>` 详情页），由 `JavdbMissavSavedPlugin` 在非虚拟清单页实时调用；
   - 仅收集 `jhs_missav_saved_data` 中存在的番号以控制缓存与备份体积；使用本页内存签名去重与批量懒查比较，仅在缺失、`miss→hit` 升级、字段补全或超过 24 小时时批量落盘；详情页采集不会覆写已有更完整的列表卡片信息（如星级与磁链标签）。
3. **接入设置页「缓存管理」**：
   - `src/plugins/setting-plugin.tsx` 的 `cacheItems` 新增「MissAV 收藏卡片缓存」（`jhs_missav_saved_javdb_cache`）；
   - `src/plugins/setting/cache-management.ts` 登记 `jhs_missav_saved_javdb_cache: 'missavSavedJavdb'`，复用既有统计、查看 JSON、导出与单/全部清理流程。

## 实施（改动文件清单）

- `src/platform/storage/persistent-data-store-core.ts`
- `src/platform/storage/backup-extra-storage.ts`
- `src/plugins/setting-plugin.tsx`
- `src/plugins/setting/cache-management.ts`
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-search.ts`
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-cache.ts`
- `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin.ts`
- `tests/missav-saved-list.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md`

## 执行验证记录

- **执行环境**：Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1`
- **验证命令与实际输出**：见最终回复（覆盖定向单测、`persistent-data-*`、`backup-extra-restore`、`lint`、`lint:css`、`check:*`、`build`）。
- **已知限制**：
  1. 仅在浏览到 `jhs_missav_saved_data` 中已存在的番号时才收集，先浏览 JavDB 后再在 MissAV 收藏的新影片会在首次打开清单页时按串行限流补查一次；
  2. 未在真实登录态浏览器验证 WebDAV 端到端往返与旧版 `JAV-JHS-MissavSavedCache` 实库迁移。

## 后续验证建议

1. 升级 `v2.23.2` 后正常浏览一两页 JavDB 列表，打开「设置 → 缓存管理」确认「MissAV 收藏卡片缓存」已自动增长且可查看/导出/清理；
2. 触发一次备份并检查 JSON 内是否包含 `__persistentData.missavSavedJavdb`；
3. 再打开「MissAV 收藏」，确认刚才浏览过的卡片直接秒开（无需发起搜索请求）。
