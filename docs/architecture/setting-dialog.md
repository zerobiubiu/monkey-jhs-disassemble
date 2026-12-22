# 设置弹窗架构（SettingPlugin）

> **类型**：架构细则（专项机制） · **状态**：✅ 当前
> **上级**：[`../../ARCHITECTURE.md`](../../ARCHITECTURE.md) §3.8
> **相关域**：[`setting.md`](../modules/setting.md)、[`../reference/plugin-catalog.md`](../reference/plugin-catalog.md)

## 1. 弹窗结构与侧栏面板

**修改设置面板前必须理解**：

`SettingDialog`（`src/components/setting/setting-dialog.tsx`）返回完整设置弹窗 HTML：外层 flex 容器 =
固定 196px 分组侧栏（`.side-menu-item[data-panel=...]`）+ 内容区（`.content-panel`）。现有侧栏项：

侧栏按三组排列（无 emoji 卡片式按钮）：
- **数据与配置**：backup-panel（数据备份）· base-panel（基础配置）· filter-panel（屏蔽配置）· domain-panel（外部网站）
- **内容与工具**：cache-panel（缓存管理）· vlt-panel（清单管理器）· preload-panel（预加载配置）· shortcut-panel（快捷键）
- **同步与诊断**：fav-sync-panel（收藏同步）· missav-panel（MissAV 同步）· op-sync-panel（操作同步）· batch-tasks-panel（批量任务）· diagnostics-panel（插件诊断）

面板统一视觉标准（与快捷键页一致）：分区为白底卡片（1px 边框 + 6px 圆角），表单行左文右控（`minmax(130px,180px) + 1fr`），内容区经命名容器 `setting-content` 在宽度 ≤560px 时切单列；控件 34px 高、6px 圆角；面板独立滚动。
`batch-tasks-panel`（批量任务）经 `@platform/sync/batch-task-control` 端口读取 `task-control.ts` 的任务投影，展示待恢复/失败/暂停/完成/已放弃状态与失败原因，并提供刷新、暂停/恢复自动恢复、一键修复评价未确认；放弃只针对有失败的单个任务，不影响其他待办。设置域不直接依赖列表域。

## 2. 快捷键页

由 `@constants/shortcuts` 动作目录驱动。布局为顶部固定工具栏（总开关 + 实时摘要 + 范围筛选 + 全部恢复默认）+ 独立滚动主体（全局 / 列表页 / 详情页与批量浮条 / 详情页专属四组，评分 1–5 星合并为矩阵）；状态纯逻辑在 `platform/ui/shortcut-panel-state.ts`，DOM 同步与键帽渲染在 `plugins/setting/shortcut-panel-dom.ts`，录制与面板事件在 `plugins/setting/shortcut-recorder.ts`。键位槽是「视觉键帽层 + 透明覆盖 `.shortcut-input`」，真实值与 `data-shortcut-recording`（esc-layer 依赖）保持不变；保存写入 `setting.shortcutEnabled` / `setting.shortcutBindings`，保存后立即 `ShortcutPlugin.refreshConfig()`。工具栏「修复冲突」按目录顺序保留每组第一个动作，其余分配避开已用键与浏览器保留键的 `Alt+Shift+*` 推荐键，修复只改面板值、保存后生效。分发器监听在 `window` 捕获阶段并在命中时 `stopImmediatePropagation`，页面内优先于 document 级内容脚本；浏览器级扩展命令（chrome.commands）不进入页面事件流，无法被页面拦截。

## 3. 打开、切换与新增面板

- **打开**：`SettingPlugin.openSettingDialog(panel, cb)` → `layer.open({ content: jsxToString(<SettingDialog/>) })` → success 回调中 `loadForm()` + `bindClick()`
- **面板切换**：`bindClick()` 绑定 `.side-menu-item` click：切 active、显隐 `.content-panel`；cache-panel 隐藏 saveBtn 显示 clean-all；vlt-panel 与 diagnostics-panel 均隐藏 saveBtn + 隐藏 clean-all；其他面板显示 saveBtn + 隐藏 clean-all
- **新增面板**：① `SettingDialog` 加侧栏项 + 面板内容 ② `bindClick()` 处理特殊按钮显隐 ③ 绑定新面板内按钮事件 ④ **不要**用 MutationObserver 监听弹窗出现再 DOM 注入（绕路）

## 4. Shoelace 技术基线

设置中心采用 Shoelace 组件体系：`platform/ui/shoelace/setup.ts` 以顶层静态 import 按需注册 8 个组件（switch / input / select / option / textarea / button / badge / tooltip），
官方亮/暗主题的 `:root` / `:host` 选择器在构建期收窄到 `.jhs-settings-shell`，品牌主色与浮层层级经变量覆写；
设置弹层为 220px 图标侧栏 + 独立滚动主区 + 脏态指示底栏，颜色全部走语义变量。
