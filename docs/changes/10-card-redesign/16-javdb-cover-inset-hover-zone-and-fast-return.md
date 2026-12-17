# 封面独立内缩热区与快速缩回交互

- **状态**：已执行
- **生效版本**：v2.13.8
- **影响范围**：JavDB 列表/首页与每周推荐浮层封面热区注入（`lp-dom.ts` / `list-page-plugin.tsx`）与样式（`lp-card.css`）
- **前置文档**：[`15-suppress-native-cover-hover-double-scale.md`](15-suppress-native-cover-hover-double-scale.md)

## 1. 背景

v2.13.7 虽将热区限缩到 `<img>` 本体，但仍存在两处体验痛点：

1. 热区与整张图片同宽同高，鼠标靠近边缘时依然偏灵敏；
2. 图片放大到 `1.08×` 时会同步撑大 `:hover` 命中区域，导致鼠标必须移出放大后的图片边界才能缩回，且缩回节奏偏慢。

## 2. 方案

将「悬停热区」与「放大图像」彻底解耦：

1. `lp-dom.ts` 新增 `injectCoverHoverZones()`，为每张卡片 `.cover` 幂等注入 `<span class="jhs-cover-hover-zone" aria-hidden="true"></span>`；图片加载完成后按 `naturalWidth / naturalHeight` 与封面容器比例精确计算图片实际占比，再向内收缩至 `74% × 74%` 居中区域（窄幅/正方形封面自动收进图片本体内部）。
2. `lp-card.css` 将 `.cover > img` 设为 `pointer-events: none`，热区 `.jhs-cover-hover-zone` 置于 `z-index: 62` 且尺寸永不随图片放大；仅 `.cover:has(> .jhs-cover-hover-zone:hover)` 触发图片放大（`70ms` 延迟 / `200ms` 展开），鼠标一离开内缩热区即以 `0ms` 延迟 / `110ms ease-out` 快速利落缩回（右上角状态圆点同步恢复）。

## 3. 实施清单

- [`src/plugins/list-page/lp-dom.ts`](../../../src/plugins/list-page/lp-dom.ts) — 新增 `injectCoverHoverZones()` 与按图片自然比例精算内缩热区逻辑
- [`src/plugins/list-page-plugin.tsx`](../../../src/plugins/list-page-plugin.tsx) — 在首屏、瀑布流与每周推荐卡片处理入口统一调用 `injectCoverHoverZones`
- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 热区与放大图像解耦、移出 0ms/110ms 极速缩回、白名单保留 `.jhs-cover-hover-zone`
- [`package.json`](../../../package.json) / [`vite.config.ts`](../../../vite.config.ts) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`docs/README.md`](../../README.md) — 同步版本至 `2.13.8` 与变更索引

## 4. 执行验证记录

- **执行环境**：Windows 11 / Bun / Vitest 4.1.10 / Vite 8 / Stylelint
- **验证命令**：
  - `bun run test tests/weekly-recommend-card-processing.test.ts tests/javdb-missav-saved.test.ts`
  - `bun run lint && bun run lint:css && bun run check:docs && bun run check:version && bun run check:arch && bun run check:structure && bun run build`
- **实际输出**：测试、ESLint、Stylelint、文档/版本/架构/结构门禁全绿；`tsc -b && vite build` 成功，构建产物 `@version 2.13.8`。
- **验证结论**：通过。
- **已知限制**：无。

## 5. 后续验证建议

- 在 JavDB 演员页与首页验证：鼠标移到封面边缘不误触、进入中心 74% 区域后平滑放大、移出中心内缩区即 110ms 快速缩回（无需移出放大后的图片边界），且左键打开详情/右键选中均正常。
