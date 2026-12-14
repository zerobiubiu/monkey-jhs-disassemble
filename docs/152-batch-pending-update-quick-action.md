# 152 批量「评价与清单」快捷加入等待更新并收藏

> **文档类型**：变更记录 / 快捷操作
> **文档状态**：✅ 已执行
> **影响范围**：列表页「评价与清单」窗口（目标选择、快捷入口、样式）
> **前置文档**：`64-batch-list-groups-and-rating-scope.md`、`65-batch-rating-and-list-composition.md`、`06-waterfall-and-list-sync.md`（等待更新关键词联动）
> **替代文档**：无
> **生效版本**：v2.19.0

## 1. 背景与需求

「批量设置评价与清单」需要在勾选清单、选择评价后点「开始执行」。用户最常用的组合是
**加入名称含「等待更新」的清单集合 + 同时收藏**：集合通常由 `等待更新1/2/3…` 多个
编号清单组成，按序号依次分配、满员续建。逐次勾选集合与评价再开始属于重复劳动。

需求：窗口内新增快捷操作，点击后直接按清单集合顺序加入「等待更新」并同时收藏这批视频。

## 2. 方案与行为

- 快捷入口位于窗口说明之后、评价设置之前，按钮文案为「加入「等待更新」并收藏」；
  旁边说明其使用独立快捷路径，不读取下方的清单选择与评价设置。
- 点击后立即开始一次组合任务，固定目标为：
  - 名称含 `等待更新` 的合并组（由既有 `groupEntries` 归组）；
  - 若同时存在多个同关键词组，优先组名精确等于「等待更新」的那个，否则取目录顺序第一个；
  - 没有合并组时（合并关闭或清单被排除），按末尾序号升序取最靠前的实体清单，
    与清单集合顺序一致。
- 合并组交由既有 `applyBatchListGroup` 路由：成员按序号升序、跳过满员与已含该片的成员，
  全部满员时自动新建下一序号；移出/加入的网站确认与本地关联写入口径不变。
- 评价固定为 `{ kind: 'favorite', score: 0 }`，走既有组合评价管线（稳定意图身份、
  基线校验、失败恢复），不触发原工具栏快捷收藏或 `skipAutomation` 之外的自动收藏。
- 没有匹配清单时不渲染快捷入口，避免出现无效按钮；加载中/加载失败同样不渲染。
- 复用 `AUTO_FAVORITE_KEYWORD` 单点常量：由 `video-lists-tag.contract.ts` 导出，
  与「加入清单自动收藏」使用同一关键词，不新增第二处字面量。

## 3. 实施（修改文件清单）

| 文件 | 变更 |
|---|---|
| `src/plugins/list-page/batch-lists/shortcuts.ts` | **新增** 纯目标选择 `findPendingUpdateChoice`（合并组优先、精确匹配、实体清单按序号回退） |
| `src/plugins/list-page/batch-lists/dialog.tsx` | 加载目录后计算快捷目标并传入视图；`pending` 动作以 `[目标]` + 收藏直接启动组合任务 |
| `src/components/list-page/batch-lists-dialog.tsx` | `BatchListsPicker` 新增 `quickTarget`，渲染快捷按钮与说明 |
| `src/styles/list-page/batch-lists.css` | 新增 `.jhs-batch-lists-quick` 区块样式（主色边框 + 次级底色，走设计令牌） |
| `src/plugins/video-lists-tag/video-lists-tag.contract.ts` | 契约导出 `AUTO_FAVORITE_KEYWORD`（复用既有常量） |
| `src/plugins/list-page/MODULE.md`、`src/plugins/video-lists-tag/MODULE.md`、`arch/boundary-whitelist.json` | 同步物理规模、文件清单、契约导出与 list-page → video-lists-tag 协作边（5 → 6） |
| `tests/batch-lists-shortcuts.test.ts` | **新增** 4 条纯选择用例 |
| `tests/batch-lists-ui.test.ts` | 新增快捷提交与无目标隐藏两条接线用例 |

未新增插件、目录或存储路径；`batch-lists/` 直接子文件 10 → 11，仍低于目录扁平度上限。

## 4. 执行验证记录

