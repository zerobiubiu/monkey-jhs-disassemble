/**
 * run-userscript-smoke.ts —— 用户脚本端到端冒烟（仿真站点，独立浏览器）。
 *
 * 用途：在**不接触真实站点、不接触用户浏览器数据**的前提下，验证重构后的
 * 产物仍能正常启动并把增强层挂到页面上。用户授权：「测试时可以自行搭建
 * 原始网站用来测试脚本运行情况」。
 *
 * ## 做法
 *
 * 1. 启动独立 profile 的 headless Chrome（与 `verify:restore:browser` 同款隔离）；
 * 2. 用 CDP `Fetch` 拦截三类请求：
 *    - `https://javdb.com/*`、`https://missav.ws/*` → `tests/e2e/fixtures/*.html`
 *    - `https://cdn.jsdelivr.net/*` → 本地 `node_modules` 的同名库文件（离线可跑）
 * 3. `Page.addScriptToEvaluateOnNewDocument` 注入 GM_* 垫片（GM_setValue 等）；
 * 4. 导航后 `Runtime.evaluate` 注入 `dist/monkey-jhs-disassemble.user.js`；
 * 5. 断言启动后的页面状态（页面上下文、注入的 UI 元素、无启动异常）。
 *
 * ## 与真实站点的差异（已知限制）
 *
 * - 夹具只保留增强层依赖的最小 DOM，不覆盖全部站点页面形态；
 * - `GM_xmlhttpRequest` 是空实现，依赖网络的功能（跨站同步、榜单抓取）不会真正运行；
 * - 因此本脚本是**启动级冒烟**，不替代 `bun run test` 的 1044 个单测，也不替代
 *   真实站点的人工验收。
 *
 * 用法：
 *   bun run dist/monkey-jhs-disassemble.user.js 存在后执行
 *   bun run tests/e2e/run-userscript-smoke.ts
 * 可用 `JHS_TEST_BROWSER` 指定浏览器路径（不自动安装）。
 */
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const repoRoot = path.resolve(import.meta.dir, '../..');
const USER_SCRIPT = process.env.JHS_USER_SCRIPT
    ? path.resolve(process.env.JHS_USER_SCRIPT)
    : path.join(repoRoot, 'dist/monkey-jhs-disassemble.user.js');

const executable =
    process.env.JHS_TEST_BROWSER ||
    (process.platform === 'win32'
        ? path.join(process.env.PROGRAMFILES || 'C:/Program Files', 'Google/Chrome/Application/chrome.exe')
        : Bun.which('chromium') || Bun.which('google-chrome'));

if (!executable || !(await Bun.file(executable).exists())) {
    throw new Error(
        '未找到已有 Chrome/Chromium；请用 JHS_TEST_BROWSER 指定路径（本脚本不安装浏览器）'
    );
}
if (!(await Bun.file(USER_SCRIPT).exists())) {
    throw new Error(`未找到产物 ${USER_SCRIPT}；请先执行 \`bun run build\``);
}

/** CDN 路径 → 本地文件（保持与 vite.config.ts 的 @require 版本一致）。 */
const CDN_MAP: Array<[RegExp, string]> = [
    [/jquery@4\.0\.0\/dist\/jquery\.min\.js$/, 'node_modules/jquery/dist/jquery.min.js'],
    [
        /tabulator-tables@6\.5\.2\/dist\/js\/tabulator\.min\.js$/,
        'node_modules/tabulator-tables/dist/js/tabulator.min.js'
    ],
    [/layui-layer@1\.0\.9\/dist\/layer\.min\.js$/, 'node_modules/layui-layer/dist/layer.js'],
    [/blueimp-md5@2\.19\.0\/js\/md5\.min\.js$/, 'node_modules/blueimp-md5/js/md5.min.js'],
    [
        /toastify-js@1\.12\.0\/src\/toastify\.min\.js$/,
        'node_modules/toastify-js/src/toastify.js'
    ],
    [
        /localforage@1\.10\.0\/dist\/localforage\.min\.js$/,
        'node_modules/localforage/dist/localforage.min.js'
    ],
    [/viewerjs@1\.11\.8\/dist\/viewer\.min\.js$/, 'node_modules/viewerjs/dist/viewer.min.js']
];

/**
 * @require 库的 CDN URL（顺序与产物头部一致）。
 *
 * Tampermonkey 用 **`<script>` 标签**注入 @require；本脚本必须同样用真实 `<script>`
 * 元素，而不是 `Runtime.evaluate` —— `layer.js` 依赖 `document.currentScript`，
 * 在 eval 上下文会抛错导致 `window.layer` 缺失（jsdom 探针 + 端到端实测均复现）。
 * URL 由 CDP Fetch 拦截映射到本地 `node_modules`，全程离线。
 */
