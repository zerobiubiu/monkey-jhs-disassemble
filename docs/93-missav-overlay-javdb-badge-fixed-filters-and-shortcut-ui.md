# 93 · 线上 UI 缺陷集中修复：MissAV 叠层防拉伸、JavDB 玫瑰红跳转角标、三栏固定槽位筛选与快捷键页校准（v2.9.1）

> **文档类型**：变更记录
> **状态**：已执行
> **生效版本**：v2.9.1
> **影响范围**：MissAV 封面叠层评分与同番号折叠样式、JavDB MissAV 收藏角标与直达跳转、JavDB 筛选栈第三行紧凑行固定布局、设置中心快捷键面板与脏态指示、本地 MissAV 沙盒夹具
> **前置文档**：`docs/92-ui-redesign-shoelace-rating-filters-and-sandbox.md`

## 1. 背景

v2.9.0 上线后，在真实 MissAV 与 JavDB 页面中集中暴露出 5 处高感知 UI/交互问题：

1. **MissAV 评分与折叠胶囊被拉满顶部整宽**：MissAV 站点引入了 `@tailwindcss/aspect-ratio`（`.aspect-w-16 > * { position: absolute; width: 100%; height: 100%; top: 0; right: 0; bottom: 0; left: 0; }`），未显式重置六个几何属性且特异性不够的封面直子元素（`.jhs-missav-user-rating`、`.jhs-missav-group-toggle`、`.jhs-missav-group-member-pill`）被强行拉成满宽横条压在封面顶部；
2. **JavDB 封面左下角 MissAV 收藏角标偏暗且不可跳转**：暗灰半透明胶囊在花哨封面下辨识度偏低，且缺少一键直达对应 MissAV 视频详情页的能力；
3. **筛选栈后三栏（预加载 / 标签 / MissAV）动态乱跳**：流式 `flex-wrap: wrap` 在异步挂载或预加载计数增减几像素时会反复把右侧 `MissAV:` 挤到第二行再弹回第一行；
4. **设置中心「快捷键」页标题居中漂移、旧绿开关残留、硬编码浅色**：`#shortcut-panel` 为 flex 列容器，`.jhs-set-panel-header` 缺 `width: 100%` 导致缩成内容宽度漂浮在中央；`#shortcutEnabled` 遗漏未迁至 `<sl-switch>`；面板主体未走 `--jhs-set-*` 双主题语义变量；
5. **打开设置弹窗即误亮「有未保存的更改」**：`loadForm()` 回填控件时 Shoelace 异步派发 `sl-change`，导致未作任何修改即点亮底部脏态指示器。

## 2. 方案与实施

### 2.1 MissAV 封面叠层免疫 `.aspect-w-16 > *`（含沙盒夹具补齐）

- `src/styles/car-status-sync/missav-card-meta.css`：将 `.jhs-missav-user-rating` 及 `.has-duration-below` 选择器提升至 `.aspect-w-16 > .jhs-missav-user-rating`（特异性 `0,2,0`），显式重置 `top: auto; left: auto; right: 4px; bottom: 4px; width: auto; height: 22px; max-width: max-content;`，有原生时长徽标时 `bottom: 32px` 留出 4px 间距稳叠在时长正上方。
- `src/styles/missav-card-group/missav-card-group.css`：将 `.jhs-missav-group-toggle`（含 `:hover` / `[aria-expanded='true']` / `pointer: coarse` / `prefers-reduced-motion`）与 `.jhs-missav-group-member-pill` 同步提升为 `.aspect-w-16 >` 双选择器并重置 `right: auto; bottom: auto; width: auto; max-width: max-content;`；图标点缀 Nord Frost `#88c0d0`，筛选栈末尾 `.jhs-missav-group-inline-toggle` 统一为紧凑 Nord 胶囊。
- `dev-sandbox/fixtures/missav-*.html`（5 个夹具）：补齐真实 MissAV 的 `.aspect-w-16 > *` Tailwind 规则，使本地沙盒长期真实复现该约束。

### 2.2 JavDB MissAV 收藏角标视觉升级与直达跳转

- `src/styles/car-status-sync/javdb-missav-saved.css`：`.jhs-javdb-missav-cover-badge` 改为高饱和 MissAV 品牌玫瑰红渐变胶囊（`#f43f5e → #e11d48`）+ 白色心形 + 柔白描边与玫瑰投影，明暗双主题与花哨封面上均清晰醒目。
- `src/components/car-status-sync/javdb-missav-saved.tsx`、`src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-render.ts`：新增 `pickPrimaryMissavSlug()`（中文字幕 > 蓝标变体 > 其他）与 `buildMissavVideoUrl()`；角标渲染为 `<span role="link" tabindex="0" data-missav-slug="...">`（避免在 JavDB `<a class="box">` 内非法嵌套 `<a>`），详情回退 pill 同步支持跳转。
- `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin.ts`：启动预读并缓存设置项 `missAvUrl`（缺省 `https://missav.ws`），在 `document` 捕获阶段委托拦截左键/中键/回车与空格，`preventDefault + stopImmediatePropagation` 阻断 JavDB 卡片弹窗后同步 `window.open()` 直达 `/cn/<slug>`。

### 2.3 筛选栈第三行（预加载 / 标签 / MissAV）固定槽位零抖动网格

