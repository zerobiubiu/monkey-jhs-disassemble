# v2.0.0–v2.0.1：按统一规范重构架构（P0–P8）与遗留收敛

- **状态**：已执行
- **版本**：1.53.8 → 2.0.0（major：架构级重构）→ 2.0.1（patch：遗留收敛）
- **影响范围**：全仓库（`src/` 目录结构、依赖方向、门禁、文档体系）
- **前置文档**：[`decisions/0001-full-l3-dev-frame.md`](decisions/0001-full-l3-dev-frame.md)、[`decisions/0002-contract-and-cycle.md`](decisions/0002-contract-and-cycle.md)
- **架构现状**：[`architecture/README.md`](architecture/README.md)

## 1. 背景

按《软件项目结构与架构设计统一规范》重构。改造前实测问题：

| 问题 | 实测 |
| :--- | :--- |
| 共享内核与平台混居 | `src/core/` 71 文件，`constants → core`、`core → components` 反向边 |
| 无公开契约 | 跨插件域运行时边 67 条 / 23 对，全部直引内部实现 |
| 运行时环 | vlt 三方环（`vlt-server ⇄ vlt-checkbox ⇄ vlt-server-recover`） |
| 相对回溯 | 442 处 `../../`（其中 37 处三层） |
| 组合根过载 | `main.tsx` 443 行，含 CSS 生成、查看器、日志、异常捕获、44 插件注册与启动编排 |
| 无依赖门禁 | 4 个 check 脚本均不检查依赖方向/环/契约 |
| 测试基线不干净 | Node 26 jsdom 无 `localStorage`，30 个存量失败 |

## 2. 方案与实施

### P0 门禁先行

- 新增 `.dependency-cruiser.mjs`（R1/R2/R5/R8 + 组合根唯一性，`tsPreCompilationDeps: false`）。
- 新增 `scripts/check-arch.ts`：R3/R4 精确判定 + **白名单双向校验** + 自建运行时边图 + Tarjan SCC（R5）+ R6/R7 + 棘轮基线。
- 新增 `arch/boundary-whitelist.json`：67 条边逐条裁决（处置方式 / 理由 / 到期阶段）。
- 新增 `arch/arch-baseline.json`：存量棘轮，**最终收敛为空**。
- 新增 `tests/arch-gate-negative.test.ts`：R2/R3/R4/R5/R7/R8 各负例 + 正例对照，**10 用例**。
- 修复 30 个存量测试失败：新增 `tests/helpers/storage-stub.ts` 统一 `localStorage` 替身。

### P1 共享基座二分 + 路径别名

- `src/core/` 71 文件 → `src/kernel/`（9）+ `src/platform/`（78，含 7 子目录）。
- 新增 `arch/path-aliases.ts`（单一事实来源）+ 8 个别名；`tsconfig.app.json` / `vite.config.ts` / `vitest.config.ts` 三处同步。
- 新增 `scripts/check-alias.ts` 校验漂移与目标目录存在性。
- 迁移器改写 **1393 处** import；`R7` 155 → **0**。
- 9 个技术性 UI 片段从 `components/` 下沉 `platform/ui/`（`R8` 清零）。

### P2 组合根提纯

- `main.tsx` 443 → **71 行**；新增 `src/bootstrap/`：`css.ts` / `globals.ts` / `viewer.tsx` / `logger.ts` / `plugins.ts` / `boot.ts`。
- 启动顺序逐条注释依据（页面判定先于 CSS、迁移失败不阻断、缓存分流失效等）。

### P3/P5 共享件下沉、domain 层与破环

- 7 个共享模块下沉：`dpb-list-merge`→`kernel/list-merge`、`rating-cache/config/utils`→`platform/storage/rating-cache/`、`rating-locks`/`op-sync-records`→`platform/sync/`、`sync-common`→`platform/net/javdb-sync-api`。
- `BATCH_SIDE_CLASS` → `constants/list-page.ts`。
- `video-lists-tag` 重组 `ui/`、`sync/`（扁平度合规）。
- 9 个域建真实存在的 `domain/`（词汇/类型/纯规则），**不建空模板目录**。
- vlt 运行时环以**端口 + 适配器**反转（`server/vlt-server-port.ts`），`R5` **1 → 0**。

### P4 公开契约

- 9 个域生成 `<domain>.contract.ts`：显式命名导出（**无 `export *`**），只导出被跨域使用的符号。
- 49 条跨域 import 改走契约；`R4` **35 → 0**；跨域边 **67 → 24 条 / 15 对**。

