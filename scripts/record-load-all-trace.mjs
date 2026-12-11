/**
 * [INPUT]: 已打开且授权调试的 Chrome、JavDB 清单链接。
 * [OUTPUT]: Chromium Performance trace 和录制摘要，保存在本机。
 * [POS]: 性能诊断命令，不进入用户脚本产物。
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
import { EventEmitter, once } from 'node:events';
import { createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';

const readyTimeoutMs = 20_000;
const recordingTimeoutMs = 45_000;
const tailMs = 1_500;
const chromePermission = '请在已登录的 Chrome 打开 chrome://inspect/#remote-debugging，启用远程调试；若弹出连接请求，选择允许。';
const usage = '用法：bun run scripts/record-load-all-trace.mjs JAVDB_LIST_URL [--target=200] [--out-dir=目录] [--cdp=本机浏览器 WebSocket 地址]';

async function chromeEndpoint(override) {
    let address = override;
    if (!address) {
        if (process.platform !== 'win32' || !process.env.LOCALAPPDATA) {
            throw new Error('无法发现默认 Chrome，请用 --cdp 指定已授权的本机浏览器 WebSocket 地址。');
        }
        const portFile = join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'User Data', 'DevToolsActivePort');
        let discovery;
        try {
            discovery = await readFile(portFile, 'utf8');
        } catch (error) {
            if (error.code !== 'ENOENT') throw error;
            throw new Error(`未发现 Chrome 的调试端点。${chromePermission}`);
        }
        const [port, pathname] = discovery.trim().split(/\r?\n/);
        address = `ws://127.0.0.1:${port}${pathname}`;
    }
    const endpoint = new URL(address);
    if (endpoint.protocol !== 'ws:' || !['127.0.0.1', '[::1]'].includes(endpoint.hostname) ||
        endpoint.username || endpoint.password || endpoint.search || endpoint.hash ||
        !/^\/devtools\/browser\/[\da-f-]+$/i.test(endpoint.pathname)) {
        throw new Error('调试端点必须是本机 Chrome 的 /devtools/browser/ WebSocket 地址。');
    }
    return endpoint.href;
}

async function connect(endpoint) {
    const socket = new WebSocket(endpoint);
    const events = new EventEmitter();
    const disconnected = new AbortController();
    const disconnect = () => disconnected.abort(new Error('Chrome 调试连接已断开。'));
    socket.addEventListener('error', disconnect, { once: true });
    socket.addEventListener('close', disconnect, { once: true });
    const waitOptions = (ms) => ({ signal: AbortSignal.any([disconnected.signal, AbortSignal.timeout(ms)]) });
    try {
        await once(socket, 'open', waitOptions(60_000));
    } catch (error) {
        socket.close();
        throw new Error(`无法连接 Chrome。${chromePermission}`, { cause: error });
    }
    socket.addEventListener('message', ({ data }) => {
        const message = JSON.parse(data);
        events.emit(message.id ? `reply:${message.id}` : message.method, message);
    });
    let sequence = 0;
    return {
        close: () => socket.close(),
        async send(method, params = {}, sessionId, ms = 15_000) {
            disconnected.signal.throwIfAborted();
            const id = ++sequence;
            socket.send(JSON.stringify({ id, method, params, sessionId }));
            try {
                const [message] = await once(events, `reply:${id}`, waitOptions(ms));
                if (message.error) throw new Error(message.error.message);
                return message.result;
            } catch (error) {
                throw new Error(`${method}：${error.message}`, { cause: error });
            }
        },
        async event(method, sessionId, ms = 30_000) {
            const options = waitOptions(ms);
            for (;;) {
                const [message] = await once(events, method, options);
                if (message.sessionId === sessionId) return message.params;
            }
        }
    };
}

async function evaluate(cdp, session, fn, args, timeout) {
    const response = await cdp.send('Runtime.evaluate', {
        expression: `(${fn.toString()})(${JSON.stringify(args)})`,
        awaitPromise: true,
        returnByValue: true
    }, session, timeout);
    if (response.exceptionDetails) {
        throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text);
    }
    return response.result.value;
}

async function waitForList(cdp, session, expected) {
    const deadline = Date.now() + readyTimeoutMs;
    while (Date.now() < deadline) {
        const state = await evaluate(cdp, session, (route) => ({
            expected: location.origin + location.pathname.replace(/\/$/, '') === route,
            ready: document.visibilityState === 'visible' && Boolean(document.querySelector('.movie-list')) &&
                Boolean(document.querySelector('.jhs-load-all-btn[data-state="idle"]:not(:disabled)')?.getClientRects().length)
        }), expected);
        if (!state.expected) throw new Error('Chrome 未打开指定清单。请确认已登录 JavDB 且有权访问该清单。');
        if (state.ready) return;
        await delay(200);
    }
    throw new Error('没有等到可点的「加载全部」。请保持 Chrome 在前台，并确认主油猴脚本已启用、清单还有下一页。');
}

/** 在待测页执行。只观察清单与按钮，并触发一次现有的「加载全部」。 */
function recordScenario({ expected, target, timeout, tail }) {
    const list = document.querySelector('.movie-list');
    const button = document.querySelector('.jhs-load-all-btn[data-state="idle"]:not(:disabled)');
    if (location.origin + location.pathname.replace(/\/$/, '') !== expected ||
        document.visibilityState !== 'visible' || !list || !button) {
        throw new Error('开始录制时，清单页或「加载全部」按钮已不可用。');
    }
    const count = () => list.querySelectorAll(':scope > .item').length;
    const initialCards = count();
    const thresholds = target > 160 ? [160, target] : [target];
    if (initialCards >= thresholds[0]) throw new Error('清单已超过起始卡数，无法完整录到目标区间。');
    const start = performance.now();
    const milestones = [];
    const mark = (name, cards) => {
        const entry = performance.mark(`jhs-trace:${name}`, { detail: { cards } });
        milestones.push({ name, cards, t: entry.startTime - start });
    };
    return new Promise((done) => {
        let thresholdIndex = 0;
        let terminalTimer;
        let working = false;
        function finish(reason) {
            observer.disconnect();
            document.removeEventListener('visibilitychange', inspect);
            clearTimeout(deadline);
            clearTimeout(terminalTimer);
            const finalCards = count();
            mark(`stop:${reason}`, finalCards);
            const appMarks = Array.isArray(window.__JHS_LOADALL_MARKS__)
                ? window.__JHS_LOADALL_MARKS__
                    .filter((entry) => typeof entry?.name === 'string' && Number.isFinite(entry.t) && entry.t >= start)
                    .map(({ name, t }) => ({ name, t: t - start }))
                : [];
            done({ reason, initialCards, finalCards, targetReached: thresholdIndex === thresholds.length, milestones, appMarks });
        }
        function inspect() {
            if (document.visibilityState !== 'visible') return finish('backgrounded');
            if (thresholdIndex < thresholds.length) {
                const cards = count();
                while (thresholdIndex < thresholds.length && cards >= thresholds[thresholdIndex]) {
                    mark(`cards:${thresholds[thresholdIndex]}`, cards);
                    thresholdIndex++;
                }
            }
            if (!button.isConnected && !terminalTimer) return finish('button-removed');
            const state = button.dataset.state;
            if (state === 'working' && !working) {
                working = true;
                mark('working', count());
            }
            if (['success', 'partial', 'error'].includes(state) && !terminalTimer) {
                mark(`terminal:${state}`, count());
                terminalTimer = setTimeout(() => finish(state), tail);
            }
        }
        const observer = new MutationObserver(inspect);
        observer.observe(list, { childList: true });
        observer.observe(button, { attributes: true, attributeFilter: ['data-state'] });
        document.addEventListener('visibilitychange', inspect);
        const deadline = setTimeout(() => finish('timeout'), timeout);
        mark('load-all', initialCards);
        button.click();
        inspect();
    });
}

