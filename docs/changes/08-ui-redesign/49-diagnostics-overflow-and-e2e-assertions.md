# 修复诊断面板横向溢出并对齐 E2E 旧断言

> 版本：`v2.25.28` ｜ 日期：`2027-01-01` ｜ 类型：修复 / 测试维护

## 背景

1. **诊断面板横向微溢出**：`v2.25.27` 全量 13 面板审查时发现 `#diagnostics-panel` 出现 `scrollWidth: 759 > clientWidth: 734`（超出 `25px`）。根因为九列明细表 `.jhs-diag-table` 未包裹横向滚动容器，而 `.jhs-settings-shell .jhs-setting-section-body` 为 `overflow: visible`，导致表格最小内容宽撑破 `#diagnostics-content` 与 `.jhs-setting-section`；`layer.open` 的 `600px` 弹窗共享同一组件同样受影响。
2. **E2E 冒烟 4 条旧断言**：`tests/e2e/run-userscript-smoke.ts` 中 `javdb-detail` 仍校验 `471ae22` 改版前的旧布局（`.jhs-setting-section` 边框卡片、`.setting-item` 的 `grid-template-columns` 单/双列、可见白底 `.shortcut-input`）。

## 改动

1. **`src/platform/ui/diagnostics/diagnostics-table.tsx`**：在 `<table className="jhs-diag-table">` 外包裹内联样式 `<div style={{ width: '100%', maxWidth: '100%', overflowX: 'auto' }}>`（沿用组件“样式全部内联、不依赖加载时序”的约定），使宽表格在容器内独立横向滚动。
2. **`tests/diagnostics-table.test.ts`**：新增单测锁住 `.jhs-diag-table` 外层 `overflow-x: auto` 包裹容器。
3. **`tests/e2e/run-userscript-smoke.ts`**：
   - `面板分区为卡片`：改为校验 `.jhs-setting-section` 透明外框（`borderTopWidth: 0px`）与 `.jhs-setting-section-body` 卡片（`borderTopWidth: 1px`、`borderTopLeftRadius: 10px`、`backgroundColor: rgb(255, 255, 255)`）。
   - `窄容器表单切单列` / `宽屏表单两列`：改为校验 `.setting-item` 的 Flex 布局（窄容器 `display: flex; flexDirection: column`，宽屏 `display: flex; flexDirection: row; justifyContent: space-between`）。
   - `快捷键输入框可点击（非禁用外观）`：改为校验透明点击层 `.shortcut-input`（`cursor: pointer; opacity: 0`）与可见键位槽 `[data-shortcut-slot="detail-fav"]`（`backgroundColor: rgb(248, 250, 252); borderTopWidth: 1px`）。
   - 新增 `诊断面板无横向溢出`（窄屏）与 `宽屏诊断面板无横向溢出` 两条断言。

## 验证

- `bun run build`（双产物）与 `vitest run tests/diagnostics-table.test.ts`（3/3）通过。
- `bun run verify:userscript:e2e`：**PASS（8 个页面 / 93 项断言）**，窄屏诊断面板 `scroll=468 client=468`、宽屏诊断面板 `scroll=734 client=734`。
