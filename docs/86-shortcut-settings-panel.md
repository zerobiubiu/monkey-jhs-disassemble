# 86 · 快捷键系统与设置管理页

> **文档类型**：变更记录（不可变）
> **状态**：已执行
> **版本**：v2.1.0–2.7.1
> **影响范围**：`src/platform/ui/shortcut-*.ts`、`src/constants/shortcuts.ts`、`src/plugins/shortcuts/`、`src/plugins/setting/shortcut-recorder.ts`、设置弹层、`KeyPageTurningPlugin`

## 1. 背景

项目历史上曾有一套「快捷键配置」面板（列表页悬停快捷屏蔽/收藏/观看、详情页快捷键、按钮快捷键后缀），在 v1.11.0 按用户要求整体移除；当时保留 `KeyPageTurningPlugin` 自带的裸方向键翻页（独立插件、不受设置控制）。

本次需求：**重新增加快捷键功能，并在设置里增加一页管理页**。目标不是恢复旧实现，而是：

- 所有快捷键统一登记、统一分发，避免多个插件各绑一套 keydown；
- 用户可在设置中查看、录制改键、清除、恢复默认，并能看到生效页面范围与键位冲突；
- 原方向键翻页保持可用，并纳入同一套配置。

## 2. 方案

### 2.1 分层

| 层 | 文件 | 职责 |
|----|------|------|
| 平台（纯技术） | `src/platform/ui/shortcut-keys.ts` | 键位规范化（`ctrl+f` → `Ctrl+F`）、事件 → 键位字符串、完全相等匹配、配置值清洗 |
| 平台（纯技术） | `src/platform/ui/shortcut-hub.ts` | 动作登记、当前配置、唯一全局 `keydown`（捕获阶段）分发 |
| 平台（纯技术） | `src/platform/ui/shortcut-panel-state.ts` | 管理页纯逻辑：汇总（总数/已改/冲突）、冲突文案、范围筛选映射、保留键清单与冲突修复推荐 |
| 常量（纯数据） | `src/constants/shortcuts.ts` | 动作目录：id/名称/生效范围/默认键/说明 |
| 业务插件 | `src/plugins/shortcuts/shortcut-plugin.ts` | 注册动作、挂载分发器、读取/刷新配置（本页保存与跨标签页设置变更） |
| 业务动作 | `src/plugins/shortcuts/shortcut-actions.ts` | 每个动作的真实执行：点击既有按钮/链接或调用插件方法 |
| 设置页面 | `src/components/setting-panels/shortcut-panel.tsx` | 顶部工具栏 + 四分组 + 评分矩阵 + 键位槽（视觉键帽层 + 透明 input） |
| 设置交互 | `src/plugins/setting/shortcut-panel-dom.ts` | 状态同步：摘要/圆点/键帽/冲突条/筛选/总开关降权 |
| 设置交互 | `src/plugins/setting/shortcut-recorder.ts` | 回填、录制（Esc 取消/Backspace 清空）、清除、恢复默认、筛选与跳转事件 |

### 2.2 动作与默认键位

