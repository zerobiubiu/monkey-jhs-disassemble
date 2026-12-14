# 项目 Agent 执行规则（JavDB Power Tools）

> 本文件只规定 agent 在本仓库**怎么做**：文档分工、开工检查、Git、版本、文档同步、验证、架构边界、集成流程、代码风格与结构约束。
> 系统结构、目录与模块职责、启动序列、设置弹窗架构、依赖与一致性模型、构建配置等**架构事实**见 [`ARCHITECTURE.md`](ARCHITECTURE.md)。
> 文档索引、文档规范与文档要求见 [`docs/README.md`](docs/README.md)；产品定位与视觉约束见 [`PRODUCT.md`](PRODUCT.md)、[`DESIGN.md`](DESIGN.md)。

## 1. 文档分工与阅读顺序

| 文档 | 只写什么 | 什么时候改 |
| :--- | :--- | :--- |
| `AGENTS.md` | agent 执行规则：流程、禁令、门禁、代码与结构规范 | 规则变化时 |
| `ARCHITECTURE.md` | 当前有效的架构事实：目录、启动序列、模块职责、依赖/一致性模型、构建配置 | 结构/架构/配置/插件变化时（§7） |
| `docs/README.md` | 文档索引、文档规范与文档相关要求 | 新增/调整文档时 |
| `docs/plugin-catalog.md` | 插件与共享基座模块清单（机器校验数据落点） | 增删插件/模块时 |
| `docs/modules/*.md` | 有内部结构的插件域声明卡 | 域文件/契约/协作边/测试变化时 |
| `docs/architecture/tech-debt.md` | 技术债登记（唯一登记处） | 新增/还清债务时 |
| `PRODUCT.md` / `DESIGN.md` | 产品定位与设计原则 / 视觉设计系统 | 产品/视觉变化时 |

- 执行规则写进本文件，架构事实写进 `ARCHITECTURE.md`，文档规范与索引写进 `docs/README.md`；三者不互相复制长文。
- 历史变更文档（`docs/01`–`docs/155`）与 `CHANGELOG.md` 保留当时事实，不回改；**当前规则以本文件为准，当前架构以 `ARCHITECTURE.md` 为准**。
- 阅读顺序：本文件 → `ARCHITECTURE.md` → `docs/README.md` → 任务相关 `docs/NN-*.md`、`docs/modules/<domain>.md`；涉及界面新增或改版先读 `PRODUCT.md`、`DESIGN.md`。

## 2. 开工前检查

- 查看工作区状态（`git status` / 分支 / 最近提交）；尊重已有未提交改动，禁止擅自丢弃、覆盖或 stash。
- 验证命令从项目自身发现（`README` → `package.json` scripts → 配置 → CI），按影响范围选最低充分级别（§6）。
- 修改代码前理解调用关系与影响范围：先读 `ARCHITECTURE.md` 对应章节、目标域声明卡 `docs/modules/<domain>.md`（若有）及相关 `docs/NN-*.md`；改动前查约定、决策与避坑红线。

## 3. Git 操作规则（已确认）

- 默认只在当前分支做本地修改和验证；未经用户明确要求，不提交、推送、切分支、合并、变基或打标签。
- 修改前检查工作区，保留已有未提交改动；禁止擅自丢弃、覆盖或 stash。
- 提交须按逻辑变更分组，沿用既有 `fix(scope): 简体中文说明` 等格式；不纳入凭据、依赖目录、构建产物或个人备份文件。
- 项目版本继续按 §4 执行，源码修复递增 patch 并同步两处版本与 `CHANGELOG.md`。

## 4. 版本号规则（强制）

**每次修改 `src/` 下的源码内容（功能逻辑、CSS、类型、插件等）时，必须同步递增 `vite.config.ts` 中 `userscript.version` 的 patch 位。**

- 格式 `major.minor.patch`：patch = 修 bug/小改动/优化；minor = 新增插件/功能模块/较大变更（patch 归零）；major = 架构级重构/不兼容（minor/patch 归零）
- 纯文档修改（`docs/` 下 `.md`、纯 `AGENTS.md` / `ARCHITECTURE.md` 修改）、`vite.config.ts` 自身构建配置（不改源码逻辑）均不递增
- 仅改测试（`tests/`、`vitest.config.ts`、`package.json` 的 scripts/deps/version）不递增 `userscript.version`
- `package.json` 的 `version` 须与 `userscript.version` 保持同步（同步属元数据修正、不另行递增；`bun run check:version` 校验漂移）
- **时机**：代码修改完成、`tsc -b && vite build` 验证通过后，在最终回复前递增
- **验证**：构建产物 userscript 头部 `@version` 应与 `vite.config.ts` 一致
- 版本权威与构建配置说明见 `ARCHITECTURE.md` §5.1

