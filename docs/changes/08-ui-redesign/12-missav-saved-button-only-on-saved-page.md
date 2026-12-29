# 收窄「补齐 MissAV 收藏」快捷按钮至收藏页显示

> **文档类型**：变更记录
> **文档状态**：✅ 已执行
> **影响范围**：`src/plugins/missav-status-filter/missav-status-filter-plugin.ts`、`src/plugins/missav-status-filter/mstf-render.ts`、`docs/architecture/missav-cross-site-flow.md`、`tests/missav-status-filter-ui.test.ts`
> **前置文档**：[`11-missav-saved-sync-quick-button.md`](11-missav-saved-sync-quick-button.md)
> **替代文档**：无（收窄 11 的挂载范围）
> **生效版本**：v2.22.13

## 1. 背景

用户确认「补齐 MissAV 收藏」快捷按钮只需要在 MissAV 收藏页（`/{lang}/saved`）展示，不需要在首页和普通列表页全局显示。

## 2. 方案

在 `MissavStatusFilterPlugin.buildFilterStack()` 中复用 `isMissavSavedPage(location.pathname)` 门控，仅收藏页挂载 `.jhs-missav-sync-saved-btn`；事件桥接、按钮样式与油猴菜单入口保持不变。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/missav-status-filter/missav-status-filter-plugin.ts` | 引入 `isMissavSavedPage`，仅收藏页挂载快捷按钮并更新注释 |
| `src/plugins/missav-status-filter/mstf-render.ts` | 同步注释说明 |
| `docs/architecture/missav-cross-site-flow.md` | 同步挂载范围说明 |
| `tests/missav-status-filter-ui.test.ts` | 新增非收藏列表页不渲染断言；原快捷按钮交互测试限定在 `/cn/saved` |

## 4. 执行验证记录

- `vitest run tests/missav-status-filter-ui.test.ts tests/missav-vlt-and-saved.test.ts`、构建（`v2.22.13`）、ESLint 及文档/版本/结构/架构门禁全绿，且在 `dev-sandbox` 实测确认 `/dm247/cn` 无按钮、`/cn/saved` 正常显示。
