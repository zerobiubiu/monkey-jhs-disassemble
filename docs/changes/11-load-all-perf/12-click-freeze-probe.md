# 「点开视频」卡顿自动探针

## 用途

在清单页自动执行：

1. 点击「加载全部」；
2. 等卡片数到达 160–200（默认 180）；
3. 自动点开一个视频（JavDB 新标签 / MissAV iframe 弹窗）；
4. 同时记录列表页与详情页点击前后的长任务、LoAF、帧间隔、DOM；
5. 自动下载 JSON。

不需要 Console 输入或手动切换设置。

## 安装与执行

1. Tampermonkey 新建脚本，粘贴 `scripts/jhs-click-freeze-probe.user.js`，保存。
2. 打开清单页并加参数：

```text
https://javdb.com/lists/Azm8DM?jhs-click-probe=1&target=180
```

MissAV 同理，把参数加在清单 URL 后即可。

脚本会自动开始，打开新标签/弹窗，等待详情页上报，然后下载：

- `jhs-click-freeze-<id>.json`：列表页 + 详情页合并报告；
- 若列表页先超时，详情页会自行下载 `jhs-click-freeze-detail-<id>.json`。

`target` 可改 160–200；默认 180。

### 全自动对照（no-click + baseline + CSS-off）

```text
https://javdb.com/lists/Azm8DM?jhs-click-probe=1&target=180&auto=1
```

脚本会：

1. 跑 **no-click control**：到 target 后不点视频，记录 3s，确认 load-all 自身是否也会产生 1-2s 长任务；
2. 自动 reload 跑 baseline：点视频并记录列表 + 详情；
3. 再自动 reload，注入 `filter:none!important; will-change:auto!important` 跑 css-off；
4. 详情页上报后自动关闭详情标签（auto 模式），把 control + baseline + css-off 三份结果合并下载：

```text
jhs-click-freeze-ab-<sessionId>.json
```

不需要手动改 URL 或设置。`auto=1` 自动跑 **no-click control → baseline → css-off** 三轮；**OtherSite 开关不自动切换**：主脚本在 Tampermonkey 沙箱里，探针无法安全调用其设置存储，强行改 IndexedDB 风险高于收益。需要排除 OtherSite 时再手动关设置，单独跑一次即可。

### 单次对照

只跑 no-click 对照（不点视频）：

```text
https://javdb.com/lists/Azm8DM?jhs-click-probe=1&target=180&control=1
```

CSS 对照三档：

- `&jhs-css=off`：同时关闭 `filter` 和 `will-change`；
- `&jhs-css=no-willchange`：只把 `will-change` 设为 `auto`；
- `&jhs-css=no-filter`：只把 `filter` 设为 `none`。

只测封面图解码/绘制影响：`&noimg=1`（隐藏卡片图片，保留 DOM/布局，记录 `environment.noimg=true`）。

### 详情页前台（sameTab）

```text
https://javdb.com/lists/Azm8DM?jhs-click-probe=1&target=180&sameTab=1
```

到 target 后当前标签直接导航到视频详情页，避免 `GM_openInTab` 把详情页留在后台。详情报告带 `priorList`（点击前列表快照），并在无列表 ack 时自行下载；不会再出现“详情页 hidden 但报 4.8s”这种不可判定数据。

## 报告重点

| 字段 | 含义 |
|---|---|
| `control` / `summary.control` | 同 target、同时长窗但不点视频的对照；用于排除 load-all 自身长任务 |
| `marks` | `jhs-load-all:page-N:*` 阶段标记，映射 fetch/parse/dedupe/layout/images/append |
| `click` | 实际点击时卡片数、URL、打开方式、当时可见性 |
| `priorList` | `sameTab=1` 导航前保存的列表快照 |
| `frames` / `longTasks` / `loaf` | 列表页从启动到点击后的主线程与帧指标 |
| `listVisibilityAtFinish` | 列表页结束时是否因新标签变为后台（后台帧间隔不可信） |
| `detail` | 新标签/iframe 详情页从 document-start 起记录的主线程与帧指标 |
| `detail.longTasks` | 点开后 1–2 秒冻结的直接证据 |
| `visibilityHistory` / `everVisible` | 详情页是否真的在前台；长时间 hidden 时其长任务/帧数据不可信 |

## 说明

- JavDB 默认用 `GM_openInTab` 打开详情页（无用户手势也能开）；MissAV 用真实卡片 click 触发现有 iframe 弹窗。`sameTab=1` 改为当前标签直接导航，强制详情页前台。
- 详情页靠 localStorage 的测试标记识别并自动记录；两页通过 BroadcastChannel 合并报告。详情页先挂 `list-ack` 监听再上报，避免列表页 ack 丢失导致重复下载。
- `auto=1` 自动跑 no-click control → baseline → css-off；单次只测 CSS 关闭时加 `&jhs-css=off`。`runDetail` 会按 marker.scenario 在详情页同样注入 CSS，不只在列表页注入。
- 只读诊断：不写服务器/清单数据，只写本机 localStorage 测试标记并在结束后清理。
- 列表页被切到后台后 `requestAnimationFrame` 会被 Chrome 节流，`listVisibilityAtFinish` 用于识别；以详情页报告/可见时的列表段为准。
- auto 模式详情页上报后会尝试 page.focus() 并自行关闭，让列表页回到前台继续下一轮；浏览器不允许脚本关闭的标签会保留，不影响报告。

