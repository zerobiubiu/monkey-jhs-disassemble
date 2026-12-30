# 22 · 修复虚拟瀑布流「清单 / 标签」筛选芯片丢失来源配色

> **状态**：已执行
> **生效版本**：v2.25.1
> **影响范围**：`car-status-sync/javdb-saved/missav-saved-list-filter-index.ts`、`video-lists-tag/ui/vlt-filter-bar.ts`、`site-tag-filter/stgf-ui.ts`

## 背景

`v2.25.0` 截图（`$$IMG3$$`）显示「清单」10 个芯片全部退化为灰色，「标签」中 `含中字磁鏈` / `含LTX磁鏈` / `字幕` 退化为黑白无色。根因：

1. `missav-saved-list-filter-index.ts` 在构造离屏 `.jhs-vlt-tag-link` 节点时丢弃了 `VltDb.queryMoviesLists()` 返回的 `style`；同时 `vlt-filter-bar.ts` 仅读取 `tagsCache` 与文档内节点，且对已创建的无色芯片不补绘；
2. `stgf-ui.ts` 仅从文档内 `listNativeTag` 执行 `getComputedStyle()`，虚拟瀑布流未入屏标签（及离屏 stub）无法计算样式。

## 方案

1. `missav-saved-list-filter-index.ts`：保留 `VltDb` 的 `style.bg` / `style.text` 并写入离屏 `.jhs-vlt-tag-link` 的 `data-jhs-chip-bg` / `data-jhs-chip-text`。
2. `vlt-filter-bar.ts`：抽离 `applyVltChipToneFromSources()`，按 `tagsCache → 文档 DOM → 离屏筛选池 data-jhs-chip-*` 顺序取色，并对尚未设置 `--jhs-chip-border` 的既有芯片补绘。
3. `stgf-ui.ts`：抽离 `resolveSiteTagTone()`，优先读取文档 DOM 计算样式，未命中时按离屏池节点的 Bulma 类（`is-warning` / `is-success` / `is-info` / `is-link` / `is-primary` / `is-danger` / `is-dark` 及 `.is-light` 变体）回退到标准色板。

## 实施（改动文件清单）

- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-filter-index.ts`
- `src/plugins/video-lists-tag/ui/vlt-filter-bar.ts`
- `src/plugins/site-tag-filter/stgf-ui.ts`
- `tests/missav-saved-list.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md`

## 执行验证记录

- **执行环境**：Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1`
- **验证命令与实际输出**：见最终回复。
