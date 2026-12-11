# 151 「加载全部」点开预览时暂停续页，分页观察器只响应分页栏变更

> **文档类型**：变更记录 / 性能修复
> **状态**：已执行（待真实 500 卡复测）
> **生效版本**：v2.18.5（v2.18.4 的按钮路径暂停已下沉到 `loadNextPage`）
> **影响范围**：清单页续页入口（`src/plugins/auto-page/ap-fetch.ts` / `ap-scroll.ts`）、分页栏持续增强（`src/plugins/key-page-turning/pagination-expand.ts`）

## 背景

用户反馈：清单卡片超过约 160–200 张后，点开一个视频会卡顿 1–2 秒，鼠标不流畅。
v2.18.1–v2.18.3 已分别处理 500 卡整理阶段的合成层、`filterMovieList` 长任务与翻译串行屏障；
本次针对「加载途中点开视频」这一段。

## 取证

在已登录 Chrome 159 中用点卡录制器同源会话自动录制：打开同一清单、点「加载全部」，
在指定卡数用真实 `Input.dispatchMouseEvent` 点击同一张卡片，同时录列表页与详情页。
录制器最初为一次性临时实现；v2.18.5 已整理为 `scripts/record-click-freeze-trace.mjs`，
此前 A/B 的 trace 与摘要保留在 `C:\Users\root\Downloads\jhs-click-native-trace-sBRXIA\`。

点击卡片后由本站 `openPage` 在列表页内联一个 layer `iframe[src*="/v/"]`（`?hideNav=1`）打开详情，不是站点原生新标签；以下为点击后的相对时间。表中为修复前基线（临时录制器），v2.18.5 用入仓录制器复跑同一清单。

| 场景 | click→iframe commit | iframe FCP | 点击时主线程忙占比（1.5s 窗口） |
|---|---|---|---|
| 120 卡，加载途中 | 289ms | 412ms | 81.4% |
| 240 卡，加载途中 | 754ms | 916ms | 66.0% |
| 500 卡，加载完成后稳定 | 328ms | 3972ms | 18.7% |

v2.18.5 以本机 `@require file:///D:/monkey-jhs-disassemble/dist/...` 的本地构建实跑同一脚本：

| 场景 | 详情 HTML responseEnd | DCL | load | FCP |
|---|---|---|---|---|
| 240 卡（修复前） | 748.5ms | 896.2ms | 1374.3ms | 915.8ms |
| 240 卡（v2.18.5） | 542.7ms | 684.9ms | 780.7ms | 692ms |
| 120 卡（修复前 → v2.18.5） | — | — | — | 411.9 → 424ms |

240 卡详情首屏 FCP 下降约 24%，load 下降约 43%；120 卡属同一量级。单次样本，未做多次重复，方向与暂停设计一致。
trace：修复前 `jhs-click-native-trace-sBRXIA`，v2.18.5 `jhs-click-native-trace-YFZzep`。

- 120/240 两次都命中同一视频、同一可信点击；240 卡的点击分发本身 55.6ms（120 卡为 34.4ms）。
- 240 卡详情框的 HTML 响应体在 748ms 才收完（120 卡约 280ms），期间列表仍在逐页抓取/追加。
- 500 卡稳定场景的主线程基本空闲，但预览框的缓存 CSS/JS 响应迟到约 3.6s；
  同一时刻网络服务线程也空闲，延迟发生在哪一层尚未闭环，本次不据此改产品代码，仅记录。

分页栏观察器是另一处确定性开销：它观察分页栏父容器（无分页栏时退回页面主内容区），
而瀑布流逐页 `append` 的卡片就在该容器内。每次追加/替换分页都会回调
`expandPaginationList` + `updateScrollOverflowState`，后者读取 `clientWidth/scrollWidth`
触发同步布局。早期 500 卡 trace 中「整理中」332ms 任务内，两次 `UpdateLayoutTree`+`Layout`
合计约 164ms，调用栈指向 `pagination-expand.ts` 的 `refresh`。

## 修正

1. **观察器按分页栏变更过滤**（`pagination-expand.ts`）
   - 回调先检查 `MutationRecord`：仅当变更目标是分页 `nav` 内部，或增删节点本身/子树含分页栏时才 `refresh()`。
   - 追加/替换 `.movie-list .item` 不再触发分页栏重测量。
   - 补全自身插入的页码会触发下一轮回调；用「子项数 + 链接数」结构签名跳过未变化的重复刷新，
     避免一次分页替换测量两次。
2. **点开视频时暂停续页**（`ap-fetch.ts` / `ap-scroll.ts`）
   - 在共享的续页入口 `loadNextPage` 等待（`holdForPreview`）：「加载全部」按钮与默认
     `loadMode='auto'` 的 `checkLoad` 自动瀑布流都经过这里，两条路径一次覆盖。
   - 同一插件并发调用只放行一个等待者（`WeakSet` 挡重入）；等待结束后重查
     `pagination.canLoad` / `nextUrl`，期间页面可能已翻页、被替换或已无下一页。
   - 等待逻辑：真实用户按在卡片 `/v/` 链接上（capture `pointerdown`，排除 input/button/label 等
     批量控件）后 2.5s 内不续页；存在可见的 `/v/` 预览 iframe（本站 `openPage` 的 layer iframe，
     `?hideNav=1`）时继续等待。总等待上限 15s，防异常 DOM 永久阻断。
   - 预览稳定或窗口结束后自动恢复，无需再次点「加载全部」；按钮文案/状态机不变。

