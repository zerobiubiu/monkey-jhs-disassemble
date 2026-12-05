/**
 * dependency-cruiser 配置 —— 架构边界门禁（规范第 4 章 R1–R8）。
 *
 * 独立命令：`bun run check:arch`（见 package.json），**不接入 build / lint / test**，
 * 与既有 check-structure / check-docs / check-selectors / check-version 四道门禁同构。
 *
 * ## 与规范的对应关系
 *
 * | 规则 | 判定 | 本配置落点 |
 * | :--- | :--- | :--- |
 * | R1 结构封闭 | 源码单元不属于任何已声明的上下文/层/共享基座/组合根 | `no-orphans` + `no-unresolved` |
 * | R2 依赖方向 | 依赖指向更外层，或违反依赖矩阵 | `R2-*` 系列（kernel/platform/domain/application/adapter 方向） |
 * | R3 上下文隔离 | 上下文之间依赖不在显式白名单中 | `R3-cross-context`（白名单见 `arch/boundary-whitelist.json`） |
 * | R4 公开契约 | 跨上下文引用越过公开契约入口 | `R4-public-contract` |
 * | R5 无环 | 上下文级或单元级依赖图成环 | `no-circular`（含 `tsPreCompilationDeps: false`，type-only 环不计） |
 * | R6 引用深度 | 路径/引用深度超过约定上限 | `scripts/check-arch.ts`（depcruise 无法匹配 specifier） |
 * | R7 相对回溯 | 相对引用超过一层 | `scripts/check-arch.ts`（同上） |
 * | R8 共享基座方向 | 共享内核依赖平台/上下文；平台依赖上下文 | `R8-kernel-outbound` / `R8-platform-outbound` |
 *
 * ## 关键设计决定
 *
 * 1. **`tsPreCompilationDeps: false`** —— 规范 4.4 第 3 条「依赖图只统计普通引用，
 *    导出仅用于计算公开契约」。`PluginMap` 类型注册表与 `BasePlugin` 之间的
 *    `import type` 双向引用不构成运行时耦合，不计入环检测与跨上下文违规。
 * 2. **上下文根不参与环检测**（规范 4.4 第 4 条）—— `src/plugins/plugin-registry.ts`
 *    等纯类型注册表通过 `exclude` 排除。
 * 3. **只排除真正的测试模块/目录**（规范 4.4 第 1 条）—— `tests/` 在 `src/` 之外，
 *    本配置只扫 `src/`，天然隔离；严禁「遇到第一个测试标记就截断整个文件」。
 * 4. **存量违规走基线豁免，新增违规立即失败** —— 渐进绞杀（规范 8.3）期间，
 *    白名单登记现状边并注明理由与到期条件（规范 4.3）。禁止整体放行、合并模块或
 *    临时豁免来刷绿门禁。
 *
 * ## 演进
 *
 * P1（kernel/platform 二分）落地后，`kernel/` `platform/` 的 R8 规则才开始真正生效；
 * P3（插件四层）落地后，domain/application/adapter 的 R2 规则才生效。
 * 在此之前这些规则保持 enabled 但依赖 `boundary-whitelist.json` 的现状登记。
 */

