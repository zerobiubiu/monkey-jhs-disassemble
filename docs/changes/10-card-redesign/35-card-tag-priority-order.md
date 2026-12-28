# JavDB 卡片标签展示与折叠优先级：`MissAV > 中文 > 含磁链 > 其它`

> **文档类型**：变更记录 / UI
> **文档状态**：已执行
> **影响范围**：JavDB 列表/首页/每周推荐卡片 Row 2 番号右侧 `.tags.has-addons` 与 `#jhs-tags-popover` 浮层
> **前置文档**：[`34-card-inline-tag-collapse.md`](34-card-inline-tag-collapse.md)
> **替代文档**：无
> **生效版本**：v2.22.9

## 1. 背景

v2.22.8 落地动态 `+N` 折叠后，标签仍按「原生 DOM 顺序在前、`MissAV` 在末（`order: 99`）」排列与截断。在桌面 4 列等较窄卡片上，最受关注的 `MissAV` 收藏标签、`字幕/中字/含中字磁鏈` 与 `含磁鏈/含LTX磁鏈` 反而常被折进 `+N`。用户要求调整为明确优先级：**`MissAV` 第一位 → 中文第二位 → 含磁链第三位 → 其它**。

## 2. 方案

1. **纯优先级函数与稳定排序（`src/plugins/list-page/lp-card-tags.ts`）**：
   - 新增导出 `getTagDisplayPriority(el)` 与 `sortTagsByPriority(tags)`（同优先级保留原 DOM 相对顺序）：
     - `0`：`MissAV` 内联收藏标签（`.jhs-javdb-missav-inline-tag`）；
     - `1`：中文 / 中字 / 字幕（含「含中字磁鏈」，排除「無字幕 / 无中字」等否定标签）；
     - `2`：含磁链 / 含磁鏈 / 含LTX磁鏈 等（排除「无磁链 / 無磁鏈」）；
     - `3`：其余标签（如「今日新種」「高清」及否定标签）。
   - 不改动 `.tags.has-addons` 内的原生 DOM 节点顺序（`SiteTagFilterPlugin` 采集与 `JavdbMissavSavedPlugin` 查询完全不变），仅通过 flex `order` 与 `orderedTags` 同步卡片与 `#jhs-tags-popover` 浮层的展示与折叠先后。
   - `+N` 按钮维持 `order: 100` 居末；当 `MissAV` 已处于可见区第一位时，`data-has-missav` 自动移除（不再重复显示玫瑰提示色）；窄卡将 `MissAV` 一并折入 `+N` 时仍保持玫瑰提示色。
2. **样式 `order` 同步（消除旧 `order: 99` 覆盖）**：
   - `src/styles/car-status-sync/javdb-missav-saved.css`：`.jhs-javdb-missav-inline-tag` 由 `order: 99` 改为 `order: 0`；
   - `src/styles/list-page/lp-card.css`：番号右侧 `.jhs-javdb-missav-inline-tag` 显式设 `order: 0`；
   - `src/styles/list-page/lp-card-tags.css`：`.jhs-tags-popover > .jhs-tags-popover-missav` 由 `order: 99` 改为 `order: 0`。

## 3. 实施清单

- [`src/plugins/list-page/lp-card-tags.ts`](../../../src/plugins/list-page/lp-card-tags.ts) — 新增 `getTagDisplayPriority` / `sortTagsByPriority`，在卡片与浮层中统一写入 `style.order`
- [`src/styles/car-status-sync/javdb-missav-saved.css`](../../../src/styles/car-status-sync/javdb-missav-saved.css) — `.jhs-javdb-missav-inline-tag` 改为 `order: 0`
- [`src/styles/list-page/lp-card.css`](../../../src/styles/list-page/lp-card.css) — 卡片内 `.jhs-javdb-missav-inline-tag` 改为 `order: 0` 并更新注释
- [`src/styles/list-page/lp-card-tags.css`](../../../src/styles/list-page/lp-card-tags.css) — 浮层 `.jhs-tags-popover-missav` 改为 `order: 0`
- [`tests/lp-card-tags.test.ts`](../../../tests/lp-card-tags.test.ts) — 新增优先级与否定项排除单测，更新折叠留存与浮层顺序断言
- [`docs/changes/10-card-redesign/README.md`](README.md) / [`docs/changes/README.md`](../README.md) / [`CHANGELOG.md`](../../../CHANGELOG.md) / [`vite.config.ts`](../../../vite.config.ts) / [`package.json`](../../../package.json) — 同步索引与版本 `2.22.9`

