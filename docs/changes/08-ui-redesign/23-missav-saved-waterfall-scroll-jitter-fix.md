# 23 · 消除虚拟瀑布流滚动跳动与行高抖动

> **状态**：已执行
> **生效版本**：v2.25.2
> **影响范围**：`styles/car-status-sync/javdb-missav-saved.css`、`components/car-status-sync/missav-saved-list.tsx`、`car-status-sync/javdb-saved/missav-saved-list-window.ts`、`missav-saved-list-page.ts`

## 背景

用户在滑动 `/about?handleMissavSaved=1` 虚拟瀑布流时反馈画面跳动。排查出四处根因：

1. `#jhs-msl-list > .item` 叠加了 `content-visibility: auto; contain-intrinsic-size: auto 360px;`，与虚拟 `paddingTop`/`paddingBottom` 冲突导致高度突变，且浏览器默认 Scroll Anchoring 会反向拽动滚动条；
2. `measureListLayout()` 在每次滚屏跨越行时反复重算单行行高，无中位数平滑与锁定，且修改上方 `paddingTop` 未补偿 `window.scrollY`；
3. `syncVisibleWindow()` 滚屏期间调用 `this.renderHeader()` 重建整个 `header.innerHTML` 及 `status.innerHTML`，引发上方区域重排与按钮闪烁；
4. 占位卡 `min-height: 168px` 与真实卡片高度差距过大，且 `MSL_OVERSCAN_ROWS = 2` 偏小。

## 方案

1. **CSS 锚定与高度对齐**：`#jhs-msl-list` 设置 `overflow-anchor: none`，移除 `content-visibility: auto`；`.jhs-msl-placeholder-box` 的 `min-height` 提至 `300px`。
2. **中位数行高、锁定与滚动补偿**：`MSL_OVERSCAN_ROWS` 由 `2` 提升至 `4`；`measureListLayout()` 改为采集多行 `offsetTop` 差值并取中位数；有真实 `.item` 卡校准后锁定 `layoutCalibrated`（仅 `resize` 解锁），且若校准本身改变了 `paddingTop`，仅以 `adjusted.padTop - range.padTop` 调用 `window.scrollBy(0, deltaY)`（不计入正常滚屏换行的位移）。
3. **滚屏就地更新**：为 `视口渲染 X/N` 增加 `.jhs-msl-stat-rendered` 标记，滚屏期间仅原地更新其 `textContent` 与状态条 `textContent`，不再重建 `header.innerHTML`。

## 实施（改动文件清单）

- `src/styles/car-status-sync/javdb-missav-saved.css`
- `src/components/car-status-sync/missav-saved-list.tsx`
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-window.ts`
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`
- `tests/missav-saved-list.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md`

## 执行验证记录

- **执行环境**：Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1`
- **验证命令与实际输出**：见最终回复。
