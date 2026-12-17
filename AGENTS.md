# 项目 Agent 执行规则（JavDB Power Tools）

> 本文件只规定 agent 在本仓库**必须怎么做**（约束与门禁），不重复架构与文档细节。
> 架构事实见 [`ARCHITECTURE.md`](ARCHITECTURE.md)；文档规则见 [`docs/README.md`](docs/README.md)；产品与视觉约束见 [`PRODUCT.md`](PRODUCT.md)、[`DESIGN.md`](DESIGN.md)。

## 1. 文档规则

- 文档规则（索引、阅读顺序、写作/编号规范、模板与门禁）全部以 [`docs/README.md`](docs/README.md) 为准；本文件不重复。架构事实见 [`ARCHITECTURE.md`](ARCHITECTURE.md)；产品与视觉见 [`PRODUCT.md`](PRODUCT.md)、[`DESIGN.md`](DESIGN.md)。

## 2. 开工前检查

- 查看 `git status` / 分支 / 最近提交；尊重已有未提交改动，禁止擅自丢弃、覆盖或 stash。
- 修改前读相关上下文：`ARCHITECTURE.md` 对应章节、域声明卡 `docs/modules/<domain>.md`、相关变更与问答（`docs/README.md` 索引）。
- 验证命令从项目自身发现（`package.json` scripts / 配置 / CI），按影响范围选最低充分级别（§6）。

## 3. Git 规则

- 默认只在当前分支本地修改与验证；未经用户明确要求，不提交、推送、切分支、合并、变基或打标签。
- 保留已有未提交改动；禁止擅自丢弃、覆盖或 stash。
- 提交按逻辑变更分组，沿用 `fix(scope): 简体中文说明` 格式；不提交凭据、依赖目录、构建产物或个人备份。
- 源码改动按 §4 递增版本并同步 `CHANGELOG.md`。

## 4. 版本号规则（强制）

- 修改 `src/`（功能逻辑、CSS、类型、插件）→ 递增 `vite.config.ts` 中 `userscript.version` 的 patch 位。`major.minor.patch`：patch = 修复/小改/优化；minor = 新增插件/功能模块/较大变更（patch 归零）；major = 架构级重构/不兼容（minor/patch 归零）。
- 不递增：纯文档修改（`docs/`、`AGENTS.md`、`ARCHITECTURE.md` 纯规范）、`vite.config.ts` 自身构建配置、仅 `tests/` / `vitest.config.ts` / `package.json` scripts/deps/version。
- `package.json` 的 `version` 必须与 `userscript.version` 保持同步（同步属元数据修正，不另行递增；`bun run check:version` 校验漂移）。
- 时机与验证：`tsc -b && vite build` 通过后、最终回复前递增；构建产物 `@version` 须与 `vite.config.ts` 一致。权威说明见 `ARCHITECTURE.md` §5.1。

## 5. 文档同步要求（强制）

- 文档同步要求见 [`docs/README.md`](docs/README.md) §4；违反视为未完成。

## 6. 验证与门禁

- 按影响范围选**最低充分**级别：静态检查 → 受影响模块定向测试 → 构建/编译 → 集成/E2E/迁移 → 全量；跨模块、核心业务逻辑、公共 API、DB Schema、并发异步属高风险，提高等级。
- 无法验证或验证失败时必须说明：不能执行什么、原因、做了哪些替代验证、残余风险。
- 常用命令（完整说明见 `ARCHITECTURE.md` §5.4）：`bun run build`（`tsc -b && vite build`）· `lint` · `lint:css` · `test`；独立门禁 `check:structure` · `check:arch` · `check:alias` · `check:docs` · `check:selectors` · `check:version`；浏览器验收 `verify:restore:browser` · `verify:userscript:e2e` · `dev:sandbox`。
- check / verify 命令**均不接入** build / lint / test。UI 改动必须验证实际界面（真实浏览器或 `dev:sandbox`）；无法验证时说明限制与替代证据。

## 7. 架构文档与边界约束

- 架构事实只写 `ARCHITECTURE.md`；**必须更新**的情形：增删/重命名源文件、子目录、插件或核心模块；修改启动序列 / PluginManager / BasePlugin / 依赖规则 / 一致性协议；增删第三方库或改构建配置；集成新独立脚本后（§8）。
- 架构事实按层级维护：`ARCHITECTURE.md` 只写顶层结构/分层/跨域约定；域内细节归 `docs/modules/<domain>.md`，跨域流程与专项机制细则归 `docs/architecture/`；父级不复制子级内容（见 `ARCHITECTURE.md` §1.3）。
- 架构边界以 `ARCHITECTURE.md` §4.1 的 R1–R8 为准（`bun run check:arch`）：跨层引用一律用别名（§9.1）；kernel 出边为空；platform 不依赖业务上下文；跨域引用只允许命中 `<domain>.contract.ts` 或 `arch/boundary-whitelist.json` 登记的边，禁止新增未登记边。
- 插件/共享基座清单与计数由 `bun run check:docs` 校验（`docs/reference/plugin-catalog.md`）；修改设置面板前先读 `ARCHITECTURE.md` §3.8。

## 8. 独立脚本集成流程

原 `.agents/skills/userscript-integration/` 已归档（`git log --diff-filter=D -- .agents` 找回）：

1. 6 维调研：站点 / GM_API / 数据源 / 事件源 / 网络 / 主项目冲突。
2. 冲突排查：grep 关键操作符到 `src/`。
3. 模块拆分（单文件或子目录）。
4. 编码：`BasePlugin` 子类 + `initCss` + `handle`。
5. 注册：`src/bootstrap/plugins.ts` + `src/plugins/plugin-registry.ts`，同步 catalog / `docs/modules/`（若有）/ `ARCHITECTURE.md`。
6. 写变更文档并更新索引（规范见 `docs/README.md`）。
7. 验证：`bun run build` + 受影响 `test` 与门禁。

