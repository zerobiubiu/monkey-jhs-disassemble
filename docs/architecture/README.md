# 架构说明（现状文档）

> 本文描述**当前有效**的系统结构与依赖规则，随系统演进更新。
> 变更记录与历史背景见 `docs/NN-*.md`；不可变决策见 `docs/decisions/`。
> 项目级执行规则（Git、版本、构建门禁）见根目录 `AGENTS.md`。

## 1. 分级与设计裁量

| 维度 | 取值 | 依据 |
| :--- | :--- | :--- |
| 规范级别 | **L3（全域）** | 用户明确决策；与规范 1.2 第 7 条「只在核心域投入完整战术 DDD」冲突，理由与重审条件见 [ADR-0001](../decisions/0001-full-l3-dev-frame.md) |
| 部署形态 | 单文件用户脚本（Modular Monolith） | `vite-plugin-monkey` 打包为单个 `.user.js` |
| 运行时 | Tampermonkey（浏览器扩展沙箱 + 页面 DOM） | JavDB / MissAV 双站 |
| 存储 | 三套异构：IndexedDB（localforage，有事务）、GM 存储（无事务）、Web Locks（锁） | 见 §6 |
| 边界单元 | 插件域（44 个）+ 共享基座（kernel / platform） | 见 §3 |

## 2. 物理结构与逻辑边界的映射

```text
src/
├── main.tsx                 # 组合根（71 行）：只按序调用 bootstrap，不含业务逻辑
├── bootstrap/               # 启动装配（规范 3.3.6）
│   ├── css.ts               #   全局样式注入（占位符填充 / 滚条生成）
│   ├── globals.ts           #   运行时全局挂载（utils / gmHttp / storageManager / …）
│   ├── viewer.tsx           #   图片查看器
│   ├── logger.ts            #   日志控制台 + 全局异常捕获
│   ├── plugins.ts           #   插件注册（按站点拆分）
│   └── boot.ts              #   启动序列（页面判定 → CSS → 迁移 → 插件执行 → 销毁钩子）
├── kernel/                  # 共享内核（9 个）：领域原语与纯规则，**项目内出边为空**
├── platform/                # 平台（80 个）：纯技术能力，**不得依赖业务上下文**
│   ├── storage/             #   持久化（含 rating-cache 子目录）
│   ├── net/                 #   HTTP / WebDAV / 备份加解密 / 同步 API
│   ├── sync/                #   Web Locks、键控队列、意图日志、操作账本、事件 ID
│   ├── runtime/             #   生命周期、特性开关、页面上下文、第三方库
│   ├── ui/                  #   JSX→HTML、样式注入、toast、loading、layer、日志、诊断
│   ├── site/                #   站点选择器注册表、挂载点、CSRF、筛选芯片
│   └── util/                #   DOM / URL / 剪贴板 / 广播等通用工具
├── plugins/<domain>/        # 44 个业务上下文（限界上下文 / 边界模块）
│   ├── <domain>.contract.ts #   唯一公开契约入口（跨域只允许走这里）
│   ├── domain/              #   领域层（仅真实存在时创建：词汇、类型、纯规则）
│   ├── ui/ sync/ server/ …  #   按职责聚合的内部子目录
│   └── <domain>-plugin.tsx  #   插件入口（注册到 PluginManager）
├── components/<domain>/     # 业务视图组件（jsxToString → HTML 字符串）
├── constants/               # 纯常量（共享内核语义）
├── types/                   # 全局类型声明
├── resources/               # SVG 图标等静态资源
└── styles/                  # CSS（?raw 导入，经 injectCss 注入）
```

**路径别名**（单一事实来源 `arch/path-aliases.ts`，三处同步由 `check:alias` 校验）：

`@kernel` `@platform` `@plugins` `@components` `@constants` `@types-app` `@resources` `@styles`

## 3. 上下文清单

完整职责/文件清单见 [`plugin-catalog.md`](../plugin-catalog.md)。按协作关系分三类：

| 类别 | 域 | 说明 |
| :--- | :--- | :--- |
| **核心域（清单/评价/同步）** | `video-lists-tag`、`list-page`、`detail-page-button`、`setting`、`car-status-sync` | 规则密集、状态机复杂、跨上下文最终一致；本次改造重点 |
| **支撑域（列表增强）** | `list-reflow`、`list-reading-status`、`status-tag-filter`、`site-tag-filter`、`other-site`、`rating-display`、`auto-page`、`list-waterfall` 等 | 有业务规则但模型简单，保留边界与契约 |
| **通用/展示域** | `fc2`、`preview-video`、`review`、`related`、`top250`、`new-video`、`history`、`blacklist`、`magnet-hub`、`missav-*` 等 | 以 DOM 适配为主 |

**上下文地图（实际协作边）**：由 `arch/boundary-whitelist.json` 唯一登记，共 **23 条边 / 14 对**，全部 `keep-contract`。禁止新增未登记边。

## 4. 依赖规则与机器门禁

| 规则 | 判定 | 落地 |
| :--- | :--- | :--- |
| R1 结构封闭 | 未解析引用 / 孤立模块 | `.dependency-cruiser.mjs` → `R1-*` |
| R2 依赖方向 | 领域层 → 应用/适配/平台；应用层 → 适配 | `.dependency-cruiser.mjs` → `R2-*` |
| R3 上下文隔离 | 跨域边必须在白名单 | `scripts/check-arch.ts`（双向校验） |
| R4 公开契约 | 跨域引用只允许命中 `<domain>.contract.ts` | `scripts/check-arch.ts` |
| R5 无环 | **运行时**依赖成环（type-only 不计） | `scripts/check-arch.ts`（自建运行时边图 + Tarjan SCC） |
| R6 引用深度 | 相对回溯 > 3 层 | `scripts/check-arch.ts` |
| R7 相对回溯 | 相对回溯 > 1 层 | `scripts/check-arch.ts` |
| R8 共享基座方向 | kernel 出边为空；platform 不依赖业务上下文 | `.dependency-cruiser.mjs` → `R8-*` |
| 组合根唯一 | 仅组合根可 import 出站适配实现 | `.dependency-cruiser.mjs` → `composition-root-exclusive` |