async function saveTrace(cdp, directory) {
    const [, completed] = await Promise.all([cdp.send('Tracing.end'), cdp.event('Tracing.tracingComplete')]);
    const { stream: handle, dataLossOccurred } = completed;
    if (!handle) throw new Error('Chrome 未返回 trace 数据流。');
    const output = join(directory, 'trace.json.gz');
    const partial = join(directory, 'trace.partial');
    async function* chunks() {
        let first = true;
        for (;;) {
            const { data, eof, base64Encoded } = await cdp.send('IO.read', { handle, size: 262_144 });
            const chunk = Buffer.from(data, base64Encoded ? 'base64' : 'utf8');
            if (first && (chunk[0] !== 0x1f || chunk[1] !== 0x8b)) throw new Error('Chrome 未返回有效的 gzip trace。');
            first = false;
            if (chunk.length) yield chunk;
            if (eof) break;
        }
    }
    try {
        await pipeline(Readable.from(chunks()), createWriteStream(partial, { flags: 'wx', mode: 0o600 }));
        await rename(partial, output);
        return { output, dataLossOccurred };
    } catch (error) {
        await rm(partial, { force: true });
        throw error;
    } finally {
        await cdp.send('IO.close', { handle }).catch((error) => console.warn(error.message));
    }
}

