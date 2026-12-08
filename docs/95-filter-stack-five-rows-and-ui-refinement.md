# 95 - JavDB 筛选组件五栏独立展开、统一垂直拖放与 UI 精修

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.9.3
> **影响范围**：`src/platform/site/`、`src/plugins/car-status-sync/javdb-saved/`、`src/styles/`、`tests/`
> **前置文档**：[`94-missav-sync-speed-badge-tooltip-and-filter-dnd.md`](94-missav-sync-speed-badge-tooltip-and-filter-dnd.md)

## 1. 背景

v2.9.0–v2.9.2 曾将「预加载 / 网站标签 / MissAV 收藏」三栏合并为单行紧凑网格，虽然节省了一定纵向空间，但在实际浏览中带来横向宽度紧绷、标签被横向滚动遮蔽以及双层拖拽（顶层行垂直 + 紧凑行水平）心智复杂的问题。同时五栏视觉上存在未选芯片 1.5px 粗框气泡噪点、标签与数据权重未拉足以及 MissAV 激活态与其余四栏视觉强度不统一的问题。

用户明确要求：将「预加载 / 标签 / MissAV」重新展开为独立多行，并对筛选组件 UI 进行系统性精修，同时完整保留全部既有筛选与拖拽排序能力。

## 2. 方案

### 2.1 移除紧凑行包裹，五栏独立展开成行
- 移除 `src/platform/site/list-mount.ts` 中的 `.jhs-filter-compact-row` 容器、`COMPACT_ROW_*` 常量、`pruneEmptyCompactRow` 与 `bindCompactRowSupport` 事件/双击/滚轮桥接逻辑。
- 五根标准筛选栏（`status: 10`、`vlt: 20`、`preload: 30`、`site-tag: 40`、`missav-saved: 50`）全部作为 `.jhs-filter-stack`（与每周推荐浮层 `.jhs-weekly-recommend-filters`）的直属子行挂载，共享 CSS `subgrid` 列对齐并自然 `flex-wrap: wrap`。
- 同步移除 `src/platform/site/filter-scope.ts` 与 `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-filter.ts` 对紧凑行辅助函数的引用。

### 2.2 统一五栏垂直拖放排序与旧配置无缝迁移
- `src/platform/site/filter-bar-order.ts` 收敛为单一平面顺序 `FilterBarOrder = { rows: FilterBarRowKey[] }`（默认 `['status', 'vlt', 'preload', 'site-tag', 'missav-saved']`），任何一栏都可直接垂直拖拽到其他任意栏的上方或下方。
- `normalizeFilterBarOrder()` 自动识别并迁移 v2.9.2 持久化的 `{ rows: [..., 'compact'], compactSlots: [...] }` 结构（将 `'compact'` 原地展开为 `compactSlots` 对应三栏），已保存顺序无缝延续不丢失。
- 保留芯片防误触（`pointerdown`/`mousedown` 命中交互控件取消拖拽）、`dragleave` 划出栈外不清拖拽会话、GM + `localStorage` 双写持久化与跨标签页实时同步。

