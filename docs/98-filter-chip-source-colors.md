# 98 - 筛选芯片按来源上色、按内容排布

> **文档类型**：📝 变更记录（不可变变更文档）
> **文档状态**：✅ 已执行
> **生效版本**：v2.9.6
> **影响范围**：`src/styles/filter-chip-base.css`、`src/styles/car-status-sync/javdb-missav-saved.css`、`src/styles/preload-status-badge.css`、`src/styles/status-tag-filter-plugin.css`、`src/styles/video-lists-tag.css`、`src/styles/site-tag-filter/site-tag-filter.css`、`src/platform/site/filter-chips.ts`、`src/plugins/site-tag-filter/stgf-ui.ts`、`src/plugins/status-tag-filter/stf-ui.ts`、`src/plugins/video-lists-tag/ui/vlt-filter-bar.ts`
> **前置文档**：[`97-filter-stack-panel-background.md`](97-filter-stack-panel-background.md)

## 1. 背景

带底板之后，选项仍是同一套白底细框，长短不一，彼此边界弱。用户要求选项对齐、边界更独立，并按来源上色：视频清单标签自带颜色，状态标签和卡片原生标签有颜色，MissAV 收藏有主题色。

## 2. 方案

- 芯片容器改为 `display: flex; flex-wrap: wrap; gap: 6px`，芯片按内容宽度排布、行内左对齐；行首仍由 `.jhs-filter-stack` 的 `subgrid` 对齐到同一列，短标签不再被撑成同样宽。
- 未选芯片只留很轻的内高光与 1px 投影（`rgb(255 255 255 / 45%)` + `rgb(15 23 42 / 8%)`），悬停只加深描边，不抬起。选中改为该色实底白字，并改成内阴影。
- 颜色来源：
  - 站内标签：抄页面上同文案 `.tag` 的计算底色和字色；
  - 状态：`STATUS_TAG_CONFIG` 的原色（已观看 `#d7a80c`、已收藏 `#25b1dc`、已屏蔽 `#de3333`），星级用卡片评分徽标 `#ffc107`，选中实色用描边 `#d97706`；
  - 清单：标签 `style`，没有则抄页面上的 `.jhs-vlt-tag-link`；
  - MissAV 已收藏：`#fff1f2` / `#cc0f35`。未收藏选中用中性 `#4a4a4a`，不借用玫红；
  - 预加载：排队灰、请求琥珀、成功绿、失败红。
- 实色徽章（浅字）休息态用同色浅底 + 同色深字（浅底混 92% 白、字混 60% 黑、边框混 55% 白），选中回到原色；浅底徽章（深字）直接复用原色。无标签 / 无状态保持中性虚线，底用实色 `#fff` / 暗色 `#242424`，不留透明洞。

## 3. 实施清单

| 文件 | 变更说明 |
|------|----------|
| `src/styles/filter-chip-base.css` | 内容宽度排布、轻投影、`--jhs-chip-*` |
| `src/styles/car-status-sync/javdb-missav-saved.css` | 同网格；玫红只给 `saved` |
| `src/styles/preload-status-badge.css` | 四态浅底 |
| `src/styles/*filter*.css` | 选中改读 `--jhs-chip-solid` |
| `src/platform/site/filter-chips.ts` | `applyChipTone` |
| 三个筛选栏 UI | 建芯片时写入来源色 |
| `vite.config.ts`、`package.json`、`docs/README.md`、`CHANGELOG.md` | 递增至 `2.9.6` |

## 4. 执行验证记录

- **执行环境**：Windows / Bun / Vitest 4.1.10 / 本机 Chrome + 离线沙盒（已灌演示数据）
- **实际输出**：`lint:css`、`tsc -b`、`build`（`@version 2.9.6`）通过；定向 2 文件 / 33 用例与 `bun run test` 111 文件 / 1365 用例均通过（最终树）；`check:docs`、`check:version` 在文档写完后复核
- **前端或调用方验证**：五栏芯片行首均为 `x = 384`，宽度按内容 50–98px 不等。沙盒夹具里含磁链量到 `rgb(224, 242, 254)` / `rgb(3, 105, 161)`，高清量到 `rgb(254, 243, 199)` / `rgb(146, 64, 14)`，这是 `dev-sandbox/fixtures` 的假色，不是原站基线；真站仍按同文案 `.tag` 的计算样式抄色。状态芯片休息态为同色浅底深字（已收藏 `rgb(238, 249, 252)` / `rgb(15, 71, 88)` / 边 `rgb(157, 220, 239)`、已观看 `rgb(252, 248, 236)` / `rgb(86, 67, 5)`、星级 `rgb(255, 250, 235)` / `rgb(102, 77, 3)`）；选中为原色实底白字（已观看 `#d7a80c`、星级 `#d97706`，均为 150ms 过渡结束后的落定值）。无标签/无状态为实底 `#fff` 虚线。全部芯片 `scrollWidth` 未超过 `clientWidth`，`transform` 均为 `none`。清单色本次沙盒没有对应徽章，未当已实测。
- **已知限制**：选中态白字压在实色上（已观看 `#d7a80c` 约 2.2:1、星级 `#d97706` 约 3.1:1），低于 AA；这与宿主卡片标签同款配色一致，未再私自加深。
- **已知限制**：清单标签若当前页既无 `style` 也无已渲染徽章，芯片保持中性底，直到缓存或徽章出现。

## 5. 后续验证建议

- 在真实列表页打开已有清单标签和状态标签的页面，核对芯片色是否与卡片徽章一致。
