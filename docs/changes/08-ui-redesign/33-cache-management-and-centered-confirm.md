# 33 · 缓存管理列表和居中清理确认

> **生效版本**：v2.25.12  
> **范围**：设置 → 缓存管理、通用确认框定位、设置弹层尺寸约束  
> **前置**：[清理范围与不可撤销提示](32-remove-destructive-list-buttons-and-confirm-all-cache-clears.md)

## 背景

确认框原先给弹层传入了不带单位的坐标字符串，并用固定偏移量估算弹窗尺寸，无法根据实际文案换行和窗口大小居中。缓存管理原先把每项操作做成三颗同宽按钮，数据散在两栏卡片中，不易比较。DMM 预览伴生缓存已有独立条目，汇总时却又追加了一次。设置弹层打开时按像素写死宽高，窗口缩小后仍沿用旧尺寸。

## 方案与影响

- 未传鼠标位置的确认框由弹层按实际尺寸居中；指定鼠标位置时仍跟随指针。单项和全部清理都先说明范围、条数、容量、后果，默认聚焦「取消」，关闭不执行清理。
- 设置弹层保留原有内联宽高与右下角拖拽缩放，并用 `max-width: min(960px, 92vw)`、`max-height: min(700px, 86dvh)` 限制视口上限；窗口缩小时弹层不溢出并重新居中。
- 缓存项目按行对齐。记录数和按 JSON 估算的容量分别展示，占用条表示该项在缓存总量中的比重，不代表浏览器剩余配额。窄屏改成两行布局。查看只在对应行下方展开，收起时释放文本，导出保持 JSON 格式。
- 清理全部仅处理面板列出的项目，每项计入一次。清理预览视频会一起清理 DMM 伴生链接；反向单独清理链接不删除视频缓存。空项目禁用操作，统计未完成时不能清理全部。不会删除收藏或清单，也不在收藏清单页恢复清理按钮。

## 改动文件

- 确认框与持久化：`src/platform/ui/util-popup.ts`、`src/platform/storage/persistent-data-store.ts`、`src/plugins/car-status-sync/javdb-saved/missav-saved-list-cache.ts`。
- 面板与样式：`src/components/setting-panels/cache-panel.tsx`、`src/components/setting/cache-item-html.tsx`、`src/components/setting/setting-dialog.tsx`、`src/styles/setting-plugin.css`（含设置弹层视口上限）、`src/styles/setting/cache-management.css`。
- 统计与操作：`src/plugins/setting-plugin.tsx`、`src/plugins/setting/cache-management.ts`、`src/plugins/setting/setting-form-bind.ts`。
- 验收：`tests/setting/cache-management.test.ts`、`tests/e2e/run-userscript-smoke.ts`。版本及索引：`package.json`、`vite.config.ts`、`CHANGELOG.md`、本目录与上级变更索引。

## 后续验证建议

更新弹层依赖后，使用本地沙箱在滚动面板内分别打开单项和全部清理，改变窗口宽高后检查中心位置、默认焦点与退出行为；不要用真实缓存试删。

## 执行验证记录

执行环境：Windows x64，bun / vitest 4.1.10 / vite 8.2.1。

验证命令：`bunx vitest run tests/setting/cache-management.test.ts tests/setting-redesign.test.ts tests/setting-dialog-render.test.ts tests/missav-saved-list.test.ts tests/setting/batch-concurrency.test.ts tests/persistent-data-migration.test.ts tests/persistent-namespace-refresh.test.ts tests/fav-sync-bind.test.ts tests/blacklist-add-single-page.test.ts tests/dpb-rating-revision.test.ts`，10 个文件 114 个用例全部通过。

验证命令：`bun run lint:css && bun run lint && bun run check:selectors && bun run check:version && bun run check:arch && bun run check:structure && bun run check:docs`，全部通过；版本 2.25.12，架构 589 modules，结构 510 files / 100 dirs，文档 291 链接 / 219 编号文档。

验证命令：`bun run build`，通过；`dist/monkey-jhs-disassemble.user.js` 2,428.03 kB / gzip 596.92 kB。

浏览器实测：隔离 Chrome 加载最终构建，设置弹层在 1568×773 → 390×844 → 320×568 → 1440×900 视口缩放中按视口上限贴合且重新居中，内容高度与弹层高度一致；右下角拖拽可将 960×665 缩为 860×615，拉大后上限为 960×700。确认框中心偏差不超过 0.02px，Esc 与取消仅关闭确认框并恢复触发按钮焦点；单项清理在隔离上下文中将 4 条 / 475 B 更新为 3 条 / 128 B。

端到端冒烟：`bun run verify:userscript:e2e` 中新增的缓存布局、确认框居中与取消保护三项断言通过；4 项既有设置项断言失败（面板边框、`minmax` 计算列文本分割、快捷键背景透明度）与本次改动无关。

验证结论：通过。
