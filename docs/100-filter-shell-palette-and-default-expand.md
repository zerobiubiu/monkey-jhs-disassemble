# 100 - 筛选壳层配色回调原站色板、移除芯片内减号并默认展开

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.10.1
> **影响范围**：`src/platform/site/filter-chips.ts`、`src/platform/site/filter-shell-state.ts`、`src/platform/site/filter-shell.ts`、`src/styles/filter-shell/filter-shell.css`、`tests/filter-shell.test.ts`
> **前置文档**：[`99-filter-shell-redesign.md`](99-filter-shell-redesign.md)

## 1. 背景

v2.10.0 实机验收反馈三项问题：
1. 壳层配色偏冷蓝灰且覆盖了 v2.9.6 既有的来源色芯片，计数灰底椭圆胶囊在页面上显得突兀；
2. 芯片右侧附加的 `−` 排除符号语义不直观且制造视觉干扰；
3. 首次进入希望默认保持展开状态，按需再收起。

## 2. 方案

- **配色回原站**：`filter-shell.css` 撤回对芯片背景/边框的强制覆盖与来源圆点，完整保留 `filter-chip-base.css` 及各栏既有的来源标签色；计数 `.jhs-chip-count` 去掉灰底胶囊改为透明底弱化数字；工具条与摘要条全面回归 JavDB Bulma 中性灰/暗灰与 MissAV Nord 原色板。
- **去掉芯片内 `−` 符号**：从 `filter-chips.ts` 与 `filter-shell.css` 移除 `.jhs-chip-ban`，排除继续由「右键排除」与工具条「点击排除」模式提供。
- **默认展开**：`loadFilterShellExpanded()` 与 `FilterShellOptions.defaultExpanded` 默认值均改为 `true`。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/platform/site/filter-chips.ts` | 移除 `.jhs-chip-ban` 创建与点击分支，保留计数拆分与排除模式 |
| `src/platform/site/filter-shell-state.ts` | `loadFilterShellExpanded()` 默认返回 `true` |
| `src/platform/site/filter-shell.ts` | 新增 `defaultExpanded`（默认 `true`） |
| `src/styles/filter-shell/filter-shell.css` | 回调 Bulma / Nord 色板，移除芯片底色覆盖、灰底计数胶囊与 `.jhs-chip-ban` |
| `tests/filter-shell.test.ts` | 同步默认展开与右键/排除模式断言 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/README.md` | 版本递增至 `2.10.1` 并补索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun / Vitest 4.1.10 / TypeScript 6 / Vite 8
- **验证命令与实际输出**：
  - `bun run test tests/filter-shell.test.ts tests/filter-chip-interactions.test.ts tests/missav-status-filter-ui.test.ts tests/site-tag-filter.test.ts tests/javdb-missav-saved.test.ts`：5 文件 / 49 用例全部通过
  - `bun run lint` & `bun run lint:css`：0 errors / 0 warnings
  - `bun run check:docs` & `bun run check:version` & `bun run build`：全部通过，产物 `@version 2.10.1`
- **验证结论**：通过
- **已知限制**：需在实站/沙盒刷新确认实际观感。

## 5. 后续验证建议

- 若此前在浏览器点过展开/收起按钮，本地存储可能已写入旧偏好，重新点击一次「展开全部」或清空 `jhs_filter_shell_expanded_v1` 即可回到默认展开。