### P7 原子化

- `CarListChangeEvent` 增加 `eventId` / `occurredAt` / `revision`（规范 5.7）。
- `StorageManager` 单槽回调 → **多播监听器集合**（`addCarListChangeListener` 可取消；`setCarListChangeCallback` 保留兼容）。
- 监听器异常**隔离**（best-effort，不影响已提交写入与其他监听器）。
- 新增 `platform/sync/event-id.ts`（`crypto.randomUUID` 缺失时回退）。
- 新增 `tests/car-list-domain-events.test.ts`（6 用例）锁定四条不变量。
- GM 存储无事务/无唯一约束的缺口登记于 ADR-0001 §3.3。

### P8 治理与端到端

- `docs/architecture/README.md`（现状）、`change-simulations.md`（6 类模拟）。
- `docs/decisions/0001`、`0002`（ADR）。
- 22 个域 `MODULE.md`（文件清单 / 契约导出 / 实际协作边 / 相关测试）。
- `tests/e2e/`：仿真 JavDB 列表/详情 + MissAV 列表夹具 + CDP 冒烟（3 页 / 12 断言）。

## 3. 实施（改动文件清单）

**新增**
- `.dependency-cruiser.mjs`
- `arch/path-aliases.ts`、`arch/boundary-whitelist.json`、`arch/arch-baseline.json`
- `scripts/check-arch.ts`、`scripts/check-alias.ts`
- `src/bootstrap/{css.ts,globals.ts,viewer.tsx,logger.ts,plugins.ts,boot.ts}`
- `src/kernel/*`（9）、`src/platform/**`（78）
- `src/plugins/*/<domain>.contract.ts`（9）
- `src/plugins/video-lists-tag/server/vlt-server-port.ts`
- `src/constants/list-page.ts`
- `src/platform/sync/event-id.ts`
- `tests/helpers/storage-stub.ts`、`tests/arch-gate-negative.test.ts`、`tests/car-list-domain-events.test.ts`
- `tests/e2e/{run-userscript-smoke.ts,fixtures/*.html}`
- `docs/architecture/*`、`docs/decisions/*`、22 份 `MODULE.md`

**删除**
- `src/core/**`（全部迁移）
- `tests/zz-*` 临时探针（重构期一次性）

**修改**
- `src/main.tsx`（443 → 71 行）
- `src/types/globals.d.ts`（Window 接口合并；路径更新）
- `vite.config.ts` / `vitest.config.ts` / `tsconfig.app.json`（别名）
- `package.json`（新增 `check:arch` / `check:alias` / `verify:userscript:e2e`；devDeps `dependency-cruiser` / `madge`；version 2.0.0）
- `scripts/check-doc-catalog.ts`、`scripts/check-site-selectors.ts`（路径与口径）
- `scripts/site-selector-baseline.json`（键迁移，计数只降不升）
- `docs/plugin-catalog.md` §2（kernel/platform 结构与计数）
- `docs/README.md`（架构/决策索引）
- `AGENTS.md`（§2 目录、§3.1 组合根、§3.4 共享基座、§3.8 工具链、§9.1 导入顺序）
- 多个测试文件（`vi.mock` 路径、事件形状断言、中断注入点）

## 4. 结果（度量）

| 指标 | 改造前 | 改造后 |
| :--- | ---: | ---: |
| 跨域运行时边 | 67 条 / 23 对 | **24 条 / 15 对**（全走契约） |
| R4 契约违规 | 35 | **0** |
| R5 运行时环 | 1 个 SCC / 3 文件 | **0** |
| R7 相对回溯 | 155 处 | **0** |
| R8 基座方向违规 | 10 | **0** |
| 存量违规基线 | 297 条 | **0 条（基线为空）** |
| `main.tsx` 行数 | 443 | **71** |
| 测试 | 88/90 文件（30 失败） | **92 文件 / 1044 用例全绿** |

## 5. 执行验证记录

### 执行环境

- 平台：win32 10.0.26300 x64；Shell：Git Bash
- 运行时：Bun 1.4.5 / Node v26.14.0
- 构建：Vite 8 + vite-plugin-monkey 8；TypeScript 6（strict）
- 浏览器（端到端）：本机 Chrome（隔离临时 profile，全程离线）

### 验证命令与实际输出

