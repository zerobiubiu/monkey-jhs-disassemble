# 26 · 扩大虚拟瀑布流保留范围、加速预取与修正 Row 5 / 封面比例

> **状态**：已执行
> **生效版本**：v2.25.5
> **前置文档**：[`25-missav-saved-fixed-card-tracks.md`](25-missav-saved-fixed-card-tracks.md)（修正其两处细节表述与 Row 5 高度）
> **影响范围**：`missav-saved-list-window.ts`、`missav-saved-list.tsx`、`javdb-missav-saved.css`、`javdb-missav-saved-plugin.ts`、`osp-preload-observer.ts`

## 背景

1. 用户希望进一步扩大虚拟瀑布流的保留范围并加快懒加载速度；
2. 复核 `v2.25.4` 发现两处小瑕疵：
   - `.jhs-vlt-tags-display` 为 `padding: 8px 11px 10px`（18px）+ 无清单胶囊 `height: 20px` = **38px**，Row 5 锁 `36px` 会溢出 2px；
   - `setting-plugin.tsx:179` 已无条件注入 `horizontalImgCssRaw`（`padding-top: 67% !important;`），运行时无横/竖图切换模式，恒为 `67%`（`25` 号变更记录中关于「横竖图切换兼容」的表述不准确，由本文更正）。

## 方案

- `MSL_OVERSCAN_ROWS`：`4` → **`8`**（上下各保留 8 行缓冲，减少快滑往返重建）；
- 命中卡 `<img>`：`loading="lazy"` → **`loading="eager" decoding="async"`**（虚拟化已严格限制 DOM 数量，使 8 行预渲染缓冲区内的封面图提前预取并异步解码）；
- 入屏角标合批提速：`javdb-missav-saved-plugin.ts` 的 `CARD_RENDER_DELAY_MS` `80ms` → **`32ms`**；`osp-preload-observer.ts` 虚拟模式防抖 `160ms` → **`80ms`**；
- CSS 修正：`#jhs-msl-list > .item > a.box` Row 5 改为 **`38px`**；`#jhs-msl-list > .item .cover` 改为 `padding-top: 67%;` 与无条件注入的 `horizontalImgCssRaw` 对齐（不加 `overflow: hidden`，保留悬停放大）。

## 实施（改动文件清单）

- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-window.ts`
- `src/components/car-status-sync/missav-saved-list.tsx`
- `src/styles/car-status-sync/javdb-missav-saved.css`
- `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin.ts`
- `src/plugins/other-site/osp-preload-observer.ts`
- `tests/missav-saved-list.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md`

## 执行验证记录

- **执行环境**：Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1`
- **验证命令与实际输出**：见最终回复。
