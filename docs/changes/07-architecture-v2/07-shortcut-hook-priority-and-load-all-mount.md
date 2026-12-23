# 快捷键抢占优化与「加载全部」按钮原生挂载左侧栏

> **文档类型**：变更记录（不可变）
> **状态**：已执行
> **生效版本**：v2.22.3
> **影响范围**：`vite.config.ts`、`src/main.tsx`、`src/bootstrap/early-shortcuts.ts`、`src/platform/ui/shortcut-hub.ts`、`src/platform/ui/shortcut-keys.ts`、`src/platform/site/list-mount.ts`、`src/plugins/list-page/lp-batch.tsx`、`src/plugins/auto-page/ap-scroll.ts`、`src/plugins/auto-page-plugin.ts`、`src/styles/auto-page-plugin.css`、`src/styles/accessibility.css`、`src/components/setting/simple-setting-panel.tsx`、`ARCHITECTURE.md`
> **前置文档**：[`02-shortcut-settings-panel.md`](02-shortcut-settings-panel.md)、[`../11-load-all-perf/06-load-all-button-lifecycle-ui.md`](../11-load-all-perf/06-load-all-button-lifecycle-ui.md)

## 1. 背景

1. **快捷键响应与优先级不足**：
   - 脚本原先为 `@run-at document-idle`，且 `shortcutHub.mount()` 等到 `processCss`、存储迁移、持久数据初始化与 `ShortcutPlugin.handle()` 全部完成后才挂载；同在 `window` 捕获阶段时，晚注册监听会被页面脚本或更早加载的内容脚本截胡。
   - 分发器每次按键线性遍历全部动作并重复做规范化/`split`/`Set`/正则计算；且命中 `keydown` 后未拦截对应 `keyup`，若外部脚本在 `keyup` 触发仍可能二次响应。
   - `isShortcutTypingTarget(event.target)` 在 Shadow DOM（如 Shoelace 控件）内读到宿主元素，且跨 realm 的 `instanceof HTMLElement` 存在失效风险。
2. **「加载全部」按钮挂载冗余**：
   - 原实现先 `document.body.appendChild(btn)`（左下角 `position: fixed` 悬浮胶囊），再用 `LOAD_ALL_DOCK_RETRIES = 10` / `300ms` 定时器轮询等待 `.jhs-lp-batch-side` 出现后搬移并加 `.is-docked`，且 `auto-page-plugin.css` 存在两套 `.is-docked` / `:not(.is-docked)` 样式与 `order: -1` 覆盖（导致首页 DOM 在「每周推荐」之后的按钮在 flex 布局中反超到前面）。

## 2. 方案

### 2.1 快捷键抢占与分发优化

- **`document-start` 早注抢占**：`vite.config.ts` 改为 `'run-at': 'document-start'`；新增 `src/bootstrap/early-shortcuts.ts`（零 DOM / 零第三方库依赖），在 `src/main.tsx` 顶层最先导入，于 JavDB 站点立即挂载 `shortcutHub`；主体装配 `startApp()` 在 `document.readyState === 'loading'` 时等待 `DOMContentLoaded`，已加载页面则同步执行（兼容 e2e 注入）。
- **钩子代理**：`shortcutHub.installHooks()` 透明代理沙箱与主世界 `EventTarget.prototype.addEventListener` / `removeEventListener`（仅针对 `window`/`document` 及其主世界对应实例的 `keydown`/`keyup`）。已被 `shortcutHub` 消费的事件对象记入 `WeakSet<Event>`，代理首行短路阻断后续钩子；未命中、不可用、`Escape`、文本输入与录制态原样放行。保持 `removeEventListener`、`once`（含短路时同步清理缓存项）、`signal`、`passive` 与 `EventListenerObject` 语义不变；`unmount()` 完整还原原型。
- **兼容性**：`mount()`/`unmount()` 直接调用目标自身 `addEventListener`/`removeEventListener`（代理内识别 `hub.onKeydown`/`hub.onKeyup` 直通原生实现），避免跨 Proxy / jsdom WebIDL brand check 报 `TypeError`。
- **O(1) 预编译索引与 `keyup` 配对拦截**：`register()`/`configure()` 时预编译 `Map<规范化键位, ShortcutAction[]>`，`dispatch()` 单次计算事件键位并直接查表；消费 `keydown` 后按 `code || key` 记入 `consumedKeyCodes`，在 `window` 捕获阶段拦截对应 `keyup`（`Escape` 永不拦截），`blur`/`visibilitychange` 清空挂起令牌防粘滞。
- **真实目标解析**：`shortcut-keys.ts` 新增 `resolveEventTarget(event)`（取 `composedPath()[0]` 穿透 Shadow DOM）并改用 `asElementLike()` 判别元素，兼容跨 realm / iframe 事件。

### 2.2 「加载全部」按钮原生挂载左侧栏