export default {
    forbidden: [
        // ───────────── R1 结构封闭 ─────────────
        {
            name: 'R1-no-unresolved',
            comment: '引用了无法解析的模块（拼写错误 / 已删除文件 / 路径漂移）',
            severity: 'error',
            from: { path: '^src' },
            to: { path: 'could-not-resolve' }
        },
        {
            name: 'R1-no-orphans',
            comment: '孤立模块：不属于任何已声明的上下文 / 层 / 共享基座 / 组合根',
            severity: 'warn',
            from: { orphan: true, path: '^src/(?!types/|vite-env\\.d\\.ts)' },
            to: {}
        },

        // ───────────── R2 依赖方向（Clean Architecture 依赖矩阵）─────────────
        // 依赖矩阵（规范 4.2）：外层依赖内层，内层不知道外层存在。
        // 现状：`src/` 尚未按 kernel/platform/domain/application/adapter 物理分层，
        // 故这些规则按**目标物理目录**匹配；目录尚未建立时不会误报。
        {
            name: 'R2-domain-not-to-application',
            comment: '领域层不得依赖应用层（规范 4.2：Domain → Application ✗）',
            severity: 'error',
            from: { path: '^src/(plugins/[^/]+/domain|core/domain)/' },
            to: { path: '^src/(plugins/[^/]+/application|core/application)/' }
        },
        {
            name: 'R2-domain-not-to-adapter',
            comment: '领域层零 IO 零框架：不得依赖入站/出站适配（规范 3.3.1、4.2）',
            severity: 'error',
            from: { path: '^src/(plugins/[^/]+/domain|core/domain)/' },
            to: { path: '^src/(plugins/[^/]+/(inbound|outbound|ui)|components)/' }
        },
        {
            name: 'R2-domain-not-to-platform',
            comment: '领域层不得依赖平台（DB / HTTP / 日志 / 配置等纯技术能力）',
            severity: 'error',
            from: { path: '^src/(plugins/[^/]+/domain|core/domain)/' },
            to: { path: '^src/(core|platform)/' }
        },
        {
            name: 'R2-application-not-to-adapter',
            comment: '应用层不得依赖入站/出站适配的具体实现（规范 4.2）',
            severity: 'error',
            from: { path: '^src/plugins/[^/]+/application/' },
            to: { path: '^src/plugins/[^/]+/(inbound|outbound)/' }
        },

        // ───────────── R3 上下文隔离 ─────────────
        {
            name: 'R3-cross-context',
            comment:
                '跨上下文（插件域）依赖必须在显式白名单中登记（规范 4.1 R3 / 4.3 白名单语义）。' +
                '白名单见 arch/boundary-whitelist.json，由 scripts/check-arch-whitelist.ts 校验同步。',
            severity: 'error',
            from: { path: '^src/plugins/([^/]+)/' },
            to: {
                path: '^src/plugins/(?!\\1)([^/]+)/',
                pathNot: '^src/plugins/(base-plugin|plugin-manager|plugin-registry)\\.ts$'
            }
        },

        // ───────────── R4 公开契约 ─────────────
        // 注意：depcruise 的 `to.path` 匹配 **resolved 路径**，且不支持反向引用
        // 跨 from/to 共享捕获组（`\1` 在 to 中不可用）。因此「只拦跨域、放过同域」
        // 无法用单条正则表达，本条只负责粗筛出所有跨 `src/plugins/` 域的引用，
        // 由 `scripts/check-arch.ts` 读取本文件输出后做精确的域内/跨域判定与
        // 契约入口校验（规范 4.3：跨上下文引用只允许命中契约入口）。
        {
            name: 'R4-public-contract',
            comment:
                '跨上下文引用只允许命中该上下文的公开契约入口 `<domain>.contract.ts`（规范 4.3）。' +
                '本条为粗筛（depcruise 无法表达同域豁免），精确判定见 scripts/check-arch.ts。' +
                '禁止直引内部实现文件、ORM 模型、数据库连接、聚合内部实体、内部 helper。',
            severity: 'error',
            from: { path: '^src/(plugins|components|core)/' },
            to: {
                path: '^src/plugins/[^/]+/',
                pathNot: '^src/plugins/(base-plugin|plugin-manager|plugin-registry)\\.ts$'
            }
        },

        // ───────────── R5 无环 ─────────────
        {
            name: 'R5-no-circular',
            comment:
                '依赖图成环必须立即修复（规范 7.3「依赖环」触发线）。' +
                'type-only 环因 tsPreCompilationDeps:false 不计入（规范 4.4 第 3 条）。' +
                '环的处理顺序见规范 4.3 四步法，禁止用双向白名单「允许」环。',
            severity: 'error',
            from: { path: '^src' },
            to: { circular: true }
        },

        // ───────────── R6 / R7 引用深度与相对回溯 ─────────────
        // 不在本文件表达：depcruise 的 `to.path` 只匹配 **resolved 路径**，
        // 无法匹配原始 specifier（`../../../constants/status`），因此「相对回溯
        // 超过一层」判不出来。R6/R7 由 `scripts/check-arch.ts` 扫描源码字面量实现。

        // ───────────── R8 共享基座方向 ─────────────
        {
            name: 'R8-kernel-outbound',
            comment:
                '共享内核对项目内任何上层的出边必须为空（规范 3.3.5、4.2）。' +
                '只放跨上下文共享的领域原语（ID / 金额 / 时间范围 / 状态 / 错误）与纯规则。',
            severity: 'error',
            from: { path: '^src/kernel/' },
            to: { path: '^src/(platform|plugins|components|core|constants)/' }
        },
        {
            name: 'R8-platform-not-to-context',
            comment:
                '平台是纯技术能力，严禁依赖任何业务上下文（规范 3.3.5）。' +
                '可以依赖共享内核与第三方基础库。',
            severity: 'error',
            from: { path: '^src/platform/' },
            to: { path: '^src/(plugins|components)/' }
        },

        // ───────────── 组合根唯一性（规范 3.3.6）─────────────
        {
            name: 'composition-root-exclusive',
            comment:
                '除组合根外，任何层都不得 import 出站适配的具体实现（规范 3.3.4 禁止项）。' +
                '具体实现只在组合根创建；领域与应用层不自己 new 基础设施。',
            severity: 'error',
            from: { path: '^src/(?!main\\.tsx$|bootstrap/)' },
            to: { path: '^src/plugins/[^/]+/outbound/' }
        }
    ],

    options: {
        // 规范 4.4 第 1 条：扫描源码单元，排除生成代码与测试夹具。
        // 只排除真正的测试目录；tests/ 在 src/ 之外，天然不在扫描范围。
        doNotFollow: {
            path: 'node_modules|dist|archetype|\\.tmp-arch|tests/browser'
        },
        exclude: {
            // 规范 4.4 第 4 条：上下文根（纯类型再导出）不参与环检测。
            // plugin-registry 是 PluginMap 类型映射表，零运行时开销，
            // 其与 BasePlugin 的 import type 互引不是真实依赖。
            path: '^src/plugins/plugin-registry\\.ts$'
        },
        // 规范 4.4 第 3 条：依赖图只统计普通引用。
        // 关闭 TS 预编译依赖后，`import type` 不进入依赖图。
        tsPreCompilationDeps: false,
        tsConfig: { fileName: 'tsconfig.app.json' },
        // 规范 4.4 第 2 条：解析静态引用，忽略运行时拼接路径。
        // depcruise 默认只解析静态 import/require，dynamic import 单独标注。
        // 注意：schema 不允许 extensionAlias（.js→.ts 映射）；本项目源码全用
        // 无扩展名或 .ts/.tsx 显式路径，extensions 已足够。
        enhancedResolveOptions: {
            exportsFields: ['exports'],
            conditionNames: ['import', 'require', 'node', 'default'],
            mainFields: ['module', 'main', 'types', 'typings'],
            extensions: ['.ts', '.tsx', '.js', '.jsx', '.css', '.json']
        },
        // CSS 通过 `?raw` 导入，需作为模块解析
        parser: 'tsc'
    }
};
