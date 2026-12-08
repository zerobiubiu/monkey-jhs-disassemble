# 97 - 筛选栈放回带底板的工具表面

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.9.5
> **影响范围**：`src/styles/filter-chip-base.css`、`src/styles/car-status-sync/javdb-missav-saved.css`、`tests/list-mount.test.ts`
> **前置文档**：[`96-filter-stack-javdb-native-palette.md`](96-filter-stack-javdb-native-palette.md)

## 1. 背景

v2.9.4 去掉了 v2.9.3 的圆角底板，筛选条直接透贴原站画布。随后几轮把芯片改成无边框浅灰、标签右对齐、等宽 96px，画面更淡，类别和页面都对不齐。用户明确要求回到带背景色的样式。

## 2. 方案

- `.jhs-filter-stack` 与 `.jhs-weekly-recommend-filters` 恢复 v2.9.3 底板：亮 `#f8fafc` + `1px solid #e2e8f0`，暗 `#1a1c20` + `1px solid #2a2d34`，`border-radius: 8px`，`padding: 2px 14px`。
- 芯片、`subgrid` 列对齐与拖放保持 v2.9.4 的 Bulma 白底细框（`#fff` + `#dbdbdb` + `#4a4a4a`，暗色 `#242424` + `#3a3a3a`）。行间 `border-bottom` 去掉，避免和底板叠成盒中表格。不改筛选逻辑、标签文案或拖放方向。
- 行标签由 `#7a7a7a` 改为 `#475569`。`#7a7a7a` 落在 `#f8fafc` 上对比度 4.11:1，低于 WCAG AA；`#475569` 为设计系统规定的浅灰底次级文字色，对比度约 7.3:1。「无状态 / 无标签」虚线芯片的文字同样改用 `#475569`，因为它们透明、直接落在底板上。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/styles/filter-chip-base.css` | 栈容器恢复底板、圆角与内边距；亮色行标签与虚线芯片文字改为 `#475569` |
| `src/styles/car-status-sync/javdb-missav-saved.css` | 第五栏标签与其余四栏同色 |
| `tests/list-mount.test.ts` | 样式契约改为断言底板色，不再要求 `background: transparent` |
| `vite.config.ts`、`package.json`、`docs/README.md`、`CHANGELOG.md` | 递增至 `2.9.5` 并补索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun / Vitest 4.1.10 / Vite 8.2.1 / 本机 Chrome（`chrome-devtools` MCP）+ 离线沙盒（`bun run dev:sandbox`，已灌演示数据）
- **实际输出**：`bun run lint:css`、`bunx tsc -b`、`bun run build`（`@version 2.9.5`）通过；定向 4 文件 / 58 用例通过；`bun run test` 111 文件 / 1365 用例通过；`check:docs`、`check:version` OK
- **前端或调用方验证**：亮色栈 `rgb(248, 250, 252)`、边框 `rgb(226, 232, 240)`、圆角 `8px`、内边距 `2px 14px`；五栏标签左缘同为 `x = 317`，芯片区起点同为 `x = 384`；行标签 `rgb(71, 85, 105)`。暗色栈 `rgb(26, 28, 32)` / 边框 `rgb(42, 45, 52)`；非虚线芯片（标签、MissAV）`rgb(36, 36, 36)` / 描边 `rgb(58, 58, 58)`。五行 `border-bottom-width` 均为 `0px`。
- **已知限制**：底板左缘与页面内容左缘对齐，标签文字因 `padding: 2px 14px` 比页签字形再内收一截。这是带框表面的内边距，不是漏对齐。

## 5. 后续验证建议

- 在真实 JavDB 列表页的亮/暗主题下看底板是否和 `.tabs`、`.movie-list` 抢边；若外框过重，只调边框色，不要再拆掉底板。