## 5. 文档同步要求（强制）

- 文档索引、编号规则、文档类型/状态/元数据与写作要求全部以 [`docs/README.md`](docs/README.md) 为准。
- **每次修改 `src/` 下的源码（功能逻辑、bug 修复、优化、插件增删等）时，必须在回复用户前同步编写 `docs/NN-描述.md`**：小变更可合并到同一份并说明合并了哪些变更，大变更独立成文；须含背景、方案、实施（修改文件清单）、执行验证记录、后续验证建议；同时更新 `docs/README.md` 索引与 `CHANGELOG.md`。
- 新增/删除插件或共享基座模块：同步更新 `docs/plugin-catalog.md`、`ARCHITECTURE.md` 的插件/模块计数，以及对应 `docs/modules/<domain>.md`（若有），并运行 `bun run check:docs`。
- 新增/删除/重命名源文件、插件、子目录或架构调整：按 §7 同步更新 `ARCHITECTURE.md`。
- 历史变更文档与 `CHANGELOG.md` 记录已执行事实，不回改正文；后续变化另建文档并标注替代关系。

## 6. 验证与门禁

- 按影响范围选**最低充分**级别：静态检查 → 受影响模块的定向测试 → 构建/编译 → 集成/E2E/迁移 → 全量。跨模块、核心业务逻辑、公共 API、DB Schema、并发异步属高风险，提高等级。
- 验证失败或无法执行时，必须说明：不能执行什么、为什么、做了哪些替代验证、残余风险。
- 常用命令（完整说明见 `ARCHITECTURE.md` §5.4）：
  - 构建/门禁：`bun run build`（`tsc -b && vite build`）· `bun run lint` · `bun run lint:css` · `bun run test`
  - 独立门禁：`bun run check:structure` · `check:arch` · `check:alias` · `check:docs` · `check:selectors` · `check:version`
  - 浏览器验收：`bun run verify:restore:browser` · `bun run verify:userscript:e2e` · `bun run dev:sandbox`
- 以上 check / verify 命令**均不接入** build / lint / test。
- UI 改动必须验证实际界面（真实浏览器或项目仿真站点）；无法验证时说明限制与替代证据。

## 7. 架构文档维护与边界约束

- 架构事实只写 `ARCHITECTURE.md`，本文件不复制；两者互相链接但不重复正文。
- **更新 `ARCHITECTURE.md` 的时机**：
  - 新增/删除/重命名源文件、子目录、插件或核心模块（同步 §2 目录结构、§3 模块计数）
  - 修改核心架构（`main.tsx` 启动序列 / PluginManager / BasePlugin / 依赖规则 / 一致性协议）
  - 新增/移除第三方库、修改构建配置（`vite.config.ts` / `tsconfig*.json` / `vitest.config.ts`）
  - 每次集成新独立脚本后（§8）
- 架构边界以 `ARCHITECTURE.md` §4.1 的 R1–R8 为准（`bun run check:arch` 强制）；跨层引用一律用别名（§9.1）；kernel 出边为空；platform 不依赖业务上下文；跨域引用只允许命中 `<domain>.contract.ts` 或 `arch/boundary-whitelist.json` 登记的边，禁止新增未登记边。
- `docs/plugin-catalog.md` 的插件/模块集合与计数由 `bun run check:docs` 校验；改动后保持 `ARCHITECTURE.md` 计数与 `docs/modules/` 声明卡同步。
- 修改设置面板前先读 `ARCHITECTURE.md` §3.8。

## 8. 独立脚本集成流程

原 `.agents/skills/userscript-integration/` 已归档到 git 历史，可用 `git log --diff-filter=D -- .agents` 找回。集成流程：

1. 6 维度调研（站点 / GM_API / 数据源 / 事件源 / 网络 / 主项目冲突）
2. 冲突排查（grep 关键操作符到 `src/`）
3. 模块拆分（单文件或子目录）
4. 编码（`BasePlugin` 子类 + `initCss` + `handle`）
5. 注册（`src/bootstrap/plugins.ts` + `src/plugins/plugin-registry.ts`）并同步 `docs/plugin-catalog.md`、`docs/modules/`（若有）与 `ARCHITECTURE.md`
6. 编写 `docs/NN-描述.md`（规范见 `docs/README.md`）并更新索引
7. 验证（`bun run build` + 按影响面运行 `test` 与相关门禁）