| 动作 | 默认键 | 生效页面 | 执行方式 |
|------|--------|----------|----------|
| 打开设置 | `Alt+S` | 所有 | `SettingPlugin.openSettingDialog()`；已打开或正在打开时不叠层 |
| 显示/隐藏日志 | `Alt+O` | 所有 | `clog.show()/hide()` |
| 回到顶部 | `Alt+T` | 所有 | `window.scrollTo({ top: 0, behavior: 'smooth' })` |
| 上一页 | `ArrowLeft` | 列表页 | `KeyPageTurningPlugin.turnPage('prev')`；无上一页链接时不拦截 |
| 下一页 | `ArrowRight` | 列表页 | `KeyPageTurningPlugin.turnPage('next')`；无下一页链接时不拦截 |
| 请求列表 | `Alt+R` | 列表页/首页（侧栏存在时） | 点击 `.jhs-lp-batch-side [data-act="request-list"]` |
| 全选 | `Ctrl+A` | 列表页/首页（侧栏存在时） | 点击 `.jhs-lp-batch-side [data-act="select-all"]` |
| 反选 | `Ctrl+I` | 列表页/首页（侧栏存在时） | 点击 `.jhs-lp-batch-side [data-act="invert"]` |
| 清空选择 | `Alt+X` | 列表页/首页（侧栏存在时） | 点击 `.jhs-lp-batch-side [data-act="clear"]`（无选择时按钮禁用，按键不拦截） |
| 评价与清单 | `Tab` | 批量浮条出现时 | 点击 `.jhs-lp-batch-layer [data-act="lists"]` |
| 收藏（想看） | `Alt+Q` | 详情页 / 批量浮条出现时 | 点击 `.jhs-fav-btn`（详情页与浮条共用同类名按钮） |
| 已看 | `Alt+W` | 详情页 / 批量浮条出现时 | 点击 `.jhs-read-btn` |
| 屏蔽 | `Alt+B` | 详情页 / 批量浮条出现时 | 点击 `.jhs-block-btn` |
| 评分 1–5 星 | `Alt+1` … `Alt+5` | 详情页评分条 / 批量浮条出现时 | 点击当前页面 `.jhs-star[data-score="N"]`（详情页与浮条同类名，忙碌时让路） |
| 聚焦清单搜索 | `Alt+L` | 详情页 | 滚动 `.jhs-list-panel` 到视区并 focus `.jhs-list-panel__search` |
| 打开预告片 | `Alt+P` | 详情页 | 点击 `.preview-video-container` |

详情页动作统一走「点击页面已有元素」，因此与鼠标操作共用同一条代码路径、忙碌锁和错误提示；元素未就绪时用 `show.info` 说明，不假装成功。

批量栏动作同样点击真实按钮（`.jhs-lp-batch-side [data-act]`），复用 `lp-batch` 的 document 点击委托，不复制全选/反选/清空逻辑。可用性判定为「无 `.layui-layer` 弹层 + 按钮存在且未禁用」，**刻意不按 `pageType` 门控**：`ListPagePlugin.pageTypes` 含 `home`，首页列表容器迟于 document-idle 时 `pageType` 会停在 `home`，侧栏却已经建好；按列表页门控会出现「看得见面板、按 Ctrl+A 没反应」。按钮缺失或禁用时返回 false，分发器不拦截按键，`Ctrl+A` 保留浏览器默认的全选文本行为。

底部批量浮条（`body > .jhs-lp-batch-layer`，选中 > 0 时出现）**只在浮条存在时响应快捷键**：收藏/已看/屏蔽直接复用详情页动作与同名类按钮（`.jhs-fav-btn` / `.jhs-read-btn` / `.jhs-block-btn`），不复制批量执行逻辑；「评价与清单」点击 `[data-act="lists"]`。浮条未出现或按钮禁用时动作不可用，按键不被拦截（`Alt+Q` 等不会被空吞）。

### 2.3 分发语义

- 修饰键**完全相等**才命中（`Alt+F` 不会被 `Ctrl+Alt+F` 触发）；
- 字母/数字键名优先用 `KeyboardEvent.code` 推导（`KeyL` → `L`、`Digit1` → `1`）：macOS 上 `Option+L` 的 `key` 是 `'¬'`，直接用 `key` 会录成符号且跨平台不一致；
- 忽略 `event.repeat`（长按不连发）与 `isComposing`（输入法组合中）；
- 焦点在文本型 input（text/search/number/日期等，**不含 checkbox/radio/button**）、`TEXTAREA`、`SELECT`、contentEditable 或快捷键录制框内时不分发；勾选控件聚焦不视为输入，Ctrl+A 与双击 ESC 仍生效；
- 同一键位多个动作时，按登记顺序取第一个「当前页面可用」的动作；
- 页面存在 `.layui-layer` 弹层时，详情页/列表页动作不响应，避免误操作背景页面；录制框自身始终由录制逻辑处理。
- 录制态 ESC：全局 ESC 门闩（`esc-layer.ts`）检测 `[data-shortcut-recording]` 后直接让路，由录制框取消录制，避免连带关闭设置弹层丢失未保存修改。
- **页面内最高优先级**：分发器挂在 `window` 捕获阶段（事件传播最早的网页节点），命中时 `stopImmediatePropagation()` + `preventDefault()`，优先于 document 级内容脚本、站点自身键盘处理与浏览器默认行为；未命中不干预任何按键。
- **边界**：浏览器级扩展命令（`chrome.commands` 等）在浏览器进程处理、不进入页面事件流，网页无法拦截；若被其抢占，请在扩展设置改键或在本页改绑。优先级取决于监听注册顺序：可优先于 document 级内容脚本与更晚注册的 window 监听，但无法压过更早注册的 window 监听。
- **ESC 保留**：ESC 不参与可配置快捷键（即使配置被手工写入也直接放行），确保弹层逐级关闭、图片查看器退出等全局契约不被 window 捕获吞掉。

