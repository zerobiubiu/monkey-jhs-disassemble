# 移除 `@shoelace-style/shoelace` 依赖并全量替换为原生 HTML + CSS 控件

> 版本：`v2.25.27` ｜ 日期：`2027-01-01` ｜ 类型：架构优化 / 依赖清理

## 背景

在 `v2.25.26` 外置全部 CSS 后，设置中心静态引入的 `@shoelace-style/shoelace` 仍占发布产物约 **`253,746` `renderedLength`（连同 `lit`、`@floating-ui/*`、`@shoelace-style/localize` 等间接依赖，共 93 个模块）**；而全仓库实际渲染的只有 5 个最基础表单控件（`<sl-button>`、`<sl-switch>`、`<sl-input>`、`<sl-select>`、`<sl-option>`），其余 3 个（`<sl-textarea>`、`<sl-badge>`、`<sl-tooltip>`）均为 0 处渲染。

## 改动

1. **全量替换为原生控件**：
   - `SettingButton` 及面板内操作按钮、保存按钮 `#saveBtn` → 原生 `<button type="button" class="jhs-set-btn ...">`。
   - `SettingToggle` 及快捷键总开关 `#shortcutEnabled` → 原生 `<input type="checkbox" role="switch" class="jhs-set-switch">` + 纯 CSS 滑动条。
   - `SettingInput` → 原生 `<input>`；`type="password"` 外包轻量显隐切换按钮（`[data-toggle-password]`，内联 SVG 图标）。
   - 设置搜索框 `#jhs-setting-search` → 原生 `<input type="search">` + 统一清空按钮（`[data-jhs-search-clear]`）。
   - `SettingSelect`、`VideoQualityOption` 及各面板选项 → 原生 `<select>` / `<option>`（`placeholder` 转为 `<option value="">` 前置默认项）。
2. **清理壳层与适配层**：
   - `setting-shell.ts`：主题类统一为 `jhs-settings-shell--dark` / `jhs-settings-shell--light`；移除跨 Shadow DOM `label[for]` 点击与 `label` 属性补写 hack；增加清空搜索与密码显隐点击委托。
   - `setting-control-io.ts`、`setting-form-bind.ts`、`shortcut-recorder.ts`、`setting-plugin.tsx`：移除 `sl-change` / `sl-input`、`SL-SELECT` 的 `setSelectedOptions` 与 `hydrating` 延迟一帧屏蔽、以及 `ensureShoelaceComponents` / `SHOELACE_THEMES_CSS`。
3. **样式与依赖清理**：
   - `src/styles/setting-plugin.css`：移除 4 条 `::part(...)` 与全部 17 处 `--sl-*` 变量，补齐原生按钮、滑动开关、搜索框与密码切换按钮的亮/暗双主题样式（含 `focus-visible` 与 `prefers-reduced-motion`）；提升 `.jhs-settings-shell .setting-item` 下原生输入框、下拉框与 `.jhs-set-color-picker` 权重并锁定 `.jhs-set-password-wrap` 宽 `280px`，旧复选框规则 `:not(.jhs-toggle)` 补排除 `.jhs-set-switch`，防止原生 `<input>` 命中旧高权重样式导致未对齐、开关变 `16×16` 与颜色选择器高度不一致。
   - 删除 `src/platform/ui/shoelace/setup.ts` 与 `src/types/shoelace.d.ts`；执行 `bun remove @shoelace-style/shoelace`。
   - `vite.config.ts`、`arch/external-styles-plugin.ts`、`tests/e2e/run-userscript-smoke.ts` 与 `scripts/dev-sandbox.ts` 移除 2 份 Shoelace 主题 `@resource`（62 → 60 条）。
4. **测试同步**：更新 `tests/setting-redesign.test.ts`、`tests/setting/batch-concurrency.test.ts`、`tests/setting-switch-hit-area.test.ts`。

## 实测效果

| 指标 | `v2.25.26` | `v2.25.27` | 变化 |
| --- | ---: | ---: | ---: |
| 发布版 Unicode 字符数 | `1,978,225` | **`1,730,617`** | **`-247,608`**（距上限余 **`366,535`**） |
| 发布版 UTF-8 字节 / gzip | `2,029.67 kB` / `484.25 kB` | **`1,782.11 kB` / `431.11 kB`** | `-247.56 kB` / `-53.14 kB` |
| 本地内联版 UTF-8 字节 / gzip | `2,484.11 kB` / `609.08 kB` | **`2,203.00 kB` / `550.35 kB`** | `-281.11 kB` / `-58.73 kB` |
| 打包模块数（发布 / 本地） | `657` / `663` | **`560` / `564`** | `-97` / `-99` |
| `@resource` 数量 | `62` | **`60`** | `-2` |
