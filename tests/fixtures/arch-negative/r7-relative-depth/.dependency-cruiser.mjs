/**
 * 负例夹具专用 depcruise 配置 —— 与生产 `.dependency-cruiser.mjs` 的规则集**逐条同名**，
 * 只把路径前缀从 `src/` 收敛为夹具自身的 `src/`（两者一致，故无需改写）。
 *
 * 为什么不用生产配置：生产配置里的 `tsConfig: { fileName: 'tsconfig.app.json' }`
 * 指向仓库根，夹具目录没有该文件会让 depcruise 报错。夹具刻意保持最小依赖图
 * （纯字面量模块、无 npm 依赖、无 CSS），因此不需要 tsconfig 即可解析。
 *
 * 关键：规则名必须与生产配置完全一致，否则负例测的就不是同一道门禁。
 */
export default {
    forbidden: [
        {
            name: 'R1-no-unresolved',
            severity: 'error',
            from: { path: '^src' },
            to: { path: 'could-not-resolve' }
        },
        {
            name: 'R2-domain-not-to-application',
            severity: 'error',
            from: { path: '^src/plugins/[^/]+/domain/' },
            to: { path: '^src/plugins/[^/]+/application/' }
        },
        {
            name: 'R2-domain-not-to-adapter',
            severity: 'error',
            from: { path: '^src/plugins/[^/]+/domain/' },
            to: { path: '^src/plugins/[^/]+/(inbound|outbound|ui)/' }
        },
        {
            name: 'R2-domain-not-to-platform',
            severity: 'error',
            from: { path: '^src/plugins/[^/]+/domain/' },
            to: { path: '^src/(core|platform)/' }
        },
        {
            name: 'R2-application-not-to-adapter',
            severity: 'error',
            from: { path: '^src/plugins/[^/]+/application/' },
            to: { path: '^src/plugins/[^/]+/(inbound|outbound)/' }
        },
        {
            name: 'R4-public-contract',
            severity: 'error',
            from: { path: '^src/(plugins|components|core)/' },
            to: {
                path: '^src/plugins/[^/]+/',
                pathNot: '^src/plugins/(base-plugin|plugin-manager|plugin-registry)\\.ts$'
            }
        },
        {
            name: 'R5-no-circular',
            severity: 'error',
            from: { path: '^src' },
            to: { circular: true }
        },
        {
            name: 'R8-kernel-outbound',
            severity: 'error',
            from: { path: '^src/kernel/' },
            to: { path: '^src/(platform|plugins|components|core|constants)/' }
        },
        {
            name: 'R8-platform-not-to-context',
            severity: 'error',
            from: { path: '^src/platform/' },
            to: { path: '^src/(plugins|components)/' }
        },
        {
            name: 'composition-root-exclusive',
            severity: 'error',
            from: { path: '^src/(?!main\\.tsx$|bootstrap/)' },
            to: { path: '^src/plugins/[^/]+/outbound/' }
        }
    ],
    options: {
        doNotFollow: { path: 'node_modules' },
        // 规范 4.4 第 3 条：依赖图只统计普通引用（type-only 不计）
        tsPreCompilationDeps: false,
        enhancedResolveOptions: {
            extensions: ['.ts', '.tsx', '.js', '.jsx', '.css', '.json']
        }
    }
};