| 命令 | 输出 |
| :--- | :--- |
| `bun x tsc -b --force` | 退出码 0（无输出） |
| `bun x vite build` | `dist/monkey-jhs-disassemble.user.js 1,541.03 kB │ gzip: 396.11 kB`；`✓ built` |
| `bun run test` | `Test Files 92 passed (92)`；`Tests 1044 passed (1044)` |
| `bun run check:structure` | `OK (451 files, 97 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)` |
| `bun run check:arch` | `OK (511 modules, 450 source files; 跨域边 24 条 / 15 对全部登记; 存量违规 0 条均在基线内)` |
| `bun run check:alias` | `OK (8 个架构别名在 tsconfig.app.json / vite.config.ts / vitest.config.ts 三处一致)` |
| `bun run check:docs` | `OK (44 plugins [5 flagged], 87 core files)` |
| `bun run check:selectors` | `OK (79 files, 237 literals; 12 file(s) below baseline — 可下调基线)` |
| `bun run check:version` | `OK (userscript 2.0.0 = package.json 2.0.0)` |
| `bun run verify:userscript:e2e` | `PASS（3 个页面 / 12 项断言）` |

### 验证结论

- 全部类型检查、构建、单元测试、6 道门禁、端到端冒烟通过。
- 结构重构未改变行为：改造期间每次迁移后 `bun run test` 均保持全绿；产物仅因跨模块导出名保留增加约 1 KB。
- 门禁被负例矩阵证明真实有效（不是恒绿）。

### 已知限制

1. **GM 存储无事务**：无法满足「聚合 + Outbox 同事务」字面要求，采用单键合并写入 + 意图日志补偿（ADR-0001 §3.3 登记）。
2. **无数据库唯一约束**：幂等靠锁 + 账本 ID 去重；跨浏览器 profile 不保证。
3. **端到端冒烟是启动级**：夹具只覆盖增强层依赖的最小 DOM，`GM_xmlhttpRequest` 为空实现；不能替代真实站点人工验收。
4. **全域 L3 与规范裁量冲突**：规范推荐「仅核心域 L3」，本次按用户决策全域执行，成本与重审条件见 ADR-0001。
5. **AOCI 认知索引未更新**：本次会话未提供 `aoci_*` 工具，`aoci.txt` 与大规模目录变更可能不一致，需在可用会话中重跑维护。

## 6. 后续验证建议

1. 真实站点人工验收：JavDB 列表页（筛选栏/批量条/推荐浮层）、详情页（快捷评价条/清单面板）、MissAV 列表（卡片元信息/筛选栈）。
2. 关注 vlt 端口注册：若控制台出现「vlt 服务器变更端口尚未装配」，说明 `vlt-server` 未被加载（检查插件注册链）。
3. 择机把 `domain/` 扩展到其余域；扩展前先补该域纯规则的测试。
4. 按 ADR-0001 的重审条件复核全域 L3 的维护成本。

## 7. v2.0.1：遗留收敛（并入本文）

> 原独立文档 `85-architecture-backlog-closure.md` 记录的是同一轮重构的收尾，
> 按「小改并入同一份并说明合并了哪些变更」的文档规则并入本文。

### 7.1 背景

v2.0.0 完成后体检发现 11 项遗留：CI 只构建不验证、未使用的 `madge`、5 条非
`keep-contract` 跨域边、7 个零测试域、6 个 >500 行文件、缺少技术债登记等。

### 7.2 修复

| 项 | 做法 | 结果 |
| :--- | :--- | :--- |
| CI 只构建不验证 | 新增 `.github/workflows/quality.yml`：类型 → 构建 → ESLint → Stylelint → 测试 → 6 门禁，push/PR 阻断 | 门禁进 CI |
| 未使用依赖 | 移除 `madge`（仅用 dependency-cruiser） | 依赖收敛 |
| `list-page → status-tag-filter / site-tag-filter / other-site` | 新增只读门面 `plugins/filter-surface/filter-surface.contract.ts`，list-page 只依赖门面 | 3 条直连消失 |
| `setting → list-page` | 新增 `platform/sync/op-sync-control.ts` 端口，list-page 注册实现 | 边消失 |
| `fc2-by-123av → fc2-123av` | by-123av 插件并入 `fc2-123av/` 域 | 边消失；该域无跨域消费者，契约删除 |
| 7 个零测试域 | 新增 3 个测试文件 / 21 用例（`preview-quality-and-waterfall-links`、`list-reading-status-sort`、`fc2-123av-parse-cards`、`history-blacklist-newvideo-data`） | 覆盖补齐 |
| 6 个 >500 行文件 | 拆出 8 个职责模块（见 §7.3） | 最大 780 → 472 |
| 技术债无登记 | 新增 `docs/architecture/tech-debt.md`（TD-01…TD-11） | 债务可追踪 |
| 选择器基线 | 按实测重建（路径重分布，总数仍 237） | 棘轮不放松 |