### 2.3 筛选组件 UI 精修（Refactoring UI · Workflow C Refine）
- **统一克制工具表面**：`.jhs-filter-stack` 与 `.jhs-weekly-recommend-filters` 采用浅灰/暗灰底板（亮 `#f8fafc` + `1px solid #e2e8f0`；暗 `#1a1c20` + `1px solid #2a2d34`、`border-radius: 8px`、`padding: 2px 14px`），与 JavDB/Bulma 卡片视觉协调；空栈仍自动隐藏。
- **信息层级**：行标签降权为 `font-weight: 500` 中灰（`#64748b` / 暗 `#94a3b8`），生效行经 `:has()` 提亮为深色 `600` 并点亮左侧 `⋮⋮` 抓手（`#2563eb` / 暗 `#60a5fa`）；未选芯片改为工具型 `6px` 圆角、`1px` 细框、`font-weight: 500`；「无状态/无标签」采用透明虚线退居次级。
- **五栏状态统一**：`MissAV` 激活芯片升级为实色高对比玫瑰（`#e11d48` + `#fff`，对比度 4.7:1 ≥ AA），与状态/筛选/预加载/标签四栏保持一致的激活权重；排除态统一红框淡红底删除线；保留窄屏 `@container (<= 520px)` 单列堆叠、粗指针触控放大与 `prefers-reduced-motion` 降动效。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/platform/site/filter-bar-order.ts` | 收敛为五栏平面顺序、统一垂直拖放引擎与 v2.9.2 `{ rows, compactSlots }` 自动迁移 |
| `src/platform/site/list-mount.ts` | 移除紧凑行包裹与桥接，五栏均以直属行挂载并接入排序权威与拖放绑定 |
| `src/platform/site/filter-scope.ts` | `mountScopedFilterBar` 改为直接绑定 `bindFilterStackDragReorder` |
| `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-filter.ts` | 移除不再需要的 `pruneEmptyCompactRow` 清理调用 |
| `src/styles/filter-chip-base.css` | 移除紧凑行网格规则；重构五栏统一工具表面、芯片细框 6px 圆角、层级/激活/排除/暗色与抓手样式 |
| `src/styles/car-status-sync/javdb-missav-saved.css` | 第五栏与 `filter-chip-base.css` 像素级对齐，激活芯片统一为高对比实色玫瑰 `#e11d48` |
| `tests/list-mount.test.ts`、`tests/filter-chip-interactions.test.ts`、`tests/javdb-missav-saved.test.ts`、`tests/site-tag-filter.test.ts`、`tests/weekly-recommend-filter-integration.test.ts` | 更新五栏独立展开断言，新增旧版紧凑行配置迁移与五栏自由垂直拖拽回归用例 |
| `vite.config.ts`、`package.json`、`AGENTS.md`、`docs/plugin-catalog.md`、`docs/README.md`、`CHANGELOG.md` | 版本号递增至 `2.9.3`，同步架构说明与变更索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun 1.4.5 / Vitest 4.1.10 / Vite 8.2.1 / 本机无头 Chrome（`chrome-devtools` MCP）+ 本地离线沙盒（`bun run dev:sandbox`）
- **验证命令与实际结果**：
  - `bun run test`：111 文件 / 1365 用例全部通过
  - `bun run build`：`tsc -b && vite build` 通过，产物头部 `@version 2.9.3`（体积缩减 ~8.3 kB）
  - `bun run lint` / `bun run lint:css`：0 errors / 0 warnings
  - `bun run check:structure` / `check:arch` / `check:alias` / `check:selectors` / `check:docs` / `check:version`：全部 OK
  - **Chrome 沙盒真机实测（亮暗双主题）**：
    - 亮色模式：五栏独立展开于统一 `#f8fafc` 圆角表面内，`labelLeft: 254` / `chipsLeft: 324` 全部像素级对齐，`compactRows: 0`，生效行标签与蓝色抓手清晰高亮；
    - 真实鼠标将 `MissAV:` 拖到 `状态:` 上方并重载页面：顺序 `['missav-saved', 'status', 'vlt', 'preload', 'site-tag']` 完整持久化；
    - 暗色模式：表面 `#1a1c20`、芯片 `#23262d`、实色激活芯片与红框排除芯片对比度清晰；
    - 双击栈空白处：三栏同时激活的条件一次清空（`activeAfterClear: 0`）。
- **已知限制**：
  - 筛选栏拖拽基于 HTML5 DnD，面向桌面端鼠标操作，移动端触屏浏览器支持有限。

## 5. 后续验证建议

- 在 JavDB 真实列表页与首页「每周推荐」浮层分别验证亮暗双主题下的五栏排版、多栏交集筛选、空白处双击清空以及将任意栏拖至首位后刷新是否记忆生效。