## 9. 代码风格与一致性约定（强制）

违反以下任一条即视为缺陷。

### 9.1 导入顺序（六组，组间空行）

副作用导入（如 `import '@platform/runtime/libs'`）若有则恒居首位；其余按组：1) 外部类型导入；2) `@kernel/*`、`@constants/*`（含类型导入）；3) `@platform/*`（含类型导入）；4) `@plugins/<本域>/*` 与 `./base-plugin`；5) `@plugins/<他域>/<他域>.contract`、`@components/*`、`@types-app/*`；6) `@styles/*.css?raw` 恒居末位。

- 跨层引用一律用别名（`@kernel` / `@platform` / `@plugins` / `@components` / `@constants` / `@types-app` / `@resources` / `@styles`），定义见 `arch/path-aliases.ts`；同目录可用 `./x`，**禁止 `../` 回溯超过一层**（R7 门禁）。
- 重排导入只改行序与空行分组，绝不增删/改名/改路径。

### 9.2 日志分层：clog vs console

- `clog.addLog` 不写 console（仅 `error()` 额外 `console.error()`）；`clog` 无 `.info()`；项目自有代码错误/恢复用 `clog.error`。
- 例外：集成脚本保留有意的 `${LOG}`/`%c` `console.log/warn`（devtools 跟踪），不得改为 clog；也不得给项目自有代码加 console 转发。

### 9.3 toast 安全

`show.error/ok/success/info` 必须传字符串；禁止直传 Error 对象或 `e.message || e`（会渲染 `[object Object]`）。统一写法：`show.error('描述: ' + (e instanceof Error ? e.message : String(e)))`。

### 9.4 z-index 令牌

layer.js 的 z-index 无上限递增；禁止散落 `9999` / `99999999` / `9999999999` 字面量，只用 `design-tokens.css`：

- `--jhs-z-page: 9999`：页面内元素；`--jhs-z-top: 999999999`：above-layer（tooltip / loading / logger / fc2 / visit-history）。

### 9.5 CSS 类名前缀

插件专属类必须带 `jhs-` 或插件专属前缀（如 `jhs-vlt-`）；同一通用类名不得在多个注入同一 head 的样式表中冲突重复定义。

### 9.6 审计方法论

全树一致性审计禁止静默截断；无上限扫描，完整发现持久化后再分箱为互不相交的并行编辑组。审计→执行链路的 console→clog 转换须先按 §9.2 例外复核。

### 9.7 零硬编码 HTML 边界（强制）

`src/` 禁止以字符串字面量编写 UI 模板（按钮/弹窗/卡片/表格/列表项等多元素结构）；必须用 `src/components/*.tsx` React 组件经 `jsxToString` 渲染（`.ts` 调用方用 `*Html()` 辅助）。

- 违规：字符串被解析进 DOM（`innerHTML =`、jQuery `.html()/.append()/.prepend()/.after()/.before()`、`$( '<...>' )` 拼接）且非 sanctioned 常量。
- 豁免（needle）：对 DOM 派生文本做 `.indexOf/.includes/.startsWith/.match/.test` 的字面量。
- 不在范围：jQuery `$( '<tag>' )` 元素构造；经 `dangerouslySetInnerHTML` 注入的 SVG/CSS 命名常量。

## 10. 大文件拆分与代码复用规则（强制）

### 10.1 单文件行数上限

- 硬上限 800 行（含注释与空行）；超 500 行的文件下次触及时评估拆分并在 doc 中记录结论（拆分 or 不拆 + 理由）。
- 新增代码将使文件超过 500 行时，必须先拆分再添加。

### 10.2 拆分原则

- 单一职责：承担 2 个以上不相关职责必须拆分；按数据/逻辑/视图/事件边界切分，而非按行数机械切割。
- > 10 行重复提取到 `src/kernel/`（纯规则）或 `src/platform/`（技术能力）或同目录共享模块，禁止 copy-paste。
- 组件原子化：只做一件事；含多个独立 UI 区块必须拆为子组件。

### 10.3 代码复用规则

- 禁止重复实现：新建前 grep 全 `src/` 确认无相同/高度相似功能；相似者合并为唯一实现，删除冗余方。
- 跨文件使用的常量、接口、类型放 `src/constants/` 或 `src/types/`。

### 10.4 拆分验证门禁

1. `tsc -b && vite build` 通过；2. `bun run test` 全绿；3. 涉及 UI 时拆分前后 `jsxToString` 输出 DOM 等价；4. 无循环导入；5. 导入顺序符合 §9.1；6. `bun run check:structure` 通过（FILE_CEILINGS / DIR_CEILINGS 棘轮，不得抬高 ceiling）。

## 11. 目录规划规则（强制）

### 11.1 扁平度上限

- 单个目录的直接子文件（不含子目录）不得超过 20 个；超限按功能域/职责建子目录。
- `src/components/` 新增组件必须按插件域归入子目录，不得继续平铺。
- `bun run check:structure` 对每目录直接子文件数做门禁（DIR_CEILINGS 棘轮，超 20 直接失败）。

### 11.2 子目录划分原则

- 按插件域：≥3 个专属组件的插件建 `components/<plugin-name>/`；按功能层：`src/platform/` 下同类模块超 5 个归入子目录；按页面类型：仅服务特定页面的组件可归 `components/list-page/` 等。
- 子目录命名 kebab-case、语义化，与插件 `getName()` 或功能域对应。

### 11.3 目录变更同步

- 增删/移动子目录必须同步 `ARCHITECTURE.md` §2.1 目录结构总览；移动文件后确认所有导入路径已更新（优先 `lsp rename_file`）。