## 9. 代码风格与一致性约定（强制）

以下约定由历史文档确立，所有 agent 编辑 `src/` 时必须遵守；违反即视为缺陷。

### 9.1 导入顺序（六组，组间空行）

每个模块顶部 import 按下列顺序分组，组间空一行；副作用导入（`import '@platform/runtime/libs'`
无绑定）若有则**恒居首位**：

1. 外部类型导入：`import type { ... } from 'react'` 等
2. 共享内核：`@kernel/*`、`@constants/*`（含类型导入）
3. 平台：`@platform/*`（含类型导入）
4. 本地插件：`@plugins/<本域>/*` 与 `./base-plugin`
5. 跨域契约与组件：`@plugins/<他域>/<他域>.contract`、`@components/*`、`@types-app/*`
6. 样式：`@styles/*.css?raw` **恒居末位**

**跨层引用一律用别名**（`@kernel` / `@platform` / `@plugins` / `@components` / `@constants` /
`@types-app` / `@resources` / `@styles`）；同目录互引可用 `./x`，但**禁止 `../` 回溯超过一层**
（R7 门禁强制）。别名定义见 `arch/path-aliases.ts`（单一事实来源）。

重排导入时**只改行序与空行分组，绝不增删/改名/改路径**；tsc 的 `noUnusedLocals`
与未定义名检查是导入完整性的硬安全网。

### 9.2 日志分层：clog vs console（含 devtools 跟踪例外）

`clog.addLog` **从不写 console**，仅推入页内面板；仅 `error()` 额外 `console.error()`——
`clog.log/warn/debug` 仅面板可见（与原始 jhs 日志器一致，**不得**加 console 转发造成
devtools 刷屏）。`clog` **没有 `.info()` 方法**（仅 log/error/warn/debug），禁止写 `clog.info(...)`。
项目自有代码的错误/恢复路径用 `clog.error`。

**例外——集成脚本的 devtools 跟踪保留 `console.*`**：源自独立油猴脚本的模块使用有意的
`${LOG}`/`%c` 模板 `console.log/warn`（如 car-status-logger、rating-utils）。改成 clog 会
**静默丢失 devtools 同步诊断输出**，违反零偏差。结论：集成脚本保留原生 devtools 跟踪，
项目自有代码用面板 clog。

### 9.3 toast 安全：show.error 必须传字符串

`show.error/ok/success/info` 期望字符串。禁止直传 Error 对象或 `e.message || e`
（非 Error 拒绝值渲染为 `[object Object]`）。统一写法：
`show.error('描述: ' + (e instanceof Error ? e.message : String(e)))`。

### 9.4 z-index 层级（设计令牌）

layer.js 的 z-index **无上限递增**（每次开弹窗 +1、mousedown +1）。`design-tokens.css`
定义两级，**禁止**再出现散落的 `9999`/`99999999`/`9999999999` 字面量：

- `--jhs-z-page: 9999`：页面内元素（back-to-top / load-all / 瀑布流按钮 / tag 下拉）
- `--jhs-z-top: 999999999`：above-layer 层（tooltip / loading / logger / fc2 / visit-history）

### 9.5 CSS 类名前缀

插件专属类必须加 `jhs-` 或插件专属前缀（如 video-lists-tag 用 `jhs-vlt-`），避免与
站点/框架/其他插件冲突。同一通用名（如 `.menu-btn`）**不得**在多个注入同一 head 的
样式表中以冲突声明重复定义——按上下文拆为不同前缀名（`.jhs-toolbar-menu-btn` / `.jhs-setting-menu-btn`）。

### 9.6 审计方法论

对全树做一致性审计时**禁止静默截断**（如「每维最多 20 条」会掩盖真实表面）；必须
无上限扫描，完整发现持久化到 `local://` 后再按发现数装箱为互不相交的并行编辑组。
审计→执行链路引入的 `console.log/warn`→`clog.log/warn` 转换，须先用 §9.2 的跟踪例外
复核，必要时窄范围回退。

### 9.7 零硬编码 HTML 边界（强制）

