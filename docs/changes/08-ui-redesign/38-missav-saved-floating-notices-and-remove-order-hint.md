# 移除旧版快照顺序提示条，暂停/限流通知改为悬浮栈以消除布局抖动

> **文档类型**：优化 / 修复
> **文档状态**：✅ 已执行
> **影响范围**：`components/car-status-sync/missav-saved-list.tsx`、`plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts`、`styles/car-status-sync/javdb-missav-saved.css`
> **前置文档**：[`29-missav-saved-header-ui-redesign.md`](29-missav-saved-header-ui-redesign.md)、[`30-missav-saved-no-pacing-banner-flash.md`](30-missav-saved-no-pacing-banner-flash.md)、[`37-missav-saved-fixed-minute-window.md`](37-missav-saved-fixed-minute-window.md)
> **替代文档**：无
> **生效版本**：v2.25.17

## 1. 背景

用户反馈两项界面问题：

1. 「跨站镜像为旧版格式，尚未记录收藏页顺序（暂按番号排序）；到 MissAV 执行一次全量同步即可恢复收藏页顺序。」无需常驻显示，希望直接移除；
2. 头部内嵌的「已自动暂停查询：……」与「限流保护：……」通知条位于文档流中，动态出现/消失时会改变 `<header>` 高度并顶动下方筛选栏与瀑布流（CLS 布局抖动）。

## 2. 方案

- **移除旧版顺序提示**：删除 `!hasOrderMetadata && totalCars > 0` 的 `.jhs-msl-notice.is-neutral` 分支与对应死样式；保留 `!hasSnapshot` 空态引导（仅未同步过任何数据时展示，运行期不闪烁）。
- **悬浮通知栈（零布局抖动）**：
  - 将 `blockedReason`（`role="alert"`）与 `cooldownMessage`（`role="status" aria-live="polite"`）移出 `<header className="jhs-msl-header">`，渲染到兄弟容器 `.jhs-msl-toast-dock`；
  - 定位为 `position: fixed; left: 20px; bottom: 20px; z-index: var(--jhs-z-page)`（窄屏 `left/right/bottom: 12px`），避开右下角 `#jhs-back-to-top`、`logger` 按钮及底部居中 `.jhs-lp-batch-layer`；
  - 容器 `pointer-events: none`，单条卡片 `pointer-events: auto`，不透明亮/暗色背景确保覆盖在封面图上方时仍具备清晰对比度；
  - 为暂停警示卡新增关闭按钮（`data-jhs-msl-action="dismiss-blocked"`），通过 `dismissedBlockedReason` 仅隐藏当前浮窗、不清除 `blockedReason`，头部「继续补查」按钮继续保留；重新触发「继续补查」/「重试未命中」/ 单卡重试后重置，复现同类暂停可再次弹出。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/components/car-status-sync/missav-saved-list.tsx` | 移除旧版顺序提示；新增 `blockedNoticeDismissed` 属性；用 React Fragment 在 `<header>` 外输出 `.jhs-msl-toast-dock` 与可关闭警告卡片 |
| `src/plugins/car-status-sync/javdb-saved/missav-saved-list-page.ts` | 新增 `dismissedBlockedReason` 与 `dismiss-blocked` 点击处理，在重试/继续入口重置该状态 |
| `src/styles/car-status-sync/javdb-missav-saved.css` | 抽取亮/暗色变量至 `.jhs-msl-header, .jhs-msl-toast-dock`；改用不透明暗色提示背景；新增 `.jhs-msl-toast*` 与窄屏适配；移除 `.jhs-msl-notice.is-neutral` |
| `tests/missav-saved-list.test.ts` | 断言旧版顺序提示不再输出；新增悬浮栈分离渲染、关闭浮窗保留「继续补查」及重查复现再弹出测试 |
| `vite.config.ts`、`package.json`、`CHANGELOG.md` | 递增 patch 版本 `2.25.16 → 2.25.17` |
| `docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md` | 同步文档清单、序号范围与篇数 |

## 4. 执行验证记录

### 执行环境
Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1` / `eslint` / `stylelint`

### 验证命令
```bash
bun run build
bun run lint
bun run lint:css
bunx vitest run tests/missav-saved-list.test.ts
bun run check:structure
bun run check:arch
bun run check:alias
bun run check:version
bun run check:docs
```

### 实际输出
- `bun run build`（`tsc -b && vite build`）：通过，`dist/monkey-jhs-disassemble.user.js` 含 `@version 2.25.17`。
- `bun run lint`、`bun run lint:css`：均通过，无错误。
- `bunx vitest run tests/missav-saved-list.test.ts`：1 文件 / 34 用例全部通过。
- `bun run check:structure`：`OK (510 files, 100 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)`。
- `bun run check:arch`：`OK (589 modules, 510 source files; 跨域边 27 条 / 15 对全部登记; 存量违规 0 条均在基线内)`。
- `bun run check:alias`：`OK (8 个架构别名在 tsconfig.app.json / vite.config.ts / vitest.config.ts 三处一致)`。
- `bun run check:version` 与 `bun run check:docs`：在版本与文档同步后复验通过（具体输出见最终回复）。

### 验证结论与已知限制
- 已通过类型检查、生产构建、ESLint、Stylelint、34 条定向单测及结构/架构/别名/版本/文档门禁。
- 未在真实浏览器中目测不同视口宽度与亮/暗主题下的浮窗叠层效果（尤其是宽屏同时打开底部居中批量操作栏时的间距）；已通过 DOM 结构与 CSS 规范静态校验确认脱离文档流与不透明配色令牌，建议刷新脚本后实机核对一次。
