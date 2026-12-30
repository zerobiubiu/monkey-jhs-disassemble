# 32 · 移除清单页破坏性缓存按钮并为全部缓存清理增加后果确认

> **状态**：已执行
> **生效版本**：v2.25.11
> **影响范围**：`components/car-status-sync/missav-saved-list.tsx`、`plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`、`styles/car-status-sync/javdb-missav-saved.css`、`plugins/setting/cache-management.ts`、`components/setting-panels/cache-panel.tsx`

## 背景

用户误点「刷新可见」导致已缓存的整个虚拟窗口（含上下 8 行缓冲）被清掉重查，要求：

1. 删除清单页上的「刷新可见」与「清空缓存」两个破坏性按钮，不再保留；
2. 对所有缓存清理操作增加确认弹窗，并明确说明执行后果。

## 方案

- **彻底移除清单页破坏性入口**：删除 `刷新可见` 与 `清空缓存` 按钮、`refreshVisibleWindow()`、`handleClearCache()`、`clearMissavSavedCache` 导入及 `.jhs-msl-btn-danger` 死样式；
- **`retryMisses()`**：仅将 `miss` 记录传给 `deleteMissavSavedCacheEntries()`，在删除前通过 `confirm()` 说明受影响条数、不会删除已命中缓存、将按限流重新查询及不可撤销；
- **设置页「缓存管理」**：
  - `handleCleanCache()`（`.clean-btn` 单项清理）补充 `q()` 确认弹窗，展示受影响条数、体积与按缓存键区分的专属后果（含 `jhs_dmm_video` 联动清理 `jhs_other_site_dmm`）；
  - `handleCleanAllCache()`（`#clean-all` 全量清理）补充 `jhs_missav_saved_javdb_cache` / 翻译 / 访问历史等后果说明，并修正 `totalCount` 漏算 `jhs_other_site_dmm`；
  - 更新 `cache-panel.tsx` 顶部提示语。

## 实施（改动文件清单）

- `src/components/car-status-sync/missav-saved-list.tsx`
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`
- `src/styles/car-status-sync/javdb-missav-saved.css`
- `src/plugins/setting/cache-management.ts`
- `src/components/setting-panels/cache-panel.tsx`
- `tests/missav-saved-list.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md`

## 执行验证记录

- **执行环境**：Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1`
- **验证命令与实际输出**：见最终回复。