**当前状态**：存量违规 **0**（`arch/arch-baseline.json` 的 `ceilings` 为空）。任何新增违规立即 FAIL。
**CI**：`.github/workflows/quality.yml` 在 push/PR 上执行类型检查、构建、ESLint、Stylelint、全量测试与 6 道门禁，任一失败阻断合并。

**CI**： 在 push/PR 上执行类型检查、构建、ESLint、Stylelint、1044+ 用例与 6 道门禁，任一失败阻断合并。

**负例矩阵**：`tests/arch-gate-negative.test.ts`（10 用例）为 R2/R3/R4/R5/R7/R8 各构造违规夹具，并含一条正例对照，证明门禁真实有效（规范 4.4 第 6 条）。

## 5. 事件与一致性模型

| 通道 | 范围 | 传递 | 可靠性 | 实现 |
| :--- | :--- | :--- | :--- | :--- |
| **领域事件** | 进程内 | `StorageManager.emitCarListChange` 写入提交后同步分发 | best-effort（监听器异常隔离） | `platform/storage/storage-manager.ts` |
| **跨标签页通知** | 同源多标签 | `BroadcastChannel` + 存储修订号 | best-effort | `platform/storage/storage-revision.ts`、`platform/util/broadcast.ts` |
| **集成事件 / Outbox** | 跨上下文 / 跨站 | 意图日志 / 操作账本，恢复时消费 | at-least-once + 去重 | 见 §6 |

规范 5.7 的双通道语义在本项目中的对应物：

- **领域事件**：`car_list` 变更（`eventId` / `occurredAt` / `revision` 齐备，监听器可去重、可判过期）。
- **集成事件**：`sync-intent-journal.ts`（清单意图日志）、`op-sync-records.ts`（网站操作账本）、
  `batch-lists/journal.ts`（批量任务 v2 日志）、`car-status-journal.ts`（跨站快照账本）。

## 6. 原子化与存储缺口（重要）

| 存储 | 事务能力 | 本项目用法 | 规范 6.4 判定 |
| :--- | :--- | :--- | :--- |
| **IndexedDB**（`JAV-JHS` / `JAV-JHS-PersistentData` / `MissAV-CarStatus` / `vlt`） | ✅ 单库事务 | 聚合写入与账本写在同库 | 可满足「聚合与 Outbox 同事务」 |
| **GM 存储**（`GM_setValue`，42 个键 / 26 文件） | ❌ 无事务、无多键原子写 | 单键 JSON 整体覆盖 + 修订号 | **不能**满足同事务；只能「单键合并写入」 |
| **Web Locks** | 不是事务 | 跨标签页读改写串行化 | 仅提供互斥，不提供回滚 |

**聚合边界**：`car_list` 是**单个文档聚合**（整数组一次 `setItem`），因此
「一次事务只修改一个聚合」在本项目中等价于「一次写入只改一个键」。
`withExclusiveLock(CAR_LIST_WRITE_LOCK)` 保证跨标签页读改写不丢更新，
`storageRevision.increment()` 提供单调版本号（乐观判断的基础）。

**明确的缺口**（不可消除，必须登记）：

1. **GM 域无法同事务写 Outbox** —— 采用「单键合并写入 + 意图日志补偿」；
   提交后若进程崩溃，恢复由意图日志承担（`at-least-once`，消费者幂等）。
2. **无数据库唯一约束** —— 幂等键靠「单写者锁 + 账本内 ID 去重 + 修订号」实现；
   并发窗口由 Web Locks 收窄，但跨浏览器实例（不同 profile）不保证。
3. **站点侧写操作不可回滚** —— 网络结果不确定时保留意图日志，下次加载以服务端
   权威状态校准（`vlt-server-recover` 的 `commitAuthoritativeState`）。

## 7. 验证方式

```bash
bun x tsc -b && bun x vite build   # 类型 + 打包
bun run test                       # 92 文件 / 1044 用例
bun run check:structure            # 行数 / 目录扁平度棘轮
bun run check:arch                 # R1–R8 + 白名单 + 棘轮
bun run check:alias                # 别名三处一致
bun run check:docs                 # 文档与代码计数一致
bun run check:selectors            # 站点选择器棘轮
bun run check:version              # 版本号一致
```

真实浏览器验收：`bun run verify:restore:browser`（独立 Chrome 配置，不接触用户数据）。

## 8. 上游档案（archetype）去向

原始单文件脚本与 16 个集成来源脚本**已从工作树移除**，仅保留在 git 历史中：

```bash
git log --diff-filter=D -- archetype                 # 定位删除提交
git show <删除提交>^:archetype/jhs.user.js           # 取回原始主脚本
git show <删除提交>^:archetype/videoListsTag.user.js # 取回某个集成脚本
```

源码中形如「原 `archetype/jhs.user.js` L5144」的注释属**历史溯源坐标**，
路径已不存在，按上述方式从 git 历史取回对照物。MIT 归属声明见根 `README.md`
与 `LICENSE`。