## 实施文件

| 文件 | 改动 |
|---|---|
| `src/plugins/auto-page/ap-scroll.ts` | 新增 `markPreviewInteraction`/`holdForPreview`/`waitWhilePreviewOpening` 与卡片 pointerdown 监听；并发等待者挡重入 |
| `src/plugins/auto-page/ap-fetch.ts` | `loadNextPage` 入口接入 `holdForPreview`，等待后重查状态再 `startLoading` |
| `scripts/record-click-freeze-trace.mjs` | 可复现的点卡 A/B 录制器（目标卡数、真实鼠标事件、trace 摘要） |
| `src/plugins/key-page-turning/pagination-expand.ts` | 观察器按 `isPaginationMutation` 过滤；分页结构签名跳过自身补全引起的重复刷新 |
| `tests/auto-page-load-all.test.ts` | 新增暂停窗口用例（假时钟），`afterEach` 复位暂停窗口 |
| `tests/javdb-pagination-expand.test.ts` | 新增「追加卡片不触发分页栏重测量」用例 |
| `src/plugins/auto-page/MODULE.md` | 补充暂停行为说明 |
| `package.json` / `vite.config.ts` | 版本 2.18.4 → 2.18.5 |
| `CHANGELOG.md` / `docs/README.md` | v2.18.5 条目与索引 |

## 验证

| 命令 | 结果 |
|---|---|
| 关闭观察器过滤与签名后跑新用例 | FAIL：`is-overflow-right` 被移除（证明用例能抓住旧行为） |
| 关闭 `loadNextPage` 的预览 gate 后跑新用例 | FAIL：`startLoading` 在暂停窗口内被调用（证明用例能抓住旧行为） |
| `bunx vitest run tests/javdb-pagination-expand.test.ts tests/auto-page-load-all.test.ts` | 2 文件 / 29 用例通过（含共享入口暂停与并发挡重入） |
| `bunx eslint` 上述源码与测试 5 文件 | 通过，无输出 |
| `bun run build` | `tsc -b` + vite 通过，638 modules，2,159.59 kB / gzip 534.38 kB |
| `bun run check:structure` | OK（490 files / 99 dirs） |
| `bun run check:arch` | OK（566 modules；跨域边全部登记） |
| `bun run check:selectors` | FAIL：`list-mount.ts`、`lp-batch.tsx`、`lp-dom.ts` 6>2 为既有漂移，均未在本次改动中触碰 |
| dev-sandbox 实机（Chromium） | 强制分页溢出后追加 40 张卡片：`is-overflow-right` 保持（未重测量）；替换分页 `nav` 后新列表仍被增强并把 `1 … 4` 补全为 `1 2 3 4` |
| `bun run scripts/record-click-freeze-trace.mjs "https://javdb.com/lists/Azm8DM" --targets=120,240` | v2.18.5 构建实跑两档 `ok:true`，详情均为 iframe 模式；240 卡 responseEnd 542.7ms / DCL 684.9ms / load 780.7ms / FCP 692ms；输出 `C:\Users\root\Downloads\jhs-click-native-trace-YFZzep`（中间版本 2.18.4 的复跑在 `YRUm8Q`） |
| `bun run check:version` | 通过（2.18.5 = 2.18.5） |

## 后续验证建议

1. 本机 `@require` 已指向 D: 的构建，重新 `bun run build` 即生效；用
   `bun run scripts/record-click-freeze-trace.mjs "https://javdb.com/lists/Azm8DM" --targets=120,240`
   可重复 A/B。当前 240 卡 FCP 692ms，仍可继续观察 3–5 次取中位数，并检查点击后的 1.5s 窗口长任务。
2. 复跑 500 卡稳定场景，读取预览 iframe 的 `ResourceReceiveResponse` 时间，判断缓存资源迟到
   是否仍存在；若仍存在，再按网络进程/渲染进程分层定位，不先改列表侧代码。
3. 预览 iframe 由本脚本 `openPage` 以 layer 方式创建（`?hideNav=1`）；若后续改动 `openPage` 的 URL
   构造或 layer 行为，需同步检查暂停用的 `iframe[src*="/v/"]` 选择器；暂停仍由 2.5s 交互窗口兜底。

## 已知限制

- 2.5s 是固定交互窗口；预览首屏超过 2.5s 且 iframe 不可见时，加载会在预览未完成时恢复。
- `isTrusted` 过滤脚本合成点击（批量选择、自动化）——这些场景本就不打开预览，符合预期。
- 500 卡稳定场景的 3.6s 缓存资源迟到尚未归因，本次未改动相关代码。
- 本机油猴以 `@require file:///D:/monkey-jhs-disassemble/dist/monkey-jhs-disassemble.user.js`
  加载本地构建（该路径与当前工作区是同一目录），构建完成即生效，不需要另行安装。
