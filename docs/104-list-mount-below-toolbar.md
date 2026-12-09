# 104 - 修复导演/片商/番号等列表页筛选框高于 `div.toolbar` 的挂载位置问题

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.10.5
> **影响范围**：`src/platform/site/list-mount.ts`、`tests/filter-shell.test.ts`
> **前置文档**：[`103-filter-chip-uniform-neutral-bg.md`](103-filter-chip-uniform-neutral-bg.md)

## 1. 背景

在 JavDB 导演、片商、番号等列表页中，`body > section > div > div.tabs.is-boxed` 位于 `body > section > div > div.toolbar` 之前。原 `findListMountPoint()` 优先命中 `tabsBoxed` 并插在其后，导致筛选框排在了 `div.toolbar` 上方（演员页与首页因分别命中 `actorTags` 与 `.movie-list` 未受影响）。

## 2. 方案

- 在 `findListMountPoint()` 中读取已注册的 `siteSelector('listToolbar')`（`body > section > div > div.toolbar`）；
- 通过 `compareDocumentPosition` 校验候选挂载点：若候选锚点位于 `toolbar` 之前（或包含 `toolbar` 的顶部插入），自动改挂到位于 `toolbar` 下方的 `.movie-list` 之前（无列表时兜底挂到 `toolbar` 之后）；
- 演员页 `actorTags`、首页 `.movie-list` 以及 `tabsBoxed` 本就位于 `toolbar` 下方的页面保持既有挂载点不变。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/platform/site/list-mount.ts` | 新增 `isAboveOrContains` 与 `ensureBelowToolbar` 位置守卫 |
| `tests/filter-shell.test.ts` | 新增 `findListMountPoint` 单元测试（覆盖 `tabsBoxed` 高于与低于 `toolbar` 两种布局） |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/README.md` | 版本递增至 `2.10.5` 并补索引 |

## 4. 执行验证记录

- **执行环境**：Windows / Bun / Vitest 4.1.10 / TypeScript 6 / Vite 8
- **验证命令与实际输出**：
  - `bun run test tests/filter-shell.test.ts tests/filter-chip-interactions.test.ts`：2 文件 / 15 用例全部通过
  - `bun run lint` & `bun run check:docs` & `bun run check:version` & `bun run build`：全部通过，产物 `@version 2.10.5`
- **验证结论**：通过
- **已知限制**：需在导演/片商/番号实站页面刷新确认挂载顺序。

## 5. 后续验证建议

- 在 JavDB 导演、片商、番号、演员、首页逐一确认 `div.toolbar` 始终位于筛选组件上方。
