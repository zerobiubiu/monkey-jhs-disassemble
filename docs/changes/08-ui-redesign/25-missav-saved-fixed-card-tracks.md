# 25 · 锁定虚拟清单卡片行轨道与原站封面比例

> **状态**：已执行
> **生效版本**：v2.25.4
> **影响范围**：`styles/car-status-sync/javdb-missav-saved.css`、`components/car-status-sync/missav-saved-list.tsx`

## 背景

`lp-card.css:35` 的卡片网格轨道为 `auto 72px minmax(44px, auto) auto 1fr`，虚拟瀑布流逐行挂载命中卡后，Row 1（封面无显式比例）、Row 4（`.jhs-preload-status-bar`，约 33px）与 Row 5（`.jhs-vlt-tags-display`，约 36px）会在停滚 0–160ms 内异步撑高。同时须避开两处陷阱：

1. 不得预置空 `.jhs-vlt-tags-display` / `.jhs-preload-status-bar` 节点（`vlt-tag-renderer.ts:118` 会因容器已存在提前返回，且会破坏 `lp-card.css:583` 分割线判断）；
2. 不得给 `.cover` 设置 `overflow: hidden`（会裁掉 `lp-card.css:122` 悬停突破边框放大的封面），且不得用 `aspect-ratio` 与 `setting-image-mode-horizontal.css` 的 `padding-top: 67% !important;` 叠加。

## 方案

- 仅作用域 `#jhs-msl-list > .item > a.box`：锁定 `grid-template-rows: auto 72px 44px 33px 36px;`，并对 `.score` 设置 `min-height: 0; overflow: hidden;`；
- `#jhs-msl-list > .item .cover` 使用与原站 JavDB 一致的 `position: relative; height: 0; padding-top: 142%;`（不加 `!important`，横图模式下由 `padding-top: 67% !important;` 自然覆盖，不加 `overflow: hidden`），`img` 设 `position: absolute;`；
- 命中卡 `<img>` 增加 `decoding="async"`，占位卡 `.jhs-msl-placeholder-box` 的 `min-height` 提至 `345px`。

## 实施（改动文件清单）

- `src/styles/car-status-sync/javdb-missav-saved.css`
- `src/components/car-status-sync/missav-saved-list.tsx`
- `tests/missav-saved-list.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md`

## 执行验证记录

- **执行环境**：Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1`
- **验证命令与实际输出**：见最终回复。
