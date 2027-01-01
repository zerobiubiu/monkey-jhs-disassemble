# 外置 CSS 资源至 `@resource` 以符合 Greasy Fork 2,097,152 字符上限

> 版本：`v2.25.25` ｜ 日期：`2027-01-01` ｜ 类型：构建优化 / 缺陷修复

## 背景

Sleazy Fork `586120-javdb-power-tools` 的 Webhook 自动同步自 `v2.19.2` 起持续在 HTTP `200 OK` 响应体中报错：

`Script versions是无效的, Code过长（最长为2097152个字符）`

线上仍停留在 `v2.19.0`。Greasy Fork 官方规则明确禁止通过压缩/混淆代码塞进 2 MB 上限，但允许将非可执行资源（CSS / JSON）与第三方库移出脚本本体。

## 方案

在不压缩 JS、不删减功能、不重写 Shoelace UI 的前提下，将全部 CSS 移出用户脚本本体，改为脚本管理器安装/更新时预缓存的 `@resource` + `GM_getResourceText`：

1. **6 份第三方库 CSS（jsDelivr 固定版本）**：
   - `jhs_css_layer`（`layui-layer@1.0.9/layer.css`，运行时将相对 `url(...)` 改写为 jsDelivr 绝对路径）
   - `jhs_css_toastify`（`toastify-js@1.12.0/src/toastify.css`）
   - `jhs_css_viewer`（`viewerjs@1.11.8/dist/viewer.min.css`）
   - `jhs_css_tabulator`（`tabulator-tables@6.5.2/dist/css/tabulator_semanticui.min.css`）
   - `jhs_css_shoelace_light` / `jhs_css_shoelace_dark`（`@shoelace-style/shoelace@2.20.1/cdn/themes/{light,dark}.css`）
2. **56 份项目自有 `src/styles/**/*.css?raw`**：
   - 新增 Vite 构建插件 `arch/external-styles-plugin.ts`（仅 `apply: 'build'` 生效），拦截 `src/styles/**/*.css?raw` 并规范化换行为 LF，输出可读 JSON 资产 `dist/javdb-power-tools-styles.json`（332.63 kB / gzip 69.53 kB）。
   - 模块代码替换为 `getStyleResource('<relPath>')` 调用，保持注入时机、顺序、`data-jhs-style` 与占位符替换行为完全一致。
   - `@resource jhs_styles` 指向对应版本的 GitHub Release 资产 `.../releases/download/v<version>/javdb-power-tools-styles.json`。
3. **运行时与工具链同步**：
   - 新增 `src/platform/runtime/style-resources.ts`（`getStyleResource`、`getExternalCssResource`、`injectExternalCssResource`、`rewriteRelativeCssUrls`）。
   - `src/types/globals.d.ts` 声明 `GM_getResourceText`；`vite.config.ts` 新增 `grant: 'GM_getResourceText'` 与 `resource`。
   - `scripts/check-version-sync.ts` 增加 `resource.jhs_styles` 版本路径一致性校验。
   - `.github/workflows/release.yml` 校验并一并上传 `dist/javdb-power-tools-styles.json`。
   - `tests/e2e/run-userscript-smoke.ts` 与 `scripts/dev-sandbox.ts` 补充离线 `GM_getResourceText` 垫片；新增 `tests/style-resources.test.ts`。

## 实测结果

| 指标 | 优化前（`v2.25.24`） | 优化后（`v2.25.25`） | 变化 |
| --- | ---: | ---: | ---: |
| Unicode 字符数（本地） | `2,410,573` | **`1,968,149`** | `-442,424`（低于上限 **`129,003`**） |
| UTF-8 字节数（本地） | `2,483,026 B` | **`2,019,576 B`** | `-463,450 B` |
| gzip 体积 | `608.91 kB` | **`483.30 kB`** | `-125.61 kB` |
| `javdb-power-tools-styles.json` | — | `332.63 kB`（56 份样式表） | 新增 Release 资产 |