### 大文件体积评估（AGENTS §10.1）

- `src/plugins/list-page/lp-card-tags.ts`：586 → 614 行（>500，低于 800 硬上限）；本次不拆分，理由：优先级规则仅增约 28 行纯函数且直接被 `getOrderedTags` 消费，无需额外建文件。
- `src/styles/list-page/lp-card.css`：756 → 757 行（>500，低于 800 硬上限）；仅补 `order: 0` 一行。

## 4. 执行验证记录

### 执行环境

Windows 10.0.26300 x64 / Bun / Vite 8.2.1 / Vitest 4.1.10 / `dev-sandbox`（端口 4199）+ omp 托管无头 Chromium

### 验证命令与结果

- 定向测试：`bunx --no-install vitest run tests/lp-card-tags.test.ts tests/site-tag-filter.test.ts tests/javdb-missav-saved.test.ts` → **3/3 files, 34/34 tests passed (1.29s)**
- 静态检查与门禁：`eslint` / `stylelint` / `tsc -b && vite build` / `check:version` / `check:docs` / `check:selectors` / `check:arch` / `check:structure` → 末次修改后全部通过（产物 `@version 2.22.9`）

### 浏览器实机验证（Chromium，1060 / 768，明/暗双主题）

- **1060px（236px 卡）**：
  - `ATID-547`（DOM: `今日新種 / 含LTX磁鏈 / 字幕`）→ 可见 `[字幕]`，折叠 `[含LTX磁鏈, 今日新種]`，`+2`；
  - `LUXU-1277`（DOM: `今日新種 / 含磁鏈 / 含中字磁鏈`）→ 可见 `[含中字磁鏈]`，折叠 `[含磁鏈, 今日新種]`，`+2`；
  - `IPX-999`（DOM: `今日新種 / 含LTX磁鏈 / 字幕 / MissAV`）→ 可见 `[MissAV, 字幕]`，折叠 `[含LTX磁鏈, 今日新種]`，中性 `+2`；
  - `CAWD-888`（DOM: `今日新種 / 高清 / 含LTX磁鏈 / 字幕 / MissAV`）→ 可见 `[MissAV]`，中性 `+4`；浮层按坐标实测顺序 `['MissAV', '字幕', '含LTX磁鏈', '今日新種', '高清']`，`zIndex: '999999999'`；
  - `FC2-PPV-1234567`（DOM: `無字幕 / 含磁鏈 / 中字`）→ 可见 `[中字, 含磁鏈]`，折叠 `[無字幕]`，`+1`；
  - `ABW-200`（DOM: `含磁鏈 / 中字`）→ 可见 `[中字, 含磁鏈]`，无 `+N`；
  - `MIDE-100`（DOM: `今日新種 / MissAV`）→ 可见 `[MissAV]`，折叠 `[今日新種]`，`+1`。
- **768px（168px 卡）**：
  - `IPX-999` / `CAWD-888` / `MIDE-100` 全部折叠后 `+4/+5/+2` 保持玫瑰提示态（`data-has-missav="true"`）；`ATID-547` / `FC2-PPV-1234567` / `ABW-200` 优先保留 `[字幕]` / `[中字]`。
- **截图证据**（`preview/` 已被 `.gitignore` 忽略）：`card-tags-priority-1060-light.png`、`card-tags-priority-1060-dark.png`、`card-tags-priority-768-light.png`。

### 验证结论与已知限制

- 通过。
- 已知限制：匹配规则基于标签文本（`中字|中文|字幕`、`磁[鏈链]`）与 `.jhs-javdb-missav-inline-tag` 类名；若未来宿主站新增非预期命名格式，可在 `lp-card-tags.ts` 调整对应正则。

## 5. 后续验证建议

- 在真实 JavDB 列表页与每周推荐浮层核对繁/简体不同标签（如 `含中字磁鏈`、`字幕`、`含LTX磁鏈`、`高清`）叠加 `MissAV` 时的实际留存与顺序。
