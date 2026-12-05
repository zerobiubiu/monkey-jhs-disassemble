# ADR-0002：跨域契约化与运行时环破解

- **日期**：2026-12-05
- **状态**：已采纳
- **影响范围**：`src/plugins/**`、`src/kernel`、`src/platform`、`arch/boundary-whitelist.json`

## 1. 背景

重构前实测（depcruise + 独立脚本交叉验证）：

- 跨插件域**运行时**边 **67 条 / 23 对**，全部直引内部实现文件（无任何契约入口）。
- 文件级依赖环 117 条，其中 **type-only 环占绝大多数**（`PluginMap` 类型注册表与
  `BasePlugin` 的 `import type` 互引）；**运行时环只有 1 个**：
  `vlt-server ⇄ vlt-checkbox ⇄ vlt-server-recover`（3 文件）。
- 7 个共享模块寄居在业务域内被 3–4 个域直引（`dpb-list-merge`、`rating-cache`、
  `rating-locks`、`sync-common`、`op-sync-records`、`BATCH_SIDE_CLASS` 等）。

## 2. 决策

### 2.1 共享件下沉（规范 4.3 第 2 步）

| 模块 | 原位置 | 新位置 | 判据 |
| :--- | :--- | :--- | :--- |
| `dpb-list-merge` | detail-page-button | `kernel/list-merge.ts` | 纯逻辑（序号解析/归组/容量路由），零 IO，3 域 8 处引用 |
| `rating-config` / `rating-utils` / `rating-cache` | rating-display | `platform/storage/rating-cache/` | 持久评分缓存 + 配置 + 归一化，只依赖 kernel/constants/platform |
| `rating-locks` | setting/jhs-sync | `platform/sync/rating-locks.ts` | 只依赖队列与锁原语，3 域引用 |
| `op-sync-records` | setting/jhs-sync | `platform/sync/op-sync-records.ts` | GM 记账本，零项目依赖 |
| `sync-common` | setting/jhs-sync | `platform/net/javdb-sync-api.ts` | 站点 HTTP/CSRF/videoId 工具 |
| `BATCH_SIDE_CLASS` | list-page | `constants/list-page.ts` | 纯 CSS 类名常量，2 域直引 |

### 2.2 契约化（规范 4.3）

为 9 个被跨域消费的域生成 `<domain>/<domain>.contract.ts`：
`video-lists-tag`、`car-status-sync`、`list-page`、`detail-page-button`、`other-site`、
`site-tag-filter`、`status-tag-filter`、`fc2-123av`、`fc2-by-123av`。

- 只导出**已被跨域实际使用**的符号（显式命名导出，**不使用 `export *`**）；
- 导入方仅改 specifier，符号集合不变 —— 任何漏导出会被 `tsc -b` 立即发现；
- 剩余 24 条跨域边全部命中契约入口（`R4-public-contract` 违规 0）。

### 2.3 运行时环破解（规范 4.3 第 4 步「端口 + 适配器」）

`vlt-checkbox → vlt-server` 反转为端口：

```text
              ┌──────────────────────────────┐
              │ server/vlt-server-port.ts    │   只声明类型 + 可控实现槽（零依赖）
              └───────────▲──────────┬───────┘
     registerServerMutation │          │ enqueueServerCheckboxMutation
              ┌────────────┴──────┐   │
              │ sync/vlt-server   │   │   （不再 import vlt-checkbox 之外的反向边）
              └───────────────────┘   │
              ┌───────────────────────▼──┐
              │ sync/vlt-checkbox        │
              └──────────────────────────┘
```

`vlt-server` 在模块初始化时注册真实实现；调用点全部发生在用户交互之后，早于注册不可能。
未装配时端口**抛错而非静默降级**（组合根漏装配属编程错误）。

## 3. 后果

### 3.1 度量变化

| 指标 | 改造前 | 改造后 |
| :--- | ---: | ---: |
| 跨域运行时边 | 67 条 / 23 对 | **24 条 / 15 对**（全部走契约） |
| R4 契约违规 | 35 条（基线） | **0** |
| 运行时环 (R5) | 1 个 SCC / 3 文件 | **0** |
| 相对回溯 (R7) | 155 处 | **0** |

### 3.2 代价与风险（已处理）

1. **契约成为加载枢纽**：导入一个契约会加载该域全部被导出模块。
   实测暴露真实缺陷：`rating-utils` 顶层 `new DOMParser()` 在非 DOM 环境崩溃。
   已改为惰性 `getParser()`（同时修正 `RatingUtils.parser` → `RatingUtils.getParser()`）。
2. **测试 mock 路径漂移**：`vi.mock('内部模块')` 在跨域改走契约后可能不再命中，
   或 mock 缺符号导致整链失败。已逐个修正为 `importOriginal` 展开或改 mock 端口。
3. **端口未装配的运行时错误**：以「明确抛错」代替静默失败；生产链路
   `vlt-plugin → vlt-sync → vlt-server` 保证注册先于交互。

### 3.3 残留（后续处置）

- `list-page → site-tag-filter / status-tag-filter / other-site`：`extract-readonly`，
  计划抽只读筛选上下文或 filter 共享设施。
- `setting → list-page`、`fc2-by-123av → fc2-123av`：`lift-composition`，计划在组合根装配。

## 4. 备选方案与否决理由

| 方案 | 否决理由 |
| :--- | :--- |
| 保留内部直引、只靠白名单放行 | 规范 4.3 明确契约入口；白名单只能登记边，不能替代契约 |
| 用 `export *` 做契约 | 规范 4.3 禁止通配导出（边界会随内部增长而泄漏） |
| 拆 `vlt-server` 为多个模块消除环 | 函数粒度耦合真实存在（服务器不确定时回调本地兜底），拆文件不消除语义环；端口更能表达真实方向 |
| 动态 `import()` 破环 | depcruise 仍视其为依赖边，且引入异步初始化不确定性 |

## 5. 后续收敛（2026-12-05 第二批）

首次裁决留下 5 条非 `keep-contract` 边与 3 项工具缺口，已全部处理：

| 原处置 | 边 | 实际做法 | 结果 |
| :--- | :--- | :--- | :--- |
| extract-readonly | `list-page → status-tag-filter / site-tag-filter / other-site` | 新增只读门面 `plugins/filter-surface/filter-surface.contract.ts`，list-page 只依赖门面 | 三条直连消失；新增 4 条 `keep-contract` 边 |
| lift-composition | `setting → list-page` | `platform/sync/op-sync-control.ts` 端口反转，list-page 注册实现、setting 只依赖端口 | 边消失 |
| lift-composition | `fc2-by-123av → fc2-123av` | by-123av 插件并入 `fc2-123av/` 域（同一业务能力） | 边消失，域数 44→43（插件数不变） |

工具与测试同步：

- 新增 CI 工作流 `.github/workflows/quality.yml`（类型/构建/lint/test/6 门禁，push+PR 阻断）；
- 移除未使用的 `madge`；
- 为 7 个零测试域补 3 个测试文件（21 用例）：`preview-video`、`list-waterfall`、`list-reading-status`、`fc2-123av`、`history`、`blacklist`、`new-video`；
- 6 个 >500 行文件全部拆分至 <500（详见 `docs/85`）。

**最终度量**：跨域运行时边 **23 条 / 14 对**（全部 keep-contract）；R4/R5/R7/R8 违规 **0**。
