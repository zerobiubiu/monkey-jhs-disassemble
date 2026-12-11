# 144 加载大量卡片后卡顿：移除每卡 backdrop-filter

> **文档类型**：变更记录 / 性能修复
> **状态**：已执行
> **生效版本**：v2.18.1（未提交）
> **影响范围**：列表卡片批量勾选框、滚动/鼠标悬停性能

## 背景

用户反馈加载全部后仍「极度卡顿、鼠标都不流畅」。在 512 张卡片的沙箱页做 CDP trace 后，瓶颈不在脚本过滤，也不在 DOM 数量本身，而在每张卡的批量勾选框：

```css
.movie-list .item .jhs-lp-batch-item {
    background-color: rgb(15 23 42 / 34%);
    backdrop-filter: blur(4px);
}
```

500 张卡 = 500 个带 `backdrop-filter` 的元素 = 500 个合成层。滚动时 Chrome 反复 `Layerize`，鼠标移动也会触发大量合成/重绘。

## 证据

512 张卡（12,515 DOM 节点、512 个勾选框、无总数进度/翻译干扰）：

| 指标 | 修复前 | 修复后 |
|---|---:|---:|
| `Layerize`（8 次滚动累计） | **253 ms** | **9.5 ms** |
| 滚动帧间隔 p95 | 31.1 ms | **12.4 ms** |
| 滚动帧 >16.7 ms | 66 / 280 | **0 / 110** |
| 滚动最大帧间隔 | 50 ms | **12.6 ms** |
| hover 帧 p95（修复后） | — | 12.6 ms |
| hover 帧 >50 ms | — | 0 |

修复前 Layerize 占 trace 绝对主导；修复后 Paint 10.4ms / Layerize 9.5ms，滚动不再掉帧。

## 修正

- 移除 `.jhs-lp-batch-item` 的 `backdrop-filter: blur(4px)`。
- 背景从 34% 提高到 44% 的半透明深色，保持勾选框在封面上的可见性。
- 不改勾选逻辑、热区、批量操作或其它毛玻璃（单例浮层/Toast 不受影响）。

## 实施

| 文件 | 改动 |
|------|------|
| `src/styles/list-page/lp-card.css` | 删除每卡 `backdrop-filter`，加深半透明底并记录原因 |

## 验证

| 命令 / 测量 | 结果 |
|---|---|
| `bunx tsc -b` | 通过 |
| `bun run lint` / `lint:css` | 0 errors |
| `bun run test` | 136 文件 / 1465 用例通过 |
| `bun run build` | 637 modules，2,153.27 kB / gzip 532.82 kB |
| `check:version` | 通过（userscript 2.18.1 = package.json 2.18.1） |
| `check:arch` / `check:structure` / `check:docs` | 通过 |
| `check:selectors` | 仍仅既有漂移（`list-mount.ts` / `lp-batch.tsx` / `lp-dom.ts`） |

浏览器实测（dev-sandbox，512 卡）：
- 勾选框仍可见（深色半透明 + 白色描边），无功能变化；
- 滚动 p95 从 31.1 ms 降到 12.4 ms，>16.7ms 帧为 0；
- hover 帧 p95 12.6 ms，无 >50ms 帧。

## 后续验证建议

1. 真实 500 部清单（非沙箱 SVG 封面）复测滚动/鼠标悬停；真实封面解码可能仍带来帧成本，但不应再出现 Layerize 主导。
2. 若仍有卡顿，下一批候选是卡片 hover 的 `:has`/`drop-shadow`、状态标签与预加载徽标；本次未改这些视觉，以免无证据扩大范围。
3. 暗色/移动端确认勾选框在亮/暗封面上可见；本次只改背景透明度，不涉及布局。

## 已知限制

- 沙箱用克隆卡片与 SVG 封面，不能完全代表真实 500 部照片列表；真实站点仍需用户体感确认。
- 勾选框失去毛玻璃质感，换取 500 卡滚动/鼠标流畅；这是一次有意的视觉取舍。

## 已评估但未改动

- **封面 `will-change: transform, filter` / 默认透明 `drop-shadow`**：A/B 移除后 Layerize 仅 51ms → 42ms（同一轮 trace），滚动帧无额外收益；实际构建只移除 backdrop-filter 后 Layerize 已降到 9.5ms。保留 hover 动画所需提示，不做无证据改动。
- **`ListReadingStatusPlugin` 的 body observer**：`processAllItems` 只走 `/users/lists` 的 `#lists > li`；加载全部所在的 `/lists/{id}` 详情页走 `ensureHeaderWidgets`，不遍历 500 张卡。未单独关闭 LRS 做 A/B，不能宣称已完全排除：在本轮两项沙箱测量中，OtherSite 预加载关闭时滚动 p95 12.4ms；开启 OtherSite 徽标（512 个 `.jhs-preload-status`、14,563 DOM 节点）后复测滚动 p95 12.5ms（3/104 帧 >16.7ms）、hover p95 12.6ms（28/734 帧 >16.7ms），均无 >50ms 帧，未复现 O(n²) 级卡顿。若真实页面仍卡，再按插件分组 A/B。
