# JavDB 视频详情页展示 MissAV 原生收藏状态

> **文档类型**：变更记录 / UI 功能
> **文档状态**：✅ 已执行
> **影响范围**：`car-status-sync/javdb-saved/`、`src/components/car-status-sync/javdb-missav-saved.tsx`、`src/styles/car-status-sync/javdb-missav-saved.css`、`tests/javdb-missav-saved.test.ts`
> **前置文档**：[`04-missav-sync-speed-badge-tooltip-and-filter-dnd.md`](../08-ui-redesign/04-missav-sync-speed-badge-tooltip-and-filter-dnd.md)、[`32-missav-group-saved-badge.md`](32-missav-group-saved-badge.md)
> **替代文档**：部分恢复/替代 `04-missav-sync-speed-badge-tooltip-and-filter-dnd.md` §2.2 中「移除 JavDB 详情页 MissAV 收藏展示」决定（改用独立 `.panel-block` 行而非 `#otherSiteBox` 按钮内徽标）
> **生效版本**：v2.22.2

## 1. 背景

v2.9.2 曾因 `#otherSiteBox` 拥挤与重复重建移除了 JavDB 详情页的 MissAV 收藏徽标。随着 MissAV 收藏镜像与折叠组多收藏计数落地，用户希望在 JavDB 视频详情页（含预览 iframe）也能直接看到当前影片在 MissAV 的收藏状态及对应变体直达链接。

## 2. 方案

1. **挂载位置**：在 `.movie-panel-info` 中以原生 `.panel-block` 行插入到 `.review-buttons`（`想看/看過`）正上方（缺失时回退追加至 `.movie-panel-info` 末尾）。
   - 不依赖 `#otherSiteBox` 存在或 `enableLoadOtherSite` 开启，不与 `missAvBtn` 探测状态色和 `.site-open-count` 冲突，也不受 `OtherSitePlugin` 重建影响。
2. **三态展示与视觉一致性**（Bulma 风格，亮/暗双主题）：
   - **无快照 / 未就绪**（`index === null || !index.ready`）：不渲染（移除旧行），避免误报未收藏。
   - **已就绪未收藏**：`MissAV:` + 静默中性文本 `未收藏`（亮 `#6c757d` / 暗 `#a3a3a3`）。
   - **单变体已收藏**：单枚可点击 `<a target="_blank" rel="noopener noreferrer">` 玫瑰胶囊（原版 `♥ 已收藏 ↗`，带后缀变体 `♥ 已收藏 | 中文字幕 ↗`）。
   - **多变体已收藏**：1 枚实心汇总徽标 `♥ 已收藏 | ×N` + 按优先级（中文字幕 > 蓝标变体 > 其他扩展变体 > 原版）排列的各变体独立直达链接，避免重复显示 `已收藏`。
3. **数据读取与实时更新**：
   - 番号读取复用语言无关的 `detailMetaClipboard`（`.panel-block.first-block a[data-clipboard-text]`），兼容 zh-TW / zh-CN / en；回退 `.panel-block.first-block .value` 与 `h2.title strong`。
   - `JavdbMissavSavedPlugin.pageTypes` 扩展为 `['list', 'home', 'detail']`，复用先订阅后读取的 `appliedRevision` 门控与并发 `loadMissavBaseUrl()`；若首轮读取被更高修订号抢占，仍会在 `missAvBaseUrl` 就绪后按最新基址重绘详情链接。
   - 仅消费现有 `jhs_missav_saved_data` 只读镜像，无新增跨域边、无存储结构变更。

## 3. 实施

