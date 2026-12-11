# 147 恢复 filterMovieList 并发，修复分片屏障回退

> **文档类型**：变更记录 / 性能修复
> **状态**：已执行（待真实 500 卡复测）
> **生效版本**：v2.18.3
> **影响范围**：清单页「加载全部」后的列表过滤（`filterMovieList`）

## 背景

v2.18.2 用「每 40 卡 `await Promise.all(chunk)`」拆分 `filterMovieList` 的 588ms 长任务。真实 500 卡复测显示长任务总量下降，但 `working`（整理中）从 668ms 增加到 1285ms。

原因：`filterMovieList` 的每个 `processItem` 末尾都有 `await plugin.translate($item)`。分片写法对每一片都等待 `Promise.all`，等于把原本并发的 500 个翻译调用拆成 13 段依次等待，形成屏障；同步工作被切开，但总时长被串行化放大。

## 修正

改为「先启动、后统一等待」：

```ts
const tasks: Promise<void>[] = [];
for (let index = 0; index < itemEls.length; index += FILTER_CHUNK_SIZE) {
    for (const itemEl of itemEls.slice(index, index + FILTER_CHUNK_SIZE)) {
        tasks.push(processItem(itemEl));
    }
    if (index + FILTER_CHUNK_SIZE < itemEls.length) await yieldToMain();
}
await Promise.all(tasks);
```

- `FILTER_CHUNK_SIZE` 调整为 16：根据真机 40 卡同步段仍有 109ms 的数据，16 卡预计低于 50ms；
- 每 16 卡启动 `processItem` 后让出一帧，继续启动下一批；
- 不再逐片等待翻译；所有任务启动完后统一 `await Promise.all(tasks)`，恢复 500 个 `plugin.translate` 的并发；
- 过滤结果、计数、标签注入顺序不变。

`preloadListPage` 的分片不改：其 `processItem` 本身同步入队、没有内部 await，分片之间等待不会把网络请求串行化。

## 实施文件

| 文件 | 改动 |
|---|---|
| `src/plugins/list-page/lp-filter.tsx` | `filterMovieList` 改为先启动 16 卡/片，片间 `yieldToMain()`，最后统一 `Promise.all` |
| `package.json` / `vite.config.ts` | 版本 2.18.2 → 2.18.3 |
| `CHANGELOG.md` | v2.18.3 条目 |

## 验证

| 命令 | 结果 |
|---|---|
| `bunx tsc -b` | 通过 |
| `bun run lint` | 通过 |
| 定向测试 5 文件 | 46 用例通过 |
| `bun run test` | 136 文件 / 1466 用例通过 |
| `bun run build` | 637 modules，2,154.39 kB / gzip 533.16 kB |
| dev-sandbox 512 卡 | 「加载全部」success，512 卡，无 pageerror；长任务 0，帧 max 13.6ms，总时长 1442.2ms（克隆卡无真实徽标） |
| `check:version` | 通过（userscript 2.18.3 = package.json 2.18.3） |

## 未解决 / 下一步

- v2.18.2 真机报告仍有 `working` 312ms（5.19s）与 178ms（5.50s）长任务；`syncAllBadges` 未分片，仍需 `performance.mark` 或按步骤 A/B 归因。
- `success` 368.8ms 最大帧之后没有 >50ms 长任务，属合成/渲染/图像解码缺口；501 张封面仍带 `filter + will-change`，按 `docs/144` 做 CSS A/B，不改产品 CSS。
- 真实 500 卡尚未用 v2.18.3 复测。

## 已知限制

- 启动 500 个 `processItem` 仍会在启动阶段占用主线程，但每片 16 卡限制了单段同步时长；`Promise.all` 统一等待恢复了翻译并发。
- `yieldToMain()` 使用 `setTimeout(0)`，约 31 次让出；总时长应接近 v2.18.1 的并发水平，但需真机确认。
