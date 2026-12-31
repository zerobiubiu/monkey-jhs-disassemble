# 修复主栏预加载筛选误计入 `.movie-list` 外卡片

> **文档类型**：变更记录 / 修复
> **文档状态**：✅ 已执行
> **影响范围**：`src/plugins/other-site/osp-filter-bar.ts`
> **前置文档**：[`21-missav-saved-list-full-dataset-filter-index.md`](21-missav-saved-list-full-dataset-filter-index.md)
> **替代文档**：无
> **生效版本**：v2.25.15

## 1. 背景

提交 `ad6e773`（v2.23.0–v2.25.14）推送至 `master` 后，GitHub Actions「质量门禁」（run `52769377259`）在 `bun run test` 步骤失败：

- `tests/weekly-recommend-preload-filters.test.ts` 第 74 行与第 111 行均报错：`AssertionError: expected '成功匹配 2' to be '成功匹配 1'`。
- 根因：`ad6e773` 为接入虚拟瀑布流离屏全量筛选池，将 `src/plugins/other-site/osp-filter-bar.ts` 中 `collectPreloadCounts()` 与 `applyPreloadFilter()` 主栏的 `document.querySelectorAll(siteSelector('listItem'))` 替换为 `queryFilterItems()`。而 `src/platform/site/filter-scope.ts` 的 `queryFilterItems()` 在无 `scope` 且未注册 `primaryFilterDatasetProvider` 时默认回落至 `siteSelector('filterItem')`（`.item:not(#recommend-container, #recommend-container *)`），范围比 `listItem`（`.movie-list .item:not(#recommend-container, #recommend-container *)`）更宽，导致 `.movie-list` 外的裸 `.item` 节点（测试夹具中的 `bare-success`）也被主栏统计并纳入筛选。

## 2. 方案

采用最小改动方案：仅在 `src/plugins/other-site/osp-filter-bar.ts` 内恢复主栏 `listItem` 语义，不修改公共平台函数 `queryFilterItems()` 的签名与默认行为：

- `collectPreloadCounts(scope)`：仅在有 `scope` 或 `hasPrimaryFilterDatasetProvider()` 为真时走 `queryFilterItems(scope)`，否则继续使用 `document.querySelectorAll(siteSelector('listItem'))`。
- `applyPreloadFilter(scope)` 的主栏有条件筛选分支：仅在 `hasPrimaryFilterDatasetProvider()` 为真时走 `queryFilterItems<HTMLElement>()`，否则继续使用 `document.querySelectorAll<HTMLElement>(siteSelector('listItem'))`。
- `!hasFilter` 清理分支保留 `queryFilterItems<HTMLElement>(undefined, \`[\${HIDDEN}]\`)`，与既有清理语义及离屏全量池兼容。

否决扩展 `queryFilterItems()` 默认选择器覆盖参数：其余筛选栏本就以 `filterItem` 为默认范围，修改平台层签名会不必要地扩大影响面。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/other-site/osp-filter-bar.ts` | 引入 `hasPrimaryFilterDatasetProvider` 与 `siteSelector`；在 `collectPreloadCounts()` 与 `applyPreloadFilter()` 主栏无离屏全量筛选池时恢复 `listItem` 查询语义 |
| `vite.config.ts` | `userscript.version` 由 `2.25.14` 递增至 `2.25.15` |
| `package.json` | `version` 同步为 `2.25.15` |
| `CHANGELOG.md` | 顶部新增 `v2.25.15` 记录并链接本文档 |

## 4. 执行验证记录

### 执行环境

- Windows，`pwsh`，本地仓库 `master` 分支（基于 `ad6e773`）

### 验证命令

1. 改动后预检：`bun run build && bun run lint && bun run test -- tests/weekly-recommend-preload-filters.test.ts tests/missav-saved-list.test.ts && bun run check:structure && bun run check:arch && bun run check:selectors`
2. 递增版本与更新文档后：`bun run build && bun run check:version && bun run check:docs && bun run check:alias`

### 实际输出

- 预检构建与检查（v2.25.14 递增前）：
  - `tsc -b && vite build`：`✓ 660 modules transformed`，`dist/monkey-jhs-disassemble.user.js  2,431.67 kB │ gzip: 597.91 kB`，`built in 995ms`（退出码 0）。
  - `eslint src/`：退出码 0，无报错。
  - `vitest run tests/weekly-recommend-preload-filters.test.ts tests/missav-saved-list.test.ts`：`Test Files  2 passed (2)`、`Tests  43 passed (43)`（其中原 CI 失败用例 `tests/weekly-recommend-preload-filters.test.ts` 11/11 通过）。
  - `check:structure` / `check:arch` / `check:selectors`：均返回 `OK`。
- 版本与文档同步后终检（v2.25.15）：
  - `tsc -b && vite build`：`✓ 660 modules transformed`，`dist/monkey-jhs-disassemble.user.js  2,431.67 kB │ gzip: 597.91 kB`，`built in 985ms`（退出码 0）。
  - `check-version-sync: OK (userscript 2.25.15 = package.json 2.25.15)`，产物头部 `// @version      2.25.15`。
  - `check-doc-catalog: OK (47 plugins [5 flagged], 101 core files)`、`check-doc-links: OK (294 个文档链接有效; 23 个目录 README 齐备; 15 个主题目录 / 222 个编号文档按层级编号并已入索引)`。
  - `check-alias: OK (8 个架构别名在 tsconfig.app.json / vite.config.ts / vitest.config.ts 三处一致)`。

### 验证结论与已知限制

- 已在本地精确复现并修复 CI `52769377259` 的全部 2 条失败用例，同时验证了离屏全量筛选池相关的 `tests/missav-saved-list.test.ts`（32/32 通过）。
- 本次改动仅修复既有主栏选择器回退范围，无 UI 结构或样式变更，未额外启动浏览器沙盒；未执行 `git push`，远端 CI 待用户提交推送后重新触发确认。
