# MissAV 视频流折叠组聚合显示 MissAV 收藏状态

> **文档类型**：变更记录 / UI 优化
> **文档状态**：✅ 已执行
> **影响范围**：`missav-card-group`（计划纯函数、插件生命周期、组件、样式与测试）
> **前置文档**：[`01-cross-site-missav-saved-score-and-group.md`](../08-ui-redesign/01-cross-site-missav-saved-score-and-group.md)、[`missav-card-group.md`](../../modules/missav-card-group.md)
> **替代文档**：无
> **生效版本**：v2.22.1

## 1. 背景

MissAV 列表页同番号多版本折叠后，若已收藏的是被折叠的次版本而非暴露主卡，折叠态主卡底部只显示 `—`（或仅清单标签），用户看不出该组里其实已有 MissAV 收藏；若组内多个版本同时已收藏，也无法从折叠态感知数量。

## 2. 方案

在 `missav-card-group` 域内独立实现折叠态收藏聚合展示（零跨域依赖，不改动 `car-status-sync/` 与 `arch/boundary-whitelist.json`）：

1. **展示规则**（仅折叠态生效；组内仅统计未被筛选隐藏的可用卡片）：
   - 组内 0 收藏：不显示收藏标签，保持原生 `—` / 清单。
   - 仅暴露主卡已收藏（`totalSaved === 1 && leadSaved`）：沿用主卡原生实心 `♥ MissAV`，不额外注入节点。
   - 仅折叠成员已收藏（`totalSaved === 1 && !leadSaved`）：渲染虚线模式 `♥ MissAV`（虚线边框 + 近透明底 + 空心心形，不显示 `×1`）。
   - 多个版本已收藏（`totalSaved >= 2`）：在 `MissAV` 右侧以竖线分隔展示 `×2` / `×3`（`tabular-nums`）；不含暴露主卡时同样叠加虚线模式。
   - 展开单组、全局展开或插件销毁时：移除全部 `.jhs-missav-group-saved-badge`，各卡片自动还原自身原生状态与 `—` 占位。
2. **不污染筛选事实与零残留还原**：
   - 不改写主卡 `meta.dataset.missavSaved`，保证 `missav-status-filter` 的「MissAV: 已收藏 / 未收藏」筛选仍按真实卡片判定（筛选仅保留已收藏卡片时，原折叠成员会自动成为可见单卡并显示实心徽标）。
   - 不改动原生 `.jhs-missav-saved-badge` 与 `.jhs-missav-vlt-empty` 节点内容，仅通过 CSS `:has(> .jhs-missav-group-saved-badge)` 在聚合徽标存在时隐藏主卡原有徽标与纯空态 `—`，移除聚合徽标即完整还原。
   - 若主卡同时带有真实 JavDB 归属清单标签（`.jhs-missav-vlt-tag`），清单条保持显示，与聚合收藏徽标同行对齐（高度维持 22px）。
3. **备选方案与否决理由**：
   - 直接改写主卡原生 `.jhs-missav-saved-badge` 文本与 `data-missav-saved`：会污染收藏筛选计数且易在展开/重算时残留状态，否决。
   - 跨领域修改 `car-status-sync/missav-card-meta.ts`：会增加不必要的跨域依赖并触碰 `boundary-whitelist.json`，否决。
