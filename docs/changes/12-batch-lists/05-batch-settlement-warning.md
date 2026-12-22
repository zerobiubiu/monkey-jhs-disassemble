# 已逐项确认的批量任务不因辅助标记丢写而误报失败

> **文档类型**：变更记录 / 修复
> **文档状态**：已执行
> **影响范围**：批量评价与清单结算、结果提示、跨页防重
> **前置文档**：[执行页归属与完成回执](04-batch-owner-and-settlement.md)
> **替代关系**：补充辅助标记无法保存时的处理，不改变任务归属、逐项确认和暂停规则。
> **生效版本**：v2.20.13

## 1. 背景

所有视频的评价和清单都已逐项写后回读时，若最后将 GM `:v3:pending` 置为 `false` 的写入被丢弃，原先的校验异常会跳过同源完成回执与最终通知。结果窗因此显示「执行未完成」，引导用户重复提交。

## 2. 方案

先写同源已完成 ID，再独立更新并校验 GM 待办标记。标记未保存时保留成功数和实际待完成数，在结果中另行提示存储异常。逐项回执、首次预写、失败退避、手动暂停的持久化异常不按辅助标记处理。未完成的旧任务不自动清空，停止执行或暂停自动恢复仅暂停，不撤销已成功的站点操作。

## 3. 实施

| 文件 | 内容 |
| :--- | :--- |
| `src/plugins/list-page/batch-lists/journal.ts` | 独立记录防重信息，报告 GM 待办标记保存结果 |
| `src/plugins/list-page/batch-lists/executor.ts` | 保留逐项结算状态，提示标记未保存 |
| `tests/batch-lists-execution.test.ts` | 单独丢弃结算标记，模拟另一页只能读取预写快照 |
| `package.json`、`vite.config.ts`、`CHANGELOG.md`、`docs/architecture/batch-lists-flow.md`、本目录与上级 `README.md` | 版本和文档同步 |

## 4. 执行验证记录

Windows，Bun 1.5.0、Vitest 4.1.10、Vite 8.2.1，OMP 托管 WebKit 隔离站点。

| 命令 | 实际输出 |
| :--- | :--- |
| `bun run test tests/batch-lists-execution.test.ts tests/batch-lists-service.test.ts tests/batch-lists-journal.test.ts tests/batch-lists-composition.test.ts tests/batch-lists-ui.test.ts tests/batch-lists-groups.test.ts tests/batch-lists-ratings.test.ts tests/batch-lists-shortcuts.test.ts` | 8 文件、170 用例全部通过 |
| `bun run build`、`bun run check:version`、检查构建产物头 | 648 模块，2,262.66 kB，gzip 556.77 kB；`@version 2.20.13` 与两个版本字段一致 |
| `bun run lint`、`bun run check:structure`、`bun run check:arch`、`bun run check:alias`、`bun run check:selectors` | ESLint 退出码 0；499 文件、99 目录；576 模块、无跨域违规；8 个别名一致；78 文件、233 个选择器字面量 |

浏览器使用真实 Web Locks、窗口、执行器与日志，模拟网站和 GM，仅丢弃结算 `false` 写入。原页显示「同步完成」2/2、待完成 0、失败 0，附待办标记未保存提示，重试按钮 0。另一页强制退回单键预写快照，执行中与关闭后都没有弹窗或提交，手动继续入口 0。另测 1/2 时关闭原页：恢复只提交 `demo2`，状态「同步完成」1/1，再检查没有新增请求。

限制：未操作真实账号和 Tampermonkey。若两种辅助记录都不可用，同时逐项分片也无法读取，仅凭旧的预写快照无法还原成功事实。Vite 配置加载、第三方 CSS 旧语法、Node localStorage 提示未影响检查结果。

## 5. 后续验证建议

遇到待办标记未保存提示时先核对实际未确认数及扩展存储状态，勿重复提交已确认项目。不要用清空浏览器缓存或删除独立评价账本代替清理批量恢复记录。
