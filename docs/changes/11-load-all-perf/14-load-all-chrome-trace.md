# 自动录制「加载全部」的 Chrome trace

> **文档类型**：工具 / 性能诊断
> **状态**：已执行
> **影响范围**：JavDB 清单页的诊断录制，不改变油猴脚本的加载行为
> **前置文档**：[149 load-all 阶段 marks](13-load-all-phase-marks.md)
> **替代范围**：修正 149 中 `page-N:fetch` 与长任务重叠时的判读，不替代阶段标记

## 背景

长任务与 `page-N:fetch` 重叠，只说明当时请求尚未结束，不能据此归因到网络。旧探针的 `styleLayoutMs=0` 也不能排除样式或布局：它把样式布局的起点从更早的渲染起点中减去，再把负数截为零。诊断改用 Chrome 原始 trace 区分主线程、图片解码和合成工作，并复用主脚本的阶段标记。

## 自动录制

1. 保持已登录 JavDB、启用了主油猴脚本的 Chrome 144 或更高版本打开。首次使用，在 `chrome://inspect/#remote-debugging` 启用调试；Chrome 弹出连接请求时选 **允许**。参见 [Chrome 调试授权说明](https://developer.chrome.com/blog/chrome-devtools-mcp-debug-your-browser-session)。
2. 在项目根目录运行，把 `JAVDB_LIST_ID` 替换为清单 ID：

   ```sh
   bun run scripts/record-load-all-trace.mjs "https://javdb.com/lists/JAVDB_LIST_ID"
   ```

3. 保持测试标签在前台。脚本自动新开测试标签、开始录制、点击「加载全部」，标记达到 160 卡、200 卡和进入「整理中」的时刻，并在终态后再录 1.5 秒。结束后只关闭测试标签，不打开视频详情，不改变封面、缓存或 Chrome 配置。

终端打印 `Downloads/jhs-load-all-trace-…/` 下的两个文件：

- `trace.json.gz`：原始 trace，可直接导入 Chrome Performance 面板。默认不截屏，但可能含其他标签的 URL 或脚本来源；分享前先检查。脚本不上传文件。
- `summary.json`：实际卡数、`jhs-trace:*` 标记、主脚本阶段标记和结束原因。已开始录制后，切后台、超时、加载失败、未达目标或 Chrome 丢事件都标记为未完成；若原始 trace 已导出，文件仍会保留。

`--target=200` 是默认目标；`--out-dir` 可指定输出根目录。要指定其他已授权的本机调试实例，用 `--cdp` 传入它的浏览器 WebSocket 地址。

## 实施与验证

改动：[录制脚本](../../../scripts/record-load-all-trace.mjs)、本文档和[文档索引](../../README.md)。未改产品代码。

- Windows、Chrome 159；`node --check scripts/record-load-all-trace.mjs` 通过。CLI 拒绝非 JavDB 清单 URL 和非本机调试端点。
- JavDB 沙箱从 6 卡加载到 12 卡：退出码 0，gzip trace 可解压，包含 `RunTask`、`Layout`、`UpdateLayoutTree`、CPU 采样和 36 条主脚本标记，无截图事件。把目标设为 20 卡：仍导出 trace，退出码 1，摘要标明未达目标。
- 独立列表夹具从 120 卡到 200 卡：依次记录 160、200、`working` 和 `terminal:success`；切换到另一标签时中止并保留 trace，摘要为 `backgrounded`。
- 尚未验证已登录的真机调试授权，也未用本脚本定位线上卡顿原因。

## 下一步判读

先对照 `summary.json` 确认运行在前台、达到 200 卡且未丢事件。在 trace 的清单页渲染进程找到 `jhs-trace:cards:160`、`jhs-trace:cards:200` 和 `jhs-trace:working`，查看对应窗口里长任务实际覆盖的脚本调用栈、`UpdateLayoutTree`、`Layout`、绘制和 GC。对渲染或解码事件，还要区分它发生在主线程还是其他线程；不要把邻近事件直接当成卡顿根因。
