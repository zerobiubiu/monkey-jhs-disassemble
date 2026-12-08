# 96 - JavDB 五栏筛选组件配色校准（严格回归原站 Bulma 风格）

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.9.4
> **影响范围**：`src/styles/filter-chip-base.css`、`src/styles/car-status-sync/javdb-missav-saved.css`、`tests/list-mount.test.ts`
> **前置文档**：[`95-filter-stack-five-rows-and-ui-refinement.md`](95-filter-stack-five-rows-and-ui-refinement.md)

## 1. 背景

v2.9.3 在精修五栏筛选样式时为 `.jhs-filter-stack` 添加了偏冷蓝的 Tailwind Slate 外框底板（`#f8fafc` / `#e2e8f0`、暗色 `#1a1c20` / `#23262d`）以及高饱和 `#e11d48` / `#2563eb` 强调色。但在 JavDB 真实的纯中性灰 Bulma 页面（亮底 `#f5f5f5` / `#fff`、暗底 `#0a0a0a` / `#1a1a1a`）上显得过于突兀、与宿主风格割裂。

## 2. 方案（严格对齐 `docs/javdb-site-style.md` 宿主基线）

- **去外框底板，透贴原站画布**：`.jhs-filter-stack` 与 `.jhs-weekly-recommend-filters` 恢复 `background: transparent`、无外框无内边距盒，直接与上方 `.tabs` 和下方 `.movie-list` 左边缘齐平；行间采用原站 `.panel-block` 同款 `1px solid #ededed`（暗色 `#2a2a2a`）。
- **纯中性灰 Bulma 控件**：芯片改用扁平 `4px` 圆角无多余阴影，未选态严格复用原站 `.button` 中性灰（亮 `#fff` / `#dbdbdb` / `#4a4a4a` → 悬停 `#f5f5f5` / `#b5b5b5` / `#363636`；暗 `#242424` / `#3a3a3a` / `#e0e0e0` → 悬停 `#2f2f2f` / `#555` / `#fff`）；行标签 `#7a7a7a` → 生效 `#363636`（暗 `#a3a3a3` → `#f5f5f5`）；「无状态/无标签」保留透明虚线退居次级。
- **原站 Bulma 语义色**：拖拽落点、聚焦环与生效行抓手改为 JavDB 原站链接蓝 `#3273dc`（暗色 `#70aeff`）；`MissAV` 激活态与右键排除态采用 Bulma `.is-danger.is-light`（`#feecf0` 柔玫底 + `#f14668` 边 + `#cc0f35` 字，对比度 5.45:1 ≥ AA；暗色 `rgb(241 70 104 / 18%–20%)` + `#ffb3c1`），克制自然不刺眼。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/styles/filter-chip-base.css` | 去除栈外框/底板，所有中性灰、暗色灰、扁平 `4px` 芯片与链接蓝/排除色对齐 JavDB Bulma 基线 |
| `src/styles/car-status-sync/javdb-missav-saved.css` | 第五栏中性灰、扁平 `4px` 芯片及 Bulma `.is-danger.is-light` 激活/排除态与基础表同构 |
| `tests/list-mount.test.ts` | 更新样式契约断言（`background: transparent`、`border-radius: 4px`） |
| `vite.config.ts`、`package.json`、`docs/README.md`、`CHANGELOG.md` | 递增至 `2.9.4` 并补齐文档索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun 1.4.5 / Vitest 4.1.10 / Vite 8.2.1 / 本机无头 Chrome（`chrome-devtools` MCP）+ 本地离线沙盒（`bun run dev:sandbox`）
- **验证命令与实际结果**：
  - `bun run test`：111 文件 / 1365 用例全部通过
  - `bun run build`：`tsc -b && vite build` 通过，产物头部 `@version 2.9.4`
  - `bun run lint` / `bun run lint:css`：0 errors / 0 warnings
  - `bun run check:structure` / `check:arch` / `check:alias` / `check:selectors` / `check:docs` / `check:version`：全部 OK
  - **Chrome 沙盒真机实测**：分别在真实 JavDB 亮底 `#f5f5f5` 与暗底 `#0a0a0a` 下验证无外框透贴效果、五栏 `subgrid` 对齐、Bulma 中性灰芯片、柔和 `MissAV` 激活态与排除态均自然融入页面。
- **已知限制**：无。

## 5. 后续验证建议

- 在真实 JavDB 列表页（亮/暗双主题）核对五栏与 `.tabs`、`.movie-list` 的整体观感是否自然和谐。