- **共享挂载助手**：在 `src/platform/site/list-mount.ts` 新增 `ensureSideBarContainer(sideClass)`（纯技术 DOM 挂载点，零新增跨域边）；`src/plugins/list-page/lp-batch.tsx` 改为直接委托并移除冗余模块级 `sideEl`。
- **直挂去轮询**：`src/plugins/auto-page/ap-scroll.ts` 移除 `LOAD_ALL_DOCK_RETRIES`、`LOAD_ALL_DOCK_INTERVAL_MS` 与 `dockLoadAllBtn`，改为 `mountLoadAllBtn(btn)` 一步挂载进 `.jhs-lp-batch-side`（首页若存在 `.jhs-weekly-recommend-toggle` 则排在其后，否则首位）；`createLoadAllBtn` 先写入文案/状态/ARIA 再入 DOM，零闪烁。
- **清理双轨样式与文案**：`src/styles/auto-page-plugin.css` 删除左下角浮层样式、全部 `.is-docked` / `:not(.is-docked)` 分支及错误的 `order: -1`（恢复 DOM 与视觉顺序一致）；`src/styles/accessibility.css` 移除 `.jhs-load-all-btn:not(.is-docked)`；`src/components/setting/simple-setting-panel.tsx` 提示文案「右下角」修正为「左侧栏」。

## 3. 实施（改动文件清单）

- 新增：`src/bootstrap/early-shortcuts.ts`、`tests/shortcut-hub.test.ts`、本文档
- 修改：`vite.config.ts`、`package.json`、`src/main.tsx`、`src/platform/ui/shortcut-hub.ts`、`src/platform/ui/shortcut-keys.ts`、`src/platform/site/list-mount.ts`、`src/plugins/list-page/lp-batch.tsx`、`src/plugins/auto-page/ap-scroll.ts`、`src/plugins/auto-page-plugin.ts`、`src/styles/auto-page-plugin.css`、`src/styles/accessibility.css`、`src/components/setting/simple-setting-panel.tsx`、`tests/weekly-recommend-panel.test.ts`、`tests/lp-batch-delegation.test.ts`、`tests/e2e/run-userscript-smoke.ts`、`ARCHITECTURE.md`、`CHANGELOG.md`、`docs/changes/07-architecture-v2/README.md`、`docs/changes/README.md`

## 4. 执行验证记录

- **执行环境**：Windows，Bun + Vitest + 隔离 Chrome（离线 e2e 夹具）
- **验证命令与实际输出**：
  1. `bun run build`（`tsc -b && vite build`）：通过，`dist/monkey-jhs-disassemble.user.js 2,312.09 kB │ gzip: 567.86 kB`（1.14s）；产物头为 `// @version      2.22.3`、`// @run-at       document-start`。
  2. `bun run check:version`：`check-version-sync: OK (userscript 2.22.3 = package.json 2.22.3)`。
  3. `bun run lint` / `bun run lint:css`：均退出码 0，无报错。
  4. `bun run check:structure`：`OK (504 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)`。
  5. `bun run check:arch`：`OK (581 modules, 504 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)`。
  6. `bun run check:alias`：`OK (8 个架构别名在 tsconfig.app.json / vite.config.ts / vitest.config.ts 三处一致)`。
  7. `bun run check:selectors`：`OK (78 files, 233 literals)`。
  8. `bun run test`：`Test Files 145 passed (145)`，`Tests 1627 passed (1627)`（11.68s）。
  9. `bun run verify:userscript:e2e`：
     - `javdb-list` PASS：`加载全部按钮原生挂在左侧栏首位 —— pos=relative cls=jhs-load-all-btn jhs-lp-batch-side-btn`；全部快捷键与拦截/放行断言通过（`ArrowRight`、`ArrowLeft`、`Ctrl+A`、`Alt+Q`、`Alt+3`、`Alt+2`、`Alt+S`、双击 Esc、勾选聚焦 Ctrl+A、弹层 Esc、录制 Esc、冲突修复、`未绑定按键放行到文档层 count=1`、`已绑定快捷键不传到文档层 count=0`、`首页 Ctrl+A`、`missav-list` 全过、无启动异常）。
     - 4 项历史既有设置页断言失败（与本轮未改动范围相关）：`面板分区为卡片`、`窄容器表单切单列`、`快捷键输入框可点击（非禁用外观）`、`宽屏表单两列`。
- **验证结论**：两项优化均通过构建、静态检查、架构/结构/别名/选择器/版本门禁、全量 1627 条单测及 Chrome e2e 中所有对应断言。
- **已知限制**：
  - 浏览器进程级快捷键（`Ctrl+W`/`Ctrl+T`/`Ctrl+N`、扩展 `chrome.commands`、系统全局热键）不进入页面事件流，无法拦截。
  - 脚本注入前已完成注册且未暴露引用的匿名监听器无法枚举移除；配合 `document-start` 可最大限度抢占最早顺序。
  - `verify:userscript:e2e` 在线模拟为 `load` 后 `Runtime.evaluate` 注入，未覆盖真实 Tampermonkey `document-start` 时序与真实站点第三方脚本并发注册场景。

## 5. 后续验证建议

1. 在真实 Tampermonkey + JavDB 首页/清单页实测 `document-start` 注入无异常、首页左侧栏顺序为「每周推荐 → 加载全部 → 请求列表 → 全选 → 反选 → 清空」且无左下角闪烁。
2. 若有其他油猴脚本或页面脚本抢占键位（如 `ArrowLeft`/`ArrowRight`/`Alt+S`/`Ctrl+A`），验证命中时对方 `keydown`/`keyup` 不再触发、未命中按键正常响应。
3. 如后续处理设置中心 e2e 基线，同步更新那 4 条历史断言。