### 2.4 翻页插件的收敛

`KeyPageTurningPlugin` 不再自行 `window.addEventListener('keydown')`，只保留 `turnPage(direction)` 动作实现。这样：

- 方向键翻页纳入设置可改绑、可禁用；
- 可用范围精确匹配 `pageType` 的 `list` / `fc2` / `unknown`，排除 `detail` 与 `home`（保持原 `KeyPageTurningPlugin.pageTypes` 行为：首页即使存在分页链接也不响应）；
- 不会出现「一个按键两套监听、翻两页」；
- 原脚本的「输入框不拦截」「防长按连发」分别由分发器的输入守卫与 `event.repeat` 接管。

### 2.5 管理页布局（方案 B）

- **顶部固定工具栏**：总开关 + 实时摘要（`总项数 · 已改 · 冲突组`，等宽数字）+ 范围筛选（全部 / 全局 / 列表 / 详情）+ 全部恢复默认（全为默认时禁用）。筛选规则：全局仅 `all`；列表含 `list` 与 `detail-batch`；详情含 `detail` 与 `detail-batch`；空分组随筛选隐藏。
- **主体独立滚动**（`.jhs-scrollbar`），四组：全局 · 所有页面 / 列表页 · 翻页与批量 / 详情页与批量浮条 / 详情页专属。评分 1–5 星合并为 5 列矩阵（容器窄于 520px 折为 2 列）。
- **行布局**：左「动作名 + 偏离默认圆点 + hint」，右「键位槽 + 清除/恢复默认轻量图标」，不再使用 180px 表单网格；面板作为命名容器 `shortcut-panel`，内容区窄于 520px 时整行切单列（宽屏三列、槽宽 170–230px）。
- **键位槽六态**：常规键帽（`<kbd>` 逐键拆分）/ 未设置（虚线 + 文案）/ 录制中（主色描边 + 光晕 + 「按下组合键…」）/ 已修改（行首圆点 + 恢复默认显现）/ 冲突（红描边 + 行内点名 + 顶部冲突条联动）/ 总开关关闭（列表半透明并阻断交互，保留可浏览性）。
- **兼容契约**：键位槽是「视觉键帽层 + 透明覆盖 `<input class="shortcut-input">`」，20 个 `.shortcut-input`、`#shortcut-detail-fav`、`data-shortcut-recording` 与真实 value 全部保留；面板内不使用 emoji 图标。

### 2.6 列表页双击 ESC 清空选择

- **触发**：列表页已有选择（批量浮条存在）时，两次 ESC 间隔 ≤ 400ms；单击不清空，按其他键会重置配对窗口。
- **边界**：弹层 / 图片查看器打开时 ESC 优先关闭它们，不清空选择（`esc-layer` 在 document 捕获阶段先执行并停止传播）；焦点在文本输入/录制框内不参与（卡片勾选框不算文本输入）；无选择时不参与。
- **实现**：`lp-batch.tsx` 的 `onBatchEscapeKeydown` 只做双击判定，清空复用侧栏「清空」按钮，与鼠标点击走同一条批量管线。
- **不纳入管理页**：ESC 保留给弹层/查看器契约，不可绑定为可配置快捷键。

### 2.7 保存与生效

