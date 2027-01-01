# 修复 `v2.25.25` 全站样式丢失：将自有 CSS 切换为 jsDelivr `text/css` `@resource`

> 版本：`v2.25.26` ｜ 日期：`2027-01-01` ｜ 类型：紧急修复

## 根因

`v2.25.25` 将 56 份 `src/styles/**/*.css?raw` 打包为 GitHub Release 资产 `javdb-power-tools-styles.json` 后，经实测排查：

1. GitHub Releases 对资产强制执行 `302` 跳转至 `release-assets.githubusercontent.com`，并返回 **`Content-Type: application/octet-stream`** 与 **`Content-Disposition: attachment`**；
2. Tampermonkey `GM_getResourceText('jhs_styles')` 在此响应头下读取失败返回空串；
3. `style-resources.ts` 初版在首次读取为空后把 `cachedStyles` 永久置为 `{}`，导致全站 56 份样式表全部静默变空（页面筛选栈、导航按钮、卡片网格、预加载徽标等全部失去样式）。

## 修复

1. **改走 jsDelivr 仓库直链（`text/css; charset=utf-8`）**：
   - `arch/external-styles-plugin.ts` 新增 `styleResourceName()` / `listStyleRelKeys()` / `collectStyleResources(version)`，为全部 56 份 `src/styles/**/*.css` 生成 `jhs_s_*` `@resource`，指向 `https://cdn.jsdelivr.net/gh/zerobiubiu/monkey-jhs-disassemble@v<version>/src/styles/<relKey>`（实测 `HTTP 200`、`Content-Type: text/css; charset=utf-8`、`immutable`）。
   - 移除 `javdb-power-tools-styles.json` 构建资产输出与 `release.yml` 上传步骤。
2. **去除静默锁死缓存**：
   - `src/platform/runtime/style-resources.ts` 移除 JSON 解析与 `cachedStyles = {}` 缓存，读取为空或异常时按资源名仅 `console.error` 报错一次，不阻断后续重试。
3. **版本门禁与工具链同步**：
   - `vite.config.ts` / `package.json` 递增至 `2.25.26`；`scripts/check-version-sync.ts` 改为校验 `collectStyleResources('2.25.26')`。
   - `tests/e2e/run-userscript-smoke.ts`、`scripts/dev-sandbox.ts` 与 `tests/style-resources.test.ts` 同步适配。
   - 替代 `46-externalize-css-resources.md` 中的 Release JSON 方案（历史正文保留不改）。
