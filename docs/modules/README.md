# 模块声明卡（docs/modules）

> **文档类型**：架构（模块级声明）
> **文档状态**：✅ 当前
> **来源**：v2.0.0 架构重构引入的域声明卡；2026-12-14 起从 `src/plugins/<domain>/MODULE.md` 迁入 `docs/modules/<domain>.md`
> **相关文档**：[`../../ARCHITECTURE.md`](../../ARCHITECTURE.md)、[`../decisions/README.md`](../decisions/README.md)、[`../reference/README.md`](../reference/README.md)

本目录是 `ARCHITECTURE.md` §1.3「层级自治」的**域级细节自管层**：收口 23 个**有内部结构**的插件域的文件清单、公开契约、实际协作边与相关测试；根级文档不复制这些细节。
24 个单文件插件的声明见 [`../reference/README.md`](../reference/README.md)（`plugin-catalog.md`）；代码目录不再放 `.md`。

## 索引

| 域 | 声明卡 | 代码目录 |
|---|---|---|
| `auto-page` | [auto-page.md](auto-page.md) | `src/plugins/auto-page/` |
| `blacklist` | [blacklist.md](blacklist.md) | `src/plugins/blacklist/` |
| `car-status-sync` | [car-status-sync.md](car-status-sync.md) | `src/plugins/car-status-sync/` |
| `detail-page-button` | [detail-page-button.md](detail-page-button.md) | `src/plugins/detail-page-button/` |
| `fc2-123av` | [fc2-123av.md](fc2-123av.md) | `src/plugins/fc2-123av/` |
| `filter-surface` | [filter-surface.md](filter-surface.md) | `src/plugins/filter-surface/` |
| `history` | [history.md](history.md) | `src/plugins/history/` |
| `list-page` | [list-page.md](list-page.md) | `src/plugins/list-page/` |
| `list-reading-status` | [list-reading-status.md](list-reading-status.md) | `src/plugins/list-reading-status/` |
| `list-reflow` | [list-reflow.md](list-reflow.md) | `src/plugins/list-reflow/` |
| `list-waterfall` | [list-waterfall.md](list-waterfall.md) | `src/plugins/list-waterfall/` |
| `missav-auto-page` | [missav-auto-page.md](missav-auto-page.md) | `src/plugins/missav-auto-page/` |
| `missav-card-group` | [missav-card-group.md](missav-card-group.md) | `src/plugins/missav-card-group/` |
| `missav-status-filter` | [missav-status-filter.md](missav-status-filter.md) | `src/plugins/missav-status-filter/` |
| `missav-video-preview` | [missav-video-preview.md](missav-video-preview.md) | `src/plugins/missav-video-preview/` |
| `new-video` | [new-video.md](new-video.md) | `src/plugins/new-video/` |
| `other-site` | [other-site.md](other-site.md) | `src/plugins/other-site/` |
| `preview-video` | [preview-video.md](preview-video.md) | `src/plugins/preview-video/` |
| `rating-display` | [rating-display.md](rating-display.md) | `src/plugins/rating-display/` |
| `setting` | [setting.md](setting.md) | `src/plugins/setting/` |
| `site-tag-filter` | [site-tag-filter.md](site-tag-filter.md) | `src/plugins/site-tag-filter/` |
| `status-tag-filter` | [status-tag-filter.md](status-tag-filter.md) | `src/plugins/status-tag-filter/` |
| `video-lists-tag` | [video-lists-tag.md](video-lists-tag.md) | `src/plugins/video-lists-tag/` |

## 阅读顺序

1. 先读 [`../../ARCHITECTURE.md`](../../ARCHITECTURE.md) 了解分级、模块总览、依赖规则与门禁。
2. 再按本索引进入目标域的声明卡：职责 → 用例入口 → 公开契约 → 协作边 → 相关测试。
3. 跨域写入/依赖只通过契约；边界白名单见 [`../../arch/boundary-whitelist.json`](../../arch/boundary-whitelist.json)。

## 维护约定

- 新增/修改域的文件清单、契约导出、协作边或测试时，同步更新对应声明卡。
- 历史变更文档保留旧路径（`src/plugins/<domain>/MODULE.md`）作为当时事实；当前路径以本索引与 [`../decisions/README.md`](../decisions/README.md)（`module-declarations-in-docs.md`）为准，迁移记录见 [`../changes/README.md`](../changes/README.md)（`13-docs-governance/01-module-docs-migration.md`）。
- 代码目录（含 `src/plugins/<domain>/`）不得新增 `.md`；项目文档统一放 `docs/`。