- 设置项：`setting.shortcutEnabled`（`'yes'`/`'no'`）、`setting.shortcutBindings`（`动作id → 键位`，空串表示该动作不响应）；
- **只保存偏离默认的项**：与目录默认相同的键位不写入 `shortcutBindings`（`collectCustomBindings`），未来默认调整会自动跟随；显式清空（空串）与非法值（归一为空串）仍落库；
- **历史配置迁移**：v2.6.0 之前保存过设置的配置会把旧默认（`Ctrl+Q` / `Ctrl+1…5`）作为显式值存下。升级后请在管理页对这些行点「恢复默认」一次（或清空 `shortcutBindings` 后重载），否则仍显示旧键；
- `loadForm` 回填：未保存过时显示默认键；已显式清空显示空并提示「未设置（不响应）」；
- `saveForm` 保存后立即 `void plugin.getBean('ShortcutPlugin').refreshConfig()`，无需刷新页面；
- 其他标签页保存设置时，经 `storageRevision.onSettingsChange` 刷新本页配置。

### 2.8 冲突检测与自动推荐

- **检测**：同一键位被多个动作占用时，行内标红并点名冲突对象，顶部冲突条列出「键位 → 动作」，摘要显示冲突组数；无冲突时冲突条隐藏。
- **自动修复**（工具栏「修复冲突」，`#shortcut-auto-fix`）：每组保留目录顺序第一个动作，其余动作改为推荐键；推荐键优先 `Alt+Shift+字母/数字`，再退化 `Ctrl+Shift` / `Alt+Ctrl`，并避开所有已用键与 `BROWSER_RESERVED_KEYS`（`Ctrl+1…8`、`Alt+1…8`、`Tab`、`Ctrl+A`、`Ctrl+W/T/N/L/R/F/P/S/D/H/J`、`Ctrl+Shift+I/J/C/M/N/T/W`、`Alt+Left/Right/Home/F/E/D` 等）。
- 修复只改管理页输入值，仍需点「保存设置」生效；无冲突时按钮禁用（半透明 + 默认指针，不响应 hover）。
- 浏览器/扩展的真实绑定无法从页面读取，因此不做逐项报警，只在推荐时避让已知保留键；被扩展命令抢占仍需手动改绑。

## 3. 实施（改动文件清单）

新增：

- `src/platform/ui/shortcut-keys.ts`
- `src/platform/ui/shortcut-hub.ts`
- `src/platform/ui/shortcut-panel-state.ts`（管理页汇总/冲突/筛选/推荐纯逻辑）
- `src/constants/shortcuts.ts`
- `src/plugins/shortcuts/shortcut-plugin.ts`
- `src/plugins/shortcuts/shortcut-actions.ts`
- `src/components/setting-panels/shortcut-panel.tsx`
- `src/plugins/setting/shortcut-panel-dom.ts`（状态同步/键帽渲染/冲突条/筛选/降权）
- `src/plugins/setting/shortcut-recorder.ts`
- `tests/shortcut-keys.test.ts`
- `tests/shortcut-panel-state.test.ts`
- `tests/shortcut-panel-render.test.ts`
- 本文档

修改：

- `src/plugins/key-page-turning-plugin.ts`（移除自身按键监听，新增 `turnPage`）
- `src/platform/util/esc-layer.ts`（全局 ESC 在录制态让路：目标位于 `[data-shortcut-recording]` 内时不关闭弹层）
- `src/components/setting/setting-dialog.tsx`（侧栏新增「快捷键」（无 emoji） + 渲染面板）
- `src/plugins/setting/setting-form-bind.ts`（绑定录制交互；切换快捷键面板时显式 `display:flex`，避免 jQuery `.show()` 的 block 覆盖）
- `src/plugins/setting/setting-form-load.ts`（回填、保存、保存后刷新；缺少 `ShortcutPlugin` 时跳过刷新）
- `src/plugins/plugin-registry.ts`、`src/bootstrap/plugins.ts`（注册 `ShortcutPlugin`）
- `src/styles/setting-plugin.css`（方案 B 管理页样式：顶部工具栏/分组/键位槽六态/评分矩阵/容器查询；不新增 CSS 文件）
- `tests/e2e/run-userscript-smoke.ts`、`tests/e2e/fixtures/javdb-list.html`、`tests/e2e/fixtures/javdb-home.html`（快捷键端到端断言、分页夹具与首页 home 边界夹具）
- `src/plugins/setting/MODULE.md`（文件清单/规模/测试）
- `AGENTS.md`、`docs/plugin-catalog.md`、`docs/README.md`、`CHANGELOG.md`、`vite.config.ts`、`package.json`

