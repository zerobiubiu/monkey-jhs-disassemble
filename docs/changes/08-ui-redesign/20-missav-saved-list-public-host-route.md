# 20 · 本地「MissAV 收藏清单」切换至免登录宿主路径 `/about?handleMissavSaved=1`

> **状态**：已执行
> **生效版本**：v2.24.1
> **影响范围**：`page-context`、`components/car-status-sync/missav-saved-list.tsx`、`car-status-sync/javdb-saved/javdb-missav-saved-plugin.ts`、`missav-saved-list-page.ts`

## 背景

原宿主路径 `/search_advanced?handleMissavSaved=1` 在未登录 JavDB 时会被服务端在脚本注入前直接返回 `HTTP 401`（34 字节空页，无导航栏与容器），用户点击「MissAV 收藏」或刷新页面时会触发登录限制。

## 实测对比

2026-12-30 未登录 `redirect: 'manual'` 探测：

- `/search_advanced?handleMissavSaved=1` → `HTTP 401`（34B，无骨架）
- `/users/lists?handleMissavSaved=1` → `HTTP 401`（34B，无骨架）
- `/rankings/movies?p=daily&handleMissavSaved=1` → `HTTP 200`（87KB，含榜单卡片）
- `/?handleMissavSaved=1` → `HTTP 200`（74.8KB，触发 `isHomePage`）
- **`/about?handleMissavSaved=1`** → **`HTTP 200`（34.9KB，含 `#navbar-menu-hero` 与 `section.section > div.container`，无卡片无图片，主体仅单个 `<div class="box">`）**

## 方案

1. 将本地虚拟清单宿主路径切换至 **`/about?handleMissavSaved=1`**，确保点击入口、刷新、新标签打开与书签访问均不再触发登录；
2. `src/platform/runtime/page-context.ts` 导出 `MISSAV_SAVED_LIST_PATH = '/about'`，仅精确匹配 `?handleMissavSaved=1`，不影响正常 `/about` 页面；
3. `ensureMissavSavedListShell()` 既有的 `:scope > .box` 清理恰好完整移除 `/about` 静态正文并保留 `#search-bar-container`；
4. 若在已登录态访问旧书签 `/search_advanced?handleMissavSaved=1`，`JavdbMissavSavedPlugin` 自动执行 `window.location.replace('/about?handleMissavSaved=1')`（未登录态下浏览器在脚本注入前收到 401，无法由油猴拦截）。

## 实施（改动文件清单）

- `src/platform/runtime/page-context.ts`
- `src/components/car-status-sync/missav-saved-list.tsx`
- `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin.ts`
- `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`
- `tests/missav-saved-list.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/reference/plugin-catalog.md`、`docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md`

## 执行验证记录

- **执行环境**：Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1`
- **验证命令与实际输出**：见最终回复（覆盖定向单测、`lint`、`lint:css`、`check:selectors`、`check:docs`、`check:version`、`check:arch`、`check:structure`、`build`）。
- **已知限制**：旧书签 `/search_advanced?handleMissavSaved=1` 在完全未登录时仍会在脚本注入前收到服务端 401，需改用顶栏新入口 `/about?handleMissavSaved=1`。
