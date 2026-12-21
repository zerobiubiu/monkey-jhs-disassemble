# 视频流发布日期：浅底胶囊、逐日色点和真实倒计时

> **状态**：已执行 · **生效版本**：v2.20.7  
> **影响范围**：JavDB 首页、列表页与每周推荐的发布日期  
> **替代关系**：替代 [26 的纯文字方案](26-card-publish-date-bold-text.md)

## 背景与方案

仅凭文字颜色无法直接看出距离发布还有几天，尤其是第 8 天以后的日期同为红色。现在日期旁显示「今天」或实际的「+N天」，色点负责表示远近。过去、空白和非法日期保留原样。

以本地日历日为准，按年月日比较，不用经过的小时数推算。绿色（今天）、黄色（+4 天）、红色（+8 天）的 OKLCH 锚点之间各分四等份，不在中间步骤舍入。第 8 天以后只固定颜色。日期数字、倒计时、底色和描边沿用色点的色相，分别调整明度和色度，避免黄色直接用作浅底文字。

## 实施

| 文件 | 变化 |
| :--- | :--- |
| `src/plugins/list-page/lp-publish-date.ts` | 保留原日期节点，复用已有胶囊；倒计时不写入日期原文，过期后解除包裹。本地零点刷新，监听各主列表新增卡片。 |
| `src/plugins/list-page-plugin.tsx`、`src/plugins/list-page/lp-filter.tsx` | 日期更新独立于耗时的列表过滤；每周推荐沿用自己的刷新入口。未改变排序、筛选计数或存储。 |
| `src/styles/list-page/lp-publish-date.css` | 单行胶囊、6px 色点、1px 描边、等宽数字与小号倒计时。窄卡优先保留评分数字，单卡比日期更窄时允许内部横向滚动，不修改站点列数。 |
| `tests/lp-publish-date-tone.test.ts` | 覆盖原文与节点保留、九档日期、跨年与闰日、动态追加、重排、本地零点和停止监听。 |
| `vite.config.ts`、`package.json`、`CHANGELOG.md` | 同步脚本版本、包版本和用户可见变化。 |

## 执行验证记录

环境：Windows x64、Bun、Vitest 4.1.10、OMP 托管 Chromium。使用 `SANDBOX_PORT=4199 bun run scripts/dev-sandbox.ts` 的列表夹具，将相对日期样本放入首屏和下一页响应，加载构建产物后点击「加载全部」。

| 检查 | 实际结果 |
| :--- | :--- |
| `bunx --no-install vitest run tests/{lp-publish-date-tone,auto-page-load-all,auto-page-cross-sort,lp-filter-compose,lp-dom-fc2-normal,weekly-recommend-card-adapters,weekly-recommend-card-processing,page-sort-restore}.test.ts` | 8 个文件，66 个用例通过。 |
| `bun run build` | 648 个模块；产物 `@version 2.20.7`。既有 Vite 配置与 layui-layer 旧版 CSS 警告不阻断构建。 |
| `bunx --no-install stylelint src/styles/list-page/lp-publish-date.css`、`bunx --no-install eslint src/plugins/list-page-plugin.tsx src/plugins/list-page/lp-filter.tsx src/plugins/list-page/lp-publish-date.ts` | 均退出 0。 |
| `bun run check:structure`、`bun run check:arch`、`bun run check:selectors`、`bun run check:version` | 均通过，脚本与包版本相同。 |
| 浏览器分页与明暗主题 | 首屏 8 张、加载后 16 张。过去、待定和非法日期不加胶囊。两套主题均为 9 个独立色点；+9、+30、+108、+366 天颜色相同而倒计时不同。无障碍树包含日期与相对天数。 |
| 对比度与布局 | 用浏览器合成的实际底色核算，日期 / 倒计时最低对比度：亮色 6.35 / 5.62，暗色 9.19 / 7.76。手机 320、375、430px 及桌面多列验证无换行或越界，预加载条不重叠。极窄桌面卡片验证了横向滚动。 |

限制与建议：以上为本地沙箱验证，不是线上站点。安装后可在自定义列数和每周推荐中核对宿主字体下的评分与日期间距。

## 后继说明

- 首页列表晚于 `document-idle` 挂载的补充修复见后继文档 [`28-card-publish-date-async-list.md`](28-card-publish-date-async-list.md)。
- 卡片底部信息行与双行徽章布局重构见后继文档 [`29-card-bottom-row-two-line-layout.md`](29-card-bottom-row-two-line-layout.md)。本文档原始结论保留。
