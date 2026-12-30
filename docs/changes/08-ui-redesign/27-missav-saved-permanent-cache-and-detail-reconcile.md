# 27 · JavDB 本地映射缓存改为永久有效并在详情页自动核对刷新

> **状态**：已执行
> **生效版本**：v2.25.6
> **影响范围**：`plugins/car-status-sync/javdb-saved/missav-saved-list-cache.ts`、`missav-saved-list-page.ts`

## 背景

此前 `missavSavedJavdb` 缓存带有 `30 天`（`hit`）和 `24 小时`（`miss` / 采集刷新）TTL。用户明确需求：MissAV 收藏表继续由独立同步机制维护并实时读取；拿到番号后直接查 JavDB 本地缓存拼接展示，缺失或异常才走查询队列；JavDB 本地缓存永不过期，每次点开对应番号详情页时核对刷新一遍。

## 方案

- **移除全部 TTL 常量与过期判断**：删除 `HIT_CACHE_TTL_MS`、`MISS_CACHE_TTL_MS`、`HARVEST_REFRESH_MS`；
- **`isCacheEntryFresh()`**：仅校验 `entry`、`carNum`、有限 `fetchedAt` 及 `hit` 下的 `isValidMovie(entry.movie)`，结构正常则永久返回 `true`（缺失或异常返回 `false` 触发补查）；
- **`shouldUpdateHarvestedEntry()`**：移除 24 小时时间触发落盘，仅在缺失、`miss`、结构异常、`id` 变更或空字段补全时写入；
- **`harvestMissavSavedDetailFromDom()`**：每次打开对应番号详情页都核对 `id`、`href`、`title`、`coverUrl`、`releaseDate`（仅当页面给出非空值且与缓存不同才更新写入，同时保留列表独有 `scoreText`、`stars`、`playableText`、`playableClass`、`tags`）。

## 实施（改动文件清单）

- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-cache.ts`
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`
- `tests/missav-saved-list.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md`

## 执行验证记录

- **执行环境**：Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1`
- **验证命令与实际输出**：见最终回复。