async function main() {
    const { values, positionals } = parseArgs({
        allowPositionals: true,
        options: { help: { type: 'boolean' }, cdp: { type: 'string' }, target: { type: 'string' }, 'out-dir': { type: 'string' } }
    });
    if (values.help) return console.log(usage);
    if (positionals.length !== 1) throw new Error(usage);
    const url = new URL(positionals[0]);
    const sandbox = values.cdp && url.protocol === 'http:' && url.hostname === 'javdb.localhost';
    if ((!sandbox && url.origin !== 'https://javdb.com') || url.username || url.password ||
        !/^\/lists\/[\w-]+\/?$/.test(url.pathname)) {
        throw new Error('请输入 JavDB 的 /lists/… 清单链接。');
    }
    url.searchParams.delete('jhs-click-probe');
    const target = Number(values.target ?? 200);
    if (!Number.isInteger(target) || target < 2 || target > 500) throw new Error('--target 必须是 2 到 500 的整数。');
    const expected = url.origin + url.pathname.replace(/\/$/, '');
    const parent = resolve(values['out-dir'] ?? join(homedir(), 'Downloads'));

    const cdp = await connect(await chromeEndpoint(values.cdp));
    let targetId;
    try {
        let chrome;
        try {
            chrome = (await cdp.send('Browser.getVersion', {}, undefined, 60_000)).product;
        } catch (error) {
            throw new Error(`Chrome 未接受调试连接。${chromePermission}`, { cause: error });
        }
        ({ targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' }));
        const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
        await cdp.send('Page.enable', {}, sessionId);
        const [navigation] = await Promise.all([
            cdp.send('Page.navigate', { url: url.href }, sessionId),
            cdp.event('Page.domContentEventFired', sessionId)
        ]);
        if (navigation.errorText) throw new Error(`清单加载失败：${navigation.errorText}`);
        await cdp.send('Page.bringToFront', {}, sessionId);
        await waitForList(cdp, sessionId, expected);

        await mkdir(parent, { recursive: true });
        const directory = await mkdtemp(join(parent, 'jhs-load-all-trace-'));
        await cdp.send('Tracing.start', {
            transferMode: 'ReturnAsStream', streamFormat: 'json', streamCompression: 'gzip',
            traceConfig: {
                recordMode: 'recordUntilFull', traceBufferSizeInKb: 96 * 1024,
                excludedCategories: ['*'],
                includedCategories: [
                    'toplevel', 'blink.user_timing', 'loading', 'devtools.timeline', 'v8', 'v8.execute',
                    'cc', 'gpu', 'disabled-by-default-devtools.timeline',
                    'disabled-by-default-devtools.timeline.frame', 'disabled-by-default-devtools.timeline.stack',
                    'disabled-by-default-v8.cpu_profiler', 'disabled-by-default-v8.gc'
                ]
            }
        });
        let result;
        let trace;
        try {
            result = await evaluate(cdp, sessionId, recordScenario, {
                expected, target, timeout: recordingTimeoutMs, tail: tailMs
            }, recordingTimeoutMs + 5_000);
        } catch (error) {
            result = { reason: 'capture-error', error: error.message };
        } finally {
            trace = await saveTrace(cdp, directory);
        }
        const ok = result.reason === 'success' && result.targetReached && !trace.dataLossOccurred;
        const summary = join(directory, 'summary.json');
        await writeFile(summary, JSON.stringify({ ok, chrome, target, dataLossOccurred: trace.dataLossOccurred, ...result }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
        console.log(`Trace：${trace.output}\n摘要：${summary}`);
        if (!ok) {
            console.error(`保留了不完整录制：${result.reason}，到达目标=${result.targetReached ?? false}，丢失事件=${trace.dataLossOccurred ?? false}。`);
            process.exitCode = 1;
        }
    } finally {
        if (targetId) await cdp.send('Target.closeTarget', { targetId }).catch((error) => console.warn(error.message));
        cdp.close();
    }
}

try {
    await main();
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
