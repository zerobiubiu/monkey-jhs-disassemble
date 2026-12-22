# 设置中心新增「批量任务」页，直接查看并处理恢复任务

> **文档类型**：变更记录 / 设置面板
> **文档状态**：已执行
> **影响范围**：设置弹窗侧栏与内容区、批量任务状态查询/暂停/放弃、平台控制端口
> **前置文档**：[失败原因展示与放弃范围](07-batch-failure-details.md)
> **替代关系**：补充设置页入口；不替代结果窗的暂停/放弃操作，也不改变自动恢复规则。
> **生效版本**：v2.21.0

## 1. 背景

批量「评价与清单」的恢复弹窗时机不稳定；用户希望不等待弹窗，直接在设置中查看任务状态并处理持续失败的任务。

## 2. 方案

- 设置弹窗「同步与诊断」组新增「批量任务」页（第 13 个面板）。读取全部保留的批量任务，按失败、已暂停、待恢复、已完成、已放弃排序。
- 每行展示创建时间、加入/移出目标、视频进度、状态、失败视频与错误、更新时间；支持：
  - 刷新；
  - 暂停/恢复该任务的自动恢复；
  - 仅对带失败原因的任务放弃恢复（写入 `discarded`，不影响其他任务）。
- 沿用 `op-sync-control` 的依赖反转模式：新增 `@platform/sync/batch-task-control` 端口，列表域 `task-control.ts` 注册实现；由组合根 `bootstrap/plugins.ts` 静态副作用导入装配，详情页等非列表页打开设置也可用，设置域不直接依赖列表域。
- 已放弃任务的视图 `pending` 归零，不再显示「待完成」；失败原因保留用于追溯。
- 任务表格快照由 `SettingPlugin.refreshBatchTasks()` 刷新；设置面板按钮通过 `setting-form-bind.ts` 委托到端口。错误读取时显示「无法读取批量任务状态」与原因，不抛出未处理异常。

## 3. 实施

| 文件 | 变更 |
| :--- | :--- |
| `src/types/batch-lists.ts` | 新增 `BatchTaskStatus`、`BatchTaskView` |
| `src/platform/sync/batch-task-control.ts`、`src/plugins/list-page/batch-lists/task-control.ts` | 批量任务控制端口与列表域投影实现 |
| `src/bootstrap/plugins.ts` | 组合根静态副作用导入注册端口 |
| `src/components/setting/batch-task-table.tsx`、`src/components/setting-panels/batch-tasks-panel.tsx` | 任务表格、摘要与设置面板 |
| `src/components/setting/setting-dialog.tsx`、`src/components/setting/panel-icon.tsx` | 第 13 个侧栏入口与图标 |
| `src/plugins/setting-plugin.tsx`、`src/plugins/setting/setting-form-bind.ts` | 面板刷新与按钮事件（刷新/暂停/恢复/放弃） |
| `src/styles/setting-plugin.css` | 批量任务面板与双主题样式 |
| `tests/batch-task-control.test.ts`、`tests/batch-tasks-panel.test.ts`、`tests/setting-{dialog-render,redesign}.test.ts` | 状态投影、限定放弃、面板渲染与 13 面板结构断言 |
| `ARCHITECTURE.md`、`docs/reference/plugin-catalog.md`、`docs/architecture/{setting-dialog,batch-lists-flow}.md`、`docs/modules/{list-page,setting}.md`、`docs/changes/...`、`CHANGELOG.md`、`package.json`、`vite.config.ts` | 文件计数、面板说明、版本与文档索引 |

## 4. 执行验证记录

Windows，Bun 1.5.0、Vitest 4.1.10、Vite 8.2.1。

| 命令 | 实际输出 |
| :--- | :--- |
| `bun run test tests/batch-task-control.test.ts tests/batch-tasks-panel.test.ts tests/setting-dialog-render.test.ts tests/setting-redesign.test.ts` | 4 文件、28 用例通过 |
| `bun run test` | 144 文件、1597 用例通过 |
| `bun run build`、`bun run check:version`、检查产物头 | 652 模块，2,281.20 kB，gzip 559.86 kB；`@version 2.21.0` 与版本字段一致 |
| `bun run lint`、`bun run lint:css`、`bun run check:structure`、`bun run check:arch`、`bun run check:alias`、`bun run check:selectors` | ESLint/Stylelint 退出码 0；503 文件、99 目录；580 模块、跨域违规 0；8 个别名一致；78 文件/233 字面量 |
| `bun run check:docs`、`bun run check:selectors`、`bun run check:version` | `check-doc-catalog: OK (47 plugins, 102 core files)`；`check-doc-links: OK (255 个文档链接有效, 183 个编号文档)`；`check-site-selectors: OK (78 files, 233 literals)`；`check-version-sync: OK (2.21.0)` |

### 浏览器验收与限制

使用本地 `dev-sandbox`（OMP 托管 WebKit）打开设置弹窗，确认侧栏出现 13 个面板与「批量任务」入口；初始显示「待恢复 0 · 失败 0 · 已暂停 0 · 已完成 0 · 已放弃 0」和空状态。
通过页面内 `GM_setValue` 写入一个含失败视频的批量任务后点击刷新：摘要变为「失败 1」，行显示 `DEMO-001：网站拒绝该清单操作`、进度 `1 / 2` 与「暂停自动恢复 / 放弃任务」按钮；点击「放弃任务」后摘要变为「已放弃 1」，行状态变为「已放弃恢复」、操作按钮消失，并出现「已放弃任务」提示。
限制：该沙盒环境存在既有的插件 CSS 加载/IndexedDB 不可用错误（非本次改动导致），设置弹窗未加载完整视觉样式，截图仅证明结构与交互；样式由 `lint:css` 与组件渲染测试覆盖，未在真实 Tampermonkey 中验证。

## 5. 后续验证建议

1. 在真实站点打开设置 →「批量任务」，确认列表状态、失败原因与按钮在亮/暗主题下均正常。
2. 对一个失败任务点击「放弃任务」后刷新页面，确认任务显示为「已放弃恢复」且不再自动弹窗。
3. 确认「暂停自动恢复」/「恢复自动恢复」只影响对应任务，其他待办仍可自动恢复。
