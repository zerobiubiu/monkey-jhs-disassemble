# 83 — FC2 常规化特殊测试版：列表/瀑布流卡片点击不再分流 FC2 弹窗

> **文档类型**：🧾 变更记录
> **文档状态**：✅ 已执行
> **影响范围**：列表页/瀑布流卡片点击分流（`plugins/list-page/lp-dom.ts` 的 `bindClick`）；`Fc2Plugin` 类注释
> **前置文档**：`80-fc2-mobile-api-auth.md`（FC2 弹窗移动端 API 体系）、`02-script-integration-and-cleanup.md`（FC2 弹窗恢复历史）
> **替代文档**：无
> **生效版本**：v1.53.8

## 1. 背景

用户要求创建一版**特殊测试版本**：瀑布流中打开的 iframe 弹窗里的 FC2 系列视频不再特殊处理——官方（JavDB）已经放开 FC2 详情页权限，这部分特殊分流可以删除，FC2 当做常规视频处理。

历史背景：FC2 番号卡片点击自未删减版 jhs 脚本起就被分流到 `Fc2Plugin.openFc2Dialog`（type:1 内容弹窗，数据全部来自 JavDB 移动端 API，见 doc/80），不走常规视频的 `utils.openPage` iframe 详情弹窗。该分流存在的原因是早期站点 FC2 详情页不可直接访问；如今权限放开，分流失去存在理由。

本版本为**测试版**：先以最小改动验证「FC2 走常规 iframe 详情弹窗」在实机上可用，其余 FC2 入口暂保留（见 §2.3），待验证通过后再评估后续清理。

## 2. 方案

### 2.1 封面点击：删除 FC2 分支

`lp-dom.bindClick` 的 `.cover` 委托原逻辑：

```text
carNum 含 'FC2-' → parseMovieId + getBean('Fc2Plugin').openFc2Dialog(...)
否则 dialogOpenDetail === YES → utils.openPage(aHref, carNum, true, event)（iframe 弹窗）
否则 → window.open(aHref, '_blank', 'noopener,noreferrer')
```

删除第一分支后，FC2 与常规视频完全同路径：`dialogOpenDetail` 开启走 iframe 详情弹窗（`utils.openPage` 内部无任何 FC2 特判，已核实 `core/common-util.ts`），关闭走新标签。

### 2.2 标题点击：委托整体移除

`.video-title` 委托**只**为 FC2 拦截而存在：命中 FC2 时 `preventDefault` + 开弹窗；非 FC2 时不做任何拦截（原生 `<a>` 导航照常）。FC2 常规化后该委托对所有视频都是空操作，故整体删除，标题点击恢复原生导航。

附带副作用（随委托一并消失，属预期）：原委托对每次标题点击都执行 `findCarNumAndHref`，番号提取失败时会弹「提取番号信息失败」toast；移除后标题点击不再有该副作用。`jhs-match-` 早退判定同理只服务于 FC2 分支，一并移除。

### 2.3 保留项（测试版最小范围）

- **`Fc2Plugin` 仍注册**，`openFc2Dialog` 实现不动。现存调用入口：
  - `history-plugin.tsx` 访问记录跳转（FC2 走弹窗/子页）；
  - `fc2-plugin.handle` 的 `collection_codes?movieId` 页自动开弹窗；
  - FC2 搜索页导航/标题修正（handle 内，与弹窗无关）。
- 瀑布流加载器（`auto-page/`、`list-waterfall/`、`missav-auto-page/`）经全量 grep 确认**无** FC2 特判，不需要改动。
- MissAV 侧（预览弹窗/瀑布流/状态筛选）无 FC2 特殊分流，不在本次范围。
- 类注释同步：`Fc2Plugin` 的 JSDoc 原描述「列表页点击 FC2 卡片由 bindClick 调用」已失效，更新为现存入口说明。

## 3. 实施（改动文件清单）

| 文件 | 改动 |
|------|------|
| `src/plugins/list-page/lp-dom.ts` | 删除封面点击 FC2 分支（-4 行）；删除 `.video-title` 委托（-12 行）；文件头与 `bindClick` JSDoc 同步 |
| `src/plugins/fc2-plugin.tsx` | 类 JSDoc 更新为现存调用入口（仅注释） |
| `tests/lp-dom-fc2-normal.test.ts` | 新增 4 用例：FC2 封面走 openPage、dialogOpenDetail=NO 走新标签、FC2 标题不拦截、常规视频路径不变 |
| `vite.config.ts` / `package.json` | version 1.53.7 → 1.53.8（patch：小范围行为变更） |
| `CHANGELOG.md` | 新增 v1.53.8 节 |
| `docs/83-fc2-normal-video-test.md` | 本文档 |
| `docs/README.md` | §1.1 索引补 83 行 |

插件数（44）、核心模块数（71）不变，`plugin-catalog.md` 无需改动（`check:docs` 通过）。

## 4. 执行验证记录

### 执行环境

- Windows 11（win32 10.0.26300 x64），Node v26.14.0，Bun 1.4.5，Vitest 4.1.10
- 工作区基线：master @ 9673dc3（clean），改动未提交

### 验证命令

```bash
bun run build          # tsc -b && vite build
bun run lint           # eslint src/
bun run check:version
bun run check:structure
bun run check:docs
bun run test -- tests/lp-dom-fc2-normal.test.ts tests/weekly-recommend-card-processing.test.ts tests/fc2-app-auth.test.ts
bun run test           # 全量
grep -m1 "@version" dist/monkey-jhs-disassemble.user.js
```

