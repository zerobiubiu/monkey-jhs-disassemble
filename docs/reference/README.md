# 参考事实（docs/reference）

> **分类**：当前有效的参考事实（随宿主站点与代码演进更新）
> **上级入口**：[`docs/README.md`](../README.md)
> **治理**：现状文档，可更新；不像历史变更文档那样冻结正文。

本目录收录开发增强层时依赖的**外部/当前事实**：宿主 JavDB 站点的视觉语言与 DOM 结构，以及插件与共享基座的当前完整清单（机器校验落点）。

## 文档清单

| 文档 | 内容概览 | 何时更新 |
| :--- | :--- | :--- |
| [`javdb-site-style.md`](javdb-site-style.md) | JavDB 站点视觉风格：Bulma 基座、字体栈、Bulma 语义色 + JavDB 自有强调色（导航 `#0a0a0a`、演员链接 `#f09`、评分 `#fc8300`）、暗色主题、圆角/阴影、布局与断点、组件规则、与增强层对接要点 | 站点改版或实测发现视觉事实变化时 |
| [`javdb-site-structure.md`](javdb-site-structure.md) | JavDB 站点结构：页面类型与通用骨架、详情/列表/演员/标签/用户清单/系列/榜单/搜索页的 DOM 层级与容器关系、扩展注入标记、选择器实测计数 | 站点 DOM 改版时（同步验证选择器） |
| [`plugin-catalog.md`](plugin-catalog.md) | 插件与共享基座模块清单：47 个插件（含站点拆分/flag）、kernel 9 + platform 89 文件；`bun run check:docs` 的 `check-doc-catalog` 校验数据落点 | 增删插件/共享基座模块时（同步 `ARCHITECTURE.md` 计数） |

## 阅读顺序与相关入口

1. 先读 [`../README.md`](../README.md) 了解文档地图。
2. 界面/样式相关改动先读 `javdb-site-style.md`；DOM/选择器相关改动先读 `javdb-site-structure.md` 与站点选择器注册表基线。
3. 插件与共享模块的增删/职责以 `plugin-catalog.md` 为准，域内部结构见 [`../modules/README.md`](../modules/README.md)。
4. 选择器有效性历史审计与注册表实现见 [`../changes/README.md`](../changes/README.md)（`02-foundation/` 主题）。