## 4. 执行验证记录

### 执行环境

- Windows，仓库 `D:/monkey-jhs-disassemble`，Bun
- 构建：`bun run build`（`tsc -b && vite build`）
- 浏览器端到端：`bun run verify:userscript:e2e`（独立 profile headless Chrome，仿真 JavDB 夹具，离线 @require）

### 验证命令与实际输出

1. `bunx tsc -b` —— 通过（无输出，exit 0）
2. `bun run lint` —— 通过（`eslint src/`，无告警）
3. `bun run lint:css` —— 通过（`stylelint "src/styles/**/*.css"`）
4. `bun run test` —— `Test Files 101 passed`，`Tests 1112 passed`（新增 `shortcut-panel-state` 12 例、`shortcut-panel-render` 4 例、`shortcut-target` 5 例、`setting-dialog-render` 3 例，原有 11 例键位解析保留）
5. `bun run verify:userscript:e2e` —— PASS（8 个页面 / 85 项（快捷键相关 76 + 设置页 9）；含 1600px 宽屏与 800px 窄屏两态），其中快捷键相关：
   - `快捷键 ArrowRight 触发下一页` —— 实际=1
   - `无上一页链接时 ArrowLeft 不拦截` —— dispatchEvent=true
   - `快捷键 Ctrl+A 触发全选` —— 实际=1
   - `快捷键 Ctrl+A 阻止浏览器默认全选` —— dispatchEvent=false
   - `浮条未出现时 Alt+Q 不拦截` —— dispatchEvent=true
   - `批量浮条 Alt+Q 触发收藏` —— 实际=1
   - `批量浮条 Alt+Q 阻止浏览器默认` —— dispatchEvent=false
   - `批量浮条 Ctrl+3 触发三星` —— 实际=1
   - `批量浮条 Ctrl+3 阻止浏览器默认` —— dispatchEvent=false
   - `首页 Ctrl+A 触发全选` —— 实际=1（`isListPage=false`，侧栏由 `pageTypes` 的 `home` 分支创建）
   - `快捷键 Alt+S 打开设置`
   - `快捷键管理页动作行` —— 实际=20
   - `快捷键分组结构` —— 实际=4
   - `评分矩阵保留 5 个录制框`
   - `快捷键摘要显示总数` —— `20 项 · 0 项已改 · 无冲突`
   - `范围筛选：详情隐藏列表组`
   - `总开关关闭时列表降权` / `总开关恢复后取消降权`
   - `面板切换后为 flex 布局` —— display=flex
   - `评分矩阵键帽渲染` —— keycaps=Ctrl+3
   - `主体可纵向滚动` —— scrollH=2359 clientH=248
   - `滚动到底部可到达最后一组`
   - `窄容器行布局切为单列` —— columns=461.297px
   - `键位槽宽度充足` —— w=461
   - `面板无横向溢出`
   - `宽屏行布局三列` —— columns=343px 230px 28px
   - `宽屏键位槽在 170–230px 区间` —— w=230
   - `宽屏面板无横向溢出`
   - `快捷键输入框可点击（非禁用外观）` —— cursor=pointer bg=rgb(255, 255, 255)
   - `快捷键录制改键` —— 实际=Alt+J
   - `键帽渲染为独立键帽` —— keycaps=Alt+J
   - `录制 Esc 只取消录制` —— panel=true value=Alt+J
   - `冲突条点名「已看」` —— `Alt+W → 「收藏（想看）」与「已看」`
   - `冲突键位槽标红`
   - `自动修复分配未占用键位` —— 实际=Alt+Shift+A
   - `自动修复后摘要无冲突`
   - `无冲突时修复按钮禁用`
   - `恢复默认后冲突消失` / `恢复默认后摘要回到未修改`
   - `清除后进入未设置态且清除禁用`
   - `总开关切换后清除禁用态保持`
   - `双击前已选中` / `单击 Esc 不清空选择` / `双击 Esc 清空选择`
   - `勾选控件已聚焦` / `勾选聚焦时 Ctrl+A 仍全选`
   - `弹层打开时 Esc 优先关层且不清空`
   - `非录制态 Esc 关闭设置弹层`
   - `未绑定按键放行到文档层` —— count=1
   - `已绑定快捷键不传到文档层` —— count=0
   - `快捷键 Alt+Q 触发收藏按钮` —— 实际=1
   - `详情页 Alt+2 触发两星` —— 实际=1
   - `详情页 Alt+2 阻止浏览器默认` —— dispatchEvent=false