`src/` 内禁止以字符串字面量编写 **UI 模板**（按钮/弹窗/卡片/表格/列表项等多元素结构）；
必须为 `src/components/*.tsx` React 组件，经 `jsxToString` 渲染为 HTML 字符串
（`.ts` 调用方用 `*Html()` 便捷辅助，如 `logColoredHtml`）。判定与豁免：

- **违规**：字符串被解析进 DOM——`innerHTML =`、jQuery `.html()/.append()/.prepend()/.after()/.before()`、`$( '<...>' )` 拼接——且非 sanctioned 常量
- **豁免（needle）**：对 DOM 派生文本做 `.indexOf/.includes/.startsWith/.match/.test` 的字面量（不生成元素）
- **不在范围**：jQuery `$( '<tag>' )` 元素构造（createElement 等价）；sanctioned 数据常量（经 `dangerouslySetInnerHTML` 注入的 SVG/CSS 命名常量）

审计按四类（违规 / needle 豁免 / jQuery 构造 idiom / sanctioned 常量）逐条 triage，
**禁止**把 jQuery 元素构造 idiom 计为违规而空转改写。

## 10. 大文件拆分与代码复用规则（强制）

以下规则对所有 agent 编辑 `src/` 时强制生效；违反即视为缺陷。

### 10.1 单文件行数上限

- **硬上限**：单个 `.ts`/`.tsx` 文件不得超过 **800 行**（含注释与空行）。
- **软上限**：超过 **500 行**的文件必须在下一次触及该文件时评估拆分可行性，并在 doc 中记录结论（拆分 or 不拆 + 理由）。
- 新增代码时，若添加后文件将超过 500 行，**必须先拆分再添加**，不得先添加后补拆。

### 10.2 拆分原则

- **单一职责**：一个文件承担 2 个以上不相关职责（如「数据获取 + UI 渲染 + 事件绑定 + 状态管理」）必须拆分。
- **按职责边界切分**：优先按「数据层 / 逻辑层 / 视图层 / 事件层」切分，而非按行数机械切割。
- **提取共享逻辑**：>10 行重复必须提取为 `src/kernel/`（纯规则）或 `src/platform/`（技术能力），或同目录共享模块，禁止 copy-paste 式重复。
- **组件原子化**：组件只做一件事；含多个独立 UI 区块（如 9 个面板）必须拆为子组件。

### 10.3 代码复用规则

- **禁止重复实现**：新建前 grep 全 `src/` 确认无功能相同/高度相似的函数/组件；发现相似功能合并为唯一实现，删除冗余方。
- **共享常量/类型**：跨文件使用的常量、接口、类型必须放 `src/constants/` 或 `src/types/`，不得多处重复定义。

### 10.4 拆分验证门禁

每次拆分操作必须满足：
1. `tsc -b && vite build` 通过
2. `bun run test` 全绿
3. 拆分前后 `jsxToString` 输出 DOM 等价（若涉及 UI）
4. 无循环导入
5. 导入顺序符合 §9.1
6. `bun run check:structure` 通过——大文件行数/目录扁平度机械门禁（scripts/check-structure.ts，FILE_CEILINGS/DIR_CEILINGS 棘轮，不得抬高 ceiling）

## 11. 目录规划规则（强制）

### 11.1 扁平度上限

- 单个目录下的**直接子文件**（不含子目录）不得超过 **20 个**；超限必须按功能域/职责创建子目录归类。
- `src/components/` 已超限——新增组件必须按插件域归入子目录（如 `components/setting-panels/`、`components/fc2/`），不得继续平铺。
- 机械执行：`bun run check:structure` 对每目录直接子文件数做门禁（DIR_CEILINGS 棘轮），超 20 的新增直接失败。

### 11.2 子目录划分原则

- **按插件域**：插件若 ≥3 个专属组件，建 `components/<plugin-name>/` 子目录。
- **按功能层**：`core/` 下某类模块超过 5 个（如网络请求相关）应归入子目录。
- **按页面类型**：仅服务特定页面的组件可归入 `components/list-page/`、`components/detail-page/` 等。
- **子目录命名**：kebab-case，语义化，与插件 `getName()` 或功能域对应。

### 11.3 目录变更同步

- 新增/删除/移动子目录时，必须同步更新 `ARCHITECTURE.md` §2.1 目录结构总览。
- 移动文件后必须确认所有导入路径已更新（优先使用 `lsp rename_file`）。