| 文件 | 改动 |
| :--- | :--- |
| `src/components/car-status-sync/javdb-missav-saved.tsx` | 抽出共用 `variantPriority()`；新增 `DETAIL_SAVED_ROW_CLASS`、`MissavSavedVariantLink`、`JavdbDetailMissavSavedRow` 与 `javdbDetailMissavSavedRowHtml` |
| `src/styles/car-status-sync/javdb-missav-saved.css` | 新增 `.jhs-detail-missav-saved-*` 亮/暗双主题样式与 `prefers-reduced-motion` 兜底 |
| `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-render.ts` | 新增 `DETAIL_SAVED_ROW_SELECTOR`、`DETAIL_SIG_ATTR`、`getDetailCarNum` 与 `renderDetailMissavSaved` |
| `src/plugins/car-status-sync/javdb-saved/javdb-missav-saved-plugin.ts` | `pageTypes` 加入 `'detail'`；详情页分支订阅 GM 变更并渲染状态行，跳过列表观察器与徽标点击代理 |
| `tests/javdb-missav-saved.test.ts` | 替换旧「详情页不展示」用例，覆盖无快照/未收藏/单变体/多变体排序/无 `.review-buttons` 回退/并发修订号门控/设置项 `missAvUrl`/实时更新与 CSS 断言 |
| `docs/modules/car-status-sync.md`、`docs/architecture/missav-cross-site-flow.md` | 同步 JavDB 详情页展示事实 |
| `vite.config.ts` / `package.json` / `CHANGELOG.md` | 递增版本至 `v2.22.2` 并补齐更新日志 |

## 4. 执行验证记录

### 执行环境
- OS：Windows（pwsh）
- 工具链：Bun、Vite 8.2.1、TypeScript 6、ESLint 10、Stylelint 17、Vitest 4.1.10、Chrome DevTools MCP（`dev-sandbox` 离线仿真站点）

### 验证命令
```powershell
bun run build && bun run lint && bun run lint:css && bun run test && bun run check:structure && bun run check:arch && bun run check:alias
```
（版本递增后另执行 `bun run build && bun run check:version && bun run check:docs` 与产物 `@version` 校验。）

### 实际输出
- `tsc -b && vite build`：通过（652 modules，`dist/monkey-jhs-disassemble.user.js` 2,307.59 kB；仅既有 `layui-layer/layer.css` IE hack 警告）。
- `eslint src/`：通过（exit 0）。
- `stylelint "src/styles/**/*.css"`：通过（exit 0）。
- `vitest run`：`Test Files 144 passed (144)`，`Tests 1622 passed (1622)`（耗时 12.03s）。
- `check:structure`：`OK (503 files, 99 dirs within limits; 0 file-ceilings, 3 dir-ceilings in ratchet)`。
- `check:arch`：`OK (580 modules, 503 source files; 跨域边 26 条 / 15 对全部登记; 存量违规 0 条均在基线内)`。
- `check:alias`：`OK (8 个架构别名在 tsconfig.app.json / vite.config.ts / vitest.config.ts 三处一致)`。
- `dev-sandbox` 真实浏览器验证（`http://javdb.localhost:4199/v/DEMO01`）：
  - 未灌数据前无 `.jhs-detail-missav-saved-row`；
  - `POST /__gm/seed` 经 SSE 推送后自动在 `.review-buttons` 正上方渲染 `MissAV: [♥ 已收藏 | ×2] [中文字幕 ↗] [原版 ↗]`（行高 `41px`，徽标与链接高 `24px`，链接直达 `https://missav.ws/cn/demo-001-chinese-subtitle` 与 `https://missav.ws/cn/demo-001`）；
  - 亮色与暗色（`:root[data-theme='dark']`）双主题截图确认对比度与对齐正常。

### 验证结论与已知限制
- 构建、静态检查、全量单测、结构/架构/别名门禁与离线仿真站点亮暗双主题截图均通过。
- 已知限制：未使用真实 JavDB 站点详情页做人工验收（仅使用 `dev-sandbox` 离线夹具与真实 SSE/GM 推送链路）。

## 5. 后续验证建议
- 在真实 JavDB 详情页分别确认亮/暗主题、单变体/多变体、未收藏以及 `missAvUrl` 自定义域名跳转表现，并确认在详情预览 iframe 内显示紧凑无换行错位。