## 验证

- `node --check scripts/jhs-click-freeze-probe.user.js`：通过。
- dev-sandbox 列表自动点开（target=12）：点击方式 `GM_openInTab`，卡片数 12，脚本正常生成 list 报告；无 pageerror。
- dev-sandbox 详情页（预置 detail 标记）：详情报告生成，长任务/帧/DOM 字段齐全；无 pageerror。
- dev-sandbox 详情页 css-off：`#jhs-click-probe-css-off` 注入成功，`report.environment.scenario=css-off`，封面 `filter=none`。
- dev-sandbox `control=1&noimg=1&target=12`：`environment.noimg=true`，`#jhs-click-probe-noimg` 存在，封面 `display:none`，marks 36。
- dev-sandbox `sameTab=1&target=12`：当前标签导航到详情页，`priorList` 含 12 卡快照，`everVisible=true`，无 pageerror。
- dev-sandbox `auto=1&target=12`：control → 自动 reload → baseline → 自动 reload → css-off → 合并报告；control 的 `reason=control`、baseline/css scenario 正确，无 pageerror。沙箱新标签未注入探针，detail 为 null、list 为后台节流值，真实 Tampermonkey 两页注入后才有 detail。

## 2026-12-11 真机复测结论

同一清单、Chrome 159、1745×828、DPR 2.2：

| 场景 | 列表长任务 | 详情长任务 | 详情可见 |
|---|---:|---:|---|
| no-click control（200 卡，不点视频） | 13 / 1506ms，p95 37.5ms | — | — |
| baseline（200 卡，新标签） | 6 / 817ms（点击后转后台） | 4 / 610ms | visible |
| css-off（200 卡，新标签） | 7 / 919ms | 4 / 507ms | visible |
| sameTab（200 卡，当前标签导航） | priorList 217 帧，p95 49.9ms | 4 / 520ms | visible |

结论：

- 旧报告中的详情 4.8s 长任务没有复现；前台详情稳定在 **520–610ms**，不是 1–2 秒冻结。
- 旧报告的列表 1.75s 单任务也没有复现；但 **no-click control 仍有 13 个长任务 / 1506ms**，说明 160–200 卡阶段的 load-all 本身就有持续 100–274ms 卡顿。
- CSS-off 对详情（610→507ms）和列表（817→919ms）没有稳定收益，不能据此改 CSS。
- 点击视频更像“叠加在 load-all 卡顿上”，而不是详情页初始化造成 1–2 秒冻结。
- 旧报告重复下载源于 v1.0.0 的 ack 竞态；v1.3.0 已修。报告内 `probe` 字段此前误用 1.0.0 常量，已改为 1.3.0。

## 2026-12-12 control 的 CSS/noimg A/B

同一清单，`target=180&control=1`：

| 场景 | 长任务数 / 总时长 | p95 | max | 758ms 任务 |
|---|---:|---:|---:|---|
| 原始 control（filter + will-change + 图片可见） | 9 / 1901ms | 37.5ms | 818.8ms | 有 |
| `jhs-css=off`（filter/will-change 关闭） | 12 / 1263ms | 25ms | **218.8ms** | **消失** |
| `noimg=1`（图片隐藏） | 8 / 910ms | 18.8ms | **206.3ms** | **消失** |

结论（先不要据此改产品 CSS）：

- 758ms 不属于 parse/append；marks 显示它落在 `page-7:fetch` 等待窗口。
- **baseline 是第一轮，CSS-off/noimg 在其后跑**；三轮 130–215ms 的 recurring 长任务基本没降（CSS-off 1263ms、noimg 910ms vs baseline 1901ms），差额主要是那个 758ms 离群值。它也可能是冷启动/GC/图片缓存差异，不能直接归因 CSS。
- **noimg 不是纯图片解码对照**：`display:none` 会让图片的 filter/will-change 也不参与绘制/合成；CSS-off 和 noimg 同时去掉图片渲染路径，不能区分 filter、will-change 还是解码。
- 正确顺序：**再跑一次 plain control**，若 758ms 不再出现，就是冷启动/GC 离群，不改 CSS；若仍出现，再跑 `no-willchange` 与 `no-filter` 两档。
- 两档对照 URL：

```text
.../lists/Azm8DM?jhs-click-probe=1&target=180&control=1&jhs-css=no-willchange
.../lists/Azm8DM?jhs-click-probe=1&target=180&control=1&jhs-css=no-filter
```

- 若 plain control 仍复现，且 `no-willchange` 就让 758 消失，优先把静态 `will-change` 移到 hover；若只有 `no-filter` 有效，再评估 hover 阴影的视觉取舍。
