# 31 · 隐藏无效排序切换并修复 `upsertMissavSaved` 抹除 `order`

> **状态**：已执行
> **生效版本**：v2.25.10
> **影响范围**：`components/car-status-sync/missav-saved-list.tsx`、`plugins/car-status-sync/missav-saved-db.ts`

## 背景

用户反馈头部「默认顺序 | 按番号」排序无意义，两边都按番号排列。核查 `missav-saved-protocol.ts`、`missav-saved-db.ts` 与 `missav-saved-sync.ts` 确认两处事实：

1. 当前 GM 快照（`jhs_missav_saved_data`）为旧格式、不含 `order` 字段（`$$IMG5$$` 亦提示该状态），此时 `getOrderedMissavSavedCarNums()` 退回字典序，与「按番号」完全一致，UI 却仍展示「默认顺序 | 按番号」切换；
2. `upsertMissavSaved()` 在浏览 MissAV 收藏页（`reconcileCurrentSavedPage()`）或单条收藏写入时未传入 `order`，直接 `store.put(rec)` 会把全量同步保存过的 `order` 抹掉。

## 方案

- `MissavSavedListHeader`：仅在 `hasOrderMetadata === true` 时展示「收藏页顺序 | 按番号」分段控制器与竖分隔线；旧版快照下隐藏该无效切换；
- `upsertMissavSaved()`：未显式传入 `order` 时在同一 `readwrite` 事务内先 `store.get(rec.slug)` 读取并保留既有 `existing.order`；全部写入入队完成后再执行 `store.count()` 更新 `meta.count`。

## 实施（改动文件清单）

- `src/components/car-status-sync/missav-saved-list.tsx`
- `src/plugins/car-status-sync/missav-saved-db.ts`
- `tests/missav-saved-list.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md`

## 执行验证记录

- **执行环境**：Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1`
- **验证命令与实际输出**：见最终回复。