### 执行环境

2026-12-14，Windows，仓库现有 Bun / Vitest / Vite / TypeScript；不安装依赖，不操作真实网站与账户。

### 验证命令与实际输出

| 命令 | 实际输出或关键摘录 | 结论 |
|---|---|---|
| `bunx vitest run tests/batch-lists-shortcuts.test.ts tests/batch-lists-ui.test.ts` | `Test Files 2 passed (2)`；`Tests 34 passed (34)` | 定向通过 |
| `bun run test` | `Test Files 137 passed (137)`；`Tests 1475 passed (1475)` | 全量通过 |
| `bun run build` | `639 modules transformed`；产物 `2,161.81 kB / gzip 534.92 kB`，头部 `@version 2.19.0` | 构建通过 |
| `bun run lint` | `eslint src/` 无输出 | 通过 |
| `bun run lint:css` | `stylelint "src/styles/**/*.css"` 无输出 | 通过 |
| `bun run check:arch` | `OK (567 modules, 491 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)` | 通过 |
| `bun run check:structure` | `OK (491 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` | 通过 |
| `bun run check:alias` | `OK (8 个架构别名在三处一致)` | 通过 |
| `bun run check:docs` | `check-doc-catalog: OK (47 plugins [5 flagged], 97 core files)`；`check-doc-links: OK` | 通过 |
| `bun run check:version` | `OK (userscript 2.19.0 = package.json 2.19.0)` | 通过 |
| `bun run check:selectors` | **FAIL**：`platform/site/list-mount.ts`（2）、`plugins/list-page/lp-batch.tsx`（1）、`plugins/list-page/lp-dom.ts`（6 > 2） | **既有失败，与本次改动无关**：三个文件在本次改动中均未修改（`git status` 无记录），失败来自站点选择器基线未同步 |

### 隔离浏览器视觉验收

用 `tests/browser/batch-lists-ui.ts` 的隔离预览（真实组件与 CSS，网站/执行器为内存替身）在
chrome-devtools MCP 中打开 `http://127.0.0.1:4178/`：

- 窗口顶部显示快捷块「加入「等待更新」并收藏」及说明，位于评价设置之前；目录中无目标时不渲染。
- 点击后立即进入进度视图：当前项显示 `DEMO-2 → 等待更新（加入）`，并显示
  `本次所选视频评价已处理 2/5`，证明目标为该合并组且评价按收藏阶段处理。
- 现有预览脚本在 Bun 1.4.5 下直接运行缺少 tsconfig 别名解析；本次用临时补丁副本
  （补 `tsconfig` 与 `@styles` 映射）完成验收，仓库内脚本未改动。

### 验证结论与限制

- 快捷目标选择由 4 条纯用例覆盖：精确名称优先、同关键词相似组、未合并按序号回退、无目标。
- 接线用例覆盖：无清单选择时开始按钮保持禁用，快捷按钮仍以 `[等待更新组]` + 收藏提交一次任务；
  无匹配清单时不渲染入口。
- 已做隔离浏览器视觉验收（localhost + 内存替身），未部署脚本、未访问真实网站；站点真实目录归组、
  容量分配与网站确认结果仍需上线后按 §5 复测。
- 未合并（或成员被排除合并）时快捷操作只能选单个实体清单，窗口内不读取其容量；若该清单满员，
  由执行结果报告网站拒绝，需手动改选下一清单。
- 选择器门禁的既有失败会持续存在，需单独同步基线；本次未扩大改动范围。

## 5. 后续验证建议（真实浏览器）

1. 在清单页勾选 2–3 部视频 → 「评价与清单」→ 点击「加入「等待更新」并收藏」。
2. 确认进度先显示评价阶段、再处理清单；结束后卡片出现收藏状态，网站端的「等待更新」集合
   勾选落在序号最靠前的未满成员。
3. 令 `等待更新1` 达到 501 部后复测：应自动分配到 `等待更新2`，全部满员时自动新建下一序号。
4. 关闭清单合并设置后复测：快捷入口应指向序号最小的实体「等待更新N」清单。
5. 删除/改名所有「等待更新」清单后复测：窗口不出现快捷入口。
