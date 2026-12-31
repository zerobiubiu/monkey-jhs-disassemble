# 本地「MissAV 收藏清单」头部分割线改为 JavDB 蓝

> **文档类型**：优化
> **文档状态**：✅ 已执行
> **影响范围**：`styles/car-status-sync/javdb-missav-saved.css`
> **前置文档**：[`40-missav-saved-scheme-a-batch-bridge-concurrency-and-progress.md`](40-missav-saved-scheme-a-batch-bridge-concurrency-and-progress.md)
> **替代文档**：无
> **生效版本**：v2.25.20

## 1. 背景

用户实机查看方案 A 头部后，指定将标题区与工具栏之间的分割线（`.jhs-msl-divider`）从浅灰改为 JavDB 蓝色，与原版清单页 `.tabs` 下方的蓝色分割线保持一致。

## 2. 方案与实施

| 文件 | 改动 |
| :--- | :--- |
| `src/styles/car-status-sync/javdb-missav-saved.css` | `.jhs-msl-divider` 的 `border-top` 从 `var(--jhs-msl-border-bulma)` 改为 `var(--jhs-msl-accent)`（`#3e8ed0`，明暗主题一致） |
| `vite.config.ts`、`package.json`、`CHANGELOG.md` | 递增 patch 版本 `2.25.19 → 2.25.20` |
| `docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md` | 同步文档清单、序号范围与篇数 |

## 3. 执行验证记录

- `bun run build`（`tsc -b && vite build`）：通过，`dist/monkey-jhs-disassemble.user.js` 含 `@version 2.25.20`。
- `bun run lint:css`、`bun run check:version`、`bun run check:docs`、`git diff --check`：均通过（实际输出见最终回复）。
- 未做实机浏览器二次截图复核，单行颜色变量替换，残余风险极低。
