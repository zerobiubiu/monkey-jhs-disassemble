# 「加载全部」卡顿性能探针

## 背景

「加载全部」在 500 卡量级偶发极度卡顿，主线程长任务、`MutationObserver`、样式/布局、以及合成/绘制都可能贡献，单看代码无法判断用户机器上的真实阻塞点。

本工具是一个独立 Tampermonkey 探针，不修改服务器/清单数据，只在页面内记录性能并自动跑一次「加载全部」。

## 安装与运行

1. Tampermonkey 新建脚本，粘贴 `scripts/load-all-perf-probe.user.js`，保存。
2. 打开 JavDB 清单详情页，确认「加载全部」按钮处于 `idle`（若页面已自动加载完、按钮消失，刷新后重试；或先把自动加载设为点击模式）。
3. 打开 Console，执行：

```js
__JHS_PERF__.start()
```

脚本会自动点击「加载全部」，等待 `success/partial/error` 后 1.2s 结束，打印表格并尝试复制 JSON 到剪贴板。

只观测、不自动点击：

```js
__JHS_PERF__.start({ click: false })
```

然后自己点「加载全部」。下载最近报告：

```js
__JHS_PERF__.download()
```

## 输出字段

| 字段 | 含义 |
|---|---|
| `frames.all` / `frames.byPhase` | 每次 `requestAnimationFrame` 的间隔；看 `p95`、`max`、`over50`、`over100` |
| `longTasks` | 主线程 >50ms 长任务；`top` 含 attribution |
| `loaf` | Long Animation Frame；`blockingDuration` 与脚本/样式布局归属 |
| `mutationObservers` | 每个观察者的构造函数来源、同步/异步回调耗时、记录数、变更目标 |
| `css.compositingRules` | 含 `backdrop-filter`/`filter`/`will-change` 的规则及匹配数 |
| `css.computed` | 抽样 500 个勾选框、300 张封面图的真实计算样式 |
| `css.hasRules` | 样式表里 `:has()` 规则数量 |
| `dom` | item/节点/图片/勾选框/标签/内存等规模 |
| `verdicts` | 根据上述指标自动给出的嫌疑点 |

## 判读顺序

1. **`css.computed.cardImages.filter` 接近采样数**：每张封面都带 `filter`（当前还叠加 `will-change: transform, filter`），500 卡时可能形成大量独立合成层。这是本探针在沙箱 512 卡上优先命中的候选；历史 A/B 显示它不是唯一主因，须结合 trace 判断。
2. **`css.computed.batchItems.backdrop` 不为 0**：每卡一个 `backdrop-filter` 合成层；v2.18.1 已移除，若复现说明回归。
3. **`mutationObservers` 某项 `syncMs`/`calls` 明显高**：看 `origin` 定位插件，再看 `topTargets` 是否是整表变更。
4. **`loaf.totalStyleLayoutMs` 高**：样式重算/布局，可能是 `:has()`、强制布局或大范围选择器。
5. **`frames.max`/`over50` 高，但 `longTasks`、`loaf.blocking`、`mutationObservers.syncMs` 都低**：主线程不是瓶颈，优先怀疑合成/绘制（Layerize/Paint/Raster）。此时用 DevTools Performance 录制「加载全部」过程，看 Rendering 轨道；探针无法读取 GPU/合成器内部数据。

## 限制

- 探针在 `document-start` 包装 `MutationObserver`，会增加少量调试开销；测完可禁用脚本。
- **探针只覆盖点击「加载全部」到 `success/partial/error` 后 1.2s；不自动滚动，也不模拟鼠标悬停。** 如果卡顿发生在加载完成后的滚动/悬停，报告可能显示正常；此时必须在 DevTools Performance 里手动录制滚动，不能只看本报告。
- 只测当前页面/当前浏览器；不同 GPU、缩放、扩展、主题下结果可能不同。
- 自动点击依赖 `.jhs-load-all-btn` 的 `data-state`；主脚本版本过旧、按钮已消失或页面未加载主脚本时会等待/超时。
- 报告只在本地 Console/剪贴板，不上传任何数据。

## 执行验证记录

- 环境：Windows，Chrome headless 1440×900/1920×1080，沙箱 512 张卡（12 原始 + 500 克隆）。
- 结果：探针成功注入、自动点击、结束并返回报告；`cardImages` 采样 300/300 带 `filter` 与 `will-change`，`batchItems.backdrop=0`，`:has()` 规则 31 条。
- 结论：探针机制可用；沙箱无 GPU 压力，不能替代真实页面报告。
