# MissAV 收藏一键补齐入口改为页内快捷按钮（替代 `Alt+Shift+M`）

> **文档类型**：变更记录
> **文档状态**：✅ 已执行
> **影响范围**：`src/plugins/car-status-sync/missav-sync-menus.ts`、`src/plugins/car-status-sync/missav-status-tag-plugin.ts`、`src/plugins/missav-status-filter/`、`src/styles/missav-status-filter/missav-status-filter.css`、`docs/architecture/missav-cross-site-flow.md`、`tests/`
> **前置文档**：[`09-missav-saved-wipeout-guard-and-variant-priority.md`](09-missav-saved-wipeout-guard-and-variant-priority.md)、[`10-missav-saved-sync-shortcut.md`](10-missav-saved-sync-shortcut.md)
> **替代文档**：替代 [`10-missav-saved-sync-shortcut.md`](10-missav-saved-sync-shortcut.md)
> **生效版本**：v2.22.12

## 1. 背景

用户澄清需要的是页面上的「**快捷方式**」（可点击按钮入口）而非键盘快捷键，以一键补齐所有 MissAV 收藏记录进缓存。

## 2. 方案

1. **移除 v2.22.11 的 `Alt+Shift+M` 键盘快捷键**：不再在 MissAV 挂载 `shortcutHub` 全局键盘钩子代理；恢复油猴菜单文案为 `❤️ 同步 MissAV 自身收藏`。
2. **零跨域耦合事件桥接**：
   - `missav-sync-menus.ts`（top frame）监听 `jhs-missav-saved-request-sync`，用单飞 `runManualSavedSync()` 复用 `plugin.triggerManualSavedSync()`，并经 `jhs-missav-saved-sync-state` 广播 `{ syncing: boolean }`。
3. **筛选栈底部独立快捷按钮（`.jhs-missav-sync-saved-btn`）**：
   - 保持 `MissAV:` 芯片区纯净，不参与拖拽排序与筛选维度 Popover；
   - 在 `.jhs-missav-filter-stack` `:has(...)` 中保留 `.jhs-missav-sync-saved-btn`，即使本地缓存为空、三栏芯片全空时按钮仍可见可点；
   - 阻止 `dblclick` 冒泡以免双击误清筛选条件；同步期间置灰、`aria-busy="true"`、图标旋转并切换文案为「同步收藏中…」；兼容触控热区与 `prefers-reduced-motion: reduce`。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/car-status-sync/missav-sync-menus.ts` | 移除 `shortcutHub` 注册与 `Alt+Shift+M`；新增 `MISSAV_SAVED_REQUEST_SYNC_EVENT` / `MISSAV_SAVED_SYNC_STATE_EVENT` 与单飞状态广播 |
| `src/plugins/car-status-sync/missav-status-tag-plugin.ts` | 同步注释说明 |
| `src/plugins/missav-status-filter/missav-status-filter-plugin.ts` | 筛选栈底部新增 `.jhs-missav-sync-saved-btn`（图标 + 文案、防双击冒泡、状态广播联动） |
| `src/plugins/missav-status-filter/mstf-render.ts` | 同步注释说明 |
| `src/styles/missav-status-filter/missav-status-filter.css` | `:has()` 纳入 `.jhs-missav-sync-saved-btn`；新增 Nord 玫瑰色胶囊按钮、同步旋转动画、触控尺寸与减动样式 |
| `docs/architecture/missav-cross-site-flow.md` | 更新「收藏同步入口只在油猴菜单」的旧描述 |
| `tests/missav-vlt-and-saved.test.ts` | 替换为事件桥接、单飞防重入、状态广播与 `abort` 解绑回归测试 |
| `tests/missav-status-filter-ui.test.ts` | 更新并验证芯片区纯净、底部快捷按钮渲染、防双击误清、点击派发与同步状态切换 |

## 4. 执行验证记录

### 验证命令与结果
- `vitest run tests/missav-vlt-and-saved.test.ts tests/missav-status-filter-ui.test.ts tests/missav-status-filter.test.ts tests/missav-card-group.test.ts`：4 文件 / 112 用例全部通过。
- `bun run build`（`tsc -b && vite build`）、`bun run lint`、`bun run lint:css`、`check:structure`、`check:arch`、`check:alias`、`check:selectors`：全部通过。
- **沙盒 Chrome 实测**（`bun run dev:sandbox` + `chrome-devtools` MCP，`http://missav.ws.localhost:4179/dm247/cn`）：
  - 1280×720 桌面截图确认：`.jhs-missav-sync-saved-btn` 位于筛选栈底部（`139×26px`），Nord 玫瑰描边/淡底高对比度清晰可辨，与上方 `状态:` 芯片及下方 `已折叠 1 组` 均无重叠、无横向溢出；
  - 窄视口（Chrome 最小宽度 526px）：`horizontalOverflow: false`；
  - 派发 `jhs-missav-saved-sync-state` 验证：`补齐 MissAV 收藏` → `同步收藏中…`（`disabled: true`、`aria-busy: "true"`、`is-syncing: true`）→ 恢复常态。

### 已知限制
- 筛选区折叠收起（`expanded=false`）时按钮随栈体一并隐藏；详情页无筛选栈，仍使用油猴菜单入口；未在真实已登录 MissAV 页面实跑端到端点击同步。
