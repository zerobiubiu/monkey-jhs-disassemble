# 技术债登记（现状文档）

> 规范 8.1 要求「技术债须显式登记位置、风险、移除条件与负责人」。
> 本文是**唯一登记处**：新债先登记再动手，还清后删除条目（历史见 `docs/changes` 类文档与 git）。
> 评级：**A**＝影响正确性 / 安全；**B**＝影响可维护性；**C**＝风格与偏好。

## 1. 汇总

| 编号 | 类别 | 级别 | 一句话 | 移除条件 |
| :--- | :--- | :---: | :--- | :--- |
| TD-01 | 存储一致性 | A | GM 存储无事务，无法「聚合 + Outbox 同事务」 | GM API 提供事务型批量写 |
| TD-02 | 存储一致性 | A | 无数据库唯一约束，幂等键只有锁 + 账本去重 | 迁移到支持唯一索引的后端 |
| TD-03 | 存储一致性 | B | 站点写不可回滚，依赖下次加载校准 | 站点提供幂等写接口 |
| TD-04 | 类型安全 | B | 92 处显式 `any`（`@typescript-eslint/no-explicit-any` 为 warn） | 逐文件改为精确类型；门禁升 error |
| TD-05 | 类型安全 | B | 76 处 `eslint-disable`（多为 `.d.ts` inline import、jQuery 交互） | 具备对应类型声明后移除 |
| TD-06 | 全局单例 | B | 39 处 `window.*` 读写（`utils`/`gmHttp`/`storageManager`/`clog` 等） | 调用方改为模块 import；全局仅保留兼容别名 |
| TD-07 | 领域覆盖 | B | `domain/` 只在 9 个域建立；13 个有目录的域尚无领域层 | 该域出现可提取的纯规则时 |
| TD-08 | UI 归属 | B | 改列表页 UI 需同时看 `components/` 与 `plugins/<domain>/ui/` | 组件随域迁移或反向收编 |
| TD-09 | 认知索引 | B | `aoci.txt` 未随 v2.0.0 目录重构更新 | 在具备 `aoci_*` 工具的会话重跑 |
| TD-10 | 测试覆盖 | B | 端到端冒烟仅 3 页 / 12 断言，`GM_xmlhttpRequest` 为空实现 | 扩展夹具与网络替身 |
| TD-11 | 依赖升级 | C | 7 个 CDN 库与若干 devDeps 落后最新 minor | 与 `archetype` 对齐并实机验证后升级 |

## 2. 明细

### TD-01 GM 存储无事务

- **位置**：`src/platform/sync/op-sync-records.ts`、`src/plugins/setting/jhs-sync/*`（GM 键写入）
- **风险**：业务数据与「待发事件」不能原子提交；崩溃窗口内可能出现「数据已写、事件未登记」。
- **现状缓解**：单键合并写入（一次 `GM_setValue` 覆盖整份 JSON）+ 意图日志（`sync-intent-journal`）+ 恢复时服务端权威校准。
- **移除条件**：GM API 提供多键事务或可靠的批量写。
- **负责人**：仓库维护者。

### TD-02 无数据库唯一约束

- **位置**：`src/platform/storage/car-list-ops.ts`（幂等键）、`op-sync-records.ts`
- **风险**：幂等只能靠 Web Locks + 账本 ID 去重；跨浏览器实例（不同 profile）无保证。
- **现状缓解**：`withExclusiveLock(CAR_LIST_WRITE_LOCK)` + 单调修订号 + 账本内 ID 去重。
- **移除条件**：引入支持唯一索引的持久化层。

### TD-03 站点写不可回滚

- **位置**：`src/plugins/video-lists-tag/sync/vlt-server*.ts`、`commitAuthoritativeState`
- **风险**：网络结果不确定时本地与站点短暂不一致。
- **现状缓解**：意图日志 + 下次加载以 `/users/simple_lists` 权威状态校准。
- **移除条件**：站点提供幂等写或事务型接口。

### TD-04 / TD-05 类型安全（`any` 与 `eslint-disable`）

- **统计口径**：`grep -rn ": any\b\|as any\b" src` = 92；`grep -rn "eslint-disable" src` = 76。
- **主要来源**：
  1. `.d.ts` 中的 `import()` 类型注解（标准写法，已就地注释说明）；
  2. jQuery 返回值的链式调用（`$().val()` 为 `string | number | string[]`，历史代码直接当 `string`）；
  3. 第三方无类型全局（`layer`/`Tabulator`/`Viewer`）。
- **移除条件**：为 2 补窄封装、为 3 补 `.d.ts`；完成后把 ESLint 规则升为 error。
- **不要做的事**：为消警告批量加 `as unknown as X`（比 `any` 更难排查）。

### TD-06 全局单例

- **统计口径**：`window.utils/gmHttp/storageManager/clog/show/loading/showImageViewer/refresh` 共 39 处。
- **现状**：全部在 `src/bootstrap/globals.ts` **单点挂载**，类型由 `globals.d.ts` 精确声明。
- **移除条件**：逐个调用方改为 `import { storageManager } from '@platform/...'`；
  由于油猴脚本的 `unsafeWindow` 语义与第三方库全局访问，需要一次性评估兼容性，不做零散改动。

### TD-07 领域层覆盖

- **有 `domain/` 的域**：car-status-sync、detail-page-button、list-reading-status、list-reflow、other-site、preview-video、setting、vlt（部分）+ `kernel/`。
- **判据**：只有「除 kernel/constants/types 外零项目依赖 + 零 IO/DOM」的模块才进 `domain/`；
  其余域逻辑与 DOM 交织，强行抽层会产生空目录（规范 7.1 禁止）。

### TD-08 UI 归属

- **现象**：列表页 UI 横跨 `src/components/list-page/`、`src/plugins/list-page/`（`ui/` 无）、`src/platform/ui/`。
- **风险**：改版需要多处跳转，易漏改。
- **移除条件**：确定「组件随域」或「组件统一」其中一种，并一次性迁移（不可零散搬）。

### TD-09 AOCI 认知索引

- **现象**：v2.0.0 重构移动约 450 个文件（`src/core` → `kernel`/`platform`），`aoci.txt` 未更新。
- **风险**：后续会话若依赖 AOCI 索引会得到失效路径。
- **移除条件**：在提供 `aoci_rules` / `aoci_overview` / `aoci_maintain` 的会话中重跑；在此之前以 `docs/architecture/README.md` 为准。

### TD-10 端到端覆盖

- **现状**：`tests/e2e/` 仿真 3 个页面（JavDB 列表/详情、MissAV 列表），12 项启动级断言。
- **缺口**：同步、备份、批量操作等网络路径未覆盖；`GM_xmlhttpRequest` 为空实现。
- **移除条件**：为夹具补站点 API 替身与多页流程。

### TD-11 依赖升级

- **可升级（minor）**：jquery 4.1.0、react 19.3.1、tabulator-tables 6.7.1、viewerjs 1.15.2、@types/*、chrome-devtools-mcp。
- **约束**：7 个库通过 CDN `@require` 加载，升级必须同步 `vite.config.ts` 的 URL 并与 `archetype/` 对照，
  且需要实机回归；**不建议**在无回归条件的批次里升级。

## 3. 维护规则

1. 新增债务：先在本文登记（编号递增），再写代码注释指向编号。
2. 还清债务：删除条目，并在对应变更文档写「移除原因 + 验证方式」。
3. 允许「有意保留」：必须写清为什么现在不做、以及什么条件触发重审。
4. 本文不记录已完成的历史债——历史在 `docs/changes`/`docs/decisions` 与 git。