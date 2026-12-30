# 34 · 大缓存查看改为有界截断预览

> **生效版本**：v2.25.13  
> **范围**：设置 → 缓存管理 → 查看  
> **前置**：[缓存管理列表和居中清理确认](33-cache-management-and-centered-confirm.md)

## 背景

缓存条目累积到数万至十万级时（如截图中的预览视频缓存 9,105 条 / 3.2 MB、标题翻译 86,185 条 / 12.1 MB），点击「查看」会同步执行带缩进的 `JSON.stringify(value, null, 2)` 并把整份巨型字符串写入 `<pre>`，造成主线程长时间阻塞与设置页卡死。

## 方案

- `src/plugins/setting/cache-management.ts` 新增 `buildCachePreview()`：
  - 根对象/数组最多取前 40 项；
  - 嵌套数组最多 12 项、嵌套对象最多 16 个键、嵌套深度最多 3 层、单字符串最多 160 字符；
  - 全局节点预算 200，超出部分以省略提示替代；
  - 仅对截断后的少量数据执行 `JSON.stringify(..., null, 2)`。
- 预览上方新增 `.jhs-cache-preview-note`：发生截断时显示「预览已截断：显示前 N 项，共 M 项；完整内容请使用「导出」。」（仅嵌套字段被截断时提示「内容过大，预览已截断部分字段」）；完整内容仍通过「导出」下载原始 JSON，不改变缓存读取接口。
- 收起预览时同步清空提示与 `<pre>` 文本，不保留大文本节点。

## 改动文件

- `src/plugins/setting/cache-management.ts`
- `src/components/setting/cache-item-html.tsx`
- `src/styles/setting/cache-management.css`
- `tests/setting/cache-management.test.ts`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/changes/README.md`、`docs/changes/08-ui-redesign/README.md`

## 后续验证建议

在设置页对已有大数据量缓存（预览视频、标题翻译）分别点击「查看」，确认首屏立即展开、预览上方出现截断提示、滚动流畅，并验证「导出」仍获得完整 JSON；不要用真实缓存试删。

## 执行验证记录

执行环境：Windows x64，bun / vitest 4.1.10 / vite 8.2.1。

验证命令：`bunx vitest run tests/setting/cache-management.test.ts tests/setting-redesign.test.ts tests/setting-dialog-render.test.ts tests/missav-saved-list.test.ts tests/setting/batch-concurrency.test.ts tests/persistent-data-migration.test.ts tests/persistent-namespace-refresh.test.ts tests/fav-sync-bind.test.ts tests/blacklist-add-single-page.test.ts tests/dpb-rating-revision.test.ts`，10 个文件 115 个用例全部通过。

验证命令：`bun run lint:css && bun run lint && bun run check:selectors && bun run check:version && bun run check:arch && bun run check:structure && bun run check:docs`，全部通过；版本 2.25.13，架构 589 modules，结构 510 files / 100 dirs，文档 292 链接 / 220 编号文档。

验证命令：`bun run build`，通过；`dist/monkey-jhs-disassemble.user.js` 2,431.48 kB / gzip 597.87 kB。

隔离 Chrome 实测：在 `JAV-JHS-PersistentData` 的 `translate` 命名空间注入 5,000 项 / 2.9 MB 数据后点击「查看」，展开耗时约 7ms，`<pre>` 文本长度 3,199 字符，末尾项未进入 DOM，预览上方显示截断提示；缓存源数据仍完整。

验证结论：通过。
