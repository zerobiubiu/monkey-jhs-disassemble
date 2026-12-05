/**
 * 架构路径别名的**单一事实来源**（规范 4.1 R6/R7）。
 *
 * vite.config.ts 与 vitest.config.ts 都从这里导入，保证打包、测试、类型检查
 * 三处别名永不漂移。`scripts/check-alias.ts` 额外校验本文件与
 * `tsconfig.app.json` 的 `paths` 一致（tsc 不支持从外部模块读 paths）。
 *
 * 为什么需要别名：规范 R7 禁止相对引用回溯超过一层，而本项目重构前有
 * 442 处 `../../`（其中 37 处三层）。别名让跨层引用写成 `@platform/storage`，
 * 移动文件时无需连带修改所有调用方 —— 这是 P1–P5 大规模目录调整的前提。
 *
 * 别名语义（与规范 3.3 的逻辑单元对应）：
 *   @kernel      共享内核：跨上下文共享的领域原语，出边为空
 *   @platform    平台：纯技术能力（DB / HTTP / 日志 / 配置 / 锁 / 队列）
 *   @plugins    插件上下文（限界上下文 / 边界模块）
 *   @components  入站适配层的 React 组件（jsxToString 渲染为 HTML 字符串）
 *   @constants   常量（共享内核的一部分，纯数据无行为）
 *   @types-app  类型声明（注意：不用 `@types`，那是 TS 内置的 node_modules 约定）
 *   @resources  静态资源（SVG 图标等）
 *   @styles     CSS（经 `?raw` 导入为字符串）
 */
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

// 本文件位于 `arch/`，仓库根是上一级 —— 注意不能写成 `resolve(here, 'src')`，
// 那会得到 `arch/src`（曾因此让 vitest 解析失败，而 tsc 用 tsconfig paths
// 恰好正确、掩盖了这个 bug）。
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = (...segments: string[]): string => resolve(repoRoot, 'src', ...segments);

/** 别名映射：键为 import 前缀，值为绝对路径。 */
export const ARCH_ALIASES: Record<string, string> = {
    '@kernel': src('kernel'),
    '@platform': src('platform'),
    '@plugins': src('plugins'),
    '@components': src('components'),
    '@constants': src('constants'),
    // 注意：不用 `@types` —— 那是 TypeScript 内置的 node_modules 类型包约定，
    // 会与 `@types/react` 等解析冲突。故别名名与目录名故意不同。
    '@types-app': src('types'),
    '@resources': src('resources'),
    '@styles': src('styles')
};

/**
 * 别名 → tsconfig `paths` 目标的**显式**映射。
 *
 * 不能从别名名推导目录名：`@types-app` 指向 `src/types`（见上）。
 * 本表与 `ARCH_ALIASES` 的键必须一一对应，由 `scripts/check-alias.ts` 双向校验。
 */
export const ARCH_ALIAS_TSCONFIG_PATHS: Record<string, string[]> = {
    '@kernel/*': ['./src/kernel/*'],
    '@platform/*': ['./src/platform/*'],
    '@plugins/*': ['./src/plugins/*'],
    '@components/*': ['./src/components/*'],
    '@constants/*': ['./src/constants/*'],
    '@types-app/*': ['./src/types/*'],
    '@resources/*': ['./src/resources/*'],
    '@styles/*': ['./src/styles/*']
};
