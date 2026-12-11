# 140 PageSort 增加发布时间升降序

> **文档类型**：变更记录
> **状态**：已执行
> **生效版本**：v2.15.0（未提交）
> **影响范围**：`PageSortPlugin` 工具栏排序按钮组（`.toolbar`）、清单/列表卡片排序

## 背景

PageSortPlugin 的自定义排序组件此前只有「名称 / 评分」四个升降序按钮。用户要求按卡片发布时间增加升序、降序，时间取
`.movie-list > .item > a > div.meta`（如 `2026-10-01`）。

## 方案

- 新增 `getTime($item)`：用直接子选择器 `children('a').children(siteSelector('listMeta'))` 读取时间文本；
  解析 `YYYY-MM-DD`，可选 `HH:mm[:ss]`，统一转 `Date.UTC` 毫秒时间戳；无日期/格式不匹配返回 `null`。
- 新增 `compareTime(a, b, direction)`：
  - `direction=1` 升序（旧 → 新），`-1` 降序（新 → 旧）；
  - 无日期的卡片无论升/降序都排在末尾；
  - 同日期返回 0，依赖稳定排序保持原有相对顺序。
- `SORT_CONFIGS` 追加两条：`按照时间升序`、`按照时间降序`；按钮组由 4 个自动变为 6 个。
- 不改变恢复原始顺序、jhs 排序互斥、`sortGuard` 重排与 `data-original-index` 逻辑。

## 实施

| 文件 | 改动 |
|------|------|
| `src/plugins/page-sort-plugin.ts` | 新增 `getTime` / `compareTime`，`SORT_CONFIGS` 追加时间升序、降序两条 |
| `tests/page-sort-restore.test.ts` | 卡片夹具补 `a > div.meta`；按钮数 4→6；新增「按发布时间升序/降序、无日期置末尾、同日期稳定」用例 |

## 执行验证记录

### 执行环境

- Windows 10.0.26300 x64，Bun + Vitest 4.1.10，项目 `monkey-jhs-disassemble`。

### 验证命令与实际输出

| 命令 | 结果 |
|------|------|
| `bunx tsc -b --pretty false` | 退出码 0，无输出（增量构建通过） |
| `bun run lint` | 0 errors / 0 warnings |
| `bunx vitest run tests/page-sort-restore.test.ts` | 1 文件 / 2 用例通过 |
| `bun run test` | 136 文件 / 1462 用例通过 |
| `bun run build` | 637 modules，产物 2,140.83 kB / gzip 529.72 kB |
| `bun run check:arch` | 通过（565 模块；跨域边 25 条 / 15 对全部登记） |
| `bun run check:structure` | 通过（489 文件 / 99 目录，0 file-ceilings） |
| `bun run check:docs` | 通过（149 个文档链接有效，98 个编号文档已入索引） |
| `bun run check:version` | 通过（userscript 2.15.0 = package.json 2.15.0） |
| `bun run check:selectors` | 失败，但均为既有文件漂移（`platform/site/list-mount.ts`、`list-page/lp-batch.tsx`、`list-page/lp-dom.ts`）；本次未新增选择器字面量 |

### 浏览器实机验证（dev-sandbox，2026-12-11）

- 页面：`http://javdb.localhost:4199/lists/DEMO`（本地夹具，注入 `.toolbar` 供 PageSort 挂载）。
- 结果：排序按钮组共 **6** 个，标签为
  `按照名称升序 / 按照名称降序 / 按照评分升序 / 按照评分降序 / 按照时间升序 / 按照时间降序`。
- 点击「按照时间降序」：卡片 `.meta` 顺序为
  `2026-10-06, 2026-10-06, 2026-10-05, 2026-10-05, ..., 2026-10-01, 2026-10-01`。
- 点击「按照时间升序」：顺序为
  `2026-10-01, 2026-10-01, 2026-10-02, 2026-10-02, ..., 2026-10-06, 2026-10-06`。
- 选中态正确显示当前按钮（`selected-method`）。

## 验证结论

- 时间排序按钮已在真实浏览器 DOM 中注入、可点击、顺序正确；无日期卡片置末尾。
- 排序只改当前页面 DOM 顺序，不改 URL、服务器清单或本地镜像。

## 已知限制

- `.meta` 不是 `YYYY-MM-DD` 格式（或为空）的卡片统一排末尾。
- 同日期不做额外 tiebreak，依赖现代浏览器稳定排序保持原相对顺序。
- `dev-sandbox/fixtures/javdb-list.html` 与 `javdb-self-list.html` 本身没有 `div.toolbar`；
  UI 验证时向夹具 DOM 临时注入 `div.toolbar` 供 PageSort 挂载，不代表真实 JavDB 全量 DOM。
  真实页面仍需用户在安装新版后刷新复测。
