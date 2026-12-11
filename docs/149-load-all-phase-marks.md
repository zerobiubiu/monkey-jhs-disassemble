# 149 load-all 阶段 marks（160–200 卡定位）

> **文档类型**：变更记录 / 性能诊断
> **状态**：已执行
> **生效版本**：v2.18.3（诊断标记，不改变加载行为）
> **影响范围**：AutoPage `loadNextPage` / `loadAllPages` / `scheduleBulkLoadRefresh`

## 背景

真机 no-click control 显示：160–200 卡阶段即使不点视频也有 13 个长任务 / 1506ms，p95 37.5ms、max 287.5ms；但长任务 attribution 为空，无法判断落在 fetch、HTML parse、dedupe、封面替换、DOM append，还是 load-all 后的统一刷新。

## 实现

新增 `src/plugins/auto-page/ap-marks.ts` 的 `markLoadAll(phase)`，同时写两层：`performance.mark('jhs-load-all:<phase>')` 供 DevTools 使用，以及 `unsafeWindow.__JHS_LOADALL_MARKS__` 数组（`{name,t}`，页面 Performance Timeline 绝对时间）。Tampermonkey 沙箱的 Performance Timeline 可能隔离，probe 通过桥接数组读取。

`scripts/jhs-click-freeze-probe.user.js` v1.4.0 在列表记录开始时清空 `__JHS_LOADALL_MARKS__`，结束时优先读桥接数组，读不到再回退 `performance.getEntriesByType('mark')`。

`src/plugins/auto-page/ap-fetch.ts` 每页写入：

- `load-all:iteration-<before>:start/end`
- `page-N:start`
- `page-N:fetch-start/end`
- `page-N:parse-start/end`
- `page-N:dedupe-start/end`
- `page-N:layout-start/end`
- `page-N:images-start/end`
- `page-N:append-start/end`
- `page-N:end`

`src/plugins/auto-page/ap-scroll.ts` 的统一刷新写入：

- `refresh:total:start/end`
- `refresh:page-sort:start/end`
- `refresh:list-page:start/end`
- `refresh:status-filter:start/end`
- `refresh:other-site:start/end`

`scripts/jhs-click-freeze-probe.user.js` 在列表页记录开始时 `clearMarks()`，结束把 `jhs-load-all:*` 转成报告里的 `marks: [{name,t}]`；control/baseline/css-off 三份完整报告都带 marks。

## 用途

安装 v2.18.3 + probe 1.4.0，打开：

```text
https://javdb.com/lists/Azm8DM?jhs-click-probe=1&target=180&control=1
```

control 不点视频，最干净。报告里把 `longTasks` 的 `start` 与 `marks.t` 对齐：

- 长任务落在 `page-N:fetch` → 网络/页面返回。
- 落在 `parse` → `htmlTo$dom`/jQuery 解析。
- 落在 `dedupe` → `getBoxCarInfoList` / videoId 集合。
- 落在 `images` → `replaceHdImg`。
- 落在 `append` → DOM 插入、样式/布局。
- 落在 `refresh:*` → 统一刷新某一步。

## 验证

- `bunx tsc -b`：通过
- `bun run lint`：通过
- `bun run test`：136 文件 / 1466 用例通过
- `bun run build`：637 modules，2,156.32 kB / gzip 533.61 kB
- dev-sandbox `control=1&target=12`：`__JHS_LOADALL_MARKS__` 36 条；报告 `marks` 36 条，包含 page-2/page-3 的 fetch/parse/append 与 refresh 步骤；桥接数组优先路径已验证
- `check:version` / `check:docs` / `check:structure`：通过

## 限制

- marks 只映射到阶段边界，不能替代 DevTools trace 的函数级归属。
- 没有 marks 的旧报告（v2.18.2 及之前）无法回填。
- 生产页面长任务若来自 GC/图片解码，marks 会显示相邻阶段，但仍需 trace 确认。

## 后继文档

[150 自动录制「加载全部」的 Chrome trace](150-load-all-chrome-trace.md)：记录自动取证流程，并修正 `page-N:fetch` 重叠时的判读。
