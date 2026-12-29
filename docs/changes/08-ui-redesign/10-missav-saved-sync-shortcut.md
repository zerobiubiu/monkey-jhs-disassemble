# 新增 MissAV 一键补齐收藏缓存快捷键 `Alt+Shift+M`

> **文档类型**：变更记录
> **文档状态**：✅ 已执行
> **影响范围**：`src/plugins/car-status-sync/missav-sync-menus.ts`、`src/plugins/car-status-sync/missav-status-tag-plugin.ts`、`tests/missav-vlt-and-saved.test.ts`
> **前置文档**：[`09-missav-saved-wipeout-guard-and-variant-priority.md`](09-missav-saved-wipeout-guard-and-variant-priority.md)
> **替代文档**：无
> **生效版本**：v2.22.11

## 1. 背景

用户需要一个一键补齐所有 MissAV 收藏记录进本地缓存（及跨站 GM 镜像）的快捷键，不必每次点开油猴扩展菜单。

## 2. 方案

- 复用平台层现有 `shortcutHub`（不另建键盘监听）：在 `missav-sync-menus.ts` 导出常量 `MISSAV_SYNC_SAVED_SHORTCUT_ID = 'missav-sync-saved'` 与 `MISSAV_SYNC_SAVED_SHORTCUT_KEYS = 'Alt+Shift+M'`（不与 JavDB 20 个默认键及 `BROWSER_RESERVED_KEYS` 冲突）。
- 仅在 MissAV 顶层页面（`window.self === window.top`）注册，复用 `plugin.triggerManualSavedSync()`（沿用单飞防重入、实时进度 Toast、防误清库门禁与完成后刷新页面徽标）；`MissavStatusTagPlugin` 传入 `this.supervisor.signal` 以便卸载时 `shortcutHub.unmount()`。
- 油猴菜单文案同步标注快捷键提示：`❤️ 同步 MissAV 自身收藏（Alt+Shift+M）`。
- **取舍说明**：暂不接入 JavDB 设置中心的快捷键管理页（避免改动 4 组 / 20 项面板 DOM 与 E2E 契约，且全量抓取 `/{lang}/saved` 依赖 MissAV 同源 Cookie 与域名 IndexedDB）；若后续需要自定义改绑，再增设跨站 GM 配置键。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/car-status-sync/missav-sync-menus.ts` | 新增 `MISSAV_SYNC_SAVED_SHORTCUT_ID` / `MISSAV_SYNC_SAVED_SHORTCUT_KEYS`，接受可选 `signal`，在 top frame 注册/卸载 `shortcutHub` 快捷键并更新菜单文案 |
| `src/plugins/car-status-sync/missav-status-tag-plugin.ts` | 调用 `registerMissavSyncMenus(this, this.supervisor.signal)` |
| `tests/missav-vlt-and-saved.test.ts` | 新增 2 条回归用例（无冲突、顶层触发/输入框放行/`abort` 卸载） |

## 4. 执行验证记录

### 验证命令
- `npx.cmd vitest run tests/missav-vlt-and-saved.test.ts tests/shortcut-hub.test.ts`
- `bun run build && bun run lint && bun run check:version && bun run check:docs && bun run check:structure && bun run check:arch && bun run check:alias`

### 已知限制
- 快捷键仅在 MissAV 顶层页面响应（聚焦在预览弹窗 iframe 内时按键事件不冒泡至顶层窗口）；未连接真实已登录 MissAV 浏览器执行端到端按键同步验证。