### 实际输出

- 构建：`✓ 478 modules transformed`，`dist/monkey-jhs-disassemble.user.js 1,539.48 kB │ gzip: 394.30 kB`，`✓ built in 612ms`（lightningcss 对 layer.css IE hack 的 warning 为 errorRecovery 容错预期输出）
- 产物版本头：`// @version      1.53.8`
- lint：0 errors / 0 warnings（基线保持）
- `check-version-sync: OK (userscript 1.53.8 = package.json 1.53.8)`
- `check-structure: OK (433 files, 74 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)`
- `check-doc-catalog: OK (44 plugins [5 flagged], 71 core files)`
- 定向测试：3 文件 26 用例全过（新增 4 + weekly-recommend-card-processing 15 + fc2-app-auth 7）
- 全量测试：`Test Files 2 failed | 88 passed (90)`，`Tests 30 failed | 998 passed (1028)`

### 前端或调用方验证

- 新增用例断言 `getBean`/`openFc2Dialog` 在 bindClick 全路径零调用；FC2 标题点击 `event.defaultPrevented === false`（jsdom 输出 `Not implemented: navigation to another Document` 即原生导航未被拦截的旁证）。
- `weekly-recommend-card-processing.test.ts`（复用同一 bindClick 管线）15 用例全过，推荐浮层卡片点击无回归。
- 实机浏览器验证未在本轮执行（见已知限制）。

### 验证结论

改动通过构建、lint、三项门禁与定向测试；全量 30 个失败**全部**集中在 `tests/setting/backup-extra-restore.test.ts`（19）与 `tests/weekly-recommend-preload.test.ts`（11），与既有取证记录（Node 26 jsdom `localStorage` 全局缺失的环境问题，HEAD 对照同样失败）完全一致，非本次回归。新增 4 用例使套件从 89 文件/1024 用例变为 90 文件/1028 用例，通过数 994 → 998。

### 已知限制

1. **实机未验证**：FC2 详情页在 iframe 弹窗（`?hideNav=1`）内是否正常渲染、是否仍有登录/权限墙，需用户安装测试版确认——这正是本测试版的目的。
2. 全量测试的 30 个环境性失败依旧存在（Node 26 + jsdom localStorage），与本次改动无关。
3. 保留的 FC2 入口（访问记录、collection_codes）行为未变，但也未实机复验。

## 5. 后续验证建议

1. 安装 `dist/monkey-jhs-disassemble.user.js`（v1.53.8）测试版。
2. 列表页/瀑布流加载的 FC2 卡片：点击封面 → 应弹出与常规视频一致的 iframe 详情弹窗，页面正常渲染（无「账号未登录」/权限墙）；弹窗内状态操作、评分、清单、磁链等常规详情页功能可用。
3. `dialogOpenDetail` 关闭时点击 FC2 封面 → 新标签打开详情页。
4. 点击 FC2 卡片标题 → 原生导航（与常规视频一致）。
5. 常规视频卡片点击/标题/视频播放回归无变化；首页推荐浮层内 FC2 卡片同路径。
6. 保留入口回归：访问记录面板跳转 FC2、`collection_codes?movieId` 页仍走 FC2 弹窗。
7. 若实机验证通过：另立文档评估清理 history-plugin 的 FC2 分流、collection_codes 自动弹窗乃至 `Fc2Plugin` 本体（含 doc/80 的移动端 API 登录链路是否仍有其他消费者）；若验证失败（详情页仍有权限墙）：回退本次改动（工作区未提交，`git checkout -- src/` 即可恢复）并记录实测现象。

## 6. 实机验证追记（2026-12-04）

**结果**：用户实机安装后复测，v1.53.8 标准版（CDN @require，1.5 MB）与内置库诊断版（7 库打包，2.6 MB、零 @require）**均正常运行**，FC2 常规化测试版可用。

**期间插曲（v1.53.8 首次交付后「整体程序不可用」反馈的排查结论）**：

- 复查确认与本次改动无关：启动代码与 v1.53.7 逐字节一致；隔离 Chrome（无扩展、无代理）在真实 javdb.com 上启动序列完整、增强 UI 挂载（340 个 `.jhs-*` 元素）、卡片点击 iframe 弹窗正常、零未捕获异常；产物元数据块/语法/BOM 全部合法；7 个 CDN @require 在 curl 与本机 Chrome 内均 200。
- 定位为 **Tampermonkey 加载层**问题：@require 外链在用户浏览器侧加载失败时，Tampermonkey 会拒绝执行整个脚本（旧安装版本因资源缓存仍可用，故表现为「新安装后完全没运行」）。
- 处置：临时产出内置 7 库的诊断构建供对照——`vite.config.ts` 注释 `externalGlobals` + `libs.ts` 的 Tabulator 默认导入临时改命名导入（`TabulatorFull`）；诊断完成后两处已完全还原（`git diff vite.config.ts` 仅剩版本行进阶，`libs.ts` 零改动），标准构建已重新产出。
- 两个对照产物保留在仓库外 `D:\jhs-artifacts\`（`v1.53.7-baseline` / `v1.53.8-fc2-normal` / `v1.53.8-bundled` / `tampermonkey-hello`），后续若再现「脚本完全没运行」，优先用 Tampermonkey 管理面板报错 + 内置库对照版判断是否 @require 加载失败。

**遗留**：FC2 详情页在 iframe 内的实际渲染效果与保留入口（访问记录 / collection_codes）的功能回归仍建议在使用中观察；确认无碍后再另立文档评估后续清理。