4. **复用与视觉一致性**：
   - 徽标复用 `.jhs-missav-saved-badge` 尺寸、圆角（`50rem`）、字号（11px）与玫瑰色语义（`#f14668` / `#fecaca`），心形路径与 `missav-card-meta.ts` 同源；虚线模式以「虚线边框 + 近透明底 + 空心心形」三重区分。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/plugins/missav-card-group/missav-card-group-plan.ts` | 新增 `MissavGroupSavedSummary`、`isMissavCardSaved` 与 `summarizeGroupSaved` 纯函数（计算总数、虚线态、`×N` 后缀、悬停说明与读屏标签） |
| `src/components/missav-card-group/missav-card-group.tsx` | 新增 `SavedHeartIcon`（实心/空心）、`MissavGroupSavedBadge` 与 `missavGroupSavedBadgeHtml` |
| `src/styles/missav-card-group/missav-card-group.css` | 新增 `:has()` 原生徽标/空态隐去规则、`.jhs-missav-group-saved-count` 计数分隔与 `.is-dashed` 虚线模式样式 |
| `src/plugins/missav-card-group/missav-card-group-plugin.ts` | 将 `.jhs-missav-group-saved-badge` 纳入 `SELF_UI_SEL` 与 `removeGroupArtifacts`；在 `foldPlan` 中调用 `renderGroupSavedBadge` |
| `tests/missav-card-group.test.ts` | 新增纯函数、虚线态、实心 `×2`/`×3`、虚线 `×2`、展开还原、筛选联动、异步 `data-missav-saved` 更新、全局展开与 CSS 规则断言 |
| `docs/modules/missav-card-group.md` | 同步域职责说明 |
| `vite.config.ts` / `package.json` / `CHANGELOG.md` | 递增版本至 `v2.22.1` 并补齐更新日志 |

## 4. 执行验证记录

### 执行环境
- OS：Windows（pwsh）
- 工具链：Bun、Vite 8.2.1、TypeScript 6、ESLint 10、Stylelint 17、Vitest 4.1.10、Chrome DevTools MCP（`dev-sandbox` 离线仿真站点）

### 验证命令
```powershell
bun run build && bun run lint && bun run lint:css && bun run test && bun run check:structure && bun run check:arch && bun run check:alias
```
（版本递增后另执行 `bun run build && bun run check:version && bun run check:docs` 与产物 `@version` 校验。）

### 实际输出
- `tsc -b && vite build`：通过（652 modules，`dist/monkey-jhs-disassemble.user.js` 2,299.17 kB；仅既有 `layui-layer/layer.css` IE hack 警告）。
- `eslint src/`：通过（exit 0）。
- `stylelint "src/styles/**/*.css"`：通过（exit 0）。
- `vitest run`：`Test Files 144 passed (144)`，`Tests 1619 passed (1619)`（耗时 12.05s）。
- `check:structure`：`OK (503 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)`。
- `check:arch`：`OK (580 modules, 503 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)`。
- `check:alias`：`OK (8 个架构别名在 tsconfig.app.json / vite.config.ts / vitest.config.ts 三处一致)`。
- `dev-sandbox` 真实浏览器验证（`http://missav.ws.localhost:4199/dm247/cn`，写入 `MissAV-CarStatus` IndexedDB `missav_saved` 并派发 `jhs-missav-saved-local-sync` 走完整生产链路）：
  - `demo-001`（主卡未收藏 + 1 折叠收藏）：`1px dashed rgba(241, 70, 104, 0.68)`、`rgba(241, 70, 104, 0.06)`、空心心形、`MissAV`，原生空态 `—` 已隐藏，行高 `22px`；
  - `demo-901`（主卡未收藏 + 2 折叠收藏 + 清单示例）：虚线 `MissAV | ×2` 与 `清单示例` 同行并排，行高 `22px`；
  - `demo-902`（主卡 + 1 折叠收藏）：实心 `MissAV | ×2`，原生徽标已隐藏，行高 `22px`；
  - `demo-903`（主卡 + 2 折叠收藏）：实心 `MissAV | ×3`，原生徽标已隐藏，行高 `22px`；
  - `demo-904`（仅主卡收藏）：无聚合徽标，保留原生实心 `MissAV`，行高 `22px`；
  - 展开 `demo-001` 与 `demo-901` 后：聚合徽标全部移除，主卡还原 `—` / 仅清单，各自已收藏成员显示原生实心 `MissAV`。

### 验证结论与已知限制
- 自动化构建、静态检查、全量单测、结构/架构/别名门禁及离线仿真站点真实浏览器折叠/展开截图均通过。
- 已知限制：未使用真实 MissAV 站点账号页面做人工验收（仅使用 `dev-sandbox` 离线夹具与真实 IDB 链路）；计数文案采用排版乘号 `×2` / `×3`（而非 ASCII `X2` / `X3`）。

## 5. 后续验证建议
- 在真实 MissAV 列表页确认窄屏 2 列与宽屏 4 列下，带多清单标签的卡片同时出现 `MissAV | ×2` 时横向滚动条渐隐正常。
