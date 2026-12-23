# 变更记录 · 满员清单禁用常量/正则修正与清单阅读进度 IDB 备份统一（v2.22.7）

> **状态**：已执行（定稿，不再修改）
> **版本**：v2.22.7（承接 [`17-batch5-cleanup-unified-bus-and-selectors.md`](17-batch5-cleanup-unified-bus-and-selectors.md)）
> **影响范围**：`src/plugins/modal-list-disabler-plugin.ts`、`src/platform/storage/storage-manager.ts`、`src/plugins/list-reading-status/lrs-storage.ts`、`src/plugins/list-reading-status-plugin.ts`、`tests/`

## 1. 背景

承接用户对两项收尾核查项的明确指令：

1. `modal-list-disabler-plugin.ts`：此前误导命名为 `TARGET_LIST_ID = 501`（实际匹配标签计数 `(501)`，对应 JavDB 单清单容量硬上限），且正则未锚定尾部导致清单名含 `(2024)` 等括号数字时可能误匹配。
2. `list-reading-status/lrs-storage.ts`：原 `openJhsDB()` 不带版本号直接调用 `indexedDB.open('JAV-JHS')` 并自建 store，绕过 `storageManager` / `localforage` 连接管理，存在版本协调风险；且 `syncToIndexedDB()` 静默吞错、`restoreFromIndexedDB()` 在缺少 `readingStatus` 时跳过 `ratings` 与 `lastUris` 恢复。

## 2. 方案与实施

- **`src/plugins/modal-list-disabler-plugin.ts`**
  - 删除本地重复常量 `TARGET_LIST_ID = 501`，直接复用 `@kernel/list-merge` 的 `LIST_FULL_THRESHOLD`。
  - 使用 `TRAILING_COUNT_RE = /\((\d+)\)\s*$/` 在 trimmed `span.textContent` 上锚定匹配末尾计数，判定改为 `count >= LIST_FULL_THRESHOLD`（与全仓 `dpb-list-panel` / `list-merge` 判满口径一致）。
  - 修正头注释与日志文案（`已禁用满员清单（${count} / 上限 ${LIST_FULL_THRESHOLD}）`）。
- **`src/platform/storage/storage-manager.ts`**
  - 新增 `getAppData<T>(key)` / `setAppData<T>(key, value)`，向插件暴露与 `exportData()` 同库同表（`JAV-JHS` / `appData`）的受控读写入口，避免绕过 `localforage` 自开连接。
- **`src/plugins/list-reading-status/lrs-storage.ts` & `src/plugins/list-reading-status-plugin.ts`**
  - 移除 `openJhsDB()`、`JHS_DB_NAME`、`JHS_STORE_NAME`；`syncToIndexedDB()` 与 `restoreFromIndexedDB()` 统一走 `storageManager.setAppData` / `getAppData`（`listReadingStatus_data` 存储格式保持完全兼容，`exportData()` 仍一并导出）。
  - 读写异常改为 `clog.warn` 记录，不再静默吞掉；`restoreFromIndexedDB()` 移除 `!data.readingStatus` 早退条件，允许 `readingStatus`、`ratings`、`lastUris` 任一字段独立恢复。
  - 同步更新 `list-reading-status-plugin.ts` 说明注释。
- **测试覆盖**
  - 新增 `tests/modal-list-disabler.test.ts`（1 用例）：校验含 `(2024)` 名称的满员清单、已选中满员项、含 `(501)` 但末尾未满项及 `502` 超限项。
  - 新增 `tests/lrs-storage-backup.test.ts`（3 用例）：校验零直开 `indexedDB.open`、缺少 `readingStatus` 时仍恢复 `ratings`/`lastUris`、写入/读取失败均记录 `clog.warn`。

## 3. 执行验证记录

- **执行环境**：Windows / PowerShell (`pwsh`) / Bun / Vite 8.2.1 / Vitest 4.1.10
- **验证命令与实际输出**：
  - `bun run build`（v2.22.7）：通过（`649 modules`，`dist/monkey-jhs-disassemble.user.js 2,285.32 kB │ gzip: 562.72 kB`；`@version 2.22.7` 已核对）。
  - `bun run lint`：通过（0 errors / 0 warnings）。
  - `bun run vitest run tests/modal-list-disabler.test.ts tests/lrs-storage-backup.test.ts tests/list-reading-status-sort.test.ts`：`3 passed (3), 12 passed (12)`。
  - `bun run check:structure`：`OK (501 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)`。
  - `bun run check:arch`：`OK (578 modules, 501 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)`。
  - `bun run check:selectors`：`OK (46 files, 113 literals; 0 file(s) below baseline)`。
  - `bun run check:version` 与 `bun run check:docs`：以最终收尾命令验证通过为准。
- **已知限制**：
  - 未在真实登录态浏览器下实测 `#modal-save-list` 模态框与真实 `localforage` 盘面写入（仅通过构建、jsdom/Vitest 单测与门禁）；`rating-cache.ts` 寄生 IDB 未纳入本轮范围。

## 4. 后续验证建议

- 在真实浏览器打开含括号数字且已满 501 部的清单保存弹窗，确认未选中满员项自动禁用、已选中项仍可取消勾选；在 `/users/lists` 标记阅读/评分后确认控制台无异常警告且备份导出的 `listReadingStatus_data` 正常更新。
