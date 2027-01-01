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

import { listStyleRelKeys, styleResourceName } from '../../arch/external-styles-plugin';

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
    [/^https:\/\/javdb\.com\/\?smoke=home/, 'tests/e2e/fixtures/javdb-home.html'],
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
  globalThis.GM_getResourceText = (name) => (globalThis.__jhsResources && globalThis.__jhsResources[name]) || '';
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
    page: 'javdb-home' | 'javdb-list' | 'javdb-detail' | 'missav-list';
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
    const e2eResources: Record<string, string> = {
        jhs_css_layer: await readFile(path.join(repoRoot, 'node_modules/layui-layer/layer.css'), 'utf8'),
        jhs_css_toastify: await readFile(path.join(repoRoot, 'node_modules/toastify-js/src/toastify.css'), 'utf8'),
        jhs_css_viewer: await readFile(path.join(repoRoot, 'node_modules/viewerjs/dist/viewer.min.css'), 'utf8'),
        jhs_css_tabulator: await readFile(
            path.join(repoRoot, 'node_modules/tabulator-tables/dist/css/tabulator_semanticui.min.css'),
            'utf8'
        )
    };
    const stylesRoot = path.join(repoRoot, 'src/styles');
    for (const relKey of listStyleRelKeys(stylesRoot)) {
        e2eResources[styleResourceName(relKey)] = await readFile(path.join(stylesRoot, relKey), 'utf8');
    }
    await send(
        'Page.addScriptToEvaluateOnNewDocument',
        { source: `globalThis.__jhsResources = ${JSON.stringify(e2eResources)};` },
        sessionId
    );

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
                const loadAllBtn = document.querySelector('.jhs-lp-batch-side > .jhs-load-all-btn');
                const loadAllStyle = loadAllBtn ? getComputedStyle(loadAllBtn) : null;
                add('加载全部按钮原生挂在左侧栏首位',
                    !!loadAllBtn &&
                    loadAllBtn.parentElement?.classList.contains('jhs-lp-batch-side') === true &&
                    !loadAllBtn.classList.contains('is-docked') &&
                    loadAllStyle?.position === 'relative',
                    'pos=' + loadAllStyle?.position + ' cls=' + loadAllBtn?.className);
                // 快捷键：ArrowRight 应点击分页下一页（拦截默认导航后计数）
                let nextClicked = 0;
                const nextLink = document.querySelector('body > section > div > nav > a.pagination-next');
                nextLink?.addEventListener('click', (event) => {
                    event.preventDefault();
                    nextClicked++;
                });
                document.body.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'ArrowRight', bubbles: true, cancelable: true
                }));
                const { promise: pageDelay, resolve: resolvePageDelay } = Promise.withResolvers();
                setTimeout(resolvePageDelay, 200);
                await pageDelay;
                add('快捷键 ArrowRight 触发下一页', nextClicked === 1, '实际=' + nextClicked);
                // 无上一页链接时 ArrowLeft 不应被拦截（与旧 KeyPageTurning 行为一致）
                document.querySelector('body > section > div > nav > a.pagination-previous')?.remove();
                const leftDispatched = document.body.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'ArrowLeft', bubbles: true, cancelable: true
                }));
                add('无上一页链接时 ArrowLeft 不拦截', leftDispatched === true,
                    'dispatchEvent=' + leftDispatched);
                // 浮条尚未出现（未选中）：Alt+A 应不可用、不拦截按键
                const altABefore = document.body.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'q', altKey: true, bubbles: true, cancelable: true
                }));
                add('浮条未出现时 Alt+Q 不拦截', altABefore === true, 'dispatchEvent=' + altABefore);
                // 快捷键：Ctrl+A 应触发左侧批量栏「全选」并阻止浏览器默认全选文本
                let selectAllClicked = 0;
                document.querySelector('.jhs-lp-batch-side [data-act="select-all"]')
                    ?.addEventListener('click', () => { selectAllClicked++; });
                const ctrlADispatched = document.body.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'a', ctrlKey: true, bubbles: true, cancelable: true
                }));
                const { promise: ctrlADelay, resolve: resolveCtrlADelay } = Promise.withResolvers();
                setTimeout(resolveCtrlADelay, 150);
                await ctrlADelay;
                add('快捷键 Ctrl+A 触发全选', selectAllClicked === 1, '实际=' + selectAllClicked);
                add('快捷键 Ctrl+A 阻止浏览器默认全选', ctrlADispatched === false,
                    'dispatchEvent=' + ctrlADispatched);
                // 全选后浮条出现：与详情页共用的 Alt+A 应触发浮条「收藏」
                let batchFavClicked = 0;
                document.querySelector('.jhs-lp-batch-layer [data-act="favorite"]')
                    ?.addEventListener('click', () => { batchFavClicked++; });
                const batchAltADispatched = document.body.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'q', altKey: true, bubbles: true, cancelable: true
                }));
                const { promise: batchFavDelay, resolve: resolveBatchFavDelay } = Promise.withResolvers();
                setTimeout(resolveBatchFavDelay, 150);
                await batchFavDelay;
                add('批量浮条 Alt+Q 触发收藏', batchFavClicked === 1, '实际=' + batchFavClicked);
                add('批量浮条 Alt+Q 阻止浏览器默认', batchAltADispatched === false,
                    'dispatchEvent=' + batchAltADispatched);
                add('无启动异常', (globalThis.__jhsE2EErrors || []).length === 0,
                    (globalThis.__jhsE2EErrors || []).join(' | '));
                return checks;
            })()`
        )
    );

    // ①c 列表页星级快捷键（独立页面：与批量写操作错开，避免 busy 禁用星星）
    results.push(
        await runPage(
            'javdb-list',
            'https://javdb.com/?smoke=rating',
            `(async () => {
                const checks = [];
                const add = (name, ok, detail) => checks.push({ name, ok, detail });
                document.querySelector('.jhs-lp-batch-side [data-act="select-all"]')?.click();
                const { promise: starReady, resolve: resolveStarReady } = Promise.withResolvers();
                setTimeout(resolveStarReady, 150);
                await starReady;
                let starClicked = 0;
                document.querySelector('.jhs-lp-batch-layer .jhs-star[data-score="3"]')
                    ?.addEventListener('click', () => { starClicked++; });
                const dispatched = document.body.dispatchEvent(new KeyboardEvent('keydown', {
                    key: '3', altKey: true, bubbles: true, cancelable: true
                }));
                const { promise: starDelay, resolve: resolveStarDelay } = Promise.withResolvers();
                setTimeout(resolveStarDelay, 150);
                await starDelay;
                add('批量浮条 Alt+3 触发三星', starClicked === 1, '实际=' + starClicked);
                add('批量浮条 Alt+3 阻止浏览器默认', dispatched === false,
                    'dispatchEvent=' + dispatched);
                add('无启动异常', (globalThis.__jhsE2EErrors || []).length === 0,
                    (globalThis.__jhsE2EErrors || []).join(' | '));
                return checks;
            })()`
        )
    );

    // ①d 列表页双击 ESC 清空选择（单击不清空；弹层打开时 ESC 优先关层）
    results.push(
        await runPage(
            'javdb-list',
            'https://javdb.com/?smoke=esc',
            `(async () => {
                const checks = [];
                const add = (name, ok, detail) => checks.push({ name, ok, detail });
                const wait = (ms) => {
                    const { promise, resolve } = Promise.withResolvers();
                    setTimeout(resolve, ms);
                    return promise;
                };
                document.querySelector('.jhs-lp-batch-side [data-act="select-all"]')?.click();
                await wait(120);
                add('双击前已选中', !!document.querySelector('.jhs-lp-batch-layer'));
                // 真实场景：鼠标点选后 activeElement 就是卡片勾选框（input type=checkbox）
                const checkbox = document.querySelector('.jhs-lp-batch-checkbox');
                checkbox?.focus();
                add('勾选控件已聚焦', document.activeElement === checkbox);
                const pressEscape = () => (document.activeElement ?? document.body).dispatchEvent(
                    new KeyboardEvent('keydown', {
                        key: 'Escape', bubbles: true, cancelable: true
                    })
                );
                pressEscape();
                await wait(80);
                add('单击 Esc 不清空选择', !!document.querySelector('.jhs-lp-batch-layer'));
                pressEscape();
                await wait(120);
                const clearButton = document.querySelector('.jhs-lp-batch-side [data-act="clear"]');
                add('双击 Esc 清空选择',
                    !document.querySelector('.jhs-lp-batch-layer') && clearButton?.disabled === true);
                // 勾选聚焦时 Ctrl+A 仍应全选（checkbox 不视为文本输入）
                const checkboxAfterClear = document.querySelector('.jhs-lp-batch-checkbox');
                checkboxAfterClear?.focus();
                const ctrlADispatched = (document.activeElement ?? document.body).dispatchEvent(
                    new KeyboardEvent('keydown', {
                        key: 'a', ctrlKey: true, bubbles: true, cancelable: true
                    })
                );
                await wait(120);
                add('勾选聚焦时 Ctrl+A 仍全选',
                    !!document.querySelector('.jhs-lp-batch-layer') && ctrlADispatched === false);
                document.body.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 's', altKey: true, bubbles: true, cancelable: true
                }));
                await wait(900);
                add('弹层已打开', !!document.querySelector('#shortcut-panel'));
                document.body.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'Escape', bubbles: true, cancelable: true
                }));
                await wait(300);
                const panelAfterEsc = document.querySelector('#shortcut-panel');
                add('弹层打开时 Esc 优先关层且不清空',
                    (!panelAfterEsc || getComputedStyle(panelAfterEsc).display === 'none') &&
                    !!document.querySelector('.jhs-lp-batch-layer'));
                add('无启动异常', (globalThis.__jhsE2EErrors || []).length === 0,
                    (globalThis.__jhsE2EErrors || []).join(' | '));
                return checks;
            })()`
        )
    );

    // ①b JavDB 首页（列表容器尚未出现 → pageType=home；批量侧栏仍应可用）
    results.push(
        await runPage(
            'javdb-home',
            'https://javdb.com/?smoke=home',
            `(async () => {
                const checks = [];
                const add = (name, ok, detail) => checks.push({ name, ok, detail });
                add('页面上下文 home（isListPage=false）', window.isListPage === false,
                    '实际=' + window.isListPage);
                add('首页批量侧栏已注入', !!document.querySelector('.jhs-lp-batch-side'));
                let selectAllClicked = 0;
                document.querySelector('.jhs-lp-batch-side [data-act="select-all"]')
                    ?.addEventListener('click', () => { selectAllClicked++; });
                const ctrlADispatched = document.body.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'a', ctrlKey: true, bubbles: true, cancelable: true
                }));
                const { promise: ctrlADelay, resolve: resolveCtrlADelay } = Promise.withResolvers();
                setTimeout(resolveCtrlADelay, 150);
                await ctrlADelay;
                add('首页 Ctrl+A 触发全选', selectAllClicked === 1, '实际=' + selectAllClicked);
                add('首页 Ctrl+A 阻止浏览器默认全选', ctrlADispatched === false,
                    'dispatchEvent=' + ctrlADispatched);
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
                // 快捷键：默认 Alt+S 打开设置 → 切到管理页 → 录制改键
                document.body.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 's', altKey: true, bubbles: true, cancelable: true
                }));
                const { promise: shortcutDelay, resolve: resolveShortcutDelay } = Promise.withResolvers();
                setTimeout(resolveShortcutDelay, 900);
                await shortcutDelay;
                add('快捷键 Alt+S 打开设置', !!document.querySelector('#shortcut-panel'));
                // 设置页统一设计：分组侧栏、卡片分区、窄容器表单
                const sideMenu = document.querySelector('[role="tablist"]');
                add('侧栏分组', document.querySelectorAll('.side-menu-group').length === 3);
                const sideText = sideMenu?.textContent || '';
                add('侧栏无 emoji',
                    ['💾', '⚙️', '🚫', '🌐', '🧹', '📋', '🔄', '🎬', '⚡', '⌨️', '📊', '🔁']
                        .every((emoji) => !sideText.includes(emoji)));
                document.querySelector('#tab-base-panel')?.click();
                const { promise: baseSwitchDelay, resolve: resolveBaseSwitchDelay } = Promise.withResolvers();
                setTimeout(resolveBaseSwitchDelay, 100);
                await baseSwitchDelay;
                const baseSection = document.querySelector('#base-panel .jhs-setting-section');
                const baseSectionBody = document.querySelector('#base-panel .jhs-setting-section-body');
                const baseSectionStyle = baseSection ? getComputedStyle(baseSection) : null;
                const baseBodyStyle = baseSectionBody ? getComputedStyle(baseSectionBody) : null;
                add('面板分区为卡片',
                    baseSectionStyle?.borderTopWidth === '0px' &&
                    baseBodyStyle?.borderTopWidth === '1px' &&
                    baseBodyStyle?.borderTopLeftRadius === '10px' &&
                    baseBodyStyle?.backgroundColor === 'rgb(255, 255, 255)',
                    'sectionBorder=' + baseSectionStyle?.borderTopWidth +
                    ' bodyBorder=' + baseBodyStyle?.borderTopWidth +
                    ' bodyRadius=' + baseBodyStyle?.borderTopLeftRadius +
                    ' bodyBg=' + baseBodyStyle?.backgroundColor);
                const baseRow = document.querySelector('#base-panel .setting-item');
                const baseRowStyle = baseRow ? getComputedStyle(baseRow) : null;
                add('窄容器表单切单列',
                    baseRowStyle?.display === 'flex' && baseRowStyle?.flexDirection === 'column',
                    'display=' + baseRowStyle?.display + ' flexDirection=' + baseRowStyle?.flexDirection);
                const basePanel = document.querySelector('#base-panel');
                add('基础配置无横向溢出',
                    !!basePanel && basePanel.scrollWidth <= basePanel.clientWidth + 1,
                    'scroll=' + basePanel?.scrollWidth + ' client=' + basePanel?.clientWidth);
                // border-box + 独立滚动：最后一行应能滚到可视区
                const baseScrollable = !!basePanel && basePanel.scrollHeight > basePanel.clientHeight;
                if (basePanel) basePanel.scrollTop = basePanel.scrollHeight;
                const { promise: baseScrollDelay, resolve: resolveBaseScrollDelay } = Promise.withResolvers();
                setTimeout(resolveBaseScrollDelay, 80);
                await baseScrollDelay;
                const lastSection = basePanel?.querySelector('.jhs-setting-section:last-child');
                const basePanelRect = basePanel?.getBoundingClientRect();
                const lastSectionRect = lastSection?.getBoundingClientRect();
                add('表单面板可滚到底部',
                    baseScrollable &&
                    !!basePanelRect && !!lastSectionRect &&
                    lastSectionRect.bottom <= basePanelRect.bottom + 1,
                    'scrollable=' + baseScrollable);
                add('底栏无 emoji',
                    !(document.querySelector('#saveBtn')?.textContent || '').includes('🗃️'));
                add('诊断/操作同步与其它面板同容器',
                    document.querySelector('#diagnostics-panel')?.parentElement ===
                        document.querySelector('#base-panel')?.parentElement &&
                    document.querySelector('#op-sync-panel')?.parentElement ===
                        document.querySelector('#base-panel')?.parentElement);
                const panelDelay = async () => {
                    const { promise, resolve } = Promise.withResolvers();
                    setTimeout(resolve, 80);
                    await promise;
                };
                const emojiPattern = /[\\u{1F300}-\\u{1FAFF}\\u{2600}-\\u{27BF}\\u{2328}]/u;
                const panelHasNoEmoji = (id) => {
                    const panel = document.getElementById(id);
                    return !!panel && !emojiPattern.test(panel.textContent || '');
                };
                document.querySelector('#tab-cache-panel')?.click();
                await panelDelay();
                add('缓存面板无 emoji 图标', panelHasNoEmoji('cache-panel'));
                const cachePanel = document.getElementById('cache-panel');
                const cacheRows = Array.from(cachePanel.querySelectorAll('.cache-item'));
                add('缓存项目的操作在面板内且不横向溢出',
                    cacheRows.length > 0 && cachePanel.scrollWidth <= cachePanel.clientWidth + 1 &&
                    cacheRows.every(row => {
                        const actions = row.querySelectorAll('button');
                        return actions.length === 3 && Array.from(actions).every(button => {
                            const rect = button.getBoundingClientRect();
                            return rect.width > 0 && rect.right <= cachePanel.getBoundingClientRect().right + 1;
                        });
                    }));
                const cleanAll = cachePanel.querySelector('#clean-all');
                if (cleanAll && !cleanAll.disabled) {
                    cleanAll.click();
                    await panelDelay();
                    const prompt = document.querySelector('.jhs-cache-confirm');
                    const box = prompt?.getBoundingClientRect();
                    add('清理确认框居中并默认选中取消', !!box &&
                        Math.abs(box.left + box.width / 2 - innerWidth / 2) <= 1 &&
                        Math.abs(box.top + box.height / 2 - innerHeight / 2) <= 1 &&
                        document.activeElement?.textContent === '取消');
                    prompt?.querySelector('.layui-layer-btn1')?.click();
                    await panelDelay();
                    add('取消后不清空缓存也不关闭设置', cachePanel.isConnected && !cleanAll.disabled);
                }
                document.querySelector('#tab-backup-panel')?.click();
                await panelDelay();
                const backupNoEmoji = panelHasNoEmoji('backup-panel');
                document.querySelector('#tab-diagnostics-panel')?.click();
                await panelDelay();
                const diagnosticsNoEmoji = panelHasNoEmoji('diagnostics-panel');
                const diagnosticsPanel = document.getElementById('diagnostics-panel');
                add('诊断面板无横向溢出',
                    !!diagnosticsPanel && diagnosticsPanel.scrollWidth <= diagnosticsPanel.clientWidth + 1,
                    'scroll=' + diagnosticsPanel?.scrollWidth + ' client=' + diagnosticsPanel?.clientWidth);
                document.querySelector('#tab-op-sync-panel')?.click();
                await panelDelay();
                add('备份/诊断/操作同步无 emoji 图标',
                    backupNoEmoji && diagnosticsNoEmoji && panelHasNoEmoji('op-sync-panel'));
                document.querySelector('#tab-shortcut-panel')?.click();
                const { promise: shortcutSwitchDelay, resolve: resolveShortcutSwitchDelay } = Promise.withResolvers();
                setTimeout(resolveShortcutSwitchDelay, 80);
                await shortcutSwitchDelay;
                const shortcutInputs = document.querySelectorAll('#shortcut-panel .shortcut-input');
                add('快捷键管理页动作行', shortcutInputs.length === 20, '实际=' + shortcutInputs.length);
                add('快捷键分组结构', document.querySelectorAll('#shortcut-panel .shortcut-group').length === 4,
                    '实际=' + document.querySelectorAll('#shortcut-panel .shortcut-group').length);
                add('评分矩阵保留 5 个录制框',
                    document.querySelectorAll('#shortcut-panel .shortcut-rating-cell .shortcut-input').length === 5);
                const summaryText = document.querySelector('#shortcut-status-summary')?.textContent || '';
                add('快捷键摘要显示总数', summaryText.includes('20 项'), 'summary=' + summaryText);
                // 范围筛选：详情应隐藏列表组、保留批量浮条组
                document.querySelector('[data-shortcut-filter="detail"]')?.click();
                add('范围筛选：详情隐藏列表组',
                    document.querySelector('[data-shortcut-group="list"]')?.hidden === true &&
                    document.querySelector('[data-shortcut-group="detail-batch"]')?.hidden === false);
                document.querySelector('[data-shortcut-filter="all"]')?.click();
                // 总开关降权（保留可浏览性）
                const enabledToggle = document.querySelector('#shortcutEnabled');
                enabledToggle?.click();
                add('总开关关闭时列表降权',
                    document.querySelector('#shortcut-panel .shortcut-body')?.classList.contains('is-disabled') === true);
                enabledToggle?.click();
                add('总开关恢复后取消降权',
                    document.querySelector('#shortcut-panel .shortcut-body')?.classList.contains('is-disabled') === false);
                const shortcutPanel = document.querySelector('#shortcut-panel');
                add('快捷键管理页可见',
                    !!shortcutPanel && getComputedStyle(shortcutPanel).display !== 'none');
                add('面板切换后为 flex 布局',
                    !!shortcutPanel && getComputedStyle(shortcutPanel).display === 'flex',
                    'display=' + (shortcutPanel ? getComputedStyle(shortcutPanel).display : ''));
                const ratingSlot = document.querySelector('[data-shortcut-slot="rate-3"]');
                const ratingKeys = ratingSlot ? ratingSlot.querySelectorAll('kbd') : [];
                add('评分矩阵键帽渲染',
                    ratingKeys.length === 2 &&
                    ratingKeys[0].textContent === 'Alt' &&
                    ratingKeys[1].textContent === '3',
                    'keycaps=' + Array.from(ratingKeys).map((kbd) => kbd.textContent).join('+'));
                const rating1Slot = document.querySelector('[data-shortcut-slot="rate-1"]');
                const rating1Keys = rating1Slot ? rating1Slot.querySelectorAll('kbd') : [];
                add('评分矩阵 1 星键帽',
                    rating1Keys.length === 2 &&
                    rating1Keys[0].textContent === 'Alt' &&
                    rating1Keys[1].textContent === '1',
                    'keycaps=' + Array.from(rating1Keys).map((kbd) => kbd.textContent).join('+'));
                const scrollBody = document.querySelector('#shortcut-panel .shortcut-body');
                add('主体可纵向滚动',
                    !!scrollBody &&
                    getComputedStyle(scrollBody).overflowY === 'auto' &&
                    scrollBody.scrollHeight > scrollBody.clientHeight,
                    'scrollH=' + scrollBody?.scrollHeight + ' clientH=' + scrollBody?.clientHeight);
                if (scrollBody) scrollBody.scrollTop = scrollBody.scrollHeight;
                const { promise: scrollDelay, resolve: resolveScrollDelay } = Promise.withResolvers();
                setTimeout(resolveScrollDelay, 80);
                await scrollDelay;
                const lastGroup = document.querySelector('[data-shortcut-group="detail"]');
                const bodyRect = scrollBody ? scrollBody.getBoundingClientRect() : null;
                const lastRect = lastGroup ? lastGroup.getBoundingClientRect() : null;
                add('滚动到底部可到达最后一组',
                    !!bodyRect && !!lastRect &&
                    lastRect.top < bodyRect.bottom && lastRect.bottom > bodyRect.top);
                if (scrollBody) scrollBody.scrollTop = 0;
                const shortcutRow = document.querySelector('[data-shortcut-row="detail-fav"]');
                const shortcutRowStyle = shortcutRow ? getComputedStyle(shortcutRow) : null;
                const gridColumns = (shortcutRowStyle?.gridTemplateColumns || '').trim();
                add('窄容器行布局切为单列',
                    shortcutRowStyle?.display === 'grid' &&
                    gridColumns.split(/\\s+/).filter(Boolean).length === 1,
                    'columns=' + gridColumns);
                const shortcutSlot = document.querySelector('[data-shortcut-slot="detail-fav"]');
                add('键位槽宽度充足',
                    !!shortcutSlot && shortcutSlot.getBoundingClientRect().width >= 140,
                    'w=' + (shortcutSlot ? Math.round(shortcutSlot.getBoundingClientRect().width) : 0));
                const shortcutBody = document.querySelector('#shortcut-panel .shortcut-body');
                add('面板无横向溢出',
                    !!shortcutBody && shortcutBody.scrollWidth <= shortcutBody.clientWidth + 1,
                    'scroll=' + shortcutBody?.scrollWidth + ' client=' + shortcutBody?.clientWidth);
                const shortcutInput = document.querySelector('#shortcut-detail-fav');
                const shortcutInputStyle = shortcutInput
                    ? getComputedStyle(shortcutInput)
                    : null;
                const shortcutSlotStyle = shortcutSlot ? getComputedStyle(shortcutSlot) : null;
                add('快捷键输入框可点击（非禁用外观）',
                    shortcutInputStyle?.cursor === 'pointer' &&
                    shortcutInputStyle?.opacity === '0' &&
                    shortcutSlotStyle?.backgroundColor === 'rgb(248, 250, 252)' &&
                    shortcutSlotStyle?.borderTopWidth === '1px',
                    'cursor=' + shortcutInputStyle?.cursor +
                    ' opacity=' + shortcutInputStyle?.opacity +
                    ' slotBg=' + shortcutSlotStyle?.backgroundColor +
                    ' slotBorder=' + shortcutSlotStyle?.borderTopWidth);
                if (shortcutInput) {
                    shortcutInput.click();
                    shortcutInput.dispatchEvent(new KeyboardEvent('keydown', {
                        key: 'j', altKey: true, bubbles: true, cancelable: true
                    }));
                }
                add('快捷键录制改键', !!shortcutInput && shortcutInput.value === 'Alt+J',
                    '实际=' + (shortcutInput && shortcutInput.value));
                const keycaps = document.querySelectorAll('[data-shortcut-slot="detail-fav"] kbd');
                add('键帽渲染为独立键帽',
                    keycaps.length === 2 &&
                    keycaps[0].textContent === 'Alt' &&
                    keycaps[1].textContent === 'J',
                    'keycaps=' + Array.from(keycaps).map((kbd) => kbd.textContent).join('+'));
                // 录制态按 Esc 只取消录制，不得关掉设置弹层（全局 ESC 门闩必须让路）
                shortcutInput?.click();
                shortcutInput?.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'Escape', bubbles: true, cancelable: true
                }));
                const { promise: escDelay, resolve: resolveEscDelay } = Promise.withResolvers();
                setTimeout(resolveEscDelay, 150);
                await escDelay;
                add('录制 Esc 只取消录制',
                    !!document.querySelector('#shortcut-panel') &&
                    document.querySelector('#shortcut-detail-fav')?.value === 'Alt+J',
                    'panel=' + !!document.querySelector('#shortcut-panel') +
                    ' value=' + document.querySelector('#shortcut-detail-fav')?.value);
                // 冲突反馈：收藏改为 Alt+W（与默认「已看」冲突）→ 顶部条点名、槽标红
                shortcutInput?.click();
                shortcutInput?.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'w', altKey: true, bubbles: true, cancelable: true
                }));
                const { promise: conflictDelay, resolve: resolveConflictDelay } = Promise.withResolvers();
                setTimeout(resolveConflictDelay, 150);
                await conflictDelay;
                const conflictBar = document.querySelector('#shortcut-conflict-hint');
                add('冲突条点名「已看」',
                    conflictBar?.hidden === false &&
                    (conflictBar?.textContent || '').includes('已看'),
                    'text=' + (conflictBar?.textContent || ''));
                add('冲突键位槽标红',
                    document.querySelector('[data-shortcut-slot="detail-fav"]')?.classList.contains('is-conflict') === true);
                // 自动修复：每组保留第一个动作，其余分配未占用推荐键
                document.querySelector('#shortcut-auto-fix')?.click();
                const { promise: autoFixDelay, resolve: resolveAutoFixDelay } = Promise.withResolvers();
                setTimeout(resolveAutoFixDelay, 120);
                await autoFixDelay;
                const watchedAfterFix = document.querySelector('#shortcut-detail-watched');
                add('自动修复分配未占用键位',
                    conflictBar?.hidden === true &&
                    !!watchedAfterFix && watchedAfterFix.value.startsWith('Alt+Shift+'),
                    'value=' + watchedAfterFix?.value);
                add('自动修复后摘要无冲突',
                    (document.querySelector('#shortcut-status-summary')?.textContent || '').includes('无冲突'),
                    'summary=' + (document.querySelector('#shortcut-status-summary')?.textContent || ''));
                const autoFixButton = document.querySelector('#shortcut-auto-fix');
                const autoFixStyle = autoFixButton ? getComputedStyle(autoFixButton) : null;
                add('无冲突时修复按钮禁用',
                    autoFixButton?.disabled === true &&
                    autoFixStyle?.cursor === 'default' &&
                    Number(autoFixStyle?.opacity) < 0.5,
                    'cursor=' + autoFixStyle?.cursor + ' opacity=' + autoFixStyle?.opacity);
                // 全部恢复默认 → 冲突消失、摘要回到未修改
                document.querySelector('#shortcut-reset-all')?.click();
                const { promise: resetDelay, resolve: resolveResetDelay } = Promise.withResolvers();
                setTimeout(resolveResetDelay, 150);
                await resetDelay;
                add('恢复默认后冲突消失', conflictBar?.hidden === true);
                add('恢复默认后摘要回到未修改',
                    (document.querySelector('#shortcut-status-summary')?.textContent || '').includes('0 项已改'),
                    'summary=' + (document.querySelector('#shortcut-status-summary')?.textContent || ''));
                // 清除 → 未设置态；总开关切换不得把「清除」重新启用
                document.querySelector('[data-shortcut-clear="detail-fav"]')?.click();
                const { promise: clearDelay, resolve: resolveClearDelay } = Promise.withResolvers();
                setTimeout(resolveClearDelay, 100);
                await clearDelay;
                const clearButton = document.querySelector('[data-shortcut-clear="detail-fav"]');
                add('清除后进入未设置态且清除禁用',
                    document.querySelector('[data-shortcut-slot="detail-fav"]')?.classList.contains('is-empty') === true &&
                    clearButton?.disabled === true);
                const toggleAgain = document.querySelector('#shortcutEnabled');
                toggleAgain?.click();
                toggleAgain?.click();
                add('总开关切换后清除禁用态保持', clearButton?.disabled === true);
                document.querySelector('[data-shortcut-reset="detail-fav"]')?.click();
                // ESC 不作为可配置快捷键：非录制态仍应关闭设置弹层（esc-layer 契约）
                document.body.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'Escape', bubbles: true, cancelable: true
                }));
                const { promise: escCloseDelay, resolve: resolveEscCloseDelay } = Promise.withResolvers();
                setTimeout(resolveEscCloseDelay, 300);
                await escCloseDelay;
                const panelAfterEsc = document.querySelector('#shortcut-panel');
                add('非录制态 Esc 关闭设置弹层',
                    !panelAfterEsc || getComputedStyle(panelAfterEsc).display === 'none');
                // 关闭设置弹层后，详情页快捷键应真实触发按钮点击
                window.layer.closeAll();
                const { promise: closeDelay, resolve: resolveCloseDelay } = Promise.withResolvers();
                setTimeout(resolveCloseDelay, 300);
                await closeDelay;
                let favClicked = 0;
                const favButton = document.querySelector('.jhs-fav-btn');
                favButton?.addEventListener('click', () => { favClicked++; }, { once: true });
                // 优先级：未绑定按键应放行到 document 层（模拟内容脚本监听）
                let docCaptureCount = 0;
                const docCaptureHandler = () => { docCaptureCount++; };
                document.addEventListener('keydown', docCaptureHandler, true);
                document.body.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'F9', bubbles: true, cancelable: true
                }));
                add('未绑定按键放行到文档层', docCaptureCount === 1, 'count=' + docCaptureCount);
                docCaptureCount = 0;
                document.body.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'q', altKey: true, bubbles: true, cancelable: true
                }));
                const { promise: favDelay, resolve: resolveFavDelay } = Promise.withResolvers();
                setTimeout(resolveFavDelay, 200);
                await favDelay;
                add('已绑定快捷键不传到文档层', docCaptureCount === 0, 'count=' + docCaptureCount);
                document.removeEventListener('keydown', docCaptureHandler, true);
                add('快捷键 Alt+Q 触发收藏按钮', favClicked === 1, '实际=' + favClicked);
                return checks;
            })()`
        )
    );

    // ②b 详情页星级快捷键（独立页面：与收藏写操作错开，避免 busy 让路）
    results.push(
        await runPage(
            'javdb-detail',
            'https://javdb.com/v/smoke001',
            `(async () => {
                const checks = [];
                const add = (name, ok, detail) => checks.push({ name, ok, detail });
                let starClicked = 0;
                document.querySelector('.jhs-stars .jhs-star[data-score="2"]')
                    ?.addEventListener('click', () => { starClicked++; });
                const dispatched = document.body.dispatchEvent(new KeyboardEvent('keydown', {
                    key: '2', altKey: true, bubbles: true, cancelable: true
                }));
                const { promise: starDelay, resolve: resolveStarDelay } = Promise.withResolvers();
                setTimeout(resolveStarDelay, 150);
                await starDelay;
                add('详情页 Alt+2 触发两星', starClicked === 1, '实际=' + starClicked);
                add('详情页 Alt+2 阻止浏览器默认', dispatched === false,
                    'dispatchEvent=' + dispatched);
                add('无启动异常', (globalThis.__jhsE2EErrors || []).length === 0,
                    (globalThis.__jhsE2EErrors || []).join(' | '));
                return checks;
            })()`
        )
    );

    // ②c 宽屏布局：设置面板内容区足够宽时应为「左文右控」三列
    await send(
        'Emulation.setDeviceMetricsOverride',
        { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false },
        sessionId
    );
    results.push(
        await runPage(
            'javdb-detail',
            'https://javdb.com/v/smoke001',
            `(async () => {
                const checks = [];
                const add = (name, ok, detail) => checks.push({ name, ok, detail });
                document.body.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 's', altKey: true, bubbles: true, cancelable: true
                }));
                const { promise: openDelay, resolve: resolveOpenDelay } = Promise.withResolvers();
                setTimeout(resolveOpenDelay, 900);
                await openDelay;
                document.querySelector('#tab-shortcut-panel')?.click();
                const row = document.querySelector('[data-shortcut-row="detail-fav"]');
                const columns = row
                    ? getComputedStyle(row).gridTemplateColumns.trim().split(/\\s+/).filter(Boolean)
                    : [];
                add('宽屏行布局三列', columns.length === 3, 'columns=' + columns.join(' '));
                const slot = document.querySelector('[data-shortcut-slot="detail-fav"]');
                add('宽屏键位槽在 170–230px 区间',
                    !!slot && slot.getBoundingClientRect().width >= 169 &&
                    slot.getBoundingClientRect().width <= 231,
                    'w=' + (slot ? Math.round(slot.getBoundingClientRect().width) : 0));
                const body = document.querySelector('#shortcut-panel .shortcut-body');
                add('宽屏面板无横向溢出',
                    !!body && body.scrollWidth <= body.clientWidth + 1,
                    'scroll=' + body?.scrollWidth + ' client=' + body?.clientWidth);
                // 宽屏表单：内容区足够宽时恢复左右横排
                document.querySelector('#tab-base-panel')?.click();
                const { promise: wideBaseDelay, resolve: resolveWideBaseDelay } = Promise.withResolvers();
                setTimeout(resolveWideBaseDelay, 100);
                await wideBaseDelay;
                const wideBaseRow = document.querySelector('#base-panel .setting-item');
                const wideBaseStyle = wideBaseRow ? getComputedStyle(wideBaseRow) : null;
                add('宽屏表单两列',
                    wideBaseStyle?.display === 'flex' &&
                    wideBaseStyle?.flexDirection === 'row' &&
                    wideBaseStyle?.justifyContent === 'space-between',
                    'display=' + wideBaseStyle?.display +
                    ' flexDirection=' + wideBaseStyle?.flexDirection +
                    ' justify=' + wideBaseStyle?.justifyContent);
                document.querySelector('#tab-diagnostics-panel')?.click();
                const { promise: wideDiagDelay, resolve: resolveWideDiagDelay } = Promise.withResolvers();
                setTimeout(resolveWideDiagDelay, 100);
                await wideDiagDelay;
                const wideDiagPanel = document.querySelector('#diagnostics-panel');
                add('宽屏诊断面板无横向溢出',
                    !!wideDiagPanel && wideDiagPanel.scrollWidth <= wideDiagPanel.clientWidth + 1,
                    'scroll=' + wideDiagPanel?.scrollWidth + ' client=' + wideDiagPanel?.clientWidth);
                window.layer.closeAll();
                add('无启动异常', (globalThis.__jhsE2EErrors || []).length === 0,
                    (globalThis.__jhsE2EErrors || []).join(' | '));
                return checks;
            })()`
        )
    );
    await send('Emulation.clearDeviceMetricsOverride', {}, sessionId);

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