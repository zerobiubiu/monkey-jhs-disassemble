# 79 — 状态保留确认窗改为直接点选状态

> **文档类型**：🧾 变更记录
> **文档状态**：✅ 已执行
> **影响范围**：详情页评价状态冲突弹窗（`ReviewConflictDialog` / `dpb-review-sync` / `DetailPageButtonPlugin`）
> **前置文档**：`11-missav-and-finale.md` §6.2（doc/235 冲突选择弹窗）
> **替代文档**：无（doc/235 的三路选择契约不变，仅交互呈现升级）
> **生效版本**：v1.53.5

## 1. 背景

doc/235 的评价状态冲突弹窗在脚本记录与 JavDB 服务器状态不一致时弹出，原设计为：

- 两条对照行：「脚本记录：⭐ 已收藏（想看）」「网站数据：🔍 已看 4 星」；
- 三个按钮：「使用脚本记录」（蓝）/「使用网站数据」（绿）/「取消」。

用户实测反馈：按钮文案只说明**来源**不说明**状态**，每次都要先回看上方对照行、
确认两侧各是什么状态，再回来选对应按钮——多一次来回扫视，使用不便。
用户要求：**直接在按钮上显示状态**，点选即保留该状态。

## 2. 方案

把「来源 → 状态」的两步映射折叠进按钮本身，每个选项按钮就是一张状态卡：

| 层级 | 内容 | 视觉 |
|------|------|------|
| 主文案 | 状态本身（⭐ 已收藏（想看）/ 🔍 已看 N 星 / 🚫 已拉黑） | 16px / 600 / 正文深色 |
| 次标签 | 来源（脚本记录 / 网站数据） | 12px / 次要灰 |
| 色条 | 按钮左侧 3px 状态色 | 收藏青 `#25b1dc` / 已看金 `#d7a80c` / 拉黑红 `#de3333`，与卡片状态标签同色系；未知状态用中性边框色 |

配套决策：

- **删除两条对照行**：信息已完整落进按钮，对照行成为冗余，弹窗更短。
- **两个选项等权**：同款中性白底卡片（原蓝/绿实底双主色取消——颜色原本不承载语义，
  改为状态色条后颜色才有含义）；hover 浅灰底、`focus-visible` 主色描边。
- **取消降为第三层级**：白底描边小按钮，与页脚说明同行右置，不与状态选项争抢注意力。
- **契约不变**：`data-conflict-choice="local"/"server"/"cancel"` 三路绑定、
  关闭/ESC/遮罩视为取消、选择后的推送/拉取同步逻辑全部不动。
- **色调与描述单点产出**：调用方原来只产 `localDesc`/`serverDesc` 字符串，现改为
  同一分支同时产出 `{ desc, tone }`（`ReviewConflictChoice`），避免描述与色调两处维护。

## 3. 实施（改动文件清单）

| 文件 | 改动 |
|------|------|
| `src/components/dpb/review-conflict-dialog.tsx` | 重写渲染：状态卡按钮（来源小标签 + 状态主文案 + 内联色条）、页脚说明 + 取消；新增 `ReviewConflictTone` / `ReviewConflictChoice` 类型；props 由 `localDesc/serverDesc` 改为 `local/server` 选项对象 |
| `src/plugins/detail-page-button/dpb-review-sync.tsx` | 方向 3 的描述构造改为 `{ desc, tone }` 单分支产出；`confirmReviewConflict` 签名与 JSDoc 同步 |
| `src/styles/detail-page-button/review-conflict.css` | 新增：弹窗布局、选项卡 hover/focus-visible、来源/状态/页脚层级、取消描边按钮（`src/styles` 直接子文件已达 37 上限，按 §11 归入新子目录） |
| `src/plugins/detail-page-button-plugin.tsx` | 新增 `initCss()` 返回该 CSS（插件原无 initCss；`pageTypes: ['detail']` 保证仅详情页注入）；CSS `?raw` 导入按 §9.1 恒居末位 |
| `tests/review-conflict-dialog.test.ts` | 新增 5 用例：状态/来源落在对应按钮、旧文案消失、三路契约保留、四色调色条、引言与页脚 |
| `vite.config.ts` / `package.json` | 版本 1.53.4 → 1.53.5（patch，UI 优化） |
| `CHANGELOG.md` / `docs/README.md` | 新增 v1.53.5 条目与本文件索引 |

## 4. 执行验证记录

### 执行环境

Windows 11（win32 10.0.26300）、Git Bash、Bun 1.4.5、Node v26.14.0；
仓库 `D:\monkey-jhs-disassemble`（master，改动前工作区干净）。

### 验证命令

- `bunx vitest run tests/review-conflict-dialog.test.ts`
- `bun run test`（全量）
- `bun run build`（tsc -b && vite build）
- `bun run lint` / `bun run lint:css`
- `bun run check:structure` / `bun run check:docs` / `bun run check:version`
- HEAD 对照工作树复跑两个存量失败文件（验证后已移除）

### 实际输出

- 新增测试：**1 文件 / 5 用例全过**。
- 全量套件：88 文件中 86 过，**987 / 1017 用例过**；失败的 30 用例集中在
  `tests/setting/backup-extra-restore.test.ts` 与 `tests/weekly-recommend-preload.test.ts`，
  错误均为 `TypeError: Cannot read properties of undefined (reading 'clear')`
  （jsdom 环境 `localStorage` 未定义）。
- 构建：`✓ 476 modules transformed`，产物 `dist/monkey-jhs-disassemble.user.js`
  1,523.22 kB（gzip 389.99 kB），无新增告警。
- ESLint / Stylelint：0 errors / 0 warnings。
- `check-structure: OK (431 files, 73 dirs within limits)`；
  `check-doc-catalog: OK (44 plugins [5 flagged], 70 core files)`；
  `check-version-sync: OK (userscript 1.53.5 = package.json 1.53.5)`。

### 前端或调用方验证

- 两个失败文件的导入图与本次改动不相交；在 HEAD（0b9a79a）对照工作树复跑，
  **同样 2 文件 / 30 用例失败**，确认为存量环境问题（Node v26 下 jsdom `localStorage`
  全局缺失），非本次引入。
- 弹窗 DOM 契约由新增渲染测试断言（按钮内状态文案、三路 `data-conflict-choice`、
  色条内联值）；真实浏览器观感待用户构造冲突场景实测。

### 验证结论

本次改动范围内验证全部通过；全量套件存在 30 个与本次无关的存量失败（已用 HEAD 对照取证）。

### 已知限制

- 冲突弹窗需真实冲突场景（如脚本已看 2 星 vs 服务器已看 4 星）才会出现，
  本轮未做真实浏览器实测；按钮文案与色条契约已由渲染测试覆盖。
- 存量 jsdom `localStorage` 失败（30 用例）未在本轮处理，属环境/运行时问题，
  建议另立排查（Node 26 与 jsdom 全局注入兼容性）。

## 5. 后续验证建议

1. 构造冲突场景实测：本地写入「已看 2 星」后在 JavDB 网页端改为「已看 4 星」，
   重开详情页，确认弹窗两个按钮直接显示两侧状态、色条颜色与状态对应。
2. 分别点选两侧按钮与取消，确认同步方向与 doc/235 行为一致（推送/拉取/不处理）。
3. 键盘 Tab 聚焦两个选项与取消，确认 focus-visible 描边；ESC/遮罩关闭仍视为取消。