6. `bun run check:structure` / `check:arch` / `check:alias` / `check:selectors` / `check:docs` / `check:version` —— 全部 OK（`check-doc-catalog: 45 plugins / 92 core files`）
7. `bun run build` —— 产物 `dist/monkey-jhs-disassemble.user.js` 生成成功

### 验证结论

- 快捷键分发、管理页渲染、录制改键、关闭弹层后的详情页动作、列表页翻页均按预期工作；
- 方案 B 布局在两态实测：800px 视口下内容区单列、槽宽 461px；1600px 下三列（343/230/28），两态均无横向溢出，主体可纵向滚动且能到达最后一组；
- 面板切换后为 `display:flex`（已修复 jQuery `.show()` 把 display 设为 block 导致内容裁剪/不可滚动）；
- 评分矩阵 5 个录制框的键帽、未设置/冲突状态参与统一刷新（已修复只遍历 `.shortcut-row` 遗漏 `.shortcut-rating-cell`）；
- 键位框非禁用外观（手型指针、白底）由浏览器计算样式断言确认；
- 录制态 Esc 已由全局 ESC 门闩显式让路，只取消录制、不关闭设置弹层（端到端断言覆盖）；
- 设置保存路径静态确认（`saveForm` → 保存 → `refreshConfig`），并由端到端「打开设置/改键」覆盖渲染与录制链路；
- 原方向键翻页行为保持（默认键位不变），且不再与分发器双重触发。

### 已知限制

- 快捷键仅注册在 JavDB 站点；MissAV 页面不提供（动作依赖 JavDB DOM）。
- ESC 不可绑定为快捷键：它保留给弹层逐级关闭与查看器退出。
- 弹层（`.layui-layer`）打开时页面动作不响应；这是有意行为，避免操作背景页面。
- 浏览器/操作系统级保留组合键无法被页面可靠拦截：Firefox 的 `Alt+1`…`Alt+8` 是切换标签页（因此 `Alt+1`…`Alt+5` 评分可能被浏览器吞）、浏览器扩展命令（`chrome.commands` 等）不进入页面事件流；`Ctrl+A` 为浏览器全选，仅在侧栏存在时被页面接管。被抢占时请在管理页改绑。
- `Tab` 绑定为「评价与清单」：仅在批量浮条存在时拦截焦点导航；浮条未出现时 Tab 正常切换焦点。
- `Ctrl+A` 在列表页/首页侧栏存在时会改为「全选批量卡片」，不再选择页面文本；需要复制文本时先把焦点放到输入框，或临时关闭快捷键。
- 管理页的分组与筛选是静态声明；实际是否响应取决于当前页面按钮/星级/浮条是否存在（缺失或禁用时按键不被拦截），执行时元素缺失仅详情页按钮类动作会给出提示。

## 5. 后续验证建议

1. 真实站点逐项验收默认键：
   - 全局：`Alt+S` / `Alt+O` / `Alt+T`
   - 列表翻页：`ArrowLeft` / `ArrowRight`
   - 批量侧栏：`Alt+R` / `Ctrl+A` / `Ctrl+I` / `Alt+X`
   - 批量浮条（选中后出现）：`Alt+Q` / `Alt+W` / `Alt+B` / `Tab` / `Alt+1`…`Alt+5`
   - 详情页：`Alt+Q` / `Alt+W` / `Alt+B` / `Alt+1`…`Alt+5` / `Alt+L` / `Alt+P`
2. 在管理页把多个动作改为同一键位，确认冲突标红与「仅第一个可用」的实际执行方。
3. 清空某动作键位并保存，确认该动作不再响应；恢复默认后回归。
4. 两个标签页同时打开：在 A 保存改键，确认 B 无需刷新即使用新键位。
5. 打开设置/批量操作弹层时按详情页快捷键，确认不误触背景页面。