const REQUIRED_LIB_URLS = [
    'https://cdn.jsdelivr.net/npm/jquery@4.0.0/dist/jquery.min.js',
    'https://cdn.jsdelivr.net/npm/tabulator-tables@6.5.2/dist/js/tabulator.min.js',
    'https://cdn.jsdelivr.net/npm/layui-layer@1.0.9/dist/layer.min.js',
    'https://cdn.jsdelivr.net/npm/blueimp-md5@2.19.0/js/md5.min.js',
    'https://cdn.jsdelivr.net/npm/toastify-js@1.12.0/src/toastify.min.js',
    'https://cdn.jsdelivr.net/npm/localforage@1.10.0/dist/localforage.min.js',
    'https://cdn.jsdelivr.net/npm/viewerjs@1.11.8/dist/viewer.min.js'
];

/** 仿真站点路由表。 */
const SITE_ROUTES: Array<[RegExp, string]> = [
    [/^https:\/\/javdb\.com\/v\//, 'tests/e2e/fixtures/javdb-detail.html'],
    [/^https:\/\/javdb\.com\//, 'tests/e2e/fixtures/javdb-list.html'],
    [/^https:\/\/missav\.ws\//, 'tests/e2e/fixtures/missav-list.html']
];

/** GM API 垫片（页面上下文执行）。 */
const GM_SHIM = `
(() => {
  const store = new Map();
  globalThis.unsafeWindow = globalThis;
  globalThis.GM_info = { script: { version: 'e2e' } };
  globalThis.GM_setValue = (k, v) => { store.set(k, v); };
  globalThis.GM_getValue = (k, d) => (store.has(k) ? store.get(k) : d);
  globalThis.GM_deleteValue = (k) => { store.delete(k); };
  globalThis.GM_listValues = () => [...store.keys()];
  globalThis.GM_addValueChangeListener = () => 1;
  globalThis.GM_removeValueChangeListener = () => {};
  globalThis.GM_registerMenuCommand = () => 1;
  globalThis.GM_unregisterMenuCommand = () => {};
  globalThis.GM_openInTab = () => ({ close: () => {} });
  globalThis.GM_xmlhttpRequest = (details) => {
    // 空实现：仿真站点不提供真实站点 API；调用方按失败处理即可（不抛同步异常）。
    setTimeout(() => {
      details && details.onerror && details.onerror({ status: 0, statusText: 'e2e-stub' });
      details && details.onload && details.onload({ status: 0, responseText: '' });
    }, 0);
    return { abort() {} };
  };
  globalThis.__jhsE2EErrors = [];
  globalThis.addEventListener('error', (e) => { globalThis.__jhsE2EErrors.push(String(e.message)); });
  globalThis.addEventListener('unhandledrejection', (e) => {
    globalThis.__jhsE2EErrors.push(String((e.reason && e.reason.message) || e.reason));
  });
})();
`;

interface RunResult {
    ok: boolean;
    page: 'javdb-list' | 'javdb-detail' | 'missav-list';
    checks: Array<{ name: string; ok: boolean; detail?: string }>;
}

const directory = await mkdtemp(path.join(tmpdir(), 'jhs-e2e-smoke-'));
let browser: ReturnType<typeof spawn> | undefined;
let socket: WebSocket | undefined;
let sequence = 0;
const pending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (error: Error) => void }
>();

function send<T = Record<string, unknown>>(
    method: string,
    params: Record<string, unknown> = {},
    sessionId?: string
): Promise<T> {
    return new Promise((resolve, reject) => {
        const id = ++sequence;
        pending.set(id, { resolve: (v) => resolve(v as T), reject });
        socket!.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
}

const safetyTimer = setTimeout(() => {
    browser?.kill();
    for (const item of pending.values()) item.reject(new Error('端到端冒烟超时'));
}, 120_000);

const results: RunResult[] = [];

try {
    const profile = path.join(directory, 'profile');
    browser = spawn(
        executable,
        [
            '--headless=new',
            '--disable-gpu',
            '--disable-extensions',
            '--no-first-run',
            '--no-default-browser-check',
            '--disable-background-networking',
            '--remote-debugging-address=127.0.0.1',
            '--remote-debugging-port=0',
            '--allow-file-access-from-files',
            `--user-data-dir=${profile}`,
            'about:blank'
        ],
        { stdio: 'ignore' }
    );

    let marker: string | undefined;
    for (let i = 0; i < 200; i++) {
        try {
            marker = await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8');
            break;
        } catch {
            await sleep(100);
        }
    }
    if (!marker) throw new Error('测试浏览器没有提供调试端点');
    const [port, endpoint] = marker.trim().split(/\r?\n/);
    socket = new WebSocket(`ws://127.0.0.1:${port}${endpoint}`);
    await new Promise((resolve, reject) => {
        socket!.addEventListener('open', resolve, { once: true });
        socket!.addEventListener('error', reject, { once: true });
    });

    let sessionId: string | undefined;
    let targetId: string | undefined;
    socket.addEventListener('message', (event) => {
        const message = JSON.parse(event.data as string) as {
            id?: number;
            method?: string;
            params?: Record<string, unknown>;
            result?: Record<string, unknown>;
            error?: { message: string };
        };
        if (message.id !== undefined) {
            const item = pending.get(message.id);
            if (!item) return;
            pending.delete(message.id);
            if (message.error) item.reject(new Error(message.error.message));
            else item.resolve(message.result ?? {});
            return;
        }
        // 拦截请求：仿真页面 + 本地库
        if (message.method === 'Fetch.requestPaused') {
            const params = message.params as {
                requestId: string;
                request: { url: string };
            };
            const url = params.request.url;
            void (async () => {
                try {
                    const route = SITE_ROUTES.find(([pattern]) => pattern.test(url));
                    if (route) {
                        const html = await readFile(path.join(repoRoot, route[1]), 'utf8');
                        await send('Fetch.fulfillRequest', {
                            requestId: params.requestId,
                            responseCode: 200,
                            responseHeaders: [
                                { name: 'content-type', value: 'text/html; charset=utf-8' }
                            ],
                            body: Buffer.from(html).toString('base64')
                        }, sessionId);
                        return;
                    }
                    const cdn = CDN_MAP.find(([pattern]) => pattern.test(url));
                    if (cdn) {
                        const source = await readFile(path.join(repoRoot, cdn[1]), 'utf8');
                        await send('Fetch.fulfillRequest', {
                            requestId: params.requestId,
                            responseCode: 200,
                            responseHeaders: [
                                { name: 'content-type', value: 'application/javascript; charset=utf-8' }
                            ],
                            body: Buffer.from(source).toString('base64')
                        }, sessionId);
                        return;
                    }
                    await send('Fetch.continueRequest', { requestId: params.requestId }, sessionId);
                } catch {
                    try {
                        await send('Fetch.failRequest', {
                            requestId: params.requestId,
                            errorReason: 'Failed'
                        }, sessionId);
                    } catch {
                        /* 忽略 */
                    }
                }
            })();
        }
    });

    // 建页并启用拦截
    const created = await send<{ targetId: string }>('Target.createTarget', { url: 'about:blank' });
    targetId = created.targetId;
    const attached = await send<{ sessionId: string }>('Target.attachToTarget', {
        targetId,
        flatten: true
    });
    sessionId = attached.sessionId;

    await send('Page.enable', {}, sessionId);
    await send('Runtime.enable', {}, sessionId);
    await send(
        'Fetch.enable',
        { patterns: [{ urlPattern: 'https://*/*', requestStage: 'Request' }] },
        sessionId
    );
    await send(
        'Page.addScriptToEvaluateOnNewDocument',
        { source: GM_SHIM },
        sessionId
    );

    const userscript = await readFile(USER_SCRIPT, 'utf8');

    /** 跑一个页面：导航 → 注入脚本 → 等待 → 断言。 */
    async function runPage(
        page: RunResult['page'],
        url: string,
        evaluate: string
    ): Promise<RunResult> {
        await send('Page.navigate', { url }, sessionId);
        await sleep(600); // 等夹具加载
        // 先按 Tampermonkey 的 @require 顺序注入库（真实 <script> 标签，见 REQUIRED_LIB_URLS）
        const libLoad = await send<{
            exceptionDetails?: { exception?: { description?: string } };
        }>(
            'Runtime.evaluate',
            {
                expression: `(async () => {
                    const urls = ${JSON.stringify(REQUIRED_LIB_URLS)};
                    for (const url of urls) {
                        await new Promise((resolve, reject) => {
                            const script = document.createElement('script');
                            script.src = url;
                            script.onload = resolve;
                            script.onerror = () => reject(new Error('load failed: ' + url));
                            document.head.appendChild(script);
                        });
                    }
                    return urls.length;
                })()`,
                awaitPromise: true,
                userGesture: true
            },
            sessionId
        );
        if (libLoad.exceptionDetails) {
            return {
                ok: false,
                page,
                checks: [
                    {
                        name: '@require 库加载',
                        ok: false,
                        detail:
                            libLoad.exceptionDetails.exception?.description ?? '库加载失败'
                    }
                ]
            };
        }
        const injected = await send<{ exceptionDetails?: { text?: string } }>(
            'Runtime.evaluate',
            { expression: userscript, awaitPromise: false, userGesture: true },
            sessionId
        );
        if (injected.exceptionDetails) {
            return {
                ok: false,
                page,
                checks: [
                    {
                        name: '脚本注入',
                        ok: false,
                        detail: JSON.stringify(injected.exceptionDetails).slice(0, 600)
                    }
                ]
            };
        }
        await sleep(1200); // 等插件 handle 完成
        const evaluated = await send<{ result?: { value?: unknown }; exceptionDetails?: unknown }>(
            'Runtime.evaluate',
            { expression: evaluate, returnByValue: true, awaitPromise: true },
            sessionId
        );
        const checks = (evaluated.result?.value ?? []) as RunResult['checks'];
        return { ok: checks.every((c) => c.ok), page, checks };
    }

    // ① JavDB 列表页
    results.push(
        await runPage(
            'javdb-list',
            'https://javdb.com/',
            `(async () => {
                const checks = [];
                const add = (name, ok, detail) => checks.push({ name, ok, detail });
                add('clog 已挂载', typeof window.clog === 'object' && typeof window.clog.log === 'function');
                add('storageManager 已挂载', !!window.storageManager);
                add('页面上下文 isListPage', window.isListPage === true, '实际=' + window.isListPage);
                add('筛选栈已注入', !!document.querySelector('.jhs-filter-stack'));
                add('批量侧栏已注入', !!document.querySelector('.jhs-lp-batch-side'));
                add('无启动异常', (globalThis.__jhsE2EErrors || []).length === 0,
                    (globalThis.__jhsE2EErrors || []).join(' | '));
                return checks;
            })()`
        )
    );

    // ② JavDB 详情页
    results.push(
        await runPage(
            'javdb-detail',
            'https://javdb.com/v/smoke001',
            `(async () => {
                const checks = [];
                const add = (name, ok, detail) => checks.push({ name, ok, detail });
                add('页面上下文 isDetailPage', window.isDetailPage === true, '实际=' + window.isDetailPage);
                add('详情页快捷区已注入',
                    !!document.querySelector('.jhs-stars, .jhs-rating-actions, .jhs-detail-buttons'),
                    'stars=' + !!document.querySelector('.jhs-stars'));
                add('无启动异常', (globalThis.__jhsE2EErrors || []).length === 0,
                    (globalThis.__jhsE2EErrors || []).join(' | '));
                return checks;
            })()`
        )
    );

    // ③ MissAV 列表页
    results.push(
        await runPage(
            'missav-list',
            'https://missav.ws/en',
            `(async () => {
                const checks = [];
                const add = (name, ok, detail) => checks.push({ name, ok, detail });
                add('clog 已挂载', typeof window.clog === 'object');
                add('无启动异常', (globalThis.__jhsE2EErrors || []).length === 0,
                    (globalThis.__jhsE2EErrors || []).join(' | '));
                add('MissAV 卡片元信息或筛选栈已注入',
                    !!document.querySelector('.jhs-missav-card-meta, .jhs-missav-filter-stack'));
                return checks;
            })()`
        )
    );
} finally {
    clearTimeout(safetyTimer);
    try {
        socket?.close();
    } catch {
        /* 忽略 */
    }
    browser?.kill();
    await sleep(300);
    await rm(directory, { recursive: true, force: true }).catch(() => undefined);
}

// ───────────── 报告 ─────────────

let failed = 0;
for (const result of results) {
    console.log(`\n【${result.page}】${result.ok ? 'PASS' : 'FAIL'}`);
    for (const check of result.checks) {
        console.log(`  ${check.ok ? '✓' : '✗'} ${check.name}${check.detail ? ` —— ${check.detail}` : ''}`);
        if (!check.ok) failed++;
    }
}

if (results.length === 0 || failed > 0) {
    console.log(`\n端到端冒烟：FAIL（${failed} 项未通过）`);
    process.exit(1);
}
console.log(`\n端到端冒烟：PASS（${results.length} 个页面 / ${results.reduce((n, r) => n + r.checks.length, 0)} 项断言）`);
process.exit(0);