### 7.3 大文件拆分清单

| 原文件 | 原行数 | 拆分后 |
| :--- | ---: | :--- |
| `car-status-sync/car-status-db.ts` | 651 | 377 + `car-status-db-io.ts` 296 |
| `car-status-sync/missav-status-tag-plugin.ts` | 780 | 472 + `missav-sync-menus.ts` 166 + `missav-status-consume.ts` 254 |
| `detail-page-button/dpb-list-merge-ui.ts` | 582 | 404 + `dpb-list-merge-dom.ts` 233 |
| `detail-page-button/dpb-list-panel.tsx` | 511 | 463 + `dpb-list-panel-notice.ts` 62 |
| `detail-page-button-plugin.tsx` | 524 | 435 + `dpb-menu.tsx` 127 |
| `setting-plugin.tsx` | 509 | 457 + `setting/setting-autobackup.ts` 52 |

拆分原则：按职责切分；跨文件依赖保持单向；类内保留同名薄委托，调用方零改动。

### 7.4 清理与整合（同批）

- 删除迁移遗留空目录：`src/core/**`（7 个空子目录）、`src/components/log/`、测试夹具中一个空目录。
- 去重：`SERIAL_CHANGE_GAP_MS` 由 `dpb-list-merge-ui` 与 `-dom` 各存一份改为单点定义 + 复用。
- 收敛死导出：`dpb-list-merge-dom` 中 4 个仅内部使用的 helper 去掉 `export`。
- 删除无跨域消费者的 `fc2-123av.contract.ts`（同域直接引用实现文件）。
- 补 `src/plugins/filter-surface/MODULE.md`；修正 `fc2-123av/MODULE.md`。
- 修正当前状态文档中的过期路径：`AGENTS.md`（共享逻辑提取位置）、`PRODUCT.md`（选择器注册表）、
  `README.md`（目录结构与共享基础设施）、`docs/plugin-catalog.md`（说明与校验口径）。
- 历史变更文档（`docs/01`–`83`）中出现的 `src/core` 属当时事实，**不回改**。
- 文档整合：v2.0.1 记录并入本文（原 `85-architecture-backlog-closure.md` 删除），`arch/` 两个 JSON 的历史说明精简为当前规则。

### 7.5 结果

| 指标 | v2.0.0 | v2.0.1 |
| :--- | ---: | ---: |
| CI 验证 | 仅构建 | 类型 + 构建 + lint + 测试 + 6 门禁 |
| 跨域边（非 keep-contract） | 5 条 | **0** |
| 跨域边总数 | 24 条 / 15 对 | **23 条 / 14 对** |
| 零测试域 | 7 | **0** |
| 测试用例 | 1044 | **1073**（96 文件） |
| >500 行文件 | 6 | **0** |
| 技术债登记 | 无 | **11 项** |

### 7.6 验证记录（v2.0.1）

| 命令 | 输出 |
| :--- | :--- |
| `bun x tsc -b --force` | 退出码 0 |
| `bun x vite build` | `1,540.98 kB │ gzip: 396.76 kB`；`✓ built` |
| `bun run test` | `Test Files 96 passed`；`Tests 1073 passed` |
| `bun run lint` / `lint:css` | 0 errors / 0 warnings |
| `check:structure` | `OK (458 files, 89 dirs; 0 file-ceilings)` |
| `check:arch` | `OK (519 modules; 跨域边 23 条 / 14 对全部登记; 存量违规 0)` |
| `check:alias` / `check:docs` / `check:selectors` | 全部 OK |
| `check:version` | `2.0.1 = 2.0.1` |
| `verify:userscript:e2e` | `PASS（3 个页面 / 12 项断言）` |

**已知限制**：CI 工作流未在 GitHub Actions 实跑（步骤与本地验证命令逐条一致）；
技术债 TD-01/02/03/09 仍开放（见 `tech-debt.md`）。
