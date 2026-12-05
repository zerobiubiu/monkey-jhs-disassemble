# 87 · 设置页统一重设计（方案 B 标准推广）

> **文档类型**：变更记录（不可变）
> **状态**：已执行
> **版本**：v2.6.0–2.6.3
> **影响范围**：`src/components/setting/setting-dialog.tsx`、`setting-section.tsx`、`src/styles/setting-plugin.css`、默认快捷键

## 1. 背景

快捷键管理页在 v2.2.0 采用「顶部工具栏 + 分组 + 左文右控 + 六态反馈」后，设置弹层其余面板仍是旧形态：

- 侧栏 12 个 emoji 按钮平铺、无分组，170px 宽；
- 面板分区是「顶部分隔线 + 主色标题」，信息层级靠颜色；
- 表单行固定 180px 右对齐标签 + 1fr 控件，横向依赖强；
- 控件高度/圆角与快捷键页键位槽不一致。

本次按快捷键页的视觉标准统一整个设置页，并调整默认键位：收藏 `Alt+Q`、评分 `Alt+1…Alt+5`。

## 2. 设计标准（已落地）

### 2.1 侧栏

- 宽度 196px；三组标题（数据与配置 / 内容与工具 / 同步与诊断），组间 10px。
- 按钮改为卡片式：8px 内边距、6px 圆角、13px/500；悬停浅底，激活主色浅底 + 主色文字。
- **移除全部 emoji 图标**，文本承担层级；保留 `role=tab`、`aria-selected`、`tabindex` 与 roving 键盘导航。

### 2.2 面板分区

- `SettingSection` 改为白底卡片：1px `#e2e8f0` 边框、6px 圆角；标题行 10/12 内边距 + 浅底 + 底部分隔线；内容区 `.jhs-setting-section-body`。
- `icon` 属性保留兼容但不再渲染 emoji。

### 2.3 表单行

- 两列：`minmax(130px, 180px)` + `minmax(0, 1fr)`，间距 16px；标签左对齐、13px/500、`#475569`。
- 行间 1px `#f1f5f9` 分隔线；悬停浅底。
- 内容区声明命名容器 `setting-content`；`@container setting-content (width <= 560px)` 时切单列（标签在上、控件在下）。
- 输入/下拉/文本域统一 34px 高、6px 圆角、13px 字号；颜色选择器保持 36px。

### 2.4 其他

- `.content-panel` 统一 16/20 内边距与自身滚动；快捷键页保留独立 flex 布局（`padding: 0`）。
- 底部「保存设置」栏维持固定位置与主按钮样式。

## 3. 默认键位调整

| 动作 | 旧 | 新 |
|------|----|----|
| 收藏（想看） | `Ctrl+Q` | `Alt+Q` |
| 快捷评分 1–5 星 | `Ctrl+1`…`Ctrl+5` | `Alt+1`…`Alt+5` |

反选 `Ctrl+I`、评价与清单 `Tab`、聚焦清单搜索 `Alt+L` 沿用 v2.5.0。

## 4. 实施（改动文件）

- `src/components/setting/setting-dialog.tsx`：侧栏改为 `SIDEBAR_GROUPS` 数据驱动，三组、无 emoji、196px。
- `src/components/setting/setting-section.tsx`：卡片结构 + 标题/内容分离；不再渲染 `icon`。
- `src/styles/setting-plugin.css`：侧栏分组/卡片按钮、分区卡片、左文右控行、`setting-content` 容器查询、控件 34px、快捷键面板 padding 覆盖。
- `src/constants/shortcuts.ts`：`detail-fav` `Alt+Q`；`rate-1…5` `Alt+1…5`。
- `tests/setting-dialog-render.test.ts`：侧栏三组/12 入口/无 emoji/卡片结构。
- `tests/shortcut-panel-state.test.ts`：默认键断言更新。
- `tests/e2e/run-userscript-smoke.ts`：设置页统一断言（分组/无 emoji/卡片/单列/两列/无溢出）+ 键位事件更新。

## 5. 执行验证记录

### 环境

- Windows，`D:/monkey-jhs-disassemble`，Bun；headless Chrome 独立 profile。

### 命令与结果

1. `bun run lint` / `lint:css` / `bunx tsc -b` —— 通过。
2. `bun run test` —— `Test Files 101 passed`，`Tests 1105 passed`（新增 `setting-dialog-render` 3 例）。
3. `bun run build` —— 产物 `@version 2.6.0`。
4. `bun run verify:userscript:e2e` —— PASS（8 页面 / 82 项），新增：
   - `侧栏分组`（3 组）
   - `侧栏无 emoji`
   - `面板分区为卡片`（border 1px / radius 6px）
   - `窄容器表单切单列` —— columns=427.297px
   - `基础配置无横向溢出` —— scroll=493 client=493
   - `宽屏表单两列` —— columns=180px 395px
   - `表单面板可滚到底部` —— scrollable=true
   - `底栏无 emoji`
   - `诊断/操作同步与其它面板同容器`
   - `评分矩阵 1 星键帽` —— keycaps=Alt+1
5. `check:structure` / `check:arch` / `check:alias` / `check:selectors` / `check:docs` / `check:version` —— 全部 OK。

### 结论

- 设置页在 800px 视口（内容 493px）单列、1600px 视口（内容 657px）两列，均无横向溢出；
- 侧栏分组、无 emoji、卡片分区由计算样式/结构断言确认；
- 键位调整后，浮条 `Alt+Q` 收藏、`Alt+3` 评分、详情页 `Alt+Q`/`Alt+2` 均通过端到端。

### 已知限制

- `Alt+Q` / `Alt+1…5` 仍可能被浏览器或扩展命令抢占：**Firefox 的 `Alt+1…8` 是切换标签页**，`Alt+1…5` 评分可能被浏览器吞；浏览器扩展命令不进入页面事件流。被抢占时在管理页改绑。
- `Tab` 仅在批量浮条存在时拦截焦点导航。
- 1 星已绑定 `Alt+1`；Firefox `Alt+1…8` 切换标签页可能抢占。
- **历史配置迁移**：v2.6.0 之前保存过快捷键的配置会把旧默认（`Ctrl+Q` / `Ctrl+1…5`）作为显式值存下；升级后需在管理页对这些行点「恢复默认」一次（或清空 `shortcutBindings` 后重载）。新保存逻辑只落库偏离默认项，未来默认调整会自动跟随。

## 6. 后续验证建议

1. 真实站点逐一打开 12 个面板，确认无横向溢出、滚动可达底部、保存按钮固定。
2. 窄窗口（内容 <560px）与宽窗口（内容 >560px）各检查一次表单单列/两列。
3. 侧栏键盘导航（方向键/Home/End）与 `aria-selected` 读屏状态。
4. 验证 1 星 `Alt+1` 在详情页与批量浮条均可触发（Firefox 被浏览器抢占时改绑）。