- `src/platform/site/list-mount.ts`：`placeFilterBar()` 为白名单三栏写入静态 `data-jhs-compact-slot`（`preload` / `site-tag` / `missav-saved`）；`bindCompactRowSupport()` 为横向溢出的 `.jhs-site-tag-filter-chips` 补齐悬停滚轮横向滚动。
- `src/styles/filter-chip-base.css`：`.jhs-filter-compact-row` 改用确定性命名网格区域（仅随容器宽分档，永不因芯片数或计数位宽抖动）：
  - 宽屏（`> 1040px`）：`grid-template-columns: 416px minmax(0, 1fr) 236px`，`grid-template-areas: 'preload tag missav'`，三栏独立锁定槽位并以发丝竖线分隔，中间 `标签` 超长时在 `1fr` 槽位内平滑横滚；
  - 中屏（`<= 1040px`）：确定性两行 `'preload missav' / 'tag tag'`；
  - 窄屏（`<= 680px`）：确定性三行单列堆叠。

### 2.4 设置中心快捷键页校准与脏态误亮修复

- `src/components/setting-panels/shortcut-panel.tsx`、`src/plugins/setting/shortcut-panel-dom.ts`、`src/plugins/setting/shortcut-recorder.ts`：`#shortcutEnabled` 迁移为 `<sl-switch size="small">启用快捷键</sl-switch>`，同步 `getSwitchChecked()` 读取与 `sl-change` 监听；真实修改键位（录制/清除/单复/全复/自动修复）显式调用 `markSettingsDirty()`。
- `src/styles/setting-plugin.css`：`.jhs-settings-shell #shortcut-panel > .jhs-set-panel-header` 补 `width: 100%; max-width: 768px; margin: 0 auto 14px;`，与 `.shortcut-toolbar-main` / `.shortcut-group`（`max-width: 720px`）及其他 11 个面板像素级左齐；快捷键页全部硬编码浅色迁移至 `--jhs-set-*` 双主题变量与暗色键帽规则。
- `src/components/setting/setting-shell.ts`、`src/plugins/setting-plugin.tsx`：新增 `setSettingsHydrating()` 与 `markSettingsDirty()`，在 `loadForm()` 回填期间屏蔽 Shoelace 初始化异步 `sl-change`，回填完成一帧后解除并复位，杜绝打开即误亮脏态。

## 3. 改动文件清单

- MissAV 叠层与沙盒：`src/styles/car-status-sync/missav-card-meta.css`、`src/styles/missav-card-group/missav-card-group.css`、`dev-sandbox/fixtures/missav-*.html`（5 份）、`tests/missav-score-badge.test.ts`、`tests/missav-card-group.test.ts`
- JavDB MissAV 角标跳转：`src/components/car-status-sync/javdb-missav-saved.tsx`、`src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-render.ts`、`javdb-missav-saved-plugin.ts`、`src/styles/car-status-sync/javdb-missav-saved.css`、`tests/javdb-missav-saved.test.ts`
- 固定三栏紧凑筛选行：`src/platform/site/list-mount.ts`、`src/styles/filter-chip-base.css`、`tests/list-mount.test.ts`
- 快捷键页与脏态修复：`src/components/setting-panels/shortcut-panel.tsx`、`src/plugins/setting/shortcut-panel-dom.ts`、`shortcut-recorder.ts`、`src/components/setting/setting-shell.ts`、`src/plugins/setting-plugin.tsx`、`src/styles/setting-plugin.css`、`tests/setting-redesign.test.ts`
- 版本与文档：`vite.config.ts`、`package.json`、`CHANGELOG.md`、`docs/README.md`、`docs/93-missav-overlay-javdb-badge-fixed-filters-and-shortcut-ui.md`

## 4. 执行验证记录

执行环境：Windows x64，Bun + Node；工作区 `D:/monkey-jhs-disassemble`。

| # | 命令 / 项目 | 实际输出 | 结论 |
|---|-------------|----------|------|
| 1 | `bun run test` | `Test Files 110 passed (110)` / `Tests 1339 passed (1339)` | 全绿 |
| 2 | `bun run build` | `dist/monkey-jhs-disassemble.user.js 2,014.77 kB │ gzip: 500.73 kB`；头部 `@version 2.9.1` | 通过 |
| 3 | `bun run lint` / `bun run lint:css` | 0 errors / 0 warnings | 通过 |
| 4 | `check:structure` / `check:arch` / `check:alias` / `check:selectors` / `check:version` | 484 files / 558 modules / 存量违规 0 条 / 2.9.1 一致 | 通过 |
| 5 | `bun run check:docs` | 47 plugins / 94 core files / 全部文档链接与编号索引有效 | 通过 |
| 6 | Chrome MCP 沙盒实测（1440×900） | ① MissAV 含 `.aspect-w-16 > *` 下评分 `33×22`（`bottom: 32px` 稳叠时长之上）、折叠 `+2` `47×22`、展开 `2/3` `35×22` 零拉伸；② JavDB 玫瑰红 `♥ MissAV ×2` 点击同步打开 `/cn/demo-001-chinese-subtitle` 且未触发详情弹窗；③ 紧凑行 1000px 两行与 1320px 三列下把预加载计数改为 `888/999` 零像素位移（`zeroShift: true`）；④ 设置「快捷键」页明暗双主题标题/工具栏/分组均精准左齐于 `484px`，`<sl-switch>` 正常，打开与切换范围筛选不亮脏态、真实改键即亮脏态 | 通过 |

## 5. 后续验证建议

- 在真实 `missav.ws` 与 `javdb.com` 登录态下抽查 1–2 张带长时长与多版本折叠的卡片，以及窄屏/宽屏切换时筛选第三行的两档过渡手感。
