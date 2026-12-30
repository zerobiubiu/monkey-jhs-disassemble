# 29 · 重设计「MissAV 收藏本地清单」页面头部 UI

> **状态**：已执行
> **生效版本**：v2.25.8
> **影响范围**：`components/car-status-sync/missav-saved-list.tsx`、`styles/car-status-sync/javdb-missav-saved.css`

## 背景

`v2.25.7` 页面头部由 4 层独立 Bulma 块松散堆叠（总高约 `276px`）：

1. 标题与「默认顺序 / 按番号」分离按钮；
2. 灰框工具栏将 6 项统计与限流描述挤成纯文本串；
3. 两块各约 `60px` 高的独立提示横幅；
4. 亮青绿 `#00d1b2` 同时用于排序与「继续补查」，白字对比度不足且与筛选壳层/卡片主蓝割裂。

## 方案

- 收敛为单一圆角白底/暗色控制卡（`border-radius: 10px`），通过局部 CSS 变量统一明暗双主题并对齐 `filter-shell.css` 与 `lp-card.css` 风格；
- **顶行**：左侧标题 + 轻描边胶囊「仅本地 · 不同步 JavDB」；右侧为分段排序控制器（`默认顺序 | 按番号`）+ 竖分隔线 + 操作组（`#2563eb` 主色按钮、轻描边中性按钮、幽灵危险按钮「清空缓存」）；
- **遥测行**：`共 N 部` + 三段式缓存覆盖率进度条（命中绿 / 失败玫红 / 未命中灰）+ 百分比 + 圆点统计（`tabular-nums`）；右侧聚合 `.jhs-msl-stat-rendered` 与限流节奏；
- **通知区**：合并为卡内底部 `3px` 左侧彩条紧凑通知条，显著压缩垂直占用；完整保留全部 `data-jhs-msl-action` 与 `.jhs-msl-stat-rendered` 契约。

## 实施（改动文件清单）

- `src/components/car-status-sync/missav-saved-list.tsx`
- `src/styles/car-status-sync/javdb-missav-saved.css`
- `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/changes/08-ui-redesign/README.md`、`docs/changes/README.md`

## 执行验证记录

- **执行环境**：Windows x64，`bun` / `vitest 4.1.10` / `vite 8.2.1`
- **验证命令与实际输出**：见最终回复。
