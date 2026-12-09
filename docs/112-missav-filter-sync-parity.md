# 112 - 将 JavDB 筛选组件优化同构同步至 MissAV

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.10.13
> **影响范围**：`src/plugins/missav-status-filter/mstf-render.ts`、`src/styles/missav-status-filter/missav-status-filter.css`、`tests/missav-status-filter-ui.test.ts`
> **前置文档**：[`111-filter-no-tag-jump-and-missav-badge-compare.md`](111-filter-no-tag-jump-and-missav-badge-compare.md)

## 1. 背景

v2.10.0–v2.10.12 对 JavDB 筛选组件完成了一系列交互与视觉精修（芯片置首常驻、MissAV 栏排序去心形、来源色外框 + 统一中性底、纯平实色选中态与原地计数更新），需要将同一套体验在保留 Nord 暗色宿主语言的前提下同步至 MissAV 筛选栏。

## 2. 方案

- `mstf-render.ts`：
  - `renderStatusChips`：将「无状态」置首常驻（含 `0`），接入 `STATUS_TAG_CONFIG` 来源色与 `reuseOrCreateChip` 原地更新；
  - `renderSavedChips`：顺序改为「未收藏」在前、「已收藏」去掉 `♥ ` 心形字符且常驻；
  - `renderVltChips`：将「无清单」置首常驻（含 `0`），并从页面 `.jhs-missav-vlt-tag` 抄取清单来源配色。
- `missav-status-filter.css`：
  - 芯片统一 `1px solid var(--jhs-chip-border, #4c566a)`、`#2e3440` 中性 Nord 暗底与 `line-height: 1` 水平居中对齐；
  - 选中态改为纯平实色还原来源色（`--jhs-chip-solid` / `--jhs-chip-solid-fg`），评星芯片对齐纯平橙金 `#f57c00`，MissAV 已收藏对齐玫瑰外框与纯平 `#f14668`。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/plugins/missav-status-filter/mstf-render.ts` | 三栏芯片置首常驻、顺序去心形、来源色同步与原地更新 |
| `src/styles/missav-status-filter/missav-status-filter.css` | 统一 `1px` 来源色外框、Nord 中性暗底与纯平实色选中态 |
| `tests/missav-status-filter-ui.test.ts` | 同步 `已收藏 2` 文案断言 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/README.md` | 版本递增至 `2.10.13` 并补索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun / Vitest 4.1.10 / Stylelint / TypeScript 6 / Vite 8
- **验证命令与实际输出**：
  - `bun run test tests/missav-status-filter-ui.test.ts tests/missav-status-filter.test.ts tests/filter-shell.test.ts`：3 文件 / 59 用例全部通过
  - `bun run lint` & `bun run lint:css` & `bun run check:arch` & `bun run check:structure` & `bun run check:docs` & `bun run check:version` & `bun run build`：全部通过，产物 `@version 2.10.13`
- **验证结论**：通过
- **已知限制**：需在 MissAV 列表页刷新确认 Nord 暗色观感。

## 5. 后续验证建议

- 在 MissAV 列表页验证三栏交叉计数、展开/收起三角标动画以及来源色胶囊观感。
